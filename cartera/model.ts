import { readFileSync } from 'node:fs';
export const CLOCK = '2026-11-10T09:00:00-06:00';
export const TODAY = '2026-11-10';
export const BROKERS = {
  alder: { locale: 'es-MX', timeZone: 'America/Mexico_City' },
  birch: { locale: 'pt-BR', timeZone: 'America/Sao_Paulo' },
};
export type Broker = keyof typeof BROKERS;
export type Receipt = {
  broker: Broker;
  carrier: string;
  receiptId: string;
  policyId: string;
  customer: string;
  amount: number | null;
  currency: string;
  dueDate: string;
  status: string;
  phone: string;
  revision: number;
  observedAt?: string;
  coverageThrough?: string;
  sourceStatus?: string;
  paidOn?: string | null;
};
export function readSnapshot(): Receipt[] {
  return JSON.parse(readFileSync(new URL('./data/snapshot.json', import.meta.url), 'utf8')).receipts;
}
export function selectRows(rows: Receipt[], broker: string, status = '', carrier = ''): Receipt[] {
  return rows.filter(row => row.broker === broker && (!status || row.status === status) && (!carrier || row.carrier === carrier));
}
export function findReceipt(
  rows: Receipt[],
  broker: Broker,
  carrier: string,
  receiptId: string,
): Receipt | undefined {
  return rows.find(row =>
    row.broker === broker &&
    row.carrier === carrier &&
    row.receiptId === receiptId
  );
}
export function summary(rows: Receipt[]) {
  return {
    receipts: rows.length,
    overdue: rows.filter(row => row.status === 'Overdue').length,
    due: rows.filter(row => row.status === 'Due').length,
    confirmedPaid: rows.filter(row => row.status === 'Paid').length,
    needsReview: rows.filter(row =>
      ['Reconciliation', 'Reversed', 'Unknown'].includes(row.status)
    ).length,
  };
}
export function callList(rows: Receipt[]) {
  return rows.filter(row => row.status === 'Overdue');
}
export function displayDate(value: string, broker: Broker): string {
  return new Intl.DateTimeFormat(BROKERS[broker].locale, {
    timeZone: BROKERS[broker].timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(value));
}
export function money(
  value: number | null,
  currency: string,
  broker: Broker,
): string {
  if (value === null) {
    return 'Amount unavailable';
  }

  if (currency === 'UDI') {
    return `${new Intl.NumberFormat(BROKERS[broker].locale, {
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
    }).format(value)} UDI`;
  }

  return new Intl.NumberFormat(BROKERS[broker].locale, {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
  }).format(value);
}
