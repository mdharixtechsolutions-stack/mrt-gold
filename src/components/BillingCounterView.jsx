import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Barcode,
  Camera,
  Receipt,
  CheckCircle2,
  PackageOpen,
  Printer,
  FileText,
  AlertCircle,
  AlertTriangle,
  Building2,
  Coins,
  User,
  Phone,
  ShieldCheck,
  Eye,
  RefreshCw,
  Scale,
  X,
  CreditCard,
  Clock,
  ArrowRight,
  Calendar
} from 'lucide-react';
import { api } from '../services/api.js';
import BarcodeScannerModal from './BarcodeScannerModal.jsx';
import SignaturePad from './SignaturePad.jsx';
import WhatsAppShareButton from './WhatsAppShareButton.jsx';
import IndicInput from './IndicInput.jsx';
import { buildRepaymentReceiptMessage, buildPledgeReceiptMessage } from '../utils/whatsappUtils.js';
import { exportToPDF, exportReceiptToPDF } from '../utils/exportUtils.js';
import RepledgeReceiptModal from './RepledgeReceiptModal.jsx';

function formatINR(val) {
  return '₹' + Math.round(Number(val) || 0).toLocaleString('en-IN');
}

const PAYMENT_MODES = [
  { id: 'cash', label: 'Cash' },
  { id: 'bank', label: 'Bank / NEFT' },
  { id: 'upi', label: 'UPI / QR' },
  { id: 'card', label: 'Card / POS' }
];

export default function BillingCounterView({
  pledges = [],
  customers = [],
  repayments = [],
  repledges = [],
  associates = [],
  authUser = null,
  initialCategory = 'pledge',
  companies = [],
  activeCompanyId = 'all',
  companyProfile = {},
  goldRates = {},
  onRefreshData,
  onSelectPledge,
  onOpenBillingView
}) {
  // Billing Master Category: 'pledge' (Customer Inflow) vs 'repledge' (Associate Bank Outflow)
  const [billingCategory, setBillingCategory] = useState(initialCategory || 'pledge');

  useEffect(() => {
    if (initialCategory) {
      setBillingCategory(initialCategory);
    }
  }, [initialCategory]);

  // Unified Lookup & Barcode Scan State (Pledge Mode)
  const [searchQuery, setSearchQuery] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [showCameraScanner, setShowCameraScanner] = useState(false);

  // Selected Loan & Live Fresh Details (Pledge Mode)
  const [selectedPledgeId, setSelectedPledgeId] = useState(null);
  const [freshLoan, setFreshLoan] = useState(null);
  const [loadingLoan, setLoadingLoan] = useState(false);

  // Billing Action Mode: 'receipt' | 'settled' | 'part_release'
  const [actionMode, setActionMode] = useState('receipt');

  // Shared Company & Feedback State
  const defaultCompanyId =
    activeCompanyId && activeCompanyId !== 'all'
      ? Number(activeCompanyId)
      : (companies.find((c) => c.is_default)?.id || companies[0]?.id || 1);
  const [selectedCompanyId, setSelectedCompanyId] = useState(defaultCompanyId);
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [generatedReceipt, setGeneratedReceipt] = useState(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  // Repledge Billing Desk States
  const [selectedRepledgeId, setSelectedRepledgeId] = useState(null);
  const [repledgeSearch, setRepledgeSearch] = useState('');
  const [showRepledgeDropdown, setShowRepledgeDropdown] = useState(false);
  const [repledgePaymentDate, setRepledgePaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [repledgeActionMode, setRepledgeActionMode] = useState('interest'); // 'interest' | 'principal' | 'settled'
  const [repledgeAmount, setRepledgeAmount] = useState('');
  const [repledgePaymentMode, setRepledgePaymentMode] = useState('bank');
  const [repledgeRef, setRepledgeRef] = useState('');
  const [repledgeHandledBy, setRepledgeHandledBy] = useState(authUser?.name || authUser?.full_name || 'Staff Authorized');
  const [repledgeRemarks, setRepledgeRemarks] = useState('');
  const [activeRepledgeReceipt, setActiveRepledgeReceipt] = useState(null);

  // Active Date & Live Dynamic Interest Quote State
  const todayIso = new Date().toISOString().split('T')[0];
  const [paymentDate, setPaymentDate] = useState(todayIso);
  const [liveQuote, setLiveQuote] = useState(null);
  const [loadingQuote, setLoadingQuote] = useState(false);

  // Mode 1: Receipt Form State
  const [receiptSubType, setReceiptSubType] = useState('interest_only'); // 'interest_only' | 'part_principal' | 'emi_installment'
  const [receiptInterestAmt, setReceiptInterestAmt] = useState(0);
  const [receiptPrincipalAmt, setReceiptPrincipalAmt] = useState(0);
  const [receiptPenaltyAmt, setReceiptPenaltyAmt] = useState(0);
  const [receiptDiscountAmt, setReceiptDiscountAmt] = useState(0);
  const [receiptPaymentMode, setReceiptPaymentMode] = useState('cash');
  const [receiptRef, setReceiptRef] = useState('');
  const [receiptRemarks, setReceiptRemarks] = useState('');

  // Mode 2: Settled (Full Settlement) Form State
  const [settleInterestAmt, setSettleInterestAmt] = useState(0);
  const [settlePenaltyAmt, setSettlePenaltyAmt] = useState(0);
  const [settleDiscountAmt, setSettleDiscountAmt] = useState(0);
  const [settlePaymentMode, setSettlePaymentMode] = useState('cash');
  const [settleRef, setSettleRef] = useState('');
  const [settleRemarks, setSettleRemarks] = useState('Full loan settlement & gold ornament release');
  const [settleSignature, setSettleSignature] = useState('');

  // Mode 3: Part Items Release Form State
  const [selectedReleaseIds, setSelectedReleaseIds] = useState([]);
  const [partPrincipalAmt, setPartPrincipalAmt] = useState(0);
  const [partInterestAmt, setPartInterestAmt] = useState(0);
  const [partPaymentMode, setPartPaymentMode] = useState('cash');
  const [partRef, setPartRef] = useState('');
  const [partRemarks, setPartRemarks] = useState('');
  const [partSignature, setPartSignature] = useState('');

  // Auto-select first active repledge on mount
  useEffect(() => {
    if (!selectedRepledgeId && repledges.length > 0) {
      const firstActive = repledges.find((r) => r.status !== 'released') || repledges[0];
      if (firstActive?.id) {
        setSelectedRepledgeId(firstActive.id);
        const curBal = Number(firstActive.current_bank_loan_balance !== undefined ? firstActive.current_bank_loan_balance : firstActive.bank_loan_amount) || 0;
        const dueInt = Math.round((curBal * (Number(firstActive.bank_interest_rate_pa || 8.5) / 100)) / 12);
        setRepledgeAmount(String(dueInt));
      }
    }
  }, [repledges, selectedRepledgeId]);

  const selectedRepledge = useMemo(() => {
    return repledges.find((r) => Number(r.id) === Number(selectedRepledgeId)) || null;
  }, [repledges, selectedRepledgeId]);

  // Dynamic calculations for selected repledge & payment date
  const selectedRepledgeCalc = useMemo(() => {
    if (!selectedRepledge) return { totalDays: 0, calculatedInterest: 0, curBal: 0, bankRate: 8.5 };
    const repDate = selectedRepledge.repledge_date || todayIso;
    const payDate = repledgePaymentDate || todayIso;
    const dRep = new Date(repDate);
    const dPay = new Date(payDate);
    const utcRep = Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate());
    const utcPay = Date.UTC(dPay.getFullYear(), dPay.getMonth(), dPay.getDate());
    const totalDays = Math.max(0, Math.floor((utcPay - utcRep) / 86400000));

    const curBal = Number(selectedRepledge.current_bank_loan_balance !== undefined ? selectedRepledge.current_bank_loan_balance : selectedRepledge.bank_loan_amount) || 0;
    const bankRate = Number(selectedRepledge.bank_interest_rate_pa || 8.5);
    const dailyRate = (bankRate / 100) / 365;
    const calculatedInterest = Math.round(curBal * dailyRate * totalDays);
    return { totalDays, calculatedInterest, curBal, bankRate };
  }, [selectedRepledge, repledgePaymentDate, todayIso]);

  // Filtered repledge list for lookup
  const filteredRepledgesList = useMemo(() => {
    const q = repledgeSearch.trim().toLowerCase();
    if (!q) return repledges.slice(0, 10);
    return repledges.filter((r) => {
      return (
        r.repledge_no?.toLowerCase().includes(q) ||
        r.pledge_no?.toLowerCase().includes(q) ||
        r.bank_name?.toLowerCase().includes(q) ||
        r.bank_loan_ref_no?.toLowerCase().includes(q) ||
        r.pledged_in_name?.toLowerCase().includes(q) ||
        r.customer_name?.toLowerCase().includes(q)
      );
    }).slice(0, 12);
  }, [repledges, repledgeSearch]);

  const handleSelectRepledge = (rep) => {
    if (!rep?.id) return;
    setSelectedRepledgeId(rep.id);
    setShowRepledgeDropdown(false);
    const curBal = Number(rep.current_bank_loan_balance !== undefined ? rep.current_bank_loan_balance : rep.bank_loan_amount) || 0;
    const bankRate = Number(rep.bank_interest_rate_pa || 8.5);
    const dailyRate = (bankRate / 100) / 365;
    const repDate = rep.repledge_date || todayIso;
    const payDate = repledgePaymentDate || todayIso;
    const dRep = new Date(repDate);
    const dPay = new Date(payDate);
    const totalDays = Math.max(0, Math.floor((Date.UTC(dPay.getFullYear(), dPay.getMonth(), dPay.getDate()) - Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate())) / 86400000));
    const calcInt = Math.round(curBal * dailyRate * totalDays);
    setRepledgeAmount(String(calcInt > 0 ? calcInt : Math.round((curBal * (bankRate / 100)) / 12)));
    setFeedback({
      type: 'success',
      message: `Loaded bank repledge ${rep.repledge_no} (${rep.bank_name} • Ref ${rep.bank_loan_ref_no}) for Associate Bank Billing.`
    });
  };

  const handleRepledgeSubmit = async (e) => {
    e.preventDefault();
    if (!selectedRepledge) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.payRepledge(selectedRepledge.id, {
        type: repledgeActionMode,
        amount: Number(repledgeAmount) || 0,
        payment_date: repledgePaymentDate,
        total_days: selectedRepledgeCalc.totalDays,
        payment_mode: repledgePaymentMode,
        transaction_ref: repledgeRef.trim(),
        handled_by: repledgeHandledBy.trim(),
        remarks: repledgeRemarks.trim()
      });
      setFeedback({
        type: 'success',
        message: `Bank payment of ₹${Number(repledgeAmount).toLocaleString('en-IN')} recorded for ${selectedRepledge.repledge_no} at ${selectedRepledge.bank_name}. Accounts synced in real time.`
      });
      if (res?.receipt) {
        setActiveRepledgeReceipt(res.receipt);
      }
      if (onRefreshData) onRefreshData();
    } catch (err) {
      setFeedback({ type: 'error', message: 'Repledge payment failed: ' + err.message });
    } finally {
      setSubmitting(false);
    }
  };

  // Auto-select first active pledge on initial mount if none selected
  useEffect(() => {
    if (!selectedPledgeId && pledges.length > 0) {
      const firstActive = pledges.find((p) => p.status !== 'closed') || pledges[0];
      if (firstActive?.id) setSelectedPledgeId(firstActive.id);
    }
  }, [pledges, selectedPledgeId]);

  // Fetch fresh backend details whenever selectedPledgeId changes
  useEffect(() => {
    if (!selectedPledgeId) {
      setFreshLoan(null);
      return;
    }
    let cancelled = false;
    setLoadingLoan(true);
    api
      .getPledgeById(selectedPledgeId)
      .then((data) => {
        if (!cancelled && data) setFreshLoan(data);
      })
      .catch(() => {
        // Fallback cleanly to list data
      })
      .finally(() => {
        if (!cancelled) setLoadingLoan(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPledgeId]);

  const selectedPledge = useMemo(() => {
    const fromList = pledges.find((p) => Number(p.id) === Number(selectedPledgeId)) || null;
    if (!fromList && !freshLoan) return null;
    const base = freshLoan && Number(freshLoan.id) === Number(selectedPledgeId)
      ? { ...(fromList || {}), ...freshLoan }
      : fromList;
    if (!base) return null;

    const matchedCust =
      base.customer ||
      customers.find((c) => Number(c.id) === Number(base.customer_id)) ||
      null;

    const globalMatched = repayments.filter(
      (r) => Number(r.pledge_id) === Number(base.id) || r.pledge_no === base.pledge_no
    );
    const repMap = new Map();
    if (Array.isArray(base.repayments)) {
      base.repayments.forEach((r) => { if (r.id || r.receipt_no) repMap.set(r.id || r.receipt_no, r); });
    }
    globalMatched.forEach((r) => { if (r.id || r.receipt_no) repMap.set(r.id || r.receipt_no, r); });
    const matchedReps = Array.from(repMap.values());

    const activeReps = matchedReps.filter((r) => r.bill_status !== 'cancelled');
    const totalInterestPaid = activeReps.reduce((s, r) => s + Number(r.interest_paid || 0), 0);
    const totalPrincipalPaid = activeReps.reduce((s, r) => s + Number(r.principal_paid || 0), 0);
    const totalCollectedSoFar = activeReps.reduce((s, r) => s + Number(r.total_paid || 0), 0);

    const principalBalance = Number(base.current_principal_balance ?? base.loan_amount ?? 0);
    const grossAccrued = Math.round(principalBalance * (Number(base.interest_rate_monthly || 1.5) / 100));
    const accruedInterest = base.accrued_interest !== undefined && base.accrued_interest !== null
      ? Math.max(0, Number(base.accrued_interest))
      : Math.max(0, grossAccrued - totalInterestPaid);

    return {
      ...base,
      customerName: base.customer_name || matchedCust?.full_name || 'Walk-in Customer',
      customerCode: base.customer_code || matchedCust?.customer_code || `CUST-${base.customer_id || ''}`,
      customerPhone: base.customer_phone || matchedCust?.phone || '',
      customerPhoto: base.customer_photo_url || matchedCust?.photo_url || '',
      repaymentsHistory: matchedReps,
      totalInterestPaid,
      totalPrincipalPaid,
      totalCollectedSoFar,
      principalBalance,
      accruedInterest
    };
  }, [pledges, freshLoan, selectedPledgeId, customers, repayments]);

  // All loans belonging to the same customer for one-click switching
  const customerLoans = useMemo(() => {
    if (!selectedPledge) return [];
    return pledges.filter(
      (p) =>
        Number(p.customer_id) === Number(selectedPledge.customer_id) ||
        (selectedPledge.customerCode && p.customer_code === selectedPledge.customerCode)
    );
  }, [pledges, selectedPledge]);

  // Company entity and name for display, receipt headers, and voucher posting
  const effectiveCompany = useMemo(() => {
    const compFromSelected = companies.find((c) => Number(c.id) === Number(selectedCompanyId));
    if (compFromSelected) return compFromSelected;
    const compFromPledge = companies.find((c) => Number(c.id) === Number(selectedPledge?.company_id));
    if (compFromPledge) return compFromPledge;
    const defaultComp = companies.find((c) => c.is_default);
    if (defaultComp) return defaultComp;
    return companies[0] || companyProfile || {};
  }, [companies, selectedCompanyId, selectedPledge?.company_id, companyProfile]);

  const effectiveCompanyName = useMemo(() => {
    return (
      effectiveCompany?.company_name ||
      companyProfile?.company_name ||
      selectedPledge?.company_name ||
      'MRT Gold Gold Finance'
    );
  }, [effectiveCompany, companyProfile, selectedPledge?.company_name]);

  const prevPledgeIdRef = useRef(null);

  // Sync form defaults whenever the loaded loan changes
  useEffect(() => {
    if (!selectedPledge) return;
    setSelectedCompanyId(Number(selectedPledge.company_id) || defaultCompanyId);

    const isDifferentLoan = prevPledgeIdRef.current !== selectedPledge.id;
    if (isDifferentLoan) {
      prevPledgeIdRef.current = selectedPledge.id;
      setGeneratedReceipt(null);
      setShowReceiptModal(false);
    }

    const isEmi = String(selectedPledge.loan_repayment_type || '').toLowerCase() === 'emi';
    const nextPendingEmi = Array.isArray(selectedPledge.emi_schedule)
      ? selectedPledge.emi_schedule.find((e) => e.status !== 'paid')
      : null;

    if (isEmi && nextPendingEmi) {
      setReceiptSubType('emi_installment');
      setReceiptPrincipalAmt(Math.round(Number(nextPendingEmi.principal_component || 0)));
      setReceiptInterestAmt(Math.round(Number(nextPendingEmi.interest_component || 0)));
    } else {
      setReceiptSubType('interest_only');
      setReceiptInterestAmt(Math.round(selectedPledge.accruedInterest || 0));
      setReceiptPrincipalAmt(0);
    }
    setReceiptPenaltyAmt(0);
    setReceiptDiscountAmt(0);
    setReceiptRef('');
    setReceiptRemarks('');

    setSettleInterestAmt(Math.round(selectedPledge.accruedInterest || 0));
    setSettlePenaltyAmt(0);
    setSettleDiscountAmt(0);
    setSettleRef('');
    setSettleRemarks(`Full settlement & gold release for ${selectedPledge.pledge_no}`);
    setSettleSignature('');

    setSelectedReleaseIds([]);
    setPartPrincipalAmt(0);
    setPartInterestAmt(Math.round(selectedPledge.accruedInterest || 0));
    setPartRef('');
    setPartRemarks('');
    setPartSignature('');
  }, [selectedPledge?.id, selectedPledge?.principalBalance, selectedPledge?.accruedInterest]);

  // Live dynamic interest & total days calculation whenever selected loan or paymentDate changes
  useEffect(() => {
    if (!selectedPledge?.id) {
      setLiveQuote(null);
      return;
    }
    let cancelled = false;
    setLoadingQuote(true);
    api
      .calculateRepaymentQuote({ pledge_id: selectedPledge.id, as_of_date: paymentDate })
      .then((quote) => {
        if (!cancelled && quote) {
          setLiveQuote(quote);
          const computedInt = Math.round(Number(quote.accrued_interest || 0));
          if (actionMode === 'receipt' && receiptSubType === 'interest_only') {
            setReceiptInterestAmt(computedInt);
          } else if (actionMode === 'settled') {
            setSettleInterestAmt(computedInt);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingQuote(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPledge?.id, paymentDate, actionMode, receiptSubType]);

  const loanDateDisplay =
    selectedPledge?.loan_date ||
    selectedPledge?.disbursement_date ||
    selectedPledge?.disbursementDate ||
    todayIso;
  const currentDaysElapsed =
    liveQuote?.days_elapsed !== undefined
      ? liveQuote.days_elapsed
      : (selectedPledge?.days_elapsed || 0);
  const currentCalculatedInterest = Math.round(
    Number(
      liveQuote?.accrued_interest !== undefined
        ? liveQuote.accrued_interest
        : (selectedPledge?.accruedInterest || 0)
    )
  );

  const renderDateAndInterestStrip = (onApply) => (
    <div className="p-3.5 rounded-xl bg-gradient-to-r from-blue-50/90 via-indigo-50/80 to-amber-50/60 border border-blue-200 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-1.5">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-blue-950">
          <Calendar className="w-4 h-4 text-blue-700" />
          <span>Payment Date, Loan Date &amp; Dynamic Interest</span>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <span className="text-slate-600">Current Date:</span>
          <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-800">
            {todayIso}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {/* 1. Loan Date */}
        <div className="bg-white/90 p-2.5 rounded-lg border border-slate-200">
          <span className="text-[10px] uppercase font-bold text-slate-500 block">Loan Date (Disbursed)</span>
          <span className="font-mono font-extrabold text-slate-900 text-xs block mt-0.5">
            {loanDateDisplay}
          </span>
          <span className="text-[10px] text-slate-500">Maturity: {selectedPledge?.due_date || selectedPledge?.dueDate || 'N/A'}</span>
        </div>

        {/* 2. Payment Date (Active Control) */}
        <div className="bg-white p-2.5 rounded-lg border-2 border-blue-500 shadow-2xs">
          <label className="text-[10px] uppercase font-bold text-blue-900 flex items-center justify-between">
            <span>Payment Date</span>
            <span className="text-[9px] text-blue-600 font-normal">Active Input</span>
          </label>
          <input
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            className="w-full mt-1 bg-blue-50/60 border border-blue-300 rounded px-2 py-1 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          />
        </div>

        {/* 3. Total Days Elapsed */}
        <div className="bg-white/90 p-2.5 rounded-lg border border-slate-200 flex flex-col justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Days Elapsed</span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="font-mono font-black text-amber-800 text-base tabular-nums">
                {currentDaysElapsed}
              </span>
              <span className="text-[11px] font-bold text-slate-600">Days</span>
            </div>
          </div>
          {liveQuote?.is_overdue && (
            <span className="text-[10px] font-bold text-red-600">
              Overdue: {liveQuote.overdue_days} days
            </span>
          )}
        </div>
      </div>

      {/* Calculated Interest Display right below */}
      <div className="p-2.5 rounded-lg bg-amber-100/70 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Coins className="w-4 h-4 text-amber-700 shrink-0" />
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] font-bold text-amber-950">
                Calculated Interest ({currentDaysElapsed} Days):
              </span>
              <span className="font-mono font-black text-amber-900 text-sm tabular-nums">
                {formatINR(currentCalculatedInterest)}
              </span>
            </div>
            {liveQuote?.calculation_notes && (
              <p className="text-[10px] text-amber-800 mt-0.5 line-clamp-1">{liveQuote.calculation_notes}</p>
            )}
          </div>
        </div>
        {typeof onApply === 'function' && (
          <button
            type="button"
            onClick={onApply}
            className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-extrabold shadow-2xs whitespace-nowrap cursor-pointer transition-colors"
            title="Apply exact calculated interest into payment field"
          >
            Apply Calculated Interest ({formatINR(currentCalculatedInterest)})
          </button>
        )}
      </div>
    </div>
  );

  // Search suggestions matching Customer ID, Loan No, Pocket/Barcode No, Customer Name, Phone
  const lookupResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pledges.slice(0, 8);
    return pledges
      .filter((p) => {
        return (
          p.pledge_no?.toLowerCase().includes(q) ||
          p.packet_barcode?.toLowerCase().includes(q) ||
          p.customer_code?.toLowerCase().includes(q) ||
          p.customer_name?.toLowerCase().includes(q) ||
          p.customer_phone?.includes(q) ||
          p.item_summary?.toLowerCase().includes(q)
        );
      })
      .slice(0, 10);
  }, [pledges, searchQuery]);

  const handleLoadLoan = (pledgeObj, noticeMsg = '') => {
    if (!pledgeObj?.id) return;
    setSelectedPledgeId(pledgeObj.id);
    setShowDropdown(false);
    setFeedback(
      noticeMsg
        ? { type: 'success', message: noticeMsg }
        : null
    );
  };

  // Manual or USB Barcode Scanner lookup
  const handleBarcodeLookupSubmit = (e) => {
    if (e) e.preventDefault();
    const raw = barcodeInput.trim();
    if (!raw) return;
    const clean = raw.toLowerCase();
    const matched = pledges.find(
      (p) =>
        p.packet_barcode?.toLowerCase() === clean ||
        p.pledge_no?.toLowerCase() === clean ||
        p.customer_code?.toLowerCase() === clean ||
        p.packet_barcode?.toLowerCase().includes(clean) ||
        p.pledge_no?.toLowerCase().includes(clean) ||
        p.customer_code?.toLowerCase().includes(clean) ||
        p.customer_name?.toLowerCase().includes(clean)
    );
    if (matched) {
      handleLoadLoan(
        matched,
        `Auto-loaded loan ${matched.pledge_no} (${matched.customer_name} • ${matched.customer_code}) via barcode/ID lookup.`
      );
      setBarcodeInput('');
    } else {
      setFeedback({
        type: 'error',
        message: `No loan packet or customer matched "${raw}". Try Loan No, Packet Barcode, Customer ID, or Customer Name.`
      });
    }
  };

  // Part-release live ornament calculations
  const activeOrnaments = useMemo(() => {
    if (!selectedPledge || !Array.isArray(selectedPledge.items)) return [];
    return selectedPledge.items.filter((it) => it.status !== 'released');
  }, [selectedPledge]);

  const releasedOrnaments = useMemo(() => {
    if (!selectedPledge || !Array.isArray(selectedPledge.items)) return [];
    return selectedPledge.items.filter((it) => it.status === 'released');
  }, [selectedPledge]);

  const partCalc = useMemo(() => {
    if (!selectedPledge) return null;
    const chosen = activeOrnaments.filter((it) => selectedReleaseIds.includes(Number(it.id)));
    const remaining = activeOrnaments.filter((it) => !selectedReleaseIds.includes(Number(it.id)));
    const totalActiveNet = activeOrnaments.reduce((s, it) => s + Number(it.net_weight || 0), 0);
    const chosenNet = chosen.reduce((s, it) => s + Number(it.net_weight || 0), 0);
    const remainingNet = remaining.reduce((s, it) => s + Number(it.net_weight || 0), 0);
    const ratePerGram = Number(selectedPledge.market_rate_per_gram || goldRates?.rate22k || 7200);
    const remainingValuation = Math.round(remainingNet * ratePerGram);
    const currentBalance = Number(selectedPledge.principalBalance || 0);
    const suggestedPrincipal = totalActiveNet > 0 ? Math.round((chosenNet / totalActiveNet) * currentBalance) : 0;
    const nextBalance = Math.max(0, currentBalance - Math.max(0, Number(partPrincipalAmt) || 0));
    const nextLtv = remainingValuation > 0 ? Number(((nextBalance / remainingValuation) * 100).toFixed(1)) : 0;
    const totalPartPay = Math.max(0, (Number(partPrincipalAmt) || 0) + (Number(partInterestAmt) || 0));
    return {
      chosenCount: chosen.length,
      remainingCount: remaining.length,
      chosenNet,
      remainingNet,
      remainingValuation,
      suggestedPrincipal,
      nextBalance,
      nextLtv,
      totalPartPay
    };
  }, [selectedPledge, activeOrnaments, selectedReleaseIds, partPrincipalAmt, partInterestAmt, goldRates]);

  const handleToggleReleaseOrnament = (itemId) => {
    const idNum = Number(itemId);
    const nextIds = selectedReleaseIds.includes(idNum)
      ? selectedReleaseIds.filter((x) => x !== idNum)
      : [...selectedReleaseIds, idNum];
    setSelectedReleaseIds(nextIds);

    // Auto-pro-rate principal collection proportionally to selected net weight
    if (selectedPledge && activeOrnaments.length > 0) {
      const totalNet = activeOrnaments.reduce((s, it) => s + Number(it.net_weight || 0), 0);
      const selNet = activeOrnaments
        .filter((it) => nextIds.includes(Number(it.id)))
        .reduce((s, it) => s + Number(it.net_weight || 0), 0);
      const suggested = totalNet > 0 ? Math.round((selNet / totalNet) * Number(selectedPledge.principalBalance || 0)) : 0;
      setPartPrincipalAmt(suggested);
    }
  };

  // Switch receipt subtype with intelligent pre-fills
  const handleSelectReceiptSubType = (subId) => {
    setReceiptSubType(subId);
    if (!selectedPledge) return;
    const curPrin = Number(selectedPledge.principalBalance || 0);
    const curInt = Math.round(Number(selectedPledge.accruedInterest || 0));

    if (subId === 'interest_only') {
      setReceiptInterestAmt(curInt);
      setReceiptPrincipalAmt(0);
    } else if (subId === 'principal_only') {
      setReceiptInterestAmt(0);
      setReceiptPrincipalAmt((prev) => (prev > 0 ? Math.min(prev, curPrin) : Math.min(curPrin, 1000)));
    } else if (subId === 'principal_interest') {
      setReceiptInterestAmt(curInt);
      setReceiptPrincipalAmt((prev) => (prev > 0 ? Math.min(prev, curPrin) : Math.min(curPrin, 1000)));
    } else if (subId === 'emi_installment') {
      const isEmi = String(selectedPledge.loan_repayment_type || '').toLowerCase() === 'emi';
      const nextPendingEmi = Array.isArray(selectedPledge.emi_schedule)
        ? selectedPledge.emi_schedule.find((e) => e.status !== 'paid')
        : null;
      if (isEmi && nextPendingEmi) {
        setReceiptPrincipalAmt(Math.round(Number(nextPendingEmi.principal_component || 0)));
        setReceiptInterestAmt(Math.round(Number(nextPendingEmi.interest_component || 0)));
      } else if (Number(selectedPledge.emi_amount) > 0) {
        const totalEmi = Number(selectedPledge.emi_amount);
        const intComp = curInt;
        const prinComp = Math.max(0, totalEmi - intComp);
        setReceiptInterestAmt(intComp);
        setReceiptPrincipalAmt(Math.min(curPrin, prinComp));
      } else {
        setReceiptInterestAmt(curInt);
        setReceiptPrincipalAmt(0);
      }
    }
  };

  // Effective principal & interest values respecting current receipt subtype
  const effectiveReceiptPrin =
    receiptSubType === 'interest_only' ? 0 : Math.max(0, Number(receiptPrincipalAmt) || 0);
  const effectiveReceiptInt =
    receiptSubType === 'principal_only' ? 0 : Math.max(0, Number(receiptInterestAmt) || 0);

  // Computed totals
  const receiptTotalAmount = Math.max(
    0,
    effectiveReceiptPrin +
      effectiveReceiptInt +
      (Number(receiptPenaltyAmt) || 0) -
      (Number(receiptDiscountAmt) || 0)
  );
  const settleTotalAmount = Math.max(
    0,
    (Number(selectedPledge?.principalBalance) || 0) +
      (Number(settleInterestAmt) || 0) +
      (Number(settlePenaltyAmt) || 0) -
      (Number(settleDiscountAmt) || 0)
  );

  // Live recalculated remaining balance calculations reflecting real-time edits
  const liveReceiptRemaining = useMemo(() => {
    if (!selectedPledge) return { principal: 0, interest: 0, netDue: 0 };
    const curPrin = Number(selectedPledge.principalBalance || 0);
    const curInt = Number(selectedPledge.accruedInterest || 0);
    const paidPrin = receiptSubType === 'interest_only' ? 0 : Math.max(0, Number(receiptPrincipalAmt) || 0);
    const paidInt = receiptSubType === 'principal_only' ? 0 : Math.max(0, Number(receiptInterestAmt) || 0);
    const remPrin = Math.max(0, curPrin - paidPrin);
    const remInt = Math.max(0, curInt - paidInt);
    return {
      principal: remPrin,
      interest: remInt,
      netDue: remPrin + remInt
    };
  }, [selectedPledge, receiptSubType, receiptPrincipalAmt, receiptInterestAmt]);

  const liveSettleRemaining = useMemo(() => {
    return { principal: 0, interest: 0, netDue: 0 };
  }, []);

  const livePartRemaining = useMemo(() => {
    if (!selectedPledge) return { principal: 0, interest: 0, netDue: 0 };
    const curPrin = Number(selectedPledge.principalBalance || 0);
    const curInt = Number(selectedPledge.accruedInterest || 0);
    const paidPrin = Math.max(0, Number(partPrincipalAmt) || 0);
    const paidInt = Math.max(0, Number(partInterestAmt) || 0);
    const remPrin = Math.max(0, curPrin - paidPrin);
    const remInt = Math.max(0, curInt - paidInt);
    return {
      principal: remPrin,
      interest: remInt,
      netDue: remPrin + remInt
    };
  }, [selectedPledge, partPrincipalAmt, partInterestAmt]);

  const isClosed = selectedPledge?.status === 'closed';
  const isBankRepledged = selectedPledge?.status === 'repledged' || Boolean(selectedPledge?.repledge_id);

  const refreshLoadedLoan = async () => {
    if (selectedPledgeId) {
      try {
        const refreshed = await api.getPledgeById(selectedPledgeId);
        if (refreshed) setFreshLoan(refreshed);
      } catch {
        // fallback
      }
    }
    if (typeof onRefreshData === 'function') {
      await onRefreshData();
    }
  };

  // Submit Mode 1: Receipt Collection
  const handleSubmitReceipt = async (e) => {
    e.preventDefault();
    if (!selectedPledge || isClosed) return;
    const prinToPay = receiptSubType === 'interest_only' ? 0 : (Number(receiptPrincipalAmt) || 0);
    const intToPay = receiptSubType === 'principal_only' ? 0 : (Number(receiptInterestAmt) || 0);

    if (receiptTotalAmount <= 0) {
      setFeedback({ type: 'error', message: 'Enter an interest or principal amount greater than ₹0 to generate a receipt.' });
      return;
    }
    if (prinToPay > Number(selectedPledge.principalBalance)) {
      setFeedback({ type: 'error', message: 'Principal paid cannot exceed current principal balance. Use Settled mode for full closure.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.recordRepayment({
        pledge_id: selectedPledge.id,
        company_id: Number(selectedCompanyId) || selectedPledge.company_id || 1,
        payment_date: paymentDate,
        payment_type: receiptSubType,
        interest_paid: intToPay,
        principal_paid: prinToPay,
        penalty_paid: Number(receiptPenaltyAmt) || 0,
        discount_amount: Number(receiptDiscountAmt) || 0,
        payment_mode: receiptPaymentMode,
        transaction_ref: receiptRef.trim(),
        remarks: receiptRemarks.trim() || `Billing Counter ${receiptSubType.replace('_', ' ')} receipt`
      });
      const rec = res.receipt || res.repayment || {};
      const generatedTitle =
        receiptSubType === 'interest_only' ? 'Interest Collection Receipt' :
        receiptSubType === 'principal_only' ? 'Part-Principal Collection Receipt' :
        receiptSubType === 'principal_interest' ? 'Principal + Interest Collection Receipt' :
        receiptSubType === 'emi_installment' ? 'EMI / Due Installment Receipt' :
        'Payment Collection Receipt';

      const remPrin = Number(
        rec.remaining_principal !== undefined
          ? rec.remaining_principal
          : (res.pledge?.current_principal_balance !== undefined
              ? res.pledge.current_principal_balance
              : Math.max(0, Number(selectedPledge.principalBalance) - prinToPay))
      );
      const remInt = Number(
        rec.remaining_interest !== undefined
          ? rec.remaining_interest
          : (res.pledge?.accrued_interest !== undefined
              ? res.pledge.accrued_interest
              : Math.max(0, Number(selectedPledge.accruedInterest) - intToPay))
      );
      const totalRem = Number(
        rec.total_remaining_balance !== undefined
          ? rec.total_remaining_balance
          : remPrin + remInt
      );

      const completeReceipt = {
        kind: 'receipt',
        receipt_no: rec.receipt_no || `RCP-${Date.now()}`,
        date: rec.payment_date || new Date().toISOString().split('T')[0],
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        title: generatedTitle,
        sub_type: receiptSubType,
        company_id: Number(selectedCompanyId) || selectedPledge.company_id || 1,
        company_name: effectiveCompanyName,
        company_address: effectiveCompany?.address || companyProfile?.address || '',
        company_phone: effectiveCompany?.phone || companyProfile?.phone || '',
        pledge_id: selectedPledge.id,
        pledge_no: selectedPledge.pledge_no,
        customer_id: selectedPledge.customer_id,
        customer_name: selectedPledge.customerName,
        customer_code: selectedPledge.customerCode,
        customer_phone: selectedPledge.customerPhone,
        payment_mode: rec.payment_mode || receiptPaymentMode,
        transaction_ref: rec.transaction_ref || receiptRef,
        principal_paid: Number(rec.principal_paid ?? prinToPay),
        interest_paid: Number(rec.interest_paid ?? intToPay),
        penalty_paid: Number(rec.penalty_paid || receiptPenaltyAmt || 0),
        discount_amount: Number(rec.discount_amount || receiptDiscountAmt || 0),
        total_paid: Number(rec.total_paid || receiptTotalAmount),
        remaining_principal: remPrin,
        remaining_interest: remInt,
        total_remaining_balance: totalRem,
        rawRepayment: {
          ...rec,
          receipt_no: rec.receipt_no || `RCP-${Date.now()}`,
          pledge_no: selectedPledge.pledge_no,
          customer_name: selectedPledge.customerName,
          payment_date: rec.payment_date || new Date().toISOString().split('T')[0],
          principal_paid: Number(rec.principal_paid ?? prinToPay),
          interest_paid: Number(rec.interest_paid ?? intToPay),
          total_paid: Number(rec.total_paid || receiptTotalAmount),
          remaining_principal: remPrin,
          remaining_interest: remInt,
          total_remaining_balance: totalRem
        }
      };

      setGeneratedReceipt(completeReceipt);
      setShowReceiptModal(true);
      setFeedback({ type: 'success', message: res.message || 'Receipt generated and synced to Accounts, Reports & Dashboard in real time.' });
      if (res.pledge) {
        setFreshLoan(res.pledge);
      }
      setReceiptPrincipalAmt(0);
      setReceiptInterestAmt(0);
      setReceiptPenaltyAmt(0);
      setReceiptDiscountAmt(0);
      setReceiptRef('');
      setReceiptRemarks('');
      await refreshLoadedLoan();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to generate receipt.' });
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Mode 2: Full Settlement (Settled)
  const handleSubmitSettlement = async (e) => {
    e.preventDefault();
    if (!selectedPledge || isClosed) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.recordRepayment({
        pledge_id: selectedPledge.id,
        company_id: Number(selectedCompanyId) || selectedPledge.company_id || 1,
        payment_date: paymentDate,
        payment_type: 'full_settlement',
        interest_paid: Number(settleInterestAmt) || 0,
        principal_paid: Number(selectedPledge.principalBalance) || 0,
        penalty_paid: Number(settlePenaltyAmt) || 0,
        discount_amount: Number(settleDiscountAmt) || 0,
        payment_mode: settlePaymentMode,
        transaction_ref: settleRef.trim(),
        remarks: settleRemarks.trim() || 'Full loan settlement & gold release',
        release_signature_url: settleSignature
      });
      const rec = res.receipt || res.repayment || {};
      const completeSettlementReceipt = {
        kind: 'settled',
        receipt_no: rec.receipt_no || `SET-${Date.now()}`,
        date: rec.payment_date || new Date().toISOString().split('T')[0],
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        title: 'Full Loan Settlement & Gold Release Receipt',
        sub_type: 'full_settlement',
        company_id: Number(selectedCompanyId) || selectedPledge.company_id || 1,
        company_name: effectiveCompanyName,
        company_address: effectiveCompany?.address || companyProfile?.address || '',
        company_phone: effectiveCompany?.phone || companyProfile?.phone || '',
        pledge_id: selectedPledge.id,
        pledge_no: selectedPledge.pledge_no,
        customer_id: selectedPledge.customer_id,
        customer_name: selectedPledge.customerName,
        customer_code: selectedPledge.customerCode,
        customer_phone: selectedPledge.customerPhone,
        payment_mode: rec.payment_mode || settlePaymentMode,
        transaction_ref: rec.transaction_ref || settleRef,
        principal_paid: Number(rec.principal_paid || selectedPledge.principalBalance),
        interest_paid: Number(rec.interest_paid || settleInterestAmt),
        penalty_paid: Number(rec.penalty_paid || settlePenaltyAmt || 0),
        discount_amount: Number(rec.discount_amount || settleDiscountAmt || 0),
        total_paid: Number(rec.total_paid || settleTotalAmount),
        remaining_principal: 0,
        remaining_interest: 0,
        total_remaining_balance: 0,
        rawRepayment: {
          ...rec,
          receipt_no: rec.receipt_no || `SET-${Date.now()}`,
          pledge_no: selectedPledge.pledge_no,
          customer_name: selectedPledge.customerName,
          payment_date: rec.payment_date || new Date().toISOString().split('T')[0],
          principal_paid: Number(rec.principal_paid || selectedPledge.principalBalance),
          interest_paid: Number(rec.interest_paid || settleInterestAmt),
          total_paid: Number(rec.total_paid || settleTotalAmount),
          remaining_principal: 0,
          remaining_interest: 0,
          total_remaining_balance: 0,
          packet_released_from_vault: 1
        }
      };
      setGeneratedReceipt(completeSettlementReceipt);
      setShowReceiptModal(true);
      setFeedback({ type: 'success', message: res.message || `Loan ${selectedPledge.pledge_no} fully settled and closed.` });
      if (res.pledge) {
        setFreshLoan(res.pledge);
      }
      setSettleInterestAmt(0);
      setSettlePenaltyAmt(0);
      setSettleDiscountAmt(0);
      setSettleRef('');
      setSettleRemarks('');
      setSettleSignature('');
      await refreshLoadedLoan();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Full settlement failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Mode 3: Part Items Release
  const handleSubmitPartRelease = async (e) => {
    e.preventDefault();
    if (!selectedPledge || isClosed) return;
    if (isBankRepledged) {
      setFeedback({
        type: 'error',
        message: 'Part Items Release is blocked because this gold packet is currently repledged with a bank. Close the bank repledge first.'
      });
      return;
    }
    if (selectedReleaseIds.length === 0) {
      setFeedback({ type: 'error', message: 'Select at least one gold ornament to release.' });
      return;
    }
    if (selectedReleaseIds.length >= activeOrnaments.length) {
      setFeedback({
        type: 'error',
        message: 'At least one ornament must remain pledged for Part Items Release. Use the "Settled" tab to close the full loan.'
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.partReleasePledge(selectedPledge.id, {
        item_ids: selectedReleaseIds,
        payment_date: paymentDate,
        principal_paid: Math.max(0, Number(partPrincipalAmt) || 0),
        interest_paid: Math.max(0, Number(partInterestAmt) || 0),
        payment_mode: partPaymentMode,
        transaction_ref: partRef.trim(),
        remarks: partRemarks.trim() || 'Part items release processed via Billing Counter',
        release_signature_url: partSignature
      });
      const rec = res.receipt || res.repayment || {};
      const remPrin = Number(
        rec.remaining_principal !== undefined
          ? rec.remaining_principal
          : (res.pledge?.current_principal_balance !== undefined
              ? res.pledge.current_principal_balance
              : Math.max(0, Number(selectedPledge.principalBalance) - Number(partPrincipalAmt || 0)))
      );
      const remInt = Number(
        rec.remaining_interest !== undefined
          ? rec.remaining_interest
          : (res.pledge?.accrued_interest !== undefined
              ? res.pledge.accrued_interest
              : Math.max(0, Number(selectedPledge.accruedInterest) - Number(partInterestAmt || 0)))
      );

      const completePartReleaseReceipt = {
        kind: 'part_release',
        receipt_no: rec.receipt_no || `PRL-${Date.now()}`,
        date: rec.payment_date || new Date().toISOString().split('T')[0],
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        title: 'Part Items Release Receipt',
        sub_type: 'part_release',
        company_id: Number(selectedCompanyId) || selectedPledge.company_id || 1,
        company_name: effectiveCompanyName,
        company_address: effectiveCompany?.address || companyProfile?.address || '',
        company_phone: effectiveCompany?.phone || companyProfile?.phone || '',
        pledge_id: selectedPledge.id,
        pledge_no: selectedPledge.pledge_no,
        customer_id: selectedPledge.customer_id,
        customer_name: selectedPledge.customerName,
        customer_code: selectedPledge.customerCode,
        customer_phone: selectedPledge.customerPhone,
        payment_mode: rec.payment_mode || partPaymentMode,
        transaction_ref: rec.transaction_ref || partRef,
        principal_paid: Number(rec.principal_paid ?? partPrincipalAmt),
        interest_paid: Number(rec.interest_paid ?? partInterestAmt),
        penalty_paid: 0,
        discount_amount: 0,
        total_paid: Number(rec.total_paid ?? ((Number(partPrincipalAmt) || 0) + (Number(partInterestAmt) || 0))),
        remaining_principal: remPrin,
        remaining_interest: remInt,
        total_remaining_balance: remPrin + remInt,
        releasedItems: activeOrnaments.filter((it) => selectedReleaseIds.includes(Number(it.id))),
        rawRepayment: {
          ...rec,
          receipt_no: rec.receipt_no || `PRL-${Date.now()}`,
          pledge_no: selectedPledge.pledge_no,
          customer_name: selectedPledge.customerName,
          payment_date: rec.payment_date || new Date().toISOString().split('T')[0],
          principal_paid: Number(rec.principal_paid ?? partPrincipalAmt),
          interest_paid: Number(rec.interest_paid ?? partInterestAmt),
          total_paid: Number(rec.total_paid ?? ((Number(partPrincipalAmt) || 0) + (Number(partInterestAmt) || 0))),
          remaining_principal: remPrin,
          remaining_interest: remInt,
          total_remaining_balance: remPrin + remInt
        }
      };

      setGeneratedReceipt(completePartReleaseReceipt);
      setShowReceiptModal(true);
      setFeedback({ type: 'success', message: res.message || 'Selected ornaments released & loan valuation recalculated.' });
      if (res.pledge) {
        setFreshLoan(res.pledge);
      }
      setPartPrincipalAmt(0);
      setPartInterestAmt(0);
      setPartRef('');
      setPartRemarks('');
      setPartSignature('');
      await refreshLoadedLoan();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Part Items Release failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  // Download PDF for generated billing receipt
  const handleExportReceiptPdf = (receiptObj) => {
    if (!receiptObj) return;
    try {
      exportReceiptToPDF(
        {
          receipt_no: receiptObj.receipt_no,
          pledge_no: receiptObj.pledge_no || selectedPledge?.pledge_no || '',
          customer_name: receiptObj.customer_name || selectedPledge?.customerName || 'Borrower',
          payment_date: receiptObj.date || new Date().toISOString().slice(0, 10),
          loan_date: selectedPledge?.disbursement_date,
          total_days: receiptObj.total_days || selectedPledge?.days_elapsed,
          principal_paid: receiptObj.principal_paid,
          interest_paid: receiptObj.interest_paid,
          penalty_paid: receiptObj.penalty_paid,
          discount_amount: receiptObj.discount_amount,
          total_paid: receiptObj.total_paid,
          remaining_principal: receiptObj.remaining_principal,
          packet_released_from_vault: receiptObj.kind === 'settled',
          isPartRelease: receiptObj.kind === 'part_release',
          releasedItems: receiptObj.releasedItems || []
        },
        effectiveCompany || companyProfile
      );
    } catch {
      // Graceful fallback to table export
      const compName = receiptObj.company_name || effectiveCompanyName;
      const pledgeNo = receiptObj.pledge_no || selectedPledge?.pledge_no || '-';
      const custName = receiptObj.customer_name || selectedPledge?.customerName || 'Valued Customer';
      const custCode = receiptObj.customer_code || selectedPledge?.customerCode || '';
      const custPhone = receiptObj.customer_phone || selectedPledge?.customerPhone || '-';
      const rows = [
        ['Receipt No', receiptObj.receipt_no],
        ['Date & Time', `${receiptObj.date || ''} ${receiptObj.time || ''}`.trim()],
        ['Company / Branch', compName],
        ['Loan / Pledge No', pledgeNo],
        ['Customer Name', `${custName}${custCode ? ` (${custCode})` : ''}`],
        ['Customer Mobile', custPhone],
        ['Principal Collected', `Rs. ${Math.round(receiptObj.principal_paid || 0).toLocaleString('en-IN')}`],
        ['Interest Collected', `Rs. ${Math.round(receiptObj.interest_paid || 0).toLocaleString('en-IN')}`],
        ...(receiptObj.penalty_paid > 0 ? [['Penalty / Notice Charges', `Rs. ${Math.round(receiptObj.penalty_paid).toLocaleString('en-IN')}`]] : []),
        ...(receiptObj.discount_amount > 0 ? [['Discount / Waiver', `- Rs. ${Math.round(receiptObj.discount_amount).toLocaleString('en-IN')}`]] : []),
        ['Total Amount Paid (This Bill)', `Rs. ${Math.round(receiptObj.total_paid || 0).toLocaleString('en-IN')}`],
        ['Payment Mode', `${String(receiptObj.payment_mode || 'Cash').toUpperCase()}${receiptObj.transaction_ref ? ` (${receiptObj.transaction_ref})` : ''}`],
        ['Updated Remaining Principal', `Rs. ${Math.round(receiptObj.remaining_principal || 0).toLocaleString('en-IN')}`],
        ['Updated Remaining Interest', `Rs. ${Math.round(receiptObj.remaining_interest || 0).toLocaleString('en-IN')}`],
        ['Total Remaining Balance Due', `Rs. ${Math.round(receiptObj.total_remaining_balance ?? (Number(receiptObj.remaining_principal || 0) + Number(receiptObj.remaining_interest || 0))).toLocaleString('en-IN')}`]
      ];
      if (Array.isArray(receiptObj.releasedItems) && receiptObj.releasedItems.length > 0) {
        rows.push([
          'Released Ornaments',
          receiptObj.releasedItems.map((it) => `${it.quantity || 1}x ${it.item_type} (${Number(it.net_weight || 0).toFixed(2)}g)`).join(', ')
        ]);
      }
      exportToPDF({
        filenameBase: `MRT Gold_${receiptObj.receipt_no}`,
        title: receiptObj.title || 'Official Payment Receipt',
        subtitle: `Company: ${compName}`,
        companyName: compName,
        dateRangeLabel: receiptObj.date,
        headers: ['Particulars', 'Details'],
        rows,
        orientation: 'portrait'
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
              DEDICATED BILLING COUNTER
            </span>
            <span className="text-slate-500 text-xs">Receipt · Settled · Part Items Release</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <Receipt className="w-6 h-6 text-indigo-600" />
            <span>Billing Counter &amp; Settlement Desk</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Lookup any loan by Customer ID, Loan No, Pocket/Barcode No, or Customer Name, or scan the packet barcode to collect receipts, settle loans, or release selected ornaments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowCameraScanner(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs shadow-xs transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Camera Barcode Scan</span>
          </button>
          {onOpenBillingView && (
            <button
              type="button"
              onClick={onOpenBillingView}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 font-bold text-xs transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4 text-indigo-600" />
              <span>Today&apos;s Billing View</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Top Category Switcher: Pledge Billing (Customer Collections) vs Repledge Billing (Associate Bank Payments) */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-2.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setBillingCategory('pledge')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
              billingCategory === 'pledge'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Pledge Billing (Customer Collections)</span>
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${billingCategory === 'pledge' ? 'bg-blue-700 text-blue-100' : 'bg-slate-200 text-slate-700'}`}>
              Inflow
            </span>
          </button>
          <button
            type="button"
            onClick={() => setBillingCategory('repledge')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
              billingCategory === 'repledge'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Repledge Billing (Associate Bank Payments &amp; Releases)</span>
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${billingCategory === 'repledge' ? 'bg-indigo-700 text-indigo-100' : 'bg-slate-200 text-slate-700'}`}>
              Outflow
            </span>
          </button>
        </div>

        <div className="text-xs text-slate-500 font-medium px-2">
          {billingCategory === 'pledge' ? (
            <span>Collect customer interest, principal, EMI &amp; settlement</span>
          ) : (
            <span>Service interest, part-principal &amp; redeem packets at Associate Banks</span>
          )}
        </div>
      </div>

      {billingCategory === 'repledge' ? (
        <div className="space-y-5 animate-in fade-in duration-150">
          {/* Repledge Lookup Bar */}
          <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-4 shadow-xs relative">
            <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
              Lookup Bank Repledge by Repledge No, Packet No, Associate Bank, or Pledged In Name
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={repledgeSearch}
                onFocus={() => setShowRepledgeDropdown(true)}
                onChange={(e) => {
                  setRepledgeSearch(e.target.value);
                  setShowRepledgeDropdown(true);
                }}
                placeholder="Type Repledge No (RPL-2026-0001), Packet No (PKT-2026-0001), Bank Name, or Pledged In Name..."
                className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-9 py-2.5 text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              {repledgeSearch && (
                <button
                  type="button"
                  onClick={() => setRepledgeSearch('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {showRepledgeDropdown && filteredRepledgesList.length > 0 && (
              <div className="absolute z-30 mt-1.5 w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl max-h-72 overflow-y-auto divide-y divide-slate-100">
                <div className="px-3 py-1.5 bg-slate-50 flex items-center justify-between text-[10px] font-bold uppercase text-slate-500">
                  <span>Matching Repledges ({filteredRepledgesList.length})</span>
                  <button
                    type="button"
                    onClick={() => setShowRepledgeDropdown(false)}
                    className="text-slate-500 hover:text-slate-900"
                  >
                    Close
                  </button>
                </div>
                {filteredRepledgesList.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleSelectRepledge(r)}
                    className="w-full p-2.5 text-left hover:bg-indigo-50/60 transition-colors flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="font-mono text-indigo-900">{r.repledge_no}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-amber-900">{r.pledge_no}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.bank_name} ({r.bank_branch}) · In Name: <strong className="text-slate-700">{r.pledged_in_name || r.customer_name}</strong>
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono">
                      <div className="font-extrabold text-blue-900">
                        ₹{Number(r.current_bank_loan_balance !== undefined ? r.current_bank_loan_balance : r.bank_loan_amount).toLocaleString('en-IN')}
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${r.status === 'released' ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700'}`}>
                        {r.status || 'Active in Bank'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Inline Feedback Banner */}
          {feedback && (
            <div
              className={`print:hidden flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${
                feedback.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
              <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {!selectedRepledge ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-2">
              <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No bank repledge selected</p>
              <p className="text-xs text-slate-500">
                Search by Repledge No, Packet No, Associate Bank, or Pledged In Name above to service repledge interest or settlement.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column (7 cols): Repledge Dossier & Payment Form */}
              <div className="lg:col-span-7 space-y-4">
                {/* Repledge Dossier Card */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-base text-indigo-900">{selectedRepledge.repledge_no}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-900 border border-indigo-200">
                          BANK REPLEDGE
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200 font-mono">
                          {selectedRepledge.pledge_no}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Original Borrower: <strong className="text-slate-800">{selectedRepledge.customer_name}</strong>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="block text-[10px] text-slate-400 uppercase font-bold tracking-wider">Bank Balance</span>
                      <span className="font-mono font-black text-xl text-blue-900">
                        ₹{Number(selectedRepledgeCalc.curBal).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="block text-[10px] text-slate-400 font-bold uppercase">Pledged In Name</span>
                      <strong className="text-indigo-900 text-xs block truncate mt-0.5">
                        {selectedRepledge.pledged_in_name || selectedRepledge.customer_name}
                      </strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="block text-[10px] text-slate-400 font-bold uppercase">Associate Bank</span>
                      <strong className="text-slate-900 text-xs block truncate mt-0.5">
                        {selectedRepledge.bank_name}
                      </strong>
                      <span className="text-[10px] text-slate-500 block truncate">{selectedRepledge.bank_branch}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="block text-[10px] text-slate-400 font-bold uppercase">Bank Loan Ref #</span>
                      <strong className="text-blue-900 font-mono text-xs block truncate mt-0.5">
                        {selectedRepledge.bank_loan_ref_no}
                      </strong>
                      <span className="text-[10px] text-emerald-700 font-bold block">{selectedRepledge.bank_interest_rate_pa}% p.a.</span>
                    </div>
                  </div>

                  {/* Net Arbitrage Spread Bar */}
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs flex justify-between items-center font-mono text-emerald-900">
                    <span>Spread Margin: <strong>+{selectedRepledge.profit_margin_pa}% p.a.</strong></span>
                    <span>Net Monthly Spread: <strong className="text-emerald-800 text-sm">+₹{selectedRepledge.netMonthlySpread?.toLocaleString() || 0} / mo</strong></span>
                  </div>
                </div>

                {/* Date Timeline & Dynamic Bank Interest Calculation Strip */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-blue-600" />
                      <h3 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider">
                        Bank Payment Date &amp; Dynamic Interest Breakdown
                      </h3>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-900 font-mono">
                      {selectedRepledgeCalc.totalDays} Days in Bank
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Repledge Date</span>
                      <div className="font-mono font-bold text-slate-800 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                        {selectedRepledge.repledge_date || 'N/A'}
                      </div>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Current Date</span>
                      <div className="font-mono font-bold text-slate-800 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                        {todayIso}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-extrabold text-blue-900 uppercase mb-1">
                        Payment Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={repledgePaymentDate}
                        onChange={(e) => setRepledgePaymentDate(e.target.value)}
                        className="w-full font-mono font-bold text-blue-950 bg-blue-50/50 border border-blue-300 rounded-xl px-3 py-2 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>
                  </div>

                  {/* Calculated Pro-Rata Bank Interest */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <div>
                      <span className="text-slate-500 block text-[11px]">Pro-Rata Calculated Bank Interest ({selectedRepledgeCalc.bankRate}% p.a. for {selectedRepledgeCalc.totalDays} days):</span>
                      <strong className="text-emerald-700 text-base font-black">₹{selectedRepledgeCalc.calculatedInterest.toLocaleString('en-IN')}</strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const amt = repledgeActionMode === 'settled'
                          ? Number(selectedRepledgeCalc.curBal) + selectedRepledgeCalc.calculatedInterest
                          : selectedRepledgeCalc.calculatedInterest;
                        setRepledgeAmount(String(amt));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs cursor-pointer transition-colors"
                    >
                      Apply Interest ({formatINR(selectedRepledgeCalc.calculatedInterest)})
                    </button>
                  </div>
                </div>

                {/* Repledge Payment Action Form */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                  <h3 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-emerald-600" />
                    <span>Associate Bank Payment Action</span>
                  </h3>

                  {/* Action Mode Switcher */}
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'interest', label: 'Interest Only', desc: 'Service Bank Interest' },
                      { id: 'principal', label: 'Part Principal', desc: 'Reduce Bank Balance' },
                      { id: 'settled', label: 'Full Settlement', desc: 'Payoff & Redeem' }
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setRepledgeActionMode(cat.id);
                          if (cat.id === 'interest') {
                            setRepledgeAmount(String(selectedRepledgeCalc.calculatedInterest));
                          } else if (cat.id === 'settled') {
                            setRepledgeAmount(String(Number(selectedRepledgeCalc.curBal) + selectedRepledgeCalc.calculatedInterest));
                          } else {
                            setRepledgeAmount('');
                          }
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          repledgeActionMode === cat.id
                            ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20 text-emerald-950 shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="block font-bold text-xs">{cat.label}</span>
                        <span className="block text-[10px] text-slate-500">{cat.desc}</span>
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleRepledgeSubmit} className="space-y-3.5 text-xs">
                    {/* Amount */}
                    <div>
                      <label className="block font-extrabold text-slate-700 mb-1">
                        Payment Amount to Associate Bank (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        value={repledgeAmount}
                        onChange={(e) => setRepledgeAmount(e.target.value)}
                        placeholder="Enter payment amount"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-emerald-950 font-mono font-bold text-lg focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                      />
                    </div>

                    {/* Payment Mode & UTR */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-extrabold text-slate-700 mb-1">Disbursement / Payment Mode *</label>
                        <select
                          value={repledgePaymentMode}
                          onChange={(e) => setRepledgePaymentMode(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-slate-900 font-medium focus:bg-white focus:outline-none"
                        >
                          <option value="bank">Bank / NEFT / RTGS</option>
                          <option value="cash">Cash Outflow</option>
                          <option value="upi">UPI / Online</option>
                          <option value="card">Cheque</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-extrabold text-slate-700 mb-1">UTR / Bank Ref # (Optional)</label>
                        <input
                          type="text"
                          value={repledgeRef}
                          onChange={(e) => setRepledgeRef(e.target.value)}
                          placeholder="UTR / Cheque Ref #"
                          className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-mono text-slate-900 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Handled By */}
                    <div>
                      <label className="block font-extrabold text-slate-700 mb-1">
                        Handled By (Staff / Person Making Payment at Bank) *
                      </label>
                      <input
                        type="text"
                        required
                        value={repledgeHandledBy}
                        onChange={(e) => setRepledgeHandledBy(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-medium focus:bg-white focus:outline-none"
                      />
                    </div>

                    {/* Remarks */}
                    <div>
                      <label className="block font-extrabold text-slate-700 mb-1">Remarks / Bank Narration</label>
                      <input
                        type="text"
                        value={repledgeRemarks}
                        onChange={(e) => setRepledgeRemarks(e.target.value)}
                        placeholder="Optional remarks"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Receipt className="w-4 h-4" />
                      <span>{submitting ? 'Recording Payment...' : 'Record Bank Payment & Print Receipt'}</span>
                    </button>
                  </form>
                </div>
              </div>

              {/* Right Column (5 cols): Bank Financial Summary & History */}
              <div className="lg:col-span-5 space-y-4">
                {/* Financial Summary Card */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3 font-mono text-xs">
                  <h3 className="font-extrabold font-sans text-xs text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-2">
                    <Coins className="w-4 h-4 text-amber-500" />
                    <span>Associate Bank Account Ledger</span>
                  </h3>

                  <div className="space-y-2">
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-sans">Bank Sanction Amount:</span>
                      <strong className="text-slate-900">₹{Number(selectedRepledge.bank_loan_amount || 0).toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-sans">Current Bank Balance:</span>
                      <strong className="text-blue-900 text-sm">₹{Number(selectedRepledgeCalc.curBal).toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-sans">Principal Paid to Date:</span>
                      <strong className="text-emerald-700">₹{Number(selectedRepledge.total_principal_paid || 0).toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-sans">Interest Paid to Date:</span>
                      <strong className="text-emerald-700">₹{Number(selectedRepledge.total_interest_paid || 0).toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-sans">Bank Due Date:</span>
                      <strong className="text-amber-900">{selectedRepledge.bank_due_date || 'N/A'}</strong>
                    </div>
                  </div>
                </div>

                {/* Bank Payment History */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                  <h3 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-2">
                    <Clock className="w-4 h-4 text-slate-400" />
                    <span>Bank Payment History ({selectedRepledge.payment_history?.length || 0})</span>
                  </h3>

                  {Array.isArray(selectedRepledge.payment_history) && selectedRepledge.payment_history.length > 0 ? (
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {selectedRepledge.payment_history.map((pm, idx) => (
                        <div key={pm.receipt_no || idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                          <div className="flex items-center justify-between font-mono">
                            <span className="font-bold text-indigo-900">{pm.receipt_no}</span>
                            <span className="text-slate-400 text-[10px]">{pm.date || pm.payment_date}</span>
                          </div>
                          <div className="flex items-center justify-between font-mono">
                            <span className="text-slate-600 capitalize">{pm.type} payment</span>
                            <strong className="text-emerald-800 font-bold">₹{Number(pm.total_amount || pm.amount).toLocaleString('en-IN')}</strong>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span>Days: {pm.total_days || 0}d</span>
                            <span>Handled by: {pm.handled_by || 'Staff'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 text-center text-slate-400 text-xs">
                      No previous payments recorded for this bank repledge yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5 animate-in fade-in duration-150">
      {/* Unified Search + Barcode Scanner Bar */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-4 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Search Dropdown */}
        <div className="lg:col-span-7 relative">
          <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
            Lookup by Customer ID, Loan No, Pocket No, or Customer Name
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setShowDropdown(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowDropdown(true);
              }}
              placeholder="Type Customer ID (CUST-1001), Loan No (PKT-2026-0001), Pocket Barcode, or Name..."
              className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-9 py-2.5 text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {showDropdown && lookupResults.length > 0 && (
            <div className="absolute z-30 mt-1.5 w-full bg-white border border-slate-200 rounded-xl shadow-xl max-h-72 overflow-y-auto divide-y divide-slate-100">
              <div className="px-3 py-1.5 bg-slate-50 flex items-center justify-between text-[10px] font-bold uppercase text-slate-500">
                <span>Matching Loans ({lookupResults.length})</span>
                <button
                  type="button"
                  onClick={() => setShowDropdown(false)}
                  className="text-slate-500 hover:text-slate-900"
                >
                  Close
                </button>
              </div>
              {lookupResults.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleLoadLoan(p)}
                  className={`w-full text-left px-3.5 py-2.5 hover:bg-indigo-50/70 transition-colors flex items-center justify-between gap-3 ${
                    Number(selectedPledgeId) === Number(p.id) ? 'bg-indigo-50' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-extrabold text-xs text-slate-900">{p.pledge_no}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                        {p.customer_code}
                      </span>
                      <span className="text-xs font-bold text-slate-800 truncate">{p.customer_name}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      Pocket: <span className="font-mono">{p.packet_barcode || p.pledge_no}</span> · {p.item_summary} ({Number(p.net_weight || 0).toFixed(2)}g)
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono font-black text-xs text-slate-900 block">
                      {formatINR(p.current_principal_balance ?? p.loan_amount)}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        p.status === 'closed'
                          ? 'text-slate-500'
                          : p.status === 'repledged'
                            ? 'text-blue-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Barcode Scanner Input (USB / Manual / Enter) */}
        <form onSubmit={handleBarcodeLookupSubmit} className="lg:col-span-5">
          <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
            Barcode / Pocket Scanner Input (USB Scanner or Manual + Enter)
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Barcode className="w-4 h-4 text-amber-600 absolute left-3 top-2.5" />
              <input
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan packet barcode & press Enter..."
                className="w-full bg-amber-50/50 border border-amber-300 rounded-xl pl-9 pr-3 py-2.5 font-mono text-xs text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              Load
            </button>
          </div>
        </form>
      </div>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          className={`print:hidden flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      {!selectedPledge ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-2">
          <Receipt className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No loan selected yet</p>
          <p className="text-xs text-slate-500">
            Search by Customer ID, Loan No, Pocket Barcode, or Customer Name above, or use Camera Barcode Scan to load a loan for billing.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Customer Other Loans Switcher (if customer has > 1 loan) */}
          {customerLoans.length > 1 && (
            <div className="print:hidden flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs">
              <span className="font-bold text-slate-600">
                Loans for {selectedPledge.customerName} ({customerLoans.length}):
              </span>
              {customerLoans.map((cl) => (
                <button
                  key={cl.id}
                  type="button"
                  onClick={() => handleLoadLoan(cl)}
                  className={`px-2.5 py-1 rounded-lg font-mono font-bold text-[11px] border transition-colors cursor-pointer ${
                    Number(cl.id) === Number(selectedPledge.id)
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-indigo-50'
                  }`}
                >
                  {cl.pledge_no} ({cl.status})
                </button>
              ))}
            </div>
          )}

          {/* Active Loan + Customer Summary Card (Displays Total Interest Paid & Total Principal Paid So Far) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-start gap-3.5">
                {selectedPledge.customerPhoto ? (
                  <img
                    src={selectedPledge.customerPhoto}
                    alt={selectedPledge.customerName}
                    className="w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center border border-indigo-200 shrink-0">
                    <User className="w-6 h-6" />
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-black text-slate-900">{selectedPledge.customerName}</h2>
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 font-mono text-[11px] font-bold">
                      {selectedPledge.customerCode}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-900 border border-indigo-200 font-mono text-[11px] font-extrabold">
                      {selectedPledge.pledge_no}
                    </span>
                    {isClosed ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        Settled &amp; Closed
                      </span>
                    ) : isBankRepledged ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 inline-flex items-center gap-1">
                        <Building2 className="w-3 h-3" /> Bank Repledged
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Active in Vault
                      </span>
                    )}
                    {loadingLoan && <RefreshCw className="w-3.5 h-3.5 text-indigo-600 animate-spin" />}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {selectedPledge.customerPhone || '—'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Barcode className="w-3.5 h-3.5 text-amber-600" />
                      {selectedPledge.packet_barcode || selectedPledge.pledge_no}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5 text-amber-600" />
                      {Number(selectedPledge.net_weight || 0).toFixed(2)}g ({selectedPledge.purity_karat || '22K'}) · {selectedPledge.item_summary}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      Due: <strong className="font-mono text-slate-900">{selectedPledge.due_date || '—'}</strong> ({selectedPledge.interest_rate_monthly}%/mo)
                    </span>
                  </div>
                </div>
              </div>

              <div className="print:hidden flex flex-wrap items-center gap-2 shrink-0">
                {onSelectPledge && (
                  <button
                    type="button"
                    onClick={() => onSelectPledge(selectedPledge, 'view')}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-amber-600" />
                    <span>Open Loan Full View</span>
                  </button>
                )}
                <WhatsAppShareButton
                  phone={selectedPledge.customerPhone}
                  customerName={selectedPledge.customerName}
                  label="Share Loan Summary"
                  message={buildPledgeReceiptMessage(selectedPledge, companyProfile)}
                />
              </div>
            </div>

            {/* 5-Column Financial KPI Strip (Highlights Total Interest Paid & Total Principal Paid So Far) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Original Loan Amount
                </span>
                <span className="text-lg font-black font-mono text-slate-900 mt-0.5 block">
                  {formatINR(selectedPledge.loan_amount)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                  Current Principal Balance
                </span>
                <span className="text-lg font-black font-mono text-blue-950 mt-0.5 block">
                  {formatINR(selectedPledge.principalBalance)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                  Total Principal Paid So Far
                </span>
                <span className="text-lg font-black font-mono text-emerald-950 mt-0.5 block">
                  {formatINR(selectedPledge.totalPrincipalPaid)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">
                  Total Interest Paid So Far
                </span>
                <span className="text-lg font-black font-mono text-amber-950 mt-0.5 block">
                  {formatINR(selectedPledge.totalInterestPaid)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 col-span-2 sm:col-span-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 block">
                  Live Accrued Interest
                </span>
                <span className="text-lg font-black font-mono text-rose-950 mt-0.5 block">
                  {isClosed ? '₹0' : formatINR(selectedPledge.accruedInterest)}
                </span>
              </div>
            </div>
          </div>

          {/* Compact Standalone Receipt Action Strip (Receipts always open in standalone popup modal) */}
          {generatedReceipt && !showReceiptModal && (
            <div className="print:hidden bg-emerald-50 border border-emerald-300 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-2.5 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-bold text-emerald-950">
                  Last Receipt Generated: <strong className="font-mono">{generatedReceipt.receipt_no}</strong> ({formatINR(generatedReceipt.total_paid)})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowReceiptModal(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Open / Print Bill Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportReceiptPdf(generatedReceipt)}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            </div>
          )}

          {/* Billing Action Mode Tabs (Receipt | Settled | Part Items Release) */}
          <div className="print:hidden bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 p-3 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  {
                    id: 'receipt',
                    label: 'Receipt',
                    sub: 'Interest / Part Principal / EMI Receipt',
                    icon: Receipt,
                    activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  },
                  {
                    id: 'settled',
                    label: 'Settled',
                    sub: 'Full Settlement & Gold Release',
                    icon: CheckCircle2,
                    activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  },
                  {
                    id: 'part_release',
                    label: 'Part Items Release',
                    sub: 'Release Selected Ornament(s)',
                    icon: PackageOpen,
                    activeClass: 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs'
                  }
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = actionMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActionMode(tab.id);
                        setFeedback(null);
                      }}
                      className={`px-4 py-2.5 rounded-xl text-xs font-extrabold border flex items-center gap-2 transition-all cursor-pointer ${
                        active
                          ? tab.activeClass
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="text-left">
                        <span className="block leading-tight">{tab.label}</span>
                        <span className={`text-[10px] font-medium block ${active ? 'opacity-90' : 'text-slate-500'}`}>
                          {tab.sub}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Company Account Selector */}
              {companies.length > 0 && (
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                  <select
                    value={selectedCompanyId}
                    onChange={(e) => setSelectedCompanyId(Number(e.target.value))}
                    aria-label="Billing Company Account"
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="p-5">
              {isClosed ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center space-y-3">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <h3 className="font-extrabold text-sm text-slate-900">
                    Loan {selectedPledge.pledge_no} is Already Settled &amp; Closed
                  </h3>
                  <p className="text-xs text-slate-500">
                    Total Interest Paid: <strong>{formatINR(selectedPledge.totalInterestPaid)}</strong> · Total Principal Paid: <strong>{formatINR(selectedPledge.totalPrincipalPaid)}</strong>
                  </p>
                  {onSelectPledge && (
                    <button
                      type="button"
                      onClick={() => onSelectPledge(selectedPledge, 'view')}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Loan &amp; Closure History</span>
                    </button>
                  )}
                </div>
              ) : actionMode === 'receipt' ? (
                /* MODE 1: RECEIPT */
                <form onSubmit={handleSubmitReceipt} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Generate Payment / Collection Receipt
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { id: 'interest_only', label: 'Interest Only' },
                        { id: 'principal_only', label: 'Principal Only' },
                        { id: 'principal_interest', label: 'Principal + Interest' },
                        { id: 'emi_installment', label: 'EMI / Due Amount' }
                      ].map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => handleSelectReceiptSubType(sub.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            receiptSubType === sub.id
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {renderDateAndInterestStrip(() => setReceiptInterestAmt(Math.round(currentCalculatedInterest)))}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Interest Amount (₹) {receiptSubType === 'principal_only' && <span className="text-slate-400 font-normal">(N/A for Principal Only)</span>}
                      </label>
                      <input
                        type="number"
                        min="0"
                        disabled={receiptSubType === 'principal_only'}
                        value={receiptSubType === 'principal_only' ? 0 : receiptInterestAmt}
                        onChange={(e) => setReceiptInterestAmt(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Principal Amount (₹) {receiptSubType === 'interest_only' && <span className="text-slate-400 font-normal">(N/A for Interest Only)</span>}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={selectedPledge.principalBalance}
                        disabled={receiptSubType === 'interest_only'}
                        value={receiptSubType === 'interest_only' ? 0 : receiptPrincipalAmt}
                        onChange={(e) => setReceiptPrincipalAmt(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Penalty / Notice Fee (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={receiptPenaltyAmt}
                        onChange={(e) => setReceiptPenaltyAmt(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Discount / Waiver (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={receiptDiscountAmt}
                        onChange={(e) => setReceiptDiscountAmt(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Payment Mode</label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {PAYMENT_MODES.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setReceiptPaymentMode(m.id)}
                            className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              receiptPaymentMode === m.id
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">UTR / UPI / Ref No</label>
                      <input
                        type="text"
                        value={receiptRef}
                        onChange={(e) => setReceiptRef(e.target.value)}
                        placeholder={receiptPaymentMode === 'cash' ? 'Optional cash slip ref' : 'Enter UPI / NEFT / Card ref'}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Remarks</label>
                      <IndicInput
                        value={receiptRemarks}
                        onChange={(e) => setReceiptRemarks(e.target.value)}
                        placeholder="Counter receipt notes / குறிப்பு"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Live Recalculated Remaining Balance Banner */}
                  <div className="rounded-xl bg-gradient-to-r from-indigo-50/90 via-blue-50/70 to-emerald-50/80 border-2 border-indigo-200 p-3.5 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-indigo-100">
                      <span className="text-xs font-black uppercase tracking-wider text-indigo-950 flex items-center gap-1.5">
                        <Scale className="w-3.5 h-3.5 text-indigo-600" />
                        Live Updated Remaining Balance (After Payment)
                      </span>
                      <span className="text-[11px] font-bold text-indigo-700">
                        {receiptSubType === 'interest_only'
                          ? 'Interest Payment (Principal Unchanged)'
                          : receiptSubType === 'principal_only'
                            ? 'Part-Principal Repayment (Interest Unchanged)'
                            : receiptSubType === 'principal_interest'
                              ? 'Part-Principal + Interest Repayment'
                              : 'EMI / Scheduled Due Installment'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 pt-2 text-center">
                      <div className="p-2 rounded-lg bg-white/95 border border-indigo-100">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Remaining Principal</span>
                        <strong className="text-sm font-black font-mono text-indigo-950 mt-0.5 block tabular-nums">
                          {formatINR(liveReceiptRemaining.principal)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white/95 border border-indigo-100">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Remaining Interest</span>
                        <strong className="text-sm font-black font-mono text-amber-900 mt-0.5 block tabular-nums">
                          {formatINR(liveReceiptRemaining.interest)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white/95 border border-indigo-100">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Net Balance Due</span>
                        <strong className="text-sm font-black font-mono text-emerald-800 mt-0.5 block tabular-nums">
                          {formatINR(liveReceiptRemaining.netDue)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                    <div className="text-xs">
                      <span className="text-slate-500">Total Receipt Amount: </span>
                      <strong className="text-xl font-black font-mono text-indigo-900 ml-1">
                        {formatINR(receiptTotalAmount)}
                      </strong>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting || receiptTotalAmount <= 0}
                      className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                      {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />}
                      <span>Collect &amp; Generate Receipt</span>
                    </button>
                  </div>
                </form>
              ) : actionMode === 'settled' ? (
                /* MODE 2: SETTLED (FULL LOAN CLOSURE) */
                <form onSubmit={handleSubmitSettlement} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div>
                      <h3 className="text-sm font-extrabold text-emerald-950">
                        Full Loan Settlement &amp; Gold Ornament Release
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Collects full remaining principal ({formatINR(selectedPledge.principalBalance)}) plus pending interest and closes loan {selectedPledge.pledge_no}.
                      </p>
                    </div>
                  </div>

                  {isBankRepledged && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>Notice:</strong> This packet is marked as <strong>Bank Repledged</strong>. Ensure the bank packet has been redeemed into shop vault custody before handing over gold ornaments to the borrower.
                      </span>
                    </div>
                  )}

                  {renderDateAndInterestStrip(() => setSettleInterestAmt(Math.round(currentCalculatedInterest)))}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Remaining Principal (Full)</label>
                      <input
                        type="text"
                        readOnly
                        value={formatINR(selectedPledge.principalBalance)}
                        className="w-full bg-emerald-50 border border-emerald-300 rounded-xl px-3 py-2.5 font-mono font-black text-emerald-950"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Final Interest Due (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={settleInterestAmt}
                        onChange={(e) => setSettleInterestAmt(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Penalty / Notice Charges (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={settlePenaltyAmt}
                        onChange={(e) => setSettlePenaltyAmt(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Settlement Discount (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={settleDiscountAmt}
                        onChange={(e) => setSettleDiscountAmt(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Settlement Payment Mode</label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {PAYMENT_MODES.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setSettlePaymentMode(m.id)}
                            className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              settlePaymentMode === m.id
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">UTR / Transaction Reference</label>
                      <input
                        type="text"
                        value={settleRef}
                        onChange={(e) => setSettleRef(e.target.value)}
                        placeholder="Enter UTR / UPI / Card ref"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-xs text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Closure Remarks</label>
                      <IndicInput
                        value={settleRemarks}
                        onChange={(e) => setSettleRemarks(e.target.value)}
                        placeholder="Settlement notes / நிறைவு குறிப்பு"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                    <SignaturePad
                      value={settleSignature}
                      onChange={setSettleSignature}
                      label="Customer Gold Release Acknowledgment Signature"
                      helperText="Borrower signs to confirm safe receipt of all pledged gold ornaments"
                      height={110}
                    />
                  </div>

                  {/* Updated Balance After Full Settlement */}
                  <div className="rounded-xl bg-emerald-50/80 border-2 border-emerald-300 p-3.5 text-center">
                    <div className="flex items-center justify-center gap-2 text-xs font-black uppercase text-emerald-950 mb-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Updated Balance After Full Settlement
                    </div>
                    <div className="grid grid-cols-3 gap-3 pt-1 text-center text-xs">
                      <div className="p-2 rounded-lg bg-white border border-emerald-200">
                        <span className="text-[10px] font-bold text-slate-500 block">Remaining Principal</span>
                        <strong className="font-mono text-sm font-black text-emerald-700 block">₹0</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-emerald-200">
                        <span className="text-[10px] font-bold text-slate-500 block">Remaining Interest</span>
                        <strong className="font-mono text-sm font-black text-emerald-700 block">₹0</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-emerald-200">
                        <span className="text-[10px] font-bold text-slate-500 block">Net Balance Due</span>
                        <strong className="font-mono text-sm font-black text-emerald-700 block">₹0 (Full Closure)</strong>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                    <div className="text-xs">
                      <span className="text-slate-500">Full Settlement Payable: </span>
                      <strong className="text-xl font-black font-mono text-emerald-800 ml-1">
                        {formatINR(settleTotalAmount)}
                      </strong>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                      {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      <span>Settle Loan &amp; Release All Gold</span>
                    </button>
                  </div>
                </form>
              ) : (
                /* MODE 3: PART ITEMS RELEASE */
                <form onSubmit={handleSubmitPartRelease} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div>
                      <h3 className="text-sm font-extrabold text-amber-950">
                        Part Items Release (Collect Principal &amp; Interest for Selected Ornaments)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Select jewel item(s) to release while keeping at least 1 ornament active under {selectedPledge.pledge_no}.
                      </p>
                    </div>
                    <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200">
                      Active Items: {activeOrnaments.length} · Released: {releasedOrnaments.length}
                    </span>
                  </div>

                  {isBankRepledged && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-900 text-xs">
                      <Building2 className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block">Bank Repledge Lock Active!</strong>
                        <span>
                          Packet <strong>{selectedPledge.pledge_no}</strong> is currently repledged with a bank. Close the bank repledge before performing Part Items Release.
                        </span>
                      </div>
                    </div>
                  )}

                  {activeOrnaments.length < 2 ? (
                    <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 text-xs text-amber-950 flex items-center gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>
                        This loan currently has only <strong>{activeOrnaments.length}</strong> active ornament(s). Part Items Release requires at least 2 active ornaments; use the <strong>Settled</strong> tab to close and release the entire packet.
                      </span>
                    </div>
                  ) : (
                    <>
                      {/* Ornament Selection Checklist */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {activeOrnaments.map((item) => {
                          const checked = selectedReleaseIds.includes(Number(item.id));
                          return (
                            <label
                              key={item.id}
                              className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
                                checked
                                  ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-300'
                                  : 'bg-slate-50 border-slate-200 hover:bg-white'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  disabled={isBankRepledged}
                                  checked={checked}
                                  onChange={() => handleToggleReleaseOrnament(item.id)}
                                  className="w-4 h-4 accent-amber-600 rounded shrink-0"
                                />
                                <div className="min-w-0">
                                  <span className="font-bold text-xs text-slate-900 block truncate">
                                    {item.quantity || 1}x {item.item_type}
                                  </span>
                                  <span className="text-[11px] text-slate-500 block truncate">
                                    {item.item_description || item.purity || selectedPledge.purity_karat}
                                  </span>
                                </div>
                              </div>
                              <div className="text-right font-mono shrink-0">
                                <span className="font-extrabold text-xs text-slate-900 block">
                                  {Number(item.net_weight || 0).toFixed(2)}g Net
                                </span>
                                <span className="text-[10px] text-slate-500">
                                  Gross: {Number(item.gross_weight || 0).toFixed(2)}g
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>

                      {/* Live Remaining Gold & LTV Recalculation Strip */}
                      {partCalc && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                          <div>
                            <span className="text-slate-500 block">Releasing Weight</span>
                            <strong className="font-mono text-amber-900">{partCalc.chosenNet.toFixed(2)}g ({partCalc.chosenCount} item)</strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Remaining Gold</span>
                            <strong className="font-mono text-slate-900">{partCalc.remainingNet.toFixed(2)}g ({partCalc.remainingCount} item)</strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Remaining Principal</span>
                            <strong className="font-mono text-indigo-900">{formatINR(partCalc.nextBalance)}</strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block flex items-center gap-1">
                              <Scale className="w-3 h-3" /> Recalculated LTV
                            </span>
                            <strong className={`font-mono ${partCalc.nextLtv > 75 ? 'text-rose-700' : 'text-emerald-700'}`}>
                              {partCalc.nextLtv}% (Val: {formatINR(partCalc.remainingValuation)})
                            </strong>
                          </div>
                        </div>
                      )}

                      {renderDateAndInterestStrip(() => setPartInterestAmt(Math.round(currentCalculatedInterest)))}

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Principal Collected (₹)
                            {partCalc?.suggestedPrincipal > 0 && (
                              <span className="text-amber-700 font-normal ml-1">(Sug: {formatINR(partCalc.suggestedPrincipal)})</span>
                            )}
                          </label>
                          <input
                            type="number"
                            min="0"
                            max={selectedPledge.principalBalance}
                            value={partPrincipalAmt}
                            onChange={(e) => setPartPrincipalAmt(Number(e.target.value))}
                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Interest Collected (₹)</label>
                          <input
                            type="number"
                            min="0"
                            value={partInterestAmt}
                            onChange={(e) => setPartInterestAmt(Number(e.target.value))}
                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Payment Mode</label>
                          <select
                            value={partPaymentMode}
                            onChange={(e) => setPartPaymentMode(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-bold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                          >
                            {PAYMENT_MODES.map((m) => (
                              <option key={m.id} value={m.id}>{m.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Ref / Remarks</label>
                          <input
                            type="text"
                            value={partRef}
                            onChange={(e) => setPartRef(e.target.value)}
                            placeholder="UTR / Slip ref"
                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-mono text-xs text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                        <SignaturePad
                          value={partSignature}
                          onChange={setPartSignature}
                          label="Borrower Part-Release Acknowledgment Signature"
                          helperText="Borrower confirms receipt of selected ornament(s) while remaining gold stays pledged"
                          height={105}
                        />
                      </div>

                      {/* Live Recalculated Remaining Balance for Part-Release */}
                      <div className="rounded-xl bg-gradient-to-r from-amber-50/90 via-orange-50/70 to-emerald-50/80 border-2 border-amber-200 p-3.5 shadow-2xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-200/70">
                          <span className="text-xs font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                            <Scale className="w-3.5 h-3.5 text-amber-600" />
                            Updated Remaining Balance (Post Part-Release)
                          </span>
                          <span className="text-[11px] font-bold text-amber-800">
                            Gold Remaining: {partCalc?.remainingNet.toFixed(2)}g ({partCalc?.remainingCount} item) · LTV {partCalc?.nextLtv}%
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-3 pt-2 text-center">
                          <div className="p-2 rounded-lg bg-white/95 border border-amber-100">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Remaining Principal</span>
                            <strong className="text-sm font-black font-mono text-indigo-950 mt-0.5 block tabular-nums">
                              {formatINR(livePartRemaining.principal)}
                            </strong>
                          </div>
                          <div className="p-2 rounded-lg bg-white/95 border border-amber-100">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Remaining Interest</span>
                            <strong className="text-sm font-black font-mono text-amber-900 mt-0.5 block tabular-nums">
                              {formatINR(livePartRemaining.interest)}
                            </strong>
                          </div>
                          <div className="p-2 rounded-lg bg-white/95 border border-amber-100">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Net Balance Due</span>
                            <strong className="text-sm font-black font-mono text-emerald-800 mt-0.5 block tabular-nums">
                              {formatINR(livePartRemaining.netDue)}
                            </strong>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                        <div className="text-xs">
                          <span className="text-slate-500">Part-Release Collection Total: </span>
                          <strong className="text-xl font-black font-mono text-amber-900 ml-1">
                            {formatINR(partCalc?.totalPartPay || 0)}
                          </strong>
                        </div>
                        <button
                          type="submit"
                          disabled={submitting || isBankRepledged || selectedReleaseIds.length === 0 || selectedReleaseIds.length >= activeOrnaments.length}
                          className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                        >
                          {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <PackageOpen className="w-4 h-4" />}
                          <span>Release Selected Item(s) &amp; Generate Receipt</span>
                        </button>
                      </div>
                    </>
                  )}
                </form>
              )}
            </div>
          </div>

          {/* Recent Payment Receipts for This Loan (Quick Reference + Print/PDF) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-indigo-600" />
                <span>Payment History for {selectedPledge.pledge_no} ({selectedPledge.repaymentsHistory.length})</span>
              </h3>
              <span className="text-[11px] text-slate-500">
                Need to edit or cancel a payment receipt? Click &ldquo;Open Loan Full View&rdquo; above.
              </span>
            </div>

            {selectedPledge.repaymentsHistory.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No payments recorded for this loan yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">Receipt No</th>
                      <th className="p-2.5">Date</th>
                      <th className="p-2.5">Type &amp; Mode</th>
                      <th className="p-2.5 text-right">Principal</th>
                      <th className="p-2.5 text-right">Interest</th>
                      <th className="p-2.5 text-right">Total Paid</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {selectedPledge.repaymentsHistory.map((rep, idx) => {
                      const cancelled = rep.bill_status === 'cancelled';
                      return (
                        <tr key={rep.id || idx} className={cancelled ? 'bg-rose-50/40' : 'hover:bg-slate-50'}>
                          <td className={`p-2.5 font-bold ${cancelled ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                            {rep.receipt_no || `RCP-${rep.id || idx + 1}`}
                          </td>
                          <td className="p-2.5 font-mono text-slate-600 whitespace-nowrap">{rep.payment_date || '—'}</td>
                          <td className="p-2.5 font-sans">
                            <span className="font-semibold text-slate-800">{rep.payment_type || 'Interest'}</span>
                            <span className="text-slate-500 ml-1.5">({rep.payment_mode || 'Cash'})</span>
                          </td>
                          <td className="p-2.5 text-right">{formatINR(rep.principal_paid)}</td>
                          <td className="p-2.5 text-right text-amber-900">{formatINR(rep.interest_paid)}</td>
                          <td className={`p-2.5 text-right font-extrabold ${cancelled ? 'line-through text-rose-500' : 'text-emerald-700'}`}>
                            {formatINR(rep.total_paid)}
                          </td>
                          <td className="p-2.5 font-sans">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                cancelled
                                  ? 'bg-rose-100 text-rose-800'
                                  : rep.bill_status === 'edited'
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {rep.bill_status || 'active'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* INSTANT POPUP RECEIPT MODAL */}
      {showReceiptModal && generatedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto print:p-0 print:m-0 print:bg-white print:static print:inset-auto">
          <div
            id="MRT Gold-print-document"
            data-printable="true"
            className="printable-area bg-white border border-emerald-300 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden my-6 print:border-none print:shadow-none print:my-0 print:max-w-none print:w-full print:rounded-none"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 bg-gradient-to-r from-emerald-600 via-teal-700 to-emerald-800 text-white print:bg-none print:text-slate-950 print:border-b-2 print:border-slate-900 print:pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center text-white shrink-0 shadow-inner print:hidden">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight leading-snug print:text-lg print:text-slate-900">
                    {generatedReceipt.title || 'Official Payment Receipt'}
                  </h3>
                  <p className="text-xs text-emerald-100 font-mono print:text-slate-600">
                    Receipt No: <strong className="text-white print:text-slate-900">{generatedReceipt.receipt_no}</strong> · Date: {generatedReceipt.date} {generatedReceipt.time && `at ${generatedReceipt.time}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/20 transition-colors cursor-pointer print:hidden"
                title="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 print:p-4 print:space-y-4">
              {/* Company & Loan Details Banner */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs print:bg-white print:border print:border-slate-300">
                <div className="space-y-1">
                  <span className="font-black text-slate-900 text-sm block">
                    {generatedReceipt.company_name || effectiveCompanyName}
                  </span>
                  {(generatedReceipt.company_address || effectiveCompany?.address || companyProfile?.address) && (
                    <span className="text-[11px] text-slate-500 block">
                      {generatedReceipt.company_address || effectiveCompany?.address || companyProfile?.address}
                      {(generatedReceipt.company_phone || effectiveCompany?.phone || companyProfile?.phone) && ` | Ph: ${generatedReceipt.company_phone || effectiveCompany?.phone || companyProfile?.phone}`}
                    </span>
                  )}
                  <span className="text-slate-600 font-medium block">
                    Loan / Pledge No: <strong className="font-mono text-indigo-950 font-bold">{generatedReceipt.pledge_no || selectedPledge?.pledge_no}</strong> · Borrower: <strong className="text-slate-800">{generatedReceipt.customer_name || selectedPledge?.customerName}</strong> {generatedReceipt.customer_code || selectedPledge?.customerCode ? `(${generatedReceipt.customer_code || selectedPledge?.customerCode})` : ''} · Mobile: <strong className="font-mono text-slate-800">{generatedReceipt.customer_phone || selectedPledge?.customerPhone || '-'}</strong>
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    Payment Mode: <strong className="font-semibold text-slate-800">{String(generatedReceipt.payment_mode || 'Cash').toUpperCase()}</strong> {generatedReceipt.transaction_ref ? `(Ref: ${generatedReceipt.transaction_ref})` : ''}
                  </span>
                </div>
                <div className="sm:text-right shrink-0">
                  <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                    generatedReceipt.kind === 'settled'
                      ? 'bg-rose-100 text-rose-800 border border-rose-300'
                      : generatedReceipt.kind === 'part_release'
                        ? 'bg-indigo-100 text-indigo-800 border border-indigo-300'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  }`}>
                    {generatedReceipt.kind === 'settled' ? 'Closed / Settled' : generatedReceipt.kind === 'part_release' ? 'Part Release' : 'Active'}
                  </span>
                </div>
              </div>

              {/* Section 1: Itemized Amount Paid in this Bill */}
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1.5">
                  Amounts Collected in this Receipt
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                    <span className="text-slate-500 block text-[11px] font-medium">Principal Paid</span>
                    <strong className="font-mono text-base text-slate-900 block mt-0.5">
                      {formatINR(generatedReceipt.principal_paid)}
                    </strong>
                  </div>
                  <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-200">
                    <span className="text-amber-800 block text-[11px] font-medium">Interest Paid</span>
                    <strong className="font-mono text-base text-amber-950 block mt-0.5">
                      {formatINR(generatedReceipt.interest_paid)}
                    </strong>
                  </div>
                  {generatedReceipt.penalty_paid > 0 && (
                    <div className="bg-rose-50 rounded-xl p-3 border border-rose-200">
                      <span className="text-rose-700 block text-[11px] font-medium">Penalty / Notice</span>
                      <strong className="font-mono text-base text-rose-900 block mt-0.5">
                        {formatINR(generatedReceipt.penalty_paid)}
                      </strong>
                    </div>
                  )}
                  {generatedReceipt.discount_amount > 0 && (
                    <div className="bg-emerald-50 rounded-xl p-3 border border-emerald-200">
                      <span className="text-emerald-700 block text-[11px] font-medium">Waiver / Discount</span>
                      <strong className="font-mono text-base text-emerald-800 block mt-0.5">
                        - {formatINR(generatedReceipt.discount_amount)}
                      </strong>
                    </div>
                  )}
                  <div className="bg-emerald-50 rounded-xl p-3 border border-emerald-300 col-span-2 sm:col-span-2">
                    <span className="text-emerald-800 block text-[11px] font-bold">Total Collected (This Bill)</span>
                    <strong className="font-mono text-xl font-black text-emerald-700 block mt-0.5">
                      {formatINR(generatedReceipt.total_paid)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Section 2: Updated Remaining Balances After this Payment */}
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-900 block mb-1.5">
                  Updated Remaining Balances After This Payment
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="bg-blue-50/70 rounded-xl p-3 border border-blue-200">
                    <span className="text-blue-800 block text-[11px] font-medium">Remaining Principal</span>
                    <strong className="font-mono text-base text-blue-950 block mt-0.5">
                      {formatINR(generatedReceipt.remaining_principal)}
                    </strong>
                  </div>
                  <div className="bg-amber-50/80 rounded-xl p-3 border border-amber-300">
                    <span className="text-amber-900 block text-[11px] font-medium">Remaining Interest</span>
                    <strong className="font-mono text-base text-amber-950 block mt-0.5">
                      {formatINR(generatedReceipt.remaining_interest)}
                    </strong>
                  </div>
                  <div className="bg-indigo-50/90 rounded-xl p-3 border border-indigo-300">
                    <span className="text-indigo-950 block text-[11px] font-bold">Total Remaining Balance</span>
                    <strong className="font-mono text-base text-indigo-950 font-black block mt-0.5">
                      {formatINR(generatedReceipt.total_remaining_balance ?? (Number(generatedReceipt.remaining_principal || 0) + Number(generatedReceipt.remaining_interest || 0)))}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Status / Notice Pill */}
              {generatedReceipt.kind === 'settled' ? (
                <div className="p-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-xs flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                  <span>LOAN FULLY SETTLED & GOLD PACKET HANDED OVER TO BORROWER</span>
                </div>
              ) : generatedReceipt.kind === 'part_release' ? (
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-950 text-xs">
                  <span className="font-bold block">Part Items Released from Vault:</span>
                  <span className="text-[11px] text-slate-600">
                    {Array.isArray(generatedReceipt.releasedItems)
                      ? generatedReceipt.releasedItems.map((it) => `${it.quantity || 1}x ${it.item_type} (${it.net_weight}g)`).join(', ')
                      : 'Selected ornaments handed over'}
                  </span>
                </div>
              ) : null}

              {/* Printable Signatures block (visible when printed) */}
              <div className="hidden print:grid print:grid-cols-2 print:gap-8 pt-8 mt-6 border-t border-slate-300 text-xs">
                <div>
                  <div className="h-10 border-b border-dashed border-slate-400"></div>
                  <p className="mt-1 font-bold text-slate-700 text-center">Customer / Borrower Signature</p>
                </div>
                <div>
                  <div className="h-10 border-b border-dashed border-slate-400"></div>
                  <p className="mt-1 font-bold text-slate-700 text-center">Authorized Cashier / Manager Signature</p>
                </div>
              </div>

              {/* Action Buttons: Print, PDF, WhatsApp, Close (hidden in print) */}
              <div className="print:hidden flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportReceiptPdf(generatedReceipt)}
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Download PDF</span>
                  </button>
                  {generatedReceipt.rawRepayment && (
                    <WhatsAppShareButton
                      phone={generatedReceipt.customer_phone || selectedPledge?.customerPhone}
                      customerName={generatedReceipt.customer_name}
                      label="WhatsApp"
                      message={buildRepaymentReceiptMessage(generatedReceipt.rawRepayment, selectedPledge || generatedReceipt, companyProfile)}
                    />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowReceiptModal(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Camera Barcode Scanner Modal */}
      <BarcodeScannerModal
        isOpen={showCameraScanner}
        onClose={() => setShowCameraScanner(false)}
        pledges={pledges}
        onBarcodeMatched={(matched) =>
          handleLoadLoan(
            matched,
            `Scanned packet ${matched.pledge_no} (${matched.customer_name}) via live camera.`
          )
        }
        onSelectPledge={(p) => handleLoadLoan(p)}
      />
        </div>
      )}

      {/* Repledge Receipt Modal */}
      {activeRepledgeReceipt && (
        <RepledgeReceiptModal
          receipt={activeRepledgeReceipt}
          onClose={() => setActiveRepledgeReceipt(null)}
        />
      )}
    </div>
  );
}
