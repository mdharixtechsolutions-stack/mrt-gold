import React, { useState, useEffect, useMemo } from 'react';
import {
  Receipt,
  Search,
  CalendarCheck,
  RefreshCw,
  Eye,
  Plus,
  Building2,
  IndianRupee,
  CheckCircle2,
  XCircle,
  Clock
} from 'lucide-react';
import { api } from '../services/api.js';
import DateExportToolbar from './DateExportToolbar.jsx';
import {
  normalizeDateIso,
  isWithinDateRange,
  formatDateRangeLabel,
  exportToExcelCSV,
  exportToPDF
} from '../utils/exportUtils.js';

function formatINR(val) {
  return '₹' + Math.round(Number(val) || 0).toLocaleString('en-IN');
}

function getTodayIso() {
  return new Date().toISOString().split('T')[0];
}

function getDaysAgoIso(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split('T')[0];
}

function getMonthStartIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export default function BillingView({
  pledges = [],
  activeCompanyId = 'all',
  companyProfile = {},
  onSelectPledge,
  onOpenBillingCounter
}) {
  const todayIso = getTodayIso();

  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [quickRange, setQuickRange] = useState('today'); // 'today' | 'all' | '7d' | 'month' | 'custom'
  const [categoryFilter, setCategoryFilter] = useState('all'); // 'all' | 'pledge' | 'repledge'
  const [fromDate, setFromDate] = useState(todayIso);
  const [toDate, setToDate] = useState(todayIso);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'repayment' | 'pledge' | 'settlement'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'edited' | 'cancelled'

  const fetchBills = async () => {
    setLoading(true);
    try {
      const params = {};
      if (activeCompanyId && activeCompanyId !== 'all') {
        params.company_id = activeCompanyId;
      }
      if (categoryFilter && categoryFilter !== 'all') {
        params.billing_category = categoryFilter;
      }
      const res = await api.getBillsReport(params);
      setBills(Array.isArray(res?.bills) ? res.bills : []);
    } catch {
      setBills([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBills();
  }, [activeCompanyId, pledges.length, categoryFilter]);

  const applyQuickRange = (preset) => {
    setQuickRange(preset);
    if (preset === 'today') {
      setFromDate(todayIso);
      setToDate(todayIso);
    } else if (preset === '7d') {
      setFromDate(getDaysAgoIso(7));
      setToDate(todayIso);
    } else if (preset === 'month') {
      setFromDate(getMonthStartIso());
      setToDate(todayIso);
    } else if (preset === 'all') {
      setFromDate('');
      setToDate('');
    }
  };

  const todayStats = useMemo(() => {
    const todays = bills.filter((b) => normalizeDateIso(b.bill_date) === todayIso);
    const activeTodays = todays.filter((b) => b.bill_status !== 'cancelled');
    const customerInflow = activeTodays
      .filter((b) => (b.billing_category || 'pledge') === 'pledge' && (b.flow_direction === 'inflow' || b.source_type === 'repayment'))
      .reduce((s, b) => s + Number(b.total_amount || 0), 0);
    const bankOutflow = activeTodays
      .filter((b) => b.billing_category === 'repledge' && b.flow_direction === 'outflow')
      .reduce((s, b) => s + Number(b.total_amount || 0), 0);
    return {
      totalCount: todays.length,
      activeCount: activeTodays.length,
      totalAmount: activeTodays.reduce((s, b) => s + Number(b.total_amount || 0), 0),
      customerInflow,
      bankOutflow,
      netTurnover: customerInflow - bankOutflow,
      interestAmount: activeTodays.reduce((s, b) => s + Number(b.interest_amount || 0), 0),
      principalAmount: activeTodays.reduce((s, b) => s + Number(b.principal_amount || 0), 0)
    };
  }, [bills, todayIso]);

  const filteredBills = useMemo(() => {
    return bills.filter((b) => {
      if (!isWithinDateRange(b.bill_date, fromDate, toDate)) return false;

      if (categoryFilter !== 'all' && (b.billing_category || 'pledge') !== categoryFilter) {
        return false;
      }

      if (statusFilter !== 'all' && (b.bill_status || 'active') !== statusFilter) {
        return false;
      }

      if (typeFilter === 'repayment' && b.source_type !== 'repayment') return false;
      if (typeFilter === 'pledge' && b.source_type !== 'pledge') return false;
      if (
        typeFilter === 'settlement' &&
        !String(b.bill_type_label || '').toLowerCase().includes('settlement') &&
        !String(b.bill_type_label || '').toLowerCase().includes('release')
      ) {
        return false;
      }

      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return (
        b.bill_no?.toLowerCase().includes(q) ||
        b.pledge_no?.toLowerCase().includes(q) ||
        b.customer_name?.toLowerCase().includes(q) ||
        b.customer_code?.toLowerCase().includes(q) ||
        b.customer_phone?.includes(q) ||
        b.bank_name?.toLowerCase().includes(q) ||
        b.bank_loan_ref_no?.toLowerCase().includes(q) ||
        b.bill_type_label?.toLowerCase().includes(q) ||
        b.payment_mode?.toLowerCase().includes(q) ||
        b.company_name?.toLowerCase().includes(q)
      );
    });
  }, [bills, fromDate, toDate, categoryFilter, statusFilter, typeFilter, search]);

  const filteredTotals = useMemo(() => {
    const valid = filteredBills.filter((b) => b.bill_status !== 'cancelled');
    const customerInflow = valid
      .filter((b) => (b.billing_category || 'pledge') === 'pledge' && (b.flow_direction === 'inflow' || b.source_type === 'repayment'))
      .reduce((s, b) => s + Number(b.total_amount || 0), 0);
    const bankOutflow = valid
      .filter((b) => b.billing_category === 'repledge' && b.flow_direction === 'outflow')
      .reduce((s, b) => s + Number(b.total_amount || 0), 0);
    return {
      count: filteredBills.length,
      activeCount: valid.length,
      totalAmount: valid.reduce((s, b) => s + Number(b.total_amount || 0), 0),
      customerInflow,
      bankOutflow,
      netTurnover: customerInflow - bankOutflow,
      principal: valid.reduce((s, b) => s + Number(b.principal_amount || 0), 0),
      interest: valid.reduce((s, b) => s + Number(b.interest_amount || 0), 0)
    };
  }, [filteredBills]);

  const buildExportPayload = () => {
    const headers = [
      'Bill / Receipt No',
      'Date',
      'Company',
      'Loan No',
      'Customer ID',
      'Customer Name',
      'Bill Type',
      'Principal (INR)',
      'Interest (INR)',
      'Total Amount (INR)',
      'Payment Mode',
      'Status'
    ];
    const rows = filteredBills.map((b) => [
      b.bill_no || '',
      b.bill_date || '',
      b.company_name || companyProfile?.company_name || '',
      b.pledge_no || '',
      b.customer_code || '',
      b.customer_name || '',
      b.bill_type_label || '',
      Number(b.principal_amount || 0),
      Number(b.interest_amount || 0),
      Number(b.total_amount || 0),
      String(b.payment_mode || 'Cash').toUpperCase(),
      String(b.bill_status || 'active').toUpperCase()
    ]);
    return { headers, rows };
  };

  const handleExportCsv = () => {
    const { headers, rows } = buildExportPayload();
    exportToExcelCSV('MRT Gold_billing_view', headers, rows);
  };

  const handleExportPdf = () => {
    const { headers, rows } = buildExportPayload();
    exportToPDF({
      filenameBase: 'MRT Gold_billing_view',
      title: quickRange === 'today' ? "Today's Billing Register" : 'Billing View & Receipt Register',
      subtitle: `Type: ${typeFilter.toUpperCase()} | Status: ${statusFilter.toUpperCase()}`,
      companyName: companyProfile?.company_name || 'MRT Gold Gold Loan Software',
      dateRangeLabel: formatDateRangeLabel(fromDate, toDate),
      headers,
      rows,
      orientation: 'landscape',
      summaryItems: [
        { label: 'Bills Listed', value: filteredTotals.count },
        { label: 'Active Total', value: `Rs. ${Math.round(filteredTotals.totalAmount).toLocaleString('en-IN')}` },
        { label: 'Principal', value: `Rs. ${Math.round(filteredTotals.principal).toLocaleString('en-IN')}` },
        { label: 'Interest', value: `Rs. ${Math.round(filteredTotals.interest).toLocaleString('en-IN')}` }
      ]
    });
  };

  const handleOpenLoan = (bill) => {
    if (!onSelectPledge) return;
    const matched = pledges.find(
      (p) => Number(p.id) === Number(bill.pledge_id) || p.pledge_no === bill.pledge_no
    );
    if (matched) onSelectPledge(matched, 'view');
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1">
              <CalendarCheck className="w-3 h-3" />
              TODAY&apos;S BILLS &amp; BILLING REGISTER
            </span>
            <span className="text-slate-500 text-xs font-mono">{todayIso}</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <Receipt className="w-6 h-6 text-emerald-600" />
            <span>Billing View</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Monitor today&apos;s generated receipts, settlements, part-release bills, and loan bills with instant date filtering and CSV, PDF &amp; Print exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchBills}
            className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {onOpenBillingCounter && (
            <button
              type="button"
              onClick={onOpenBillingCounter}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Bill / Receipt</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Tabs: All Billing vs Pledge Billing (Inflow) vs Repledge Billing (Outflow) */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-2.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          {[
            { id: 'all', label: 'All Bills & Registers', badge: 'Combined' },
            { id: 'pledge', label: 'Pledge Billing (Customer Collections)', badge: 'Inflow' },
            { id: 'repledge', label: 'Repledge Billing (Associate Bank Payments)', badge: 'Outflow' }
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                categoryFilter === cat.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
              }`}
            >
              <span>{cat.label}</span>
              <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${categoryFilter === cat.id ? 'bg-blue-700 text-blue-100' : 'bg-slate-200 text-slate-700'}`}>
                {cat.badge}
              </span>
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-500 font-medium px-2">
          {categoryFilter === 'all'
            ? 'Unified register of customer collections & associate bank servicing'
            : categoryFilter === 'pledge'
              ? 'Customer pledge disbursements, repayments, EMI & closures'
              : 'Associate Bank repledge refinance, interest servicing & redemptions'}
        </div>
      </div>

      {/* Highlighted Today's Bills KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              Customer Collections (Inflow)
            </span>
            <CalendarCheck className="w-5 h-5 text-emerald-100" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono">{formatINR(filteredTotals.customerInflow)}</span>
          </div>
          <span className="text-[10px] text-emerald-100">Today: {formatINR(todayStats.customerInflow)}</span>
        </div>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-100">
              Bank Repledge Payments (Outflow)
            </span>
            <IndianRupee className="w-5 h-5 text-rose-100" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono">{formatINR(filteredTotals.bankOutflow)}</span>
          </div>
          <span className="text-[10px] text-rose-100">Today: {formatINR(todayStats.bankOutflow)}</span>
        </div>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-indigo-600 to-blue-700 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-100">
              Net Cash Flow / Turnover
            </span>
            <Receipt className="w-5 h-5 text-indigo-100" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono">{formatINR(filteredTotals.netTurnover)}</span>
            <span className="text-xs text-indigo-100">({filteredTotals.activeCount} active bills)</span>
          </div>
          <span className="text-[10px] text-indigo-100">Total Billed: {formatINR(filteredTotals.totalAmount)}</span>
        </div>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-violet-600 to-purple-700 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-violet-100">
              Filtered Interest vs Principal
            </span>
            <Clock className="w-5 h-5 text-violet-100" />
          </div>
          <div className="mt-2 text-xs font-mono space-y-0.5">
            <div>Interest: <strong className="text-sm">{formatINR(filteredTotals.interest)}</strong></div>
            <div>Principal: <strong className="text-sm">{formatINR(filteredTotals.principal)}</strong></div>
          </div>
        </div>
      </div>

      {/* Quick Range Switcher + Search + Type/Status Filters */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'today', label: `Today's Bills (${todayStats.totalCount})` },
              { id: 'all', label: `All Bills (${bills.length})` },
              { id: '7d', label: 'Last 7 Days' },
              { id: 'month', label: 'This Month' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => applyQuickRange(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  quickRange === tab.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none"
            >
              <option value="all">All Bill Types</option>
              <option value="repayment">Payment &amp; Collection Receipts</option>
              <option value="settlement">Settlements &amp; Releases</option>
              <option value="pledge">Pledge / Loan Bills</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="edited">Edited</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bill/receipt no, loan no, customer name, customer ID, mobile, payment mode, company..."
            className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Date Filter + CSV, PDF, Print Toolbar */}
      <DateExportToolbar
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={(val) => {
          setFromDate(val);
          setQuickRange('custom');
        }}
        onToDateChange={(val) => {
          setToDate(val);
          setQuickRange('custom');
        }}
        onQuickToday={() => applyQuickRange('today')}
        isTodayActive={quickRange === 'today'}
        onClearDates={() => applyQuickRange('all')}
        onExportCsv={handleExportCsv}
        onExportPdf={handleExportPdf}
        onPrint={() => window.print()}
        recordCount={filteredBills.length}
        recordLabel="bills"
      />

      {/* Printable Billing Register Section */}
      <div id="MRT Gold-register-print" className="MRT Gold-register-print space-y-3">
        {/* Print Header */}
        <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-3">
          <h2 className="text-lg font-black text-slate-900">
            {companyProfile?.company_name || 'MRT Gold Gold Loan Software'} — Billing View Register
          </h2>
          <p className="text-xs text-slate-600 font-mono">
            Period: {formatDateRangeLabel(fromDate, toDate)} | Total Bills: {filteredBills.length} | Active Total: {formatINR(filteredTotals.totalAmount)}
          </p>
        </div>

        {/* Bills Table */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden print:border-none print:shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
                <th className="p-3">Bill / Receipt No</th>
                <th className="p-3">Date</th>
                <th className="p-3">Company &amp; Loan</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Bill Type &amp; Mode</th>
                <th className="p-3 text-right">Principal</th>
                <th className="p-3 text-right">Interest</th>
                <th className="p-3 text-right">Total Amount</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-center print:hidden">Loan View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-500">
                    Loading bills...
                  </td>
                </tr>
              ) : filteredBills.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center space-y-2">
                    <p className="text-slate-600 font-bold">
                      {quickRange === 'today'
                        ? `No bills have been generated today (${todayIso}) yet.`
                        : 'No bills match your selected date range or filters.'}
                    </p>
                    {quickRange === 'today' && bills.length > 0 && (
                      <button
                        type="button"
                        onClick={() => applyQuickRange('all')}
                        className="print:hidden px-3.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold cursor-pointer"
                      >
                        Show All {bills.length} Historical Bills
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredBills.map((b) => {
                  const isToday = normalizeDateIso(b.bill_date) === todayIso;
                  const isCancelled = b.bill_status === 'cancelled';
                  const isEdited = b.bill_status === 'edited';
                  return (
                    <tr
                      key={b.bill_uid}
                      className={
                        isCancelled
                          ? 'bg-rose-50/40'
                          : isToday
                            ? 'bg-emerald-50/40 hover:bg-emerald-50/70'
                            : 'hover:bg-slate-50'
                      }
                    >
                      <td className="p-3 font-mono whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-extrabold ${isCancelled ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                            {b.bill_no}
                          </span>
                          {isToday && !isCancelled && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-sans font-extrabold uppercase">
                              Today
                            </span>
                          )}
                        </div>
                        {b.billing_category === 'repledge' ? (
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-200 uppercase">
                            Bank Repledge
                          </span>
                        ) : (
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-50 text-blue-800 border border-blue-200 uppercase">
                            Customer Pledge
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-mono text-slate-700 whitespace-nowrap">{b.bill_date}</td>
                      <td className="p-3">
                        <span className="font-mono font-bold text-indigo-900 block">{b.pledge_no}</span>
                        {b.company_name && (
                          <span className="text-[10px] text-slate-500 inline-flex items-center gap-1">
                            <Building2 className="w-3 h-3" />
                            {b.company_name}
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">{b.customer_name}</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {b.customer_code}{b.customer_phone ? ` · ${b.customer_phone}` : ''}
                        </span>
                      </td>
                      <td className="p-3">
                        <span className="font-semibold text-slate-800 block">{b.bill_type_label}</span>
                        <span className="text-[10px] font-mono uppercase text-slate-500">
                          {b.payment_mode || 'CASH'}
                          {b.transaction_ref ? ` · ${b.transaction_ref}` : ''}
                        </span>
                      </td>
                      <td className="p-3 text-right font-mono text-slate-800 whitespace-nowrap">
                        {formatINR(b.principal_amount)}
                      </td>
                      <td className="p-3 text-right font-mono text-amber-900 whitespace-nowrap">
                        {formatINR(b.interest_amount)}
                      </td>
                      <td className={`p-3 text-right font-mono font-black whitespace-nowrap ${isCancelled ? 'line-through text-rose-500' : b.flow_direction === 'outflow' ? 'text-rose-700' : 'text-emerald-800'}`}>
                        {b.flow_direction === 'outflow' ? '-' : '+'}{formatINR(b.total_amount)}
                        <span className="block text-[9px] font-sans font-bold uppercase text-slate-400">
                          {b.flow_direction === 'outflow' ? 'Bank Outflow' : 'Customer Inflow'}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            isCancelled
                              ? 'bg-rose-100 text-rose-800'
                              : isEdited
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isCancelled ? <XCircle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                          {b.bill_status || 'active'}
                        </span>
                      </td>
                      <td className="p-3 text-center print:hidden">
                        <button
                          type="button"
                          onClick={() => handleOpenLoan(b)}
                          className="p-1.5 rounded-lg hover:bg-amber-50 text-slate-600 hover:text-amber-800 transition-colors cursor-pointer"
                          title="Open Loan Full View (Edit/Cancel Receipt & Print)"
                        >
                          <Eye className="w-4 h-4 text-amber-600" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {filteredBills.length > 0 && (
              <tfoot className="bg-slate-50 border-t border-slate-200 font-mono text-xs font-extrabold">
                <tr>
                  <td colSpan={5} className="p-3 text-right font-sans text-slate-700">
                    Active Bills Total ({filteredTotals.activeCount}):
                  </td>
                  <td className="p-3 text-right text-slate-900">{formatINR(filteredTotals.principal)}</td>
                  <td className="p-3 text-right text-amber-900">{formatINR(filteredTotals.interest)}</td>
                  <td className="p-3 text-right text-emerald-800">{formatINR(filteredTotals.totalAmount)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        </div>
      </div>
    </div>
  );
}
