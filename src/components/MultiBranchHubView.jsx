import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ArrowLeftRight,
  Package,
  Banknote,
  Landmark,
  Scale,
  AlertTriangle,
  Plus,
  CheckCircle2,
  XCircle,
  Truck,
  RefreshCw,
  X,
  TrendingUp
} from 'lucide-react';
import api from '../services/api';

export default function MultiBranchHubView({
  initialTab = 'owner_dashboard',
  onRefreshGlobal = null
}) {
  const [activeTab, setActiveTab] = useState(
    initialTab === 'inter_branch_transfers' ? 'inter_branch_transfers' : 'owner_dashboard'
  );
  const [ownerData, setOwnerData] = useState(null);
  const [transferData, setTransferData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create Transfer Form State
  const [transferType, setTransferType] = useState('gold_packet');
  const [fromBranchId, setFromBranchId] = useState('1');
  const [toBranchId, setToBranchId] = useState('2');
  const [selectedPledgeId, setSelectedPledgeId] = useState('');
  const [cashAmount, setCashAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('cash');
  const [courierName, setCourierName] = useState('');
  const [sealNo, setSealNo] = useState('');
  const [targetVault, setTargetVault] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setActiveTab(initialTab === 'inter_branch_transfers' ? 'inter_branch_transfers' : 'owner_dashboard');
  }, [initialTab]);

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [ownerRes, trfRes] = await Promise.all([
        api.getOwnerBranchOverview(),
        api.getBranchTransfers()
      ]);
      setOwnerData(ownerRes);
      setTransferData(trfRes);
      if (trfRes?.branches?.length >= 2) {
        setFromBranchId((prev) => prev || String(trfRes.branches[0].id));
        setToBranchId((prev) => (prev && prev !== String(trfRes.branches[0].id) ? prev : String(trfRes.branches[1].id)));
      }
    } catch (err) {
      setError(err?.message || 'Failed to load multi-branch analytics & transfers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const eligibleForSource = useMemo(() => {
    const packets = transferData?.eligiblePackets || [];
    const filtered = packets.filter((p) => String(p.location_id) === String(fromBranchId));
    return filtered.length > 0 ? filtered : packets;
  }, [transferData, fromBranchId]);

  const filteredTransfers = useMemo(() => {
    const list = transferData?.transfers || [];
    if (statusFilter === 'all') return list;
    return list.filter((t) => t.status === statusFilter);
  }, [transferData, statusFilter]);

  const handleCreateTransfer = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const payload = {
        transfer_type: transferType,
        from_branch_id: Number(fromBranchId),
        to_branch_id: Number(toBranchId),
        pledge_id: transferType === 'gold_packet' ? Number(selectedPledgeId) : null,
        amount: transferType === 'cash' ? Number(cashAmount) : 0,
        payment_mode: paymentMode,
        courier_name: courierName,
        seal_no: sealNo,
        target_vault_location: targetVault,
        remarks
      };
      const res = await api.createBranchTransfer(payload);
      setFeedback(res.message || 'Inter-branch transfer created.');
      setShowCreateModal(false);
      setSelectedPledgeId('');
      setCashAmount('');
      setCourierName('');
      setSealNo('');
      setTargetVault('');
      setRemarks('');
      await loadAll();
      if (onRefreshGlobal) onRefreshGlobal();
    } catch (err) {
      setError(err?.message || 'Failed to create transfer voucher.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusAction = async (transferId, nextStatus) => {
    setError('');
    setFeedback('');
    try {
      const res = await api.updateBranchTransferStatus(transferId, { status: nextStatus });
      setFeedback(res.message || `Transfer updated to ${nextStatus}.`);
      await loadAll();
      if (onRefreshGlobal) onRefreshGlobal();
    } catch (err) {
      setError(err?.message || 'Failed to update transfer status.');
    }
  };

  const c = ownerData?.consolidated || {};
  const branches = ownerData?.branches || [];

  return (
    <div className="space-y-6">
      {/* Page Header & Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Building2 className="w-6 h-6 text-indigo-600" />
            Multi-Branch Owner Hub &amp; Transfers
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Consolidated stock, loans, liquidity across all branches and inter-branch gold packet &amp; cash transfers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setActiveTab('owner_dashboard')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
                activeTab === 'owner_dashboard'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Owner Consolidated Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inter_branch_transfers')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 ${
                activeTab === 'inter_branch_transfers'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4" />
              Inter-Branch Transfers
              {Number(c.inTransitTransfersCount || 0) > 0 && (
                <span className="ml-1 px-1.5 py-0.5 text-[11px] rounded bg-amber-400 text-slate-950 font-extrabold tabular-nums">
                  {c.inTransitTransfersCount}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold shadow-sm flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Branch Transfer
          </button>

          <button
            type="button"
            onClick={loadAll}
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
            title="Refresh multi-branch data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between gap-3">
          <span className="font-medium">{error}</span>
          <button type="button" onClick={() => setError('')} className="text-rose-600 hover:text-rose-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {feedback && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between gap-3">
          <span className="font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback('')} className="text-emerald-700 hover:text-emerald-950">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: CONSOLIDATED OWNER DASHBOARD */}
      {activeTab === 'owner_dashboard' && (
        <div className="space-y-6">
          {/* Vibrant Multi-Colour KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl p-5 bg-gradient-to-br from-indigo-600 to-blue-700 text-white shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-100">Combined Loan Book</span>
                <TrendingUp className="w-5 h-5 text-indigo-200" />
              </div>
              <div className="text-2xl font-extrabold mt-2 tabular-nums">
                ₹{Number(c.totalActivePrincipal || 0).toLocaleString('en-IN')}
              </div>
              <div className="text-xs text-indigo-100 mt-1.5 tabular-nums">
                {c.totalActiveLoans || 0} Active Loans across {c.totalBranches || 0} Branches
              </div>
            </div>

            <div className="rounded-2xl p-5 bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-100">Total Gold Stock</span>
                <Scale className="w-5 h-5 text-amber-100" />
              </div>
              <div className="text-2xl font-extrabold mt-2 tabular-nums">
                {Number(c.totalGoldGrams || 0).toFixed(2)} g
              </div>
              <div className="text-xs text-amber-100 mt-1.5 tabular-nums">
                Vault: {Number(c.totalGoldVaultGrams || 0).toFixed(1)}g · Bank: {Number(c.totalGoldBankGrams || 0).toFixed(1)}g
              </div>
            </div>

            <div className="rounded-2xl p-5 bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-100">Combined Cash Balance</span>
                <Banknote className="w-5 h-5 text-emerald-100" />
              </div>
              <div className="text-2xl font-extrabold mt-2 tabular-nums">
                ₹{Number(c.totalCashBalance || 0).toLocaleString('en-IN')}
              </div>
              <div className="text-xs text-emerald-100 mt-1.5 tabular-nums">
                Collections: ₹{Number(c.totalCollections || 0).toLocaleString('en-IN')}
              </div>
            </div>

            <div className="rounded-2xl p-5 bg-gradient-to-br from-purple-600 to-fuchsia-700 text-white shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-purple-100">Combined Bank / UPI</span>
                <Landmark className="w-5 h-5 text-purple-100" />
              </div>
              <div className="text-2xl font-extrabold mt-2 tabular-nums">
                ₹{Number(c.totalBankBalance || 0).toLocaleString('en-IN')}
              </div>
              <div className="text-xs text-purple-100 mt-1.5 tabular-nums">
                In-Transit Transfers: {c.inTransitTransfersCount || 0} · Overdue: {c.totalOverdueCount || 0}
              </div>
            </div>
          </div>

          {/* Branch-by-Branch Performance Comparison Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Branch-by-Branch Performance &amp; Stock Breakdown</h2>
                <p className="text-xs text-slate-500">Live comparison of gold inventory, active principal, LTV exposure, and cash/bank reserves</p>
              </div>
              <div className="text-xs font-semibold text-slate-600 tabular-nums">
                Total Market Gold Value: <strong className="text-slate-900">₹{Number(c.totalLiveGoldValuation || 0).toLocaleString('en-IN')}</strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3.5 px-4 text-left font-bold">Branch</th>
                    <th className="py-3.5 px-4 text-right font-bold">Active Loans</th>
                    <th className="py-3.5 px-4 text-right font-bold">Gold Stock (g)</th>
                    <th className="py-3.5 px-4 text-right font-bold">Loan Principal</th>
                    <th className="py-3.5 px-4 text-right font-bold">Avg LTV</th>
                    <th className="py-3.5 px-4 text-right font-bold">Cash in Safe</th>
                    <th className="py-3.5 px-4 text-right font-bold">Bank / UPI</th>
                    <th className="py-3.5 px-4 text-right font-bold">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {branches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{b.location_name}</div>
                        <div className="text-xs text-slate-500">{b.location_code} · {b.manager}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="font-bold text-slate-900">{b.activeLoansCount}</div>
                        <div className="text-xs text-slate-500">{b.vaultPacketsCount} vault · {b.repledgedPacketsCount} bank</div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="font-bold text-amber-800">{b.totalGoldGrams.toFixed(2)} g</div>
                        <div className="text-xs text-slate-500">Vault {b.goldVaultGrams.toFixed(1)}g</div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-slate-900">
                        ₹{b.activePrincipal.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <span className={`font-bold ${b.avgLtv > 75 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {b.avgLtv}%
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-emerald-700">
                        ₹{b.cashBalance.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-indigo-700">
                        ₹{b.bankBalance.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {b.overdueCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                            <AlertTriangle className="w-3 h-3" /> {b.overdueCount}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-slate-400">0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {branches.length === 0 && !loading && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-500">
                        No active branches found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INTER-BRANCH TRANSFERS */}
      {activeTab === 'inter_branch_transfers' && (
        <div className="space-y-5">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-white border border-slate-200">
              <div className="text-xs font-semibold text-slate-500 uppercase">In-Transit Vouchers</div>
              <div className="text-2xl font-extrabold text-amber-600 tabular-nums mt-1">
                {transferData?.summary?.inTransitCount || 0}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white border border-slate-200">
              <div className="text-xs font-semibold text-slate-500 uppercase">Gold In-Transit</div>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                {Number(transferData?.summary?.inTransitGoldGrams || 0).toFixed(2)} g
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white border border-slate-200">
              <div className="text-xs font-semibold text-slate-500 uppercase">Cash In-Transit</div>
              <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
                ₹{Number(transferData?.summary?.inTransitCash || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white border border-slate-200">
              <div className="text-xs font-semibold text-slate-500 uppercase">Completed Transfers</div>
              <div className="text-2xl font-extrabold text-indigo-700 tabular-nums mt-1">
                {transferData?.summary?.receivedCount || 0}
              </div>
            </div>
          </div>

          {/* Filter Bar & Vouchers Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">Inter-Branch Transfer Vouchers</h2>
              <div className="flex items-center gap-1.5">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'in_transit', label: 'In Transit' },
                  { id: 'received', label: 'Received' },
                  { id: 'cancelled', label: 'Cancelled' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      statusFilter === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4 text-left font-bold">Transfer No &amp; Date</th>
                    <th className="py-3 px-4 text-left font-bold">Type &amp; Details</th>
                    <th className="py-3 px-4 text-left font-bold">Route (From → To)</th>
                    <th className="py-3 px-4 text-right font-bold">Value / Weight</th>
                    <th className="py-3 px-4 text-left font-bold">Custodian / Seal</th>
                    <th className="py-3 px-4 text-center font-bold">Status</th>
                    <th className="py-3 px-4 text-right font-bold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransfers.map((trf) => (
                    <tr key={trf.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{trf.transfer_no}</div>
                        <div className="text-xs text-slate-500 tabular-nums">{trf.transfer_date}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        {trf.transfer_type === 'gold_packet' ? (
                          <div>
                            <div className="font-bold text-amber-800 flex items-center gap-1.5">
                              <Package className="w-4 h-4" /> Gold Packet · {trf.pledge_no}
                            </div>
                            <div className="text-xs text-slate-500">{trf.customer_name}</div>
                          </div>
                        ) : (
                          <div>
                            <div className="font-bold text-emerald-800 flex items-center gap-1.5">
                              <Banknote className="w-4 h-4" /> Cash / Fund Transfer ({String(trf.payment_mode || 'cash').toUpperCase()})
                            </div>
                            <div className="text-xs text-slate-500 truncate max-w-[220px]">{trf.remarks}</div>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-xs font-semibold text-slate-800">
                          {trf.from_branch_name}
                        </div>
                        <div className="text-xs text-indigo-700 font-bold">
                          → {trf.to_branch_name}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums">
                        {trf.transfer_type === 'gold_packet' ? (
                          <div>
                            <div className="font-bold text-slate-900">{Number(trf.gold_net_weight || 0).toFixed(2)} g</div>
                            <div className="text-xs text-slate-500">Loan ₹{Number(trf.amount || 0).toLocaleString('en-IN')}</div>
                          </div>
                        ) : (
                          <div className="font-extrabold text-emerald-700">
                            ₹{Number(trf.amount || 0).toLocaleString('en-IN')}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <div className="font-semibold text-slate-800">{trf.courier_name || '-'}</div>
                        {trf.seal_no && <div className="font-mono text-slate-500">{trf.seal_no}</div>}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {trf.status === 'in_transit' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <Truck className="w-3.5 h-3.5" /> In Transit
                          </span>
                        )}
                        {trf.status === 'received' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Received
                          </span>
                        )}
                        {trf.status === 'cancelled' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            <XCircle className="w-3.5 h-3.5" /> Cancelled
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {trf.status === 'in_transit' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStatusAction(trf.id, 'received')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                            >
                              Mark Received
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStatusAction(trf.id, 'cancelled')}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {trf.received_by ? `By ${trf.received_by}` : trf.cancelled_by ? `By ${trf.cancelled_by}` : 'Completed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredTransfers.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        No inter-branch transfers match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CREATE TRANSFER MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <ArrowLeftRight className="w-5 h-5 text-indigo-600" />
                Create Inter-Branch Transfer Voucher
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTransfer} className="p-6 space-y-4">
              {/* Transfer Type Toggle */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTransferType('gold_packet')}
                  className={`p-3 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                    transferType === 'gold_packet'
                      ? 'bg-amber-50 border-amber-500 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Package className="w-4 h-4" /> Gold Packet Transfer
                </button>
                <button
                  type="button"
                  onClick={() => setTransferType('cash')}
                  className={`p-3 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                    transferType === 'cash'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Banknote className="w-4 h-4" /> Cash / Fund Transfer
                </button>
              </div>

              {/* From & To Branch */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">From Branch (Source)</label>
                  <select
                    value={fromBranchId}
                    onChange={(e) => setFromBranchId(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold bg-white"
                  >
                    {(transferData?.branches || []).map((b) => (
                      <option key={b.id} value={b.id}>{b.location_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">To Branch (Destination)</label>
                  <select
                    value={toBranchId}
                    onChange={(e) => setToBranchId(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold bg-white"
                  >
                    {(transferData?.branches || []).map((b) => (
                      <option key={b.id} value={b.id}>{b.location_name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {transferType === 'gold_packet' ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Select Active Vault Gold Packet</label>
                    <select
                      value={selectedPledgeId}
                      onChange={(e) => setSelectedPledgeId(e.target.value)}
                      required
                      className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold bg-white"
                    >
                      <option value="">-- Choose Gold Packet --</option>
                      {eligibleForSource.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.pledge_no} · {p.customer_name} · {p.net_weight}g ({p.branch_name})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Security Seal No.</label>
                      <input
                        type="text"
                        value={sealNo}
                        onChange={(e) => setSealNo(e.target.value)}
                        placeholder="SEAL-2026-009"
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Target Vault Locker</label>
                      <input
                        type="text"
                        value={targetVault}
                        onChange={(e) => setTargetVault(e.target.value)}
                        placeholder="Vault-B / Shelf-1"
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Transfer Amount (₹)</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={cashAmount}
                      onChange={(e) => setCashAmount(e.target.value)}
                      placeholder="150000"
                      className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Mode</label>
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold bg-white"
                    >
                      <option value="cash">Cash (Physical Vault)</option>
                      <option value="bank">Bank Transfer</option>
                      <option value="upi">UPI Transfer</option>
                      <option value="card">Card</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Custodian / Staff Name</label>
                  <input
                    type="text"
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                    placeholder="Authorized Branch Staff"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Reason for inter-branch dispatch"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-bold"
                >
                  {saving ? 'Dispatching...' : 'Dispatch Inter-Branch Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
