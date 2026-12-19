import React, { useMemo, useState } from 'react';
import {
  X,
  Calculator,
  Scale,
  Percent,
  IndianRupee,
  TrendingUp,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  CalendarClock
} from 'lucide-react';

function buildClientEmiSchedule(principal, monthlyRatePercent, tenureMonths) {
  const P = Math.max(0, Number(principal) || 0);
  const r = Math.max(0, Number(monthlyRatePercent) || 0) / 100;
  const n = Math.max(1, Math.min(60, Math.round(Number(tenureMonths) || 12)));

  if (P <= 0) return { emiAmount: 0, totalPayable: 0, totalInterest: 0, schedule: [] };

  let emi = 0;
  if (r === 0) {
    emi = Math.round(P / n);
  } else {
    const factor = Math.pow(1 + r, n);
    emi = Math.round((P * r * factor) / (factor - 1));
  }

  let balance = P;
  let totalInterest = 0;
  const schedule = [];

  for (let i = 1; i <= n; i += 1) {
    const interest = Math.round(balance * r);
    let principalPart = i === n ? Math.round(balance) : Math.max(0, emi - interest);
    if (principalPart > balance) principalPart = Math.round(balance);
    const installmentAmount = principalPart + interest;
    balance = Math.max(0, Math.round(balance - principalPart));
    totalInterest += interest;

    schedule.push({
      installment_no: i,
      emi_amount: installmentAmount,
      principal_component: principalPart,
      interest_component: interest,
      closing_balance: balance
    });
  }

  return {
    emiAmount: emi,
    totalPayable: P + totalInterest,
    totalInterest,
    schedule
  };
}

export default function GoldLoanCalculatorModal({
  goldRates = {},
  schemes = [],
  onClose,
  onApplyToPledge
}) {
  const safeLtvThreshold = Number(goldRates?.safeLtvThreshold || 75);

  const getRateForPurity = (purity) => {
    if (purity === '24K') return Number(goldRates?.rate24k || 7850);
    if (purity === '18K') return Number(goldRates?.rate18k || 5890);
    if (purity === 'Silver') return Math.round(Number(goldRates?.silverRate10g || 960) / 10);
    return Number(goldRates?.rate22k || 7200);
  };

  const [purity, setPurity] = useState('22K');
  const [grossWeight, setGrossWeight] = useState('24.00');
  const [stoneWeight, setStoneWeight] = useState('0.50');
  const [customRate, setCustomRate] = useState(String(getRateForPurity('22K')));
  const [ltvPercent, setLtvPercent] = useState(75);
  const [selectedSchemeId, setSelectedSchemeId] = useState(schemes[0]?.id ? String(schemes[0].id) : '');
  const [loanRepaymentType, setLoanRepaymentType] = useState('interest');
  const [tenureMonths, setTenureMonths] = useState(12);
  const [requestedLoan, setRequestedLoan] = useState('');
  const [showSchedule, setShowSchedule] = useState(false);

  const selectedScheme = useMemo(
    () => schemes.find((s) => String(s.id) === String(selectedSchemeId)) || schemes[0] || null,
    [schemes, selectedSchemeId]
  );

  const monthlyRate = Number(selectedScheme?.interest_rate_monthly || 1.5);

  const handlePurityChange = (nextPurity) => {
    setPurity(nextPurity);
    setCustomRate(String(getRateForPurity(nextPurity)));
  };

  const calc = useMemo(() => {
    const gross = Math.max(0, Number(grossWeight) || 0);
    const stone = Math.max(0, Math.min(gross, Number(stoneWeight) || 0));
    const net = Number(Math.max(0, gross - stone).toFixed(3));
    const rate = Math.max(0, Number(customRate) || 0);
    const marketValuation = Math.round(net * rate);
    const maxEligibleLoan = Math.round(marketValuation * (Number(ltvPercent) / 100));
    const finalLoan = requestedLoan !== '' && Number(requestedLoan) > 0
      ? Math.round(Number(requestedLoan))
      : maxEligibleLoan;
    const effectiveLtv = marketValuation > 0 ? Number(((finalLoan / marketValuation) * 100).toFixed(1)) : 0;
    const isLtvBreach = effectiveLtv > safeLtvThreshold;

    const monthlyInterestOnly = Math.round(finalLoan * (monthlyRate / 100));
    const totalInterestOnly = monthlyInterestOnly * Math.max(1, Number(tenureMonths) || 12);
    const emiPlan = buildClientEmiSchedule(finalLoan, monthlyRate, tenureMonths);

    return {
      gross,
      stone,
      net,
      rate,
      marketValuation,
      maxEligibleLoan,
      finalLoan,
      effectiveLtv,
      isLtvBreach,
      monthlyInterestOnly,
      totalInterestOnly,
      emiPlan
    };
  }, [grossWeight, stoneWeight, customRate, ltvPercent, requestedLoan, monthlyRate, tenureMonths, safeLtvThreshold]);

  const handleApply = () => {
    if (!onApplyToPledge) return;
    onApplyToPledge({
      purity_karat: purity,
      gross_weight: calc.gross,
      stone_weight: calc.stone,
      net_weight: calc.net,
      market_rate_per_gram: calc.rate,
      ltv_percent: Number(ltvPercent),
      loan_amount: calc.finalLoan,
      scheme_id: selectedScheme?.id || '',
      loan_repayment_type: loanRepaymentType,
      emi_tenure_months: Number(tenureMonths)
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-amber-50 via-white to-blue-50 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-sm">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 leading-tight">Gold Loan Eligibility Calculator</h2>
              <p className="text-xs text-slate-500">
                Instant appraisal &amp; Interest / EMI estimator synced with live branch gold rates
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            aria-label="Close calculator"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Inputs */}
          <div className="lg:col-span-7 space-y-5">
            {/* Purity Selector */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
                Gold / Metal Purity
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { key: '24K', label: '24K (99.9%)', rate: getRateForPurity('24K') },
                  { key: '22K', label: '22K (916)', rate: getRateForPurity('22K') },
                  { key: '18K', label: '18K (750)', rate: getRateForPurity('18K') },
                  { key: 'Silver', label: 'Silver /g', rate: getRateForPurity('Silver') }
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handlePurityChange(opt.key)}
                    className={`px-3 py-2.5 rounded-xl border text-left transition-all ${
                      purity === opt.key
                        ? 'bg-amber-50 border-amber-500 text-amber-900 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-bold">{opt.key}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">₹{opt.rate.toLocaleString('en-IN')}/g</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Weight & Rate Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Gross Weight (g)
                </label>
                <div className="relative">
                  <Scale className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={grossWeight}
                    onChange={(e) => setGrossWeight(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                    placeholder="24.00"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Stone Deduction (g)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={stoneWeight}
                  onChange={(e) => setStoneWeight(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Market Rate (₹/g)
                </label>
                <div className="relative">
                  <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    step="1"
                    min="1"
                    value={customRate}
                    onChange={(e) => setCustomRate(e.target.value)}
                    className="w-full pl-8 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                  />
                </div>
              </div>
            </div>

            {/* LTV Slider */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Percent className="w-3.5 h-3.5 text-amber-600" />
                  Loan-to-Value (LTV) Eligibility Ratio
                </label>
                <span className="text-sm font-bold text-slate-900 tabular-nums">{ltvPercent}%</span>
              </div>
              <input
                type="range"
                min="50"
                max="85"
                step="1"
                value={ltvPercent}
                onChange={(e) => {
                  setLtvPercent(Number(e.target.value));
                  setRequestedLoan('');
                }}
                className="w-full accent-amber-600 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500 mt-1 tabular-nums">
                <span>50% (Conservative)</span>
                <span className="text-emerald-700 font-semibold">Safe Cap: {safeLtvThreshold}%</span>
                <span>85% (Max)</span>
              </div>
            </div>

            {/* Scheme, Repayment Type & Tenure */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Interest Scheme
                </label>
                <select
                  value={selectedSchemeId}
                  onChange={(e) => setSelectedSchemeId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                >
                  {schemes.length === 0 ? (
                    <option value="">Standard Monthly (1.5% / mo)</option>
                  ) : (
                    schemes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.scheme_name} ({s.interest_rate_monthly}% / mo)
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Custom Requested Loan (Optional ₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={requestedLoan}
                  onChange={(e) => setRequestedLoan(e.target.value)}
                  placeholder={`Max ₹${calc.maxEligibleLoan.toLocaleString('en-IN')}`}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Loan Repayment Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLoanRepaymentType('interest')}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                      loanRepaymentType === 'interest'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Interest Type
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoanRepaymentType('emi')}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                      loanRepaymentType === 'emi'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    EMI Type
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Tenure (Months)
                </label>
                <select
                  value={tenureMonths}
                  onChange={(e) => setTenureMonths(Number(e.target.value))}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                >
                  {[3, 6, 9, 12, 18, 24, 36].map((m) => (
                    <option key={m} value={m}>
                      {m} Months
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Right Column: Live Eligibility Summary */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white p-5 shadow-lg">
              <div className="flex items-center justify-between text-xs text-amber-300 font-semibold uppercase tracking-wider mb-1">
                <span>Max Eligible Loan</span>
                <span>{purity} · {calc.net.toFixed(2)}g Net</span>
              </div>
              <div className="text-3xl font-extrabold tracking-tight tabular-nums text-white">
                ₹{calc.finalLoan.toLocaleString('en-IN')}
              </div>
              <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-400">Market Gold Value</div>
                  <div className="text-base font-bold text-amber-300 tabular-nums mt-0.5">
                    ₹{calc.marketValuation.toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Effective LTV</div>
                  <div className={`text-base font-bold tabular-nums mt-0.5 ${calc.isLtvBreach ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {calc.effectiveLtv}%
                  </div>
                </div>
              </div>
            </div>

            {calc.isLtvBreach ? (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">LTV exceeds safe threshold ({safeLtvThreshold}%).</span> Consider reducing loan amount to ₹{Math.round(calc.marketValuation * (safeLtvThreshold / 100)).toLocaleString('en-IN')} to stay protected against gold rate drops.
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs text-emerald-800">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Within RBI / Branch Safe LTV cap ({safeLtvThreshold}%). Instant approval eligible.</span>
              </div>
            )}

            {/* Repayment Summary Card */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wide">
                <span className="flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-blue-600" />
                  {loanRepaymentType === 'emi' ? 'EMI Amortization Estimate' : 'Interest-Only Estimate'}
                </span>
                <span className="text-blue-700">{monthlyRate}% / mo</span>
              </div>

              {loanRepaymentType === 'emi' ? (
                <>
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs text-slate-600">Monthly EMI ({tenureMonths} mos)</span>
                    <span className="text-xl font-extrabold text-emerald-700 tabular-nums">
                      ₹{calc.emiPlan.emiAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Total Interest Payable</span>
                    <span className="font-bold text-slate-800 tabular-nums">
                      ₹{calc.emiPlan.totalInterest.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Total Repayment (P + I)</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      ₹{calc.emiPlan.totalPayable.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowSchedule((v) => !v)}
                    className="w-full mt-2 py-2 px-3 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-blue-700 hover:bg-blue-50 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {showSchedule ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    {showSchedule ? 'Hide' : 'Preview'} Month-by-Month EMI Schedule
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs text-slate-600">Monthly Interest</span>
                    <span className="text-xl font-extrabold text-blue-700 tabular-nums">
                      ₹{calc.monthlyInterestOnly.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Total Interest ({tenureMonths} mos)</span>
                    <span className="font-bold text-slate-800 tabular-nums">
                      ₹{calc.totalInterestOnly.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Principal Due at Closure</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      ₹{calc.finalLoan.toLocaleString('en-IN')}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Expandable EMI Schedule Table */}
          {loanRepaymentType === 'emi' && showSchedule && calc.emiPlan.schedule.length > 0 && (
            <div className="lg:col-span-12 border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Reducing-Balance EMI Amortization Schedule ({tenureMonths} Installments)</span>
                <span className="text-slate-500 font-medium">Principal: ₹{calc.finalLoan.toLocaleString('en-IN')}</span>
              </div>
              <div className="max-h-52 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-white sticky top-0 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 px-3 text-left font-semibold">#</th>
                      <th className="py-2 px-3 text-right font-semibold">EMI Amount</th>
                      <th className="py-2 px-3 text-right font-semibold">Principal</th>
                      <th className="py-2 px-3 text-right font-semibold">Interest</th>
                      <th className="py-2 px-3 text-right font-semibold">Closing Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {calc.emiPlan.schedule.map((row) => (
                      <tr key={row.installment_no} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-semibold text-slate-700">EMI {row.installment_no}</td>
                        <td className="py-2 px-3 text-right font-bold text-slate-900">₹{row.emi_amount.toLocaleString('en-IN')}</td>
                        <td className="py-2 px-3 text-right text-emerald-700">₹{row.principal_component.toLocaleString('en-IN')}</td>
                        <td className="py-2 px-3 text-right text-amber-700">₹{row.interest_component.toLocaleString('en-IN')}</td>
                        <td className="py-2 px-3 text-right font-medium text-slate-700">₹{row.closing_balance.toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-amber-600" />
            Live benchmark: 22K ₹{Number(goldRates?.rate22k || 7200).toLocaleString('en-IN')}/g · 24K ₹{Number(goldRates?.rate24k || 7850).toLocaleString('en-IN')}/g
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Close
            </button>
            {onApplyToPledge && (
              <button
                type="button"
                onClick={handleApply}
                disabled={calc.net <= 0 || calc.finalLoan <= 0}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm flex items-center gap-2 transition-colors"
              >
                Use in New Pledge
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
