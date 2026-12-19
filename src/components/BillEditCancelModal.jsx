import React, { useState, useEffect } from 'react';
import {
  X,
  Edit3,
  Ban,
  History,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  UserCheck,
  Clock,
  FileText,
  Save
} from 'lucide-react';
import { api } from '../services/api';

function formatINR(num) {
  return '₹' + Math.round(Number(num || 0)).toLocaleString('en-IN');
}

/**
 * Reusable Modal for:
 * - mode === 'edit'   : Edit Receipt / Pledge Bill with mandatory Reason & Audit Logging
 * - mode === 'cancel' : Cancel Receipt / Pledge Bill with mandatory Reason, Ledger Reversal & Audit Logging
 * - mode === 'audit'  : View complete User Audit Trail (Staff Name, Staff ID/Role, Date & Time, Reason, Changes)
 */
export default function BillEditCancelModal({ bill, mode, onClose, onSuccess }) {
  const isPledgeBill = bill?.source_type === 'pledge';

  // Edit form state
  const [principalPaid, setPrincipalPaid] = useState(0);
  const [interestPaid, setInterestPaid] = useState(0);
  const [penaltyPaid, setPenaltyPaid] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paymentMode, setPaymentMode] = useState('cash');
  const [transactionRef, setTransactionRef] = useState('');
  const [loanAmount, setLoanAmount] = useState(0);
  const [processingFee, setProcessingFee] = useState(0);
  const [docCharges, setDocCharges] = useState(0);
  const [vaultLocation, setVaultLocation] = useState('');
  const [remarks, setRemarks] = useState('');
  const [reason, setReason] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!bill) return;
    setPrincipalPaid(Number(bill.principal_amount ?? bill.principal_paid ?? 0));
    setInterestPaid(Number(bill.interest_amount ?? bill.interest_paid ?? 0));
    setPenaltyPaid(Number(bill.penalty_amount ?? bill.penalty_paid ?? 0));
    setDiscountAmount(Number(bill.discount_amount ?? 0));
    setPaymentMode(String(bill.payment_mode || 'cash').toLowerCase());
    setTransactionRef(bill.transaction_ref || '');
    setLoanAmount(Number(bill.principal_amount ?? bill.loan_amount ?? 0));
    setProcessingFee(Number(bill.processing_fee ?? 0));
    setDocCharges(Number(bill.doc_charges ?? 0));
    setVaultLocation(bill.vault_location || '');
    setRemarks(bill.remarks || bill.notes || '');
    setReason('');
    setError('');
  }, [bill, mode]);

  if (!bill || !mode) return null;

  const computedReceiptTotal = Math.max(
    0,
    (Number(principalPaid) || 0) + (Number(interestPaid) || 0) + (Number(penaltyPaid) || 0) - (Number(discountAmount) || 0)
  );
  const computedNetDisbursed = Math.max(
    0,
    (Number(loanAmount) || 0) - (Number(processingFee) || 0) - (Number(docCharges) || 0)
  );

  const handleSubmitEdit = async (e) => {
    e.preventDefault();
    setError('');
    if (reason.trim().length < 3) {
      setError('Please enter a clear reason (minimum 3 characters) for editing this bill.');
      return;
    }

    setSubmitting(true);
    try {
      let res;
      if (isPledgeBill) {
        res = await api.editPledgeBill(bill.source_id, {
          loan_amount: Number(loanAmount),
          processing_fee: Number(processingFee),
          doc_charges: Number(docCharges),
          vault_location: vaultLocation,
          notes: remarks,
          reason: reason.trim()
        });
      } else {
        res = await api.editRepaymentBill(bill.source_id, {
          principal_paid: Number(principalPaid),
          interest_paid: Number(interestPaid),
          penalty_paid: Number(penaltyPaid),
          discount_amount: Number(discountAmount),
          payment_mode: paymentMode,
          transaction_ref: transactionRef,
          remarks,
          reason: reason.trim()
        });
      }
      if (onSuccess) await onSuccess(res.message || 'Bill updated successfully.');
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to update bill.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitCancel = async (e) => {
    e.preventDefault();
    setError('');
    if (reason.trim().length < 3) {
      setError('Please enter a mandatory cancellation reason (minimum 3 characters).');
      return;
    }

    setSubmitting(true);
    try {
      let res;
      if (isPledgeBill) {
        res = await api.cancelPledgeBill(bill.source_id, { reason: reason.trim() });
      } else {
        res = await api.cancelRepaymentBill(bill.source_id, { reason: reason.trim() });
      }
      if (onSuccess) await onSuccess(res.message || 'Bill cancelled and reversed successfully.');
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to cancel bill.');
    } finally {
      setSubmitting(false);
    }
  };

  const auditTrail = Array.isArray(bill.audit_trail) ? bill.audit_trail : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`sticky top-0 z-10 px-6 py-4 border-b flex items-center justify-between ${
            mode === 'cancel'
              ? 'bg-red-50/95 border-red-200'
              : mode === 'audit'
              ? 'bg-slate-50/95 border-slate-200'
              : 'bg-amber-50/95 border-amber-200'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                mode === 'cancel'
                  ? 'bg-red-100 text-red-700'
                  : mode === 'audit'
                  ? 'bg-slate-200 text-slate-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {mode === 'cancel' ? (
                <Ban className="w-5 h-5" />
              ) : mode === 'audit' ? (
                <History className="w-5 h-5" />
              ) : (
                <Edit3 className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black text-slate-900 truncate">
                {mode === 'cancel'
                  ? `Cancel ${bill.bill_type_label || 'Bill'}`
                  : mode === 'audit'
                  ? `Audit Trail — ${bill.bill_no}`
                  : `Edit ${bill.bill_type_label || 'Bill'}`}
              </h3>
              <p className="text-xs text-slate-600 font-medium truncate">
                <span className="font-mono font-bold text-slate-900">{bill.bill_no}</span> · {bill.customer_name} ({bill.customer_code})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/80 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BODY: EDIT MODE */}
        {mode === 'edit' && (
          <form onSubmit={handleSubmitEdit} className="p-6 space-y-5 text-sm">
            {error && (
              <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {isPledgeBill ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Loan Principal Amount (₹) *</label>
                  <input
                    type="number"
                    min={100}
                    required
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Vault / Locker Location</label>
                  <input
                    type="text"
                    value={vaultLocation}
                    onChange={(e) => setVaultLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Processing Fee (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={processingFee}
                    onChange={(e) => setProcessingFee(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Document Charges (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={docCharges}
                    onChange={(e) => setDocCharges(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="sm:col-span-2 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900">Revised Net Cash Disbursed</span>
                  <span className="text-base font-black font-mono text-amber-900">{formatINR(computedNetDisbursed)}</span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Principal Paid (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={principalPaid}
                    onChange={(e) => setPrincipalPaid(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Interest Paid (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={interestPaid}
                    onChange={(e) => setInterestPaid(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Penalty Paid (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={penaltyPaid}
                    onChange={(e) => setPenaltyPaid(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Discount Given (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="neft">Bank Transfer / NEFT</option>
                    <option value="card">Card / POS</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Transaction / Ref No</label>
                  <input
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="Optional UTR / Cash Ref"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="sm:col-span-2 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-900">Updated Receipt Total (Auto-Syncs Accounts &amp; Customer Balance)</span>
                  <span className="text-base font-black font-mono text-emerald-800">{formatINR(computedReceiptTotal)}</span>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Remarks / Narration</label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional bill note..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <label className="block text-xs font-extrabold text-slate-900">
                Mandatory Audit Reason for Editing *
              </label>
              <textarea
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Corrected interest entry error from cash counter slip #12"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-amber-500"
              />
              <p className="text-xs text-slate-500">
                Your Staff Name, Staff ID, Role, and exact Date &amp; Time will be permanently stamped on this bill&rsquo;s audit log.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <Save className="w-4 h-4" />
                <span>{submitting ? 'Saving Changes...' : 'Save Bill Edit & Log Audit'}</span>
              </button>
            </div>
          </form>
        )}

        {/* BODY: CANCEL MODE */}
        {mode === 'cancel' && (
          <form onSubmit={handleSubmitCancel} className="p-6 space-y-5 text-sm">
            {error && (
              <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-2.5">
              <div className="flex items-start gap-2.5 text-red-900">
                <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-sm">Immediate Accounting &amp; Balance Reversal</p>
                  <p className="text-xs text-red-800 mt-1 leading-relaxed">
                    Cancelling <strong>{bill.bill_no}</strong> ({formatINR(bill.total_amount)}) will immediately post a reversal voucher in Accounts, adjust Cash/Bank ledgers, update Reports, and restore the customer&rsquo;s loan balance.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-red-200/70 text-xs">
                <div>
                  <span className="text-red-700 block">Bill No</span>
                  <span className="font-mono font-bold text-slate-900">{bill.bill_no}</span>
                </div>
                <div>
                  <span className="text-red-700 block">Pledge Ref</span>
                  <span className="font-mono font-bold text-slate-900">{bill.pledge_no}</span>
                </div>
                <div>
                  <span className="text-red-700 block">Amount to Reverse</span>
                  <span className="font-mono font-extrabold text-red-700">{formatINR(bill.total_amount)}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-slate-900">
                Mandatory Cancellation Reason *
              </label>
              <textarea
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Duplicate receipt generated by mistake / UPI transaction bounced"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-red-500"
              />
              <p className="text-xs text-slate-500">
                This bill will remain visible in Bill Reports &amp; Customer History as <strong>Cancelled</strong> with your Staff Name, Staff ID, Role, and exact Timestamp.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                Keep Active
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <Ban className="w-4 h-4" />
                <span>{submitting ? 'Cancelling Bill...' : 'Confirm Cancel & Reverse Ledger'}</span>
              </button>
            </div>
          </form>
        )}

        {/* BODY: AUDIT TRAIL VIEWER */}
        {mode === 'audit' && (
          <div className="p-6 space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">Bill / Receipt No</span>
                <span className="font-mono font-bold text-slate-900">{bill.bill_no}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Current Status</span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold uppercase text-xs mt-0.5 ${
                    bill.bill_status === 'cancelled'
                      ? 'bg-red-100 text-red-800'
                      : bill.bill_status === 'edited'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {bill.bill_status || 'active'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Bill Amount</span>
                <span className="font-mono font-extrabold text-slate-900">{formatINR(bill.total_amount)}</span>
              </div>
            </div>

            {auditTrail.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-slate-200 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <p className="text-sm font-bold text-slate-800">Original Unmodified Bill</p>
                <p className="text-xs text-slate-500">
                  No edits or cancellations have been recorded on this receipt/bill since generation.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Recorded Audit Events ({auditTrail.length})
                </h4>
                {auditTrail.map((entry, idx) => (
                  <div
                    key={entry.id || idx}
                    className={`p-4 rounded-xl border space-y-2 ${
                      entry.action === 'cancelled'
                        ? 'bg-red-50/70 border-red-200'
                        : 'bg-amber-50/70 border-amber-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold uppercase ${
                          entry.action === 'cancelled'
                            ? 'bg-red-600 text-white'
                            : 'bg-amber-600 text-white'
                        }`}
                      >
                        {entry.action === 'cancelled' ? <Ban className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                        <span>Bill {entry.action}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-slate-700">
                        <Clock className="w-3.5 h-3.5 text-slate-500" />
                        <span>{entry.formatted_time || new Date(entry.timestamp).toLocaleString('en-IN')}</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-800">
                      <UserCheck className="w-4 h-4 text-slate-600 shrink-0" />
                      <span className="font-extrabold">{entry.staff_name}</span>
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-700">
                        {entry.staff_code}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-semibold">
                        {entry.staff_role}
                      </span>
                    </div>

                    <div className="text-xs bg-white/85 rounded-lg p-3 border border-slate-200/80 space-y-1">
                      <p className="text-slate-900">
                        <strong className="text-slate-600">Reason:</strong> {entry.reason}
                      </p>
                      {entry.changes && (
                        <p className="text-slate-700 font-mono flex items-start gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{entry.changes}</span>
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
              >
                Close Audit Log
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
