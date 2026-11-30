
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  receiptGuidance,
  receiptEvidence,
  carrierDisplayName,
  displayDate,
  selectRows,
  paymentTerms,
} from '../model.ts';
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

// 1. Paid (Pagado)
test('confirmed payments require no collection action', () => {
  const guidance = receiptGuidance(makeReceipt('Paid'));

  assert.equal(guidance.confirmation, 'Confirmed');
  assert.equal(guidance.headline, 'Payment confirmed');
  assert.equal(guidance.action, 'No collection action needed');
});

// 2. Overdue (Vencido)
test('overdue receipts with stale payment evidence require verification', () => {
  const guidance = receiptGuidance(makeReceipt('Overdue'));

  assert.equal(guidance.confirmation, 'Not confirmed');
  assert.equal(guidance.headline, 'Payment not confirmed');
  assert.equal(
    guidance.action,
    'Verify recent payments before collection',
  );
});

// 3. Due (Pendiente dentro del plazo)
test('due receipts remain in scheduled follow-up', () => {
  const guidance = receiptGuidance(makeReceipt('Due'));

  assert.equal(guidance.confirmation, 'Not confirmed');
  assert.equal(guidance.headline, 'Payment not confirmed');
  assert.equal(guidance.action, 'Scheduled payment follow-up');
});

// 4. Reconciliation (En conciliación)
test('reconciliation holds collection until confirmation', () => {
  const guidance = receiptGuidance(makeReceipt('Reconciliation'));

  assert.equal(guidance.confirmation, 'Pending confirmation');
  assert.equal(guidance.headline, 'Payment confirmation pending');
  assert.equal(guidance.action, 'Hold collection');
});

// 5. Reversed (Movimiento revertido)
test('reversed payments require review', () => {
  const guidance = receiptGuidance(makeReceipt('Reversed'));

  assert.equal(guidance.confirmation, 'Requires review');
  assert.equal(guidance.headline, 'Payment requires review');
  assert.equal(guidance.action, 'Escalate for review');
});

// 6. Unknown (Desconocido)
test('unknown statuses require verification', () => {
  const guidance = receiptGuidance(makeReceipt('Unknown'));

  assert.equal(guidance.confirmation, 'Unknown');
  assert.equal(guidance.headline, 'Payment status unknown');
  assert.equal(guidance.action, 'Escalate for verification');
});

// 7.
test('payment coverage evidence explains its date and limitations', () => {
  const receipt = makeReceipt('Overdue');

  const evidence = receiptEvidence(receipt);

  assert.equal(
    evidence.lastCarrierObservation,
    'Not provided',
  );

  assert.equal(
    evidence.paymentsCoveredThrough,
    '08/11/2026',
  );

  assert.match(
    evidence.notice,
    /covers payments through 08\/11\/2026/,
  );

  assert.match(
    evidence.notice,
    /Later payments may not yet appear/,
  );
});

// 8.
test('observation does not imply payment coverage', () => {
  const receipt: Receipt = {
    ...makeReceipt('Due'),
    carrier: 'Brújula',
    coverageThrough: undefined,
    observedAt: '2026-11-09T15:00:00Z',
  };

  const evidence = receiptEvidence(receipt);

  assert.equal(
    evidence.lastCarrierObservation,
    '09/11/2026',
  );

  assert.equal(
    evidence.paymentsCoveredThrough,
    'Not provided',
  );

  assert.match(
    evidence.notice,
    /A payment coverage date is not available/,
  );
});

// 9.
test('missing payment evidence is communicated without assumptions', () => {
  const receipt: Receipt = {
    ...makeReceipt('Unknown'),
    coverageThrough: undefined,
    observedAt: undefined,
  };

  const evidence = receiptEvidence(receipt);

  assert.equal(
    evidence.lastCarrierObservation,
    'Not provided',
  );

  assert.equal(
    evidence.paymentsCoveredThrough,
    'Not provided',
  );

  assert.match(
    evidence.notice,
    /does not include an observation date/,
  );
});

// 10. El vencimiento no cambia por la zona horaria del broker.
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

// 11. El mismo estado genera la misma recomendacion.
// No importa de que aseguradora provenga el recibo.
test('the same normalized status produces identical guidance across carriers', () => {
  const aurora = makeReceipt('Overdue');

  const brujula: Receipt = {
    ...aurora,
    carrier: 'Brújula',
    receiptId: 'B-R101',
    sourceStatus: 'pending',
    coverageThrough: undefined,
    observedAt: '2026-11-09T15:00:00Z',
  };

  assert.deepEqual(
    receiptGuidance(aurora),
    receiptGuidance(brujula),
  );
});

// 12. Due y Overdue no tienen pago confirmado,
// pero requieren gestiones diferentes.
test('due and overdue require different workflows without confirmed payment', () => {
  const due = receiptGuidance(makeReceipt('Due'));
  const overdue = receiptGuidance(makeReceipt('Overdue'));

  assert.equal(due.confirmation, 'Not confirmed');
  assert.equal(overdue.confirmation, 'Not confirmed');

  assert.equal(
    due.action,
    'Scheduled payment follow-up',
  );

  assert.equal(
    overdue.action,
    'Verify recent payments before collection',
  );

  assert.notEqual(due.action, overdue.action);
});

test('carrier aliases share a display name without changing source identity', () => {
  assert.equal(
    carrierDisplayName('Brújula'),
    'Brújula',
  );

  assert.equal(
    carrierDisplayName('Brujula Seguros'),
    'Brújula',
  );

  assert.equal(
    carrierDisplayName('Aurora'),
    'Aurora',
  );
});

test('carrier alias filters include both original names', () => {
  const receipts: Receipt[] = [
    {
      ...makeReceipt('Due'),
      carrier: 'Brújula',
      receiptId: 'B-R101',
    },
    {
      ...makeReceipt('Due'),
      carrier: 'Brujula Seguros',
      receiptId: 'B-R102',
    },
    {
      ...makeReceipt('Overdue'),
      carrier: 'Aurora',
      receiptId: 'A-R101',
    },
  ];

  const filtered = selectRows(
    receipts,
    'alder',
    '',
    'Brújula',
  );

  assert.equal(filtered.length, 2);

  assert.deepEqual(
    filtered.map(row => row.receiptId),
    ['B-R101', 'B-R102'],
  );

  assert.equal(
    selectRows(receipts, 'alder', '', 'Brujula Seguros').length,
    2,
  );
});

test('Brújula payment terms include the documented 30-day grace period', () => {
  const terms = paymentTerms('Brújula', '2026-11-09');

  assert.deepEqual(terms, {
    dueDate: '2026-11-09',
    graceDays: 30,
    paymentDeadline: '2026-12-09',
    phase: 'Within grace period',
  });
});

test('carrier aliases use the same payment terms', () => {
  assert.deepEqual(
    paymentTerms('Brujula Seguros', '2026-11-09'),
    paymentTerms('Brújula', '2026-11-09'),
  );
});

test('payment terms distinguish original period, last grace day and expiry', () => {
  assert.equal(
    paymentTerms('Brújula', '2026-11-09', '2026-11-09').phase,
    'Within original term',
  );

  assert.equal(
    paymentTerms('Brújula', '2026-11-09', '2026-12-09').phase,
    'Within grace period',
  );

  assert.equal(
    paymentTerms('Brújula', '2026-11-09', '2026-12-10').phase,
    'Payment deadline passed',
  );
});

test('Aurora has no additional grace period', () => {
  assert.deepEqual(
    paymentTerms('Aurora', '2026-09-25'),
    {
      dueDate: '2026-09-25',
      graceDays: 0,
      paymentDeadline: '2026-09-25',
      phase: 'Payment deadline passed',
    },
  );
});

test('overdue receipts without payment coverage require verification', () => {
  const receipt: Receipt = {
    ...makeReceipt('Overdue'),
    coverageThrough: undefined,
  };

  const guidance = receiptGuidance(receipt);

  assert.equal(
    guidance.action,
    'Verify recent payments before collection',
  );
});

test('overdue receipts with current payment coverage allow collection follow-up', () => {
  const receipt: Receipt = {
    ...makeReceipt('Overdue'),
    coverageThrough: '2026-11-10',
  };

  const guidance = receiptGuidance(receipt);

  assert.equal(
    guidance.confirmation,
    'Not confirmed',
  );

  assert.equal(
    guidance.action,
    'Collection follow-up',
  );
});
