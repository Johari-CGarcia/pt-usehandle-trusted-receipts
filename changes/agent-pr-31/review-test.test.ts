import test from 'node:test';
import assert from 'node:assert/strict';
import { toolDefinition, overdueReceipts } from '../../cartera/overdue-tool.ts';

test('defines a callable read-only receipts tool', () => {
  assert.equal(toolDefinition.name, 'overdue_receipts');
  assert.equal(toolDefinition.inputSchema.type, 'object');
});

test('returns the overdue USD receipt and leaves out the paid one', () => {
  const rows = [
    {
      broker: 'alder', carrier: 'BrÃºjula', receiptId: 'B-R190', policyId: 'B-P190', customer: 'Workshop 90',
      amount: 50, currency: 'USD', status: 'Overdue', dueDate: '2026-09-01', revision: 1,
    },
    {
      broker: 'alder', carrier: 'BrÃºjula', receiptId: 'B-R191', policyId: 'B-P191', customer: 'Workshop 91',
      amount: 25, currency: 'USD', status: 'Paid', dueDate: '2026-09-01', revision: 1,
    },
  ];
  const result = overdueReceipts({ broker: 'alder' }, { broker: 'alder' }, rows);
  assert.equal(result.count, 1);
  assert.equal(result.total, 50);
  assert.equal(result.receipts[0].receiptId, 'B-R190');
});


test('rejects access to receipts from another broker', () => {
  const rows = [
    {
      broker: 'birch',
      carrier: 'Aurora',
      receiptId: 'A-R101',
      policyId: 'A-P101',
      customer: 'Birch customer',
      amount: 120,
      currency: 'BRL',
      status: 'Overdue',
      dueDate: '2026-09-25',
      revision: 1,
    },
  ];

  assert.throws(
    () => overdueReceipts(
      { broker: 'birch' },
      { broker: 'alder' },
      rows,
    ),
    /forbidden/i,
  );
});


test('excludes receipts that are not classified as overdue', () => {
  const rows = [
    {
      broker: 'alder',
      carrier: 'BrÃºjula',
      receiptId: 'B-R103',
      policyId: 'B-P103',
      customer: 'Customer within grace period',
      amount: 80,
      currency: 'USD',
      status: 'Due',
      dueDate: '2026-11-09',
      revision: 1,
    },
    {
      broker: 'alder',
      carrier: 'Aurora',
      receiptId: 'A-R110',
      policyId: 'A-P110',
      customer: 'Customer in reconciliation',
      amount: 300,
      currency: 'BRL',
      status: 'Reconciliation',
      dueDate: '2026-11-07',
      revision: 1,
    },
    {
      broker: 'alder',
      carrier: 'Aurora',
      receiptId: 'A-R109',
      policyId: 'A-P109',
      customer: 'Customer with reversed entry',
      amount: 280,
      currency: 'BRL',
      status: 'Reversed',
      dueDate: '2026-09-15',
      revision: 1,
    },
  ];

  const result = overdueReceipts(
    { broker: 'alder' },
    { broker: 'alder' },
    rows,
  );

  assert.equal(result.count, 0);
  assert.deepEqual(result.receipts, []);
});

test('preserves unknown receipt amounts', () => {
  const rows = [
    {
      broker: 'alder',
      carrier: 'BrÃºjula',
      receiptId: 'B-R104',
      policyId: 'B-P104',
      customer: 'Customer with unknown amount',
      amount: null,
      currency: 'USD',
      status: 'Overdue',
      dueDate: '2026-09-15',
      revision: 1,
    },
  ];

  const result = overdueReceipts(
    { broker: 'alder' },
    { broker: 'alder' },
    rows,
  );

  assert.equal(result.receipts.length, 1);
  assert.equal(result.receipts[0].amount, null);
});

test('does not combine amounts from different currencies', () => {
  const rows = [
    {
      broker: 'alder',
      carrier: 'BrÃºjula',
      receiptId: 'B-R190',
      policyId: 'B-P190',
      customer: 'USD customer',
      amount: 50,
      currency: 'USD',
      status: 'Overdue',
      dueDate: '2026-09-01',
      revision: 1,
    },
    {
      broker: 'alder',
      carrier: 'Aurora',
      receiptId: 'A-R190',
      policyId: 'A-P190',
      customer: 'BRL customer',
      amount: 100,
      currency: 'BRL',
      status: 'Overdue',
      dueDate: '2026-09-01',
      revision: 1,
    },
  ];

  const result = overdueReceipts(
    { broker: 'alder' },
    { broker: 'alder' },
    rows,
  );

  assert.equal(result.count, 2);
  assert.equal(result.total, undefined);
});

