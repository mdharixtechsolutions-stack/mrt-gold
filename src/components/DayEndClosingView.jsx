import React, { useState, useEffect, useCallback } from 'react';
import {
  Wallet,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  Banknote,
  Coins,
  Printer,
  RefreshCw,
  RotateCcw,
  X,
  Calendar
} from 'lucide-react';
import { api } from '../services/api.js';

const NOTE_DENOMS = [500, 200, 100, 50, 20, 10];
const COIN_DENOMS = [20, 10, 5, 2, 1];

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

export default function DayEndClosingView({ onRefreshData }) {
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState({ type: '', text: '' });

  const [notes, setNotes] = useState({ '500': 0, '200': 0, '100': 0, '50': 0, '20': 0, '10': 0 });
  const [coins, setCoins] = useState({ '20': 0, '10': 0, '5': 0, '2': 0, '1': 0 });
  const [postVarianceVoucher, setPostVarianceVoucher] = useState(false);
  const [remarks, setRemarks] = useState('');

  const showBanner = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner((prev) => (prev.text === text ? { type: '', text: '' } : prev)), 5000);
  };

  const loadDayClose = useCallback(async (targetDate) => {
    setLoading(true);
    try {
      const res = await api.getDayClose(targetDate);
      setSummary(res);
      if (res?.activeClosing?.denominations) {
        setNotes({ '500': 0, '200': 0, '100': 0, '50': 0, '20': 0, '10': 0, ...res.activeClosing.denominations.notes });
        setCoins({ '20': 0, '10': 0, '5': 0, '2': 0, '1': 0, ...res.activeClosing.denominations.coins });
        setRemarks(res.activeClosing.remarks || '');
      } else {
        setNotes({ '500': 0, '200': 0, '100': 0, '50': 0, '20': 0, '10': 0 });
        setCoins({ '20': 0, '10': 0, '5': 0, '2': 0, '1': 0 });
        setRemarks('');
      }
    } catch (err) {
      showBanner('error', err.message || 'Unable to load day-end cash tally.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDayClose(selectedDate);
  }, [selectedDate, loadDayClose]);

  const notesTotal = NOTE_DENOMS.reduce((sum, d) => sum + d * (Number(notes[String(d)]) || 0), 0);
  const coinsTotal = COIN_DENOMS.reduce((sum, d) => sum + d * (Number(coins[String(d)]) || 0), 0);
  const physicalTotal = notesTotal + coinsTotal;

  const softwareCash = Number(summary?.softwareCashBalance || 0);
  const variance = Math.round(physicalTotal - softwareCash);
  const isLocked = summary?.status === 'locked';

  // Convenience helper to auto-fill exact denomination breakdown matching software cash
  const handleAutoFillExact = () => {
    if (isLocked) return;
    let rem = Math.max(0, Math.round(softwareCash));
    const nextNotes = { '500': 0, '200': 0, '100': 0, '50': 0, '20': 0, '10': 0 };
    const nextCoins = { '20': 0, '10': 0, '5': 0, '2': 0, '1': 0 };
    NOTE_DENOMS.forEach((d) => {
      const cnt = Math.floor(rem / d);
      nextNotes[String(d)] = cnt;
      rem -= cnt * d;
    });
    COIN_DENOMS.forEach((d) => {
      const cnt = Math.floor(rem / d);
      nextCoins[String(d)] = cnt;
      rem -= cnt * d;
    });
    setNotes(nextNotes);
    setCoins(nextCoins);
  };

  const handleClearCounts = () => {
    if (isLocked) return;
    setNotes({ '500': 0, '200': 0, '100': 0, '50': 0, '20': 0, '10': 0 });
    setCoins({ '20': 0, '10': 0, '5': 0, '2': 0, '1': 0 });
  };

  const handleLockDay = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.saveDayClose({
        close_date: selectedDate,
        denominations: { notes, coins },
        post_variance_voucher: postVarianceVoucher,
        remarks
      });
      showBanner('success', res.message);
      await loadDayClose(selectedDate);
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to lock day-end cash closing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlockDay = async () => {
    if (!summary?.activeClosing?.id) return;
    setSubmitting(true);
    try {
      const res = await api.unlockDayClose(summary.activeClosing.id);
      showBanner('success', res.message);
      await loadDayClose(selectedDate);
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to reopen closed day.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            Accounts Reconciliation &amp; Cash Vault Lock
          </span>
          <h2 className="text-xl font-black text-slate-900 tracking-tight mt-0.5 flex items-center gap-2">
            <Wallet className="w-5 h-5 text-emerald-600" />
            <span>Day-End Closing &amp; Currency Denomination Cash Tally</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Count physical currency notes &amp; coins, verify against live Software Cash Book balance, highlight Excess or Shortage, and Lock the business day.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent font-mono font-bold text-slate-800 focus:outline-none"
            />
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
              isLocked
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : 'bg-amber-50 text-amber-900 border-amber-300'
            }`}
          >
            {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{isLocked ? 'DAY LOCKED' : 'DAY OPEN'}</span>
          </span>

          <button
            type="button"
            onClick={() => window.print()}
            className="print:hidden px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Tally</span>
          </button>
        </div>
      </div>

      {banner.text && (
        <div
          className={`print:hidden flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${
            banner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner({ type: '', text: '' })} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-xs text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-600" />
          Loading live Cash Book &amp; Day-End Tally...
        </div>
      ) : (
        <form
          id="MRT Gold-register-print"
          onSubmit={handleLockDay}
          className="MRT Gold-register-print grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          {/* Left 7 Cols: Currency Denomination Counter */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Banknote className="w-4 h-4 text-emerald-600" />
                <span>Physical Cash Denomination Counter</span>
              </h3>
              {!isLocked && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoFillExact}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold cursor-pointer"
                  >
                    Auto-Fill Software Balance
                  </button>
                  <button
                    type="button"
                    onClick={handleClearCounts}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                </div>
              )}
            </div>

            {/* Notes Grid */}
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-2.5">
                Currency Notes (₹500 to ₹10)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {NOTE_DENOMS.map((denom) => {
                  const cnt = Number(notes[String(denom)]) || 0;
                  const lineTotal = denom * cnt;
                  return (
                    <div
                      key={`note-${denom}`}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <span className="font-mono font-black text-slate-900 text-xs w-14">₹{denom}</span>
                      <span className="text-slate-400 text-xs">×</span>
                      <input
                        type="number"
                        min="0"
                        disabled={isLocked}
                        value={cnt}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [String(denom)]: Math.max(0, parseInt(e.target.value || '0', 10) || 0) }))
                        }
                        className="w-20 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-mono font-bold text-xs text-slate-900 text-center focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                      />
                      <span className="font-mono tabular-nums font-bold text-xs text-emerald-800 text-right flex-1">
                        {formatINR(lineTotal)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Coins Grid */}
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2.5">
                <Coins className="w-3.5 h-3.5 text-amber-600" />
                <span>Coins (₹20 to ₹1)</span>
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {COIN_DENOMS.map((denom) => {
                  const cnt = Number(coins[String(denom)]) || 0;
                  const lineTotal = denom * cnt;
                  return (
                    <div
                      key={`coin-${denom}`}
                      className="flex items-center justify-between gap-1.5 p-2.5 rounded-xl bg-amber-50/40 border border-amber-200/70"
                    >
                      <span className="font-mono font-black text-amber-950 text-xs w-9">₹{denom}</span>
                      <input
                        type="number"
                        min="0"
                        disabled={isLocked}
                        value={cnt}
                        onChange={(e) =>
                          setCoins((prev) => ({ ...prev, [String(denom)]: Math.max(0, parseInt(e.target.value || '0', 10) || 0) }))
                        }
                        className="w-16 px-2 py-1 rounded-lg bg-white border border-amber-300 font-mono font-bold text-xs text-slate-900 text-center focus:border-amber-500 focus:outline-none disabled:bg-slate-100"
                      />
                      <span className="font-mono tabular-nums font-bold text-[11px] text-amber-900 text-right flex-1">
                        {formatINR(lineTotal)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-slate-600">
                Notes: <strong className="text-slate-900">{formatINR(notesTotal)}</strong> · Coins:{' '}
                <strong className="text-slate-900">{formatINR(coinsTotal)}</strong>
              </span>
              <span className="text-sm font-black text-slate-950">
                Physical Cash Counted: {formatINR(physicalTotal)}
              </span>
            </div>
          </div>

          {/* Right 5 Cols: Reconciliation Comparison & Day Lock */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <h3 className="text-sm font-black text-slate-900 border-b border-slate-100 pb-3">
                Software vs Physical Reconciliation
              </h3>

              <div className="space-y-2.5 text-xs font-mono tabular-nums">
                <div className="flex justify-between p-3 rounded-xl bg-blue-50/70 border border-blue-200">
                  <span className="font-sans font-bold text-blue-900">Software Cash Book Balance</span>
                  <span className="font-black text-blue-950 text-sm">{formatINR(softwareCash)}</span>
                </div>
                <div className="flex justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="font-sans font-bold text-slate-700">Physical Cash Counted</span>
                  <span className="font-black text-slate-950 text-sm">{formatINR(physicalTotal)}</span>
                </div>

                {/* Variance Status Box */}
                <div
                  className={`p-4 rounded-xl border ${
                    variance === 0
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : variance > 0
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : 'bg-rose-50 border-rose-300 text-rose-950'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-sans font-extrabold text-xs flex items-center gap-1.5">
                      {variance === 0 ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <AlertTriangle className={`w-4 h-4 ${variance > 0 ? 'text-amber-600' : 'text-rose-600'}`} />
                      )}
                      <span>
                        {variance === 0
                          ? 'EXACT CASH TALLY (BALANCED)'
                          : variance > 0
                            ? 'CASH EXCESS DETECTED'
                            : 'CASH SHORTAGE DETECTED'}
                      </span>
                    </span>
                    <span className="text-base font-black">
                      {variance > 0 ? `+${formatINR(variance)}` : variance < 0 ? `-${formatINR(Math.abs(variance))}` : '₹0'}
                    </span>
                  </div>
                  <p className="font-sans text-[11px] mt-1 opacity-85">
                    {variance === 0
                      ? 'Physical vault cash matches the live Accounts Cash Book to the rupee.'
                      : variance > 0
                        ? 'Physical drawer holds more cash than recorded vouchers. Check unposted receipts or post an adjustment.'
                        : 'Physical drawer is short of software cash balance. Verify disbursements before locking the day.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1 text-[11px]">
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="font-sans text-slate-500 block">Today Cash Inflows</span>
                    <strong className="text-emerald-700">+{formatINR(summary?.cashInflowsToday || 0)}</strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="font-sans text-slate-500 block">Today Cash Outflows</span>
                    <strong className="text-rose-700">-{formatINR(summary?.cashOutflowsToday || 0)}</strong>
                  </div>
                </div>
              </div>

              {!isLocked && variance !== 0 && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/60 border border-amber-200 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={postVarianceVoucher}
                    onChange={(e) => setPostVarianceVoucher(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-amber-600"
                  />
                  <span className="text-amber-950 font-medium">
                    Auto-post Cash {variance > 0 ? 'Excess' : 'Shortage'} reconciliation voucher ({formatINR(Math.abs(variance))}) so Cash Book &amp; Dashboard match physical cash.
                  </span>
                </label>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Closing Remarks</label>
                <textarea
                  rows={2}
                  disabled={isLocked}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Cashier hand-over note or reconciliation explanation..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                />
              </div>

              <div className="pt-2 flex flex-col gap-2">
                {!isLocked ? (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{submitting ? 'Locking Day...' : `Close & Lock Day (${selectedDate})`}</span>
                  </button>
                ) : (
                  <div className="space-y-2">
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold">
                      Locked by <strong>{summary?.activeClosing?.closed_by}</strong> ({summary?.activeClosing?.closed_by_role})
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleUnlockDay}
                      className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Reopen Day for Audit Correction</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Day-End Closing History Register */}
      {(summary?.history || []).length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-black text-slate-900">Day-End Closing &amp; Cash Lock Register</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[11px]">
                  <th className="p-3">Business Date</th>
                  <th className="p-3 text-right">Software Cash</th>
                  <th className="p-3 text-right">Physical Counted</th>
                  <th className="p-3 text-right">Variance</th>
                  <th className="p-3 text-center">Lock Status</th>
                  <th className="p-3">Closed By</th>
                  <th className="p-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {summary.history.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="p-3 font-bold text-slate-900">{row.close_date}</td>
                    <td className="p-3 text-right text-slate-700">{formatINR(row.software_cash_balance)}</td>
                    <td className="p-3 text-right font-bold text-slate-900">{formatINR(row.physical_cash_counted)}</td>
                    <td
                      className={`p-3 text-right font-bold ${
                        row.variance === 0 ? 'text-emerald-700' : row.variance > 0 ? 'text-amber-700' : 'text-rose-700'
                      }`}
                    >
                      {row.variance === 0
                        ? 'Balanced (₹0)'
                        : row.variance > 0
                          ? `Excess +${formatINR(row.variance)}`
                          : `Shortage -${formatINR(Math.abs(row.variance))}`}
                    </td>
                    <td className="p-3 text-center font-sans">
                      <span
                        className={`text-[11px] font-bold ${
                          row.status === 'locked' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {row.status === 'locked' ? 'Locked' : 'Reopened'}
                      </span>
                    </td>
                    <td className="p-3 font-sans font-semibold text-slate-800">{row.closed_by}</td>
                    <td className="p-3 font-sans text-slate-600">{row.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
