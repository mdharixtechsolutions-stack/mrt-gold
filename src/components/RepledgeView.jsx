import React, { useState, useEffect, useMemo } from 'react';
import { 
  Building2, 
  Coins, 
  TrendingUp, 
  Sparkles, 
  Plus, 
  CheckCircle2, 
  RefreshCw,
  Search,
  Eye,
  Edit3,
  Trash2,
  X,
  FileText,
  Lock,
  ArrowRightLeft,
  CreditCard,
  User,
  ShieldCheck,
  CheckSquare,
  Square,
  Package,
  Calendar,
  FileSpreadsheet
} from 'lucide-react';
import { api } from '../services/api.js';
import { canDo } from '../utils/permissions.js';
import DateExportToolbar from './DateExportToolbar.jsx';
import ActionDropdown from './ActionDropdown.jsx';
import RowActionsMenu from './RowActionsMenu.jsx';
import RepledgeReceiptModal from './RepledgeReceiptModal.jsx';
import DataImportModal from './DataImportModal.jsx';
import {
  isWithinDateRange,
  formatDateRangeLabel,
  exportToExcelCSV,
  exportToPDF
} from '../utils/exportUtils.js';

export default function RepledgeView({ 
  repledges = [], 
  analytics = {}, 
  partnerBanks = [], 
  associates = [],
  eligiblePledges = [], 
  authUser = null,
  onCreateRepledge,
  onReleaseRepledge,
  onRefreshData,
  initialStatusFilter = 'all',
  companies = [],
  activeCompanyId = 'all'
}) {
  const canCreateRepledge = canDo(authUser, 'repledge', 'create');
  const canEditRepledge = canDo(authUser, 'repledge', 'edit');
  const canDeleteRepledge = canDo(authUser, 'repledge', 'delete');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter || 'all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    if (initialStatusFilter) {
      setStatusFilter(initialStatusFilter);
    }
  }, [initialStatusFilter]);

  // Dynamically synchronized bank list: merge Associates from Masters with fallback Partner Banks
  const combinedBanks = useMemo(() => {
    const list = [];
    const seen = new Set();
    
    // 1. Add Associate Banks configured in Masters
    (associates || []).forEach((a) => {
      const name = a.name?.trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        list.push({
          id: a.id,
          name: a.name,
          branch: a.branch || 'Main Branch',
          code: a.code || (a.name || '').slice(0, 4).toUpperCase(),
          baseRatePa: Number(a.base_interest_rate_pa) || 8.5
        });
      }
    });

    // 2. Add fallback partner banks if not already present
    (partnerBanks || []).forEach((b) => {
      const name = b.name?.trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        list.push({
          id: b.id || b.code,
          name: b.name,
          branch: b.branch || 'Main Branch',
          code: b.code || '',
          baseRatePa: Number(b.baseRatePa || b.base_interest_rate_pa) || 8.5
        });
      }
    });

    // Default safety fallback if empty
    if (list.length === 0) {
      list.push(
        { id: 'sbi', name: 'State Bank of India', branch: 'Main Branch', code: 'SBI', baseRatePa: 8.5 },
        { id: 'ib', name: 'Indian Bank', branch: 'Anna Nagar West Branch', code: 'IB', baseRatePa: 8.75 },
        { id: 'cnrb', name: 'Canara Bank', branch: 'T. Nagar Branch', code: 'CNRB', baseRatePa: 8.65 }
      );
    }
    return list;
  }, [associates, partnerBanks]);

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState(
    activeCompanyId && activeCompanyId !== 'all' ? Number(activeCompanyId) : (companies[0]?.id || 1)
  );
  const [selectedPledgeId, setSelectedPledgeId] = useState('');
  const [selectedBank, setSelectedBank] = useState(combinedBanks[0]?.name || 'State Bank of India');
  const [bankBranch, setBankBranch] = useState(combinedBanks[0]?.branch || 'Anna Nagar West Branch');
  const [bankLoanRef, setBankLoanRef] = useState('');
  const [bankSanctionAmount, setBankSanctionAmount] = useState('');
  const [bankRatePa, setBankRatePa] = useState(combinedBanks[0]?.baseRatePa || 8.5);
  const [bankDueDate, setBankDueDate] = useState('');
  const [paymentMode, setPaymentMode] = useState('bank');
  const [transactionRef, setTransactionRef] = useState('');
  const [pledgedInName, setPledgedInName] = useState('');
  const [selectedItemIds, setSelectedItemIds] = useState([]);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  // Instant Printable Receipt Modal State
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);

  // Payment Modal State (Interest / Principal / Settled)
  const [payingRepledge, setPayingRepledge] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    payment_date: new Date().toISOString().split('T')[0],
    type: 'interest', // 'interest' | 'principal' | 'settled'
    amount: '',
    payment_mode: 'bank',
    transaction_ref: '',
    handled_by: authUser?.name || authUser?.full_name || 'Staff Authorized',
    remarks: ''
  });

  // Release Modal State (Item Selection + Who Went)
  const [releasingRepledge, setReleasingRepledge] = useState(null);
  const [releaseForm, setReleaseForm] = useState({
    release_date: new Date().toISOString().split('T')[0],
    released_item_ids: [],
    handled_by: authUser?.name || authUser?.full_name || 'M. Sundaram (Field Appraiser)',
    return_vault_location: 'Vault-A / Shelf-2',
    payment_mode: 'bank',
    transaction_ref: '',
    bank_interest_paid: '0',
    remarks: ''
  });
  const [confirmVoidRepledge, setConfirmVoidRepledge] = useState(null);

  // View Modal State
  const [viewingRepledge, setViewingRepledge] = useState(null);

  // Edit Modal State
  const [editingRepledge, setEditingRepledge] = useState(null);
  const [editForm, setEditForm] = useState({
    bank_name: '',
    bank_branch: '',
    bank_loan_ref_no: '',
    bank_loan_amount: '',
    bank_interest_rate_pa: '',
    bank_due_date: '',
    pledged_in_name: '',
    notes: ''
  });

  const currentPledge = eligiblePledges.find(p => p.id === Number(selectedPledgeId));

  // Compute selected items metrics in Create Modal
  const selectedItemsData = useMemo(() => {
    if (!currentPledge || !Array.isArray(currentPledge.items)) {
      return {
        items: [],
        count: 0,
        gross: currentPledge ? Number(currentPledge.gross_weight || 0) : 0,
        net: currentPledge ? Number(currentPledge.net_weight || 0) : 0,
        valuation: currentPledge ? Number(currentPledge.market_valuation || 0) : 0
      };
    }
    const chosen = currentPledge.items.filter(it => selectedItemIds.includes(it.id));
    return {
      items: chosen,
      count: chosen.length,
      gross: chosen.reduce((s, it) => s + Number(it.gross_weight || 0), 0),
      net: chosen.reduce((s, it) => s + Number(it.net_weight || 0), 0),
      valuation: chosen.reduce((s, it) => s + Number(it.market_valuation || (Number(it.net_weight || 0) * (currentPledge.market_rate_per_gram || 7200) * 0.916)), 0)
    };
  }, [currentPledge, selectedItemIds]);

  // Handle bank selection and auto-fill branch & base rate
  const handleBankChange = (e) => {
    const bName = e.target.value;
    setSelectedBank(bName);
    const found = combinedBanks.find(b => b.name === bName);
    if (found) {
      if (found.branch) setBankBranch(found.branch);
      setBankRatePa(found.baseRatePa || 8.5);
    }
  };

  // Handle pledge packet selection in Create Modal
  const handlePledgeSelect = (e) => {
    const pId = e.target.value;
    setSelectedPledgeId(pId);
    const p = eligiblePledges.find(item => item.id === Number(pId));
    if (p) {
      if (p.company_id) setSelectedCompanyId(Number(p.company_id));
      // Auto-select all items by default
      const itemIds = Array.isArray(p.items) ? p.items.map(it => it.id) : [1];
      setSelectedItemIds(itemIds);
      setPledgedInName(p.customer_name || '');
      setBankSanctionAmount(Math.round(p.current_principal_balance * 0.95));
      const nextYear = new Date();
      nextYear.setFullYear(nextYear.getFullYear() + 1);
      setBankDueDate(nextYear.toISOString().split('T')[0]);
      setBankLoanRef(`REF-${Math.floor(100000 + Math.random() * 900000)}`);
    } else {
      setSelectedItemIds([]);
      setPledgedInName('');
    }
  };

  // Toggle item selection in creation flow
  const toggleItemSelection = (itemId) => {
    setSelectedItemIds(prev => {
      if (prev.includes(itemId)) {
        return prev.filter(id => id !== itemId);
      } else {
        return [...prev, itemId];
      }
    });
  };

  const selectAllItems = () => {
    if (currentPledge?.items) {
      setSelectedItemIds(currentPledge.items.map(it => it.id));
    }
  };

  const deselectAllItems = () => {
    setSelectedItemIds([]);
  };

  const customerRatePa = currentPledge ? Number(currentPledge.interest_rate_monthly) * 12 : 18;
  const spreadMargin = customerRatePa - Number(bankRatePa);

  // Submit Create Repledge
  const handleSubmitRepledge = async (e) => {
    e.preventDefault();
    if (!selectedPledgeId || !bankSanctionAmount || !bankLoanRef) {
      setStatusMessage({ type: 'error', text: 'Please fill all mandatory bank repledge details.' });
      return;
    }

    if (selectedItemIds.length === 0 && currentPledge?.items?.length > 0) {
      setStatusMessage({ type: 'error', text: 'Please select at least one jewel ornament to repledge.' });
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreateRepledge({
        pledge_id: Number(selectedPledgeId),
        company_id: Number(selectedCompanyId) || currentPledge?.company_id || companies[0]?.id || 1,
        bank_name: selectedBank,
        bank_branch: bankBranch,
        bank_loan_ref_no: bankLoanRef,
        bank_loan_amount: Number(bankSanctionAmount),
        bank_interest_rate_pa: Number(bankRatePa),
        bank_due_date: bankDueDate,
        payment_mode: paymentMode,
        transaction_ref: transactionRef || bankLoanRef,
        pledged_in_name: pledgedInName.trim() || currentPledge?.customer_name,
        items: selectedItemsData.items,
        selected_item_ids: selectedItemIds,
        gold_weight_grams: selectedItemsData.net,
        gross_weight_grams: selectedItemsData.gross,
        notes
      });
      setStatusMessage({ type: 'success', text: `Bank repledge recorded with ${selectedItemsData.count || 1} items under '${pledgedInName || currentPledge?.customer_name}' and synced to Accounts.` });
      setShowCreateModal(false);
      setSelectedPledgeId('');
      setBankSanctionAmount('');
      setBankLoanRef('');
      setTransactionRef('');
      setPledgedInName('');
      setSelectedItemIds([]);
      setPaymentMode('bank');
      setNotes('');
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Failed to repledge: ' + err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Dynamic calculation for Paying Repledge (Payment Date, Total Days, and Bank Daily Interest)
  const paymentDaysAndInterest = useMemo(() => {
    if (!payingRepledge) return { totalDays: 0, calculatedInterest: 0, currentBal: 0 };
    const todayIso = new Date().toISOString().split('T')[0];
    const repDate = payingRepledge.repledge_date || todayIso;
    const payDate = paymentForm.payment_date || todayIso;
    const dRep = new Date(repDate);
    const dPay = new Date(payDate);
    const utcRep = Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate());
    const utcPay = Date.UTC(dPay.getFullYear(), dPay.getMonth(), dPay.getDate());
    const totalDays = Math.max(0, Math.floor((utcPay - utcRep) / 86400000));

    const currentBal = Number(payingRepledge.current_bank_loan_balance !== undefined ? payingRepledge.current_bank_loan_balance : payingRepledge.bank_loan_amount) || 0;
    const bankRate = Number(payingRepledge.bank_interest_rate_pa || 8.5);
    const dailyRate = (bankRate / 100) / 365;
    const calculatedInterest = Math.round(currentBal * dailyRate * totalDays);
    return { totalDays, calculatedInterest, currentBal };
  }, [payingRepledge, paymentForm.payment_date]);

  // Dynamic calculation for Releasing Repledge (Release Date, Total Days, and Bank Daily Interest)
  const releaseDaysAndInterest = useMemo(() => {
    if (!releasingRepledge) return { totalDays: 0, calculatedInterest: 0, currentBal: 0 };
    const todayIso = new Date().toISOString().split('T')[0];
    const repDate = releasingRepledge.repledge_date || todayIso;
    const relDate = releaseForm.release_date || todayIso;
    const dRep = new Date(repDate);
    const dRel = new Date(relDate);
    const utcRep = Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate());
    const utcRel = Date.UTC(dRel.getFullYear(), dRel.getMonth(), dRel.getDate());
    const totalDays = Math.max(0, Math.floor((utcRel - utcRep) / 86400000));

    const currentBal = Number(releasingRepledge.current_bank_loan_balance !== undefined ? releasingRepledge.current_bank_loan_balance : releasingRepledge.bank_loan_amount) || 0;
    const bankRate = Number(releasingRepledge.bank_interest_rate_pa || 8.5);
    const dailyRate = (bankRate / 100) / 365;
    const calculatedInterest = Math.round(currentBal * dailyRate * totalDays);
    return { totalDays, calculatedInterest, currentBal };
  }, [releasingRepledge, releaseForm.release_date]);

  // Open Payment Modal
  const handleOpenPayment = (rep) => {
    setPayingRepledge(rep);
    const todayIso = new Date().toISOString().split('T')[0];
    const repDate = rep.repledge_date || todayIso;
    const dRep = new Date(repDate);
    const dPay = new Date(todayIso);
    const utcRep = Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate());
    const utcPay = Date.UTC(dPay.getFullYear(), dPay.getMonth(), dPay.getDate());
    const totalDays = Math.max(0, Math.floor((utcPay - utcRep) / 86400000));

    const curBal = Number(rep.current_bank_loan_balance !== undefined ? rep.current_bank_loan_balance : rep.bank_loan_amount) || 0;
    const bankRate = Number(rep.bank_interest_rate_pa || 8.5);
    const dailyRate = (bankRate / 100) / 365;
    const calcDailyInterest = Math.round(curBal * dailyRate * totalDays);
    const dueInterest = calcDailyInterest > 0 ? calcDailyInterest : Math.round((curBal * (bankRate / 100)) / 12);

    setPaymentForm({
      payment_date: todayIso,
      type: 'interest',
      amount: String(dueInterest),
      payment_mode: 'bank',
      transaction_ref: '',
      handled_by: authUser?.name || authUser?.full_name || 'Staff Authorized',
      remarks: ''
    });
  };

  // Confirm Payment and open instant receipt
  const handleConfirmPayment = async (e) => {
    e.preventDefault();
    if (!payingRepledge) return;
    setIsSubmitting(true);
    try {
      const res = await api.payRepledge(payingRepledge.id, {
        ...paymentForm,
        payment_date: paymentForm.payment_date || new Date().toISOString().split('T')[0],
        total_days: paymentDaysAndInterest.totalDays,
        amount: Number(paymentForm.amount) || 0
      });
      setStatusMessage({ type: 'success', text: `Payment of ₹${Number(paymentForm.amount).toLocaleString('en-IN')} recorded for ${payingRepledge.repledge_no}.` });
      setPayingRepledge(null);
      if (res?.receipt) {
        setActiveReceipt(res.receipt);
      }
      if (onRefreshData) onRefreshData();
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Payment failed: ' + err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Release Modal
  const handleOpenRelease = (rep) => {
    setReleasingRepledge(rep);
    const todayIso = new Date().toISOString().split('T')[0];
    const repDate = rep.repledge_date || todayIso;
    const dRep = new Date(repDate);
    const dRel = new Date(todayIso);
    const utcRep = Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate());
    const utcRel = Date.UTC(dRel.getFullYear(), dRel.getMonth(), dRel.getDate());
    const totalDays = Math.max(0, Math.floor((utcRel - utcRep) / 86400000));

    const curBal = Number(rep.current_bank_loan_balance !== undefined ? rep.current_bank_loan_balance : rep.bank_loan_amount) || 0;
    const bankRate = Number(rep.bank_interest_rate_pa || 8.5);
    const dailyRate = (bankRate / 100) / 365;
    const calcDailyInterest = Math.round(curBal * dailyRate * totalDays);

    const repItems = Array.isArray(rep.items) && rep.items.length > 0 
      ? rep.items 
      : [{ id: 1, item_description: 'Gold Ornaments', gross_weight: rep.gross_weight_grams || rep.gold_weight_grams, net_weight: rep.gold_weight_grams }];
    
    setReleaseForm({
      release_date: todayIso,
      released_item_ids: repItems.map(it => it.id),
      handled_by: authUser?.name || authUser?.full_name || 'M. Sundaram (Field Appraiser)',
      return_vault_location: 'Vault-A / Shelf-2',
      payment_mode: 'bank',
      transaction_ref: '',
      bank_interest_paid: String(calcDailyInterest || rep.monthlyBankInterest || 0),
      remarks: ''
    });
  };

  // Confirm Release and open instant gatepass receipt
  const handleConfirmRelease = async (e) => {
    e.preventDefault();
    if (!releasingRepledge) return;
    setIsSubmitting(true);
    try {
      const res = await api.releaseRepledge(releasingRepledge.id, {
        ...releaseForm,
        release_date: releaseForm.release_date || new Date().toISOString().split('T')[0],
        total_days: releaseDaysAndInterest.totalDays,
        bank_interest_paid: Number(releaseForm.bank_interest_paid) || 0
      });
      setStatusMessage({ type: 'success', text: `Packet ${releasingRepledge.pledge_no} retrieved from bank custody by ${releaseForm.handled_by} and returned to vault.` });
      setReleasingRepledge(null);
      if (res?.receipt) {
        setActiveReceipt(res.receipt);
      }
      if (onRefreshData) onRefreshData();
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Release failed: ' + err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (rep) => {
    setEditingRepledge(rep);
    setEditForm({
      bank_name: rep.bank_name || '',
      bank_branch: rep.bank_branch || '',
      bank_loan_ref_no: rep.bank_loan_ref_no || '',
      bank_loan_amount: rep.bank_loan_amount || '',
      bank_interest_rate_pa: rep.bank_interest_rate_pa || '',
      bank_due_date: rep.bank_due_date || '',
      pledged_in_name: rep.pledged_in_name || '',
      notes: rep.notes || ''
    });
  };

  // Submit Edit
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingRepledge) return;
    try {
      await api.updateRepledge(editingRepledge.id, editForm);
      if (onRefreshData) onRefreshData();
      setStatusMessage({ type: 'success', text: `Updated repledge ${editingRepledge.repledge_no}.` });
      setEditingRepledge(null);
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Update failed: ' + err.message });
    }
  };

  // Delete/Void Repledge
  const handleConfirmDeleteRepledge = async () => {
    if (!confirmVoidRepledge) return;
    try {
      await api.deleteRepledge(confirmVoidRepledge.id);
      if (onRefreshData) onRefreshData();
      setStatusMessage({ type: 'success', text: `Repledge ${confirmVoidRepledge.repledge_no} voided and packet restored to vault.` });
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Delete failed: ' + err.message });
    } finally {
      setConfirmVoidRepledge(null);
    }
  };

  // Filtered List (Date Filter + Status + Search)
  const filteredRepledges = repledges.filter(r => {
    if (!isWithinDateRange(r.repledge_date || r.created_at, fromDate, toDate)) return false;
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return (
      r.repledge_no?.toLowerCase().includes(q) ||
      r.pledge_no?.toLowerCase().includes(q) ||
      r.customer_name?.toLowerCase().includes(q) ||
      r.pledged_in_name?.toLowerCase().includes(q) ||
      r.bank_name?.toLowerCase().includes(q) ||
      r.bank_loan_ref_no?.toLowerCase().includes(q)
    );
  });

  const activeCompany = companies.find(c => c.id === Number(selectedCompanyId)) || companies[0];

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-900 uppercase">
              Refinance Desk
            </span>
            <span className="text-slate-500 text-xs">MRT Gold Associate Bank Arbitrage</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            Bank Repledge Management (மறு அடகு)
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {canCreateRepledge && (
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-xs shadow-xs transition-all cursor-pointer hover:shadow-sm active:scale-95 shrink-0"
              title="Import Bank Repledge Data from CSV or Excel (.xlsx, .xls)"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Import Repledge (CSV / Excel)</span>
            </button>
          )}

          {canCreateRepledge && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer hover:shadow-lg active:scale-95 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Repledge Pawn to Bank</span>
            </button>
          )}
        </div>
      </div>

      {/* Status Notice */}
      {statusMessage && (
        <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
          statusMessage.type === 'error'
            ? 'bg-red-50 border-red-200 text-red-900'
            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}>
          <span>{statusMessage.text}</span>
          <button onClick={() => setStatusMessage(null)} className="text-slate-500 hover:text-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Cards Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-blue-600" /> Total Refinanced Capital
          </span>
          <span className="text-2xl font-black text-slate-900 mt-1 block font-mono">
            ₹{Number(analytics.totalRefinanced || 0).toLocaleString()}
          </span>
          <p className="mt-2 text-xs text-slate-500">
            Across <strong className="font-mono text-blue-900">{analytics.activeCount || 0}</strong> active bank repledge packets
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-600" /> Gold in Bank Vaults
          </span>
          <span className="text-2xl font-black text-amber-900 mt-1 block font-mono">
            {Number(analytics.totalGoldRefinancedGrams || 0).toFixed(2)} g
          </span>
          <p className="mt-2 text-xs text-slate-500">
            Safely lodged in Associate Bank custody
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-emerald-600" /> Monthly Arbitrage Spread
          </span>
          <span className="text-2xl font-black text-emerald-700 mt-1 block font-mono">
            +₹{Number(analytics.totalMonthlyNetSpread || 0).toLocaleString()} / mo
          </span>
          <p className="mt-2 text-xs text-slate-500">
            Customer yield minus bank refinance interest
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-indigo-600" /> Average Refinance Cost
          </span>
          <span className="text-2xl font-black text-indigo-900 mt-1 block font-mono">
            {analytics.avgBankRate || '8.75'}% p.a.
          </span>
          <p className="mt-2 text-xs text-emerald-800 font-bold">
            Spread Margin: <strong className="font-mono">+{analytics.avgSpreadRate || '9.25'}% p.a.</strong>
          </p>
        </div>
      </div>

      {/* Search and Filters Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search repledge no, packet, bank, borrower, name..."
            className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 self-end sm:self-auto">
          {[
            { id: 'all', label: 'All Repledges' },
            { id: 'active', label: 'Active in Bank' },
            { id: 'released', label: 'Released / Settled' }
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                statusFilter === f.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Date Range Filter & CSV/PDF/Print Exports */}
      <DateExportToolbar
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onClearDates={() => {
          setFromDate('');
          setToDate('');
        }}
        onExportCsv={() => {
          const exportRows = filteredRepledges.map((r) => {
            const todayIso = new Date().toISOString().split('T')[0];
            const repDate = r.repledge_date || String(r.created_at || '').slice(0, 10);
            const endDate = r.release_date || todayIso;
            const dRep = new Date(repDate);
            const dEnd = new Date(endDate);
            const totalDaysInBank = Math.max(0, Math.floor((Date.UTC(dEnd.getFullYear(), dEnd.getMonth(), dEnd.getDate()) - Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate())) / 86400000));
            return {
              'Repledge No': r.repledge_no,
              'Pledge No': r.pledge_no,
              'Customer Name': r.customer_name,
              'Pledged In Whose Name': r.pledged_in_name || r.customer_name,
              'Bank Name': r.bank_name,
              'Bank Branch': r.bank_branch,
              'Bank Loan Ref': r.bank_loan_ref_no,
              'Bank Principal Balance': Number(r.current_bank_loan_balance !== undefined ? r.current_bank_loan_balance : r.bank_loan_amount),
              'Bank Rate (% p.a.)': r.bank_interest_rate_pa,
              'Profit Margin (% p.a.)': r.profit_margin_pa,
              'Repledge Date': repDate,
              'Days in Bank': totalDaysInBank,
              'Due Date': r.bank_due_date,
              'Status': r.status
            };
          });
          exportToExcelCSV(exportRows, `Repledges_Export_${formatDateRangeLabel(fromDate, toDate)}`);
        }}
        onExportPdf={() => {
          const headers = ['Repledge No', 'Pledge No', 'Customer', 'Pledged In Name', 'Bank Associate', 'Bank Capital', 'Spread', 'Repledge Date & Days', 'Status'];
          const rows = filteredRepledges.map((r) => {
            const todayIso = new Date().toISOString().split('T')[0];
            const repDate = r.repledge_date || String(r.created_at || '').slice(0, 10);
            const endDate = r.release_date || todayIso;
            const dRep = new Date(repDate);
            const dEnd = new Date(endDate);
            const totalDaysInBank = Math.max(0, Math.floor((Date.UTC(dEnd.getFullYear(), dEnd.getMonth(), dEnd.getDate()) - Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate())) / 86400000));
            return [
              r.repledge_no,
              r.pledge_no,
              r.customer_name,
              r.pledged_in_name || r.customer_name,
              `${r.bank_name} (${r.bank_branch || ''})`,
              `Rs. ${Number(r.current_bank_loan_balance !== undefined ? r.current_bank_loan_balance : r.bank_loan_amount).toLocaleString()}`,
              `+${r.profit_margin_pa}%`,
              `${repDate} (${totalDaysInBank}d)`,
              r.status
            ];
          });
          exportToPDF(
            'Bank Repledge Portfolio Report',
            headers,
            rows,
            `Bank_Repledges_${formatDateRangeLabel(fromDate, toDate)}`
          );
        }}
        onPrint={() => window.print()}
      />

      {/* Repledge Data Table with Three-Dot (⋮) Actions Dropdown */}
      <div
        id="MRT Gold-register-print"
        className="MRT Gold-register-print bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden print:border-none print:shadow-none"
      >
        <div className="hidden print:block text-center border-b-2 border-slate-900 pb-3 mb-3">
          <div className="text-base font-black uppercase text-slate-950">BANK REPLEDGE PORTFOLIO REGISTER</div>
          <div className="text-[10px] font-mono text-slate-600 mt-0.5">
            Period: {formatDateRangeLabel(fromDate, toDate)} | Total Repledges: {filteredRepledges.length} | Printed: {new Date().toLocaleDateString('en-IN')}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10.5px] bg-slate-50">
                <th className="px-2.5 py-3 whitespace-nowrap">Repledge No</th>
                <th className="px-2.5 py-3 whitespace-nowrap">Packet &amp; Borrower</th>
                <th className="px-2.5 py-3 whitespace-nowrap">Bank Associate &amp; Ref</th>
                <th className="px-2.5 py-3 whitespace-nowrap">Pledged In Name</th>
                <th className="px-2.5 py-3 text-right whitespace-nowrap">Bank Balance (₹)</th>
                <th className="px-2.5 py-3 text-right whitespace-nowrap">Spread Margin</th>
                <th className="px-2.5 py-3 whitespace-nowrap">Repledge Date &amp; Days</th>
                <th className="px-2.5 py-3 text-center whitespace-nowrap">Status</th>
                <th className="px-2.5 py-3 text-center whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredRepledges.length === 0 ? (
                <tr>
                  <td colSpan="9" className="text-center py-8 text-slate-400">
                    No bank repledge records found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredRepledges.map(r => {
                  const isReleased = r.status === 'released';
                  const isSettled = r.status === 'settled';

                  const rowActions = [
                    // Make Payment (Interest / Principal / Settled)
                    !isReleased && {
                      label: 'Make Bank Payment',
                      icon: CreditCard,
                      variant: 'emerald',
                      onClick: () => handleOpenPayment(r)
                    },
                    // Release Items (Custody Handover)
                    !isReleased && {
                      label: 'Release Jewels to Vault',
                      icon: CheckCircle2,
                      variant: 'primary',
                      onClick: () => handleOpenRelease(r)
                    },
                    // View Repledge Details
                    {
                      label: 'View Repledge Details',
                      icon: Eye,
                      variant: 'default',
                      onClick: () => setViewingRepledge(r)
                    },
                    // Edit Repledge Details
                    canEditRepledge && {
                      label: 'Edit Bank Terms',
                      icon: Edit3,
                      variant: 'amber',
                      onClick: () => handleOpenEdit(r)
                    },
                    // Void Record
                    canDeleteRepledge && {
                      label: 'Void / Cancel Repledge',
                      icon: Trash2,
                      variant: 'danger',
                      onClick: () => setConfirmVoidRepledge(r)
                    }
                  ].filter(Boolean);

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-2.5 py-3 font-mono font-bold text-blue-900 whitespace-nowrap">{r.repledge_no}</td>
                      <td className="px-2.5 py-3">
                        <span className="font-mono font-bold text-amber-900 block whitespace-nowrap">{r.pledge_no}</span>
                        <span className="text-slate-800 font-medium">{r.customer_name}</span>
                        <span className="text-[10px] text-slate-400 block font-mono whitespace-nowrap">
                          {r.repledged_items_count || r.items?.length || 1} items ({Number(r.gold_weight_grams || 0).toFixed(2)}g net)
                        </span>
                      </td>
                      <td className="px-2.5 py-3">
                        <span className="font-bold text-slate-900 block">{r.bank_name}</span>
                        <span className="text-[11px] text-slate-500">{r.bank_branch}</span>
                        <span className="text-[10px] text-blue-700 font-mono block whitespace-nowrap">Ref: {r.bank_loan_ref_no}</span>
                      </td>
                      <td className="px-2.5 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 text-indigo-900 border border-indigo-200 whitespace-nowrap">
                          {r.pledged_in_name || r.customer_name || 'Staff Authorized'}
                        </span>
                      </td>
                      <td className="px-2.5 py-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        <div>₹{Number(r.current_bank_loan_balance !== undefined ? r.current_bank_loan_balance : r.bank_loan_amount).toLocaleString()}</div>
                        <span className="text-[10px] font-sans font-semibold text-blue-700 uppercase">
                          Mode: {String(r.payment_mode || 'bank').toUpperCase()}
                        </span>
                      </td>
                      <td className="px-2.5 py-3 text-right font-mono whitespace-nowrap">
                        <span className="text-emerald-700 font-bold block">+{r.profit_margin_pa}% p.a.</span>
                        <span className="text-emerald-800 font-extrabold">+₹{r.netMonthlySpread?.toLocaleString()} / mo</span>
                      </td>
                      <td className="px-2.5 py-3 font-mono text-slate-700 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{r.repledge_date || String(r.created_at || '').slice(0, 10)}</div>
                        {(() => {
                          const todayIso = new Date().toISOString().split('T')[0];
                          const repDate = r.repledge_date || String(r.created_at || '').slice(0, 10);
                          const endDate = r.release_date || todayIso;
                          const dRep = new Date(repDate);
                          const dEnd = new Date(endDate);
                          const daysInBank = Math.max(0, Math.floor((Date.UTC(dEnd.getFullYear(), dEnd.getMonth(), dEnd.getDate()) - Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate())) / 86400000));
                          return (
                            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200">
                              {daysInBank} Days in Bank
                            </span>
                          );
                        })()}
                        <span className="block text-[10px] text-slate-400">Due: {r.bank_due_date || 'N/A'}</span>
                      </td>
                      <td className="px-2.5 py-3 text-center whitespace-nowrap">
                        {isReleased ? (
                          <span className="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                            Released to Vault
                          </span>
                        ) : isSettled ? (
                          <span className="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Loan Settled
                          </span>
                        ) : (
                          <span className="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            Active in Bank
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          {!isReleased && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenPayment(r)}
                                className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
                                title="Make Bank Payment"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenRelease(r)}
                                className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
                                title="Release Jewels to Vault"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <RowActionsMenu
                            onView={() => setViewingRepledge(r)}
                            onEdit={canEditRepledge ? () => handleOpenEdit(r) : null}
                            onDelete={canDeleteRepledge ? () => setConfirmVoidRepledge(r) : null}
                            viewTitle="View Repledge Details"
                            editTitle="Edit Bank Terms"
                            deleteTitle="Void / Cancel Repledge"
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

      {/* CREATE REPLEDGE MODAL WITH ITEM SELECTION & "PLENGED IN WHOSE NAME" */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                  <Coins className="w-5 h-5 text-blue-600" />
                  Repledge Pawn Packet to Associate Bank
                </h3>
              </div>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-700 p-1">✕</button>
            </div>

            <form onSubmit={handleSubmitRepledge} className="space-y-4 text-xs">
              {/* Select Customer Pledge */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Active Customer Pawn Packet *</label>
                <select
                  value={selectedPledgeId}
                  onChange={handlePledgeSelect}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none font-medium"
                  required
                >
                  <option value="">-- Choose Customer Packet Currently in Shop Vault --</option>
                  {eligiblePledges.map(p => (
                    <option key={p.id} value={p.id}>
                      [{p.pledge_no}] {p.customer_name} | {p.net_weight}g Net | Principal: ₹{Number(p.current_principal_balance || p.loan_amount).toLocaleString()}
                    </option>
                  ))}
                </select>
              </div>

              {/* ITEM SELECTION ACCORDION / TABLE */}
              {currentPledge && (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
                  <div className="px-3.5 py-2.5 bg-slate-100/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-amber-600" />
                      Select Specific Jewels to Repledge to Bank *
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={selectAllItems}
                        className="px-2 py-0.5 rounded text-[10px] font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={deselectAllItems}
                        className="px-2 py-0.5 rounded text-[10px] font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        Deselect All
                      </button>
                    </div>
                  </div>

                  <div className="max-h-40 overflow-y-auto p-2">
                    {Array.isArray(currentPledge.items) && currentPledge.items.length > 0 ? (
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr className="text-slate-500 border-b border-slate-200 font-semibold">
                            <th className="p-1.5 text-center w-8">Pick</th>
                            <th className="p-1.5 text-left">Ornament</th>
                            <th className="p-1.5 text-center">Qty</th>
                            <th className="p-1.5 text-right">Gross Wt</th>
                            <th className="p-1.5 text-right">Net Wt</th>
                            <th className="p-1.5 text-center">Purity</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/60 font-mono">
                          {currentPledge.items.map((it, idx) => {
                            const isPicked = selectedItemIds.includes(it.id);
                            return (
                              <tr
                                key={it.id || idx}
                                onClick={() => toggleItemSelection(it.id)}
                                className={`cursor-pointer transition-colors ${isPicked ? 'bg-amber-50/80 font-bold' : 'hover:bg-slate-100/60'}`}
                              >
                                <td className="p-1.5 text-center">
                                  {isPicked ? (
                                    <CheckSquare className="w-4 h-4 text-amber-600 inline" />
                                  ) : (
                                    <Square className="w-4 h-4 text-slate-400 inline" />
                                  )}
                                </td>
                                <td className="p-1.5 font-sans text-slate-900">{it.item_description || it.item_type || 'Gold Ornament'}</td>
                                <td className="p-1.5 text-center">{it.quantity || 1}</td>
                                <td className="p-1.5 text-right">{Number(it.gross_weight || 0).toFixed(3)}g</td>
                                <td className="p-1.5 text-right text-amber-900">{Number(it.net_weight || 0).toFixed(3)}g</td>
                                <td className="p-1.5 text-center">{it.purity || '22K'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div className="p-2 text-slate-500 text-center font-mono">
                        1 item package · Net Gold: {currentPledge.net_weight}g
                      </div>
                    )}
                  </div>

                  {/* Summary Bar */}
                  <div className="px-3.5 py-2 bg-amber-50/80 border-t border-amber-200 text-[11px] font-mono flex flex-wrap justify-between items-center text-amber-950 font-bold">
                    <span>Selected: <strong>{selectedItemsData.count} ornaments</strong></span>
                    <span>Gross: <strong>{selectedItemsData.gross.toFixed(3)}g</strong></span>
                    <span>Net Gold: <strong className="text-amber-900 text-xs">{selectedItemsData.net.toFixed(3)}g</strong></span>
                    <span>Market Value: <strong className="text-emerald-800">₹{Math.round(selectedItemsData.valuation).toLocaleString('en-IN')}</strong></span>
                  </div>
                </div>
              )}

              {/* "Pledged In Whose Name" Manual Text Input */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Pledged In Whose Name (Associate Bank Contract Account Name) *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-indigo-600 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={pledgedInName}
                    onChange={(e) => setPledgedInName(e.target.value)}
                    placeholder="e.g. K. Ramesh (Director / Partner / Staff Name registered at Bank)"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-slate-900 font-semibold focus:bg-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Type the exact name under which the pawn ticket/loan is registered at the Associate Bank.
                </p>
              </div>

              {/* Associate Bank & Branch (Synchronized with Masters in real time) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Associate Bank (Masters Synced) *</label>
                  <select
                    value={selectedBank}
                    onChange={handleBankChange}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none font-medium"
                    required
                  >
                    {combinedBanks.map(b => (
                      <option key={b.name} value={b.name}>
                        {b.name} ({b.baseRatePa}% p.a.)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Branch</label>
                  <input
                    type="text"
                    value={bankBranch}
                    onChange={(e) => setBankBranch(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              {/* Bank Sanction Amount & Rate */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Sanction Amount (₹) *</label>
                  <input
                    type="number"
                    value={bankSanctionAmount}
                    onChange={(e) => setBankSanctionAmount(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-blue-900 font-mono font-bold focus:bg-white focus:border-blue-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Interest Rate (% p.a.) *</label>
                  <input
                    type="number"
                    step="0.05"
                    value={bankRatePa}
                    onChange={(e) => setBankRatePa(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:border-blue-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              {/* Loan Reference & Due Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Loan Reference No *</label>
                  <input
                    type="text"
                    value={bankLoanRef}
                    onChange={(e) => setBankLoanRef(e.target.value)}
                    placeholder="e.g. IB-GL-40192"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:border-blue-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Due Date</label>
                  <input
                    type="date"
                    value={bankDueDate}
                    onChange={(e) => setBankDueDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Payment Mode & UTR */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Disbursement Inflow Mode *</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {['bank', 'cash', 'upi', 'card'].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setPaymentMode(mode)}
                        className={`py-2 rounded-lg border text-[11px] font-bold uppercase transition-all cursor-pointer ${
                          paymentMode === mode
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">UTR / Bank Ref (Optional)</label>
                  <input
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="NEFT / RTGS / UTR Ref"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {currentPledge && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-mono space-y-1">
                  <span className="font-bold text-emerald-900 block font-sans">Arbitrage Spread Preview:</span>
                  <div className="flex justify-between">
                    <span>Customer Rate: {customerRatePa}% p.a.</span>
                    <span>Bank Rate: {bankRatePa}% p.a.</span>
                    <strong className="text-emerald-800">Net Spread: +{spreadMargin.toFixed(2)}% p.a.</strong>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer">
                  {isSubmitting ? 'Recording Repledge...' : 'Confirm Bank Repledge'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REPLEDGE PAYMENT MODAL (Interest / Principal / Settled) */}
      {payingRepledge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-600" />
                Repledge Bank Payment ({payingRepledge.repledge_no})
              </h3>
              <button type="button" onClick={() => setPayingRepledge(null)} className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayment} className="space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex justify-between text-slate-600 font-mono">
                  <span>Packet: <strong>{payingRepledge.pledge_no}</strong></span>
                  <span>Bank: <strong>{payingRepledge.bank_name}</strong></span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-600">Pledged In Name:</span>
                  <strong className="text-indigo-900">{payingRepledge.pledged_in_name || payingRepledge.customer_name}</strong>
                </div>
                <div className="flex justify-between font-mono pt-1 border-t border-slate-200">
                  <span className="text-slate-600">Current Bank Principal Balance:</span>
                  <strong className="text-blue-900 text-sm">₹{Number(payingRepledge.current_bank_loan_balance !== undefined ? payingRepledge.current_bank_loan_balance : payingRepledge.bank_loan_amount).toLocaleString('en-IN')}</strong>
                </div>
              </div>

              {/* Dynamic Date & Total Days Calculation Strip */}
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-blue-900 border-b border-blue-200/60 pb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-700" />
                    Bank Payment Date &amp; Days Elapsed
                  </span>
                  <span className="px-2 py-0.5 rounded bg-blue-600 text-white font-mono text-[10px]">
                    {paymentDaysAndInterest.totalDays} Days in Bank
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="block text-[10px] text-slate-500 font-semibold mb-0.5">Repledge Date</span>
                    <div className="font-mono font-bold text-slate-800 bg-white px-2 py-1.5 rounded border border-blue-100">
                      {payingRepledge.repledge_date || 'N/A'}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] text-blue-950 font-bold mb-0.5">
                      Payment Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={paymentForm.payment_date}
                      onChange={(e) => setPaymentForm(prev => ({ ...prev, payment_date: e.target.value }))}
                      className="w-full font-mono font-bold text-blue-950 bg-white px-2 py-1 rounded border border-blue-300 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-blue-200 text-xs font-mono">
                  <div className="text-slate-600">
                    <span>Calculated Bank Interest ({payingRepledge.bank_interest_rate_pa || 8.5}% p.a.):</span>
                    <strong className="text-emerald-700 font-bold ml-1">₹{paymentDaysAndInterest.calculatedInterest.toLocaleString('en-IN')}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentForm(prev => ({
                        ...prev,
                        amount: String(prev.type === 'settled' ? Number(paymentDaysAndInterest.currentBal) + paymentDaysAndInterest.calculatedInterest : paymentDaysAndInterest.calculatedInterest)
                      }));
                    }}
                    className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                    title="Apply calculated bank interest"
                  >
                    Apply Interest
                  </button>
                </div>
              </div>

              {/* Payment Mode Selection: Interest / Principal / Settled */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Payment Category *</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'interest', label: 'Interest Only' },
                    { id: 'principal', label: 'Part Principal' },
                    { id: 'settled', label: 'Full Settlement' }
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        const curBal = Number(payingRepledge.current_bank_loan_balance !== undefined ? payingRepledge.current_bank_loan_balance : payingRepledge.bank_loan_amount);
                        const dueInt = Math.round((curBal * (Number(payingRepledge.bank_interest_rate_pa || 8.5) / 100)) / 12);
                        setPaymentForm(prev => ({
                          ...prev,
                          type: cat.id,
                          amount: cat.id === 'interest' ? String(dueInt) : cat.id === 'settled' ? String(curBal + dueInt) : ''
                        }));
                      }}
                      className={`py-2 px-1 rounded-lg border text-center text-[11px] font-bold transition-all cursor-pointer ${
                        paymentForm.type === cat.id
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount Entry */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Payment Amount to Bank (₹) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                  placeholder="Enter payment amount"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-emerald-950 font-mono font-bold text-base focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {/* Handled By / Person Name */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Handled By (Staff / Person Making Payment) *
                </label>
                <input
                  type="text"
                  required
                  value={paymentForm.handled_by}
                  onChange={(e) => setPaymentForm({ ...paymentForm, handled_by: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-medium focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {/* Payment Mode & UTR */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payment Mode *</label>
                  <select
                    value={paymentForm.payment_mode}
                    onChange={(e) => setPaymentForm({ ...paymentForm, payment_mode: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 font-medium"
                  >
                    <option value="bank">Bank / RTGS / NEFT</option>
                    <option value="cash">Cash Outflow</option>
                    <option value="upi">UPI / Online</option>
                    <option value="card">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">UTR / Ref #</label>
                  <input
                    type="text"
                    value={paymentForm.transaction_ref}
                    onChange={(e) => setPaymentForm({ ...paymentForm, transaction_ref: e.target.value })}
                    placeholder="UTR / Cheque Ref"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setPayingRepledge(null)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">
                  {isSubmitting ? 'Recording Payment...' : 'Record Payment & Print Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RELEASE FROM BANK MODAL (Item Selection + Who Went) */}
      {releasingRepledge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-indigo-600" />
                Redeem &amp; Retrieve Jewels from Bank ({releasingRepledge.repledge_no})
              </h3>
              <button type="button" onClick={() => setReleasingRepledge(null)} className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmRelease} className="space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 space-y-1">
                <div className="flex justify-between font-mono">
                  <span>Packet: <strong>{releasingRepledge.pledge_no}</strong></span>
                  <span>Bank: <strong>{releasingRepledge.bank_name}</strong></span>
                </div>
                <div className="flex justify-between font-mono">
                  <span>Pledged In Name:</span>
                  <strong>{releasingRepledge.pledged_in_name || releasingRepledge.customer_name}</strong>
                </div>
                <div className="flex justify-between font-mono border-t border-blue-200 pt-1">
                  <span>Bank Loan Balance:</span>
                  <strong>₹{Number(releasingRepledge.current_bank_loan_balance || releasingRepledge.bank_loan_amount || 0).toLocaleString('en-IN')}</strong>
                </div>
              </div>

              {/* Dynamic Date & Total Days Calculation Strip */}
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-indigo-950 border-b border-indigo-200/60 pb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-indigo-700" />
                    Bank Redemption &amp; Release Timeline
                  </span>
                  <span className="px-2 py-0.5 rounded bg-indigo-600 text-white font-mono text-[10px]">
                    {releaseDaysAndInterest.totalDays} Days in Bank
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="block text-[10px] text-slate-500 font-semibold mb-0.5">Repledge Date</span>
                    <div className="font-mono font-bold text-slate-800 bg-white px-2 py-1.5 rounded border border-indigo-100">
                      {releasingRepledge.repledge_date || 'N/A'}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] text-indigo-950 font-bold mb-0.5">
                      Release Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={releaseForm.release_date}
                      onChange={(e) => setReleaseForm(prev => ({ ...prev, release_date: e.target.value }))}
                      className="w-full font-mono font-bold text-indigo-950 bg-white px-2 py-1 rounded border border-indigo-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-indigo-200 text-xs font-mono">
                  <div className="text-slate-600">
                    <span>Calculated Bank Interest ({releasingRepledge.bank_interest_rate_pa || 8.5}% p.a.):</span>
                    <strong className="text-emerald-700 font-bold ml-1">₹{releaseDaysAndInterest.calculatedInterest.toLocaleString('en-IN')}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReleaseForm(prev => ({ ...prev, bank_interest_paid: String(releaseDaysAndInterest.calculatedInterest) }));
                    }}
                    className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                    title="Apply calculated bank interest"
                  >
                    Apply Interest
                  </button>
                </div>
              </div>

              {/* Items Being Released */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Select Repledged Jewels Being Released From Bank Custody *
                </label>
                <div className="border border-slate-200 rounded-xl overflow-hidden max-h-36 overflow-y-auto bg-slate-50">
                  {Array.isArray(releasingRepledge.items) && releasingRepledge.items.length > 0 ? (
                    <table className="w-full text-[11px]">
                      <tbody className="divide-y divide-slate-200 font-mono">
                        {releasingRepledge.items.map((it, idx) => {
                          const isChecked = releaseForm.released_item_ids.includes(it.id);
                          return (
                            <tr
                              key={it.id || idx}
                              onClick={() => {
                                setReleaseForm(prev => ({
                                  ...prev,
                                  released_item_ids: isChecked
                                    ? prev.released_item_ids.filter(id => id !== it.id)
                                    : [...prev.released_item_ids, it.id]
                                }));
                              }}
                              className={`cursor-pointer ${isChecked ? 'bg-indigo-50/80 font-bold' : ''}`}
                            >
                              <td className="p-2 text-center w-8">
                                {isChecked ? <CheckSquare className="w-4 h-4 text-indigo-600 inline" /> : <Square className="w-4 h-4 text-slate-400 inline" />}
                              </td>
                              <td className="p-2 font-sans">{it.item_description || it.item_type}</td>
                              <td className="p-2 text-right">{Number(it.gross_weight || 0).toFixed(3)}g</td>
                              <td className="p-2 text-right text-amber-900">{Number(it.net_weight || 0).toFixed(3)}g</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <div className="p-2 text-slate-500 font-mono text-center">
                      All packet jewels ({releasingRepledge.gold_weight_grams}g net) will be returned to vault.
                    </div>
                  )}
                </div>
              </div>

              {/* Who Went / Handled By (Person Name) */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Who Went / Handled By (Person Name who retrieved packet from Bank) *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-indigo-600 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={releaseForm.handled_by}
                    onChange={(e) => setReleaseForm({ ...releaseForm, handled_by: e.target.value })}
                    placeholder="e.g. M. Sundaram (Field Appraiser / Staff)"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-slate-900 font-semibold focus:bg-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Return Vault Locker *</label>
                  <input
                    type="text"
                    required
                    value={releaseForm.return_vault_location}
                    onChange={(e) => setReleaseForm({ ...releaseForm, return_vault_location: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono font-medium"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Interest Paid (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={releaseForm.bank_interest_paid}
                    onChange={(e) => setReleaseForm({ ...releaseForm, bank_interest_paid: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Settlement Payment Mode *</label>
                  <select
                    value={releaseForm.payment_mode}
                    onChange={(e) => setReleaseForm({ ...releaseForm, payment_mode: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-medium"
                  >
                    <option value="bank">Bank Transfer / NEFT</option>
                    <option value="cash">Cash In Hand</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card / Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Transaction Ref (Optional)</label>
                  <input
                    type="text"
                    value={releaseForm.transaction_ref}
                    onChange={(e) => setReleaseForm({ ...releaseForm, transaction_ref: e.target.value })}
                    placeholder="UTR / Cheque No"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setReleasingRepledge(null)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer">
                  {isSubmitting ? 'Retrieving Jewels...' : 'Confirm Release & Print Gatepass'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW REPLEDGE MODAL */}
      {viewingRepledge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-600" />
                Repledge Dossier ({viewingRepledge.repledge_no})
              </h3>
              <button onClick={() => setViewingRepledge(null)} className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] uppercase text-slate-500 font-bold block">Borrower &amp; Packet</span>
                  <span className="font-bold text-slate-900 block">{viewingRepledge.customer_name}</span>
                  <span className="font-mono text-amber-900 font-bold">{viewingRepledge.pledge_no}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-500 font-bold block">Pledged In Whose Name</span>
                  <span className="font-bold text-indigo-900 bg-indigo-50 px-1.5 py-0.5 rounded inline-block">
                    {viewingRepledge.pledged_in_name || viewingRepledge.customer_name || 'Staff Authorized'}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <span className="text-[10px] uppercase text-slate-500 font-bold block">Associate Bank Details</span>
                <span className="font-bold text-slate-900 text-sm block">{viewingRepledge.bank_name}</span>
                <span className="text-slate-600 block">{viewingRepledge.bank_branch}</span>
                <span className="text-[11px] text-blue-700 font-mono block">Bank Loan Ref: {viewingRepledge.bank_loan_ref_no}</span>
              </div>

              <div className="grid grid-cols-3 gap-2 p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-center font-mono">
                <div>
                  <span className="text-[10px] text-emerald-800 block">Bank Rate</span>
                  <span className="font-bold text-slate-900">{viewingRepledge.bank_interest_rate_pa}% p.a.</span>
                </div>
                <div>
                  <span className="text-[10px] text-emerald-800 block">Customer Rate</span>
                  <span className="font-bold text-slate-900">{viewingRepledge.customer_interest_rate_pa || 18}% p.a.</span>
                </div>
                <div>
                  <span className="text-[10px] text-emerald-800 block">Net Profit Margin</span>
                  <span className="font-black text-emerald-800">+{viewingRepledge.profit_margin_pa}% p.a.</span>
                </div>
              </div>

              <div className="flex justify-between items-center text-slate-600 font-mono py-1 px-1 border-t border-slate-100">
                <span>Repledge Date: <strong>{viewingRepledge.repledge_date}</strong></span>
                <span>Bank Maturity: <strong>{viewingRepledge.bank_due_date}</strong></span>
              </div>

              {/* Payment History if any */}
              {Array.isArray(viewingRepledge.payment_history) && viewingRepledge.payment_history.length > 0 && (
                <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                  <span className="font-bold text-slate-800 block mb-1">Repledge Bank Payment History:</span>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto font-mono text-[11px]">
                    {viewingRepledge.payment_history.map((pay, pIdx) => (
                      <div key={pIdx} className="flex justify-between items-center p-1.5 bg-white rounded border border-slate-200">
                        <span>{pay.date} · {pay.type?.toUpperCase()}</span>
                        <strong className="text-emerald-800">₹{Number(pay.total_amount).toLocaleString()}</strong>
                        <span className="text-[10px] text-slate-500">Bal: ₹{Number(pay.remaining_balance).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Staff Redemption Guidance */}
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs space-y-1">
                <strong className="text-amber-900 font-bold flex items-center gap-1.5 font-sans">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-700" />
                  Staff Redemption Guidance (அடகு மீட்பு வழிகாட்டல்)
                </strong>
                <p className="text-[11px] text-slate-700 font-sans leading-relaxed">
                  When borrower <strong>{viewingRepledge.customer_name}</strong> settles packet <strong>{viewingRepledge.pledge_no}</strong>, this jewelry is pledged with <strong>{viewingRepledge.bank_name} ({viewingRepledge.bank_branch})</strong> under Ref <strong>#{viewingRepledge.bank_loan_ref_no}</strong> in the name of <strong>{viewingRepledge.pledged_in_name || viewingRepledge.customer_name}</strong>.
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                onClick={() => setViewingRepledge(null)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT REPLEDGE MODAL */}
      {editingRepledge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-600" />
                Edit Repledge ({editingRepledge.repledge_no})
              </h3>
              <button onClick={() => setEditingRepledge(null)} className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer">✕</button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Pledged In Whose Name</label>
                <input
                  type="text"
                  value={editForm.pledged_in_name}
                  onChange={(e) => setEditForm({ ...editForm, pledged_in_name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Bank Name</label>
                <input
                  type="text"
                  value={editForm.bank_name}
                  onChange={(e) => setEditForm({ ...editForm, bank_name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Ref No</label>
                  <input
                    type="text"
                    value={editForm.bank_loan_ref_no}
                    onChange={(e) => setEditForm({ ...editForm, bank_loan_ref_no: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sanction Amount (₹)</label>
                  <input
                    type="number"
                    value={editForm.bank_loan_amount}
                    onChange={(e) => setEditForm({ ...editForm, bank_loan_amount: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono font-bold focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Rate (% p.a.)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={editForm.bank_interest_rate_pa}
                    onChange={(e) => setEditForm({ ...editForm, bank_interest_rate_pa: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Due Date</label>
                  <input
                    type="date"
                    value={editForm.bank_due_date}
                    onChange={(e) => setEditForm({ ...editForm, bank_due_date: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Notes / Remarks</label>
                <textarea
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setEditingRepledge(null)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer">
                  Update Repledge Terms
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRM VOID MODAL */}
      {confirmVoidRepledge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4">
            <h3 className="font-extrabold text-base text-slate-900">Void Repledge {confirmVoidRepledge.repledge_no}?</h3>
            <p className="text-xs text-slate-600">
              Pledged packet <strong>{confirmVoidRepledge.pledge_no}</strong> will be restored to branch vault custody.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setConfirmVoidRepledge(null)} className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">Cancel</button>
              <button type="button" onClick={handleConfirmDeleteRepledge} className="px-4 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white cursor-pointer">Void Record</button>
            </div>
          </div>
        </div>
      )}

      {/* Instant Printable & Shareable Repledge Receipt Modal */}
      {activeReceipt && (
        <RepledgeReceiptModal
          receipt={activeReceipt}
          company={activeCompany}
          onClose={() => setActiveReceipt(null)}
        />
      )}

      {/* BATCH DATA IMPORT MODAL (CSV & EXCEL) */}
      <DataImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        type="repledge"
        companyId={activeCompanyId}
        onImportSuccess={() => {
          if (typeof onRefreshData === 'function') onRefreshData();
        }}
      />
    </div>
  );
}
