
import test from 'node:test';
import assert from 'node:assert/strict';
import { receiptGuidance, receiptFreshness, displayDate } from '../model.ts';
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

test('all carriers use the same freshness heading', () => {
  const aurora = makeReceipt('Overdue');

  const brujula: Receipt = {
    ...aurora,
    carrier: 'Brújula',
    receiptId: 'B-R102',
    coverageThrough: undefined,
    observedAt: '2026-11-09',
  };

  const auroraFreshness = receiptFreshness(aurora);
  const brujulaFreshness = receiptFreshness(brujula);

  assert.equal(
    auroraFreshness.heading,
    'Information freshness',
  );

  assert.equal(
    brujulaFreshness.heading,
    'Information freshness',
  );
});

test('freshness distinguishes coverage from observation', () => {
  const aurora = receiptFreshness(
    makeReceipt('Overdue'),
  );

  const brujula = receiptFreshness({
    ...makeReceipt('Due'),
    carrier: 'Brújula',
    coverageThrough: undefined,
    observedAt: '2026-11-09',
  });

  assert.match(
    aurora.description,
    /Payment information is available through/,
  );

  assert.match(
    brujula.description,
    /last observed in the carrier records/,
  );

  assert.match(
    brujula.description,
    /has not provided a confirmed payment coverage date/,
  );
});

test('missing freshness evidence is communicated clearly', () => {
  const receipt: Receipt = {
    ...makeReceipt('Unknown'),
    coverageThrough: undefined,
    observedAt: undefined,
  };

  const freshness = receiptFreshness(receipt);

  assert.match(
    freshness.description,
    /date .* is unknown/,
  );
});


test('calendar dates do not change across broker time zones', () => {
  assert.equal(
    displayDate('2026-09-25', 'alder'),
    '25/09/2026',
  );

  assert.equal(
    displayDate('2026-11-01', 'alder'),
    '01/11/2026',
  );

  assert.equal(
    displayDate('2026-11-01', 'birch'),
    '01/11/2026',
  );
});
