import { readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { TODAY } from './model.ts';
import type { Broker, Receipt } from './model.ts';

type CSVRow = Record<string, string>;
type PortalReceipt = {
  receipt_id: string;
  policy_id: string;
  customer: string;
  amount: string;
  currency: string;
  due_date: string;
  status: string;
  paid_on: string | null;
  revision: number;
  revisions: { revision: number; amount: string; status: string; observed_at: string }[];
};
type Portal = {
  source_as_of: string;
  brokers: Record<Broker, { receipts: PortalReceipt[] }>;
};
type StatusInput = {
  carrier: 'Brújula' | 'Aurora';
  sourceStatus: string;
  dueDate: string;
};
type ImportOptions = {
  auroraExportDate?: string;
};

// Extract and validate the export date from Aurora's filename.
export function getAuroraExportDate(filePath: string): string {
  const match = basename(filePath).match(
    /^receipts-(\d{4}-\d{2}-\d{2})\.csv$/,
  );

  if (!match) {
    throw new Error(`Invalid Aurora export filename: ${filePath}`);
  }

  const date = match[1];
  const parsed = new Date(`${date}T00:00:00Z`);

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new Error(`Invalid Aurora export date: ${date}`);
  }

  return date;
}

export function parseCSV(text: string, delimiter = ','): CSVRow[] {
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (character === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (character === delimiter && !quoted) {
      row.push(cell);
      cell = '';
    } else if (character === '\n' && !quoted) {
      row.push(cell.replace(/\r$/, ''));
      records.push(row);
      row = [];
      cell = '';
    } else {
      cell += character;
    }
  }
  if (quoted) throw new Error('Unclosed CSV field');
  if (cell || row.length) {
    row.push(cell);
    records.push(row);
  }
  const header = records.shift() || [];
  return records.filter(record => record.some(Boolean)).map(record => {
    if (record.length !== header.length) throw new Error('CSV column count does not match header');
    return Object.fromEntries(header.map((name, i) => [name, record[i]]));
  });
}

export function statusOf({
  carrier,
  sourceStatus,
  dueDate,
}: StatusInput): string {
  // Only the carrier can confirm a settled payment.
  if (sourceStatus === 'paid' || sourceStatus === 'LIQUIDADO') {
    return 'Paid';
  }

  // Aurora has intermediate states that must not be treated as debt.
  if (carrier === 'Aurora') {
    if (sourceStatus === 'EM_CONCILIACAO') return 'Reconciliation';
    if (sourceStatus === 'ESTORNADO') return 'Reversed';
    if (sourceStatus !== 'EM_ABERTO') return 'Unknown';
  } else if (sourceStatus !== 'pending') {
    return 'Unknown';
  }

  // Date-only values must not depend on the computer's timezone.
  const due = new Date(`${dueDate}T00:00:00Z`);

  if (carrier === 'Brújula') {
    due.setUTCDate(due.getUTCDate() + 30);
  }

  const lastPaymentDay = due.toISOString().slice(0, 10);

  return TODAY > lastPaymentDay ? 'Overdue' : 'Due';
}

export function buildSnapshot(portal: Portal, aurora: CSVRow[], contacts: CSVRow[], notes: CSVRow[], options: ImportOptions = {}): Receipt[] {
  const output: Receipt[] = [];
  for (const broker of ['alder', 'birch'] as Broker[]) {
    for (const source of portal.brokers[broker].receipts) {
      // Use the highest carrier revision, regardless of the order received.
      const latestRevision = source.revisions.reduce(
        (latest, current) =>
          current.revision > latest.revision ? current : latest,
        source.revisions[0],
      );
      const row = latestRevision
        ? { ...source, ...latestRevision }
        : source;
      const contact = contacts.find(item =>
        item.broker === broker && item.policy_id === row.policy_id && item.carrier.includes('jula')
      );
      const note = notes.find(item => item.broker === broker && item.receipt_id === row.receipt_id);
      output.push({
        broker,
        carrier: contact?.carrier || 'Brújula',
        receiptId: row.receipt_id,
        policyId: row.policy_id,
        customer: row.customer,
        amount: row.amount === 'TBD' ? null : Number(row.amount),
        currency: row.currency,
        dueDate: row.due_date,
        status: statusOf({
          carrier: 'Brújula',
          sourceStatus: row.status,
          dueDate: row.due_date,
        }),
        phone: contact?.phone || '',
        revision: row.revision,
        observedAt: latestRevision?.observed_at ?? portal.source_as_of,
        sourceStatus: row.status,
        paidOn: row.paid_on,
      });
    }
  }

  // Aurora exports cover payments through the previous calendar day.
  const coverageThrough = options.auroraExportDate
    ? new Date(`${options.auroraExportDate}T00:00:00Z`)
    : null;

  coverageThrough?.setUTCDate(coverageThrough.getUTCDate() - 1);

  const auroraCoverageThrough = coverageThrough
    ? coverageThrough.toISOString().slice(0, 10)
    : undefined;

  // Keep one Aurora receipt per broker and receipt ID.
  const latestAurora = new Map<string, CSVRow>();

  for (const row of aurora) {
    const key = JSON.stringify([row.corretora, row.id_cobranca]);
    const previous = latestAurora.get(key);

    if (!previous) {
      latestAurora.set(key, row);
      continue;
    }

    const currentRevision = Number(row.revisao);
    const previousRevision = Number(previous.revisao);

    if (currentRevision > previousRevision) {
      latestAurora.set(key, row);
    } else if (
      currentRevision === previousRevision &&
      JSON.stringify(row) !== JSON.stringify(previous)
    ) {
      throw new Error(
        `Conflicting Aurora rows for ${key} at revision ${row.revisao}`,
      );
    }
  }
  for (const row of latestAurora.values()) {
    const [day, month, year] = row.vencimento.split('/');
    const dueDate = `${year}-${month}-${day}`;
    const paidOn = row.data_pagamento
      ? row.data_pagamento.split('/').reverse().join('-')
      : null;
    const contact = contacts.find(item =>
      item.broker === row.corretora && item.policy_id === row.numero_apolice && item.carrier === 'Aurora'
    );
    output.push({
      broker: row.corretora as Broker,
      carrier: 'Aurora',
      receiptId: row.id_cobranca,
      policyId: row.numero_apolice,
      customer: row.cliente,
      amount: Number(row.valor_parcela.replaceAll('.', '').replace(',', '.')) || 0,
      currency: row.moeda,
      dueDate,
      status: statusOf({
        carrier: 'Aurora',
        sourceStatus: row.status_cobranca,
        dueDate,
      }),
      phone: contact?.phone || '',
      revision: Number(row.revisao),
      coverageThrough: auroraCoverageThrough,
      sourceStatus: row.status_cobranca,
      paidOn,
    });
  }
  return output;
}

export function main(args = process.argv.slice(2)) {
  const option = (name: string, fallback: string) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
  const read = (name: string) => readFileSync(resolve(name), 'utf8');
  const portal: Portal = JSON.parse(read(option('--portal', 'lab/brujula-2026-11-09.json')));
  const auroraFile = option(
    '--aurora',
    'fixtures/aurora/receipts-2026-11-09.csv',
  );

  const auroraExportDate = getAuroraExportDate(auroraFile);

  const receipts = buildSnapshot(
    portal,
    parseCSV(read(auroraFile), ';'),
    parseCSV(read('fixtures/crm/contacts.csv')),
    parseCSV(read('fixtures/crm/notes.csv')),
    { auroraExportDate },
  );
  const output = option('--output', new URL('./data/snapshot.json', import.meta.url).pathname);
  // The snapshot timestamp follows the portal observation, not wall-clock execution.
  const snapshot = { importedAt: portal.source_as_of, receipts };
  writeFileSync(resolve(output), JSON.stringify(snapshot, null, 2) + '\n');
  console.log(`Imported ${receipts.length} receipt rows.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
