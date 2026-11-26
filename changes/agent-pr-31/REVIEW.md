# Review: agent-pr-31

**Decision: Request changes**

1. The proposed read-only tool addresses a valid broker collections use case.
2. Its current tests pass, but they do not cover authorization or carrier-specific business rules.
3. **Blocking:** `overdueReceipts()` trusts `input.broker` and ignores the authenticated `context.broker`.
4. An Alder agent can therefore request Birch receipts, exposing another broker's data.
5. The added regression test expects cross-broker access to be rejected and fails against the proposed implementation.
6. Overdue selection uses `status !== 'Paid'` and the due date instead of the normalized `Overdue` status.
7. This ignores Brújula's grace period and may include Aurora receipts in reconciliation or reversal.
8. Unknown amounts are converted to zero, masking missing financial information.
9. The returned total combines currencies and units without exchange rates.
10. Before approval, enforce broker authorization, reuse trusted status rules, preserve unknown amounts, and remove or separate monetary totals by currency.

**Regression tests:** `review-test.test.ts` reproduces four failures against the proposed patch: cross-broker access, incorrect overdue selection, unknown amounts converted to zero, and mixed-currency aggregation. The two original tests pass, while all four additional regression tests fail.

To reproduce, apply `patch.diff` in a separate worktree based on `main`, then run:

`node --test changes/agent-pr-31/review-test.test.ts`

The failures are intentional and demonstrate why the PR requires changes before approval.