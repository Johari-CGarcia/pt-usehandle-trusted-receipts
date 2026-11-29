# Cartera

Cartera is a TypeScript receipts prototype for insurance brokers. It provides a receipt list, status filters, summary metrics, a call list, and a trusted receipt detail view available through both the screen and JSON API.

The application runs on Node.js 22.18 or later without additional dependencies.

## Getting started

From the repository root:

```sh
node cartera/server.ts --port 8780
```

Open http://127.0.0.1:8780 and sign in using either `alder` or `birch`, with password `demo`.

Each broker workspace uses its configured locale and time zone. The lab clock is fixed at November 10, 2026, 09:00 America/Mexico_City.

Run the automated tests with:

```sh
node --test cartera/tests/*.test.ts
```

## Trusted Receipt Detail

Trusted Receipt Detail provides a consistent interpretation of carrier
receipt data for brokers and their agents.

Each receipt includes:

- **Normalized status:** Paid, Due, Overdue, Reconciliation, Reversed,
  or Unknown.
- **Payment confirmation:** A carrier-backed interpretation of whether
  payment is confirmed.
- **Recommended workflow:** A consistent recommendation based on the
  normalized receipt status.
- **Payment evidence:** Available carrier observation and payment
  coverage dates, including their limitations.
- **Technical details:** Original carrier status, source revision,
  and provenance metadata.

### Carrier-specific normalization

- **Brújula:** Selects the highest receipt revision, preserves
  observation metadata, and applies the documented 30-day grace period.
- **Aurora:** Deduplicates receipts, selects the highest revision,
  tracks payment coverage through each daily export, and normalizes
  payment dates into ISO format.

Only carrier evidence can confirm payment. CRM notes, customer claims,
and payment photos cannot independently establish a Paid status.

Carrier display aliases, such as "Brujula Seguros" and "Brújula",
are presented consistently without changing the original identity
used to locate a receipt.

### Shared screen and API contract

The detail screen and GET /api/receipt use the same shared model
functions:

- `receiptGuidance(receipt)` returns payment confirmation,
  recommended workflow, and an explanation.
- `receiptEvidence(receipt)` returns available evidence dates and
  an explanation of their scope.
- `carrierDisplayName(carrier)` provides a consistent display name
  while preserving the original carrier identifier.

The JSON API returns `receipt`, `guidance`, and `evidence`.
The receipt includes both its original `carrier` and its
`carrierDisplayName`.

Broker-scoped access prevents one broker from accessing another
broker's receipts.

### Operational boundaries

An Overdue receipt is eligible for collection follow-up under
the normalized carrier rules, but its status does not prove that
a customer has not made a more recent payment.

The call list identifies overdue receipts. It does not authorize
automatic customer contact.

The dashboard counts total, due, overdue, confirmed paid, and
needs-review receipts. Combined monetary totals are excluded
because currencies, UDI units, and unknown amounts cannot
be safely aggregated without additional information.

Run the automated tests with:

    node --test cartera/tests/*.test.ts

The current implementation has 31 automated tests, including
regression coverage for Aurora payment-date normalization.

## Reproducing the Aurora payment update

The committed `cartera/data/snapshot.json` represents the initial state using the November 9 carrier sources.

The original files remain unchanged in `fixtures/` and `lab/`. The snapshot is generated from these sources and is not itself the source of truth.

### Before: November 9 export

The initial snapshot is already included in the repository. To regenerate it, stop Cartera and run:

```sh
node cartera/import.ts --aurora fixtures/aurora/receipts-2026-11-09.csv --portal lab/brujula-2026-11-09.json --output cartera/data/snapshot.json
node cartera/server.ts --port 8780
```

Sign in as `alder` and open:

- Screen: `/receipt?carrier=Aurora&receiptId=A-R101`
- API: `/api/receipt?carrier=Aurora&receiptId=A-R101`

A-R101 appears as `Overdue` (`EM_ABERTO`, revision 1). The export covers payments through November 8, so a payment made on November 9 may not yet be reflected.

### After: November 10 export

Stop Cartera and run:

```sh
node cartera/import.ts --aurora fixtures/aurora/receipts-2026-11-10.csv --portal lab/brujula-2026-11-10.json --output cartera/data/snapshot.json
node cartera/server.ts --port 8780
```

Open the same screen and API routes.

A-R101 now appears as `Paid` (`LIQUIDADO`, revision 2), with a payment date of November 9 and coverage through November 9.

Cartera loads the snapshot at startup, so the server must be restarted after each import. To restore the initial state, repeat the November 9 import.

## HTTP surface

POST `/login` using `username` and `password` form fields. Keep the returned session cookie. POST `/logout` ends the session.

- `GET /receipts`: Receipt list with status and carrier filters.
- `GET /receipt?carrier=Aurora&receiptId=A-R101`: Receipt detail screen.
- `GET /calls`: Overdue receipt call list.
- `GET /api/receipts`: Receipts for the authenticated broker.
- `GET /api/receipt?carrier=Aurora&receiptId=A-R101`: Normalized receipt details as JSON.
- `GET /api/summary`: Receipt counts by normalized status.
- `GET /api/calls`: Overdue call list as JSON.

A `broker` query parameter matching the authenticated workspace is supported for compatibility. Requests targeting another broker return HTTP 403.

Authentication is provided for local demonstration and is not production-ready.

## Supplied change

`changes/agent-pr-31/` contains a proposed agent-generated change, including its description, patch, and resulting files.

Review the patch on a separate copy of the laboratory. From that copy's root:

```sh
git apply changes/agent-pr-31/patch.diff
node --test cartera/tests/overdue-tool.test.ts
```

The proposed change adds an MCP-style `overdue_receipts` tool and an `/api/tools/overdue_receipts` endpoint. It is supplied for review and is not part of the implemented Trusted Receipt Detail feature.