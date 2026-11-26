# Trusted Receipts — Product Engineering Notes

## What I built and why

I extended Cartera with **Trusted Receipt Detail**, an end-to-end feature that helps insurance brokers understand a receipt's status before taking action.

The feature connects carrier evidence to a normalized TypeScript receipt model, a broker-facing detail screen, an authenticated JSON API, and receipt-count metrics. I extended the existing server-rendered interface to focus on a working, testable vertical slice rather than introducing a new frontend stack.

## What can be trusted

A payment is confirmed only when the carrier reports it as settled. CRM notes or customer claims are not treated as carrier confirmation.

The importer applies carrier-specific rules:

- **Brújula:** Selects the highest receipt revision, preserves its observation timestamp, and respects the 30-day grace period.
- **Aurora:** Deduplicates receipts by broker and receipt ID, selects the highest revision, and records the date through which each daily export covers payments.

Unknown amounts remain `null` instead of becoming zero. UDI amounts retain their original unit without an unsupported currency conversion. Reconciliation, reversal, and unknown states are kept distinct from confirmed payments.

The screen and API read the same normalized record, identified by broker, carrier, and receipt ID. The authenticated session determines which broker's records can be accessed.

**Trust limitation:** A receipt marked `Overdue` reflects the latest available carrier evidence, not proof that the customer has never paid. The displayed source observation or coverage date helps the broker interpret that uncertainty.

## Metric and verification

The main metric is **Confirmed paid receipts**: the number of receipts whose normalized status is `Paid` based on carrier confirmation.

It excludes `Due`, `Overdue`, `Reconciliation`, `Reversed`, and `Unknown` receipts. The dashboard also shows counts for these other categories so the total can be reconciled.

I intentionally removed combined monetary totals because the dataset includes USD, BRL, UDI, and unknown amounts without conversion rates.

I used AI assistance to reason through the source rules, draft implementation changes and tests, and improve documentation. I reviewed the changes and manually verified the carrier fixtures, receipt revisions, before/after behavior, broker isolation, and screen/API consistency. The main Cartera suite passes **16 automated tests**.

I also reviewed the supplied agent PR separately. I requested changes after reproducing four issues with additional regression tests, including cross-broker access and incorrect overdue classification.

## Limitations and next increment

This is a local proof of concept using synthetic data, file-based snapshots, and demo authentication. It does not provide production identity management, automated ingestion, persistent receipt history, or transactional snapshot updates.

The next increment would be a controlled ingestion pipeline with source validation, immutable import records, atomic publication, and a clear history of carrier changes. That would improve freshness and auditability without changing the broker-facing receipt contract.

## Explanation for Operations

On November 9, Aurora receipt **A-R101** appeared overdue because the available export only covered payments through November 8. The customer had paid on November 9, but that payment was not yet included in the carrier data available to Cartera. After importing Aurora's November 10 export, the same receipt appeared as **Paid**, with carrier status `LIQUIDADO`, revision 2, and payment coverage through November 9. The receipt detail screen explains the coverage date so an adviser can understand why the status changed and avoid treating an outdated report as proof of nonpayment.