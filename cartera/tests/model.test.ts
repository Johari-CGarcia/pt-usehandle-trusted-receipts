import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { selectRows, readSnapshot, displayDate, summary } from '../model.ts';
import { parseCSV, statusOf, buildSnapshot, getAuroraExportDate } from '../import.ts';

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
  assert.equal(receipt.observedAt, '2026-11-10T15:00:00Z');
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
test('Aurora receipts preserve export coverage metadata', () => {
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

  const receipts = buildSnapshot(
    portal,
    aurora,
    [],
    [],
    { auroraExportDate: '2026-11-10' },
  );

  const receipt = receipts.find(
    row =>
      row.broker === 'alder' &&
      row.carrier === 'Aurora' &&
      row.receiptId === 'A-R101',
  );

  assert.ok(receipt);
  assert.equal(receipt.coverageThrough, '2026-11-09');
});
test('Aurora export date is extracted from filename', () => {
  assert.equal(
    getAuroraExportDate('fixtures/aurora/receipts-2026-11-09.csv'),
    '2026-11-09',
  );

  assert.equal(
    getAuroraExportDate('fixtures/aurora/receipts-2026-11-10.csv'),
    '2026-11-10',
  );
});
test('Aurora rejects invalid export filenames and dates', () => {
  assert.throws(
    () => getAuroraExportDate('fixtures/aurora/receipts.csv'),
    /Invalid Aurora export filename/,
  );

  assert.throws(
    () => getAuroraExportDate('fixtures/aurora/receipts-2026-02-30.csv'),
    /Invalid Aurora export date/,
  );
});
test('Brújula preserves UDI amounts and unknown amounts', () => {
  const portal = {
    source_as_of: '2026-11-10T15:00:00Z',
    brokers: {
      alder: {
        receipts: [
          {
            receipt_id: 'B-UDI',
            policy_id: 'P-UDI',
            customer: 'UDI customer',
            amount: '1500.00',
            currency: 'UDI',
            due_date: '2026-11-20',
            status: 'pending',
            paid_on: null,
            revision: 1,
            revisions: [],
          },
          {
            receipt_id: 'B-TBD',
            policy_id: 'P-TBD',
            customer: 'Unknown amount customer',
            amount: 'TBD',
            currency: 'USD',
            due_date: '2026-11-20',
            status: 'pending',
            paid_on: null,
            revision: 1,
            revisions: [],
          },
        ],
      },
      birch: { receipts: [] },
    },
  };

  const receipts = buildSnapshot(portal, [], [], []);
  const udi = receipts.find(row => row.receiptId === 'B-UDI');
  const unknown = receipts.find(row => row.receiptId === 'B-TBD');

  assert.ok(udi);
  assert.ok(unknown);

  assert.equal(udi.amount, 1500);
  assert.equal(udi.currency, 'UDI');

  assert.equal(unknown.amount, null);
  assert.equal(unknown.currency, 'USD');
});
test('summary counts trusted states without mixing currencies', () => {
  const portal = {
    source_as_of: '2026-11-10T15:00:00Z',
    brokers: {
      alder: { receipts: [] },
      birch: { receipts: [] },
    },
  };

  const csv = readFileSync(
    new URL('../../fixtures/aurora/receipts-2026-11-10.csv', import.meta.url),
    'utf8',
  );

  const rows = buildSnapshot(portal, parseCSV(csv, ';'), [], [], {
    auroraExportDate: '2026-11-10',
  });

  const totals = summary(rows);

  assert.equal(totals.receipts, rows.length);
  assert.equal(
    totals.confirmedPaid,
    rows.filter(row => row.status === 'Paid').length,
  );
  assert.equal(
    totals.overdue,
    rows.filter(row => row.status === 'Overdue').length,
  );
  assert.equal(
    totals.needsReview,
    rows.filter(row =>
      ['Reconciliation', 'Reversed', 'Unknown'].includes(row.status),
    ).length,
  );

  assert.equal('outstanding' in totals, false);
  assert.equal('collected' in totals, false);
});