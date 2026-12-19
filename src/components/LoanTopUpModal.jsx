import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  X,
  Coins,
  Building2,
  CreditCard,
  Banknote,
  Smartphone,
  Landmark,
  CheckCircle2,
  AlertTriangle,
  Printer,
  FileText,
  RefreshCw,
  ArrowRight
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

export default function LoanTopUpModal({
  pledge,
  goldRates = { rate24k: 8200, rate22k: 7500, rate18k: 6150 },
  companies = [],
  activeCompanyId = 'all',
  companyProfile = {},
  onClose,
  onSuccess
}) {
  React.useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.body.setAttribute('data-modal-print-open', 'true');
    return () => document.body.removeAttribute('data-modal-print-open');
  }, []);
  const purity = String(pledge?.purity_karat || '22K').toUpperCase();
  const liveGramRate = useMemo(() => {
    if (purity.includes('24')) return Number(goldRates?.rate24k || 8200);
    if (purity.includes('18')) return Number(goldRates?.rate18k || 6150);
    if (purity.includes('SILVER')) return Number(goldRates?.silver_rate_per_kg || 92000) / 1000;
    return Number(goldRates?.rate22k || 7500);
  }, [purity, goldRates]);

  const netWeight = Number(pledge?.net_weight || 0);
  const currentPrincipal = Number(pledge?.current_principal_balance ?? pledge?.loan_amount ?? 0);

  const defaultCompanyId = useMemo(() => {
    const pledgeComp = Number(pledge?.company_id || 0);
    if (pledgeComp && companies.some((c) => Number(c.id) === pledgeComp)) return String(pledgeComp);
    if (activeCompanyId && activeCompanyId !== 'all' && companies.some((c) => String(c.id) === String(activeCompanyId))) {
      return String(activeCompanyId);
    }
    return companies[0] ? String(companies[0].id) : '1';
  }, [pledge?.company_id, companies, activeCompanyId]);

  const [gramRate, setGramRate] = useState(String(Math.round(liveGramRate)));
  const [ltvPercent, setLtvPercent] = useState(String(Math.min(90, Math.max(50, Number(pledge?.ltv_percent || 75)))));
  const [companyId, setCompanyId] = useState(defaultCompanyId);
  const [topupAmount, setTopupAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('cash');
  const [transactionRef, setTransactionRef] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receiptData, setReceiptData] = useState(null);

  const valuationMetrics = useMemo(() => {
    const rate = Math.max(0, Number(gramRate) || 0);
    const ltv = Math.min(90, Math.max(10, Number(ltvPercent) || 75));
    const currentValuation = Math.round(netWeight * rate);
    const maxPermissibleLoan = Math.round(currentValuation * (ltv / 100));
    const availableTopUp = Math.max(0, maxPermissibleLoan - currentPrincipal);
    const requested = Math.max(0, Math.round(Number(topupAmount) || 0));
    const newPrincipal = currentPrincipal + requested;
    const currentLtv = currentValuation > 0 ? Number(((currentPrincipal / currentValuation) * 100).toFixed(1)) : 0;
    const projectedLtv = currentValuation > 0 ? Number(((newPrincipal / currentValuation) * 100).toFixed(1)) : 0;
    return {
      rate,
      ltv,
      currentValuation,
      maxPermissibleLoan,
      availableTopUp,
      requested,
      newPrincipal,
      currentLtv,
      projectedLtv
    };
  }, [gramRate, ltvPercent, netWeight, currentPrincipal, topupAmount]);

  if (!pledge) return null;

  const selectedCompany = companies.find((c) => String(c.id) === String(companyId)) || companyProfile || {};
  const isClosedOrCancelled = pledge.status === 'closed' || pledge.status === 'cancelled' || pledge.status === 'auctioned';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const amt = Math.round(Number(topupAmount) || 0);
    if (amt <= 0) {
      setError('Please enter a valid Top-Up amount greater than ₹0.');
      return;
    }
    if (amt > valuationMetrics.availableTopUp) {
      setError(`Top-Up amount cannot exceed available eligibility of ${formatINR(valuationMetrics.availableTopUp)}.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.topUpPledge(pledge.id, {
        company_id: Number(companyId) || Number(pledge.company_id) || 1,
        topup_amount: amt,
        payment_mode: paymentMode,
        transaction_ref: transactionRef.trim(),
        ltv_percent: valuationMetrics.ltv,
        current_rate_per_gram: valuationMetrics.rate,
        remarks: remarks.trim()
      });
      setReceiptData(res);
      if (typeof onSuccess === 'function') {
        await onSuccess(res);
      }
    } catch (err) {
      setError(err.message || 'Failed to disburse loan top-up.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadReceiptPdf = () => {
    if (!receiptData?.topup) return;
    const t = receiptData.topup;
    const pl = receiptData.pledge || pledge;
    exportToPDF({
      filenameBase: `MRT Gold_topup_${t.topup_no || pl.pledge_no}`,
      title: 'Jewel Value-Based Loan Top-Up Disbursement Voucher',
      subtitle: `Voucher: ${t.topup_no}  |  Loan: ${pl.pledge_no}  |  Date: ${t.topup_date}`,
      companyName: t.company_name || selectedCompany?.company_name || 'MRT Gold Gold Finance',
      headers: ['Particulars', 'Details'],
      rows: [
        ['Top-Up Voucher No', t.topup_no],
        ['Pledge / Loan No', pl.pledge_no],
        ['Borrower Name', `${pl.customer_name || ''} (${pl.customer_code || ''})`],
        ['Gold Net Weight & Purity', `${Number(pl.net_weight || 0).toFixed(3)} g (${pl.purity_karat || '22K'})`],
        ['Current Market Rate & Valuation', `Rs. ${Number(t.rate_per_gram || 0).toLocaleString('en-IN')}/g -> Rs. ${Number(t.current_valuation || 0).toLocaleString('en-IN')}`],
        ['Max Permissible Loan', `Rs. ${Number(t.max_eligible_loan || 0).toLocaleString('en-IN')} (${t.ltv_percent}% LTV)`],
        ['Previous Active Principal', `Rs. ${Number(t.previous_principal || 0).toLocaleString('en-IN')}`],
        ['Top-Up Amount Disbursed', `Rs. ${Number(t.topup_amount || 0).toLocaleString('en-IN')}`],
        ['New Total Principal Balance', `Rs. ${Number(t.new_principal || 0).toLocaleString('en-IN')}`],
        ['Disbursement Mode', String(t.payment_mode || 'cash').toUpperCase() + (t.transaction_ref ? ` (Ref: ${t.transaction_ref})` : '')],
        ['Authorized By', t.staff_name || 'Staff']
      ],
      orientation: 'portrait'
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/55 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-[#0B1B3B] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/35 flex items-center justify-center text-amber-300 shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold tracking-tight truncate">
                Jewel Value-Based Loan Top-Up
              </h3>
              <p className="text-xs text-blue-200 font-mono truncate">
                {pledge.pledge_no} · {pledge.customer_name} · {netWeight.toFixed(3)}g ({purity})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close Loan Top-Up modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {receiptData?.topup ? (
            /* SUCCESS VOUCHER RECEIPT */
            <div id="MRT Gold-print-document" className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-extrabold text-emerald-950">
                    Loan Top-Up Disbursed &amp; Accounts Synced
                  </h4>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    {receiptData.message || `Top-Up of ${formatINR(receiptData.topup.topup_amount)} added to ${pledge.pledge_no}.`}
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                  <div>
                    <div className="font-black text-slate-900 text-sm uppercase">
                      {receiptData.topup.company_name || selectedCompany?.company_name || 'MRT Gold Gold Finance'}
                    </div>
                    <div className="text-slate-500">Top-Up Disbursement Receipt</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-bold text-amber-900">{receiptData.topup.topup_no}</div>
                    <div className="text-slate-500">{receiptData.topup.topup_date}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="font-sans text-[11px] text-slate-500 block">Previous Principal</span>
                    <strong className="text-sm text-slate-800">{formatINR(receiptData.topup.previous_principal)}</strong>
                  </div>
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                    <span className="font-sans text-[11px] text-emerald-700 block">Top-Up Disbursed</span>
                    <strong className="text-sm text-emerald-900">+{formatINR(receiptData.topup.topup_amount)}</strong>
                  </div>
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                    <span className="font-sans text-[11px] text-amber-800 block">Updated Principal</span>
                    <strong className="text-base text-slate-950">{formatINR(receiptData.topup.new_principal)}</strong>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="font-sans text-[11px] text-slate-500 block">Disbursement Mode</span>
                    <strong className="text-sm uppercase text-slate-900">{receiptData.topup.payment_mode}</strong>
                    {receiptData.topup.transaction_ref && (
                      <span className="block text-[10px] text-slate-500 truncate">Ref: {receiptData.topup.transaction_ref}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="print:hidden flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleDownloadReceiptPdf}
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
              {isClosedOrCancelled && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Top-Up is only available on active loans. This pledge is currently {pledge.status}.</span>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Live Valuation & Top-Up Eligibility Calculator Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="font-sans text-[11px] font-semibold text-slate-500 block">Current Gold Value</span>
                  <strong className="text-sm font-black text-slate-900 mt-0.5 block">
                    {formatINR(valuationMetrics.currentValuation)}
                  </strong>
                  <span className="text-[10px] text-slate-500">
                    {netWeight.toFixed(2)}g × ₹{valuationMetrics.rate.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <span className="font-sans text-[11px] font-semibold text-blue-700 block">Max Loan ({valuationMetrics.ltv}% LTV)</span>
                  <strong className="text-sm font-black text-blue-950 mt-0.5 block">
                    {formatINR(valuationMetrics.maxPermissibleLoan)}
                  </strong>
                  <span className="text-[10px] text-blue-700">Live valuation cap</span>
                </div>

                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <span className="font-sans text-[11px] font-semibold text-amber-800 block">Active Principal</span>
                  <strong className="text-sm font-black text-amber-950 mt-0.5 block">
                    {formatINR(currentPrincipal)}
                  </strong>
                  <span className="text-[10px] text-amber-800">Current LTV {valuationMetrics.currentLtv}%</span>
                </div>

                <div className={`p-3 rounded-xl border ${
                  valuationMetrics.availableTopUp > 0
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-rose-50 border-rose-200'
                }`}>
                  <span className={`font-sans text-[11px] font-semibold block ${
                    valuationMetrics.availableTopUp > 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}>
                    Available Top-Up
                  </span>
                  <strong className={`text-base font-black mt-0.5 block ${
                    valuationMetrics.availableTopUp > 0 ? 'text-emerald-900' : 'text-rose-800'
                  }`}>
                    {formatINR(valuationMetrics.availableTopUp)}
                  </strong>
                  <span className={`text-[10px] ${
                    valuationMetrics.availableTopUp > 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}>
                    {valuationMetrics.availableTopUp > 0 ? 'Eligible now' : 'No headroom'}
                  </span>
                </div>
              </div>

              {/* Rate, LTV & Company Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Current {purity} Rate (₹/g)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={gramRate}
                    onChange={(e) => setGramRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Permissible LTV (%)
                  </label>
                  <input
                    type="number"
                    min="50"
                    max="90"
                    step="1"
                    value={ltvPercent}
                    onChange={(e) => setLtvPercent(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-blue-700" />
                    <span>Company / Account Book</span>
                  </label>
                  <select
                    value={companyId}
                    onChange={(e) => setCompanyId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:border-amber-500 focus:outline-none"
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

              {/* Top-Up Amount Input with Quick Fill */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-slate-800">
                    Top-Up Disbursement Amount (₹) *
                  </label>
                  {valuationMetrics.availableTopUp > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTopupAmount(String(Math.floor(valuationMetrics.availableTopUp * 0.5)))}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-amber-400 text-[11px] font-bold text-slate-700 cursor-pointer"
                      >
                        50% ({formatINR(Math.floor(valuationMetrics.availableTopUp * 0.5))})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTopupAmount(String(valuationMetrics.availableTopUp))}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-[11px] font-bold text-white cursor-pointer"
                      >
                        Max ({formatINR(valuationMetrics.availableTopUp)})
                      </button>
                    </div>
                  )}
                </div>

                <input
                  type="number"
                  min="1"
                  max={valuationMetrics.availableTopUp || undefined}
                  step="1"
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  disabled={valuationMetrics.availableTopUp <= 0 || isClosedOrCancelled}
                  placeholder={valuationMetrics.availableTopUp > 0 ? `Up to ${valuationMetrics.availableTopUp}` : 'Not eligible at current gold rate'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-base font-black text-slate-950 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                  required
                />

                {/* Live Before -> After Projection */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 font-mono text-[11px] tabular-nums">
                  <div className="flex items-center gap-2 text-slate-700">
                    <span>Principal: <strong>{formatINR(currentPrincipal)}</strong></span>
                    <ArrowRight className="w-3.5 h-3.5 text-emerald-600" />
                    <strong className="text-emerald-800">{formatINR(valuationMetrics.newPrincipal)}</strong>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <span>LTV: <strong>{valuationMetrics.currentLtv}%</strong></span>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-600" />
                    <strong className={valuationMetrics.projectedLtv > valuationMetrics.ltv ? 'text-rose-700' : 'text-slate-900'}>
                      {valuationMetrics.projectedLtv}%
                    </strong>
                  </div>
                </div>
              </div>

              {/* Payment Mode Selector */}
              <div className="space-y-2">
                <label className="block font-bold text-slate-700">Disbursement Payment Mode</label>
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

              {/* Ref & Remarks */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {paymentMode !== 'cash' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      UTR / UPI / Card Reference No
                    </label>
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="e.g. UTR2026991827"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-slate-900 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                )}
                <div className={paymentMode === 'cash' ? 'sm:col-span-2' : ''}>
                  <label className="block font-bold text-slate-700 mb-1">Top-Up Remarks / Purpose</label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="e.g. Additional disbursement against appreciated 22K gold value"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Actions */}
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
                  disabled={submitting || valuationMetrics.availableTopUp <= 0 || isClosedOrCancelled}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Coins className="w-4 h-4" />}
                  <span>Disburse Top-Up &amp; Sync Accounts</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
