# Trusted Receipts — Product Engineering Notes

## What I built and why

I extended Cartera with **Trusted Receipt Detail**, an end-to-end feature that turns insurance carrier data into a consistent, explainable receipt record for brokers and their agents.

The feature connects source ingestion, normalized receipt states, a broker-facing screen, an authenticated JSON API, and receipt-count metrics. I extended the existing TypeScript application rather than rebuilding its frontend, prioritizing a small, testable vertical slice.

The main product decision was to separate **payment confirmation**, **receipt status**, **payment terms**, **recommended workflow**, and **source evidence**.

The screen prioritizes what a broker needs to know: what happened, what action is recommended, and what evidence supports that recommendation. Carrier-specific rules remain in the shared model rather than the presentation layer.

## What can be trusted

Carrier evidence is authoritative for payment confirmation. CRM notes, customer statements, and payment photos cannot independently change a receipt to `Paid`.

The importer applies documented source rules:

- **Brújula:** Selects the highest receipt revision, preserves observation metadata, and respects the documented 30-day grace period.
- **Aurora:** Deduplicates receipts, selects the highest revision, tracks payment coverage for daily exports, and normalizes payment dates. Its export specifies no additional grace period.
- **Across carriers:** Preserves unknown amounts, original currencies or units, and distinct states for reconciliation, reversal, and uncertainty.

A shared payment-terms model calculates the original due date, applicable grace period, effective payment deadline, and payment-period phase.

For overdue receipts, the recommended workflow also considers the available payment coverage date. When the evidence does not establish coverage through the lab's current date, Cartera recommends **verifying recent payments before collection**, rather than proceeding directly to collection follow-up.

The screen and `/api/receipt` share the same receipt, guidance, payment terms, and evidence functions. Broker-scoped access prevents cross-broker receipt access.

**Trust limitation:** `Overdue` means the allowed payment period has ended without confirmed payment in the available carrier evidence. It does not prove that no later payment occurred. Recommendations do not authorize automatic customer contact.

## Metric and verification

The primary metric is **Confirmed paid receipts**: the count of receipts whose carrier-backed normalized status is `Paid`.

It excludes `Due`, `Overdue`, `Reconciliation`, `Reversed`, and `Unknown`. It measures confirmed receipts, not collected revenue or available cash. Monetary totals are intentionally excluded because the sources include different currencies, UDI units, and unknown amounts.

I used AI assistance to analyze source rules, draft implementation changes, develop tests, and improve documentation. I reviewed the behavior against the supplied carrier files, manually checked the screen and API, and reproduced the November 9–10 update for both broker workspaces.

The implementation passes **37 automated tests**, including regression coverage for payment-date normalization, receipt revisions, grace-period boundaries, payment evidence, broker isolation, and screen/API consistency.

I reviewed the supplied agent-generated PR separately and requested changes because it risks cross-broker data access, incorrect overdue selection, loss of unknown amounts, and invalid mixed-currency aggregation.

## Scope and next increment

This is a local proof of concept using synthetic data, file-based snapshots, and demonstration authentication. It does not provide real-time carrier validation, automated customer contact, persistent history, or production identity management.

A logical next increment would be controlled ingestion with source validation, atomic publication, and an audit trail of carrier updates. This would improve freshness and auditability while preserving the shared receipt contract.

## Explanation for Operations

Aurora receipt **A-R101** appeared overdue in the November 9 export because that report covered payments only through November 8. The customer paid on November 9, but the payment was not yet visible in the available carrier evidence.

Instead of recommending immediate collection, Cartera advised verifying recent payments first.

After importing the November 10 export, the receipt changed to **Paid**, with carrier status `LIQUIDADO`, revision 2, and payment date November 9. The recommended action changed to **No collection action needed**, and the receipt disappeared from the overdue call list.

The broker can see the updated status, supporting evidence, and recommended action in one consistent screen, with the same interpretation available through the API.