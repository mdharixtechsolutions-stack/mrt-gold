import React, { useState, useMemo } from 'react';
import {
  TrendingDown,
  AlertTriangle,
  X,
  PhoneCall,
  Building2,
  Banknote,
  Landmark,
  Smartphone,
  CreditCard,
  CheckCircle2,
  ArrowRight,
  Printer,
  FileText,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import { api } from '../services/api.js';
import { exportToPDF } from '../utils/exportUtils.js';

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

const PAYMENT_MODES = [
  { id: 'cash', label: 'Cash', icon: Banknote },
  { id: 'bank', label: 'Bank', icon: Landmark },
  { id: 'upi', label: 'UPI', icon: Smartphone },
  { id: 'card', label: 'Card', icon: CreditCard }
];

export default function MarginCallAdjustModal({
  pledge,
  goldRates = { rate24k: 8200, rate22k: 7500, rate18k: 6150 },
  compareRate22k = null,
  safeLtvThreshold = 75,
  companies = [],
  activeCompanyId = 'all',
  companyProfile = {},
  onClose,
  onSuccess,
  onOpenVoiceCall = null
}) {
  React.useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.body.setAttribute('data-modal-print-open', 'true');
    return () => document.body.removeAttribute('data-modal-print-open');
  }, []);
  const purity = String(pledge?.purity_karat || '22K').toUpperCase();
  const effectiveRate = useMemo(() => {
    const base22 = Number(compareRate22k) > 0 ? Number(compareRate22k) : Number(goldRates?.rate22k || 7500);
    if (purity.includes('24')) return Math.round(base22 * (24 / 22));
    if (purity.includes('18')) return Math.round(base22 * (18 / 22));
    if (purity.includes('SILVER')) return Number(goldRates?.silver_rate_per_kg || 92000) / 1000;
    return Math.round(base22);
  }, [purity, compareRate22k, goldRates]);

  const netWeight = Number(pledge?.net_weight || 0);
  const currentPrincipal = Number(pledge?.current_principal_balance ?? pledge?.loan_amount ?? 0);
  const accruedInterest = Math.round(Number(pledge?.accrued_interest || 0));
  const loanTimeRate = Number(pledge?.market_rate_per_gram || effectiveRate);
  const currentGoldValue = Math.round(netWeight * effectiveRate);
  const maxSafePrincipal = Math.floor(currentGoldValue * (Number(safeLtvThreshold || 75) / 100));
  const recommendedPartPrincipal = Math.max(0, currentPrincipal - maxSafePrincipal);
  const currentLtv = currentGoldValue > 0 ? Number(((currentPrincipal / currentGoldValue) * 100).toFixed(1)) : 0;

  const defaultCompanyId = useMemo(() => {
    const pledgeComp = Number(pledge?.company_id || 0);
    if (pledgeComp && companies.some((c) => Number(c.id) === pledgeComp)) return String(pledgeComp);
    if (activeCompanyId && activeCompanyId !== 'all' && companies.some((c) => String(c.id) === String(activeCompanyId))) {
      return String(activeCompanyId);
    }
    return companies[0] ? String(companies[0].id) : '1';
  }, [pledge?.company_id, companies, activeCompanyId]);

  const [companyId, setCompanyId] = useState(defaultCompanyId);
  const [principalPaid, setPrincipalPaid] = useState(String(recommendedPartPrincipal));
  const [interestPaid, setInterestPaid] = useState(String(accruedInterest));
  const [paymentMode, setPaymentMode] = useState('cash');
  const [transactionRef, setTransactionRef] = useState('');
  const [restructureValuation, setRestructureValuation] = useState(true);
  const [extendMonths, setExtendMonths] = useState('0');
  const [remarks, setRemarks] = useState(
    recommendedPartPrincipal > 0
      ? `Gold rate drop margin call adjustment to restore LTV <= ${safeLtvThreshold}%`
      : 'Part-principal & interest balance restructuring'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receiptData, setReceiptData] = useState(null);

  const preview = useMemo(() => {
    const prin = Math.max(0, Math.min(currentPrincipal, Math.round(Number(principalPaid) || 0)));
    const intr = Math.max(0, Math.round(Number(interestPaid) || 0));
    const totalCollected = prin + intr;
    const remainingPrincipal = Math.max(0, currentPrincipal - prin);
    const projectedLtv = currentGoldValue > 0 ? Number(((remainingPrincipal / currentGoldValue) * 100).toFixed(1)) : 0;
    const isSafeAfter = projectedLtv <= Number(safeLtvThreshold || 75);
    const remainingShortfall = Math.max(0, remainingPrincipal - maxSafePrincipal);
    return {
      prin,
      intr,
      totalCollected,
      remainingPrincipal,
      projectedLtv,
      isSafeAfter,
      remainingShortfall
    };
  }, [principalPaid, interestPaid, currentPrincipal, currentGoldValue, safeLtvThreshold, maxSafePrincipal]);

  if (!pledge) return null;

  const selectedCompany = companies.find((c) => String(c.id) === String(companyId)) || companyProfile || {};

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (preview.totalCollected <= 0) {
      setError('Enter a Part Principal and/or Interest payment amount greater than ₹0.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.marginAdjustPledge(pledge.id, {
        company_id: Number(companyId) || Number(pledge.company_id) || 1,
        principal_paid: preview.prin,
        interest_paid: preview.intr,
        payment_mode: paymentMode,
        transaction_ref: transactionRef.trim(),
        current_rate_per_gram: effectiveRate,
        safe_ltv_threshold: Number(safeLtvThreshold || 75),
        restructure_valuation: restructureValuation,
        extend_months: Number(extendMonths) || 0,
        remarks: remarks.trim()
      });
      setReceiptData(res);
      if (typeof onSuccess === 'function') {
        await onSuccess(res);
      }
    } catch (err) {
      setError(err.message || 'Failed to record margin call adjustment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!receiptData?.receipt) return;
    const r = receiptData.receipt;
    const pl = receiptData.pledge || pledge;
    exportToPDF({
      filenameBase: `MRT Gold_margin_adjust_${r.receipt_no || pl.pledge_no}`,
      title: 'Margin Call Part-Principal & Interest Adjustment Receipt',
      subtitle: `Receipt: ${r.receipt_no}  |  Loan: ${pl.pledge_no}  |  Date: ${r.payment_date}`,
      companyName: r.company_name || selectedCompany?.company_name || 'MRT Gold Gold Finance',
      headers: ['Particulars', 'Details'],
      rows: [
        ['Receipt No', r.receipt_no],
        ['Pledge / Loan No', pl.pledge_no],
        ['Borrower Name', `${pl.customer_name || ''} (${pl.customer_code || ''})`],
        ['Gold Net Wt & Current Rate', `${netWeight.toFixed(3)} g (${purity}) @ Rs. ${effectiveRate.toLocaleString('en-IN')}/g`],
        ['Part Principal Collected', `Rs. ${Number(r.principal_paid || 0).toLocaleString('en-IN')}`],
        ['Interest Collected', `Rs. ${Number(r.interest_paid || 0).toLocaleString('en-IN')}`],
        ['Total Collected', `Rs. ${Number(r.total_paid || 0).toLocaleString('en-IN')}`],
        ['Restructured Principal Balance', `Rs. ${Number(r.remaining_principal || 0).toLocaleString('en-IN')}`],
        ['LTV Before -> After', `${currentLtv}% -> ${receiptData.adjustment?.ltv_after ?? preview.projectedLtv}%`],
        ['Payment Mode', String(r.payment_mode || 'cash').toUpperCase() + (r.transaction_ref ? ` (Ref: ${r.transaction_ref})` : '')],
        ['Remarks', r.remarks || 'Margin Call Adjustment']
      ],
      orientation: 'portrait'
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/55 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-rose-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center text-rose-200 shrink-0">
              <TrendingDown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold tracking-tight truncate">
                Margin Call — Part-Principal &amp; Interest Adjustment
              </h3>
              <p className="text-xs text-rose-200 font-mono truncate">
                {pledge.pledge_no} · {pledge.customer_name} · {netWeight.toFixed(3)}g ({purity})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenVoiceCall && !receiptData && (
              <button
                type="button"
                onClick={() => onOpenVoiceCall({
                  customer_id: pledge.customer_id,
                  customer_code: pledge.customer_code,
                  customer_name: pledge.customer_name,
                  mobile_number: pledge.customer_phone,
                  pledge_id: pledge.id,
                  pledge_no: pledge.pledge_no,
                  company_id: pledge.company_id,
                  company_name: pledge.company_name,
                  due_amount: recommendedPartPrincipal + accruedInterest,
                  due_date: pledge.due_date,
                  defaultReminderType: 'margin_call',
                  defaultRemarks: `Gold rate drop margin call (LTV ${currentLtv}% > ${safeLtvThreshold}%). Requested Part Principal ${formatINR(recommendedPartPrincipal)} + Interest ${formatINR(accruedInterest)}.`
                })}
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                title="Place Voice Call / IVR Margin Call Alert"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Call Customer</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close Margin Call modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {receiptData?.receipt ? (
            <div id="MRT Gold-print-document" className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-extrabold text-emerald-950">
                    Margin Call Adjustment Recorded &amp; Loan Balance Updated
                  </h4>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    {receiptData.message || `Receipt ${receiptData.receipt.receipt_no} posted and accounts updated.`}
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                  <div>
                    <div className="font-black text-slate-900 text-sm uppercase">
                      {receiptData.receipt.company_name || selectedCompany?.company_name || 'MRT Gold Gold Finance'}
                    </div>
                    <div className="text-slate-500">Part-Principal &amp; Interest Adjustment Receipt</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-bold text-amber-900">{receiptData.receipt.receipt_no}</div>
                    <div className="text-slate-500">{receiptData.receipt.payment_date}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="font-sans text-[11px] text-slate-500 block">Part Principal</span>
                    <strong className="text-sm text-slate-900">{formatINR(receiptData.receipt.principal_paid)}</strong>
                  </div>
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                    <span className="font-sans text-[11px] text-amber-800 block">Interest Paid</span>
                    <strong className="text-sm text-amber-950">{formatINR(receiptData.receipt.interest_paid)}</strong>
                  </div>
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                    <span className="font-sans text-[11px] text-emerald-700 block">Total Collected</span>
                    <strong className="text-sm text-emerald-900">{formatINR(receiptData.receipt.total_paid)}</strong>
                  </div>
                  <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
                    <span className="font-sans text-[11px] text-blue-700 block">New Balance / LTV</span>
                    <strong className="text-sm text-blue-950 block">{formatINR(receiptData.receipt.remaining_principal)}</strong>
                    <span className="text-[10px] text-blue-700">
                      LTV {currentLtv}% → {receiptData.adjustment?.ltv_after ?? preview.projectedLtv}%
                    </span>
                  </div>
                </div>
              </div>

              <div className="print:hidden flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-rose-600" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-700" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl bg-[#0B1B3B] hover:bg-[#152E60] text-white text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5 text-xs">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Valuation Drop & Margin Shortfall Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="font-sans text-[11px] font-semibold text-slate-500 block">Current Gold Value</span>
                  <strong className="text-sm font-black text-slate-900 mt-0.5 block">{formatINR(currentGoldValue)}</strong>
                  <span className="text-[10px] text-slate-500">
                    ₹{loanTimeRate.toLocaleString('en-IN')} → ₹{effectiveRate.toLocaleString('en-IN')}/g
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <span className="font-sans text-[11px] font-semibold text-rose-700 block">Current Principal &amp; LTV</span>
                  <strong className="text-sm font-black text-rose-900 mt-0.5 block">{formatINR(currentPrincipal)}</strong>
                  <span className="text-[10px] font-bold text-rose-700">Live LTV {currentLtv}%</span>
                </div>

                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <span className="font-sans text-[11px] font-semibold text-amber-800 block">Safe Cap ({safeLtvThreshold}%)</span>
                  <strong className="text-sm font-black text-amber-950 mt-0.5 block">{formatINR(maxSafePrincipal)}</strong>
                  <span className="text-[10px] text-amber-800">Max safe exposure</span>
                </div>

                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                  <span className="font-sans text-[11px] font-semibold text-indigo-700 block">Margin Top-Down Req</span>
                  <strong className="text-sm font-black text-indigo-950 mt-0.5 block">
                    {formatINR(recommendedPartPrincipal)}
                  </strong>
                  <span className="text-[10px] text-indigo-700">+ {formatINR(accruedInterest)} int</span>
                </div>
              </div>

              {/* Payment Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Part Principal Payment (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={currentPrincipal}
                    step="1"
                    value={principalPaid}
                    onChange={(e) => setPrincipalPaid(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-black text-slate-950 focus:border-rose-500 focus:outline-none"
                  />
                  {recommendedPartPrincipal > 0 && Number(principalPaid) !== recommendedPartPrincipal && (
                    <button
                      type="button"
                      onClick={() => setPrincipalPaid(String(recommendedPartPrincipal))}
                      className="mt-1 text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
                    >
                      Use exact margin cap: {formatINR(recommendedPartPrincipal)}
                    </button>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Accrued Interest Payment (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={interestPaid}
                    onChange={(e) => setInterestPaid(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-black text-amber-900 focus:border-rose-500 focus:outline-none"
                  />
                  <span className="block mt-1 text-[10px] text-slate-500 font-mono">
                    Current accrued: {formatINR(accruedInterest)}
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-blue-700" />
                    <span>Company / Account Book</span>
                  </label>
                  <select
                    value={companyId}
                    onChange={(e) => setCompanyId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:border-rose-500 focus:outline-none"
                  >
                    {companies.length > 0 ? (
                      companies.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.company_name}
                        </option>
                      ))
                    ) : (
                      <option value="1">{companyProfile?.company_name || 'MRT Gold Gold Finance'}</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Post-Adjustment LTV & Balance Preview */}
              <div className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 font-mono tabular-nums ${
                preview.isSafeAfter
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}>
                <div className="space-y-0.5">
                  <div className="font-sans text-[11px] font-bold uppercase tracking-wider">
                    Restructured Loan Exposure Preview
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span>Principal: <strong>{formatINR(currentPrincipal)}</strong></span>
                    <ArrowRight className="w-3.5 h-3.5" />
                    <strong className="text-sm">{formatINR(preview.remainingPrincipal)}</strong>
                    <span>·</span>
                    <span>LTV: <strong>{currentLtv}%</strong></span>
                    <ArrowRight className="w-3.5 h-3.5" />
                    <strong className="text-sm">{preview.projectedLtv}%</strong>
                  </div>
                </div>
                <div className="text-right">
                  <span className="font-sans text-[10px] font-bold uppercase block">Total Receipt Now</span>
                  <strong className="text-base font-black">{formatINR(preview.totalCollected)}</strong>
                  <span className="block font-sans text-[10px] font-bold">
                    {preview.isSafeAfter
                      ? `Within ${safeLtvThreshold}% Safe Cap`
                      : `Still ${formatINR(preview.remainingShortfall)} above cap`}
                  </span>
                </div>
              </div>

              {/* Payment Mode */}
              <div className="space-y-2">
                <label className="block font-bold text-slate-700">Collection Payment Mode</label>
                <div className="grid grid-cols-4 gap-2">
                  {PAYMENT_MODES.map((m) => {
                    const Icon = m.icon;
                    const active = paymentMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMode(m.id)}
                        className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0B1B3B] text-white border-[#0B1B3B]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Restructuring Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={restructureValuation}
                    onChange={(e) => setRestructureValuation(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block">Re-anchor Valuation Snapshot</span>
                    <span className="text-[11px] text-slate-500">
                      Update loan rate/valuation to ₹{effectiveRate.toLocaleString('en-IN')}/g after balance reduction.
                    </span>
                  </div>
                </label>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Optional Tenure Extension</label>
                  <select
                    value={extendMonths}
                    onChange={(e) => setExtendMonths(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:border-rose-500 focus:outline-none"
                  >
                    <option value="0">Keep Existing Due Date ({pledge.due_date})</option>
                    <option value="3">Extend Due Date by +3 Months</option>
                    <option value="6">Extend Due Date by +6 Months</option>
                    <option value="12">Extend Due Date by +12 Months</option>
                  </select>
                </div>
              </div>

              {/* Ref & Remarks */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {paymentMode !== 'cash' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">UTR / UPI / Card Reference</label>
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="e.g. UPI44589102"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-slate-900 focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                )}
                <div className={paymentMode === 'cash' ? 'sm:col-span-2' : ''}>
                  <label className="block font-bold text-slate-700 mb-1">Margin Call / Restructuring Remarks</label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:border-rose-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Footer Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || preview.totalCollected <= 0}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Record Part-Principal + Interest &amp; Restructure</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
