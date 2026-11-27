
import test from 'node:test';
import assert from 'node:assert/strict';
import { receiptGuidance } from '../model.ts';
import type { Receipt } from '../model.ts';

function makeReceipt(status: string): Receipt {
  return {
    broker: 'alder',
    carrier: 'Aurora',
    receiptId: 'A-R101',
    policyId: 'A-P101',
    customer: 'Test customer',
    amount: 120,
    currency: 'BRL',
    dueDate: '2026-11-09',
    status,
    phone: '',
    revision: 1,
    coverageThrough: '2026-11-08',
    sourceStatus: 'EM_ABERTO',
    paidOn: null,
  };
}

test('confirmed payments require no collection action', () => {
  const guidance = receiptGuidance(makeReceipt('Paid'));

  assert.equal(guidance.headline, 'Payment confirmed');
  assert.equal(guidance.action, 'No collection action needed');
});

test('overdue receipts require verification before contact', () => {
  const guidance = receiptGuidance(makeReceipt('Overdue'));

  assert.equal(guidance.headline, 'Payment not confirmed');
  assert.equal(
    guidance.action,
    'Verify before contacting the customer',
  );
});

test('due receipts remain under monitoring', () => {
  const guidance = receiptGuidance(makeReceipt('Due'));

  assert.equal(guidance.action, 'Monitor payment');
});

test('reconciliation does not imply failed payment', () => {
  const guidance = receiptGuidance(makeReceipt('Reconciliation'));

  assert.equal(
    guidance.headline,
    'Payment confirmation pending',
  );
  assert.equal(
    guidance.action,
    'Wait for carrier confirmation',
  );
});

test('reversed payments require review', () => {
  const guidance = receiptGuidance(makeReceipt('Reversed'));

  assert.equal(
    guidance.action,
    'Request review before taking action',
  );
});

test('unknown statuses require verification', () => {
  const guidance = receiptGuidance(makeReceipt('Unknown'));

  assert.equal(guidance.action, 'Request verification');
});