import React, { useMemo, useState } from 'react';
import {
  X,
  Scissors,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Scale,
  IndianRupee,
  Banknote,
  Landmark,
  Smartphone,
  CreditCard,
  PackageOpen,
  Printer,
  FileText,
  FileCheck,
  ShieldCheck
} from 'lucide-react';
import api from '../services/api';
import SignaturePad from './SignaturePad';
import { exportReceiptToPDF } from '../utils/exportUtils.js';

const PAYMENT_MODE_OPTIONS = [
  { id: 'cash', label: 'Cash', icon: Banknote },
  { id: 'bank', label: 'Bank', icon: Landmark },
  { id: 'upi', label: 'UPI', icon: Smartphone },
  { id: 'card', label: 'Card', icon: CreditCard }
];

export default function PartReleaseModal({
  pledge,
  goldRates = {},
  companyProfile = {},
  onClose,
  onSuccess
}) {
  const allItems = Array.isArray(pledge?.items) ? pledge.items : [];
  const activeItems = allItems.filter((it) => it.status !== 'released');
  const isBankRepledged = pledge?.status === 'repledged' || Boolean(pledge?.repledge_id);

  const [selectedIds, setSelectedIds] = useState([]);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [calcQuote, setCalcQuote] = useState(null);
  const [principalPaid, setPrincipalPaid] = useState('0');
  const [interestPaid, setInterestPaid] = useState(String(Math.max(0, Number(pledge?.accrued_interest || 0))));

  React.useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.body.setAttribute('data-modal-print-open', 'true');
    return () => {
      document.body.removeAttribute('data-modal-print-open');
    };
  }, []);

  React.useEffect(() => {
    if (!pledge?.id) return undefined;
    let cancelled = false;
    api.calculateRepaymentQuote({ pledge_id: pledge.id, as_of_date: paymentDate })
      .then((quote) => {
        if (!cancelled && quote) {
          setCalcQuote(quote);
          setInterestPaid(String(Math.round(Number(quote.accrued_interest || 0))));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pledge?.id, paymentDate]);
  const [paymentMode, setPaymentMode] = useState('cash');
  const [transactionRef, setTransactionRef] = useState('');
  const [handedOverTo, setHandedOverTo] = useState(pledge?.customer_name || '');
  const [signatureUrl, setSignatureUrl] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const toggleItem = (id) => {
    setError('');
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const preview = useMemo(() => {
    const released = activeItems.filter((it) => selectedIds.includes(Number(it.id)));
    const remaining = activeItems.filter((it) => !selectedIds.includes(Number(it.id)));
    const releasedNet = Number(released.reduce((s, it) => s + Number(it.net_weight || 0), 0).toFixed(3));
    const remainingNet = Number(remaining.reduce((s, it) => s + Number(it.net_weight || 0), 0).toFixed(3));
    const rate = Number(pledge?.live_rate_per_gram || pledge?.market_rate_per_gram || goldRates?.rate22k || 7200);
    const remainingValuation = Math.round(remainingNet * rate);
    const safeCap = Number(goldRates?.safeLtvThreshold || pledge?.ltv_percent || 75);
    const maxSafeLoanRemaining = Math.round(remainingValuation * (safeCap / 100));
    const currentPrincipal = Number(pledge?.current_principal_balance || 0);
    const recommendedPrincipalReduction = Math.max(0, currentPrincipal - maxSafeLoanRemaining);
    const prinInput = Math.max(0, Math.round(Number(principalPaid) || 0));
    const intInput = Math.max(0, Math.round(Number(interestPaid) || 0));
    const projectedPrincipal = Math.max(0, currentPrincipal - prinInput);
    const projectedLtv = remainingValuation > 0 ? Number(((projectedPrincipal / remainingValuation) * 100).toFixed(1)) : 0;

    return {
      releasedCount: released.length,
      remainingCount: remaining.length,
      releasedNet,
      remainingNet,
      remainingValuation,
      maxSafeLoanRemaining,
      recommendedPrincipalReduction,
      projectedPrincipal,
      projectedLtv,
      totalCollected: prinInput + intInput,
      isLtvRisk: remaining.length > 0 && projectedLtv > safeCap
    };
  }, [activeItems, selectedIds, pledge, goldRates, principalPaid, interestPaid]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isBankRepledged) {
      setError('This packet is currently repledged in a bank. Release it from the Repledge module first.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one ornament to release.');
      return;
    }
    if (preview.remainingCount < 1) {
      setError('At least one ornament must remain pledged for Part-Release. Use Full Settlement to close the entire loan.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await api.partReleasePledge(pledge.id, {
        item_ids: selectedIds,
        payment_date: paymentDate,
        principal_paid: Number(principalPaid) || 0,
        interest_paid: Number(interestPaid) || 0,
        payment_mode: paymentMode,
        transaction_ref: transactionRef,
        handed_over_to: handedOverTo,
        release_signature_url: signatureUrl,
        remarks
      });
      setResult(res);
      if (onSuccess) onSuccess(res);
    } catch (err) {
      setError(err?.message || 'Failed to process part-release.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!pledge) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-50 via-white to-amber-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <PackageOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Part-Release of Jewels · {pledge.pledge_no}</h2>
              <p className="text-xs text-slate-500">
                Release selected ornament(s) while keeping remaining gold items active under this loan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Bank Repledge Blocker Banner */}
          {isBankRepledged && (
            <div className="p-4 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-900 flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-sm">Bank Custody Block — Part-Release Restricted</div>
                <p className="text-xs text-rose-800 mt-1">
                  Packet <strong>{pledge.pledge_no}</strong> is currently repledged in bank custody ({pledge.vault_location}).
                  Please redeem and return the gold packet to your branch vault under the <strong>Repledge</strong> module first before releasing individual ornaments.
                </p>
              </div>
            </div>
          )}

          {result ? (
            <div
              id="MRT Gold-print-document"
              data-printable="true"
              className="printable-area p-6 rounded-2xl bg-white border border-indigo-200 shadow-sm space-y-5"
            >
              <div className="text-center p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-1.5" />
                <h3 className="text-base font-extrabold text-emerald-950">Part-Release Completed Successfully!</h3>
                <p className="text-xs text-emerald-800 mt-0.5">{result.message}</p>
                <div className="mt-2 text-xs font-mono font-bold text-slate-700">
                  Voucher No: <span className="text-indigo-950">{result.receipt?.receipt_no || `PR-${pledge.pledge_no}`}</span>
                </div>
              </div>

              {/* Voucher Details Table */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pb-3 border-b border-slate-200">
                  <div>
                    <span className="text-slate-500 block">Pledge Packet</span>
                    <strong className="font-mono text-slate-900 font-bold">{pledge.pledge_no}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Borrower</span>
                    <strong className="text-slate-900">{pledge.customer_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Release Date</span>
                    <strong className="font-mono text-slate-900">{result.receipt?.payment_date || new Date().toISOString().slice(0, 10)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Handed Over To</span>
                    <strong className="text-slate-900">{handedOverTo || pledge.customer_name}</strong>
                  </div>
                </div>

                {/* Released vs Retained Ornaments */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-200">
                    <span className="font-bold text-indigo-950 flex items-center gap-1.5 text-xs mb-1.5">
                      <Scissors className="w-3.5 h-3.5 text-indigo-600" />
                      Released Ornaments ({selectedIds.length})
                    </span>
                    <ul className="space-y-1 text-[11px] text-slate-700">
                      {activeItems.filter((it) => selectedIds.includes(Number(it.id))).map((it) => (
                        <li key={it.id} className="flex justify-between">
                          <span>{it.quantity || 1}× {it.item_type} ({it.item_description || 'Gold'})</span>
                          <strong className="font-mono text-amber-900">{Number(it.net_weight || 0).toFixed(2)}g</strong>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 pt-1.5 border-t border-indigo-200/80 flex justify-between font-bold text-xs text-indigo-950">
                      <span>Total Net Released:</span>
                      <span className="font-mono">{preview.releasedNet.toFixed(2)}g</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
                    <span className="font-bold text-emerald-950 flex items-center gap-1.5 text-xs mb-1.5">
                      <Scale className="w-3.5 h-3.5 text-emerald-600" />
                      Retained in Vault ({preview.remainingCount})
                    </span>
                    <ul className="space-y-1 text-[11px] text-slate-700">
                      {activeItems.filter((it) => !selectedIds.includes(Number(it.id))).map((it) => (
                        <li key={it.id} className="flex justify-between">
                          <span>{it.quantity || 1}× {it.item_type}</span>
                          <strong className="font-mono text-slate-900">{Number(it.net_weight || 0).toFixed(2)}g</strong>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 pt-1.5 border-t border-emerald-200/80 flex justify-between font-bold text-xs text-emerald-950">
                      <span>Remaining Gold / LTV:</span>
                      <span className="font-mono">{preview.remainingNet.toFixed(2)}g ({preview.projectedLtv}%)</span>
                    </div>
                  </div>
                </div>

                {/* Financial Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500 block">Principal Reduction</span>
                    <strong className="font-mono text-slate-900 font-bold">₹{Number(principalPaid || 0).toLocaleString('en-IN')}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Interest Settled</span>
                    <strong className="font-mono text-slate-900 font-bold">₹{Number(interestPaid || 0).toLocaleString('en-IN')}</strong>
                  </div>
                  <div>
                    <span className="text-emerald-800 block font-semibold">Total Collected</span>
                    <strong className="font-mono text-emerald-700 text-sm font-black">
                      ₹{Number(result.receipt?.total_paid || (Number(principalPaid || 0) + Number(interestPaid || 0))).toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">New Principal Balance</span>
                    <strong className="font-mono text-indigo-900 text-sm font-black">
                      ₹{Number(result.pledge?.current_principal_balance ?? preview.projectedPrincipal).toLocaleString('en-IN')}
                    </strong>
                  </div>
                </div>

                {signatureUrl && (
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
                    <span className="text-[11px] font-bold text-slate-600">Borrower Handover Signature:</span>
                    <img
                      src={signatureUrl}
                      alt="Handover acknowledgement signature"
                      className="h-10 max-w-[160px] object-contain bg-white border border-slate-200 rounded px-2 py-0.5"
                    />
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 print:hidden">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const releasedList = activeItems.filter((it) => selectedIds.includes(Number(it.id)));
                      exportReceiptToPDF(
                        {
                          receipt_no: result.receipt?.receipt_no || `PR-${pledge.pledge_no}`,
                          pledge_no: pledge.pledge_no,
                          customer_name: pledge.customer_name || 'Borrower',
                          payment_date: result.receipt?.payment_date || new Date().toISOString().slice(0, 10),
                          loan_date: pledge.disbursement_date || pledge.loan_date,
                          total_days: Math.max(1, Math.floor((new Date() - new Date(pledge.disbursement_date || new Date())) / 86400000)),
                          principal_paid: Number(principalPaid || 0),
                          interest_paid: Number(interestPaid || 0),
                          total_paid: Number(result.receipt?.total_paid || (Number(principalPaid || 0) + Number(interestPaid || 0))),
                          remaining_principal: Number(result.pledge?.current_principal_balance ?? preview.projectedPrincipal),
                          payment_mode: result.receipt?.payment_mode || paymentMode,
                          gold_delivered_to: handedOverTo || pledge.customer_name,
                          isPartRelease: true,
                          releasedItems: releasedList.map((it) => ({
                            item_type: it.item_type || 'Ornament',
                            net_weight: Number(it.net_weight || 0)
                          }))
                        },
                        companyProfile
                      );
                    }}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 border border-slate-300 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Voucher
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  Done &amp; Return
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Ornament Selection List */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Select Jewel Ornament(s) to Release ({activeItems.length} Active in Packet)
                  </label>
                  <span className="text-xs text-slate-500">Keep at least 1 item pledged</span>
                </div>

                {activeItems.length < 2 ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    This pledge currently has only <strong>{activeItems.length}</strong> active ornament. Part-release requires a multi-item pledge (at least 2 active ornaments). Use Full Settlement to close and release the entire packet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeItems.map((item) => {
                      const checked = selectedIds.includes(Number(item.id));
                      return (
                        <label
                          key={item.id}
                          className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                            checked
                              ? 'bg-indigo-50 border-indigo-400 shadow-xs'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              disabled={isBankRepledged}
                              checked={checked}
                              onChange={() => toggleItem(Number(item.id))}
                              className="w-4 h-4 accent-indigo-600 rounded"
                            />
                            <div>
                              <div className="text-sm font-bold text-slate-900">
                                {item.quantity || 1} × {item.item_type} — {item.item_description}
                              </div>
                              <div className="text-xs text-slate-500 tabular-nums">
                                Purity: {item.purity || pledge.purity_karat} · Gross {Number(item.gross_weight || 0).toFixed(2)}g · Stone {Number(item.stone_weight || 0).toFixed(2)}g
                              </div>
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="text-sm font-extrabold text-amber-800">{Number(item.net_weight || 0).toFixed(2)} g</div>
                            <div className="text-[11px] text-slate-500">Net Gold</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Live Recalculation Preview */}
              {selectedIds.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                    <div>
                      <div className="text-slate-500">Releasing Weight</div>
                      <div className="text-sm font-bold text-indigo-700 mt-0.5 flex items-center gap-1">
                        <Scissors className="w-3.5 h-3.5" /> {preview.releasedNet.toFixed(2)} g
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Remaining Gold</div>
                      <div className="text-sm font-bold text-slate-900 mt-0.5 flex items-center gap-1">
                        <Scale className="w-3.5 h-3.5 text-amber-600" /> {preview.remainingNet.toFixed(2)} g
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Remaining Value</div>
                      <div className="text-sm font-bold text-slate-900 mt-0.5">
                        ₹{preview.remainingValuation.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Projected LTV</div>
                      <div className={`text-sm font-extrabold mt-0.5 ${preview.isLtvRisk ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {preview.projectedLtv}%
                      </div>
                    </div>
                  </div>

                  {preview.recommendedPrincipalReduction > 0 && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        To keep remaining loan within safe LTV, collect at least{' '}
                        <strong className="tabular-nums">₹{preview.recommendedPrincipalReduction.toLocaleString('en-IN')}</strong> principal reduction.
                      </span>
                      <button
                        type="button"
                        onClick={() => setPrincipalPaid(String(preview.recommendedPrincipalReduction))}
                        className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs"
                      >
                        Apply Recommended
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Scheme-Based Calculation Date & Live Quote Bar */}
              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-center">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Release / Payment Date</span>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="mt-1 w-full bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-slate-900"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Days &amp; Scheme Interest</span>
                  <strong className="font-mono text-amber-900 text-sm block mt-1">
                    {calcQuote ? `${calcQuote.days_elapsed || 0}d · ₹${Number(calcQuote.accrued_interest || 0).toLocaleString('en-IN')}` : `₹${Number(pledge?.accrued_interest || 0).toLocaleString('en-IN')}`}
                  </strong>
                </div>
                <div className="text-[10.5px] text-blue-900">
                  {calcQuote?.calculation_notes || '15-day slab & scheme rules applied'}
                </div>
              </div>

              {/* Settlement Amounts & Payment Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Principal Reduction Paid (₹)
                  </label>
                  <div className="relative">
                    <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min="0"
                      max={pledge.current_principal_balance}
                      value={principalPaid}
                      onChange={(e) => setPrincipalPaid(e.target.value)}
                      className="w-full pl-8 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm font-bold tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Interest Settled (₹)
                  </label>
                  <div className="relative">
                    <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min="0"
                      value={interestPaid}
                      onChange={(e) => setInterestPaid(e.target.value)}
                      className="w-full pl-8 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm font-bold tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* 4-Option Payment Mode */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Payment Mode (Synced with Cash / Bank Books)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {PAYMENT_MODE_OPTIONS.map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMode(m.id)}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          paymentMode === m.id
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {paymentMode === 'cash' ? 'Receipt / Voucher Ref (Optional)' : `${paymentMode.toUpperCase()} Transaction / UTR Ref`}
                  </label>
                  <input
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder={paymentMode === 'cash' ? 'Optional reference' : 'Enter UTR / Bank / Card Ref'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Jewels Handed Over To
                  </label>
                  <input
                    type="text"
                    value={handedOverTo}
                    onChange={(e) => setHandedOverTo(e.target.value)}
                    placeholder="Borrower Full Name"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional part-release notes"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <SignaturePad
                value={signatureUrl}
                onChange={setSignatureUrl}
                label="Borrower Part-Release Acknowledgement Signature"
                height={110}
              />

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200">
                <div className="text-xs text-slate-600 tabular-nums">
                  Total Collection: <strong className="text-base text-slate-900">₹{preview.totalCollected.toLocaleString('en-IN')}</strong>
                  {' · '}New Principal: <strong className="text-indigo-700">₹{preview.projectedPrincipal.toLocaleString('en-IN')}</strong>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || isBankRepledged || activeItems.length < 2 || selectedIds.length === 0 || preview.remainingCount < 1}
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm"
                  >
                    {submitting ? 'Processing Part-Release...' : 'Confirm Part-Release'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
