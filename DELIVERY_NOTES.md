# Trusted Receipts — Product Engineering Notes

## What I built and why

I extended Cartera with **Trusted Receipt Detail**, an end-to-end feature that turns insurance carrier data into a consistent, explainable receipt record for brokers and their agents.

The feature connects source ingestion, normalized receipt states, a broker-facing screen, an authenticated JSON API, and receipt-count metrics. I extended the existing TypeScript application rather than rebuilding its frontend, prioritizing a small, testable vertical slice.

The main product decision was to separate **payment confirmation**, **receipt status**, **recommended workflow**, and **source evidence**. A receipt can be overdue under carrier rules without proving that the customer has not recently paid.

## What can be trusted

Carrier evidence is authoritative for payment confirmation. CRM notes, customer statements, and payment photos cannot independently change a receipt to `Paid`.

The importer applies documented source rules:

- **Brújula:** Uses the highest receipt revision, preserves observation metadata, and respects the 30-day grace period.
- **Aurora:** Deduplicates receipts, selects the highest revision, tracks the payment coverage date of each daily export, and normalizes payment dates.
- **Across carriers:** Preserves unknown amounts, original currency or units, and separate states for reconciliation, reversal, and uncertainty.

The same shared functions generate payment guidance and evidence for both the screen and `/api/receipt`. Carrier display aliases are normalized without losing the original identifier. Broker-scoped access prevents one broker from retrieving another broker's receipts.

**Important limitation:** `Overdue` indicates that the allowed payment period ended without a confirmed payment in the available evidence. It does not prove that no later payment occurred. Collection follow-up is a workflow recommendation, not authorization to contact a customer automatically.

## Metric and verification

The primary metric is **Confirmed paid receipts**: the count of receipts whose carrier-backed normalized status is `Paid`.

It excludes `Due`, `Overdue`, `Reconciliation`, `Reversed`, and `Unknown`. It measures confirmed receipts, not collected revenue or cash availability. Monetary totals are intentionally excluded because the source data includes different currencies, UDI units, and unknown amounts.

I used AI assistance to evaluate source rules, draft code changes, and design tests. I reviewed the resulting behavior against the supplied carrier files, checked broker isolation and screen/API consistency, and reproduced the November 9–10 carrier update. The implementation passes **31 automated tests**, including a regression test for Aurora payment-date normalization.

I reviewed the supplied agent-generated PR separately and requested changes because its proposed overdue tool risks cross-broker data access, incorrect overdue selection, loss of unknown amounts, and invalid currency aggregation.

## Scope and next increment

This is a local proof of concept using synthetic data, snapshots, and demonstration authentication. It does not provide real-time carrier validation, automated customer contact, persistent history, or production identity management.

A logical next increment would be controlled ingestion with source validation, atomic publication, and an audit trail of carrier updates. This would improve operational freshness without changing the shared receipt contract.

## Explanation for Operations

Aurora receipt **A-R101** appeared overdue in the November 9 export because that report covered payments only through November 8. The customer had paid on November 9, but the payment was not yet visible in the available carrier evidence. After importing the November 10 export, Cartera showed the receipt as **Paid**, with carrier status `LIQUIDADO`, revision 2, and payment date November 9. The recommended workflow changed from collection follow-up to no collection action needed. The screen and API now provide the same explanation and evidence.