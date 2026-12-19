/**
 * MRT Gold Payment Modes & Accounting Ledger Sync Helper
 * Supports: Cash, Bank, UPI, Card across Pledge, Repledge, Collections, Part-Release & Transfers
 */

export const PAYMENT_MODES = [
  { id: 'cash', label: 'Cash', ledgerType: 'cash' },
  { id: 'bank', label: 'Bank', ledgerType: 'bank' },
  { id: 'upi', label: 'UPI', ledgerType: 'bank' },
  { id: 'card', label: 'Card', ledgerType: 'bank' }
];

export function normalizePaymentMode(mode) {
  const m = String(mode || 'cash').trim().toLowerCase();
  if (m === 'cash') return 'cash';
  if (m === 'upi' || m.includes('gpay') || m.includes('phonepe') || m.includes('paytm')) return 'upi';
  if (m === 'card' || m.includes('debit') || m.includes('credit') || m.includes('pos')) return 'card';
  if (m === 'bank' || m.includes('bank') || m.includes('neft') || m.includes('imps') || m.includes('rtgs') || m.includes('cheque')) {
    return 'bank';
  }
  return 'cash';
}

export function isCashPaymentMode(mode) {
  return normalizePaymentMode(mode) === 'cash';
}

export function formatPaymentModeLabel(mode) {
  const norm = normalizePaymentMode(mode);
  if (norm === 'cash') return 'Cash';
  if (norm === 'upi') return 'UPI';
  if (norm === 'card') return 'Card';
  return 'Bank';
}

export function resolveSettlementLedger(ledgers = [], mode = 'cash') {
  const list = Array.isArray(ledgers) ? ledgers : [];
  if (isCashPaymentMode(mode)) {
    return (
      list.find((l) => String(l.name || '').toLowerCase().includes('cash in hand')) ||
      list.find((l) => String(l.name || '').toLowerCase().includes('cash')) ||
      null
    );
  }
  return (
    list.find((l) => String(l.group || '').toLowerCase().includes('bank')) ||
    list.find((l) => String(l.type || '') === 'Asset' && String(l.name || '').toLowerCase().includes('bank')) ||
    list.find((l) => String(l.name || '').toLowerCase().includes('cash')) ||
    null
  );
}
