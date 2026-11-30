# Cartera

Cartera is a TypeScript receipts prototype for insurance brokers. It provides a receipt list, status filters, summary metrics, an overdue call list, and a trusted receipt detail view available through both the screen and a JSON API.

The application runs on Node.js 22.18 or later without additional dependencies.

## Getting started

From the repository root:

```sh
node cartera/server.ts --port 8780
```

Open http://127.0.0.1:8780 and sign in using either `alder` or `birch`, with password `demo`.

Each broker workspace uses its configured locale and time zone. The lab clock is fixed at **November 10, 2026, 09:00 America/Mexico_City**.

Run the automated tests with:

```sh
node --test cartera/tests/*.test.ts
```

The current implementation passes **37 automated tests**.

## Trusted Receipt Detail

Trusted Receipt Detail provides a consistent, explainable interpretation of carrier receipt data for brokers and their agents.

The screen follows a shared information hierarchy:

1. **Payment status and recommended action:** What is known and what the broker should do next.
2. **Payment terms:** The allowed payment period and effective deadline.
3. **Payment evidence:** Carrier confirmation, observation dates, and payment coverage limitations.
4. **Technical details:** Original carrier status, source revision, and provenance metadata.

The same layout is used for all carriers. Source-specific rules are handled in the shared model, not by creating different screens.

### Receipt information

Each receipt includes:

- **Normalized status:** `Paid`, `Due`, `Overdue`, `Reconciliation`, `Reversed`, or `Unknown`.
- **Payment confirmation:** Whether the carrier has confirmed a settled payment.
- **Recommended workflow:** An action based on the normalized receipt status and available payment evidence.
- **Payment terms:** Original due date, applicable grace period, effective payment deadline, and payment-period phase.
- **Payment evidence:** Available carrier observation and payment coverage dates, including their limitations.
- **Technical details:** Original carrier status, source revision, and provenance metadata.

Only carrier evidence can confirm a settled payment. CRM notes, customer claims, and payment photos cannot independently establish a `Paid` status.

### Carrier-specific normalization

The importer applies the documented source rules:

- **Brújula:** Selects the highest receipt revision, preserves observation metadata, and applies the documented 30-day grace period after the original due date.
- **Aurora:** Deduplicates receipts, selects the highest revision, tracks the payment coverage date of each daily export, and normalizes payment dates into ISO format. The source specifies no additional grace period.
- **Across carriers:** Preserves original currencies and units, unknown amounts, and separate states for reconciliation, reversal, and uncertainty.

Carrier display aliases, such as `Brujula Seguros` and `Brújula`, are presented consistently without changing the original carrier identity used to locate a receipt.

### Payment terms

The shared `paymentTerms(carrier, dueDate)` function returns:

- `dueDate`: Original payment due date.
- `graceDays`: Additional calendar days allowed under the documented carrier rules.
- `paymentDeadline`: Effective payment deadline, including any applicable grace period.
- `phase`: Current position within the allowed payment period.

Supported phases:

- `Within original term`
- `Within grace period`
- `Payment deadline passed`

The calculation uses the fixed lab date, not the computer's current date.

**Payment terms and payment confirmation are separate concepts.** A receipt may be `Paid` even if its payment deadline has passed. The payment-period phase does not override carrier-confirmed payment states.

### Evidence-aware recommendations

The shared `receiptGuidance(receipt)` function returns payment confirmation, a recommended action, and an explanation.

Recommendations follow these principles:

| Receipt state | Evidence condition | Recommended action |
|---|---|---|
| `Paid` | Carrier confirms payment | `No collection action needed` |
| `Due` | Within the allowed payment period | `Scheduled payment follow-up` |
| `Overdue` | Payment coverage is older than the lab date or unavailable | `Verify recent payments before collection` |
| `Overdue` | Payment coverage reaches the lab date and payment remains unconfirmed | `Collection follow-up` |
| `Reconciliation` | Settlement not yet confirmed | `Hold collection` |
| `Reversed` | Carrier reversed a payment entry | `Escalate for review` |
| `Unknown` | Status cannot be reliably determined | `Escalate for verification` |

An `Overdue` status means the allowed payment period has ended without confirmed payment in the available evidence.

It does **not** prove that the customer has not paid more recently.

Recommendations are advisory and do not trigger automatic collection or customer contact.

For records without a payment coverage date, Cartera does not assume that the available evidence is current.

### Shared screen and API contract

The detail screen and `GET /api/receipt` use the same shared model functions:

- `receiptGuidance(receipt)` returns payment confirmation, recommended workflow, and explanation.
- `receiptEvidence(receipt)` returns available carrier observation and payment coverage dates, together with an explanation of their limitations.
- `paymentTerms(carrier, dueDate)` returns the original due date, grace period, payment deadline, and payment-period phase.
- `carrierDisplayName(carrier)` provides a consistent display name while preserving the original carrier identifier.

The JSON API returns:

```json
{
  "receipt": {},
  "guidance": {},
  "evidence": {},
  "paymentTerms": {}
}
```

The `receipt` object includes both its original `carrier` and its normalized `carrierDisplayName`.

Broker-scoped authentication prevents one broker from accessing another broker's receipts.

### Call list

The call list includes receipts with normalized status `Overdue`.

Its actions follow the same shared recommendations used in the receipt detail:

- **Review receipt:** Shown when recent payments must be verified before collection, or when a direct call is not available.
- **Call:** Available when the recommendation is `Collection follow-up` and a nonempty phone value is present.

The call list does not authorize automatic customer contact.

The underlying `/api/calls` endpoint continues to return the authenticated broker's overdue receipts.

### Summary metrics

The dashboard counts:

- Total receipts.
- Overdue receipts.
- Due receipts.
- Confirmed paid receipts.
- Receipts needing review.

The primary metric is **Confirmed paid receipts**.

Only carrier-confirmed `Paid` receipts contribute to this count.

Combined monetary totals are excluded because the source data includes different currencies, UDI units, and unknown amounts without exchange rates.

## Reproducing the Aurora payment update

The initial `cartera/data/snapshot.json` represents the **November 9 carrier sources**.

The original source files remain unchanged in `fixtures/` and `lab/`. The snapshot is generated from those sources and is not itself the source of truth.

This demonstration uses the same receipt before and after importing the next carrier export.

### Before: November 9 export

The initial snapshot is included in the repository.

To regenerate it, stop Cartera and run:

```sh
node cartera/import.ts --aurora fixtures/aurora/receipts-2026-11-09.csv --portal lab/brujula-2026-11-09.json --output cartera/data/snapshot.json
node cartera/server.ts --port 8780
```

Sign in as `alder` and open:

**Screen:**

```text
http://127.0.0.1:8780/receipt?carrier=Aurora&receiptId=A-R101
```

**JSON API:**

```text
http://127.0.0.1:8780/api/receipt?carrier=Aurora&receiptId=A-R101
```

Expected result for receipt **A-R101**:

| Field | Initial value |
|---|---|
| Normalized status | `Overdue` |
| Original carrier status | `EM_ABERTO` |
| Source revision | 1 |
| Payments covered through | 2026-11-08 |
| Payment date | Not provided |
| Recommended action | `Verify recent payments before collection` |

The November 9 export includes payment information only through November 8.

A payment made on November 9 may therefore be missing from the available evidence.

The receipt remains overdue under the documented payment rules, but Cartera recommends checking recent payments before collection.

The receipt appears in **Call list** with a `Review receipt` action.

### After: November 10 export

Stop Cartera and run:

```sh
node cartera/import.ts --aurora fixtures/aurora/receipts-2026-11-10.csv --portal lab/brujula-2026-11-10.json --output cartera/data/snapshot.json
node cartera/server.ts --port 8780
```

Open the same screen and API routes.

Expected result for **A-R101**:

| Field | Updated value |
|---|---|
| Normalized status | `Paid` |
| Original carrier status | `LIQUIDADO` |
| Source revision | 2 |
| Payments covered through | 2026-11-09 |
| Payment date | 2026-11-09 |
| Recommended action | `No collection action needed` |

The new export includes the payment made on November 9.

Cartera updates the normalized status, carrier evidence, recommended action, receipt detail, and API response.

Because the receipt is no longer overdue without confirmed payment, it disappears from **Call list**.

### Additional changes in the November 10 sources

The updated sources also demonstrate that the importer handles other changes correctly:

- **B-R112:** Changes from `Due` to `Paid`, with revision 2 and payment date November 10.
- **B-R107:** Uses revision 2 and updates its amount from USD 120 to USD 135, while remaining `Due`.
- **B-R103:** Remains `Due` because its original due date is November 9 and its 30-day grace period extends through December 9.

These results were checked for both `alder` and `birch`.

### Summary comparison

For each broker:

| Metric | November 9 | November 10 |
|---|---:|---:|
| Receipts | 24 | 24 |
| Overdue | 7 | 6 |
| Due | 10 | 9 |
| Confirmed paid | 5 | 7 |
| Needs review | 2 | 2 |

The increase in confirmed paid receipts comes from **A-R101** and **B-R112**.

### Restoring the initial state

Stop Cartera and run:

```sh
node cartera/import.ts --aurora fixtures/aurora/receipts-2026-11-09.csv --portal lab/brujula-2026-11-09.json --output cartera/data/snapshot.json
node cartera/server.ts --port 8780
```

Cartera loads the snapshot at startup, so the server must be restarted after every import.

## HTTP surface

`POST /login` uses `username` and `password` form fields. Keep the returned session cookie.

`POST /logout` ends the session.

Available routes:

- `GET /receipts`: Receipt list with status and carrier filters.
- `GET /receipt?carrier=Aurora&receiptId=A-R101`: Trusted Receipt Detail screen.
- `GET /calls`: Overdue receipt call list.
- `GET /api/receipts`: Receipts for the authenticated broker.
- `GET /api/receipt?carrier=Aurora&receiptId=A-R101`: Normalized receipt, payment guidance, evidence, and payment terms.
- `GET /api/summary`: Receipt counts by normalized status.
- `GET /api/calls`: Overdue receipts for the authenticated broker.

A `broker` query parameter matching the authenticated workspace is supported for compatibility.

Requests targeting another broker return HTTP `403`.

Authentication is provided for local demonstration and is not production-ready.

## Verification

Run the automated tests from the repository root:

```sh
node --test cartera/tests/*.test.ts
```

The implementation passes **37 automated tests**.

Coverage includes:

- Broker isolation and authenticated API access.
- Carrier-specific due and overdue rules.
- Brújula grace-period boundaries and carrier aliases.
- Receipt revision selection and duplicate handling.
- Aurora export dates and payment coverage metadata.
- Payment-date normalization.
- Payment guidance for paid, due, overdue, reconciliation, reversed, and unknown states.
- Verification before collection when payment coverage is stale or unavailable.
- Payment evidence and its limitations.
- Screen/API consistency.
- Summary calculations without combining incompatible currencies.

The November 9–10 import flow was also manually verified against the supplied source files, receipt screens, API responses, and summary metrics.

## Supplied change

`changes/agent-pr-31/` contains a proposed agent-generated change, including its description, patch, and resulting files.

Review the patch on a separate copy of the laboratory. From that copy's root:

```sh
git apply changes/agent-pr-31/patch.diff
node --test cartera/tests/overdue-tool.test.ts
```

The proposed change adds an MCP-style `overdue_receipts` tool and an `/api/tools/overdue_receipts` endpoint.

It is supplied for review and is **not part of the implemented Trusted Receipt Detail feature**.

The review findings and regression tests are documented in:

```text
changes/agent-pr-31/REVIEW.md
```