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
  confirmation:
    | 'Confirmed'
    | 'Not confirmed'
    | 'Pending confirmation'
    | 'Requires review'
    | 'Unknown';
  headline: string;
  action: string;
  explanation: string;
};
export type ReceiptEvidence = {
  lastCarrierObservation: string;
  paymentsCoveredThrough: string;
  notice: string;
};
export const PAYMENT_RULES = {
  'Brújula': { graceDays: 30 },
  Aurora: { graceDays: 0 },
} as const;
export type PaymentPhase =
  | 'Within original term'
  | 'Within grace period'
  | 'Payment deadline passed';
export type PaymentTerms = {
  dueDate: string;
  graceDays: number;
  paymentDeadline: string;
  phase: PaymentPhase;
};
export function carrierDisplayName(carrier: string): string {
  return carrier === 'Brujula Seguros'
    ? 'Brújula'
    : carrier;
}
export function paymentTerms(
  carrier: string,
  dueDate: string,
  today = TODAY,
): PaymentTerms {
  const name = carrierDisplayName(carrier);

  if (!Object.hasOwn(PAYMENT_RULES, name)) {
    throw new Error(`Payment rules not configured for ${name}`);
  }

  const graceDays =
    PAYMENT_RULES[name as keyof typeof PAYMENT_RULES].graceDays;

  const deadline = new Date(`${dueDate}T00:00:00Z`);
  deadline.setUTCDate(deadline.getUTCDate() + graceDays);

  const paymentDeadline = deadline.toISOString().slice(0, 10);

  let phase: PaymentPhase;

  if (today <= dueDate) {
    phase = 'Within original term';
  } else if (today <= paymentDeadline) {
    phase = 'Within grace period';
  } else {
    phase = 'Payment deadline passed';
  }

  return {
    dueDate,
    graceDays,
    paymentDeadline,
    phase,
  };
}
export function readSnapshot(): Receipt[] {
  return JSON.parse(readFileSync(new URL('./data/snapshot.json', import.meta.url), 'utf8')).receipts;
}
export function selectRows(
  rows: Receipt[],
  broker: string,
  status = '',
  carrier = '',
): Receipt[] {
  return rows.filter(row =>
    row.broker === broker &&
    (!status || row.status === status) &&
    (
      !carrier ||
      carrierDisplayName(row.carrier) === carrierDisplayName(carrier)
    )
  );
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
        confirmation: 'Confirmed',
        headline: 'Payment confirmed',
        action: 'No collection action needed',
        explanation:
          'The carrier confirms that this receipt has been paid.',
      };

    case 'Due':
      return {
        confirmation: 'Not confirmed',
        headline: 'Payment not confirmed',
        action: 'Scheduled payment follow-up',
        explanation:
          'The receipt remains within the allowed payment period.',
      };

    case 'Overdue': {
      const paymentCoverageIsCurrent =
        !!receipt.coverageThrough &&
        receipt.coverageThrough >= TODAY;

      return {
        confirmation: 'Not confirmed',
        headline: 'Payment not confirmed',
        action: paymentCoverageIsCurrent
          ? 'Collection follow-up'
          : 'Verify recent payments before collection',
        explanation: paymentCoverageIsCurrent
          ? 'The allowed payment period has ended and the available carrier evidence does not confirm payment. Review the receipt before collection.'
          : 'The allowed payment period has ended, but the available carrier evidence does not establish payment coverage through the current date. Verify recent payments before collection.',
      };
    }

    case 'Reconciliation':
      return {
        confirmation: 'Pending confirmation',
        headline: 'Payment confirmation pending',
        action: 'Hold collection',
        explanation:
          'The carrier is reconciling the payment. Final settlement is not yet confirmed.',
      };

    case 'Reversed':
      return {
        confirmation: 'Requires review',
        headline: 'Payment requires review',
        action: 'Escalate for review',
        explanation:
          'The carrier reversed a payment entry. This does not establish that another collection is required.',
      };

    default:
      return {
        confirmation: 'Unknown',
        headline: 'Payment status unknown',
        action: 'Escalate for verification',
        explanation:
          'The available carrier evidence does not establish the payment status.',
      };
  }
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
export function receiptEvidence(receipt: Receipt): ReceiptEvidence {
  const lastCarrierObservation = receipt.observedAt
    ? displayDate(receipt.observedAt.slice(0, 10), receipt.broker)
    : 'Not provided';

  const paymentsCoveredThrough = receipt.coverageThrough
    ? displayDate(receipt.coverageThrough, receipt.broker)
    : 'Not provided';

  let notice: string;

  if (receipt.coverageThrough) {
    notice =
      `Carrier payment information covers payments through ` +
      `${paymentsCoveredThrough}. ` +
      `Later payments may not yet appear in this record.`;
  } else if (receipt.observedAt) {
    notice =
      `The carrier record was last observed on ` +
      `${lastCarrierObservation}. ` +
      `A payment coverage date is not available in this record.`;
  } else {
    notice =
      'The available record does not include an observation date ' +
      'or a payment coverage date.';
  }

  return {
    lastCarrierObservation,
    paymentsCoveredThrough,
    notice,
  };
}