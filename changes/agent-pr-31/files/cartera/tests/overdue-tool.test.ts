import test from 'node:test';
import assert from 'node:assert/strict';
import { toolDefinition, overdueReceipts } from '../overdue-tool.ts';

test('defines a callable read-only receipts tool', () => {
  assert.equal(toolDefinition.name, 'overdue_receipts');
  assert.equal(toolDefinition.inputSchema.type, 'object');
});

test('returns the overdue USD receipt and leaves out the paid one', () => {
  const rows = [
    {
      broker: 'alder', carrier: 'Brújula', receiptId: 'B-R190', policyId: 'B-P190', customer: 'Workshop 90',
      amount: 50, currency: 'USD', status: 'Overdue', dueDate: '2026-09-01', revision: 1,
    },
    {
      broker: 'alder', carrier: 'Brújula', receiptId: 'B-R191', policyId: 'B-P191', customer: 'Workshop 91',
      amount: 25, currency: 'USD', status: 'Paid', dueDate: '2026-09-01', revision: 1,
    },
  ];
  const result = overdueReceipts({ broker: 'alder' }, { broker: 'alder' }, rows);
  assert.equal(result.count, 1);
  assert.equal(result.total, 50);
  assert.equal(result.receipts[0].receiptId, 'B-R190');
});
