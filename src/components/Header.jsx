import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  LuCoins as Coins,
  LuSquarePen as Edit3,
  LuCircleCheck as CheckCircle2,
  LuRefreshCw as RefreshCw,
  LuBuilding2 as Building2,
  LuLogOut as LogOut,
  LuMenu as Menu,
  LuTriangleAlert as AlertTriangle,
  LuTrendingDown as TrendingDown,
  LuTrendingUp as TrendingUp,
  LuSearch as Search,
  LuX as X,
  LuFileText as FileText,
  LuUser as User,
  LuSmartphone as Smartphone,
  LuBell as Bell,
  LuCheck as Check,
  LuMapPin as MapPin
} from 'react-icons/lu';
import api from '../services/api.js';
import LanguageSelectorBar from './LanguageSelectorBar.jsx';
import DownloadAppModal from './DownloadAppModal.jsx';
import SyncStatusPill from './SyncStatusPill.jsx';

export default function Header({
  goldRates,
  onUpdateRates,
  stats,
  authUser,
  onLogout,
  onOpenMobileSidebar,
  onNavigate,
  companies = [],
  selectedCompanyId = 'all',
  onSelectCompany,
  locations = [],
  selectedBranchId = 'all',
  onSelectBranch,
  pledges = [],
  customers = [],
  onSelectPledge,
  onRefreshData
}) {
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [showRateModal, setShowRateModal] = useState(false);
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [showApprovals, setShowApprovals] = useState(false);
  const [approvals, setApprovals] = useState({ highValueLoans: [], loanRequests: [], jewelRequests: [], totalCount: 0 });
  const [loadingApprovals, setLoadingApprovals] = useState(false);
  const [actingApprovalKey, setActingApprovalKey] = useState('');
  const approvalsRef = useRef(null);
  const [rateForm, setRateForm] = useState({
    rate24k: goldRates?.rate24k || 7850,
    rate22k: goldRates?.rate22k || 7200,
    rate18k: goldRates?.rate18k || 5890,
    silverRate10g: goldRates?.silverRate10g || 960,
    safeLtvThreshold: goldRates?.safeLtvThreshold || 75
  });
  const [savingRate, setSavingRate] = useState(false);
  const [rateError, setRateError] = useState('');

  // Global pill search bar state
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
      if (approvalsRef.current && !approvalsRef.current.contains(e.target)) {
        setShowApprovals(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const fetchApprovals = async () => {
    if (!authUser) return;
    setLoadingApprovals(true);
    try {
      const res = await api.getPendingApprovals();
      setApprovals({
        highValueLoans: Array.isArray(res?.highValueLoans) ? res.highValueLoans : [],
        loanRequests: Array.isArray(res?.loanRequests) ? res.loanRequests : [],
        jewelRequests: Array.isArray(res?.jewelRequests) ? res.jewelRequests : [],
        totalCount: Number(res?.totalCount || 0)
      });
    } finally {
      setLoadingApprovals(false);
    }
  };

  useEffect(() => {
    if (!authUser) return;
    fetchApprovals();
    const timer = setInterval(fetchApprovals, 20000);
    return () => clearInterval(timer);
  }, [authUser]);

  const handleApprovalAction = async (category, id, action) => {
    const key = `${category}-${id}`;
    setActingApprovalKey(key);
    try {
      await api.processApprovalAction({ category, id, action });
      await fetchApprovals();
      if (typeof onRefreshData === 'function') {
        await onRefreshData();
      }
    } finally {
      setActingApprovalKey('');
    }
  };

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (q.length < 2) return { pledges: [], customers: [] };
    const matchedPledges = (Array.isArray(pledges) ? pledges : [])
      .filter(
        (p) =>
          p.pledge_no?.toLowerCase().includes(q) ||
          p.customer_name?.toLowerCase().includes(q) ||
          p.customer_phone?.includes(q) ||
          p.packet_barcode?.toLowerCase().includes(q)
      )
      .slice(0, 5);
    const matchedCustomers = (Array.isArray(customers) ? customers : [])
      .filter(
        (c) =>
          c.full_name?.toLowerCase().includes(q) ||
          c.customer_code?.toLowerCase().includes(q) ||
          c.phone?.includes(q)
      )
      .slice(0, 4);
    return { pledges: matchedPledges, customers: matchedCustomers };
  }, [globalQuery, pledges, customers]);

  const handleRateSubmit = async (e) => {
    e.preventDefault();
    setSavingRate(true);
    setRateError('');
    try {
      await onUpdateRates(rateForm);
      setShowRateModal(false);
    } catch (err) {
      setRateError('Failed to update rates: ' + err.message);
    } finally {
      setSavingRate(false);
    }
  };

  const delta22k =
    stats?.ltvAlerts?.delta22k ??
    ((goldRates?.rate22k || 7200) - (goldRates?.previousRate22k || goldRates?.rate22k || 7200));
  const ltvBreachCount = stats?.ltvAlerts?.breachedCount || 0;
  const canViewAllCompanies = companies.length > 1;

  return (
    <>
      <header className="bg-white/98 backdrop-blur-md text-slate-900 sticky top-0 z-20 shrink-0 border-b border-slate-200 shadow-2xs" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        {/* Primary Bright High-Contrast CRM Toolbar (Single-row Native App Bar on Mobile) */}
        <div className="px-3 sm:px-6 pt-2.5 pb-2.5 flex items-center justify-between gap-2">
          {/* Left: Mobile Drawer Toggle + Mobile Brand Title / Desktop Search Bar */}
          <div className="flex items-center gap-2.5 flex-1 min-w-0 xl:max-w-sm">
            <button
              type="button"
              onClick={onOpenMobileSidebar}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-200 shrink-0 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Mobile App Title & Branch Pill */}
            <div className="lg:hidden min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-extrabold tracking-tight text-slate-900">
                  PLEDGE<span className="text-amber-600">360</span>
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              </div>
              <p className="text-[10px] text-slate-500 font-medium truncate">
                {authUser?.branch_name || 'Main Branch'}
              </p>
            </div>

            {/* Desktop Inline Search Bar */}
            <div ref={searchRef} className="relative flex-1 min-w-0 hidden lg:block">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Search pledge no, customer, mobile..."
                className="w-full rounded-xl bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 focus:border-amber-500 pl-10 pr-8 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none transition-all shadow-2xs"
              />
              {globalQuery && (
                <button
                  type="button"
                  onClick={() => setGlobalQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] p-0.5 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Live Global Search Quick-Jump Dropdown */}
              {searchFocused && globalQuery.trim().length >= 2 && (
                <div className="absolute left-0 right-0 mt-2 bg-white text-[#1C1917] rounded-2xl shadow-xl border border-[#ECE7DD] overflow-hidden z-40">
                  {searchResults.pledges.length === 0 && searchResults.customers.length === 0 ? (
                    <div className="px-4 py-4 text-xs text-slate-500 text-center">
                      No matching pledges or customers for &ldquo;{globalQuery}&rdquo;.
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {searchResults.pledges.map((p) => (
                        <button
                          key={`plg-${p.id}`}
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            setGlobalQuery('');
                            if (typeof onSelectPledge === 'function') onSelectPledge(p, 'ticket');
                          }}
                          className="w-full px-4 py-2.5 text-left hover:bg-amber-50/70 flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <div className="truncate">
                              <span className="font-mono font-bold text-amber-900">{p.pledge_no}</span>
                              <span className="text-slate-700 font-semibold ml-2">{p.customer_name}</span>
                            </div>
                          </div>
                          <span className="font-mono text-[11px] font-bold text-slate-600 shrink-0">
                            ₹{Number(p.current_principal_balance || p.loan_amount || 0).toLocaleString('en-IN')}
                          </span>
                        </button>
                      ))}
                      {searchResults.customers.map((c) => (
                        <button
                          key={`cust-${c.id}`}
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            setGlobalQuery('');
                            if (typeof onNavigate === 'function') onNavigate('customer');
                          }}
                          className="w-full px-4 py-2.5 text-left hover:bg-indigo-50/70 flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <User className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            <span className="font-bold text-slate-900 truncate">{c.full_name}</span>
                            <span className="font-mono text-[10px] text-slate-500">{c.customer_code}</span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500 shrink-0">{c.phone}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Mobile Search Toggle + Sync Status + Language + Sync Rates + Profile Badge */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowMobileSearch((prev) => !prev)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 cursor-pointer"
              aria-label="Search pledges or customers"
            >
              {showMobileSearch ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>

            {/* All Companies & All Branches Navbar Dropdowns */}
            {authUser && (
              <div className="hidden md:flex items-center gap-1.5">
                <div className="relative flex items-center">
                  <Building2 className="w-3.5 h-3.5 text-[#B8934A] absolute left-2.5 pointer-events-none" />
                  <select
                    aria-label="Filter by Company"
                    value={String(selectedCompanyId || 'all')}
                    onChange={(e) => onSelectCompany?.(e.target.value)}
                    className="pl-7 pr-6 py-1.5 rounded-xl bg-white hover:bg-[#F6F2EA] text-[#1C1917] border border-[#E7E0D3] text-xs font-semibold max-w-[155px] truncate cursor-pointer focus:outline-none focus:border-amber-500"
                  >
                    <option value="all">All Companies</option>
                    {(Array.isArray(companies) ? companies : []).map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.company_name}{c.short_code ? ` (${c.short_code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative flex items-center">
                  <MapPin className="w-3.5 h-3.5 text-[#0B1E40] absolute left-2.5 pointer-events-none" />
                  <select
                    aria-label="Filter by Branch"
                    value={String(selectedBranchId || 'all')}
                    onChange={(e) => onSelectBranch?.(e.target.value)}
                    className="pl-7 pr-6 py-1.5 rounded-xl bg-white hover:bg-[#F6F2EA] text-[#1C1917] border border-[#E7E0D3] text-xs font-semibold max-w-[145px] truncate cursor-pointer focus:outline-none focus:border-amber-500"
                  >
                    <option value="all">All Branches</option>
                    {(Array.isArray(locations) ? locations : []).map((loc) => (
                      <option key={loc.id} value={String(loc.id)}>
                        {loc.branch_name || loc.name || `Branch ${loc.id}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Automatic Zero-Click Hybrid Sync Status Pill (Desktop / Tablet) */}
            <div className="hidden sm:block">
              <SyncStatusPill branchName={authUser?.branch_name || 'Main Branch'} />
            </div>

            {/* Global Indic Multi-Language Typing Selector */}
            <LanguageSelectorBar variant="header" />

            {/* Top Bar Request / Bell Approvals */}
            {authUser && (
              <div className="relative" ref={approvalsRef}>
                <button
                  type="button"
                  onClick={() => {
                    const next = !showApprovals;
                    setShowApprovals(next);
                    if (next) fetchApprovals();
                  }}
                  className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white hover:bg-[#F6F2EA] text-[#1C1917] border border-[#E7E0D3] transition-colors cursor-pointer"
                  title="Pending Approvals & Customer Requests"
                  aria-label="Pending Approvals & Customer Requests"
                >
                  <Bell className="w-4 h-4 text-[#0B1E40]" />
                  {approvals.totalCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center shadow">
                      {approvals.totalCount > 99 ? '99+' : approvals.totalCount}
                    </span>
                  )}
                </button>

                {showApprovals && (
                  <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-full sm:mt-2 sm:w-96 bg-white rounded-2xl shadow-2xl border border-[#E7E0D3] z-50 overflow-hidden">
                    <div className="px-4 py-3 bg-[#0B1E40] text-white flex items-center justify-between">
                      <div>
                        <div className="text-xs font-extrabold uppercase tracking-wider">
                          Requests &amp; Approvals
                        </div>
                        <div className="text-[11px] text-white/75">
                          High-Value Loans, Loan Requests &amp; Jewel Releases
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={fetchApprovals}
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                        title="Refresh"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingApprovals ? 'animate-spin' : ''}`} />
                      </button>
                    </div>

                    <div className="max-h-[70vh] overflow-y-auto divide-y divide-slate-100">
                      {approvals.totalCount === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-slate-500">
                          {loadingApprovals ? 'Checking pending requests...' : 'All approvals & customer requests are clear.'}
                        </div>
                      ) : (
                        <>
                          {approvals.highValueLoans.map((item) => {
                            const key = `high_value-${item.id}`;
                            const busy = actingApprovalKey === key;
                            return (
                              <div key={key} className="p-3.5 hover:bg-amber-50/40 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase">
                                      High-Value Loan
                                    </span>
                                    <div className="text-xs font-bold text-slate-900 mt-1">
                                      {item.pledge_no} • {item.customer_name}
                                    </div>
                                    <div className="text-[11px] text-slate-600">
                                      ₹{Number(item.loan_amount || 0).toLocaleString('en-IN')} • {item.net_weight}g ({item.purity_karat})
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleApprovalAction('high_value', item.id, 'approve')}
                                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>{busy ? 'Saving...' : 'Approve'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleApprovalAction('high_value', item.id, 'reject')}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </div>
                            );
                          })}

                          {approvals.loanRequests.map((item) => {
                            const key = `loan_request-${item.id}`;
                            const busy = actingApprovalKey === key;
                            return (
                              <div key={key} className="p-3.5 hover:bg-blue-50/40 space-y-2">
                                <div>
                                  <span className="inline-block px-2 py-0.5 rounded bg-blue-100 text-blue-900 text-[10px] font-extrabold uppercase">
                                    Customer Loan Request
                                  </span>
                                  <div className="text-xs font-bold text-slate-900 mt-1">
                                    {item.request_no} • {item.customer_name} ({item.customer_code})
                                  </div>
                                  <div className="text-[11px] text-slate-600">
                                    Req: ₹{Number(item.requested_amount || 0).toLocaleString('en-IN')} • {item.jewel_description || 'Gold'} ({item.estimated_weight_grams || 0}g)
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleApprovalAction('loan_request', item.id, 'approve')}
                                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>{busy ? 'Saving...' : 'Accept'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleApprovalAction('loan_request', item.id, 'reject')}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </div>
                            );
                          })}

                          {approvals.jewelRequests.map((item) => {
                            const key = `jewel_request-${item.id}`;
                            const busy = actingApprovalKey === key;
                            return (
                              <div key={key} className="p-3.5 hover:bg-purple-50/40 space-y-2">
                                <div>
                                  <span className="inline-block px-2 py-0.5 rounded bg-purple-100 text-purple-900 text-[10px] font-extrabold uppercase">
                                    Part Jewel Release Request
                                  </span>
                                  <div className="text-xs font-bold text-slate-900 mt-1">
                                    {item.request_no} • {item.customer_name} ({item.pledge_no || item.customer_code})
                                  </div>
                                  <div className="text-[11px] text-slate-600">
                                    {item.jewel_description || 'Ornament release'} {item.notes ? `• ${item.notes}` : ''}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleApprovalAction('jewel_request', item.id, 'approve')}
                                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>{busy ? 'Saving...' : 'Approve Release'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleApprovalAction('jewel_request', item.id, 'reject')}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Sync Bullion Rates Button */}
            <button
              type="button"
              onClick={() => {
                setRateForm({
                  rate24k: goldRates?.rate24k || 7850,
                  rate22k: goldRates?.rate22k || 7200,
                  rate18k: goldRates?.rate18k || 5890,
                  silverRate10g: goldRates?.silverRate10g || 960,
                  safeLtvThreshold: goldRates?.safeLtvThreshold || 75
                });
                setShowRateModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F6F2EA] text-[#1C1917] border border-[#E7E0D3] text-xs font-semibold transition-colors cursor-pointer"
              title="Sync Daily Gold & Silver Rates"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#B8934A]" />
              <span className="hidden xl:inline">Sync Rates</span>
            </button>

            {/* Profile Badge */}
            {authUser && (
              <div className="hidden md:flex items-center gap-2 rounded-xl bg-white border border-[#E7E0D3] pl-1.5 pr-3 py-1">
                <div className="w-7 h-7 rounded-full bg-[#C49E52] text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                  {authUser.initials || authUser.full_name?.slice(0, 2).toUpperCase() || 'AD'}
                </div>
                <div className="leading-tight">
                  <span className="text-xs font-semibold text-[#1C1917] block max-w-[120px] truncate">
                    {authUser.full_name}
                  </span>
                  <span className="text-[10px] text-[#78716C] font-medium block">
                    {authUser.role}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Expandable Search Drawer */}
        {showMobileSearch && (
          <div className="lg:hidden px-3 pb-2.5 animate-in fade-in duration-150">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Search pledge no, customer, mobile..."
                className="w-full rounded-xl bg-slate-50 focus:bg-white border border-slate-300 focus:border-amber-500 pl-10 pr-8 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none"
              />
              {globalQuery && (
                <button
                  type="button"
                  onClick={() => setGlobalQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              {searchFocused && globalQuery.trim().length >= 2 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white text-[#1C1917] rounded-2xl shadow-xl border border-[#ECE7DD] overflow-hidden z-40 max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {searchResults.pledges.length === 0 && searchResults.customers.length === 0 ? (
                    <div className="px-4 py-4 text-xs text-slate-500 text-center">
                      No matching pledges or customers for &ldquo;{globalQuery}&rdquo;.
                    </div>
                  ) : (
                    <>
                      {searchResults.pledges.map((p) => (
                        <button
                          key={`mob-plg-${p.id}`}
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            setShowMobileSearch(false);
                            setGlobalQuery('');
                            if (typeof onSelectPledge === 'function') onSelectPledge(p, 'ticket');
                          }}
                          className="w-full px-4 py-2.5 text-left hover:bg-amber-50/70 flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <div className="truncate">
                            <span className="font-mono font-bold text-amber-900">{p.pledge_no}</span>
                            <span className="text-slate-700 font-semibold ml-2">{p.customer_name}</span>
                          </div>
                          <span className="font-mono text-[11px] font-bold text-slate-600 shrink-0">
                            ₹{Number(p.current_principal_balance || p.loan_amount || 0).toLocaleString('en-IN')}
                          </span>
                        </button>
                      ))}
                      {searchResults.customers.map((c) => (
                        <button
                          key={`mob-cust-${c.id}`}
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            setShowMobileSearch(false);
                            setGlobalQuery('');
                            if (typeof onNavigate === 'function') onNavigate('customer');
                          }}
                          className="w-full px-4 py-2.5 text-left hover:bg-indigo-50/70 flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <span className="font-bold text-slate-900 truncate">{c.full_name}</span>
                          <span className="font-mono text-[10px] text-slate-500 shrink-0">{c.customer_code}</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Slim Live Bullion & Vault Stock Ticker Strip */}
        <div className="px-3 sm:px-6 pb-2 flex items-center justify-between gap-2 text-xs text-slate-700">
          <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-none whitespace-nowrap font-mono tabular-nums text-[12px]">
            <span className="font-sans text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
              Live Bullion
            </span>
            <span>
              <span className="font-sans text-slate-600 font-semibold text-[11px]">22K:</span>{' '}
              <strong className="text-slate-900">₹{(goldRates?.rate22k || 7200).toLocaleString('en-IN')}</strong>/g
              {delta22k !== 0 && (
                <span className={`ml-1 inline-flex items-center text-[11px] font-semibold ${delta22k < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {delta22k < 0 ? <TrendingDown className="w-3 h-3 mr-0.5" /> : <TrendingUp className="w-3 h-3 mr-0.5" />}
                  {delta22k > 0 ? `+${delta22k}` : delta22k}
                </span>
              )}
            </span>
            <span className="text-[#D6CFC2]">·</span>
            <span>
              <span className="font-sans text-[#78716C] text-[11px]">24K:</span>{' '}
              <strong className="text-[#1C1917]">₹{(goldRates?.rate24k || 7850).toLocaleString('en-IN')}</strong>/g
            </span>
            <span className="text-[#D6CFC2]">·</span>
            <span>
              <span className="font-sans text-[#78716C] text-[11px]">18K:</span>{' '}
              <strong className="text-[#1C1917]">₹{(goldRates?.rate18k || 5890).toLocaleString('en-IN')}</strong>/g
            </span>
            <span className="text-[#D6CFC2]">·</span>
            <span>
              <span className="font-sans text-[#78716C] text-[11px]">Silver:</span>{' '}
              <strong className="text-[#1C1917]">₹{(goldRates?.silverRate10g || 960).toLocaleString('en-IN')}</strong>/10g
            </span>
          </div>

          <div className="hidden md:flex items-center gap-3 text-[11.5px] font-mono tabular-nums text-[#57534E]">
            {ltvBreachCount > 0 && (
              <button
                type="button"
                onClick={() => typeof onNavigate === 'function' && onNavigate('reports', 'gold_value_over')}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-sans font-bold text-[11px] transition-colors cursor-pointer"
                title="Open Gold Value Over Report to review LTV breaches"
              >
                <AlertTriangle className="w-3 h-3" />
                <span>
                  LTV Alert: {ltvBreachCount} &gt;{stats?.ltvAlerts?.safeLtvThreshold || 75}%
                </span>
              </button>
            )}
            <span>
              Vault: <strong className="text-amber-700 font-bold">{stats?.totalGoldGramsInVault || 0}g</strong>
            </span>
            <span className="text-slate-300">·</span>
            <span>
              Bank: <strong className="text-slate-900 font-bold">{stats?.totalGoldGramsInBanks || 0}g</strong>
            </span>
          </div>
        </div>
      </header>

      {/* Gold & Silver Rate Auto-Sync Modal */}
      {showRateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl text-slate-900">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Coins className="w-5 h-5 text-amber-600" />
                <div>
                  <h3 className="font-bold text-base text-slate-900">Sync Daily Gold &amp; Silver Rates</h3>
                  <p className="text-[11px] text-slate-500">Auto-updates appraisal valuations &amp; portfolio LTV alerts</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRateModal(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-mono p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRateSubmit} className="mt-4 space-y-3.5 text-xs">
              {rateError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                  {rateError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">22K (916) / gram (₹)</label>
                  <input
                    type="number"
                    min="1000"
                    value={rateForm.rate22k}
                    onChange={(e) => {
                      const val22 = Number(e.target.value) || 0;
                      setRateForm((prev) => ({
                        ...prev,
                        rate22k: val22,
                        rate24k: Math.round(val22 * (24 / 22)),
                        rate18k: Math.round(val22 * (18 / 22))
                      }));
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-amber-900 font-mono font-bold focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">24K (999) / gram (₹)</label>
                  <input
                    type="number"
                    min="1000"
                    value={rateForm.rate24k}
                    onChange={(e) => setRateForm({ ...rateForm, rate24k: Number(e.target.value) || 0 })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-amber-900 font-mono font-bold focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">18K (750) / gram (₹)</label>
                  <input
                    type="number"
                    min="1000"
                    value={rateForm.rate18k}
                    onChange={(e) => setRateForm({ ...rateForm, rate18k: Number(e.target.value) || 0 })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-amber-900 font-mono font-bold focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Silver / 10g (₹)</label>
                  <input
                    type="number"
                    min="100"
                    value={rateForm.silverRate10g}
                    onChange={(e) => setRateForm({ ...rateForm, silverRate10g: Number(e.target.value) || 0 })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono font-bold focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Safe LTV Alert Threshold (%) — alerts trigger above this limit
                </label>
                <input
                  type="number"
                  min="50"
                  max="90"
                  value={rateForm.safeLtvThreshold}
                  onChange={(e) => setRateForm({ ...rateForm, safeLtvThreshold: Number(e.target.value) || 75 })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-rose-800 font-mono font-bold focus:bg-white focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRateModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRate}
                  className="px-5 py-2 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  {savingRate ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Save &amp; Sync Rates</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Download Android App (APK) & PWA Modal */}
      <DownloadAppModal
        isOpen={showDownloadModal}
        onClose={() => setShowDownloadModal(false)}
      />
    </>
  );
}
