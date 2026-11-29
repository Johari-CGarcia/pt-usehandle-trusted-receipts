
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('Aurora payment dates are normalized for every broker', () => {
  const directory = mkdtempSync(join(tmpdir(), 'cartera-dates-'));
  const output = join(directory, 'snapshot.json');

  try {
    execFileSync(process.execPath, [
      'cartera/import.ts',
      '--aurora',
      'fixtures/aurora/receipts-2026-11-10.csv',
      '--portal',
      'lab/brujula-2026-11-10.json',
      '--output',
      output,
    ]);

    const snapshot = JSON.parse(readFileSync(output, 'utf8'));

    for (const broker of ['alder', 'birch']) {
      const receipt = snapshot.receipts.find(
        (row: { broker: string; carrier: string; receiptId: string }) =>
          row.broker === broker &&
          row.carrier === 'Aurora' &&
          row.receiptId === 'A-R101',
      );

      assert.ok(receipt);
      assert.equal(receipt.status, 'Paid');
      assert.equal(receipt.paidOn, '2026-11-09');
      assert.equal(receipt.revision, 2);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
