import { TODAY } from './model.ts';

export const toolDefinition = {
  name: 'overdue_receipts',
  description: 'List overdue receipts and their total for a broker collections agent.',
  inputSchema: {
    type: 'object',
    properties: {
      broker: { type: 'string', enum: ['alder', 'birch'] },
    },
    required: ['broker'],
    additionalProperties: false,
  },
};

export function overdueReceipts(input: { broker: string }, context: { broker: string }, rows: any[]) {
  const receipts = rows
    .filter(row => row.broker === input.broker && row.status !== 'Paid' && row.dueDate < TODAY)
    .map(row => ({
      receiptId: row.receiptId,
      policyId: row.policyId,
      customer: row.customer,
      amount: Number(row.amount) || 0,
      currency: row.currency,
    }));
  return {
    receipts,
    count: receipts.length,
    total: receipts.reduce((sum, row) => sum + row.amount, 0),
  };
}
