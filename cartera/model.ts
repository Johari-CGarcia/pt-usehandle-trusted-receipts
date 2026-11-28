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
export type ReceiptGuidance = {
  headline: string;
  action: string;
  explanation: string;
};
export type ReceiptFreshness = {
  heading: string;
  description: string;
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
export function receiptGuidance(receipt: Receipt): ReceiptGuidance {
  switch (receipt.status) {
    case 'Paid':
      return {
        headline: 'Payment confirmed',
        action: 'No collection action needed',
        explanation:
          'The carrier confirms that this receipt has been paid.',
      };

    case 'Overdue':
      return {
        headline: 'Payment not confirmed',
        action: 'Verify before contacting the customer',
        explanation:
          'The receipt is overdue under the carrier rules, but a recent payment may not yet appear in the available evidence.',
      };

    case 'Due':
      return {
        headline: 'Payment still open',
        action: 'Monitor payment',
        explanation:
          'The receipt is still within the allowed payment period.',
      };

    case 'Reconciliation':
      return {
        headline: 'Payment confirmation pending',
        action: 'Wait for carrier confirmation',
        explanation:
          'The carrier is reconciling this payment. It is not yet confirmed as settled.',
      };

    case 'Reversed':
      return {
        headline: 'Payment entry reversed',
        action: 'Request review before taking action',
        explanation:
          'The carrier reversed a payment entry. The available evidence does not establish whether the receipt must be collected again.',
      };

    default:
      return {
        headline: 'Payment status uncertain',
        action: 'Request verification',
        explanation:
          'The available carrier evidence is insufficient to determine the payment status.',
      };
  }
}
export function receiptFreshness(
  receipt: Receipt,
): ReceiptFreshness {
  const heading = 'Information freshness';

  if (receipt.coverageThrough) {
    return {
      heading,
      description:
        `Payment information is available through ${receipt.coverageThrough}. ` +
        'Payments made after this date may not yet be reflected.',
    };
  }

  if (receipt.observedAt) {
    return {
      heading,
      description:
        `This receipt was last observed in the carrier records on ${receipt.observedAt}. ` +
        'The carrier has not provided a confirmed payment coverage date.',
    };
  }

  return {
    heading,
    description:
      'The date of the available carrier information is unknown. ' +
      'Verify the payment status before taking action.',
  };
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
    timeZone: 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(`${value}T00:00:00Z`));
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
