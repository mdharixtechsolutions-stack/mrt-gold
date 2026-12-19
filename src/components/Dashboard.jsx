import React, { useState } from 'react';
import GoldSavingsView from './GoldSavingsView.jsx';
import {
  LuTrendingUp as TrendingUp,
  LuCoins as Coins,
  LuBuilding2 as Building2,
  LuScale as Scale,
  LuTriangleAlert as AlertTriangle,
  LuWallet as Wallet,
  LuLandmark as Landmark,
  LuCircleCheck as CheckCircle2,
  LuPackage as Package,
  LuGavel as Gavel,
  LuCalendarClock as CalendarClock,
  LuArrowUpRight as ArrowUpRight,
  LuBanknote as Banknote,
  LuRepeat2 as Repeat2,
  LuShieldCheck as ShieldCheck,
  LuTrendingDown as TrendingDown,
  LuLock as Lock,
  LuLockOpen as Unlock,
  LuCalculator as Calculator,
  LuArrowLeftRight as ArrowLeftRight,
  LuUsers as Users,
  LuUserCheck as UserCheck
} from 'react-icons/lu';
import CustomerInsightsCard from './CustomerInsightsCard.jsx';

function buildMonthlyDisbursementData(pledges = [], repayments = []) {
  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short' });
    months.push({ key, month: label, disbursed: 0, collections: 0 });
  }
  const byKey = new Map(months.map((m) => [m.key, m]));
  for (const p of pledges) {
    if (p.status === 'cancelled' || p.bill_status === 'cancelled') continue;
    const mk = String(p.disbursement_date || p.created_at || '').slice(0, 7);
    const bucket = byKey.get(mk);
    if (bucket) bucket.disbursed += Number(p.loan_amount || 0);
  }
  for (const r of repayments) {
    if (r.bill_status === 'cancelled') continue;
    const mk = String(r.payment_date || r.created_at || '').slice(0, 7);
    const bucket = byKey.get(mk);
    if (bucket) bucket.collections += Number(r.principal_paid || 0) + Number(r.interest_paid || 0);
  }
  return months;
}

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

export default function Dashboard({
  stats,
  goldRates,
  pledges = [],
  customers = [],
  locations = [],
  repledges = [],
  repayments = [],
  activeCompanyLabel = 'All Companies',
  onSelectPledge,
  onNavigate,
  onOpenCalculator
}) {
  const [activeTab, setActiveTab] = useState('main');
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  const monthlyDisbursementData = React.useMemo(
    () => buildMonthlyDisbursementData(pledges, repayments),
    [pledges, repayments]
  );
  const maxChartVal = Math.max(
    100000,
    ...monthlyDisbursementData.map((m) => Math.max(m.disbursed, m.collections))
  );

  // Derived live metrics synced with backend stats + arrays
  const activePledges = pledges.filter((p) => p.status === 'active' || p.status === 'repledged');
  const closedPledges = pledges.filter((p) => p.status === 'closed');
  const activePlgCount = activePledges.length;
  const activePlgPrincipal = activePledges.reduce((s, p) => s + Number(p.current_principal_balance || p.loan_amount || 0), 0);
  const closedPlgCount = closedPledges.length;
  const closedPlgVolume = closedPledges.reduce((s, p) => s + Number(p.loan_amount || 0), 0);

  const activeRepledgesList = repledges.filter((r) => r.status === 'active');
  const closedRepledgesList = repledges.filter((r) => r.status !== 'active');
  const activeReplgAmount = activeRepledgesList.reduce((s, r) => s + Number(r.bank_loan_amount || 0), 0);
  const closedReplgAmount = closedRepledgesList.reduce((s, r) => s + Number(r.bank_loan_amount || 0), 0);

  const totalGoldGrams =
    stats?.totalGoldAllGrams ??
    Number(activePledges.reduce((s, p) => s + Number(p.net_weight || 0), 0).toFixed(3));
  const vaultGoldGrams =
    stats?.totalGoldGramsInVault ??
    Number(pledges.filter((p) => p.status === 'active').reduce((s, p) => s + Number(p.net_weight || 0), 0).toFixed(3));
  const bankGoldGrams =
    stats?.totalGoldGramsInBanks ??
    Number(pledges.filter((p) => p.status === 'repledged').reduce((s, p) => s + Number(p.net_weight || 0), 0).toFixed(3));

  // Today Principal & Interest Collection (exclude cancelled receipts)
  const activeRepayments = repayments.filter((r) => r.bill_status !== 'cancelled');
  const todayRepayments = activeRepayments.filter(
    (r) => String(r.payment_date || r.created_at || '').slice(0, 10) === todayStr
  );
  const todayPrin =
    stats?.todayPrincipalCollected ??
    todayRepayments.reduce((s, r) => s + Number(r.principal_paid || 0), 0);
  const todayInt =
    stats?.todayInterestCollected ??
    todayRepayments.reduce((s, r) => s + Number(r.interest_paid || 0), 0);
  const totalRepayPrin = activeRepayments.reduce((s, r) => s + Number(r.principal_paid || 0), 0);
  const totalRepayInt = activeRepayments.reduce((s, r) => s + Number(r.interest_paid || 0), 0);

  // Cash & Bank Balances (100% live from backend ledger stats)
  const cashBalance = stats?.cashBalance ?? 0;
  const bankBalance = stats?.bankBalance ?? 0;

  // Scheme Overdue & Auctions Eligible (strictly adhering to scheme grace period)
  const overduePledges = pledges.filter((p) => {
    if (p.status === 'closed' || p.status === 'cancelled' || p.bill_status === 'cancelled') return false;
    return new Date(p.due_date) < today;
  });
  const auctionPledges = overduePledges.filter((p) => {
    const daysPast = Math.floor((today - new Date(p.due_date)) / (1000 * 60 * 60 * 24));
    const gracePeriod = Number(p.grace_period_days || p.grace_days || 90);
    return daysPast >= gracePeriod;
  });

  // Today Loans (disbursed today)
  const todayPledges = pledges.filter((p) => {
    if (p.status === 'cancelled' || p.bill_status === 'cancelled') return false;
    const pDate = String(p.disbursement_date || p.created_at || '').slice(0, 10);
    return pDate === todayStr;
  });
  const todayDisbursedAmount = todayPledges.reduce(
    (s, p) => s + Number(p.loan_amount || 0),
    0
  );

  const navigateTo = (moduleKey, subKey = null, options = {}) => {
    if (typeof onNavigate === 'function') {
      onNavigate(moduleKey, subKey, options);
    }
  };

  // 12 Separate Fixed Multi-Colour Dashboard KPI Cards arranged strictly in a 3x4 Desktop Grid
  const kpiCards = [
    {
      id: 'active-plg',
      title: 'Active Plg',
      value: `${activePlgCount}`,
      subPrimary: formatINR(activePlgPrincipal),
      subSecondary: 'Active Principal Book',
      icon: Coins,
      cardClasses: 'bg-gradient-to-br from-emerald-600 to-teal-700 border-emerald-500/40 shadow-emerald-900/15 hover:from-emerald-500 hover:to-teal-600',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('entry', 'pledge', { pledgeStatus: 'active' })
    },
    {
      id: 'today-loans',
      title: 'Today Loans',
      value: `${todayPledges.length}`,
      subPrimary: formatINR(todayDisbursedAmount),
      subSecondary: "Today's Disbursed Book",
      icon: Banknote,
      cardClasses: 'bg-gradient-to-br from-blue-600 to-indigo-700 border-blue-400/40 shadow-blue-900/15 hover:from-blue-500 hover:to-indigo-600',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('entry', 'pledge')
    },
    {
      id: 'closed-plg',
      title: 'Closed Plg',
      value: `${closedPlgCount}`,
      subPrimary: formatINR(closedPlgVolume),
      subSecondary: 'Redeemed Pledges',
      icon: CheckCircle2,
      cardClasses: 'bg-gradient-to-br from-violet-600 to-purple-700 border-violet-400/40 shadow-violet-900/15 hover:from-violet-500 hover:to-purple-600',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('entry', 'pledge', { pledgeStatus: 'closed' })
    },
    {
      id: 'total-customers',
      title: 'Total Customers',
      value: `${customers.length}`,
      subPrimary: `${customers.filter((c) => c.kyc_status === 'verified').length} KYC Verified`,
      subSecondary: 'Borrower Base',
      icon: Users,
      cardClasses: 'bg-gradient-to-br from-purple-600 to-pink-700 border-purple-400/40 shadow-purple-900/15 hover:from-purple-500 hover:to-pink-600',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('customer')
    },
    {
      id: 'cash-balance',
      title: 'Cash Balance',
      value: formatINR(cashBalance),
      subPrimary: stats?.dayCloseStatus?.isTodayLocked ? 'Day Cash Locked' : 'Cash in Hand',
      subSecondary: 'Open Cash Book Ledger',
      icon: Wallet,
      cardClasses: 'bg-gradient-to-br from-green-600 to-emerald-700 border-green-400/40 shadow-green-900/15 hover:from-green-500 hover:to-emerald-600',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('accounts', 'cash_book')
    },
    {
      id: 'bank-balance',
      title: 'Bank Balance',
      value: formatINR(bankBalance),
      subPrimary: 'Current A/c & Pool',
      subSecondary: 'Open Bank Book Ledger',
      icon: Landmark,
      cardClasses: 'bg-gradient-to-br from-sky-600 to-blue-700 border-sky-400/40 shadow-sky-900/15 hover:from-sky-500 hover:to-blue-600',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('accounts', 'bank_book')
    },
    {
      id: 'active-replg',
      title: 'Active Replg',
      value: `${activeRepledgesList.length}`,
      subPrimary: formatINR(activeReplgAmount),
      subSecondary: 'Active Bank Refinance',
      icon: Building2,
      cardClasses: 'bg-gradient-to-br from-indigo-600 to-indigo-800 border-indigo-400/40 shadow-indigo-900/15 hover:from-indigo-500 hover:to-indigo-700',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('entry', 'repledge', { repledgeStatus: 'active' })
    },
    {
      id: 'closed-replg',
      title: 'Closed Replg',
      value: `${closedRepledgesList.length}`,
      subPrimary: formatINR(closedReplgAmount),
      subSecondary: 'Released from Banks',
      icon: Repeat2,
      cardClasses: 'bg-gradient-to-br from-fuchsia-600 to-pink-700 border-fuchsia-400/40 shadow-fuchsia-900/15 hover:from-fuchsia-500 hover:to-pink-600',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('entry', 'repledge', { repledgeStatus: 'released' })
    },
    {
      id: 'total-stock',
      title: 'Total Stock',
      value: `${Number(totalGoldGrams).toFixed(2)}g`,
      subPrimary: `Vault ${vaultGoldGrams.toFixed(1)}g · Bank ${bankGoldGrams.toFixed(1)}g`,
      subSecondary: 'Vault Stock Audit',
      icon: Package,
      cardClasses: 'bg-gradient-to-br from-amber-600 to-yellow-700 border-amber-400/40 shadow-amber-900/15 hover:from-amber-500 hover:to-yellow-600',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('reports', 'vault_audit')
    },
    {
      id: 'today-collect',
      title: 'Today Collect Prin / Int',
      value: formatINR(todayPrin + todayInt),
      subPrimary: `P: ${formatINR(todayPrin)} · I: ${formatINR(todayInt)}`,
      subSecondary: todayPrin + todayInt === 0 ? `All-Time: ${formatINR(totalRepayPrin + totalRepayInt)}` : 'Daily Collection Report',
      icon: TrendingUp,
      cardClasses: 'bg-gradient-to-br from-cyan-600 to-sky-700 border-cyan-400/40 shadow-cyan-900/15 hover:from-cyan-500 hover:to-sky-600',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('reports', 'daily_collection')
    },
    {
      id: 'scheme-overdue',
      title: 'Scheme Overdue List',
      value: `${overduePledges.length}`,
      subPrimary: `${overduePledges.length} Past Maturity`,
      subSecondary: 'Follow-Up & Renewal',
      icon: CalendarClock,
      cardClasses: 'bg-gradient-to-br from-orange-600 to-orange-800 border-orange-400/40 shadow-orange-900/15 hover:from-orange-500 hover:to-orange-700',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('pending_list', null, { pendingFilter: 'overdue' })
    },
    {
      id: 'auctions-list',
      title: 'Auctions List',
      value: `${auctionPledges.length}`,
      subPrimary: `${auctionPledges.length} Final Grace Expired`,
      subSecondary: 'Statutory Auction Queue',
      icon: Gavel,
      cardClasses: 'bg-gradient-to-br from-rose-600 to-red-700 border-rose-400/40 shadow-rose-900/15 hover:from-rose-500 hover:to-red-600',
      iconClasses: 'bg-white/20 text-white ring-1 ring-white/25',
      onClick: () => navigateTo('pending_list', null, { pendingFilter: 'auction' })
    }
  ];

  const pieData = [
    { name: 'Shop Safe Vault', value: vaultGoldGrams, color: '#B8934A' },
    { name: 'Bank Repledged', value: bankGoldGrams, color: '#292524' }
  ];

  return (
    <div className="space-y-6">
      {/* Bright High-Contrast CRM Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight leading-tight">
            Dashboard
          </h1>
          <p className="text-xs sm:text-[13px] text-slate-600 font-medium mt-1">
            Welcome back · {activeCompanyLabel}
          </p>
        </div>

        {/* Top Pill Slider */}
        <div className="inline-flex items-center bg-white p-1.5 rounded-full border border-slate-200 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab('main')}
            className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'main'
                ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow-md'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Main Dashboard
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gold-savings')}
            className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'gold-savings'
                ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow-md'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Gold Savings Dashboard
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {typeof onOpenCalculator === 'function' && (
            <button
              type="button"
              onClick={onOpenCalculator}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-amber-50 text-slate-900 border border-slate-300 hover:border-amber-400 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5 text-amber-600" />
              <span>Calculator</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigateTo('multi_branch', 'owner_dashboard')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-50 text-slate-900 border border-slate-300 hover:border-indigo-400 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
          >
            <Building2 className="w-3.5 h-3.5 text-indigo-600" />
            <span>Owner View</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('accounts', 'day_close')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold shadow-2xs transition-colors cursor-pointer ${
              stats?.dayCloseStatus?.isTodayLocked
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
            }`}
          >
            {stats?.dayCloseStatus?.isTodayLocked ? (
              <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            ) : (
              <Unlock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            )}
            <span>{stats?.dayCloseStatus?.isTodayLocked ? 'Day Locked' : 'Day Tally'}</span>
          </button>
        </div>
      </div>

      {/* Mobile / APK One-Tap Quick Actions Strip */}
      <div className="lg:hidden grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => navigateTo('entry', 'pledge')}
          className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-[#B8934A] text-white font-semibold text-[11px] shadow-xs active:scale-95 transition-transform cursor-pointer"
        >
          <Coins className="w-4 h-4" />
          <span>New Pledge</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTo('customer')}
          className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-white border border-[#ECE7DD] text-[#1C1917] font-semibold text-[11px] active:scale-95 transition-transform cursor-pointer"
        >
          <Users className="w-4 h-4 text-[#B8934A]" />
          <span>Clients</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTo('billing', 'counter')}
          className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-white border border-[#ECE7DD] text-[#1C1917] font-semibold text-[11px] active:scale-95 transition-transform cursor-pointer"
        >
          <Wallet className="w-4 h-4 text-[#B8934A]" />
          <span>Billing</span>
        </button>
        <button
          type="button"
          onClick={() => (typeof onOpenCalculator === 'function' ? onOpenCalculator() : navigateTo('reports'))}
          className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-white border border-[#ECE7DD] text-[#1C1917] font-semibold text-[11px] active:scale-95 transition-transform cursor-pointer"
        >
          <Calculator className="w-4 h-4 text-[#B8934A]" />
          <span>Calc</span>
        </button>
      </div>

      {activeTab === 'gold-savings' ? (
        <GoldSavingsView customers={customers} />
      ) : (
        <>
      {/* Top 4 Executive Summary Cards (2x2 on Mobile App, 4-col on Desktop) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => navigateTo('entry', 'pledge', { pledgeStatus: 'active' })}
          className="text-left bg-white border border-slate-200 hover:border-amber-400 rounded-2xl p-5 shadow-xs transition-all cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Active Portfolio
            </span>
            <Banknote className="w-5 h-5 text-slate-900 shrink-0" />
          </div>
          <p className="text-2xl sm:text-[28px] font-bold text-slate-900 font-mono tabular-nums tracking-tight mt-2">
            {formatINR(activePlgPrincipal)}
          </p>
          <p className="text-xs text-slate-600 font-medium mt-2">
            <span className="text-emerald-700 font-bold">{activePlgCount} active</span> pledges on book
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('billing', 'counter')}
          className="text-left bg-white border border-slate-200 hover:border-emerald-400 rounded-2xl p-5 shadow-xs transition-all cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Today Collections
            </span>
            <Wallet className="w-5 h-5 text-slate-900 shrink-0" />
          </div>
          <p className="text-2xl sm:text-[28px] font-bold text-slate-900 font-mono tabular-nums tracking-tight mt-2">
            {formatINR(todayPrin + todayInt)}
          </p>
          <p className="text-xs text-slate-600 font-medium mt-2">
            <span className="text-emerald-700 font-bold">{formatINR(todayInt)}</span> interest · {formatINR(todayPrin)} prin
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('customer')}
          className="text-left bg-white border border-slate-200 hover:border-indigo-400 rounded-2xl p-5 shadow-xs transition-all cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Total Clients
            </span>
            <Users className="w-5 h-5 text-slate-900 shrink-0" />
          </div>
          <p className="text-2xl sm:text-[28px] font-bold text-slate-900 font-mono tabular-nums tracking-tight mt-2">
            {customers.length}
          </p>
          <p className="text-xs text-slate-600 font-medium mt-2">
            <span className="text-emerald-700 font-bold">
              {customers.filter((c) => c.kyc_status === 'verified').length} KYC verified
            </span>{' '}
            borrowers
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('reports', 'vault_audit')}
          className="text-left bg-white border border-slate-200 hover:border-amber-400 rounded-2xl p-5 shadow-xs transition-all cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Vault Gold Stock
            </span>
            <Scale className="w-5 h-5 text-slate-900 shrink-0" />
          </div>
          <p className="text-2xl sm:text-[28px] font-bold text-slate-900 font-mono tabular-nums tracking-tight mt-2">
            {totalGoldGrams}g
          </p>
          <p className="text-xs text-slate-600 font-medium mt-2">
            <span className="text-amber-700 font-bold">{vaultGoldGrams}g</span> vault · {bankGoldGrams}g bank
          </p>
        </button>
      </div>

      {/* Middle Row: Pledge Pipeline & Revenue Trend (Aurum OS 2-Column Split) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Pledge & Vault Pipeline */}
        <div className="xl:col-span-7 bg-white border border-[#ECE7DD] rounded-2xl p-5 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.04)] flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">Pledge pipeline</h2>
              <p className="text-xs text-[#78716C]">Loans distribution by stage</p>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('entry', 'pledge')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#B8934A] hover:text-[#8F6D2B] cursor-pointer"
            >
              <span>View all pledges</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {[
              { label: 'Active', count: activePlgCount, onClick: () => navigateTo('entry', 'pledge', { pledgeStatus: 'active' }) },
              { label: 'Today', count: todayPledges.length, onClick: () => navigateTo('entry', 'pledge') },
              { label: 'Repledged', count: activeRepledgesList.length, onClick: () => navigateTo('entry', 'repledge', { repledgeStatus: 'active' }) },
              { label: 'Closed', count: closedPlgCount, onClick: () => navigateTo('entry', 'pledge', { pledgeStatus: 'closed' }) },
              { label: 'Overdue', count: overduePledges.length, alert: overduePledges.length > 0 ? `${overduePledges.length} overdue` : '', onClick: () => navigateTo('pending_list', null, { pendingFilter: 'overdue' }) },
              { label: 'Auction', count: auctionPledges.length, alert: auctionPledges.length > 0 ? `${auctionPledges.length} due` : '', onClick: () => navigateTo('pending_list', null, { pendingFilter: 'auction' }) }
            ].map((stage) => (
              <button
                key={stage.label}
                type="button"
                onClick={stage.onClick}
                className="flex flex-col items-center justify-between bg-[#FBF9F5] hover:bg-[#F6F2EA] border border-[#F0EAE0] rounded-xl py-4 px-2 transition-colors cursor-pointer"
              >
                <span className="text-[11px] font-medium text-[#78716C]">{stage.label}</span>
                <span className="text-xl font-semibold text-[#1C1917] font-mono tabular-nums my-3">
                  {stage.count}
                </span>
                <div className="w-full flex items-center justify-center relative">
                  <span className="w-full h-px bg-[#DFD6C5]" />
                  <span className="w-2.5 h-2.5 rounded-full border-2 border-[#B8934A] bg-white absolute" />
                </div>
                {stage.alert ? (
                  <span className="text-[10px] font-semibold text-rose-600 mt-2">{stage.alert}</span>
                ) : (
                  <span className="text-[10px] text-transparent mt-2 select-none">-</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Disbursement & Collection Trend */}
        <div className="xl:col-span-5 bg-white border border-[#ECE7DD] rounded-2xl p-5 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.04)] flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">Disbursement trend</h2>
              <p className="text-xs text-[#78716C]">Monthly performance overview</p>
            </div>
            <span className="px-3 py-1 rounded-xl bg-[#FAF8F4] border border-[#ECE7DD] text-xs font-medium text-[#57534E]">
              6 Months
            </span>
          </div>

          {/* Dynamic SVG Trend Line */}
          <div className="relative w-full h-36 mt-1">
            {(() => {
              const pts = monthlyDisbursementData.map((d, idx) => {
                const x = 14 + idx * 66;
                const y = 100 - Math.round((d.disbursed / maxChartVal) * 82);
                return { x, y, ...d };
              });
              const linePath = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
              const areaPath = `${linePath} L ${pts[pts.length - 1].x} 105 L ${pts[0].x} 105 Z`;
              const lastPt = pts[pts.length - 1];
              return (
                <svg viewBox="0 0 360 120" className="w-full h-full overflow-visible" aria-label="Monthly disbursement trend">
                  <defs>
                    <linearGradient id="aurumTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#B8934A" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#B8934A" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>
                  <path d={areaPath} fill="url(#aurumTrendFill)" />
                  <path d={linePath} fill="none" stroke="#B8934A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  {pts.map((p) => (
                    <circle key={p.key} cx={p.x} cy={p.y} r={p.key === lastPt.key ? 4.5 : 3} fill="#FFFFFF" stroke="#B8934A" strokeWidth="2" />
                  ))}
                </svg>
              );
            })()}
            <div className="flex items-center justify-between text-[11px] text-[#A8A29E] font-medium px-1 mt-1">
              {monthlyDisbursementData.map((d) => (
                <span key={d.month}>{d.month}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 12 Interactive Portfolio & Ledger Cards (Bright High-Contrast Style) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
        {kpiCards.map((card) => {
          const IconComponent = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={card.onClick}
              className="group relative text-left rounded-2xl bg-white border border-slate-200 hover:border-amber-400 p-4 shadow-xs transition-all duration-150 hover:shadow-md hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 overflow-hidden cursor-pointer text-slate-900"
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <IconComponent className="w-4 h-4" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
              </div>

              <p className="text-xs font-bold tracking-wide text-slate-600 leading-tight truncate">
                {card.title}
              </p>

              <p className="text-[20px] font-bold font-mono tabular-nums tracking-tight mt-1 truncate text-slate-900 leading-tight">
                {card.value}
              </p>

              <div className="mt-2.5 pt-2 border-t border-slate-100 space-y-0.5">
                <p className="text-xs font-semibold font-mono tabular-nums truncate text-slate-700">
                  {card.subPrimary}
                </p>
                <p className="text-[11px] font-medium text-slate-500 truncate">
                  {card.subSecondary}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Gold Rate Market-Drop & LTV Breach Alert Banner (CLEANLY BELOW 12-CARD GRID) */}
      {(stats?.ltvAlerts?.breachedCount > 0 || stats?.ltvAlerts?.isMarketDrop) && (
        <div className="bg-rose-50/90 border border-rose-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                {stats?.ltvAlerts?.isMarketDrop ? <TrendingDown className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
              </div>
              <div>
                <h2 className="text-[15px] font-bold text-rose-950 leading-snug">
                  Live Gold Rate &amp; LTV Risk Alert
                  {stats?.ltvAlerts?.isMarketDrop && (
                    <span className="ml-2 font-mono text-xs font-semibold text-rose-700">
                      (22K dropped ₹{Math.abs(stats.ltvAlerts.delta22k)}/g · {stats.ltvAlerts.dropPercent22k}%)
                    </span>
                  )}
                </h2>
                <p className="text-[13px] text-rose-800 mt-0.5">
                  {stats?.ltvAlerts?.breachedCount > 0
                    ? `${stats.ltvAlerts.breachedCount} active loan(s) currently exceed the safe ${stats.ltvAlerts.safeLtvThreshold}% LTV threshold (peak LTV: ${stats.ltvAlerts.highestLtv}%). Review margin call or renewal.`
                    : `Benchmark 22K gold rate dipped from previous close. All active loans remain within safe ${stats?.ltvAlerts?.safeLtvThreshold || 75}% LTV limit (peak: ${stats?.ltvAlerts?.highestLtv || 0}%).`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigateTo('reports', 'gold_value_over')}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Gold Value Over Report
              </button>
              <button
                type="button"
                onClick={() => navigateTo('entry', 'pledge', { pledgeStatus: 'active' })}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Review Active Loans
              </button>
            </div>
          </div>

          {Array.isArray(stats?.ltvAlerts?.breachedPledges) && stats.ltvAlerts.breachedPledges.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
              {stats.ltvAlerts.breachedPledges.map((item) => {
                const matchedPledge = pledges.find((p) => p.id === item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => matchedPledge && onSelectPledge && onSelectPledge(matchedPledge, 'ticket')}
                    className="text-left p-3 rounded-xl bg-white border border-rose-200 hover:border-rose-400 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-bold text-rose-900 block">{item.pledge_no}</span>
                      <span className="text-xs font-semibold text-slate-800 truncate block">{item.customer_name}</span>
                      <span className="text-[11px] font-mono text-slate-500">
                        Loan {formatINR(item.principal)} · Mkt {formatINR(item.live_valuation)}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono text-sm font-black text-rose-700 block">{item.live_ltv}%</span>
                      <span className="text-[10px] font-bold text-rose-600">LTV Breach</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Customer Insights Dashboard Card with D3 Visualizations */}
      <CustomerInsightsCard
        pledges={pledges}
        customers={customers}
        locations={locations}
        activeCompanyLabel={activeCompanyLabel}
      />

      {/* Charts Section: Monthly Disbursements vs Collections & Gold Custody Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#ECE7DD] rounded-2xl p-5 sm:p-6 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.04)] flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#B8934A]" />
                Disbursement &amp; Collection Velocity
              </h2>
              <p className="text-xs text-[#78716C] mt-0.5">Monthly capital outflow vs interest &amp; redemption inflows</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#57534E] font-medium">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#B8934A]" />
                Disbursed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1C1917]" />
                Collected
              </span>
            </div>
          </div>

          {/* Crisp Native Responsive Grouped Chart */}
          <div className="h-56 w-full flex items-end justify-between gap-3 pt-4 pb-2 px-1 border-b border-[#F2EDE4]">
            {monthlyDisbursementData.map((row) => {
              const maxVal = maxChartVal;
              const disbPct = row.disbursed > 0 ? Math.max(8, Math.round((row.disbursed / maxVal) * 100)) : 3;
              const collPct = row.collections > 0 ? Math.max(8, Math.round((row.collections / maxVal) * 100)) : 3;
              return (
                <div key={row.month} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                  <div className="w-full flex items-end justify-center gap-1.5 h-44">
                    <div className="relative flex-1 max-w-[24px] h-full flex items-end">
                      <div
                        style={{ height: `${disbPct}%` }}
                        title={`Disbursed (${row.month}): ${formatINR(row.disbursed)}`}
                        className="w-full rounded-t-md bg-gradient-to-t from-[#9E7B34] to-[#C9A458] transition-all group-hover:opacity-90"
                      />
                    </div>
                    <div className="relative flex-1 max-w-[24px] h-full flex items-end">
                      <div
                        style={{ height: `${collPct}%` }}
                        title={`Collected (${row.month}): ${formatINR(row.collections)}`}
                        className="w-full rounded-t-md bg-gradient-to-t from-[#1C1917] to-[#44403C] transition-all group-hover:opacity-90"
                      />
                    </div>
                  </div>
                  <div className="text-center">
                    <span className="text-[11px] font-semibold text-[#1C1917] block">{row.month}</span>
                    <span className="text-[10px] font-mono tabular-nums text-[#78716C]">
                      ₹{(row.disbursed / 100000).toFixed(1)}L
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-[#ECE7DD] rounded-2xl p-5 sm:p-6 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.04)] flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917] flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#B8934A]" />
                Gold Custody Distribution
              </h2>
              <p className="text-xs text-[#78716C] mt-0.5">Shop safe vault vs bank repledged</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#F6F2EA] border border-[#E6D7B8] text-[10px] font-semibold text-[#8F6D2B]">
              Live
            </span>
          </div>

          {(() => {
            const vaultVal = Number(pieData[0].value || 0);
            const bankVal = Number(pieData[1].value || 0);
            const totalPie = vaultVal + bankVal || 1;
            const vaultPct = Math.round((vaultVal / totalPie) * 100);
            const bankPct = 100 - vaultPct;
            const radius = 56;
            const circumference = 2 * Math.PI * radius;
            const gap = vaultPct > 0 && bankPct > 0 ? 4 : 0;
            const vaultDash = Math.max(0, (vaultPct / 100) * circumference - gap);
            const bankDash = Math.max(0, (bankPct / 100) * circumference - gap);
            const bankOffset = -((vaultPct / 100) * circumference);

            return (
              <div className="flex flex-col items-center justify-center my-4">
                <div className="relative w-48 h-48">
                  <svg viewBox="0 0 148 148" className="w-full h-full -rotate-90" role="img" aria-label={`Gold Custody: ${vaultPct}% in Shop Safe Vault, ${bankPct}% Bank Repledged`}>
                    {/* Subtle base ring */}
                    <circle
                      cx="74"
                      cy="74"
                      r={radius}
                      fill="none"
                      stroke="#F6F2EA"
                      strokeWidth="16"
                    />
                    {/* Shop Safe Vault Segment (Champagne Gold) */}
                    {vaultPct > 0 && (
                      <circle
                        cx="74"
                        cy="74"
                        r={radius}
                        fill="none"
                        stroke="#B8934A"
                        strokeWidth="16"
                        strokeDasharray={`${vaultDash} ${circumference}`}
                        strokeDashoffset={0}
                        strokeLinecap="butt"
                        className="transition-all duration-500"
                      />
                    )}
                    {/* Bank Repledged Segment (Warm Charcoal) */}
                    {bankPct > 0 && (
                      <circle
                        cx="74"
                        cy="74"
                        r={radius}
                        fill="none"
                        stroke="#292524"
                        strokeWidth="16"
                        strokeDasharray={`${bankDash} ${circumference}`}
                        strokeDashoffset={bankOffset}
                        strokeLinecap="butt"
                        className="transition-all duration-500"
                      />
                    )}
                    {/* Inner ring border for crispness */}
                    <circle
                      cx="74"
                      cy="74"
                      r={radius - 11}
                      fill="#FFFFFF"
                      stroke="#F2EDE4"
                      strokeWidth="1"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
                    <span className="text-[9px] font-semibold uppercase tracking-wider text-[#78716C]">
                      Total Gold
                    </span>
                    <span className="text-lg font-semibold font-mono tabular-nums text-[#1C1917] leading-tight mt-0.5">
                      {Number(totalGoldGrams).toFixed(1)}g
                    </span>
                    <span className="mt-1 px-2 py-0.5 rounded-full bg-[#F6F2EA] border border-[#E6D7B8] text-[9.5px] font-semibold text-[#8F6D2B] tabular-nums whitespace-nowrap">
                      {vaultPct}% · {bankPct}%
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF8F4] border border-[#ECE7DD]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#B8934A] shrink-0" />
                <span className="text-[#1C1917] font-medium truncate">Shop Safe Vault</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold text-[#8F6D2B] bg-[#F6F2EA] px-1.5 py-0.5 rounded">
                  {Math.round(((pieData[0].value || 0) / ((pieData[0].value + pieData[1].value) || 1)) * 100)}%
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#1C1917]">{vaultGoldGrams.toFixed(2)}g</span>
              </div>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF8F4] border border-[#ECE7DD]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#292524] shrink-0" />
                <span className="text-[#1C1917] font-medium truncate">Bank Repledged</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold text-[#57534E] bg-[#ECE7DD]/70 px-1.5 py-0.5 rounded">
                  {100 - Math.round(((pieData[0].value || 0) / ((pieData[0].value + pieData[1].value) || 1)) * 100)}%
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#1C1917]">{bankGoldGrams.toFixed(2)}g</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Panels: Recent Active Pledges & Repledge Portfolio Spread */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#ECE7DD] rounded-2xl p-5 sm:p-6 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#1C1917] flex items-center gap-2">
              <Coins className="w-4 h-4 text-[#B8934A]" />
              Recent Pawn Packets
            </h2>
            <button
              type="button"
              onClick={() => navigateTo('entry', 'pledge', { pledgeStatus: 'all' })}
              className="text-xs font-semibold text-[#B8934A] hover:text-[#8F6D2B] flex items-center gap-1 cursor-pointer"
            >
              <span>View All</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#ECE7DD] text-[#78716C] font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-2.5 pr-3">Packet No</th>
                  <th className="py-2.5 px-3">Borrower</th>
                  <th className="py-2.5 px-3 text-right">Net Wt</th>
                  <th className="py-2.5 px-3 text-right">Principal</th>
                  <th className="py-2.5 pl-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EDE4]">
                {pledges.slice(0, 5).map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => onSelectPledge && onSelectPledge(p, 'ticket')}
                    className="hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                  >
                    <td className="py-3 pr-3 font-mono font-semibold text-[#8F6D2B] whitespace-nowrap">{p.pledge_no}</td>
                    <td className="py-3 px-3 min-w-[130px]">
                      <span className="font-semibold text-[#1C1917] block">{p.customer_name}</span>
                      <span className="text-xs text-[#78716C]">{p.customer_phone}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#57534E] whitespace-nowrap">{Number(p.net_weight).toFixed(2)}g</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#1C1917] whitespace-nowrap">
                      {formatINR(p.current_principal_balance)}
                    </td>
                    <td className="py-3 pl-3 text-center whitespace-nowrap">
                      {p.status === 'repledged' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F6F2EA] text-[#8F6D2B] border border-[#E6D7B8]">
                          Repledged
                        </span>
                      ) : p.status === 'closed' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 text-[#57534E] border border-stone-200">
                          Closed
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          Active
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-[#ECE7DD] rounded-2xl p-5 sm:p-6 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#1C1917] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#B8934A]" />
              Active Bank Repledge Spread
            </h2>
            <button
              type="button"
              onClick={() => navigateTo('entry', 'repledge', { repledgeStatus: 'active' })}
              className="text-xs font-semibold text-[#B8934A] hover:text-[#8F6D2B] flex items-center gap-1 cursor-pointer"
            >
              <span>Open Repledge</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {activeRepledgesList.slice(0, 4).map((rep) => (
              <div
                key={rep.id}
                onClick={() => navigateTo('entry', 'repledge', { repledgeStatus: 'active' })}
                className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#ECE7DD] flex items-center justify-between gap-3 hover:border-[#C49E52] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-semibold text-[#8F6D2B]">{rep.repledge_no}</span>
                    <span className="text-xs text-[#78716C] truncate">• {rep.bank_name}</span>
                  </div>
                  <p className="text-xs text-[#57534E] mt-1 truncate">
                    Packet <strong className="text-[#1C1917] font-mono">{rep.pledge_no}</strong> ({rep.customer_name})
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-mono tabular-nums text-sm font-semibold text-[#1C1917]">
                    {formatINR(rep.bank_loan_amount)}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-700 font-mono tabular-nums">
                    +{(Number(rep.customer_interest_rate_pa || 18) - Number(rep.bank_interest_rate_pa || 8.5)).toFixed(1)}% spread
                  </p>
                </div>
              </div>
            ))}

            {activeRepledgesList.length === 0 && (
              <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-500">
                No active bank repledge records right now.
              </div>
            )}

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Monthly Repledge Yield Spread:{' '}
                  <strong className="font-mono tabular-nums">
                    +{formatINR(stats?.netMonthlyRepledgeSpread || 0)} / mo
                  </strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
