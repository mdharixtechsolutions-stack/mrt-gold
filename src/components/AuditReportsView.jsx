import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Scale,
  Search,
  Eye,
  X,
  ClipboardCheck
} from 'lucide-react';
import DateExportToolbar from './DateExportToolbar.jsx';
import { api } from '../services/api.js';
import {
  isWithinDateRange,
  formatDateRangeLabel,
  exportToExcelCSV,
  exportToExcel,
  exportToPDF
} from '../utils/exportUtils.js';

const PURITY_OPTIONS = ['24K', '22K/916', '20K', '18K'];
const CONDITION_OPTIONS = [
  'Good / Intact',
  'Slight Wear',
  'Stone / Solder Loss',
  'Suspected Low Karat'
];
const AUDIT_STATUS_OPTIONS = [
  'Verified',
  'Purity Mismatch',
  'Over-Loan Flag',
  'Vault Check'
];

function normalizePurityKey(raw) {
  const s = String(raw || '22K').toUpperCase();
  if (s.includes('24')) return '24K';
  if (s.includes('20')) return '20K';
  if (s.includes('18')) return '18K';
  return '22K/916';
}

function getRateForPurity(purity, goldRates) {
  const r24 = Number(goldRates?.rate24k) || 7850;
  const r22 = Number(goldRates?.rate22k) || 7200;
  const r18 = Number(goldRates?.rate18k) || Math.round((r22 * 18) / 22);
  const key = normalizePurityKey(purity);
  if (key === '24K') return r24;
  if (key === '20K') return Math.round((r22 * 20) / 22);
  if (key === '18K') return r18;
  return r22;
}

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

function formatSignedINR(val) {
  const rounded = Math.round(Number(val) || 0);
  if (rounded > 0) return `+₹${rounded.toLocaleString('en-IN')}`;
  if (rounded < 0) return `-₹${Math.abs(rounded).toLocaleString('en-IN')}`;
  return '₹0';
}

export default function AuditReportsView({
  pledges = [],
  goldRates = null,
  locations = [],
  onRefreshData = null
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('all');
  const [packetStatusFilter, setPacketStatusFilter] = useState('active_repledged');
  const [auditStatusFilter, setAuditStatusFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [banner, setBanner] = useState(null);

  // Auditor Jewel Verification modal state
  const [editingPledge, setEditingPledge] = useState(null);
  const [auditedPurity, setAuditedPurity] = useState('22K/916');
  const [auditedWeight, setAuditedWeight] = useState('');
  const [auditedCondition, setAuditedCondition] = useState('Good / Intact');
  const [auditStatus, setAuditStatus] = useState('Verified');
  const [auditRemarks, setAuditRemarks] = useState('');
  const [savingAudit, setSavingAudit] = useState(false);

  const safeLtvDefault = Number(goldRates?.safeLtvThreshold) || 75;

  // Compute Purity-Based Valuation & Variance for all non-cancelled pledges
  const enrichedRows = useMemo(() => {
    return (pledges || [])
      .filter((p) => p.status !== 'cancelled' && p.bill_status !== 'cancelled')
      .map((p) => {
        const recordedPurity = normalizePurityKey(
          p.purity_karat || p.items?.[0]?.purity || '22K'
        );
        const recordedNetWt = Number(p.total_net_weight_grams ?? p.net_weight ?? 0);
        const audit = p.auditor_verification || null;

        const effectivePurity = audit?.audited_purity
          ? normalizePurityKey(audit.audited_purity)
          : recordedPurity;
        const effectiveNetWt =
          audit?.audited_net_weight !== undefined && audit?.audited_net_weight !== null
            ? Number(audit.audited_net_weight)
            : recordedNetWt;

        const applicableRate = getRateForPurity(effectivePurity, goldRates);
        const ltvPct = Number(p.ltv_percent) || safeLtvDefault;
        const purityMarketVal = Math.round(effectiveNetWt * applicableRate);
        const purityEligibleLoan = Math.round(purityMarketVal * (ltvPct / 100));
        const disbursedPrincipal = Math.round(
          Number(p.current_principal_balance ?? p.loan_amount ?? 0)
        );
        const varianceAmount = purityEligibleLoan - disbursedPrincipal;
        const actualLtv =
          purityMarketVal > 0
            ? Number(((disbursedPrincipal / purityMarketVal) * 100).toFixed(1))
            : 0;

        const isPurityMismatch =
          Boolean(audit) &&
          (effectivePurity !== recordedPurity || audit.audit_status === 'Purity Mismatch');
        const isOverLoan =
          disbursedPrincipal > purityEligibleLoan ||
          actualLtv > ltvPct ||
          audit?.audit_status === 'Over-Loan Flag';

        const branchObj = locations.find(
          (l) => Number(l.id) === Number(p.branch_location_id || p.branch_id)
        );
        const branchName =
          p.branch_name || branchObj?.location_name || 'Main Branch';

        return {
          ...p,
          recordedPurity,
          recordedNetWt,
          effectivePurity,
          effectiveNetWt,
          applicableRate,
          ltvPct,
          purityMarketVal,
          purityEligibleLoan,
          disbursedPrincipal,
          varianceAmount,
          actualLtv,
          isPurityMismatch,
          isOverLoan,
          isAudited: Boolean(audit),
          auditStatusLabel: audit?.audit_status || 'Pending Audit',
          auditRemarks: audit?.audit_remarks || '',
          auditedBy: audit?.audited_by || '',
          auditedAt: audit?.audited_at || '',
          branchName,
          packetDate: p.disbursement_date || String(p.created_at || '').slice(0, 10)
        };
      });
  }, [pledges, goldRates, locations, safeLtvDefault]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRows.filter((row) => {
      if (packetStatusFilter === 'active_repledged') {
        if (row.status !== 'active' && row.status !== 'repledged') return false;
      } else if (packetStatusFilter === 'closed') {
        if (row.status !== 'closed' && row.status !== 'released') return false;
      } else if (packetStatusFilter !== 'all') {
        if (row.status !== packetStatusFilter) return false;
      }

      if (branchFilter !== 'all') {
        if (String(row.branch_location_id || row.branch_id || 1) !== String(branchFilter)) {
          return false;
        }
      }

      if (auditStatusFilter === 'pending') {
        if (row.isAudited) return false;
      } else if (auditStatusFilter !== 'all') {
        if (auditStatusFilter === 'Purity Mismatch' && !row.isPurityMismatch && row.auditStatusLabel !== 'Purity Mismatch') {
          return false;
        } else if (auditStatusFilter === 'Over-Loan Flag' && !row.isOverLoan && row.auditStatusLabel !== 'Over-Loan Flag') {
          return false;
        } else if (
          auditStatusFilter !== 'Purity Mismatch' &&
          auditStatusFilter !== 'Over-Loan Flag' &&
          row.auditStatusLabel !== auditStatusFilter
        ) {
          return false;
        }
      }

      if (!isWithinDateRange(row.packetDate, fromDate, toDate)) return false;

      if (q) {
        const hay = `${row.pledge_no} ${row.customer_name} ${row.packet_barcode || ''} ${row.branchName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedRows, packetStatusFilter, branchFilter, auditStatusFilter, fromDate, toDate, searchQuery]);

  // Summary metrics
  const summary = useMemo(() => {
    const audited = filteredRows.filter((r) => r.isAudited);
    const mismatches = filteredRows.filter((r) => r.isPurityMismatch);
    const overLoans = filteredRows.filter((r) => r.isOverLoan);
    const totalPrincipal = filteredRows.reduce((s, r) => s + r.disbursedPrincipal, 0);
    const totalPurityValue = filteredRows.reduce((s, r) => s + r.purityEligibleLoan, 0);
    return {
      totalInScope: filteredRows.length,
      auditedCount: audited.length,
      mismatchCount: mismatches.length,
      overLoanCount: overLoans.length,
      totalPrincipal,
      totalPurityValue,
      netVariance: totalPurityValue - totalPrincipal
    };
  }, [filteredRows]);

  const openAuditModal = (row) => {
    const audit = row.auditor_verification || {};
    setEditingPledge(row);
    setAuditedPurity(audit.audited_purity || row.recordedPurity || '22K/916');
    setAuditedWeight(String(audit.audited_net_weight ?? row.recordedNetWt ?? 0));
    setAuditedCondition(audit.audited_condition || 'Good / Intact');
    setAuditStatus(audit.audit_status || (row.isOverLoan ? 'Over-Loan Flag' : 'Verified'));
    setAuditRemarks(audit.audit_remarks || '');
  };

  // Live preview metrics inside Auditor Modal
  const modalPreview = useMemo(() => {
    if (!editingPledge) return null;
    const wt = Math.max(0, Number(auditedWeight) || 0);
    const rate = getRateForPurity(auditedPurity, goldRates);
    const marketVal = Math.round(wt * rate);
    const ltv = editingPledge.ltvPct || safeLtvDefault;
    const eligible = Math.round(marketVal * (ltv / 100));
    const principal = editingPledge.disbursedPrincipal || 0;
    const variance = eligible - principal;
    const actualLtv = marketVal > 0 ? Number(((principal / marketVal) * 100).toFixed(1)) : 0;
    const purityChanged = normalizePurityKey(auditedPurity) !== editingPledge.recordedPurity;
    const overLoan = principal > eligible || actualLtv > ltv;
    return { rate, marketVal, eligible, principal, variance, actualLtv, purityChanged, overLoan, ltv };
  }, [editingPledge, auditedPurity, auditedWeight, goldRates, safeLtvDefault]);

  const handleSaveAudit = async (e) => {
    e.preventDefault();
    if (!editingPledge || !modalPreview) return;
    setSavingAudit(true);
    try {
      await api.submitPledgeAudit(editingPledge.id, {
        audited_purity: auditedPurity,
        audited_net_weight: Number(auditedWeight) || editingPledge.recordedNetWt,
        audited_condition: auditedCondition,
        audit_status: auditStatus,
        audit_remarks: auditRemarks,
        purity_market_valuation: modalPreview.marketVal,
        purity_based_loan_value: modalPreview.eligible,
        disbursed_principal: modalPreview.principal,
        variance_amount: modalPreview.variance,
        actual_ltv_percent: modalPreview.actualLtv
      });
      setBanner({
        type: 'success',
        message: `Auditor verification saved for ${editingPledge.pledge_no} (${auditStatus}).`
      });
      setEditingPledge(null);
      if (typeof onRefreshData === 'function') {
        await onRefreshData();
      }
    } catch (err) {
      setBanner({
        type: 'error',
        message: err?.message || 'Failed to save auditor verification.'
      });
    } finally {
      setSavingAudit(false);
    }
  };

  const buildExportData = () => {
    const headers = [
      'Packet No',
      'Customer',
      'Branch',
      'Status',
      'Recorded Purity',
      'Audited Purity',
      'Net Wt (g)',
      'Purity Rate/g',
      'Purity Loan Value',
      'Disbursed Principal',
      'Variance',
      'Actual LTV %',
      'Audit Status',
      'Remarks'
    ];
    const rows = filteredRows.map((r) => [
      r.pledge_no,
      r.customer_name,
      r.branchName,
      String(r.status || '').toUpperCase(),
      r.recordedPurity,
      r.effectivePurity,
      r.effectiveNetWt.toFixed(2),
      r.applicableRate,
      r.purityEligibleLoan,
      r.disbursedPrincipal,
      r.varianceAmount,
      `${r.actualLtv}%`,
      r.auditStatusLabel,
      r.auditRemarks
    ]);
    return { headers, rows };
  };

  return (
    <div className="space-y-5">
      {banner && (
        <div
          className={`print:hidden px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            banner.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{banner.message}</span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Audit Summary Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Audited Packets
            </span>
            <ClipboardCheck className="w-5 h-5 text-[#0B1E3D]" />
          </div>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-2">
            {summary.auditedCount} <span className="text-sm font-semibold text-slate-400">/ {summary.totalInScope}</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Packets verified in current filter</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Purity Mismatches
            </span>
            <Scale className="w-5 h-5 text-amber-600" />
          </div>
          <p className="text-2xl font-bold font-mono text-amber-700 mt-2">
            {summary.mismatchCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Recorded vs. Audited purity differs</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Over-Loan Flags
            </span>
            <AlertTriangle className="w-5 h-5 text-rose-600" />
          </div>
          <p className="text-2xl font-bold font-mono text-rose-700 mt-2">
            {summary.overLoanCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Exceeds purity-based LTV threshold</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Principal vs Purity Value
            </span>
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
          </div>
          <p className="text-lg sm:text-xl font-bold font-mono text-slate-900 mt-2">
            {formatINR(summary.totalPrincipal)}{' '}
            <span className="text-xs text-slate-400">vs</span>{' '}
            <span className="text-emerald-700">{formatINR(summary.totalPurityValue)}</span>
          </p>
          <p
            className={`text-xs font-semibold font-mono mt-1 ${
              summary.netVariance < 0 ? 'text-rose-600' : 'text-emerald-700'
            }`}
          >
            Net Variance: {formatSignedINR(summary.netVariance)}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search packet, borrower, barcode..."
            className="w-full rounded-xl bg-slate-50 border border-slate-200 pl-9 pr-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none"
        >
          <option value="all">All Branches</option>
          {locations.map((loc) => (
            <option key={loc.id} value={String(loc.id)}>
              {loc.location_name}
            </option>
          ))}
        </select>

        <select
          value={packetStatusFilter}
          onChange={(e) => setPacketStatusFilter(e.target.value)}
          className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none"
        >
          <option value="active_repledged">Active &amp; Repledged</option>
          <option value="active">Active in Vault Only</option>
          <option value="repledged">Bank Repledged Only</option>
          <option value="closed">Released / Closed</option>
          <option value="all">All Packet Statuses</option>
        </select>

        <select
          value={auditStatusFilter}
          onChange={(e) => setAuditStatusFilter(e.target.value)}
          className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none"
        >
          <option value="all">All Audit Statuses</option>
          <option value="pending">Pending Audit</option>
          {AUDIT_STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <DateExportToolbar
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onClearDates={() => {
          setFromDate('');
          setToDate('');
        }}
        recordCount={filteredRows.length}
        recordLabel="audit packets"
        onExportExcel={() => {
          const { headers, rows } = buildExportData();
          exportToExcel('MRT Gold_auditor_purity_report', headers, rows);
        }}
        onExportCSV={() => {
          const { headers, rows } = buildExportData();
          exportToExcelCSV('MRT Gold_auditor_purity_report', headers, rows);
        }}
        onExportPDF={() => {
          const { headers, rows } = buildExportData();
          exportToPDF({
            title: 'Auditor Jewel Purity & Loan Value Verification Report',
            subtitle: `Period: ${formatDateRangeLabel(fromDate, toDate)} | Mismatches: ${summary.mismatchCount} | Over-Loan Flags: ${summary.overLoanCount}`,
            filenameBase: 'MRT Gold_auditor_purity_report',
            headers,
            rows,
            orientation: 'landscape'
          });
        }}
        onPrint={() => window.print()}
      />

      {/* Audit Report Table */}
      <div
        id="MRT Gold-register-print"
        className="MRT Gold-register-print bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden print:border-none print:shadow-none"
      >
        <div className="hidden print:block text-center border-b-2 border-slate-900 pb-3 mb-3">
          <div className="text-base font-black uppercase text-slate-950">
            MRT GOLD AUDITOR JEWEL PURITY &amp; LOAN VALUATION REPORT
          </div>
          <div className="text-[10px] font-mono text-slate-600 mt-0.5">
            Period: {formatDateRangeLabel(fromDate, toDate)} | Packets: {filteredRows.length} | Purity Mismatches: {summary.mismatchCount} | Over-Loan Flags: {summary.overLoanCount}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10.5px]">
                <th className="px-3 py-3">Packet &amp; Borrower</th>
                <th className="px-3 py-3">Recorded vs Audited Purity</th>
                <th className="px-3 py-3 text-right">Net Wt &amp; Rate</th>
                <th className="px-3 py-3 text-right">Purity Loan Value</th>
                <th className="px-3 py-3 text-right">Disbursed Principal</th>
                <th className="px-3 py-3 text-right">Variance &amp; LTV</th>
                <th className="px-3 py-3 text-center">Audit Status</th>
                <th className="px-3 py-3 text-center print:hidden">Verify</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-10 text-slate-400">
                    No pawn packets match the selected audit filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr
                    key={row.id}
                    className={`transition-colors ${
                      row.isPurityMismatch || row.isOverLoan
                        ? 'bg-rose-50/40 hover:bg-rose-50/70'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="px-3 py-3">
                      <span className="font-mono font-bold text-[#0B1E3D] block">
                        {row.pledge_no}
                      </span>
                      <span className="font-semibold text-slate-900 block">
                        {row.customer_name}
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        {row.branchName} · {String(row.status || '').toUpperCase()}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                          Rec: {row.recordedPurity}
                        </span>
                        <span className="text-slate-400">→</span>
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                            row.isPurityMismatch
                              ? 'bg-amber-100 text-amber-900 border-amber-300'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          Aud: {row.effectivePurity}
                        </span>
                      </div>
                      {row.auditRemarks && (
                        <span className="text-[10px] text-slate-500 block mt-1 max-w-[200px] truncate">
                          {row.auditRemarks}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-mono">
                      <span className="font-bold text-slate-900 block">
                        {row.effectiveNetWt.toFixed(2)}g
                      </span>
                      <span className="text-[10px] text-slate-500">
                        @ {formatINR(row.applicableRate)}/g
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono">
                      <span className="font-bold text-emerald-800 block">
                        {formatINR(row.purityEligibleLoan)}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        Mkt: {formatINR(row.purityMarketVal)} ({row.ltvPct}%)
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-slate-900">
                      {formatINR(row.disbursedPrincipal)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono">
                      <span
                        className={`font-bold block ${
                          row.varianceAmount < 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatSignedINR(row.varianceAmount)}
                      </span>
                      <span
                        className={`text-[10px] font-bold ${
                          row.actualLtv > row.ltvPct ? 'text-rose-600' : 'text-slate-500'
                        }`}
                      >
                        LTV: {row.actualLtv}%
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded text-[10px] font-bold border ${
                          row.auditStatusLabel === 'Purity Mismatch'
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : row.auditStatusLabel === 'Over-Loan Flag' || row.isOverLoan
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : row.auditStatusLabel === 'Verified'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : row.auditStatusLabel === 'Vault Check'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {row.isOverLoan && row.auditStatusLabel === 'Pending Audit'
                          ? 'Over-Loan Risk'
                          : row.auditStatusLabel}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center print:hidden">
                      <button
                        type="button"
                        onClick={() => openAuditModal(row)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B1E3D] hover:bg-[#132E5B] text-white text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{row.isAudited ? 'Re-Audit' : 'Audit'}</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Auditor Jewel Verification Modal */}
      {editingPledge && modalPreview && (
        <div
          className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingPledge(null);
          }}
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden">
            <div className="bg-[#0B1E3D] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold">
                  Auditor Jewel Verification — {editingPledge.pledge_no}
                </h3>
                <p className="text-[11px] text-slate-300">
                  {editingPledge.customer_name} · Recorded: {editingPledge.recordedPurity} ({editingPledge.recordedNetWt.toFixed(2)}g)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPledge(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                aria-label="Close audit modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAudit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Audited Purity *
                  </label>
                  <select
                    value={auditedPurity}
                    onChange={(e) => {
                      const nextP = e.target.value;
                      setAuditedPurity(nextP);
                      if (normalizePurityKey(nextP) !== editingPledge.recordedPurity) {
                        setAuditStatus('Purity Mismatch');
                      }
                    }}
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 px-3 py-2 font-semibold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                  >
                    {PURITY_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Verified Net Weight (g) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={auditedWeight}
                    onChange={(e) => setAuditedWeight(e.target.value)}
                    required
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 px-3 py-2 font-mono font-bold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Jewel Condition
                  </label>
                  <select
                    value={auditedCondition}
                    onChange={(e) => setAuditedCondition(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 px-3 py-2 font-semibold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                  >
                    {CONDITION_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Verification Status *
                  </label>
                  <select
                    value={auditStatus}
                    onChange={(e) => setAuditStatus(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 px-3 py-2 font-semibold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                  >
                    {AUDIT_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Live Purity-Based Valuation Comparison */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Purity Rate
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatINR(modalPreview.rate)}/g
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Purity Loan ({modalPreview.ltv}%)
                  </span>
                  <span className="font-mono font-bold text-emerald-700">
                    {formatINR(modalPreview.eligible)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Disbursed Prin
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatINR(modalPreview.principal)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Variance ({modalPreview.actualLtv}% LTV)
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      modalPreview.variance < 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatSignedINR(modalPreview.variance)}
                  </span>
                </div>
              </div>

              {(modalPreview.purityChanged || modalPreview.overLoan) && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-semibold text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    {modalPreview.purityChanged
                      ? `Purity mismatch detected (${editingPledge.recordedPurity} → ${auditedPurity}). `
                      : ''}
                    {modalPreview.overLoan
                      ? `Disbursed principal exceeds purity-based ${modalPreview.ltv}% LTV valuation.`
                      : ''}
                  </span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Audit Remarks
                </label>
                <textarea
                  rows="2"
                  value={auditRemarks}
                  onChange={(e) => setAuditRemarks(e.target.value)}
                  placeholder="Enter touchstone / XRF purity observations or vault notes..."
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingPledge(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAudit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1E3D] hover:bg-[#132E5B] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{savingAudit ? 'Saving...' : 'Save Audit Verification'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
