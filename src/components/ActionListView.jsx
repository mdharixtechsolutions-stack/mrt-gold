import React, { useState } from 'react';
import {
  Zap,
  Search,
  Plus,
  CreditCard,
  TrendingUp,
  CheckCircle2,
  Coins,
  Building2,
  Eye,
  Edit3,
  Trash2,
  Clock,
  ArrowUpRight,
  ShieldCheck,
  RefreshCw,
  X,
  PhoneCall,
  Printer,
  BellRing,
  FileText,
  Receipt
} from 'lucide-react';
import ActionDropdown from './ActionDropdown.jsx';

export default function ActionListView({
  pledges = [],
  customers = [],
  onSelectPledge,
  onUpdatePledge,
  onOpenVoiceCall = null,
  onOpenTopUp = null,
  onOpenMarginCall = null,
  goldRates = null,
  voiceCallLogs = []
}) {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all', 'vault', 'repledged'
  const [editingPledge, setEditingPledge] = useState(null);
  const [editForm, setEditForm] = useState({
    vault_location: '',
    notes: '',
    interest_rate_monthly: 1.5
  });
  const [actionNotice, setActionNotice] = useState('');
  const [confirmVoidPledge, setConfirmVoidPledge] = useState(null);

  const showNotice = (msg) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice((prev) => (prev === msg ? '' : prev)), 4000);
  };

  const activePledges = pledges.filter(p => p.status === 'active' || p.status === 'repledged');

  const filtered = activePledges.filter(p => {
    if (filterStatus === 'vault' && p.status !== 'active') return false;
    if (filterStatus === 'repledged' && p.status !== 'repledged') return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      p.pledge_no?.toLowerCase().includes(q) ||
      p.customer_name?.toLowerCase().includes(q) ||
      p.customer_phone?.includes(q)
    );
  });

  const handleOpenEdit = (p) => {
    setEditingPledge(p);
    setEditForm({
      vault_location: p.vault_location || '',
      notes: p.notes || '',
      interest_rate_monthly: p.interest_rate_monthly || 1.5
    });
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editingPledge) return;
    if (onUpdatePledge) {
      onUpdatePledge(editingPledge.id, editForm);
    }
    showNotice(`Packet ${editingPledge.pledge_no} details updated.`);
    setEditingPledge(null);
  };

  const handleConfirmVoid = () => {
    if (!confirmVoidPledge) return;
    if (onUpdatePledge) {
      onUpdatePledge(confirmVoidPledge.id, { status: 'closed' });
    }
    showNotice(`Packet ${confirmVoidPledge.pledge_no} marked as closed.`);
    setConfirmVoidPledge(null);
  };

  return (
    <div className="space-y-6">
      {/* Standard Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              OPERATIONAL WORKFLOW
            </span>
            <span className="text-slate-500 text-xs">MRT Gold Action Desk</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            Action List (நடவடிக்கைப் பட்டியல்)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Fast over-the-counter desk operations: Loan Top-ups, partial payments, and full settlement releases.
          </p>
        </div>

        {/* Standard Top Create Button */}
        <button
          type="button"
          onClick={() => {
            if (filtered[0]) {
              onSelectPledge(filtered[0], 'repay');
            } else {
              showNotice('No active packets available for settlement.');
            }
          }}
          className="flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-all hover:scale-[1.01] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create Settlement / Receipt</span>
        </button>
      </div>

      {actionNotice && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
          <span>{actionNotice}</span>
          <button type="button" onClick={() => setActionNotice('')} className="text-emerald-700 hover:text-emerald-950 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {confirmVoidPledge && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
          <span>Confirm closing / voiding pawn packet <strong>{confirmVoidPledge.pledge_no}</strong> ({confirmVoidPledge.customer_name})?</span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setConfirmVoidPledge(null)} className="px-3 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-bold cursor-pointer">
              Cancel
            </button>
            <button type="button" onClick={handleConfirmVoid} className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer">
              Confirm Close
            </button>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by packet number, borrower name or mobile..."
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 text-xs">
          {['all', 'vault', 'repledged'].map(st => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-lg font-bold capitalize transition-all ${filterStatus === st
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              {st === 'all' ? 'All Active' : st === 'vault' ? 'In Shop Vault' : 'Bank Repledged'}
            </button>
          ))}
          <span className="text-slate-300">|</span>
          <span className="text-slate-500 font-mono">Packets: <strong>{filtered.length}</strong></span>
        </div>
      </div>

      {/* Standard List View Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                <th className="p-3">Packet No</th>
                <th className="p-3">Borrower Details</th>
                <th className="p-3">Gold Item / Net Wt</th>
                <th className="p-3 text-right">Principal Outstanding</th>
                <th className="p-3 text-right">Accrued Interest</th>
                <th className="p-3">Safe Location</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-center w-32">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500">
                    No active loan packets found matching search criteria.
                  </td>
                </tr>
              ) : (
                filtered.map(p => {
                  const isRepledged = p.status === 'repledged';
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3 font-mono font-bold text-amber-900 whitespace-nowrap">
                        {p.pledge_no}
                      </td>

                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">{p.customer_name}</span>
                        <span className="text-[11px] font-mono text-slate-500">{p.customer_phone}</span>
                      </td>

                      <td className="p-3">
                        <span className="text-slate-800 font-medium block truncate max-w-[180px]">{p.item_summary}</span>
                        <span className="font-mono text-amber-900 font-bold text-[11px]">
                          {Number(p.net_weight).toFixed(3)}g ({p.purity_karat || '22K'})
                        </span>
                      </td>

                      <td className="p-3 text-right font-mono font-bold text-slate-900">
                        ₹{Number(p.current_principal_balance).toLocaleString()}
                      </td>

                      <td className="p-3 text-right font-mono text-amber-800 font-bold">
                        +₹{p.accrued_interest?.toLocaleString() || 0}
                      </td>

                      <td className="p-3 text-slate-600 font-mono text-[11px]">
                        {p.vault_location || 'Vault-A'}
                      </td>

                      <td className="p-3">
                        {isRepledged ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            Bank Repledged
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            In Vault
                          </span>
                        )}
                      </td>

                      {/* Standardized Actions Column */}
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center">
                          <ActionDropdown
                            align="right"
                            actions={[
                              {
                                label: 'View Details',
                                icon: Eye,
                                onClick: () => onSelectPledge(p, 'view'),
                                title: 'View Full Loan & Pawn Details'
                              },
                              {
                                label: 'Pledge Print',
                                icon: Printer,
                                onClick: () => onSelectPledge(p, 'pledge_print'),
                                title: 'Print Dual-Copy Pledge Ticket & Contract'
                              },
                              {
                                label: 'Bill Receipt',
                                icon: Receipt,
                                onClick: () => onSelectPledge(p, 'bill_receipt'),
                                title: 'View & Print Dedicated Payment Bill Receipt'
                              },
                              {
                                label: 'Interest Notice',
                                icon: BellRing,
                                onClick: () => onSelectPledge(p, 'interest_notice'),
                                title: 'Generate & Print Statutory Interest Due Notice'
                              },
                              {
                                label: 'Auction Notice',
                                icon: FileText,
                                onClick: () => onSelectPledge(p, 'auction_notice'),
                                title: 'Generate & Print Statutory RPAD Auction Notice'
                              },
                              {
                                label: 'Repay / Settle',
                                icon: CreditCard,
                                variant: 'emerald',
                                onClick: () => onSelectPledge(p, 'repay'),
                                title: 'Repay / Settle Loan'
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
                                  due_amount: Number(p.current_principal_balance || 0) + Number(p.accrued_interest || 0),
                                  due_date: p.due_date,
                                  defaultReminderType: p.is_ltv_breach ? 'margin_call' : 'interest_due'
                                }),
                                title: 'Voice Call & Follow-up Reminder'
                              },
                              {
                                label: 'Edit Location',
                                icon: Edit3,
                                variant: 'amber',
                                onClick: () => handleOpenEdit(p),
                                title: 'Edit Terms / Location'
                              },
                              onOpenTopUp && {
                                label: 'Loan Top-Up',
                                icon: TrendingUp,
                                variant: 'amber',
                                onClick: () => onOpenTopUp(p),
                                title: 'Jewel Value-Based Loan Top-Up'
                              },
                              (onOpenMarginCall && (p.is_ltv_breach || (goldRates?.safeLtvThreshold && (p.live_ltv_percent || 0) > (goldRates?.safeLtvThreshold || 75)))) && {
                                label: 'Margin Call',
                                icon: ShieldCheck,
                                variant: 'danger',
                                onClick: () => onOpenMarginCall(p),
                                title: 'Margin Call Adjust & Restructure'
                              },
                              {
                                label: 'Void / Release',
                                icon: Trash2,
                                variant: 'danger',
                                onClick: () => setConfirmVoidPledge(p),
                                title: 'Void / Release Packet'
                              }
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Voice Call & Follow-up Logs Panel */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
            <PhoneCall className="w-4 h-4 text-indigo-600" />
            <span>Recent Voice Calls &amp; Follow-up Remarks</span>
          </h3>
          <span className="text-xs font-mono text-slate-500">
            {voiceCallLogs.length} Logged
          </span>
        </div>

        {voiceCallLogs.length === 0 ? (
          <p className="text-xs text-slate-500 py-3 text-center">
            No voice calls logged yet. Use the indigo phone icon next to any packet above to place a call or send an IVR reminder.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {voiceCallLogs.slice(0, 6).map((call) => (
              <div
                key={call.id}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900">{call.customer_name}</span>
                    <span className="text-[11px] font-mono text-amber-900 ml-2">{call.pledge_no}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${call.call_status === 'Answered'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}>
                    {call.call_status}
                  </span>
                </div>
                {call.staff_remarks && (
                  <p className="text-slate-700">{call.staff_remarks}</p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
                  <span>
                    {call.promise_to_pay_date ? `Promise: ${call.promise_to_pay_date}` : call.call_type}
                  </span>
                  <span>
                    {call.next_followup_at ? `Next: ${call.next_followup_at.replace('T', ' ')}` : call.staff_name}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* EDIT PLEDGE MODAL */}
      {editingPledge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">
                Edit Packet {editingPledge.pledge_no}
              </h3>
              <button onClick={() => setEditingPledge(null)} className="text-slate-400 hover:text-slate-700 p-1">✕</button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Safe Vault Locker Assignment</label>
                <input
                  type="text"
                  value={editForm.vault_location}
                  onChange={(e) => setEditForm({ ...editForm, vault_location: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Monthly Interest Rate (%)</label>
                <input
                  type="number"
                  step="0.05"
                  value={editForm.interest_rate_monthly}
                  onChange={(e) => setEditForm({ ...editForm, interest_rate_monthly: Number(e.target.value) })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Desk Remarks / Notes</label>
                <textarea
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setEditingPledge(null)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
