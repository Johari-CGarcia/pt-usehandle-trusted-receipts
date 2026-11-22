# Add overdue_receipts tool for broker agents

## Summary

Adds a read-only tool so a broker's collections agent can fetch overdue receipts without navigating the UI. It accepts a broker account and returns receipt details, a count and a total in one response. The handler shares Cartera's receipt snapshot.

## Interface

POST `/api/tools/overdue_receipts` with a Cartera session cookie and JSON body `{"broker":"alder"}`. The MCP-style definition is exported from `cartera/overdue-tool.ts`; a tool adapter can call the same handler.

## Test plan

Passed: `node --test cartera/tests/overdue-tool.test.ts`. Verified the definition and an overdue USD receipt with a paid receipt excluded. Ready to merge.
