import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { selectRows, readSnapshot, displayDate } from '../model.ts';
import { parseCSV, statusOf, buildSnapshot } from '../import.ts';

test('snapshot has both broker workspaces', () => {
  const rows = readSnapshot();
  assert.ok(selectRows(rows, 'alder').length >= 20);
  assert.ok(selectRows(rows, 'birch').length >= 20);
  assert.ok(selectRows(rows, 'alder').every(r => r.broker === 'alder'));
});
test('CSV reads delimiters inside quoted text', () => {
  assert.deepEqual(parseCSV('id;label\n1;"one;two"\n', ';'), [{ id: '1', label: 'one;two' }]);
  assert.throws(() => parseCSV('id;label\n1\n', ';'));
});
test('settled carrier status reaches Paid', () => {
  assert.equal(statusOf({
    carrier: 'Aurora',
    sourceStatus: 'LIQUIDADO',
    dueDate: '2026-10-01',
  }), 'Paid');
  assert.ok(displayDate('2026-11-10', 'alder').length > 0);
});
test('Brujula receipt within grace period is not overdue', () => {
  const result = statusOf({
    carrier: 'Brújula',
    sourceStatus: 'pending',
    dueDate: '2026-11-09',
  });

  assert.equal(result, 'Due');
});
test('Brujula receipt after grace period is overdue', () => {
  const result = statusOf({
    carrier: 'Brújula',
    sourceStatus: 'pending',
    dueDate: '2026-10-01',
  });

  assert.equal(result, 'Overdue');
});
test('Aurora receipt has no additional grace period', () => {
  const result = statusOf({
    carrier: 'Aurora',
    sourceStatus: 'EM_ABERTO',
    dueDate: '2026-11-09',
  });

  assert.equal(result, 'Overdue');
});
test('Brújula imports the highest receipt revision', () => {
  const portal = {
    source_as_of: '2026-11-10T15:00:00Z',
    brokers: {
      alder: {
        receipts: [{
          receipt_id: 'B-R107',
          policy_id: 'B-P107',
          customer: 'Transportes Altiplano',
          amount: '135.00',
          currency: 'USD',
          due_date: '2026-11-20',
          status: 'pending',
          paid_on: null,
          revision: 2,
          revisions: [
            {
              revision: 1,
              amount: '120.00',
              status: 'pending',
              observed_at: '2026-11-09T15:00:00Z',
            },
            {
              revision: 2,
              amount: '135.00',
              status: 'pending',
              observed_at: '2026-11-10T15:00:00Z',
            },
          ],
        }],
      },
      birch: { receipts: [] },
    },
  };

  const receipts = buildSnapshot(portal, [], [], []);
  const receipt = receipts[0];

  assert.equal(receipts.length, 1);
  assert.equal(receipt.receiptId, 'B-R107');
  assert.equal(receipt.revision, 2);
  assert.equal(receipt.amount, 135);
});

test('Aurora imports duplicate receipt rows only once per broker', () => {
  const csv = readFileSync(
    new URL('../../fixtures/aurora/receipts-2026-11-10.csv', import.meta.url),
    'utf8',
  );

  const aurora = parseCSV(csv, ';');

  const portal = {
    source_as_of: '2026-11-10T15:00:00Z',
    brokers: {
      alder: { receipts: [] },
      birch: { receipts: [] },
    },
  };

  const receipts = buildSnapshot(portal, aurora, [], []);

  const alder = receipts.filter(
    row => row.broker === 'alder' &&
      row.carrier === 'Aurora' &&
      row.receiptId === 'A-R106',
  );

  const birch = receipts.filter(
    row => row.broker === 'birch' &&
      row.carrier === 'Aurora' &&
      row.receiptId === 'A-R106',
  );

  assert.equal(alder.length, 1);
  assert.equal(alder[0].amount, 220);
  assert.equal(alder[0].revision, 1);

  assert.equal(birch.length, 1);
  assert.equal(birch[0].customer, 'Cooperativa Vale Verde');
});

test('Aurora selects the highest revision regardless of row order', () => {
  const csv = readFileSync(
    new URL('../../fixtures/aurora/receipts-2026-11-10.csv', import.meta.url),
    'utf8',
  );

  const original = parseCSV(csv, ';').find(
    row => row.corretora === 'alder' && row.id_cobranca === 'A-R106',
  );

  assert.ok(original);

  const older = { ...original, revisao: '1', valor_parcela: '220,00' };
  const newer = { ...original, revisao: '2', valor_parcela: '250,00' };

  const portal = {
    source_as_of: '2026-11-10T15:00:00Z',
    brokers: {
      alder: { receipts: [] },
      birch: { receipts: [] },
    },
  };

  // The older revision arrives after the newer one.
  const receipts = buildSnapshot(portal, [newer, older], [], []);

  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].revision, 2);
  assert.equal(receipts[0].amount, 250);
});
test('Aurora rejects conflicting rows with the same revision', () => {
  const csv = readFileSync(
    new URL('../../fixtures/aurora/receipts-2026-11-10.csv', import.meta.url),
    'utf8',
  );

  const original = parseCSV(csv, ';').find(
    row => row.corretora === 'alder' && row.id_cobranca === 'A-R106',
  );

  assert.ok(original);

  const conflicting = {
    ...original,
    valor_parcela: '250,00',
  };

  const portal = {
    source_as_of: '2026-11-10T15:00:00Z',
    brokers: {
      alder: { receipts: [] },
      birch: { receipts: [] },
    },
  };

  assert.throws(
    () => buildSnapshot(portal, [original, conflicting], [], []),
    /Conflicting Aurora rows/,
  );
});