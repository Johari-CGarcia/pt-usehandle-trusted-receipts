import test from 'node:test';
import assert from 'node:assert/strict';
import { selectRows, readSnapshot, displayDate } from '../model.ts';
import { parseCSV, statusOf } from '../import.ts';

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