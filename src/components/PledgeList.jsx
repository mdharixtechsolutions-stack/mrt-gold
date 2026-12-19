import React, { useState, useMemo, useEffect } from 'react';
import {
  Coins,
  Search,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Eye,
  CreditCard,
  Plus,
  Barcode,
  Edit3,
  Trash2,
  AlertCircle,
  X,
  Calculator,
  PackageOpen,
  QrCode,
  TrendingUp,
  ShieldCheck,
  FileSpreadsheet,
  Printer
} from 'lucide-react';
import { api } from '../services/api.js';
import DateExportToolbar from './DateExportToolbar.jsx';
import WhatsAppShareButton from './WhatsAppShareButton.jsx';
import ActionDropdown from './ActionDropdown.jsx';
import RowActionsMenu from './RowActionsMenu.jsx';
import DataImportModal from './DataImportModal.jsx';
import {
  buildPledgeReceiptMessage,
  buildRenewalReceiptMessage,
  buildDueReminderMessage
} from '../utils/whatsappUtils.js';
import {
  isWithinDateRange,
  formatDateRangeLabel,
  exportToExcelCSV,
  exportToPDF
} from '../utils/exportUtils.js';
import { canDo } from '../utils/permissions.js';

export default function PledgeList({
  pledges = [],
  authUser = null,
  onSelectPledge,
  onEditPledge = null,
  onOpenNewPledge,
  onOpenCalculator,
  onOpenPartRelease,
  onOpenQrStatus,
  onOpenScanner,
  onRefreshData,
  onOpenTopUp = null,
  onOpenMarginCall = null,
  goldRates = null,
  initialStatusFilter = 'all',
  companyProfile = {}
}) {
  const canCreatePledge = canDo(authUser, 'pledge', 'create');
  const canEditPledge = canDo(authUser, 'pledge', 'edit');
  const canDeletePledge = canDo(authUser, 'pledge', 'delete');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter || 'all');
  const [showImportModal, setShowImportModal] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusBanner, setStatusBanner] = useState(null);
  const [confirmVoidPledge, setConfirmVoidPledge] = useState(null);

  useEffect(() => {
    if (initialStatusFilter) {
      setStatusFilter(initialStatusFilter);
    }
  }, [initialStatusFilter]);

  const filteredPledges = useMemo(() => {
    return pledges.filter((p) => {
      // Date Range Filter (Disbursement Date)
      if (!isWithinDateRange(p.disbursement_date || p.created_at, fromDate, toDate)) {
        return false;
      }

      // Status Filter
      if (statusFilter !== 'all') {
        if (statusFilter === 'overdue') {
          const isPastDue = new Date(p.due_date) < new Date() && p.status !== 'closed';
          if (!isPastDue) return false;
        } else if (p.status !== statusFilter) {
          return false;
        }
      }

      // Search Filter
      if (!search) return true;
      const q = search.toLowerCase();
      return (
        p.pledge_no?.toLowerCase().includes(q) ||
        p.packet_barcode?.toLowerCase().includes(q) ||
        p.customer_name?.toLowerCase().includes(q) ||
        p.customer_code?.toLowerCase().includes(q) ||
        p.customer_phone?.includes(q) ||
        p.item_summary?.toLowerCase().includes(q) ||
        p.vault_location?.toLowerCase().includes(q)
      );
    });
  }, [pledges, fromDate, toDate, statusFilter, search]);

  const handleOpenEdit = (p) => {
    if (typeof onEditPledge === 'function') {
      onEditPledge(p);
    }
  };

  const handleConfirmVoid = async () => {
    if (!confirmVoidPledge) return;
    try {
      await api.deletePledge(confirmVoidPledge.id);
      setStatusBanner({
        type: 'success',
        message: `Pledge ${confirmVoidPledge.pledge_no} voided and removed.`
      });
      setConfirmVoidPledge(null);
      if (onRefreshData) onRefreshData();
    } catch (err) {
      setStatusBanner({
        type: 'error',
        message: `Failed to void pledge: ${err.message}`
      });
      setConfirmVoidPledge(null);
    }
  };

  const buildPledgeExportRows = () => {
    const headers = [
      'Pledge No',
      'Packet Barcode',
      'Customer ID',
      'Borrower Name',
      'Phone',
      'Disbursement Date',
      'Due Date',
      'Item Summary',
      'Purity',
      'Net Wt (g)',
      'Principal Balance (INR)',
      'Rate (%/mo)',
      'Accrued Interest (INR)',
      'Custody Status',
      'Vault Location'
    ];
    const rows = filteredPledges.map((p) => [
      p.pledge_no || '',
      p.packet_barcode || p.pledge_no || '',
      p.customer_code || '',
      p.customer_name || '',
      p.customer_phone || '',
      p.disbursement_date || '',
      p.due_date || '',
      p.item_summary || '',
      p.purity_karat || '22K',
      Number(p.net_weight || 0).toFixed(2),
      Number(p.current_principal_balance ?? p.loan_amount ?? 0),
      Number(p.interest_rate_monthly || 0),
      Number(p.accrued_interest || 0),
      p.status || 'active',
      p.vault_location || ''
    ]);
    return { headers, rows };
  };

  const handleExportCsv = () => {
    const { headers, rows } = buildPledgeExportRows();
    exportToExcelCSV('MRT Gold_pledge_entry_register', headers, rows);
  };

  const handleExportPdf = () => {
    const { headers, rows } = buildPledgeExportRows();
    const totalPrincipal = filteredPledges.reduce((s, p) => s + Number(p.current_principal_balance ?? p.loan_amount ?? 0), 0);
    const totalGold = filteredPledges.reduce((s, p) => s + Number(p.net_weight || 0), 0);
    exportToPDF({
      filenameBase: 'MRT Gold_pledge_entry_register',
      title: 'Pledge Entries & Pawn Packets Register',
      subtitle: `Status Filter: ${statusFilter.toUpperCase()}`,
      companyName: companyProfile?.company_name || 'MRT Gold Gold Loan Software',
      dateRangeLabel: formatDateRangeLabel(fromDate, toDate),
      headers,
      rows,
      orientation: 'landscape',
      summaryItems: [
        { label: 'Packets', value: filteredPledges.length },
        { label: 'Total Net Gold', value: `${totalGold.toFixed(2)} g` },
        { label: 'Total Principal Balance', value: `Rs. ${Math.round(totalPrincipal).toLocaleString('en-IN')}` }
      ]
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Banner with Top "Create" Button */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              PAWN CONTRACTS &amp; REPOSITORY
            </span>
            <span className="text-slate-500 text-xs">Pledge Entry Register</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            Pledge Entries &amp; Pawn Packets
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Certified gold weight appraisals, packet barcodes, safe locker custody, and interest ledger management.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenCalculator && (
            <button
              type="button"
              onClick={onOpenCalculator}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Calculator className="w-4 h-4 text-indigo-600" />
              <span>Gold Loan Calculator</span>
            </button>
          )}
          {canCreatePledge && (
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer hover:shadow-sm"
              title="Import Loan &amp; Pledge Data from CSV or Excel (.xlsx, .xls)"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Import Data (CSV / Excel)</span>
            </button>
          )}
          {canCreatePledge && (
            <button
              type="button"
              onClick={onOpenNewPledge}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-all hover:scale-[1.01] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Pledge Entry</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Status Feedback */}
      {statusBanner && (
        <div
          className={`print:hidden flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${statusBanner.type === 'error'
            ? 'bg-red-50 border-red-200 text-red-800'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{statusBanner.message}</span>
          </div>
          <button type="button" onClick={() => setStatusBanner(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Status Filter Bar */}
      <div className="print:hidden flex flex-col sm:flex-row items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
        <div className="relative flex-1 w-full max-w-lg">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search packet number, barcode, customer ID, borrower name, phone, locker..."
            className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto scrollbar-none">
          {[
            { id: 'all', label: 'All Packets' },
            { id: 'active', label: 'In Shop Vault' },
            { id: 'repledged', label: 'Bank Repledged' },
            { id: 'closed', label: 'Settled & Released' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${statusFilter === tab.id
                ? 'bg-amber-500 text-slate-950 shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Date Range Filter & Export Bar */}
      <DateExportToolbar
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onClearDates={() => {
          setFromDate('');
          setToDate('');
        }}
        onExportCsv={handleExportCsv}
        onExportPdf={handleExportPdf}
        onPrint={() => window.print()}
        recordCount={filteredPledges.length}
        recordLabel="packets"
      />

      {/* Standard List View Table (Printable Register — isolated from modal ticket print) */}
      <div
        id="MRT Gold-register-print"
        className="MRT Gold-register-print bg-white border border-slate-200 rounded-2xl p-5 shadow-xs print:border-none print:shadow-none print:p-0"
      >
        {/* Print-only Header */}
        <div className="hidden print:block text-center border-b-2 border-slate-900 pb-3 mb-4">
          <div className="text-lg font-black uppercase text-slate-950">MRT GOLD GOLD FINANCE &amp; BANKERS</div>
          <div className="text-xs font-bold text-slate-800">PLEDGE ENTRY &amp; LOAN PACKET REGISTER</div>
          <div className="text-[10px] font-mono text-slate-600 mt-0.5">
            Period: {formatDateRangeLabel(fromDate, toDate)} | Total Packets: {filteredPledges.length} | Printed: {new Date().toLocaleDateString('en-IN')}
          </div>
        </div>

        <div className="flex items-center justify-between mb-3 print:hidden">
          <h3 className="font-extrabold text-sm text-slate-900">Pledge Inventory Register</h3>
          <span className="text-xs font-mono text-slate-500">
            Total <strong>{filteredPledges.length}</strong> packets found
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10.5px] bg-slate-50">
                <th className="px-2 py-2.5">Packet &amp; Barcode</th>
                <th className="px-2 py-2.5">Borrower (e-KYC)</th>
                <th className="px-2 py-2.5">Certified Gold Wt</th>
                <th className="px-2 py-2.5 text-right">Principal &amp; Accrual (₹)</th>
                <th className="px-2 py-2.5">Dates</th>
                <th className="px-2 py-2.5 text-center">Custody Status</th>
                <th className="px-2 py-2.5 text-center print:hidden">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredPledges.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-8 text-slate-400">
                    No pawn packets found matching the current search or date range criteria.
                  </td>
                </tr>
              ) : (
                filteredPledges.map((p) => {
                  const isRepledged = p.status === 'repledged';
                  const isClosed = p.status === 'closed';
                  const isPastDue = new Date(p.due_date) < new Date() && !isClosed;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-2 py-2.5 font-mono whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectPledge(p, 'view')}
                          className="font-extrabold text-amber-900 hover:text-amber-700 hover:underline block text-sm text-left"
                        >
                          {p.pledge_no}
                        </button>
                        <span className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Barcode className="w-3 h-3 text-slate-400" />
                          {p.packet_barcode || p.pledge_no}
                        </span>
                      </td>

                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-2">
                          {(p.customer_photo_url || p.customer_photo) ? (
                            <img
                              src={p.customer_photo_url || p.customer_photo}
                              alt={p.customer_name}
                              className="w-8 h-8 rounded-full object-cover border border-amber-200 shrink-0 print:hidden"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px] flex items-center justify-center shrink-0 print:hidden">
                              {(p.customer_name || 'C').slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 block truncate max-w-[125px]">{p.customer_name}</span>
                            <span className="text-[11px] text-slate-500 block font-mono">
                              {p.customer_code ? `${p.customer_code} • ` : ''}{p.customer_phone}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-2">
                          {(p.jewel_photo_url || (Array.isArray(p.jewel_photos) && p.jewel_photos[0])) && (
                            <img
                              src={p.jewel_photo_url || p.jewel_photos[0]}
                              alt="Jewel"
                              className="w-9 h-9 rounded-lg object-cover border border-amber-200 shrink-0 print:hidden"
                            />
                          )}
                          <div className="min-w-0">
                            <span className="text-slate-800 font-medium block truncate max-w-[155px]">
                              {p.item_summary}
                            </span>
                            <div className="flex items-center gap-1.5 mt-0.5 font-mono text-[11px]">
                              <span className="text-amber-900 font-bold">
                                Net: {Number(p.net_weight || 0).toFixed(3)}g
                              </span>
                              <span className="text-slate-300">|</span>
                              <span className="text-slate-500">Gross: {Number(p.gross_weight || 0).toFixed(3)}g</span>
                              <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200">
                                {p.purity_karat || '22K'}
                              </span>
                            </div>
                            {p.items && p.items.some((it) => it.damage) && (
                              <span className="block mt-0.5 text-[9.5px] font-semibold text-rose-700 truncate max-w-[180px]">
                                Condition: {p.items.map((it) => it.damage).filter(Boolean).join(', ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">
                        <span className="font-extrabold text-slate-900 block text-sm tabular-nums">
                          ₹{Number(p.current_principal_balance ?? p.loan_amount ?? 0).toLocaleString('en-IN')}
                        </span>
                        <div className="flex items-center justify-end gap-1 mt-0.5">
                          {p.interest_method === 'pre' && (
                            <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[9.5px] font-bold">
                              PRE-INT
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500">
                            Rate: {p.interest_rate_monthly}%/mo · {String(p.payment_mode || 'cash').toUpperCase()}
                          </span>
                        </div>
                        {p.loan_repayment_type === 'emi' && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                            EMI ₹{Number(p.emi_amount || 0).toLocaleString('en-IN')}/mo
                          </span>
                        )}
                        {!isClosed && (
                          <span className="text-[10px] text-amber-700 font-semibold block">
                            Accrued: +₹{(p.accrued_interest || 0).toLocaleString('en-IN')}
                          </span>
                        )}
                        {!isClosed && p.is_ltv_breach && (
                          <span className="inline-flex items-center gap-0.5 mt-1 px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[9px] font-extrabold">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            LTV {p.live_ltv_percent}%
                          </span>
                        )}
                      </td>

                      <td className="px-2 py-2.5 font-mono whitespace-nowrap">
                        <span className="block text-[11px] text-[#57534E]">
                          Plg: <strong className="text-[#1C1917] font-semibold">{p.disbursement_date}</strong>
                        </span>
                        <span className={`block text-[11px] font-semibold mt-0.5 ${isPastDue ? 'text-rose-600 font-bold' : 'text-[#1C1917]'}`}>
                          Due: {p.due_date}
                        </span>
                        <span className="text-[10px] text-[#78716C] block mt-0.5">
                          {p.days_elapsed || 0} days active
                        </span>
                      </td>

                      <td className="px-2 py-2.5 text-center">
                        {isRepledged ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                            <Building2 className="w-3 h-3 text-blue-600" />
                            Bank Repledged
                          </span>
                        ) : isClosed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                            <CheckCircle2 className="w-3 h-3 text-slate-500" />
                            Released
                          </span>
                        ) : isPastDue ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                            <AlertTriangle className="w-3 h-3 text-red-600" />
                            Overdue
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <Coins className="w-3 h-3 text-emerald-600" />
                            In Shop Vault
                          </span>
                        )}
                        <span className="block text-[10px] text-slate-500 mt-1 truncate max-w-[130px] mx-auto">
                          {p.vault_location}
                        </span>
                      </td>

                      {/* Standard Interactive Actions Column (Unified Three-Dot Dropdown) */}
                      <td className="px-2 py-2.5 text-center print:hidden">
                        <div className="flex items-center justify-center gap-1">
                          <WhatsAppShareButton
                            compact
                            phone={p.customer_phone}
                            customerName={p.customer_name}
                            title={
                              isPastDue
                                ? `Send WhatsApp Due Reminder (${p.pledge_no})`
                                : `Send WhatsApp ${Number(p.renewal_count || 0) > 0 ? 'Renewal' : 'Pledge'} Receipt (${p.pledge_no})`
                            }
                            message={
                              isPastDue
                                ? buildDueReminderMessage(p, companyProfile)
                                : Number(p.renewal_count || 0) > 0
                                  ? buildRenewalReceiptMessage(p, companyProfile)
                                  : buildPledgeReceiptMessage(p, companyProfile)
                            }
                          />

                          {!isClosed && (canCreatePledge || canEditPledge) && (
                            <button
                              type="button"
                              onClick={() => onSelectPledge(p, 'repay')}
                              className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
                              title="Collect Payment / Settle Loan"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onSelectPledge(p, 'pledge_print')}
                            className="p-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 transition-colors cursor-pointer"
                            title="Pledge Print (Two-Copy Pledge Ticket & Appraisal Contract)"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          <RowActionsMenu
                            viewLabel="Full View"
                            onView={() => onSelectPledge(p, 'view')}
                            onPrint={() => onSelectPledge(p, 'pledge_print')}
                            printLabel="Pledge Print"
                            printTitle="Open & Print Dual-Copy Pledge Ticket Only"
                            onEdit={canEditPledge ? () => handleOpenEdit(p) : null}
                            onDelete={canDeletePledge ? () => setConfirmVoidPledge(p) : null}
                            viewTitle="Open Full Loan & Customer View (Notices / Print / History)"
                            editTitle="Edit Full Loan & Appraisal Details"
                            deleteTitle="Void Pawn Contract"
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

      {/* CONFIRM VOID PLEDGE MODAL */}
      {confirmVoidPledge && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4">
            <h3 className="font-extrabold text-base text-slate-900">Void Pledge {confirmVoidPledge.pledge_no}?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will cancel and remove loan contract <strong>{confirmVoidPledge.pledge_no}</strong> for{' '}
              <strong>{confirmVoidPledge.customer_name}</strong>. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmVoidPledge(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmVoid}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white"
              >
                Yes, Void Contract
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BATCH DATA IMPORT MODAL (CSV & EXCEL) */}
      <DataImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        type="loan"
        onImportSuccess={() => {
          if (typeof onRefreshData === 'function') onRefreshData();
        }}
      />
    </div>
  );
}
