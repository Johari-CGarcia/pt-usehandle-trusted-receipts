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
  amount: number;
  currency: string;
  dueDate: string;
  status: string;
  phone: string;
  revision: number;
  sourceStatus?: string;
  paidOn?: string | null;
};
export function readSnapshot(): Receipt[] {
  return JSON.parse(readFileSync(new URL('./data/snapshot.json', import.meta.url), 'utf8')).receipts;
}
export function selectRows(rows: Receipt[], broker: string, status = '', carrier = ''): Receipt[] {
  return rows.filter(row => row.broker === broker && (!status || row.status === status) && (!carrier || row.carrier === carrier));
}
export function summary(rows: Receipt[]) {
  return {
    receipts: rows.length,
    overdue: rows.filter(row => row.status !== 'Paid' && row.dueDate <= TODAY).length,
    outstanding: Math.round(rows.filter(row => row.status !== 'Paid').reduce((sum, row) => sum + row.amount, 0) * 100) / 100,
    collected: Math.round(rows.filter(row => row.status === 'Paid').reduce((sum, row) => sum + row.amount, 0) * 100) / 100,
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
export function money(value: number, currency: string, broker: Broker): string {
  return new Intl.NumberFormat(BROKERS[broker].locale, { style: 'currency', currency, currencyDisplay: 'code' }).format(value);
}
