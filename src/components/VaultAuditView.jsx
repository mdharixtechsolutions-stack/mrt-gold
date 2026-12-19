import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  ScanLine,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Plus,
  RotateCcw,
  Save,
  Download,
  Printer,
  RefreshCw,
  Scale,
  Package,
  X,
  Search
} from 'lucide-react';
import { api } from '../services/api.js';
import { exportToExcelCSV } from '../utils/exportUtils.js';

export default function VaultAuditView({ onRefreshData }) {
  const [data, setData] = useState({ lockers: [], packets: [], summary: {}, history: [] });
  const [loading, setLoading] = useState(true);
  const [selectedLocker, setSelectedLocker] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'verified' | 'missing' | 'unverified'
  const [searchTerm, setSearchTerm] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [auditRemarks, setAuditRemarks] = useState('');
  const [banner, setBanner] = useState({ type: '', text: '' });

  // Add Locker modal state
  const [showLockerModal, setShowLockerModal] = useState(false);
  const [lockerForm, setLockerForm] = useState({
    locker_code: '',
    zone: 'Strongroom A',
    custodian: '',
    capacity_grams: 500,
    security_grade: 'Godrej Defender Plus'
  });
  const [submitting, setSubmitting] = useState(false);

  const showBanner = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner((prev) => (prev.text === text ? { type: '', text: '' } : prev)), 4500);
  };

  const loadVaultData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getVaultAudit();
      if (res) setData(res);
    } catch (err) {
      showBanner('error', err.message || 'Unable to load vault locker inventory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVaultData();
  }, [loadVaultData]);

  const handleScanSubmit = async (e) => {
    e.preventDefault();
    const code = scanInput.trim();
    if (!code) return;
    try {
      const res = await api.toggleVaultAuditPacket({ barcode: code, status: 'verified' });
      setScanInput('');
      showBanner('success', res.message || `Packet ${code} verified & matched!`);
      await loadVaultData();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || `No active vault packet matched "${code}".`);
    }
  };

  const handleTogglePacket = async (packetId, status) => {
    try {
      const res = await api.toggleVaultAuditPacket({ pledge_id: packetId, status });
      showBanner('success', res.message);
      await loadVaultData();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to update packet status.');
    }
  };

  const handleReassignLocker = async (packetId, newLocker) => {
    try {
      const res = await api.assignPacketLocker({ pledge_id: packetId, vault_location: newLocker });
      showBanner('success', res.message);
      await loadVaultData();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to reassign locker.');
    }
  };

  const handleCreateLocker = async (e) => {
    e.preventDefault();
    if (!lockerForm.locker_code.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.createVaultLocker(lockerForm);
      showBanner('success', res.message);
      setShowLockerModal(false);
      setLockerForm({
        locker_code: '',
        zone: 'Strongroom A',
        custodian: '',
        capacity_grams: 500,
        security_grade: 'Godrej Defender Plus'
      });
      await loadVaultData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to add vault locker.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalizeAudit = async () => {
    setSubmitting(true);
    try {
      const res = await api.completeVaultAudit({ remarks: auditRemarks });
      showBanner('success', res.message);
      setAuditRemarks('');
      await loadVaultData();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to save audit log.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAudit = async () => {
    try {
      const res = await api.resetVaultAudit();
      showBanner('success', res.message);
      await loadVaultData();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to reset audit checklist.');
    }
  };

  const filteredPackets = (data.packets || []).filter((p) => {
    if (selectedLocker !== 'ALL' && p.vault_location !== selectedLocker) return false;
    if (statusFilter !== 'all' && p.audit_status !== statusFilter) return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      p.pledge_no?.toLowerCase().includes(q) ||
      p.packet_barcode?.toLowerCase().includes(q) ||
      p.customer_name?.toLowerCase().includes(q) ||
      p.vault_location?.toLowerCase().includes(q) ||
      p.item_summary?.toLowerCase().includes(q)
    );
  });

  const handleExportAuditCsv = () => {
    exportToExcelCSV(
      'MRT Gold_vault_physical_audit',
      ['Packet No', 'Barcode', 'Locker / Safe', 'Borrower', 'Ornaments', 'Purity', 'Net Wt (g)', 'Principal (INR)', 'Audit Status', 'Verified By'],
      filteredPackets.map((p) => [
        p.pledge_no,
        p.packet_barcode,
        p.vault_location,
        p.customer_name,
        p.item_summary,
        p.purity_karat,
        Number(p.net_weight || 0).toFixed(3),
        Number(p.current_principal_balance || 0),
        String(p.audit_status || 'unverified').toUpperCase(),
        p.audited_by || ''
      ])
    );
  };

  const summary = data.summary || {
    total_packets: 0,
    matched_count: 0,
    missing_count: 0,
    unverified_count: 0,
    total_net_grams: 0,
    verified_net_grams: 0
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            Strongroom Custody &amp; Physical Verification
          </span>
          <h2 className="text-xl font-black text-slate-900 tracking-tight mt-0.5 flex items-center gap-2">
            <Lock className="w-5 h-5 text-amber-600" />
            <span>Vault Locker Register &amp; Physical Audit Checklist</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Track packet counts and net gold weight per safe locker, scan barcodes during physical verification, and spot missing or unverified packets instantly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLockerModal(true)}
            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Safe Locker</span>
          </button>
          <button
            type="button"
            onClick={handleExportAuditCsv}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Checklist</span>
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

      {/* Live Audit Progress KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase">Total Vault Packets</span>
          <p className="text-2xl font-black font-mono tabular-nums text-slate-900 mt-1">{summary.total_packets}</p>
          <span className="text-xs font-mono text-amber-800 font-semibold">{Number(summary.total_net_grams || 0).toFixed(3)}g Net Gold</span>
        </div>
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] font-bold text-emerald-800 uppercase flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Matched / Verified
          </span>
          <p className="text-2xl font-black font-mono tabular-nums text-emerald-900 mt-1">{summary.matched_count}</p>
          <span className="text-xs font-mono text-emerald-700 font-semibold">{Number(summary.verified_net_grams || 0).toFixed(3)}g Verified</span>
        </div>
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] font-bold text-amber-800 uppercase flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5" />
            Unverified Pending
          </span>
          <p className="text-2xl font-black font-mono tabular-nums text-amber-900 mt-1">{summary.unverified_count}</p>
          <span className="text-xs text-amber-800 font-medium">Awaiting scan / tick</span>
        </div>
        <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] font-bold text-rose-800 uppercase flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            Missing / Discrepancy
          </span>
          <p className="text-2xl font-black font-mono tabular-nums text-rose-900 mt-1">{summary.missing_count}</p>
          <span className="text-xs text-rose-700 font-medium">
            {summary.missing_count > 0 ? 'Immediate investigation needed' : 'Zero discrepancies flagged'}
          </span>
        </div>
      </div>

      {/* Locker Allocation Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-600" />
              <span>Safe / Locker Assignments &amp; Gold Weight Capacity</span>
            </h3>
            <p className="text-xs text-slate-500">Click any locker to filter its packets in the audit checklist below.</p>
          </div>
          {selectedLocker !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedLocker('ALL')}
              className="text-xs font-bold text-amber-700 hover:text-amber-900 cursor-pointer"
            >
              Show All Lockers ({data.lockers?.length || 0})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {(data.lockers || []).map((lk) => {
            const pct = Math.min(100, Math.round((Number(lk.total_net_weight || 0) / Number(lk.capacity_grams || 500)) * 100));
            const isSelected = selectedLocker === lk.locker_code;
            return (
              <button
                key={lk.locker_code}
                type="button"
                onClick={() => setSelectedLocker(isSelected ? 'ALL' : lk.locker_code)}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-200'
                    : 'bg-slate-50/70 border-slate-200 hover:border-amber-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-mono text-xs font-extrabold text-slate-900 truncate">{lk.locker_code}</span>
                  <span className="text-[10px] font-bold text-amber-800 font-mono shrink-0">{lk.packet_count} pkt</span>
                </div>
                <p className="text-[11px] text-slate-500 truncate">{lk.zone} · {lk.custodian}</p>
                <div className="mt-2.5 flex items-baseline justify-between font-mono tabular-nums">
                  <span className="text-sm font-black text-slate-900">{Number(lk.total_net_weight || 0).toFixed(2)}g</span>
                  <span className="text-[10px] text-slate-500">/ {lk.capacity_grams}g</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 mt-1.5 overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full ${pct > 85 ? 'bg-rose-500' : pct > 60 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] font-semibold">
                  <span className="text-emerald-700">{lk.matched_count} ok</span>
                  <span className="text-amber-700">{lk.unverified_count} pend</span>
                  {lk.missing_count > 0 && <span className="text-rose-700 font-bold">{lk.missing_count} miss</span>}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Barcode / Packet Quick-Scan Bar + Checklist Table */}
      <div
        id="MRT Gold-register-print"
        className="MRT Gold-register-print bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 print:border-none print:shadow-none"
      >
        <div className="print:hidden flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <form onSubmit={handleScanSubmit} className="flex flex-1 max-w-lg items-center gap-2">
            <div className="relative flex-1">
              <ScanLine className="w-4 h-4 text-amber-600 absolute left-3 top-2.5" />
              <input
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Scan packet barcode or type Pledge No (e.g. PKT-2026-0041) & press Enter..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-amber-300 bg-amber-50/40 text-xs font-mono text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              Verify Scan
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter packets..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:border-amber-500 focus:outline-none w-40"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-[11px]">
              {[
                { id: 'all', label: 'All' },
                { id: 'verified', label: 'Matched' },
                { id: 'unverified', label: 'Unverified' },
                { id: 'missing', label: 'Missing' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                    statusFilter === tab.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleResetAudit}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Audit</span>
            </button>
          </div>
        </div>

        {/* Physical Audit Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                <th className="p-3">Packet &amp; Barcode</th>
                <th className="p-3">Borrower</th>
                <th className="p-3">Assigned Locker</th>
                <th className="p-3 text-right">Net Gold Wt</th>
                <th className="p-3 text-center">Audit Status</th>
                <th className="p-3 text-right print:hidden">Verify Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-600" />
                    Loading vault custody register...
                  </td>
                </tr>
              ) : filteredPackets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    No active vault packets match the current locker/audit filter.
                  </td>
                </tr>
              ) : (
                filteredPackets.map((pkt) => (
                  <tr
                    key={pkt.id}
                    className={`transition-colors ${
                      pkt.audit_status === 'verified'
                        ? 'bg-emerald-50/40'
                        : pkt.audit_status === 'missing'
                          ? 'bg-rose-50/50'
                          : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="p-3">
                      <span className="font-mono font-bold text-amber-900 block">{pkt.pledge_no}</span>
                      <span className="font-mono text-[10px] text-slate-500">{pkt.packet_barcode}</span>
                    </td>
                    <td className="p-3">
                      <span className="font-bold text-slate-900 block">{pkt.customer_name}</span>
                      <span className="text-[11px] text-slate-500 truncate max-w-[200px] block">{pkt.item_summary}</span>
                    </td>
                    <td className="p-3">
                      <select
                        value={pkt.vault_location}
                        onChange={(e) => handleReassignLocker(pkt.id, e.target.value)}
                        className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-mono font-semibold text-slate-800 focus:border-amber-500 focus:outline-none"
                      >
                        {(data.lockers || []).map((lk) => (
                          <option key={lk.locker_code} value={lk.locker_code}>
                            {lk.locker_code}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums">
                      <span className="font-bold text-slate-900 block">{Number(pkt.net_weight || 0).toFixed(3)}g</span>
                      <span className="text-[10px] text-slate-500">{pkt.purity_karat}</span>
                    </td>
                    <td className="p-3 text-center">
                      {pkt.audit_status === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-800 font-bold text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Matched</span>
                        </span>
                      ) : pkt.audit_status === 'missing' ? (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-bold text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                          <span>Missing</span>
                        </span>
                      ) : (
                        <span className="text-slate-500 font-semibold text-[11px]">Unverified</span>
                      )}
                    </td>
                    <td className="p-3 text-right print:hidden whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleTogglePacket(pkt.id, pkt.audit_status === 'verified' ? 'unverified' : 'verified')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                            pkt.audit_status === 'verified'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                          }`}
                        >
                          {pkt.audit_status === 'verified' ? 'Verified' : 'Mark Matched'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePacket(pkt.id, pkt.audit_status === 'missing' ? 'unverified' : 'missing')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                            pkt.audit_status === 'missing'
                              ? 'bg-rose-600 text-white'
                              : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                          }`}
                        >
                          Missing
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Finalize Audit Bar */}
        <div className="print:hidden pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <input
            type="text"
            value={auditRemarks}
            onChange={(e) => setAuditRemarks(e.target.value)}
            placeholder="Audit remarks (e.g. Monthly strongroom inspection verified by Branch Manager)..."
            className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={submitting}
            onClick={handleFinalizeAudit}
            className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Log Physical Audit Snapshot</span>
          </button>
        </div>
      </div>

      {/* Audit History Log */}
      {(data.history || []).length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Scale className="w-4 h-4 text-amber-600" />
            <span>Physical Audit Sign-Off History</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[11px]">
                  <th className="p-2.5">Audit Code</th>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">Auditor</th>
                  <th className="p-2.5 text-center">Matched / Total</th>
                  <th className="p-2.5 text-center">Missing</th>
                  <th className="p-2.5 text-right">Verified Net Wt</th>
                  <th className="p-2.5">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.history.map((h) => (
                  <tr key={h.id}>
                    <td className="p-2.5 font-mono font-bold text-amber-900">{h.audit_code}</td>
                    <td className="p-2.5 font-mono text-slate-700">{h.audit_date}</td>
                    <td className="p-2.5 font-semibold text-slate-900">{h.auditor_name}</td>
                    <td className="p-2.5 text-center font-mono font-bold text-emerald-700">
                      {h.matched_count} / {h.total_packets}
                    </td>
                    <td className={`p-2.5 text-center font-mono font-bold ${h.missing_count > 0 ? 'text-rose-700' : 'text-slate-500'}`}>
                      {h.missing_count}
                    </td>
                    <td className="p-2.5 text-right font-mono font-bold text-slate-900">{Number(h.verified_net_grams || 0).toFixed(3)}g</td>
                    <td className="p-2.5 text-slate-600">{h.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Safe Locker Modal */}
      {showLockerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">Register New Safe / Locker</h3>
              <button type="button" onClick={() => setShowLockerModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLocker} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Locker Code / Shelf Name *</label>
                <input
                  type="text"
                  required
                  value={lockerForm.locker_code}
                  onChange={(e) => setLockerForm({ ...lockerForm, locker_code: e.target.value })}
                  placeholder="e.g. Vault-C / Shelf-1"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-mono focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Strongroom Zone</label>
                  <input
                    type="text"
                    value={lockerForm.zone}
                    onChange={(e) => setLockerForm({ ...lockerForm, zone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Capacity (Grams)</label>
                  <input
                    type="number"
                    min="50"
                    value={lockerForm.capacity_grams}
                    onChange={(e) => setLockerForm({ ...lockerForm, capacity_grams: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Custodian / In-Charge</label>
                <input
                  type="text"
                  value={lockerForm.custodian}
                  onChange={(e) => setLockerForm({ ...lockerForm, custodian: e.target.value })}
                  placeholder="Staff custodian name"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowLockerModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                >
                  Add Locker
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
