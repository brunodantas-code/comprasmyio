type ReceiptNotes = { merchant: string; observation: string | null };

/** Only the receipts linked to this order contribute expense observations. */
export function reimbursementOrderNotes(receipts: readonly ReceiptNotes[], additionalNotes?: string | null): string | null {
  const expenses = receipts.map(r => `${r.merchant}${r.observation ? ': ' + r.observation : ''}`).join('\n');
  return [expenses, additionalNotes?.trim()].filter(Boolean).join('\n\n') || null;
}