import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  Printer,
  CheckCircle2,
  Eye,
  Search,
  CreditCard,
  Gavel,
  X,
  RefreshCw,
  FileText,
  PhoneCall,
  Clock,
  TrendingUp,
  ShieldCheck,
  BellRing,
  Receipt
} from 'lucide-react';
import { api } from '../services/api.js';
import WhatsAppShareButton from './WhatsAppShareButton.jsx';
import ActionDropdown from './ActionDropdown.jsx';
import { buildDueReminderMessage } from '../utils/whatsappUtils.js';

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

export default function PendingListView({
  pledges = [],
  onSelectPledge,
  onRefreshData,
  companyProfile = {},
  initialFilter = 'all',
  onOpenVoiceCall = null,
  onOpenMarginCall = null,
  onOpenTopUp = null,
  goldRates = null,
  voiceCallLogs = []
}) {
  const [filterType, setFilterType] = useState(initialFilter || 'all'); // 'all' | 'overdue' | 'auction' | 'completed_auctions' | 'call_history'
  const [search, setSearch] = useState('');
  const [selectedNoticePledge, setSelectedNoticePledge] = useState(null);
  const [auctionModalPledge, setAuctionModalPledge] = useState(null);
  const [completedAuctions, setCompletedAuctions] = useState([]);
  const [noticeBanner, setNoticeBanner] = useState(null);
  const [submittingAuction, setSubmittingAuction] = useState(false);

  const [bidForm, setBidForm] = useState({
    bidder_name: '',
    bidder_phone: '',
    bidder_id_proof: '',
    winning_bid_amount: '',
    auction_expenses: 750,
    payment_mode: 'bank_transfer',
    auction_date: new Date().toISOString().split('T')[0],
    remarks: ''
  });
  const [bidError, setBidError] = useState('');

  useEffect(() => {
    if (initialFilter) {
      setFilterType(initialFilter);
    }
  }, [initialFilter]);

  const loadAuctions = useCallback(async () => {
    try {
      const res = await api.getAuctions(1);
      if (Array.isArray(res?.completed)) {
        setCompletedAuctions(res.completed);
      }
    } catch {
      // fallback gracefully
    }
  }, []);

  useEffect(() => {
    loadAuctions();
  }, [loadAuctions, pledges.length]);

  const showBanner = (type, message) => {
    setNoticeBanner({ type, message });
    setTimeout(() => setNoticeBanner((prev) => (prev?.message === message ? null : prev)), 5000);
  };

  // Compute pending & auction eligibility dynamically with strict scheme rules
  const today = new Date();
  const pendingItems = pledges
    .filter((p) => {
      if (p.status === 'closed' || p.status === 'auctioned' || p.status === 'cancelled') return false;
      const disDate = new Date(p.disbursement_date || p.created_at);
      const daysSinceDisbursement = Math.floor((today - disDate) / (1000 * 60 * 60 * 24));
      const cycleDays = Number(p.cycle_days || 30);
      // Strictly exclude brand-new loans whose 1-month cycle (30 days) has not completed
      return daysSinceDisbursement >= cycleDays;
    })
    .map((p) => {
      const dueDate = new Date(p.due_date);
      const isPastDue = today > dueDate;
      const overdueDays = isPastDue ? Math.floor((today - dueDate) / (1000 * 60 * 60 * 24)) : 0;
      const gracePeriodDays = Number(p.grace_period_days || p.scheme_grace_period || 90);
      // Auctions list: ONLY overdue loans where full loan tenure PLUS grace period has completely expired
      const isAuctionEligible = isPastDue && overdueDays >= gracePeriodDays;

      const principal = Number(p.current_principal_balance ?? p.loan_amount ?? 0);
      const accrued = Number(p.accrued_interest || 0);
      const penalty = overdueDays > 0 ? Math.round(principal * (0.02 / 30) * overdueDays) : 0;
      const totalDues = principal + accrued + penalty;
      const liveVal = Number(p.live_market_valuation || p.market_valuation || 0);
      const reservePrice = Math.round(liveVal * 0.9);

      let noticeStage = 'Monthly Interest Due';
      if (isAuctionEligible) noticeStage = `Auction Eligible (Tenure + ${gracePeriodDays}d Grace Expired)`;
      else if (overdueDays > 60) noticeStage = '2nd Legal Notice';
      else if (overdueDays > 0) noticeStage = 'Overdue Reminder';

      return {
        ...p,
        isPastDue,
        overdueDays,
        gracePeriodDays,
        isAuctionEligible,
        penaltyAmount: penalty,
        totalDues,
        reservePrice,
        noticeStage
      };
    })
    .sort((a, b) => b.overdueDays - a.overdueDays);

  const safeCap = Number(goldRates?.safeLtvThreshold || 75);
  const overdueCount = pendingItems.filter((p) => p.isPastDue).length;
  const auctionEligibleCount = pendingItems.filter((p) => p.isAuctionEligible).length;
  const ltvBreachCount = pendingItems.filter((p) => p.is_ltv_breach || (p.live_ltv_percent && p.live_ltv_percent > safeCap)).length;

  const filtered = pendingItems.filter((p) => {
    if (filterType === 'overdue' && !p.isPastDue) return false;
    if (filterType === 'auction' && !p.isAuctionEligible) return false;
    if (filterType === 'margin_call') {
      const isBreached = p.is_ltv_breach || (p.live_ltv_percent && p.live_ltv_percent > safeCap);
      if (!isBreached) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const [tradePending, setTradePending] = useState({ supplierPending: [], savingsDue: [], salesCreditPending: [] });

  useEffect(() => {
    api.get('/gold-trade/pending')
      .then((res) => { if (res.data) setTradePending(res.data); })
      .catch(() => {});
  }, []);

  return (
      p.pledge_no?.toLowerCase().includes(q) ||
      p.customer_name?.toLowerCase().includes(q) ||
      p.customer_phone?.includes(q) ||
      p.item_summary?.toLowerCase().includes(q)
    );
  });

  const handleOpenAuctionSaleModal = (pledge) => {
    setBidError('');
    setAuctionModalPledge(pledge);
    setBidForm({
      bidder_name: '',
      bidder_phone: '',
      bidder_id_proof: '',
      winning_bid_amount: String(Math.max(pledge.reservePrice || 0, pledge.totalDues || 0)),
      auction_expenses: 750,
      payment_mode: 'bank_transfer',
      auction_date: new Date().toISOString().split('T')[0],
      remarks: ''
    });
  };

  const handleLogAuctionNotice = async (pledge) => {
    try {
      const res = await api.logAuctionNotice({
        pledge_id: pledge.id,
        venue: companyProfile?.address || 'T. Nagar Main Branch Registered Office',
        notice_charges: 750
      });
      showBanner('success', res.message || `Auction notice logged for ${pledge.pledge_no}.`);
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to log auction notice.');
    }
  };

  const handleSettleAuctionSubmit = async (e) => {
    e.preventDefault();
    if (!auctionModalPledge) return;
    setBidError('');

    const cleanPhone = String(bidForm.bidder_phone || '').replace(/\D/g, '');
    if (!bidForm.bidder_name.trim()) {
      setBidError('Winning bidder full name is required.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setBidError('Bidder mobile number must be strictly 10 numeric digits.');
      return;
    }
    if (!Number(bidForm.winning_bid_amount) || Number(bidForm.winning_bid_amount) <= 0) {
      setBidError('Winning bid amount must be greater than zero.');
      return;
    }

    setSubmittingAuction(true);
    try {
      const res = await api.settleAuction({
        pledge_id: auctionModalPledge.id,
        ...bidForm,
        bidder_phone: cleanPhone,
        winning_bid_amount: Number(bidForm.winning_bid_amount),
        auction_expenses: Number(bidForm.auction_expenses) || 0
      });
      setAuctionModalPledge(null);
      showBanner('success', res.message || 'Auction settlement recorded.');
      await loadAuctions();
      setFilterType('completed_auctions');
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      setBidError(err.message || 'Failed to record auction settlement.');
    } finally {
      setSubmittingAuction(false);
    }
  };

  const modalTotalDuesWithExpenses = auctionModalPledge
    ? Number(auctionModalPledge.totalDues || 0) + (Number(bidForm.auction_expenses) || 0)
    : 0;
  const modalNetDiff = Math.round((Number(bidForm.winning_bid_amount) || 0) - modalTotalDuesWithExpenses);

  const [tradePending, setTradePending] = useState({ supplierPending: [], savingsDue: [], salesCreditPending: [] });

  useEffect(() => {
    api.get('/gold-trade/pending')
      .then((res) => { if (res.data) setTradePending(res.data); })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
            Delinquency Recovery, WhatsApp Reminders &amp; Statutory Auction Workflow
          </span>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-0.5">
            Pending Overdue List &amp; Public Auction Register
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Send instant WhatsApp due/overdue reminders, print statutory notices, record winning bidder sales, and calculate exact Surplus or Shortfall.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
          <div className="px-3.5 py-2 rounded-xl bg-orange-50 border border-orange-200">
            <span className="font-sans text-[10px] font-bold uppercase text-orange-800 block">Overdue Loans</span>
            <strong className="text-base font-black text-orange-950">{overdueCount}</strong>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200">
            <span className="font-sans text-[10px] font-bold uppercase text-rose-800 block">Auction Eligible (&gt;90d)</span>
            <strong className="text-base font-black text-rose-950">{auctionEligibleCount}</strong>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200">
            <span className="font-sans text-[10px] font-bold uppercase text-emerald-800 block">Auctions Settled</span>
            <strong className="text-base font-black text-emerald-950">{completedAuctions.length}</strong>
          </div>
        </div>
      </div>

      {noticeBanner && (
        <div
          className={`print:hidden flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${noticeBanner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
        >
          <span>{noticeBanner.message}</span>
          <button type="button" onClick={() => setNoticeBanner(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Workflow Filter Bar */}
      <div className="print:hidden bg-white border border-slate-200 rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search packet number, borrower name, mobile..."
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {[
            { id: 'all', label: `All Open (${pendingItems.length})` },
            { id: 'overdue', label: `Overdue (${overdueCount})` },
            { id: 'margin_call', label: `Margin Call / LTV Risk (${ltvBreachCount})` },
            { id: 'auction', label: `Auction Eligible (${auctionEligibleCount})` },
            { id: 'completed_auctions', label: `Completed Auctions (${completedAuctions.length})` },
            { id: 'call_history', label: `Voice Call Logs (${voiceCallLogs.length})` }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${filterType === tab.id
                  ? tab.id === 'auction'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* VOICE CALL & FOLLOW-UP HISTORY LOGS */}
      {filterType === 'call_history' ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-indigo-600" />
              <span>Voice Call &amp; Recovery Follow-up Logs</span>
            </h2>
            <span className="text-xs font-mono text-slate-500">
              {voiceCallLogs.length} Logged Calls
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[11px]">
                  <th className="p-3">Customer / Mobile</th>
                  <th className="p-3">Pledge No</th>
                  <th className="p-3">Call Type &amp; Status</th>
                  <th className="p-3">Staff Remarks &amp; Promise-to-Pay</th>
                  <th className="p-3">Next Follow-up</th>
                  <th className="p-3">Staff &amp; Time</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {voiceCallLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      No voice calls recorded yet. Click the indigo Voice Call button on any overdue or auction account to start.
                    </td>
                  </tr>
                ) : (
                  voiceCallLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">{log.customer_name}</span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {log.customer_code ? `${log.customer_code} · ` : ''}{log.mobile_number}
                        </span>
                      </td>
                      <td className="p-3 font-mono font-bold text-amber-900">{log.pledge_no || '—'}</td>
                      <td className="p-3 space-y-1">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${log.call_status === 'Answered'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : log.call_status === 'Callback Requested'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                          {log.call_status}
                        </span>
                        <span className="block text-[10px] text-slate-500">{log.call_type}</span>
                      </td>
                      <td className="p-3 max-w-xs">
                        <p className="text-slate-800">{log.staff_remarks || '—'}</p>
                        {log.promise_to_pay_date && (
                          <span className="inline-block mt-1 text-[10px] font-mono font-bold text-emerald-700">
                            Promise-to-Pay: {log.promise_to_pay_date}
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-mono text-[11px] text-indigo-700 font-semibold">
                        {log.next_followup_at ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {log.next_followup_at.replace('T', ' ')}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="p-3 text-[11px] text-slate-600">
                        <span className="font-bold text-slate-800 block">{log.staff_name}</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {log.created_at ? new Date(log.created_at).toLocaleString('en-IN') : ''}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {onOpenVoiceCall && (
                          <button
                            type="button"
                            onClick={() => onOpenVoiceCall({
                              customer_id: log.customer_id,
                              customer_code: log.customer_code,
                              customer_name: log.customer_name,
                              mobile_number: log.mobile_number,
                              pledge_id: log.pledge_id,
                              pledge_no: log.pledge_no,
                              company_id: log.company_id,
                              company_name: log.company_name,
                              defaultReminderType: 'overdue_alert'
                            })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer"
                          >
                            <PhoneCall className="w-3 h-3" />
                            <span>Call</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : filterType === 'completed_auctions' ? (
        <div
          id="MRT Gold-register-print"
          className={`bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 print:border-none print:shadow-none ${selectedNoticePledge ? 'print:hidden' : 'MRT Gold-register-print'}`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Gavel className="w-4 h-4 text-rose-600" />
              <span>Completed Auction Settlements (Bidder, Winning Bid &amp; Surplus/Shortfall)</span>
            </h2>
            <button
              type="button"
              onClick={() => window.print()}
              className="print:hidden px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Register</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[11px]">
                  <th className="p-3">Auction No / Packet</th>
                  <th className="p-3">Borrower &amp; Gold Wt</th>
                  <th className="p-3">Winning Bidder</th>
                  <th className="p-3 text-right">Total Loan Dues</th>
                  <th className="p-3 text-right">Winning Bid</th>
                  <th className="p-3 text-right">Surplus / Shortfall</th>
                  <th className="p-3">Date &amp; Mode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {completedAuctions.map((auc) => (
                  <tr key={auc.id} className="hover:bg-slate-50">
                    <td className="p-3">
                      <span className="font-bold text-rose-800 block">{auc.auction_no}</span>
                      <span className="text-[11px] text-slate-500">{auc.pledge_no}</span>
                    </td>
                    <td className="p-3 font-sans">
                      <span className="font-bold text-slate-900 block">{auc.customer_name}</span>
                      <span className="text-[11px] font-mono text-amber-800">
                        {Number(auc.net_weight || 0).toFixed(3)}g ({auc.purity_karat})
                      </span>
                    </td>
                    <td className="p-3 font-sans">
                      <span className="font-bold text-slate-900 block">{auc.bidder_name}</span>
                      <span className="text-[11px] font-mono text-slate-500">{auc.bidder_phone}</span>
                    </td>
                    <td className="p-3 text-right text-slate-800">{formatINR(auc.total_dues)}</td>
                    <td className="p-3 text-right font-black text-slate-950">{formatINR(auc.winning_bid_amount)}</td>
                    <td className="p-3 text-right font-bold">
                      {auc.settlement_type === 'surplus' ? (
                        <span className="text-emerald-700">Surplus +{formatINR(auc.surplus_amount)}</span>
                      ) : auc.settlement_type === 'shortfall' ? (
                        <span className="text-rose-700">Shortfall -{formatINR(auc.shortfall_amount)}</span>
                      ) : (
                        <span className="text-slate-700">Exact Match (₹0)</span>
                      )}
                    </td>
                    <td className="p-3 font-sans text-[11px] text-slate-600">
                      <span className="font-mono block text-slate-800">{auc.auction_date}</span>
                      <span className="uppercase">{auc.payment_mode}</span>
                    </td>
                  </tr>
                ))}
                {completedAuctions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-10 text-center font-sans text-slate-500">
                      No completed public auctions recorded yet. Open an overdue loan and click <strong>Record Auction</strong> to settle a winning bid.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* PENDING & AUCTION ELIGIBLE TABLE */
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                  <th className="p-3">Packet No</th>
                  <th className="p-3">Borrower</th>
                  <th className="p-3">Gold Wt / Reserve</th>
                  <th className="p-3 text-right">Total Dues</th>
                  <th className="p-3">Maturity / Overdue</th>
                  <th className="p-3">Stage</th>
                  <th className="p-3 text-right">Actions &amp; WhatsApp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 font-mono font-bold text-amber-900">
                      <span>{p.pledge_no}</span>
                      {p.auction_notice && (
                        <span className="block text-[10px] font-sans text-rose-700 font-semibold">
                          Notice Sent ({p.auction_notice.notice_date})
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      <span className="font-bold text-slate-900 block">{p.customer_name}</span>
                      <span className="text-[11px] font-mono text-slate-500">{p.customer_phone}</span>
                    </td>
                    <td className="p-3 font-mono tabular-nums">
                      <span className="font-bold text-slate-900 block">
                        {Number(p.net_weight || 0).toFixed(3)}g ({p.purity_karat || '22K'})
                      </span>
                      <span className="text-[11px] text-slate-500">Reserve: {formatINR(p.reservePrice)}</span>
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums">
                      <strong className="text-slate-950 block">{formatINR(p.totalDues)}</strong>
                      <span className="text-[10px] text-amber-800">
                        P: {formatINR(p.current_principal_balance)} · I+Pen: {formatINR(p.accrued_interest + p.penaltyAmount)}
                      </span>
                    </td>
                    <td className="p-3 font-mono tabular-nums">
                      <span className={`block font-bold ${p.isPastDue ? 'text-rose-700' : 'text-slate-800'}`}>
                        {p.due_date}
                      </span>
                      {p.isPastDue ? (
                        <span className="text-[10px] font-bold text-rose-600">{p.overdueDays} Days Overdue</span>
                      ) : (
                        <span className="text-[10px] text-emerald-700">Within Due Date</span>
                      )}
                    </td>
                    <td className="p-3">
                      <span
                        className={`text-[11px] font-bold ${p.overdueDays > 90
                            ? 'text-rose-700'
                            : p.overdueDays > 60
                              ? 'text-amber-800'
                              : p.isPastDue
                                ? 'text-orange-700'
                                : 'text-slate-600'
                          }`}
                      >
                        {p.noticeStage}
                      </span>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <WhatsAppShareButton
                          compact
                          phone={p.customer_phone}
                          title={p.overdueDays > 90 ? 'Send WhatsApp Auction Notice' : 'Send WhatsApp Due Reminder'}
                          message={buildDueReminderMessage(p, companyProfile, p.overdueDays > 90 ? 'auction' : p.isPastDue ? 'overdue' : 'due')}
                        />
                        <ActionDropdown
                          align="right"
                          actions={[
                            {
                              label: 'View Loan',
                              icon: Eye,
                              onClick: () => onSelectPledge && onSelectPledge(p, 'view'),
                              title: 'View Full Loan & Pawn Details'
                            },
                            {
                              label: 'Pledge Print',
                              icon: Printer,
                              onClick: () => onSelectPledge && onSelectPledge(p, 'pledge_print'),
                              title: 'Print Dual-Copy Pledge Ticket & Contract'
                            },
                            {
                              label: 'Bill Receipt',
                              icon: Receipt,
                              onClick: () => onSelectPledge && onSelectPledge(p, 'bill_receipt'),
                              title: 'View & Print Dedicated Payment Bill Receipt'
                            },
                            {
                              label: 'Interest Notice',
                              icon: BellRing,
                              variant: 'amber',
                              onClick: () => onSelectPledge && onSelectPledge(p, 'interest_notice'),
                              title: 'Generate & Print Statutory Interest Due Notice'
                            },
                            {
                              label: 'Auction Notice',
                              icon: FileText,
                              variant: 'primary',
                              onClick: () => (onSelectPledge ? onSelectPledge(p, 'auction_notice') : setSelectedNoticePledge(p)),
                              title: 'Generate & Print Statutory RPAD Auction Notice'
                            },
                            {
                              label: 'Repay / Settle',
                              icon: CreditCard,
                              variant: 'emerald',
                              onClick: () => onSelectPledge && onSelectPledge(p, 'repay'),
                              title: 'Collect Payment / Settle Loan'
                            },
                            p.isPastDue && {
                              label: 'Auction Sale',
                              icon: Gavel,
                              variant: 'danger',
                              onClick: () => handleOpenAuctionSaleModal(p),
                              title: 'Record Winning Bidder & Auction Settlement'
                            },
                            onOpenVoiceCall && {
                              label: 'Voice Call',
                              icon: PhoneCall,
                              variant: 'primary',
                              onClick: () => onOpenVoiceCall({
                                customer_id: p.customer_id,
                                customer_code: p.customer_code,
                                customer_name: p.customer_name,
                                mobile_number: p.customer_phone,
                                pledge_id: p.id,
                                pledge_no: p.pledge_no,
                                company_id: p.company_id,
                                company_name: p.company_name,
                                due_amount: p.totalDues,
                                due_date: p.due_date,
                                defaultReminderType:
                                  p.is_ltv_breach || (p.live_ltv_percent && p.live_ltv_percent > safeCap)
                                    ? 'margin_call'
                                    : p.overdueDays > 90
                                      ? 'auction_notice'
                                      : p.isPastDue
                                        ? 'overdue_alert'
                                        : 'interest_due'
                              }),
                              title: 'Direct Voice Call / Automated IVR Reminder'
                            },
                            (onOpenTopUp && !p.isPastDue) && {
                              label: 'Loan Top-Up',
                              icon: TrendingUp,
                              variant: 'amber',
                              onClick: () => onOpenTopUp(p),
                              title: 'Jewel Value-Based Loan Top-Up'
                            },
                            (onOpenMarginCall && (p.is_ltv_breach || (p.live_ltv_percent && p.live_ltv_percent > safeCap))) && {
                              label: 'Margin Call',
                              icon: ShieldCheck,
                              variant: 'danger',
                              onClick: () => onOpenMarginCall(p),
                              title: 'Margin Call Adjust & Restructure LTV'
                            }
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      No loans match the selected filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STATUTORY AUCTION / LEGAL NOTICE MODAL */}
      {selectedNoticePledge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl p-6 shadow-2xl space-y-4">
            <div className="print:hidden flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <h3 className="font-extrabold text-base text-slate-900">
                  Statutory Auction &amp; Legal Notice Preview
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNoticePledge(null)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              id="MRT Gold-print-document"
              data-printable="true"
              className="printable-area p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs leading-relaxed text-slate-800 print:bg-white print:border-none"
            >
              <div className="text-center pb-2 border-b border-slate-200 font-bold">
                <span className="text-sm font-black text-amber-900 uppercase block">
                  {companyProfile?.company_name || 'MRT GOLD GOLD FINANCE & BANKERS'}
                </span>
                <span className="text-[11px] text-slate-600 font-normal">
                  Registered Pawn Broker Statutory Notice Under Pawn Brokers Act
                </span>
              </div>

              <div>
                <strong className="block text-slate-900">TO:</strong>
                <p className="font-bold">{selectedNoticePledge.customer_name}</p>
                <p className="text-slate-600">Mobile: {selectedNoticePledge.customer_phone}</p>
              </div>

              <div className="p-3 rounded-lg bg-white border border-slate-200 font-mono text-[11px] space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span>Pledge / Loan No:</span>
                  <strong>{selectedNoticePledge.pledge_no}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Ornaments &amp; Net Wt:</span>
                  <strong>{selectedNoticePledge.item_summary} ({Number(selectedNoticePledge.net_weight).toFixed(3)}g)</strong>
                </div>
                <div className="flex justify-between">
                  <span>Principal + Interest + Penalty:</span>
                  <strong>{formatINR(selectedNoticePledge.totalDues)}</strong>
                </div>
                <div className="flex justify-between text-rose-700 font-bold">
                  <span>Overdue Duration:</span>
                  <strong>{selectedNoticePledge.overdueDays || 0} Days</strong>
                </div>
              </div>

              <p className="text-[11px] text-slate-700">
                Take notice that your pledged ornaments above are overdue past maturity. Please remit the total dues within 7 days to redeem or renew your pledge, failing which the ornaments will be sold in public auction without further notice.
              </p>
            </div>

            <div className="print:hidden flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={async () => {
                  await handleLogAuctionNotice(selectedNoticePledge);
                  window.print();
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-800 text-xs font-bold hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Log &amp; Print Notice</span>
              </button>

              <WhatsAppShareButton
                phone={selectedNoticePledge.customer_phone}
                label="Send WhatsApp Notice"
                title={`WhatsApp Notice — ${selectedNoticePledge.pledge_no}`}
                message={buildDueReminderMessage(
                  selectedNoticePledge,
                  companyProfile,
                  selectedNoticePledge.overdueDays > 90 ? 'auction' : 'overdue'
                )}
              />
            </div>
          </div>
        </div>
      )}

      {/* RECORD WINNING BIDDER & SURPLUS/SHORTFALL SETTLEMENT MODAL */}
      {auctionModalPledge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl p-6 shadow-2xl space-y-4 my-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Gavel className="w-5 h-5 text-rose-600" />
                <div>
                  <h3 className="font-black text-base text-slate-900">
                    Record Public Auction Sale &amp; Settlement
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500">
                    {auctionModalPledge.pledge_no} · {auctionModalPledge.customer_name} · {Number(auctionModalPledge.net_weight).toFixed(3)}g
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuctionModalPledge(null)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSettleAuctionSubmit} className="space-y-4 text-xs">
              {bidError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 font-semibold">
                  {bidError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Winning Bidder Full Name *</label>
                  <input
                    type="text"
                    required
                    value={bidForm.bidder_name}
                    onChange={(e) => setBidForm({ ...bidForm, bidder_name: e.target.value })}
                    placeholder="e.g. Sri Murugan Bullion Traders"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bidder 10-Digit Mobile *</label>
                  <input
                    type="tel"
                    maxLength={10}
                    required
                    value={bidForm.bidder_phone}
                    onChange={(e) => setBidForm({ ...bidForm, bidder_phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                    placeholder="9840123456"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-slate-900 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bidder ID / PAN / GST Ref</label>
                  <input
                    type="text"
                    value={bidForm.bidder_id_proof}
                    onChange={(e) => setBidForm({ ...bidForm, bidder_id_proof: e.target.value.toUpperCase() })}
                    placeholder="PAN / Aadhaar Ref"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-slate-900 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Auction Date</label>
                  <input
                    type="date"
                    value={bidForm.auction_date}
                    onChange={(e) => setBidForm({ ...bidForm, auction_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-slate-900 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Winning Bid Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={bidForm.winning_bid_amount}
                    onChange={(e) => setBidForm({ ...bidForm, winning_bid_amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-black text-slate-950 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Notice &amp; Auction Expenses (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={bidForm.auction_expenses}
                    onChange={(e) => setBidForm({ ...bidForm, auction_expenses: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-slate-900 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Realization Mode</label>
                  <select
                    value={bidForm.payment_mode}
                    onChange={(e) => setBidForm({ ...bidForm, payment_mode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-rose-500 focus:outline-none"
                  >
                    <option value="bank_transfer">Bank Transfer / RTGS / NEFT</option>
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Demand Draft / Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Remarks</label>
                  <input
                    type="text"
                    value={bidForm.remarks}
                    onChange={(e) => setBidForm({ ...bidForm, remarks: e.target.value })}
                    placeholder="Witness / auctioneer notes"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:border-rose-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Real-Time Surplus / Shortfall Breakdown */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 font-mono tabular-nums space-y-1.5">
                <div className="flex justify-between text-slate-600">
                  <span>Loan Principal + Accrued Interest + Penalty:</span>
                  <strong className="text-slate-900">{formatINR(auctionModalPledge.totalDues)}</strong>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Auction &amp; Publication Expenses:</span>
                  <strong className="text-slate-900">{formatINR(bidForm.auction_expenses)}</strong>
                </div>
                <div className="flex justify-between text-slate-700 font-bold border-t border-slate-200 pt-1.5">
                  <span>Total Dues Recoverable:</span>
                  <span>{formatINR(modalTotalDuesWithExpenses)}</span>
                </div>
                <div className="flex justify-between text-slate-950 font-black">
                  <span>Winning Bid Proceeds:</span>
                  <span>{formatINR(bidForm.winning_bid_amount)}</span>
                </div>
                <div
                  className={`flex justify-between pt-2 border-t border-slate-300 text-sm font-black ${modalNetDiff > 0 ? 'text-emerald-700' : modalNetDiff < 0 ? 'text-rose-700' : 'text-slate-900'
                    }`}
                >
                  <span>
                    {modalNetDiff > 0
                      ? 'SURPLUS (Refundable to Borrower):'
                      : modalNetDiff < 0
                        ? 'SHORTFALL (Balance Recoverable):'
                        : 'EXACT DUES SETTLED:'}
                  </span>
                  <span>
                    {modalNetDiff > 0 ? `+${formatINR(modalNetDiff)}` : modalNetDiff < 0 ? `-${formatINR(Math.abs(modalNetDiff))}` : '₹0'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAuctionModalPledge(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingAuction}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold flex items-center gap-2 cursor-pointer"
                >
                  {submittingAuction ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Confirm Auction Sale &amp; Post Accounts</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
