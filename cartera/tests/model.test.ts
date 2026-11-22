import test from 'node:test';
import assert from 'node:assert/strict';
import { selectRows, readSnapshot, displayDate } from '../model.ts';
import { parseCSV, statusOf } from '../import.ts';

test('snapshot has both broker workspaces', () => {
  const rows = readSnapshot();
  assert.ok(selectRows(rows,'alder').length >= 20);
  assert.ok(selectRows(rows,'birch').length >= 20);
  assert.ok(selectRows(rows,'alder').every(r=>r.broker==='alder'));
});
test('CSV reads delimiters inside quoted text', () => {
  assert.deepEqual(parseCSV('id;label\n1;"one;two"\n',';'),[{id:'1',label:'one;two'}]);
  assert.throws(()=>parseCSV('id;label\n1\n',';'));
});
test('settled carrier status reaches Paid', () => {
  assert.equal(statusOf('LIQUIDADO','2026-10-01'),'Paid');
  assert.ok(displayDate('2026-11-10','alder').length > 0);
});
