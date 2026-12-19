import React, { useState, useEffect, useMemo } from 'react';
import {
  Printer,
  ShieldCheck,
  FileCheck2,
  Scale,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Minus,
  RotateCcw,
  Search,
  Edit3,
  Ban,
  History,
  UserCheck,
  CheckCircle2,
  PhoneCall,
  Coins,
  FileText,
  Receipt,
  Banknote,
  RefreshCw
} from 'lucide-react';
import DateExportToolbar from './DateExportToolbar.jsx';
import VaultAuditView from './VaultAuditView.jsx';
import AuditReportsView from './AuditReportsView.jsx';
import BillEditCancelModal from './BillEditCancelModal.jsx';
import { api } from '../services/api';
import { canDo } from '../utils/permissions.js';
import {
  isWithinDateRange,
  formatDateRangeLabel,
  exportToExcelCSV,
  exportToPDF,
  calculateStatutoryGovtAudit
} from '../utils/exportUtils.js';

function formatCurrency(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

function formatSignedCurrency(val) {
  const rounded = Math.round(Number(val) || 0);
  if (rounded > 0) return `+₹${rounded.toLocaleString('en-IN')}`;
  if (rounded < 0) return `-₹${Math.abs(rounded).toLocaleString('en-IN')}`;
  return '₹0';
}

export default function ReportsView({
  pledges = [],
  repledges = [],
  repayments = [],
  stats,
  goldRates = null,
  locations = [],
  initialTab = null,
  authUser = null,
  activeCompanyId = 'all',
  onRefreshData,
  onOpenMarginCall = null,
  onOpenTopUp = null,
  onOpenVoiceCall = null
}) {
  const normalizeReportTab = (tab) => (tab === 'stock_register' ? 'vault_audit' : tab || 'daily_collection');
  const [reportTab, setReportTab] = useState(() => normalizeReportTab(initialTab));
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [auditAsOfDate, setAuditAsOfDate] = useState(new Date().toISOString().split('T')[0]);
  const [auditStatusFilter, setAuditStatusFilter] = useState('all'); // 'all' | 'open' | 'closed'

  // Bill Reports states
  const [billsList, setBillsList] = useState([]);
  const [billsLoading, setBillsLoading] = useState(false);
  const [billStatusFilter, setBillStatusFilter] = useState('all'); // 'all' | 'active' | 'edited' | 'cancelled'
  const [billTypeFilter, setBillTypeFilter] = useState('all'); // 'all' | 'pledge_bill' | 'collection_receipt' | 'renewal_bill' | 'closure_bill'
  const [billSearch, setBillSearch] = useState('');
  const [activeBillModal, setActiveBillModal] = useState(null); // { bill, mode: 'edit' | 'cancel' | 'audit' }
  const [billFeedback, setBillFeedback] = useState('');

  // Login History Report states
  const [loginLogs, setLoginLogs] = useState([]);
  const [loginHistoryLoading, setLoginHistoryLoading] = useState(false);
  const [loginHistoryError, setLoginHistoryError] = useState('');
  const [loginStaffFilter, setLoginStaffFilter] = useState('all');
  const [loginBranchFilter, setLoginBranchFilter] = useState('all');
  const [loginSearch, setLoginSearch] = useState('');
  const [loginStaffOptions, setLoginStaffOptions] = useState([]);

  const canEditBills = canDo(authUser, ['bill_reports', 'pledge', 'customer'], 'edit');
  const canCancelBills = canDo(authUser, ['bill_reports', 'pledge', 'customer'], 'delete');

  // Gold Value Over / Rate Variance Report states
  const liveRate22k = Number(goldRates?.rate22k || 7200);
  const liveRate24k = Number(goldRates?.rate24k || 7850);
  const liveRate18k = Number(goldRates?.rate18k || 5890);
  const liveSilverPerGram = Number((Number(goldRates?.silverRate10g || 960) / 10).toFixed(2));
  const safeLtvThreshold = Number(goldRates?.safeLtvThreshold || stats?.ltvAlerts?.safeLtvThreshold || 75);

  const [rateCompareMode, setRateCompareMode] = useState('live'); // 'live' | 'custom'
  const [customRate22k, setCustomRate22k] = useState(liveRate22k);
  const [varianceFilter, setVarianceFilter] = useState('all'); // 'all' | 'low' | 'high' | 'same' | 'ltv_breach'
  const [gvoStatusFilter, setGvoStatusFilter] = useState('open'); // 'open' | 'all' | 'closed'

  useEffect(() => {
    if (initialTab) {
      setReportTab(normalizeReportTab(initialTab));
    }
  }, [initialTab]);

  useEffect(() => {
    if (rateCompareMode === 'live') {
      setCustomRate22k(liveRate22k);
    }
  }, [liveRate22k, rateCompareMode]);

  const loadBillsReport = async () => {
    setBillsLoading(true);
    try {
      const res = await api.getBillsReport({ company_id: activeCompanyId });
      setBillsList(Array.isArray(res?.bills) ? res.bills : []);
    } catch {
      setBillsList([]);
    } finally {
      setBillsLoading(false);
    }
  };

  useEffect(() => {
    if (reportTab === 'bill_reports') {
      loadBillsReport();
    }
  }, [reportTab, pledges.length, repayments.length, activeCompanyId]);

  const loadLoginHistory = async () => {
    setLoginHistoryLoading(true);
    setLoginHistoryError('');
    try {
      const res = await api.getLoginHistory();
      setLoginLogs(Array.isArray(res?.logs) ? res.logs : []);
      if (Array.isArray(res?.staff)) setLoginStaffOptions(res.staff);
    } catch (err) {
      setLoginHistoryError(err?.message || 'Unable to load login history.');
      setLoginLogs([]);
    } finally {
      setLoginHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (reportTab === 'login_history') {
      loadLoginHistory();
    }
  }, [reportTab]);

  const filteredLoginLogs = useMemo(() => {
    return loginLogs.filter((log) => {
      if (!isWithinDateRange(log.login_date || log.login_at, fromDate, toDate)) return false;
      if (loginStaffFilter !== 'all' && Number(log.staff_id) !== Number(loginStaffFilter)) return false;
      if (loginBranchFilter !== 'all' && Number(log.branch_id) !== Number(loginBranchFilter)) return false;
      if (loginSearch.trim()) {
        const q = loginSearch.trim().toLowerCase();
        const hit =
          String(log.full_name || '').toLowerCase().includes(q) ||
          String(log.username || '').toLowerCase().includes(q) ||
          String(log.staff_code || '').toLowerCase().includes(q) ||
          String(log.role || '').toLowerCase().includes(q) ||
          String(log.branch_name || '').toLowerCase().includes(q) ||
          String(log.device || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [loginLogs, fromDate, toDate, loginStaffFilter, loginBranchFilter, loginSearch]);

  const loginHistoryStats = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    const todayLogs = filteredLoginLogs.filter((l) => l.login_date === todayIso);
    const uniqueStaffToday = new Set(todayLogs.map((l) => l.staff_id)).size;
    const autoAttCount = filteredLoginLogs.filter((l) => l.attendance_auto_marked).length;
    const mobileCount = filteredLoginLogs.filter((l) => String(l.source || l.device || '').toLowerCase().includes('mobile')).length;
    return {
      totalEvents: filteredLoginLogs.length,
      uniqueStaffToday,
      autoAttCount,
      mobileCount
    };
  }, [filteredLoginLogs]);

  const filteredBills = useMemo(() => {
    return billsList.filter((b) => {
      if (!isWithinDateRange(b.bill_date || b.created_at, fromDate, toDate)) return false;
      if (billStatusFilter !== 'all' && b.bill_status !== billStatusFilter) return false;
      if (billTypeFilter !== 'all' && b.bill_type !== billTypeFilter) return false;
      if (billSearch.trim()) {
        const q = billSearch.trim().toLowerCase();
        const match =
          String(b.bill_no || '').toLowerCase().includes(q) ||
          String(b.pledge_no || '').toLowerCase().includes(q) ||
          String(b.customer_code || '').toLowerCase().includes(q) ||
          String(b.customer_name || '').toLowerCase().includes(q) ||
          String(b.customer_phone || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [billsList, fromDate, toDate, billStatusFilter, billTypeFilter, billSearch]);

  const billReportStats = useMemo(() => {
    const activeRows = filteredBills.filter((b) => b.bill_status === 'active');
    const editedRows = filteredBills.filter((b) => b.bill_status === 'edited');
    const cancelledRows = filteredBills.filter((b) => b.bill_status === 'cancelled');
    const validRows = filteredBills.filter((b) => b.bill_status !== 'cancelled');
    return {
      totalCount: filteredBills.length,
      activeCount: activeRows.length,
      editedCount: editedRows.length,
      cancelledCount: cancelledRows.length,
      validTotalAmount: validRows.reduce((s, b) => s + Number(b.total_amount || 0), 0),
      cancelledTotalAmount: cancelledRows.reduce((s, b) => s + Number(b.total_amount || 0), 0)
    };
  }, [filteredBills]);

  const handleBillActionSuccess = async (msg) => {
    setBillFeedback(msg);
    await loadBillsReport();
    if (typeof onRefreshData === 'function') {
      await onRefreshData();
    }
    setTimeout(() => setBillFeedback(''), 5000);
  };

  // Date-range filtered datasets
  const filteredRepayments = useMemo(
    () => repayments.filter((r) => isWithinDateRange(r.payment_date || r.created_at, fromDate, toDate)),
    [repayments, fromDate, toDate]
  );
  const activeFilteredRepayments = useMemo(
    () => filteredRepayments.filter((r) => r.bill_status !== 'cancelled'),
    [filteredRepayments]
  );

  const filteredPledges = useMemo(
    () => pledges.filter((p) => p.status !== 'cancelled' && p.bill_status !== 'cancelled' && isWithinDateRange(p.disbursement_date || p.created_at, fromDate, toDate)),
    [pledges, fromDate, toDate]
  );

  const filteredRepledges = useMemo(
    () => repledges.filter((r) => isWithinDateRange(r.repledge_date || r.created_at, fromDate, toDate)),
    [repledges, fromDate, toDate]
  );

  // Daily collection aggregate (filtered & excluding cancelled receipts)
  const totalCollections = activeFilteredRepayments.reduce((sum, r) => sum + Number(r.total_paid || 0), 0);
  const totalPrincipalCollected = activeFilteredRepayments.reduce((sum, r) => sum + Number(r.principal_paid || 0), 0);
  const totalInterestCollected = activeFilteredRepayments.reduce((sum, r) => sum + Number(r.interest_paid || 0), 0);

  // Vault stock audit (filtered)
  const shopVaultPledges = filteredPledges.filter((p) => p.status === 'active');
  const repledgedPledges = filteredPledges.filter((p) => p.status === 'repledged');
  const closedPledges = filteredPledges.filter((p) => p.status === 'closed');
  const activeCustodyPledges = filteredPledges.filter((p) => p.status !== 'closed');

  const shopVaultGrams = shopVaultPledges.reduce((sum, p) => sum + Number(p.net_weight || 0), 0);
  const repledgedGrams = repledgedPledges.reduce((sum, p) => sum + Number(p.net_weight || 0), 0);
  const totalInCustodyGrams = shopVaultGrams + repledgedGrams;

  const activePrincipalSum = activeCustodyPledges.reduce(
    (sum, p) => sum + Number(p.current_principal_balance ?? p.loan_amount ?? 0),
    0
  );

  // Repledge metrics (filtered)
  const activeRepledgesList = filteredRepledges.filter((r) => r.status === 'active');
  const totalBankBorrowing = activeRepledgesList.reduce((sum, r) => sum + Number(r.bank_loan_amount || 0), 0);
  const avgBankRate =
    activeRepledgesList.length > 0
      ? activeRepledgesList.reduce((sum, r) => sum + Number(r.bank_interest_rate_pa || 8.5), 0) / activeRepledgesList.length
      : 8.75;
  const monthlyArbitrageSpread = activeRepledgesList.reduce(
    (sum, r) => sum + Math.round((Number(r.bank_loan_amount || 0) * (Number(r.profit_margin_pa || 9.0) / 100)) / 12),
    0
  );

  // Government Audit Report (Strictly 12.00% p.a. statutory interest cap regardless of actual scheme rate)
  const govtAuditRows = useMemo(() => {
    return filteredPledges
      .filter((p) => {
        if (auditStatusFilter === 'open') return p.status !== 'closed';
        if (auditStatusFilter === 'closed') return p.status === 'closed';
        return true;
      })
      .map((p) => {
        const audit = calculateStatutoryGovtAudit(p, auditAsOfDate);
        return {
          ...p,
          ...audit
        };
      });
  }, [filteredPledges, auditAsOfDate, auditStatusFilter]);

  const govtAuditTotals = useMemo(() => {
    return govtAuditRows.reduce(
      (acc, row) => ({
        principal: acc.principal + row.principal,
        statutoryInterest: acc.statutoryInterest + row.statutoryInterest,
        statutoryTotal: acc.statutoryTotal + row.statutoryTotal,
        netGrams: acc.netGrams + Number(row.net_weight || 0)
      }),
      { principal: 0, statutoryInterest: 0, statutoryTotal: 0, netGrams: 0 }
    );
  }, [govtAuditRows]);

  // Interest Yield rows (filtered)
  const yieldRows = useMemo(() => {
    return filteredPledges.map((p) => {
      const principal = Number(p.current_principal_balance ?? p.loan_amount ?? 0);
      const monthlyRate = Number(p.effective_monthly_rate || p.interest_rate_monthly || 1.5);
      const annualRate = p.post_finish_applied
        ? Number((monthlyRate * 12).toFixed(2))
        : Number(p.scheme_annual_rate || (monthlyRate * 12).toFixed(2));
      const matchedRepledge = repledges.find(
        (r) => Number(r.pledge_id) === Number(p.id) || r.pledge_no === p.pledge_no
      );
      const bankRate = matchedRepledge ? Number(matchedRepledge.bank_interest_rate_pa || 8.5) : 0;
      const netSpreadPa = matchedRepledge ? Number((annualRate - bankRate).toFixed(2)) : annualRate;
      const monthlyYieldRs = Math.round(principal * (monthlyRate / 100));
      return {
        ...p,
        principal,
        monthlyRate,
        annualRate,
        bankRate,
        netSpreadPa,
        monthlyYieldRs,
        isRefinanced: Boolean(matchedRepledge)
      };
    });
  }, [filteredPledges, repledges]);

  const avgCustomerAnnualYield =
    yieldRows.length > 0
      ? yieldRows.reduce((s, r) => s + r.annualRate, 0) / yieldRows.length
      : 18.0;
  const totalMonthlyYieldRs = yieldRows
    .filter((r) => r.status !== 'closed')
    .reduce((s, r) => s + r.monthlyYieldRs, 0);

  // Gold Value Over / Rate Variance calculations
  const activeCompareRate22k = rateCompareMode === 'custom'
    ? Math.max(100, Number(customRate22k) || liveRate22k)
    : liveRate22k;
  const activeCompareRate24k = rateCompareMode === 'custom'
    ? Math.round(activeCompareRate22k * (24 / 22))
    : liveRate24k;
  const activeCompareRate18k = rateCompareMode === 'custom'
    ? Math.round(activeCompareRate22k * (18 / 22))
    : liveRate18k;

  const goldValueOverAllRows = useMemo(() => {
    return filteredPledges
      .filter((p) => {
        if (gvoStatusFilter === 'open') return p.status !== 'closed';
        if (gvoStatusFilter === 'closed') return p.status === 'closed';
        return true;
      })
      .map((p) => {
        const netWeight = Number(p.net_weight || 0);
        const purityRaw = String(p.purity_karat || '22K');
        const purityUpper = purityRaw.toUpperCase();
        const is24k = purityUpper.includes('24');
        const is18k = purityUpper.includes('18');
        const isSilver = purityUpper.includes('SILVER');

        const fallbackLoanRate = is24k
          ? liveRate24k
          : is18k
            ? liveRate18k
            : isSilver
              ? liveSilverPerGram
              : liveRate22k;

        const loanTimeRate = Number(p.market_rate_per_gram) > 0
          ? Number(p.market_rate_per_gram)
          : fallbackLoanRate;

        const loanTimeGoldValue = Number(p.market_valuation) > 0
          ? Math.round(Number(p.market_valuation))
          : Math.round(netWeight * loanTimeRate);

        const currentSelectedRate = is24k
          ? activeCompareRate24k
          : is18k
            ? activeCompareRate18k
            : isSilver
              ? liveSilverPerGram
              : activeCompareRate22k;

        const currentGoldValue = Math.round(netWeight * currentSelectedRate);
        const rateDiff = Number((currentSelectedRate - loanTimeRate).toFixed(2));
        const rateDiffPct = loanTimeRate > 0 ? Number(((rateDiff / loanTimeRate) * 100).toFixed(1)) : 0;
        const valueVariance = currentGoldValue - loanTimeGoldValue;
        const principal = Number(p.current_principal_balance ?? p.loan_amount ?? 0);

        const loanTimeLtv = loanTimeGoldValue > 0
          ? Number(((principal / loanTimeGoldValue) * 100).toFixed(1))
          : 0;
        const currentLtv = currentGoldValue > 0
          ? Number(((principal / currentGoldValue) * 100).toFixed(1))
          : 0;
        const ltvDelta = Number((currentLtv - loanTimeLtv).toFixed(1));

        const rateTrend = rateDiff > 0 ? 'high' : rateDiff < 0 ? 'low' : 'same';
        const isLtvBreach = p.status !== 'closed' && currentLtv > safeLtvThreshold;
        const isUnderCollateralized = p.status !== 'closed' && principal > currentGoldValue;

        return {
          ...p,
          netWeight,
          purityLabel: purityRaw,
          principal,
          loanTimeRate,
          loanTimeGoldValue,
          currentSelectedRate,
          currentGoldValue,
          rateDiff,
          rateDiffPct,
          valueVariance,
          loanTimeLtv,
          currentLtv,
          ltvDelta,
          rateTrend,
          isLtvBreach,
          isUnderCollateralized
        };
      });
  }, [
    filteredPledges,
    gvoStatusFilter,
    liveRate22k,
    liveRate24k,
    liveRate18k,
    liveSilverPerGram,
    activeCompareRate22k,
    activeCompareRate24k,
    activeCompareRate18k,
    safeLtvThreshold
  ]);

  const goldValueOverRows = useMemo(() => {
    return goldValueOverAllRows.filter((row) => {
      if (varianceFilter === 'low') return row.rateTrend === 'low';
      if (varianceFilter === 'high') return row.rateTrend === 'high';
      if (varianceFilter === 'same') return row.rateTrend === 'same';
      if (varianceFilter === 'ltv_breach') return row.isLtvBreach;
      return true;
    });
  }, [goldValueOverAllRows, varianceFilter]);

  const goldValueOverSummary = useMemo(() => {
    const totals = goldValueOverRows.reduce(
      (acc, r) => ({
        netWeight: acc.netWeight + r.netWeight,
        principal: acc.principal + r.principal,
        loanTimeValue: acc.loanTimeValue + r.loanTimeGoldValue,
        currentValue: acc.currentValue + r.currentGoldValue,
        valueVariance: acc.valueVariance + r.valueVariance,
        rateHighCount: acc.rateHighCount + (r.rateTrend === 'high' ? 1 : 0),
        rateLowCount: acc.rateLowCount + (r.rateTrend === 'low' ? 1 : 0),
        rateSameCount: acc.rateSameCount + (r.rateTrend === 'same' ? 1 : 0),
        ltvBreachCount: acc.ltvBreachCount + (r.isLtvBreach ? 1 : 0),
        underCollateralCount: acc.underCollateralCount + (r.isUnderCollateralized ? 1 : 0),
        maxCurrentLtv: Math.max(acc.maxCurrentLtv, r.currentLtv)
      }),
      {
        netWeight: 0,
        principal: 0,
        loanTimeValue: 0,
        currentValue: 0,
        valueVariance: 0,
        rateHighCount: 0,
        rateLowCount: 0,
        rateSameCount: 0,
        ltvBreachCount: 0,
        underCollateralCount: 0,
        maxCurrentLtv: 0
      }
    );
    const weightedCurrentLtv = totals.currentValue > 0
      ? Number(((totals.principal / totals.currentValue) * 100).toFixed(1))
      : 0;
    const weightedLoanLtv = totals.loanTimeValue > 0
      ? Number(((totals.principal / totals.loanTimeValue) * 100).toFixed(1))
      : 0;
    return {
      ...totals,
      weightedCurrentLtv,
      weightedLoanLtv
    };
  }, [goldValueOverRows]);

  // Dedicated Fees Collection (Doc Fees, Processing Fees, Appraisal Fees)
  const feesCollectionRows = useMemo(() => {
    return pledges
      .filter((p) => p.status !== 'cancelled' && p.bill_status !== 'cancelled')
      .map((p) => {
      const loanAmount = Number(p.loan_amount || p.principal || 0);
      const docFee = Number(p.doc_charges ?? 50);
      const processingFee = Number(p.processing_fee || 0);
      const appraisalFee = Number(
        p.appraisal_fee ?? (Array.isArray(p.items) && p.items.length > 0 ? p.items.length * 100 : 100)
      );
      const totalFees = docFee + processingFee + appraisalFee;
      return {
        id: p.id,
        pledge_no: p.pledge_no,
        disbursement_date: p.disbursement_date || String(p.created_at || '').slice(0, 10),
        customer_id: p.customer_id,
        customer_code: p.customer_code || `CUST-${1000 + Number(p.customer_id || 0)}`,
        customer_name: p.customer_name || 'Customer',
        customer_phone: p.customer_phone || '',
        company_id: Number(p.company_id || 1),
        company_name: p.company_name || 'Sri Murugan Gold Finance',
        loan_amount: loanAmount,
        net_weight: Number(p.net_weight || 0),
        doc_charges: docFee,
        processing_fee: processingFee,
        appraisal_fee: appraisalFee,
        total_fees: totalFees,
        payment_mode: p.payment_mode || 'cash',
        status: p.status || 'active'
      };
    });
  }, [pledges]);

  const filteredFeesRows = useMemo(() => {
    return feesCollectionRows.filter((row) => {
      if (activeCompanyId && activeCompanyId !== 'all' && Number(row.company_id) !== Number(activeCompanyId)) {
        return false;
      }
      if (!isWithinDateRange(row.disbursement_date, fromDate, toDate)) return false;
      return true;
    });
  }, [feesCollectionRows, activeCompanyId, fromDate, toDate]);

  const feesTotals = useMemo(() => {
    return {
      count: filteredFeesRows.length,
      totalLoanAmount: filteredFeesRows.reduce((s, r) => s + r.loan_amount, 0),
      totalDocCharges: filteredFeesRows.reduce((s, r) => s + r.doc_charges, 0),
      totalProcessingFees: filteredFeesRows.reduce((s, r) => s + r.processing_fee, 0),
      totalAppraisalFees: filteredFeesRows.reduce((s, r) => s + r.appraisal_fee, 0),
      grandTotalFees: filteredFeesRows.reduce((s, r) => s + r.total_fees, 0)
    };
  }, [filteredFeesRows]);

  const reportMeta = {
    fees_collection: {
      badge: 'FEES & CHARGES REVENUE',
      title: 'Fees Collection Report (கட்டண வசூல் அறிக்கை)',
      subtitle:
        'Detailed register of Doc Fees, Processing Fees, and Appraisal Fees collected per pledge/customer with date filtering, company filtering, and instant exports.',
      count: filteredFeesRows.length,
      countLabel: 'loan accounts'
    },
    bill_reports: {
      badge: 'BILL & RECEIPT AUDIT REGISTER',
      title: 'Bill Reports (பில் & ரசீது அறிக்கை)',
      subtitle:
        'Complete register of all Pledge Loan Bills, Interest/Principal Receipts, Renewal Bills, and Loan Closure Bills with status tracking, staff edit/cancel actions, and full user audit trails.',
      count: filteredBills.length,
      countLabel: 'bills'
    },
    daily_collection: {
      badge: 'DAILY COLLECTION REPORT',
      title: 'Daily Collection Report (தினசரி வசூல்)',
      subtitle: 'Audit log of daily customer repayment vouchers, principal recovery, and interest revenue.',
      count: filteredRepayments.length,
      countLabel: 'vouchers'
    },
    vault_audit: {
      badge: 'VAULT STOCK AUDIT',
      title: 'Vault Stock Audit (தங்க இருப்பு தணிக்கை)',
      subtitle: 'Physical certified gold stock verification split between Shop Vault and Bank Refinance.',
      count: activeCustodyPledges.length,
      countLabel: 'active packets'
    },
    repledge_summary: {
      badge: 'REPLEDGE SUMMARY',
      title: 'Repledge Summary (மறு அடகு அறிக்கை)',
      subtitle: 'Commercial bank refinancing exposure, bank rates, and monthly arbitrage spread margins.',
      count: filteredRepledges.length,
      countLabel: 'repledge records'
    },
    pledges_portfolio: {
      badge: 'PORTFOLIO AUDIT',
      title: 'Active & Closed Portfolio (அடகு தணிக்கை)',
      subtitle: 'Complete register comparing Active Pledges, Bank Repledges, and Closed/Redeemed packets.',
      count: filteredPledges.length,
      countLabel: 'loan packets'
    },
    interest_yield: {
      badge: 'INTEREST YIELD & SPREAD',
      title: 'Interest Yield & Spread (வட்டி வருவாய்)',
      subtitle: 'Portfolio lending yields vs. commercial bank refinancing cost and net arbitrage returns.',
      count: yieldRows.length,
      countLabel: 'loan accounts'
    },
    gold_value_over: {
      badge: 'GOLD RATE & VALUATION VARIANCE',
      title: 'Gold Value Over Report (தங்க மதிப்பு வேறுபாடு)',
      subtitle:
        'Compare every loan’s origination gold gram rate & collateral value against live or simulated gold rates to track Rate High, Rate Low, value variance, and LTV impact.',
      count: goldValueOverRows.length,
      countLabel: 'evaluated pledges'
    },
    govt_audit: {
      badge: 'GOVERNMENT STATUTORY AUDIT (12% P.A.)',
      title: 'Government Audit Report — 12% Statutory Cap (அரசு தணிக்கை அறிக்கை)',
      subtitle:
        'Official Pawn Brokers Act & Income Tax filing register. Strictly computes interest at 12.00% p.a. (1.00% / month) regardless of actual customer scheme rate.',
      count: govtAuditRows.length,
      countLabel: 'audited accounts'
    },
    login_history: {
      badge: 'STAFF LOGIN AUDIT & AUTO ATTENDANCE LOG',
      title: 'Staff Login History Report (பணியாளர் உள்நுழைவு அறிக்கை)',
      subtitle:
        'Track every staff login with timestamp, branch location, device/source, and automatic first-login daily Attendance triggers.',
      count: filteredLoginLogs.length,
      countLabel: 'login events'
    }
  }[reportTab] || {
    badge: 'AUDIT & MIS ANALYTICS',
    title: 'Daily Collection Report',
    subtitle: 'Statutory financial audit and gold custody analytics.',
    count: 0,
    countLabel: 'records'
  };

  const handleExportCsv = () => {
    if (reportTab === 'fees_collection') {
      exportToExcelCSV(
        'MRT Gold_fees_collection_report',
        [
          'Pledge No',
          'Disbursement Date',
          'Company Name',
          'Customer ID',
          'Customer Name',
          'Mobile',
          'Loan Amount (INR)',
          'Doc Fees (INR)',
          'Processing Fees (INR)',
          'Appraisal Fees (INR)',
          'Total Fees Collected (INR)',
          'Payment Mode',
          'Loan Status'
        ],
        filteredFeesRows.map((r) => [
          r.pledge_no,
          r.disbursement_date,
          r.company_name,
          r.customer_code,
          r.customer_name,
          r.customer_phone,
          r.loan_amount,
          r.doc_charges,
          r.processing_fee,
          r.appraisal_fee,
          r.total_fees,
          String(r.payment_mode).toUpperCase(),
          r.status.toUpperCase()
        ]),
        feesTotals ? [
          ['TOTAL', '', '', '', '', '', feesTotals.totalLoanAmount, feesTotals.totalDocCharges, feesTotals.totalProcessingFees, feesTotals.totalAppraisalFees, feesTotals.grandTotalFees, '', '']
        ] : []
      );
      return;
    }
    if (reportTab === 'bill_reports') {
      exportToExcelCSV(
        'MRT Gold_bill_reports_audit',
        [
          'Bill / Receipt No',
          'Bill Type',
          'Bill Date',
          'Customer ID',
          'Customer Name',
          'Pledge No',
          'Principal (INR)',
          'Interest (INR)',
          'Total Amount (INR)',
          'Payment Mode',
          'Bill Status',
          'Last Audit Action',
          'Audited By Staff',
          'Staff ID & Role',
          'Audit Date & Time',
          'Audit Reason'
        ],
        filteredBills.map((b) => [
          b.bill_no,
          b.bill_type_label,
          b.bill_date || '',
          b.customer_code || '',
          b.customer_name || '',
          b.pledge_no || '',
          Number(b.principal_amount || 0),
          Number(b.interest_amount || 0),
          Number(b.total_amount || 0),
          String(b.payment_mode || 'cash').toUpperCase(),
          String(b.bill_status || 'active').toUpperCase(),
          b.last_audit ? b.last_audit.action.toUpperCase() : 'ORIGINAL',
          b.last_audit?.staff_name || '—',
          b.last_audit ? `${b.last_audit.staff_code} (${b.last_audit.staff_role})` : '—',
          b.last_audit?.formatted_time || '—',
          b.last_audit?.reason || '—'
        ])
      );
      return;
    }

    if (reportTab === 'daily_collection') {
      exportToExcelCSV(
        'MRT Gold_daily_collection_report',
        ['Voucher Date', 'Receipt No', 'Packet ID', 'Borrower', 'Payment Mode', 'Status', 'Principal Paid (INR)', 'Interest Paid (INR)', 'Total Paid (INR)'],
        filteredRepayments.map((r) => [
          r.payment_date || '',
          r.receipt_no || '',
          r.pledge_no || '',
          r.customer_name || '',
          r.payment_mode || 'Cash',
          String(r.bill_status || 'active').toUpperCase(),
          Number(r.principal_paid || 0),
          Number(r.interest_paid || 0),
          Number(r.total_paid || 0)
        ])
      );
      return;
    }

    if (reportTab === 'vault_audit') {
      exportToExcelCSV(
        'MRT Gold_vault_stock_audit',
        ['Packet Barcode', 'Disbursement Date', 'Borrower', 'Safe / Locker Location', 'Jewel Summary', 'Purity', 'Gross Wt (g)', 'Net Wt (g)', 'Custody State'],
        activeCustodyPledges.map((p) => [
          p.pledge_no,
          p.disbursement_date || '',
          p.customer_name || '',
          p.vault_location || '',
          p.item_summary || '',
          p.purity_karat || '22K',
          Number(p.gross_weight || 0).toFixed(3),
          Number(p.net_weight || 0).toFixed(3),
          p.status === 'repledged' ? 'Stock in Bank (Refinanced)' : 'Stock in Shop (Vault)'
        ])
      );
      return;
    }

    if (reportTab === 'repledge_summary') {
      exportToExcelCSV(
        'MRT Gold_repledge_summary',
        ['Repledge No', 'Repledge Date', 'Packet Ref', 'Customer Name', 'Bank & Branch', 'Bank Loan Ref', 'Bank Loan (INR)', 'Bank Rate (% p.a.)', 'Spread Margin (% p.a.)', 'Status'],
        filteredRepledges.map((r) => [
          r.repledge_no || '',
          r.repledge_date || '',
          r.pledge_no || '',
          r.customer_name || '',
          `${r.bank_name || ''} (${r.bank_branch || ''})`,
          r.bank_loan_ref_no || '',
          Number(r.bank_loan_amount || 0),
          Number(r.bank_interest_rate_pa || 0),
          Number(r.profit_margin_pa || 0),
          r.status === 'active' ? 'Active Refinance' : 'Released to Vault'
        ])
      );
      return;
    }

    if (reportTab === 'pledges_portfolio') {
      exportToExcelCSV(
        'MRT Gold_pledges_portfolio',
        ['Packet No', 'Customer ID', 'Borrower', 'Disbursement Date', 'Due Date', 'Net Wt (g)', 'Loan Disbursed (INR)', 'Principal Balance (INR)', 'Status'],
        filteredPledges.map((p) => [
          p.pledge_no,
          p.customer_code || '',
          p.customer_name || '',
          p.disbursement_date || '',
          p.due_date || '',
          Number(p.net_weight || 0).toFixed(3),
          Number(p.loan_amount || 0),
          Number(p.current_principal_balance ?? p.loan_amount ?? 0),
          p.status === 'active' ? 'Active Plg' : p.status === 'repledged' ? 'Bank Replg' : 'Closed Plg'
        ])
      );
      return;
    }

    if (reportTab === 'interest_yield') {
      exportToExcelCSV(
        'MRT Gold_interest_yield_spread',
        ['Packet No', 'Borrower', 'Disbursement Date', 'Principal (INR)', 'Customer Rate (% p.a.)', 'Bank Refinance Rate (% p.a.)', 'Net Spread (% p.a.)', 'Est. Monthly Interest (INR)', 'Status'],
        yieldRows.map((r) => [
          r.pledge_no,
          r.customer_name || '',
          r.disbursement_date || '',
          r.principal,
          r.annualRate.toFixed(2),
          r.isRefinanced ? r.bankRate.toFixed(2) : '0.00',
          r.netSpreadPa.toFixed(2),
          r.monthlyYieldRs,
          r.status
        ])
      );
      return;
    }

    if (reportTab === 'gold_value_over') {
      exportToExcelCSV(
        'MRT Gold_gold_value_over_report',
        [
          'Pledge No',
          'Disbursement Date',
          'Customer ID',
          'Borrower Name',
          'Purity',
          'Net Weight (g)',
          'Principal Balance (INR)',
          'Loan Time Gram Rate (INR/g)',
          'Loan Time Gold Value (INR)',
          'Current / Selected Gram Rate (INR/g)',
          'Current Gold Value (INR)',
          'Gram Rate Difference (INR/g)',
          'Rate Change (%)',
          'Gold Value Over / Variance (INR)',
          'Rate Direction',
          'Loan Time LTV (%)',
          'Current LTV (%)',
          'LTV Impact Status'
        ],
        goldValueOverRows.map((row) => [
          row.pledge_no,
          row.disbursement_date || '',
          row.customer_code || '',
          row.customer_name || '',
          row.purityLabel,
          row.netWeight.toFixed(3),
          row.principal,
          row.loanTimeRate,
          row.loanTimeGoldValue,
          row.currentSelectedRate,
          row.currentGoldValue,
          row.rateDiff,
          `${row.rateDiffPct > 0 ? '+' : ''}${row.rateDiffPct}%`,
          row.valueVariance,
          row.rateTrend === 'high' ? 'Rate High (Value Up)' : row.rateTrend === 'low' ? 'Rate Low (Value Down)' : 'Unchanged',
          `${row.loanTimeLtv}%`,
          `${row.currentLtv}%`,
          row.isUnderCollateralized
            ? 'Critical: Principal > Gold Value'
            : row.isLtvBreach
              ? `LTV Breach (>${safeLtvThreshold}%)`
              : 'Within Safe LTV'
        ])
      );
      return;
    }

    if (reportTab === 'govt_audit') {
      exportToExcelCSV(
        'MRT Gold_government_audit_report_12pct',
        [
          'Pledge No',
          'Customer ID',
          'Borrower Name',
          'Disbursement Date',
          'Audit As-Of Date',
          'Net Gold Wt (g)',
          'Purity',
          'Principal Amount (INR)',
          'Days Elapsed',
          'Statutory Rate (% p.a.)',
          'Statutory Interest @ 12% (INR)',
          'Statutory Total Payable (INR)',
          'Account Status'
        ],
        govtAuditRows.map((row) => [
          row.pledge_no,
          row.customer_code || '',
          row.customer_name || '',
          row.disbursement_date || '',
          auditAsOfDate,
          Number(row.net_weight || 0).toFixed(3),
          row.purity_karat || '22K',
          row.principal,
          row.daysElapsed,
          '12.00%',
          row.statutoryInterest,
          row.statutoryTotal,
          row.status === 'closed' ? 'Closed / Redeemed' : 'Active'
        ])
      );
      return;
    }

    if (reportTab === 'login_history') {
      exportToExcelCSV(
        'MRT Gold_staff_login_history_report',
        [
          'Staff Code',
          'Staff Name',
          'Username',
          'Role',
          'Branch',
          'Login Date',
          'Login Time (IST)',
          'Source / Device',
          'Attendance Auto-Marked',
          'Status'
        ],
        filteredLoginLogs.map((log) => [
          log.staff_code || '',
          log.full_name || '',
          log.username || '',
          log.role || '',
          log.branch_name || '',
          log.login_date || '',
          log.login_time || '',
          `${log.source || 'Web'} (${log.device || 'Browser'})`,
          log.attendance_auto_marked ? 'Yes (First Login Present)' : 'Already Checked-In',
          log.status || 'success'
        ])
      );
    }
  };

  const handleExportPdf = () => {
    const dateRangeLabel = formatDateRangeLabel(fromDate, toDate);
    if (reportTab === 'fees_collection') {
      exportToPDF({
        filenameBase: 'MRT Gold_fees_collection_report',
        title: 'Fees Collection Report (Doc, Processing & Appraisal Fees)',
        subtitle: `Date Range: ${dateRangeLabel}`,
        companyName: 'MRT Gold Gold Finance',
        dateRangeLabel,
        headers: ['Pledge No', 'Date', 'Customer', 'Loan Amount', 'Doc Fee', 'Proc Fee', 'Appraisal', 'Total Fees', 'Mode'],
        rows: filteredFeesRows.map((r) => [
          r.pledge_no,
          r.disbursement_date,
          `${r.customer_name} (${r.customer_code})`,
          `Rs. ${Math.round(r.loan_amount).toLocaleString('en-IN')}`,
          `Rs. ${Math.round(r.doc_charges).toLocaleString('en-IN')}`,
          `Rs. ${Math.round(r.processing_fee).toLocaleString('en-IN')}`,
          `Rs. ${Math.round(r.appraisal_fee).toLocaleString('en-IN')}`,
          `Rs. ${Math.round(r.total_fees).toLocaleString('en-IN')}`,
          String(r.payment_mode).toUpperCase()
        ]),
        footerSummaryRows: [
          ['Total Loan Accounts', `${feesTotals.count}`],
          ['Total Loan Amount', `Rs. ${Math.round(feesTotals.totalLoanAmount).toLocaleString('en-IN')}`],
          ['Total Doc Fees', `Rs. ${Math.round(feesTotals.totalDocCharges).toLocaleString('en-IN')}`],
          ['Total Processing Fees', `Rs. ${Math.round(feesTotals.totalProcessingFees).toLocaleString('en-IN')}`],
          ['Total Appraisal Fees', `Rs. ${Math.round(feesTotals.totalAppraisalFees).toLocaleString('en-IN')}`],
          ['Grand Total Fees Collected', `Rs. ${Math.round(feesTotals.grandTotalFees).toLocaleString('en-IN')}`]
        ],
        orientation: 'landscape'
      });
      return;
    }
    if (reportTab === 'bill_reports') {
      exportToPDF({
        filenameBase: 'MRT Gold_bill_reports_audit',
        title: 'Bill Reports & Audit Register',
        dateRangeLabel,
        headers: ['Bill No', 'Type', 'Date', 'Customer ID', 'Customer', 'Pledge No', 'Principal', 'Interest', 'Total', 'Mode', 'Status', 'Last Audit'],
        rows: filteredBills.map((b) => [
          b.bill_no,
          b.bill_type_label,
          b.bill_date || '',
          b.customer_code || '',
          b.customer_name || '',
          b.pledge_no || '',
          Number(b.principal_amount || 0),
          Number(b.interest_amount || 0),
          Number(b.total_amount || 0),
          String(b.payment_mode || 'cash').toUpperCase(),
          String(b.bill_status || 'active').toUpperCase(),
          b.last_audit ? `${b.last_audit.staff_name} (${b.last_audit.reason})` : 'Original'
        ]),
        orientation: 'landscape'
      });
      return;
    }
    if (reportTab === 'daily_collection') {
      exportToPDF({
        filenameBase: 'MRT Gold_daily_collection_report',
        title: 'Daily Collection Report',
        dateRangeLabel,
        headers: ['Date', 'Receipt No', 'Packet ID', 'Borrower', 'Mode', 'Status', 'Principal (INR)', 'Interest (INR)', 'Total (INR)'],
        rows: filteredRepayments.map((r) => [
          r.payment_date || '',
          r.receipt_no || '',
          r.pledge_no || '',
          r.customer_name || '',
          r.payment_mode || 'Cash',
          String(r.bill_status || 'active').toUpperCase(),
          Number(r.principal_paid || 0),
          Number(r.interest_paid || 0),
          Number(r.total_paid || 0)
        ]),
        orientation: 'landscape'
      });
      return;
    }
    if (reportTab === 'repledge_summary') {
      exportToPDF({
        filenameBase: 'MRT Gold_repledge_summary',
        title: 'Bank Repledge Summary Report',
        dateRangeLabel,
        headers: ['Repledge No', 'Date', 'Packet', 'Customer', 'Bank & Branch', 'Bank Ref', 'Bank Loan', 'Rate %', 'Spread %', 'Status'],
        rows: filteredRepledges.map((r) => [
          r.repledge_no || '',
          r.repledge_date || '',
          r.pledge_no || '',
          r.customer_name || '',
          `${r.bank_name || ''} (${r.bank_branch || ''})`,
          r.bank_loan_ref_no || '',
          Number(r.bank_loan_amount || 0),
          Number(r.bank_interest_rate_pa || 0),
          Number(r.profit_margin_pa || 0),
          r.status === 'active' ? 'Active' : 'Released'
        ]),
        orientation: 'landscape'
      });
      return;
    }
    if (reportTab === 'pledges_portfolio') {
      exportToPDF({
        filenameBase: 'MRT Gold_pledges_portfolio',
        title: 'Pledges Portfolio Report',
        dateRangeLabel,
        headers: ['Packet No', 'Customer ID', 'Borrower', 'Disbursed', 'Due Date', 'Net Wt (g)', 'Loan (INR)', 'Balance (INR)', 'Status'],
        rows: filteredPledges.map((p) => [
          p.pledge_no,
          p.customer_code || '',
          p.customer_name || '',
          p.disbursement_date || '',
          p.due_date || '',
          Number(p.net_weight || 0).toFixed(2),
          Number(p.loan_amount || 0),
          Number(p.current_principal_balance ?? p.loan_amount ?? 0),
          p.status
        ]),
        orientation: 'landscape'
      });
      return;
    }
    if (reportTab === 'interest_yield') {
      exportToPDF({
        filenameBase: 'MRT Gold_interest_yield_spread',
        title: 'Interest Yield & Spread Analysis Report',
        dateRangeLabel,
        headers: ['Packet No', 'Borrower', 'Disbursed', 'Principal', 'Cust Rate %', 'Bank Rate %', 'Net Spread %', 'Est. Monthly', 'Status'],
        rows: yieldRows.map((r) => [
          r.pledge_no,
          r.customer_name || '',
          r.disbursement_date || '',
          r.principal,
          r.annualRate.toFixed(2),
          r.isRefinanced ? r.bankRate.toFixed(2) : '0.00',
          r.netSpreadPa.toFixed(2),
          r.monthlyYieldRs,
          r.status
        ]),
        orientation: 'landscape'
      });
      return;
    }
    if (reportTab === 'gold_value_over') {
      exportToPDF({
        filenameBase: 'MRT Gold_gold_value_over_report',
        title: 'Gold Value Over & LTV Variance Report',
        dateRangeLabel,
        headers: ['Pledge No', 'Customer', 'Purity', 'Net (g)', 'Principal', 'Loan Rate', 'Curr Rate', 'Loan Val', 'Curr Val', 'Variance', 'Curr LTV %'],
        rows: goldValueOverRows.map((row) => [
          row.pledge_no,
          row.customer_name || '',
          row.purityLabel,
          row.netWeight.toFixed(2),
          row.principal,
          row.loanTimeRate,
          row.currentSelectedRate,
          row.loanTimeGoldValue,
          row.currentGoldValue,
          row.valueVariance,
          `${row.currentLtv}%`
        ]),
        orientation: 'landscape'
      });
      return;
    }
    if (reportTab === 'govt_audit') {
      exportToPDF({
        filenameBase: 'MRT Gold_government_audit_report_12pct',
        title: 'Statutory Government Audit Report (12% p.a.)',
        subtitle: `Audit As-Of Date: ${auditAsOfDate}`,
        dateRangeLabel,
        headers: ['Pledge No', 'Customer ID', 'Borrower', 'Disbursed', 'Net (g)', 'Principal', 'Days', 'Rate', 'Interest @12%', 'Total Payable', 'Status'],
        rows: govtAuditRows.map((row) => [
          row.pledge_no,
          row.customer_code || '',
          row.customer_name || '',
          row.disbursement_date || '',
          Number(row.net_weight || 0).toFixed(2),
          row.principal,
          row.daysElapsed,
          '12.00%',
          row.statutoryInterest,
          row.statutoryTotal,
          row.status === 'closed' ? 'Closed' : 'Active'
        ]),
        orientation: 'landscape'
      });
      return;
    }

    if (reportTab === 'login_history') {
      exportToPDF({
        filenameBase: 'MRT Gold_staff_login_history_report',
        title: 'Staff Login History & Auto-Attendance Audit Report',
        subtitle: `Date Range: ${dateRangeLabel}`,
        companyName: 'MRT Gold Gold Finance',
        dateRangeLabel,
        headers: ['Code', 'Staff Name', 'Role', 'Branch', 'Date', 'Time', 'Source / Device', 'Auto Att.', 'Status'],
        rows: filteredLoginLogs.map((log) => [
          log.staff_code || '',
          log.full_name || '',
          log.role || '',
          log.branch_name || '',
          log.login_date || '',
          log.login_time || '',
          log.device || log.source || 'Web',
          log.attendance_auto_marked ? 'Marked Present' : 'Existing',
          log.status || 'success'
        ]),
        orientation: 'landscape'
      });
    }
  };

  const handleClearDates = () => {
    setFromDate('');
    setToDate('');
  };

  if (reportTab === 'vault_audit') {
    return <VaultAuditView onRefreshData={onRefreshData} />;
  }

  if (reportTab === 'audit_reports') {
    return (
      <div className="space-y-5">
        <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold border bg-amber-50 text-amber-800 border-amber-200">
                AUDITOR JEWEL VERIFICATION
              </span>
              <span className="text-slate-500 text-xs font-medium">
                Purity-Based Loan Value &amp; Variance Audit
              </span>
            </div>
            <h1 className="text-[22px] sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
              Audit Reports — Jewel Purity &amp; Valuation
            </h1>
            <p className="text-[13px] text-slate-500 mt-1 max-w-3xl leading-relaxed">
              Verify audited gold purity (24K, 22K/916, 20K, 18K), net weight, condition, and compare purity-based eligible loan value against disbursed principal.
            </p>
          </div>
        </div>
        <AuditReportsView
          pledges={pledges}
          goldRates={goldRates}
          locations={locations}
          onRefreshData={onRefreshData}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Screen Header Banner */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span
              className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${reportTab === 'govt_audit'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : reportTab === 'gold_value_over'
                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
            >
              {reportMeta.badge}
            </span>
            <span className="text-slate-500 text-xs font-medium">MRT Gold Statutory &amp; Risk Reports</span>
          </div>
          <h1 className="text-[22px] sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
            {reportMeta.title}
          </h1>
          <p className="text-[13px] text-slate-500 mt-1 max-w-3xl leading-relaxed">{reportMeta.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-[13px] rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Print / Save PDF</span>
        </button>
      </div>

      {/* Reusable Date Range Filter + CSV + PDF + Print Toolbar */}
      <DateExportToolbar
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onClearDates={handleClearDates}
        onExportCsv={handleExportCsv}
        onExportPdf={handleExportPdf}
        onPrint={() => window.print()}
        recordCount={reportMeta.count}
        recordLabel={reportMeta.countLabel}
        extraLeft={
          reportTab === 'govt_audit' ? (
            <div className="flex flex-wrap items-center gap-2 pl-0 sm:pl-2 sm:border-l sm:border-slate-200">
              <label className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs">
                <span className="text-[11px] font-semibold uppercase text-emerald-800">Audit Date</span>
                <input
                  type="date"
                  value={auditAsOfDate}
                  onChange={(e) => setAuditAsOfDate(e.target.value)}
                  className="bg-transparent font-mono text-xs text-emerald-950 font-semibold focus:outline-none"
                />
              </label>

              <select
                value={auditStatusFilter}
                onChange={(e) => setAuditStatusFilter(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:outline-none"
                aria-label="Filter Audited Loan Status"
              >
                <option value="all">All Accounts</option>
                <option value="open">Open / Active Only</option>
                <option value="closed">Closed / Redeemed Only</option>
              </select>
            </div>
          ) : reportTab === 'gold_value_over' ? (
            <div className="flex flex-wrap items-center gap-2 pl-0 sm:pl-2 sm:border-l sm:border-slate-200">
              <select
                value={varianceFilter}
                onChange={(e) => setVarianceFilter(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:outline-none"
                aria-label="Filter Rate Variance Direction"
              >
                <option value="all">All Rate Directions</option>
                <option value="low">Rate Low / Value Down (LESS)</option>
                <option value="high">Rate High / Value Up (HIGH)</option>
                <option value="same">Same Rate (Unchanged)</option>
                <option value="ltv_breach">LTV Breach (&gt;{safeLtvThreshold}%)</option>
              </select>

              <select
                value={gvoStatusFilter}
                onChange={(e) => setGvoStatusFilter(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:outline-none"
                aria-label="Filter Pledge Account Status"
              >
                <option value="open">Open / Active Only</option>
                <option value="all">All Pledges</option>
                <option value="closed">Closed / Redeemed</option>
              </select>
            </div>
          ) : reportTab === 'bill_reports' ? (
            <div className="flex flex-wrap items-center gap-2 pl-0 sm:pl-2 sm:border-l sm:border-slate-200">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={billSearch}
                  onChange={(e) => setBillSearch(e.target.value)}
                  placeholder="Search Bill No / Customer ID..."
                  className="pl-9 pr-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs font-medium text-slate-900 w-56 focus:outline-none focus:border-amber-500"
                />
              </div>

              <select
                value={billStatusFilter}
                onChange={(e) => setBillStatusFilter(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:outline-none"
                aria-label="Filter Bill Status"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="edited">Edited</option>
                <option value="cancelled">Cancelled</option>
              </select>

              <select
                value={billTypeFilter}
                onChange={(e) => setBillTypeFilter(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:outline-none"
                aria-label="Filter Bill Type"
              >
                <option value="all">All Bill Types</option>
                <option value="pledge_bill">Pledge Loan Bills</option>
                <option value="collection_receipt">Interest / Principal Receipts</option>
                <option value="renewal_bill">Renewal Bills</option>
                <option value="closure_bill">Loan Closure Bills</option>
              </select>
            </div>
          ) : null
        }
      />

      {/* Printable Report Area */}
      <div id="MRT Gold-register-print" className="MRT Gold-register-print space-y-4">
        {/* Print-Only Statutory Letterhead */}
        <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4 text-center">
          <div className="text-lg font-extrabold uppercase text-slate-950 tracking-tight">
            MRT GOLD GOLD FINANCE &amp; BANKERS
          </div>
          <div className="text-[11px] font-semibold text-slate-700">
            Licensed Pawnbrokers &bull; Regn No: PB/CHN/2026/891 &bull; No. 45, Bazaar Road, T. Nagar, Chennai - 600017
          </div>
          <div className="text-sm font-bold text-slate-900 mt-1.5 uppercase">
            {reportMeta.title}
          </div>
          <div className="text-[10px] font-mono text-slate-600 mt-0.5">
            Period: {formatDateRangeLabel(fromDate, toDate)}
            {reportTab === 'govt_audit' ? ` | Statutory Audit As-Of: ${auditAsOfDate} | Statutory Interest Cap: 12.00% p.a.` : ''}
            {reportTab === 'gold_value_over'
              ? ` | Comparison 22K Rate: ₹${activeCompareRate22k.toLocaleString('en-IN')}/g (${rateCompareMode === 'custom' ? 'Custom Rate' : 'Live Benchmark'}) | Safe LTV Cap: ${safeLtvThreshold}%`
              : ''}
            {` | Generated: ${new Date().toLocaleDateString('en-IN')}`}
          </div>
        </div>

        {/* =============================================================== */}
        {/* FEES COLLECTION REPORT (Doc Fees, Processing Fees & Appraisal Fees) */}
        {/* =============================================================== */}
        {reportTab === 'fees_collection' && (
          <div className="space-y-4">
            {/* Fees Collection KPI Summary */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Total Doc Fees
                </span>
                <span className="text-2xl font-black font-mono text-slate-900 block mt-1">
                  {formatCurrency(feesTotals.totalDocCharges)}
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block font-medium">
                  {feesTotals.count} pledged loan(s)
                </span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 block">
                  Total Processing Fees
                </span>
                <span className="text-2xl font-black font-mono text-indigo-950 block mt-1">
                  {formatCurrency(feesTotals.totalProcessingFees)}
                </span>
                <span className="text-[11px] text-indigo-700 mt-1 block font-medium">
                  Pawn loan sanction charge
                </span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-700 block">
                  Total Appraisal Fees
                </span>
                <span className="text-2xl font-black font-mono text-amber-950 block mt-1">
                  {formatCurrency(feesTotals.totalAppraisalFees)}
                </span>
                <span className="text-[11px] text-amber-700 mt-1 block font-medium">
                  Assay &amp; purity certification
                </span>
              </div>

              <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white rounded-xl p-4 shadow-xs">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-100 block">
                  Grand Total Fees Collected
                </span>
                <span className="text-2xl font-black font-mono block mt-1 text-white">
                  {formatCurrency(feesTotals.grandTotalFees)}
                </span>
                <span className="text-[11px] text-emerald-100 mt-1 block font-medium">
                  Doc + Processing + Appraisal
                </span>
              </div>
            </div>

            {/* Fees Collection Register Table */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                      <th className="p-3">Pledge No</th>
                      <th className="p-3">Date</th>
                      <th className="p-3">Company Book</th>
                      <th className="p-3">Customer Details</th>
                      <th className="p-3 text-right">Loan Amount</th>
                      <th className="p-3 text-right">Doc Fees</th>
                      <th className="p-3 text-right">Processing Fee</th>
                      <th className="p-3 text-right">Appraisal Fee</th>
                      <th className="p-3 text-right font-black text-emerald-800">Total Fees</th>
                      <th className="p-3 text-center">Mode</th>
                      <th className="p-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredFeesRows.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="p-8 text-center text-slate-400">
                          No loan fees records found for the selected company and date range.
                        </td>
                      </tr>
                    ) : (
                      filteredFeesRows.map((r) => (
                        <tr key={r.id} className="hover:bg-amber-50/30 transition-colors">
                          <td className="p-3 font-mono font-bold text-slate-900">{r.pledge_no}</td>
                          <td className="p-3 font-mono text-slate-600 whitespace-nowrap">{r.disbursement_date}</td>
                          <td className="p-3 text-slate-700 font-semibold">{r.company_name}</td>
                          <td className="p-3">
                            <span className="font-bold text-slate-900 block">{r.customer_name}</span>
                            <span className="font-mono text-[10px] text-slate-500">{r.customer_code} · {r.customer_phone}</span>
                          </td>
                          <td className="p-3 text-right font-mono font-semibold text-slate-800">
                            {formatCurrency(r.loan_amount)}
                          </td>
                          <td className="p-3 text-right font-mono text-slate-700">
                            {formatCurrency(r.doc_charges)}
                          </td>
                          <td className="p-3 text-right font-mono text-indigo-900 font-semibold">
                            {formatCurrency(r.processing_fee)}
                          </td>
                          <td className="p-3 text-right font-mono text-amber-900 font-semibold">
                            {formatCurrency(r.appraisal_fee)}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-emerald-800">
                            {formatCurrency(r.total_fees)}
                          </td>
                          <td className="p-3 text-center font-mono uppercase text-slate-600">
                            {r.payment_mode}
                          </td>
                          <td className="p-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${r.status === 'closed'
                                ? 'bg-slate-100 text-slate-700'
                                : r.status === 'repledged'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-emerald-100 text-emerald-800'
                                }`}
                            >
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {filteredFeesRows.length > 0 && (
                    <tfoot className="bg-slate-50 border-t-2 border-slate-300 font-mono text-xs font-black text-slate-900">
                      <tr>
                        <td colSpan={4} className="p-3 text-right font-sans font-bold text-slate-700">
                          Total ({feesTotals.count} loans):
                        </td>
                        <td className="p-3 text-right">{formatCurrency(feesTotals.totalLoanAmount)}</td>
                        <td className="p-3 text-right">{formatCurrency(feesTotals.totalDocCharges)}</td>
                        <td className="p-3 text-right text-indigo-950">{formatCurrency(feesTotals.totalProcessingFees)}</td>
                        <td className="p-3 text-right text-amber-950">{formatCurrency(feesTotals.totalAppraisalFees)}</td>
                        <td className="p-3 text-right text-emerald-800 text-sm">{formatCurrency(feesTotals.grandTotalFees)}</td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 0. BILL REPORTS (Pledge Bills, Receipts, Renewals & Closures)   */}
        {/* =============================================================== */}
        {reportTab === 'bill_reports' && (
          <div className="space-y-4">
            {billFeedback && (
              <div className="print:hidden p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{billFeedback}</span>
              </div>
            )}

            {/* Bill Reports KPI Summary */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">Total Bills</span>
                <span className="text-2xl font-black font-mono text-slate-900 block mt-1">{billReportStats.totalCount}</span>
                <span className="text-xs text-slate-500 block mt-0.5">{formatDateRangeLabel(fromDate, toDate)}</span>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block">Active &amp; Valid Value</span>
                <span className="text-2xl font-black font-mono text-emerald-950 block mt-1">{formatCurrency(billReportStats.validTotalAmount)}</span>
                <span className="text-xs text-emerald-700 font-semibold block mt-0.5">{billReportStats.activeCount} Active Original</span>
              </div>
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-800 block">Edited Bills</span>
                <span className="text-2xl font-black font-mono text-amber-950 block mt-1">{billReportStats.editedCount}</span>
                <span className="text-xs text-amber-800 font-semibold block mt-0.5">Audited Revisions</span>
              </div>
              <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-800 block">Cancelled Bills</span>
                <span className="text-2xl font-black font-mono text-rose-900 block mt-1">{billReportStats.cancelledCount}</span>
                <span className="text-xs text-rose-700 font-semibold block mt-0.5">Reversed: {formatCurrency(billReportStats.cancelledTotalAmount)}</span>
              </div>
            </div>

            {/* Bills Register Table */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-base text-slate-900">
                  Generated Pledge Bills, Collection Receipts &amp; Closure Register
                </h3>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  {!canEditBills && !canCancelBills && (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 font-semibold">
                      View-Only Role (Edit/Cancel Locked)
                    </span>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider bg-slate-50">
                      <th className="p-3">Bill No &amp; Type</th>
                      <th className="p-3">Date</th>
                      <th className="p-3">Customer</th>
                      <th className="p-3">Pledge No</th>
                      <th className="p-3 text-right">Principal</th>
                      <th className="p-3 text-right">Interest</th>
                      <th className="p-3 text-right">Total Amount</th>
                      <th className="p-3">Status &amp; Audit Trail</th>
                      <th className="p-3 text-right print:hidden">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {billsLoading ? (
                      <tr>
                        <td colSpan="9" className="text-center py-10 text-slate-500 font-medium">
                          Loading bill audit register...
                        </td>
                      </tr>
                    ) : filteredBills.length === 0 ? (
                      <tr>
                        <td colSpan="9" className="text-center py-10 text-slate-400 font-medium">
                          No bills or receipts match your selected filters.
                        </td>
                      </tr>
                    ) : (
                      filteredBills.map((b) => {
                        const isCancelled = b.bill_status === 'cancelled';
                        const isEdited = b.bill_status === 'edited';
                        return (
                          <tr key={b.bill_uid} className={`hover:bg-slate-50/90 ${isCancelled ? 'bg-rose-50/35' : ''}`}>
                            <td className="p-3 align-top">
                              <span className={`font-mono font-extrabold block ${isCancelled ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                                {b.bill_no}
                              </span>
                              <span
                                className={`inline-block mt-1 px-2 py-0.5 rounded font-semibold text-xs ${b.bill_type === 'pledge_bill'
                                  ? 'bg-amber-50 text-amber-900 border border-amber-200'
                                  : b.bill_type === 'closure_bill'
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : b.bill_type === 'renewal_bill'
                                      ? 'bg-purple-50 text-purple-800 border border-purple-200'
                                      : 'bg-blue-50 text-blue-800 border border-blue-200'
                                  }`}
                              >
                                {b.bill_type_label}
                              </span>
                            </td>
                            <td className="p-3 align-top font-mono text-slate-700 whitespace-nowrap">{b.bill_date}</td>
                            <td className="p-3 align-top">
                              <span className="font-bold text-slate-900 block">{b.customer_name}</span>
                              <span className="font-mono text-slate-500 text-xs">{b.customer_code}</span>
                            </td>
                            <td className="p-3 align-top font-mono font-bold text-amber-900 whitespace-nowrap">{b.pledge_no}</td>
                            <td className={`p-3 align-top text-right font-mono whitespace-nowrap ${isCancelled ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                              {formatCurrency(b.principal_amount)}
                            </td>
                            <td className={`p-3 align-top text-right font-mono whitespace-nowrap ${isCancelled ? 'line-through text-slate-400' : 'text-amber-800 font-semibold'}`}>
                              {formatCurrency(b.interest_amount)}
                            </td>
                            <td className="p-3 align-top text-right whitespace-nowrap">
                              <span className={`font-mono font-black text-sm block ${isCancelled ? 'line-through text-rose-500' : 'text-slate-900'}`}>
                                {formatCurrency(b.total_amount)}
                              </span>
                              <span className="uppercase font-mono text-xs text-slate-500">{b.payment_mode}</span>
                            </td>
                            <td className="p-3 align-top min-w-[220px]">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-md font-bold uppercase text-xs ${isCancelled
                                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                  : isEdited
                                    ? 'bg-amber-100 text-amber-900 border border-amber-200'
                                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  }`}
                              >
                                {b.bill_status}
                              </span>
                              {b.last_audit && (
                                <div className="mt-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-0.5">
                                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                                    <UserCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                    <span>{b.last_audit.staff_name}</span>
                                    <span className="font-mono text-slate-500">({b.last_audit.staff_code} · {b.last_audit.staff_role})</span>
                                  </div>
                                  <div className="font-mono text-slate-500">{b.last_audit.formatted_time}</div>
                                  <div className="text-slate-700 italic">&ldquo;{b.last_audit.reason}&rdquo;</div>
                                </div>
                              )}
                            </td>
                            <td className="p-3 align-top text-right whitespace-nowrap print:hidden">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setActiveBillModal({ bill: b, mode: 'audit' })}
                                  title="View Audit Trail"
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <History className="w-3.5 h-3.5" />
                                  <span>Audit{b.audit_trail?.length > 0 ? ` (${b.audit_trail.length})` : ''}</span>
                                </button>
                                {!isCancelled && canEditBills && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveBillModal({ bill: b, mode: 'edit' })}
                                    title="Edit Bill with Audit Reason"
                                    className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Edit</span>
                                  </button>
                                )}
                                {!isCancelled && canCancelBills && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveBillModal({ bill: b, mode: 'cancel' })}
                                    title="Cancel Bill & Reverse Ledger"
                                    className="px-2.5 py-1.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>Cancel</span>
                                  </button>
                                )}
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
          </div>
        )}

        {/* =============================================================== */}
        {/* 1. DAILY COLLECTION REPORT                                      */}
        {/* =============================================================== */}
        {reportTab === 'daily_collection' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">Total Collections</span>
                <span className="text-2xl font-black text-slate-900 font-mono">
                  {formatCurrency(totalCollections)}
                </span>
                <span className="text-[11px] text-emerald-700 font-bold block mt-1">
                  {filteredRepayments.length} Vouchers ({formatDateRangeLabel(fromDate, toDate)})
                </span>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">Principal Recovered</span>
                <span className="text-2xl font-black text-slate-900 font-mono">
                  {formatCurrency(totalPrincipalCollected)}
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">Capital Inflow</span>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">Interest Revenue</span>
                <span className="text-2xl font-black text-amber-900 font-mono">
                  {formatCurrency(totalInterestCollected)}
                </span>
                <span className="text-[11px] text-amber-800 font-bold block mt-1">Net Interest Inflow</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
              <h3 className="font-bold text-sm text-slate-900 mb-3">Daily Repayment Vouchers Audit Log</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                      <th className="p-2.5">Voucher Date</th>
                      <th className="p-2.5">Receipt No</th>
                      <th className="p-2.5">Packet ID</th>
                      <th className="p-2.5">Borrower</th>
                      <th className="p-2.5">Mode</th>
                      <th className="p-2.5 text-right">Principal</th>
                      <th className="p-2.5 text-right">Interest</th>
                      <th className="p-2.5 text-right">Total Paid</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-sans">
                    {filteredRepayments.length === 0 ? (
                      <tr>
                        <td colSpan="8" className="text-center py-8 text-slate-400">
                          No repayment vouchers found for the selected date range.
                        </td>
                      </tr>
                    ) : (
                      filteredRepayments.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="p-2.5 font-mono text-slate-600 whitespace-nowrap">{r.payment_date}</td>
                          <td className="p-2.5 font-mono font-bold text-amber-900">{r.receipt_no}</td>
                          <td className="p-2.5 font-mono text-slate-800">{r.pledge_no}</td>
                          <td className="p-2.5 font-bold text-slate-900">{r.customer_name}</td>
                          <td className="p-2.5 uppercase text-[10px] font-mono text-slate-500">{r.payment_mode}</td>
                          <td className="p-2.5 text-right font-mono">{formatCurrency(r.principal_paid)}</td>
                          <td className="p-2.5 text-right font-mono font-bold text-amber-800">
                            {formatCurrency(r.interest_paid)}
                          </td>
                          <td className="p-2.5 text-right font-mono font-black text-emerald-800 text-sm">
                            {formatCurrency(r.total_paid)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 2. VAULT STOCK AUDIT                                            */}
        {/* =============================================================== */}
        {reportTab === 'vault_audit' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">Stock in Shop (Vault)</span>
                <span className="text-2xl font-black text-amber-900 font-mono">{shopVaultGrams.toFixed(3)}g</span>
                <span className="text-[11px] text-emerald-700 font-bold block mt-1">
                  {shopVaultPledges.length} Packets in Safe
                </span>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">Stock in Bank (Repledged)</span>
                <span className="text-2xl font-black text-blue-900 font-mono">{repledgedGrams.toFixed(3)}g</span>
                <span className="text-[11px] text-blue-700 font-bold block mt-1">
                  {repledgedPledges.length} Packets in Banks
                </span>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">Total Certified Gold Stock</span>
                <span className="text-2xl font-black text-slate-900 font-mono">{totalInCustodyGrams.toFixed(3)}g</span>
                <span className="text-[11px] text-slate-600 font-bold block mt-1">100% Insured Custody</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-slate-900">Physical Gold Stock Balance by Safe &amp; Locker</h3>
                <span className="text-xs font-mono text-amber-900 font-bold">
                  Total In Custody: {totalInCustodyGrams.toFixed(3)}g
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                      <th className="p-2.5">Packet Barcode</th>
                      <th className="p-2.5">Date</th>
                      <th className="p-2.5">Borrower</th>
                      <th className="p-2.5">Locker Safe Location</th>
                      <th className="p-2.5">Jewel Summary</th>
                      <th className="p-2.5">Purity</th>
                      <th className="p-2.5 text-right">Gross Wt (g)</th>
                      <th className="p-2.5 text-right">Net Wt (g)</th>
                      <th className="p-2.5">Custody State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-sans">
                    {activeCustodyPledges.length === 0 ? (
                      <tr>
                        <td colSpan="9" className="text-center py-8 text-slate-400">
                          No active vault packets found for the selected date range.
                        </td>
                      </tr>
                    ) : (
                      activeCustodyPledges.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="p-2.5 font-mono font-bold text-amber-900">{p.pledge_no}</td>
                          <td className="p-2.5 font-mono text-slate-600 whitespace-nowrap">{p.disbursement_date}</td>
                          <td className="p-2.5 font-bold text-slate-900">{p.customer_name}</td>
                          <td className="p-2.5 font-medium text-slate-800">{p.vault_location}</td>
                          <td className="p-2.5 text-slate-700">{p.item_summary}</td>
                          <td className="p-2.5 font-bold text-slate-900">{p.purity_karat || '22K'}</td>
                          <td className="p-2.5 text-right font-mono">{Number(p.gross_weight || 0).toFixed(3)}g</td>
                          <td className="p-2.5 text-right font-mono font-black text-amber-950 text-sm">
                            {Number(p.net_weight || 0).toFixed(3)}g
                          </td>
                          <td className="p-2.5">
                            {p.status === 'repledged' ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                Stock in Bank
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Stock in Shop
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 3. REPLEDGE SUMMARY                                             */}
        {/* =============================================================== */}
        {reportTab === 'repledge_summary' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                Commercial Bank Refinancing &amp; Arbitrage Yield Summary
              </h3>
              <span className="text-xs font-mono font-bold text-blue-900">
                Active Repledges: {activeRepledgesList.length}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] text-slate-500 uppercase block font-sans">Bank Borrowing</span>
                <strong className="text-slate-900 text-lg">{formatCurrency(totalBankBorrowing)}</strong>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] text-slate-500 uppercase block font-sans">Gold in Bank</span>
                <strong className="text-amber-900 text-lg">{repledgedGrams.toFixed(1)}g</strong>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] text-slate-500 uppercase block font-sans">Avg Bank Rate</span>
                <strong className="text-slate-800 text-lg">{avgBankRate.toFixed(2)}% p.a.</strong>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                <span className="text-[10px] text-emerald-800 uppercase block font-sans">Monthly Profit Spread</span>
                <strong className="text-emerald-900 text-lg">+{formatCurrency(monthlyArbitrageSpread)}</strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                    <th className="p-2.5">Repledge No</th>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Packet Ref</th>
                    <th className="p-2.5">Customer Name</th>
                    <th className="p-2.5">Bank &amp; Branch</th>
                    <th className="p-2.5">Bank Loan Ref</th>
                    <th className="p-2.5 text-right">Bank Loan (₹)</th>
                    <th className="p-2.5 text-right">Spread Margin</th>
                    <th className="p-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {filteredRepledges.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="text-center py-8 text-slate-400">
                        No repledge entries found for the selected date range.
                      </td>
                    </tr>
                  ) : (
                    filteredRepledges.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="p-2.5 font-mono font-bold text-blue-900">{r.repledge_no}</td>
                        <td className="p-2.5 font-mono text-slate-600 whitespace-nowrap">{r.repledge_date}</td>
                        <td className="p-2.5 font-mono text-amber-900 font-bold">{r.pledge_no}</td>
                        <td className="p-2.5 font-bold text-slate-900">{r.customer_name}</td>
                        <td className="p-2.5 text-slate-700">
                          {r.bank_name} ({r.bank_branch})
                        </td>
                        <td className="p-2.5 font-mono text-slate-800">{r.bank_loan_ref_no}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-blue-900">
                          {formatCurrency(r.bank_loan_amount)}
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-emerald-700">
                          +{r.profit_margin_pa}% p.a.
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${r.status === 'active'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-slate-100 text-slate-600'
                              }`}
                          >
                            {r.status === 'active' ? 'Active Refinance' : 'Released to Vault'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 4. ACTIVE & CLOSED PORTFOLIO                                    */}
        {/* =============================================================== */}
        {reportTab === 'pledges_portfolio' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Active Pledges (Shop)</span>
                <span className="text-2xl font-black text-amber-900 font-mono">{shopVaultPledges.length}</span>
                <span className="text-[10px] text-slate-500 block">In Shop Vault</span>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Active Repledges</span>
                <span className="text-2xl font-black text-blue-900 font-mono">{repledgedPledges.length}</span>
                <span className="text-[10px] text-slate-500 block">In Bank Refinance</span>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Closed Pledges</span>
                <span className="text-2xl font-black text-slate-700 font-mono">{closedPledges.length}</span>
                <span className="text-[10px] text-emerald-700 font-bold block">100% Settled</span>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Outstanding Principal</span>
                <span className="text-2xl font-black text-slate-900 font-mono">
                  {formatCurrency(activePrincipalSum)}
                </span>
                <span className="text-[10px] text-slate-500 block">Asset Book Value</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
              <h3 className="font-bold text-sm text-slate-900 mb-3">Complete Loan Packets Ledger Audit</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                      <th className="p-2.5">Packet No</th>
                      <th className="p-2.5">Borrower</th>
                      <th className="p-2.5">Net Wt</th>
                      <th className="p-2.5 text-right">Loan Disbursed</th>
                      <th className="p-2.5 text-right">Principal Bal</th>
                      <th className="p-2.5">Disbursement Date</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-sans">
                    {filteredPledges.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="text-center py-8 text-slate-400">
                          No loan packets found in the selected date range.
                        </td>
                      </tr>
                    ) : (
                      filteredPledges.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="p-2.5 font-mono font-bold text-amber-900">{p.pledge_no}</td>
                          <td className="p-2.5 font-bold text-slate-900">{p.customer_name}</td>
                          <td className="p-2.5 font-mono">{Number(p.net_weight || 0).toFixed(3)}g</td>
                          <td className="p-2.5 text-right font-mono">{formatCurrency(p.loan_amount)}</td>
                          <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                            {formatCurrency(p.current_principal_balance ?? p.loan_amount)}
                          </td>
                          <td className="p-2.5 font-mono text-slate-600 whitespace-nowrap">{p.disbursement_date}</td>
                          <td className="p-2.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${p.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : p.status === 'repledged'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : 'bg-slate-100 text-slate-600'
                                }`}
                            >
                              {p.status === 'active' ? 'Active Plg' : p.status === 'repledged' ? 'Bank Replg' : 'Closed Plg'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 5. INTEREST YIELD & SPREAD                                      */}
        {/* =============================================================== */}
        {reportTab === 'interest_yield' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
              <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs">
                <span className="text-[10px] text-slate-500 uppercase block font-sans">Avg Customer Lending Yield</span>
                <strong className="text-amber-900 text-xl block mt-0.5">{avgCustomerAnnualYield.toFixed(2)}% p.a.</strong>
              </div>
              <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs">
                <span className="text-[10px] text-slate-500 uppercase block font-sans">Average Bank Refinance Cost</span>
                <strong className="text-blue-900 text-xl block mt-0.5">{avgBankRate.toFixed(2)}% p.a.</strong>
              </div>
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl shadow-xs">
                <span className="text-[10px] text-emerald-800 uppercase block font-sans">Est. Active Monthly Interest Yield</span>
                <strong className="text-emerald-900 text-xl block mt-0.5">{formatCurrency(totalMonthlyYieldRs)} / mo</strong>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <h3 className="font-bold text-sm text-slate-900">Loan-Wise Interest Yield &amp; Arbitrage Spread</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                      <th className="p-2.5">Packet No</th>
                      <th className="p-2.5">Borrower</th>
                      <th className="p-2.5">Disbursed On</th>
                      <th className="p-2.5 text-right">Principal (₹)</th>
                      <th className="p-2.5 text-right">Scheme Rate</th>
                      <th className="p-2.5 text-right">Bank Cost</th>
                      <th className="p-2.5 text-right">Net Spread</th>
                      <th className="p-2.5 text-right">Est. Monthly Yield</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {yieldRows.length === 0 ? (
                      <tr>
                        <td colSpan="8" className="text-center py-8 text-slate-400">
                          No accounts found for the selected date range.
                        </td>
                      </tr>
                    ) : (
                      yieldRows.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="p-2.5 font-mono font-bold text-amber-900">{r.pledge_no}</td>
                          <td className="p-2.5 font-bold text-slate-900">{r.customer_name}</td>
                          <td className="p-2.5 font-mono text-slate-600 whitespace-nowrap">{r.disbursement_date}</td>
                          <td className="p-2.5 text-right font-mono font-bold">{formatCurrency(r.principal)}</td>
                          <td className="p-2.5 text-right font-mono text-amber-900 font-semibold">
                            {r.annualRate.toFixed(2)}% p.a.
                          </td>
                          <td className="p-2.5 text-right font-mono text-blue-800">
                            {r.isRefinanced ? `${r.bankRate.toFixed(2)}% p.a.` : '—'}
                          </td>
                          <td className="p-2.5 text-right font-mono font-bold text-emerald-700">
                            +{r.netSpreadPa.toFixed(2)}% p.a.
                          </td>
                          <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                            {formatCurrency(r.monthlyYieldRs)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 6. GOVERNMENT AUDIT REPORT (STRICT 12.00% P.A. STATUTORY CAP)   */}
        {/* =============================================================== */}
        {reportTab === 'govt_audit' && (
          <div className="space-y-4">
            {/* Statutory Compliance Notice Banner */}
            <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-emerald-950">
                    Statutory Government Norm Applied: Strictly 12.00% Per Annum (1.00% / Month Simple Pro-Rata)
                  </p>
                  <p className="text-[11px] text-emerald-800 mt-0.5">
                    All accounts below are normalized strictly to the government statutory interest ceiling of <strong>12% p.a.</strong> regardless of individual commercial scheme rates, ready for Income Tax &amp; Pawnbroker License Audit filing.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-900 font-mono font-extrabold text-[11px] whitespace-nowrap self-start sm:self-center">
                CAP: 12.00% P.A.
              </span>
            </div>

            {/* Audit KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Audited Loan Principal
                </span>
                <span className="text-xl font-black font-mono text-slate-900 block mt-1">
                  {formatCurrency(govtAuditTotals.principal)}
                </span>
                <span className="text-[11px] text-slate-500">
                  {govtAuditRows.length} Loan Account{govtAuditRows.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-900 block">
                  Statutory Interest (@ 12% p.a.)
                </span>
                <span className="text-xl font-black font-mono text-emerald-900 block mt-1">
                  {formatCurrency(govtAuditTotals.statutoryInterest)}
                </span>
                <span className="text-[11px] text-emerald-700 font-semibold">
                  Computed As-Of {auditAsOfDate}
                </span>
              </div>

              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900 block">
                  Statutory Total Receivable
                </span>
                <span className="text-xl font-black font-mono text-amber-950 block mt-1">
                  {formatCurrency(govtAuditTotals.statutoryTotal)}
                </span>
                <span className="text-[11px] text-amber-800">Principal + 12% Statutory Interest</span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Audited Certified Gold Wt
                </span>
                <span className="text-xl font-black font-mono text-slate-900 block mt-1">
                  {govtAuditTotals.netGrams.toFixed(3)}g
                </span>
                <span className="text-[11px] text-slate-500">Net Gold Collateral Register</span>
              </div>
            </div>

            {/* Government Audit Register Table */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-emerald-700" />
                  Statutory Pawn Brokers Act Interest Register (12% p.a. Filing Schedule)
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  Audit Cut-Off: <strong className="text-slate-900">{auditAsOfDate}</strong>
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px] bg-slate-50">
                      <th className="p-2.5">Pledge No</th>
                      <th className="p-2.5">Borrower &amp; ID</th>
                      <th className="p-2.5">Pledge Date</th>
                      <th className="p-2.5 text-right">Net Gold (g)</th>
                      <th className="p-2.5 text-right">Principal (₹)</th>
                      <th className="p-2.5 text-center">Days</th>
                      <th className="p-2.5 text-center">Govt Rate</th>
                      <th className="p-2.5 text-right">Statutory Interest (₹)</th>
                      <th className="p-2.5 text-right">Statutory Total (₹)</th>
                      <th className="p-2.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {govtAuditRows.length === 0 ? (
                      <tr>
                        <td colSpan="10" className="text-center py-8 text-slate-400">
                          No loan records match the selected date range and status filter.
                        </td>
                      </tr>
                    ) : (
                      govtAuditRows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="p-2.5 font-mono font-bold text-amber-900 whitespace-nowrap">
                            {row.pledge_no}
                          </td>
                          <td className="p-2.5">
                            <span className="font-bold text-slate-900 block">{row.customer_name}</span>
                            <span className="text-[10px] font-mono text-slate-500">
                              {row.customer_code || 'KYC Verified'}
                            </span>
                          </td>
                          <td className="p-2.5 font-mono text-slate-700 whitespace-nowrap">
                            {row.disbursement_date}
                          </td>
                          <td className="p-2.5 text-right font-mono text-slate-800">
                            {Number(row.net_weight || 0).toFixed(3)}g
                          </td>
                          <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                            {formatCurrency(row.principal)}
                          </td>
                          <td className="p-2.5 text-center font-mono text-slate-700">{row.daysElapsed}d</td>
                          <td className="p-2.5 text-center">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono font-bold text-[10px]">
                              12.00% p.a.
                            </span>
                          </td>
                          <td className="p-2.5 text-right font-mono font-extrabold text-emerald-800">
                            {formatCurrency(row.statutoryInterest)}
                          </td>
                          <td className="p-2.5 text-right font-mono font-black text-slate-950">
                            {formatCurrency(row.statutoryTotal)}
                          </td>
                          <td className="p-2.5 text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${row.status === 'closed'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                }`}
                            >
                              {row.status === 'closed' ? 'Redeemed' : 'Active'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {govtAuditRows.length > 0 && (
                    <tfoot className="bg-emerald-50/70 border-t-2 border-emerald-200 font-mono font-extrabold text-xs">
                      <tr>
                        <td colSpan="3" className="p-2.5 font-sans text-slate-900 uppercase">
                          Total Statutory Audit Register ({govtAuditRows.length} Accounts)
                        </td>
                        <td className="p-2.5 text-right text-slate-900">
                          {govtAuditTotals.netGrams.toFixed(3)}g
                        </td>
                        <td className="p-2.5 text-right text-slate-950">
                          {formatCurrency(govtAuditTotals.principal)}
                        </td>
                        <td className="p-2.5 text-center">—</td>
                        <td className="p-2.5 text-center text-emerald-900">12.00%</td>
                        <td className="p-2.5 text-right text-emerald-900">
                          {formatCurrency(govtAuditTotals.statutoryInterest)}
                        </td>
                        <td className="p-2.5 text-right text-slate-950">
                          {formatCurrency(govtAuditTotals.statutoryTotal)}
                        </td>
                        <td className="p-2.5"></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* Print-Only Auditor Sign-Off */}
              <div className="hidden print:flex items-end justify-between pt-10 text-xs">
                <div className="text-[10px] text-slate-600">
                  <p>Certified true extract prepared strictly at 12.00% p.a. statutory interest norm.</p>
                  <p>MRT Gold Gold Finance ERP &bull; Filing Schedule</p>
                </div>
                <div className="text-center min-w-[200px]">
                  <div className="border-t border-slate-800 pt-1 font-bold text-slate-900">
                    Authorized Signatory / Chartered Auditor
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 7. GOLD VALUE OVER / RATE VARIANCE REPORT                       */}
        {/* =============================================================== */}
        {reportTab === 'gold_value_over' && (
          <div className="space-y-4">
            {/* Interactive Comparison Rate & Market Scenario Bar */}
            <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[15px] font-bold text-slate-900 flex items-center gap-2">
                    <Scale className="w-4 h-4 text-amber-600" />
                    Comparison Gold Rate &amp; Stress-Test Controls
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Compare historical loan-time gram rates against today’s live bullion rate or test custom Rate Low (LESS) / Rate High (HIGH) scenarios.
                  </p>
                </div>

                {/* Live vs Custom Mode Switcher */}
                <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start">
                  <button
                    type="button"
                    onClick={() => {
                      setRateCompareMode('live');
                      setCustomRate22k(liveRate22k);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${rateCompareMode === 'live'
                      ? 'bg-white text-amber-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    Live Benchmark (₹{liveRate22k.toLocaleString('en-IN')}/g)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRateCompareMode('custom')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${rateCompareMode === 'custom'
                      ? 'bg-white text-amber-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    Custom Rate Check
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="flex items-center gap-2 bg-amber-50/80 border border-amber-200 rounded-xl px-3 py-1.5">
                    <span className="text-xs font-semibold text-amber-900 whitespace-nowrap">
                      22K Rate (₹/g)
                    </span>
                    <input
                      type="number"
                      min="1000"
                      step="10"
                      value={rateCompareMode === 'custom' ? customRate22k : liveRate22k}
                      onChange={(e) => {
                        setRateCompareMode('custom');
                        setCustomRate22k(Number(e.target.value) || 0);
                      }}
                      className="w-24 bg-white border border-amber-300 rounded-lg px-2 py-1 font-mono text-[13px] font-bold text-amber-950 focus:outline-none focus:border-amber-500"
                      aria-label="Comparison 22K gold gram rate"
                    />
                  </label>

                  {/* Quick Market Simulation Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRateCompareMode('custom');
                        setCustomRate22k(Math.round(liveRate22k * 0.9));
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 transition-colors cursor-pointer"
                    >
                      -10% Drop
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRateCompareMode('custom');
                        setCustomRate22k(Math.round(liveRate22k * 0.95));
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50/70 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors cursor-pointer"
                    >
                      -5% Drop
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRateCompareMode('live');
                        setCustomRate22k(liveRate22k);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Live</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRateCompareMode('custom');
                        setCustomRate22k(Math.round(liveRate22k * 1.05));
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50/70 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors cursor-pointer"
                    >
                      +5% High
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRateCompareMode('custom');
                        setCustomRate22k(Math.round(liveRate22k * 1.1));
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors cursor-pointer"
                    >
                      +10% High
                    </button>
                  </div>
                </div>

                {/* Active Derived Purity Rates Reference */}
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-600">
                  <span>
                    22K: <strong className="text-amber-900">₹{activeCompareRate22k.toLocaleString('en-IN')}</strong>
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    24K: <strong className="text-slate-900">₹{activeCompareRate24k.toLocaleString('en-IN')}</strong>
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    18K: <strong className="text-slate-800">₹{activeCompareRate18k.toLocaleString('en-IN')}</strong>
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    Safe LTV: <strong className="text-rose-700">{safeLtvThreshold}%</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* 4 Executive Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                  Loan-Time Gold Value
                </span>
                <span className="text-[22px] font-bold font-mono text-slate-900 block mt-1 leading-tight">
                  {formatCurrency(goldValueOverSummary.loanTimeValue)}
                </span>
                <span className="text-xs text-slate-500 mt-1 block">
                  {goldValueOverSummary.netWeight.toFixed(3)}g Net Gold · Orig LTV {goldValueOverSummary.weightedLoanLtv}%
                </span>
              </div>

              <div className="bg-amber-50/75 border border-amber-200 rounded-xl p-4 shadow-xs">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-900 block">
                  Current / Selected Gold Value
                </span>
                <span className="text-[22px] font-bold font-mono text-amber-950 block mt-1 leading-tight">
                  {formatCurrency(goldValueOverSummary.currentValue)}
                </span>
                <span className="text-xs text-amber-800 mt-1 block">
                  At ₹{activeCompareRate22k.toLocaleString('en-IN')}/g (22K {rateCompareMode === 'custom' ? 'Custom' : 'Live'})
                </span>
              </div>

              <div
                className={`rounded-xl p-4 shadow-xs border ${goldValueOverSummary.valueVariance > 0
                  ? 'bg-emerald-50/80 border-emerald-200'
                  : goldValueOverSummary.valueVariance < 0
                    ? 'bg-rose-50/80 border-rose-200'
                    : 'bg-white border-slate-200'
                  }`}
              >
                <span
                  className={`text-[11px] font-semibold uppercase tracking-wider block ${goldValueOverSummary.valueVariance > 0
                    ? 'text-emerald-900'
                    : goldValueOverSummary.valueVariance < 0
                      ? 'text-rose-900'
                      : 'text-slate-500'
                    }`}
                >
                  Net Gold Value Over / Variance
                </span>
                <span
                  className={`text-[22px] font-bold font-mono block mt-1 leading-tight ${goldValueOverSummary.valueVariance > 0
                    ? 'text-emerald-800'
                    : goldValueOverSummary.valueVariance < 0
                      ? 'text-rose-800'
                      : 'text-slate-900'
                    }`}
                >
                  {formatSignedCurrency(goldValueOverSummary.valueVariance)}
                </span>
                <span className="text-xs font-medium text-slate-700 mt-1 block">
                  <span className="text-emerald-700 font-semibold">{goldValueOverSummary.rateHighCount} High</span>
                  {' · '}
                  <span className="text-rose-700 font-semibold">{goldValueOverSummary.rateLowCount} Low</span>
                  {' · '}
                  <span className="text-slate-500">{goldValueOverSummary.rateSameCount} Same</span>
                </span>
              </div>

              <div
                className={`rounded-xl p-4 shadow-xs border ${goldValueOverSummary.ltvBreachCount > 0
                  ? 'bg-rose-50/85 border-rose-300'
                  : 'bg-white border-slate-200'
                  }`}
              >
                <span
                  className={`text-[11px] font-semibold uppercase tracking-wider block ${goldValueOverSummary.ltvBreachCount > 0 ? 'text-rose-900' : 'text-slate-500'
                    }`}
                >
                  LTV Impact &amp; Exposure
                </span>
                <span
                  className={`text-[22px] font-bold font-mono block mt-1 leading-tight ${goldValueOverSummary.ltvBreachCount > 0 ? 'text-rose-700' : 'text-emerald-800'
                    }`}
                >
                  {goldValueOverSummary.weightedCurrentLtv}% Avg LTV
                </span>
                <span className="text-xs mt-1 block">
                  {goldValueOverSummary.ltvBreachCount > 0 ? (
                    <span className="text-rose-700 font-semibold">
                      {goldValueOverSummary.ltvBreachCount} Loan(s) Breach &gt;{safeLtvThreshold}% (Peak {goldValueOverSummary.maxCurrentLtv}%)
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-semibold">
                      All Loans Safe (&le;{safeLtvThreshold}% Cap)
                    </span>
                  )}
                </span>
              </div>
            </div>

            {/* Gold Value Over Detailed Variance Table */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                <h3 className="font-bold text-[15px] text-slate-900 flex items-center gap-2">
                  <Scale className="w-4 h-4 text-amber-600" />
                  Loan-Wise Gold Rate &amp; Valuation Variance Schedule
                </h3>
                <span className="text-xs font-mono text-slate-500">
                  Principal Book: <strong className="text-slate-900">{formatCurrency(goldValueOverSummary.principal)}</strong>
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px] bg-slate-50">
                      <th className="p-2.5">Pledge &amp; Date</th>
                      <th className="p-2.5">Customer</th>
                      <th className="p-2.5 text-right">Net Wt</th>
                      <th className="p-2.5 text-right">Principal</th>
                      <th className="p-2.5 text-right">Loan-Time Rate &amp; Value</th>
                      <th className="p-2.5 text-right">Current Rate &amp; Value</th>
                      <th className="p-2.5 text-right">Rate Diff</th>
                      <th className="p-2.5 text-right">Gold Value Over</th>
                      <th className="p-2.5">Status &amp; LTV Impact</th>
                      <th className="p-2.5 text-center print:hidden">Desk Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {goldValueOverRows.length === 0 ? (
                      <tr>
                        <td colSpan="10" className="text-center py-10 text-slate-400 text-[13px]">
                          No pledges match the selected date range and variance filters.
                        </td>
                      </tr>
                    ) : (
                      goldValueOverRows.map((row) => (
                        <tr
                          key={row.id}
                          className={`hover:bg-slate-50/90 transition-colors ${row.isUnderCollateralized
                            ? 'bg-rose-50/60'
                            : row.isLtvBreach
                              ? 'bg-rose-50/30'
                              : ''
                            }`}
                        >
                          <td className="p-2.5 whitespace-nowrap">
                            <span className="font-mono font-semibold text-amber-900 block">{row.pledge_no}</span>
                            <span className="font-mono text-xs text-slate-500">{row.disbursement_date}</span>
                          </td>

                          <td className="p-2.5">
                            <span className="font-semibold text-slate-900 block">{row.customer_name}</span>
                            <span className="text-xs text-slate-500 font-mono">
                              {row.customer_code || 'KYC'} · {row.purityLabel}
                            </span>
                          </td>

                          <td className="p-2.5 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {row.netWeight.toFixed(3)}g
                          </td>

                          <td className="p-2.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {formatCurrency(row.principal)}
                          </td>

                          <td className="p-2.5 text-right font-mono whitespace-nowrap">
                            <span className="font-semibold text-slate-900 block">
                              {formatCurrency(row.loanTimeGoldValue)}
                            </span>
                            <span className="text-xs text-slate-500">
                              @ ₹{row.loanTimeRate.toLocaleString('en-IN')}/g
                            </span>
                          </td>

                          <td className="p-2.5 text-right font-mono whitespace-nowrap">
                            <span className="font-semibold text-amber-950 block">
                              {formatCurrency(row.currentGoldValue)}
                            </span>
                            <span className="text-xs text-amber-800">
                              @ ₹{row.currentSelectedRate.toLocaleString('en-IN')}/g
                            </span>
                          </td>

                          <td className="p-2.5 text-right font-mono whitespace-nowrap">
                            <span
                              className={`font-semibold block ${row.rateDiff > 0
                                ? 'text-emerald-700'
                                : row.rateDiff < 0
                                  ? 'text-rose-700'
                                  : 'text-slate-600'
                                }`}
                            >
                              {row.rateDiff > 0
                                ? `+₹${row.rateDiff.toLocaleString('en-IN')}/g`
                                : row.rateDiff < 0
                                  ? `-₹${Math.abs(row.rateDiff).toLocaleString('en-IN')}/g`
                                  : '₹0/g'}
                            </span>
                            <span
                              className={`text-xs ${row.rateDiff > 0
                                ? 'text-emerald-600'
                                : row.rateDiff < 0
                                  ? 'text-rose-600'
                                  : 'text-slate-400'
                                }`}
                            >
                              {row.rateDiffPct > 0 ? `+${row.rateDiffPct}%` : `${row.rateDiffPct}%`}
                            </span>
                          </td>

                          <td className="p-2.5 text-right font-mono whitespace-nowrap">
                            <span
                              className={`font-bold text-[13.5px] block ${row.valueVariance > 0
                                ? 'text-emerald-700'
                                : row.valueVariance < 0
                                  ? 'text-rose-700'
                                  : 'text-slate-600'
                                }`}
                            >
                              {formatSignedCurrency(row.valueVariance)}
                            </span>
                            <span className="text-[11px] font-sans font-medium text-slate-500">
                              {row.valueVariance > 0
                                ? 'Value Increased'
                                : row.valueVariance < 0
                                  ? 'Value Decreased'
                                  : 'No Change'}
                            </span>
                          </td>

                          <td className="p-2.5 whitespace-nowrap">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                {row.rateTrend === 'high' ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                    <TrendingUp className="w-3.5 h-3.5" />
                                    Rate High
                                  </span>
                                ) : row.rateTrend === 'low' ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                                    <TrendingDown className="w-3.5 h-3.5" />
                                    Rate Low
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                                    <Minus className="w-3.5 h-3.5" />
                                    Same Rate
                                  </span>
                                )}
                              </div>

                              <div className="text-xs font-mono text-slate-600">
                                LTV {row.loanTimeLtv}% &rarr;{' '}
                                <strong
                                  className={
                                    row.isLtvBreach
                                      ? 'text-rose-700'
                                      : row.ltvDelta < 0
                                        ? 'text-emerald-700'
                                        : 'text-slate-900'
                                  }
                                >
                                  {row.currentLtv}%
                                </strong>
                              </div>

                              {row.isUnderCollateralized ? (
                                <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-800">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>Principal &gt; Gold Value</span>
                                </div>
                              ) : row.isLtvBreach ? (
                                <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>LTV Breach (&gt;{safeLtvThreshold}%)</span>
                                </div>
                              ) : null}
                            </div>
                          </td>
                          <td className="p-2.5 text-center whitespace-nowrap print:hidden">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              {row.isLtvBreach && onOpenMarginCall && (
                                <button
                                  type="button"
                                  onClick={() => onOpenMarginCall(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
                                  title={`Margin Call Adjust (${row.pledge_no})`}
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>Margin Adjust</span>
                                </button>
                              )}
                              {row.isLtvBreach && onOpenVoiceCall && (
                                <button
                                  type="button"
                                  onClick={() => onOpenVoiceCall({
                                    customer_id: row.customer_id,
                                    customer_code: row.customer_code,
                                    customer_name: row.customer_name,
                                    mobile_number: row.customer_phone,
                                    pledge_id: row.id,
                                    pledge_no: row.pledge_no,
                                    company_id: row.company_id,
                                    company_name: row.company_name,
                                    due_amount: Number(row.principal || 0) + Number(row.accrued_interest || 0),
                                    due_date: row.due_date,
                                    defaultReminderType: 'margin_call'
                                  })}
                                  className="p-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-colors cursor-pointer"
                                  title={`Voice Call Customer (${row.pledge_no})`}
                                >
                                  <PhoneCall className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {!row.isLtvBreach && row.status !== 'closed' && onOpenTopUp && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTopUp(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
                                  title={`Loan Top-Up (${row.pledge_no})`}
                                >
                                  <TrendingUp className="w-3.5 h-3.5" />
                                  <span>Top-Up</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {goldValueOverRows.length > 0 && (
                    <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-mono font-bold text-[13px]">
                      <tr>
                        <td colSpan="2" className="p-2.5 font-sans text-slate-900 uppercase text-xs">
                          Portfolio Totals ({goldValueOverRows.length} Pledges)
                        </td>
                        <td className="p-2.5 text-right text-slate-900 whitespace-nowrap">
                          {goldValueOverSummary.netWeight.toFixed(3)}g
                        </td>
                        <td className="p-2.5 text-right text-slate-900 whitespace-nowrap">
                          {formatCurrency(goldValueOverSummary.principal)}
                        </td>
                        <td className="p-2.5 text-right text-slate-900 whitespace-nowrap">
                          {formatCurrency(goldValueOverSummary.loanTimeValue)}
                        </td>
                        <td className="p-2.5 text-right text-amber-950 whitespace-nowrap">
                          {formatCurrency(goldValueOverSummary.currentValue)}
                        </td>
                        <td className="p-2.5 text-right text-slate-500">—</td>
                        <td
                          className={`p-2.5 text-right whitespace-nowrap ${goldValueOverSummary.valueVariance > 0
                            ? 'text-emerald-800'
                            : goldValueOverSummary.valueVariance < 0
                              ? 'text-rose-800'
                              : 'text-slate-700'
                            }`}
                        >
                          {formatSignedCurrency(goldValueOverSummary.valueVariance)}
                        </td>
                        <td className="p-2.5 font-sans text-xs text-slate-700 whitespace-nowrap">
                          Avg LTV {goldValueOverSummary.weightedCurrentLtv}%
                        </td>
                        <td className="p-2.5 print:hidden"></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* Print-Only Risk Review Sign-Off */}
              <div className="hidden print:flex items-end justify-between pt-8 text-xs">
                <div className="text-[10px] text-slate-600">
                  <p>
                    Gold Value Over evaluation prepared at 22K comparison rate ₹{activeCompareRate22k.toLocaleString('en-IN')}/g
                    (Safe LTV Cap: {safeLtvThreshold}%).
                  </p>
                  <p>MRT Gold Gold Finance ERP &bull; Valuation &amp; LTV Risk Register</p>
                </div>
                <div className="text-center min-w-[200px]">
                  <div className="border-t border-slate-800 pt-1 font-bold text-slate-900">
                    Branch Manager / Risk Officer
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 9: LOGIN HISTORY REPORT */}
        {reportTab === 'login_history' && (
          <div className="space-y-4">
            {/* Summary KPI Cards */}
            <div className="print:hidden grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Total Login Events</span>
                <strong className="text-xl font-black font-mono text-slate-900 mt-0.5 block">{loginHistoryStats.totalEvents}</strong>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 shadow-2xs">
                <span className="text-[10px] font-bold uppercase text-emerald-800 block">Unique Staff Today</span>
                <strong className="text-xl font-black font-mono text-emerald-900 mt-0.5 block">{loginHistoryStats.uniqueStaffToday}</strong>
              </div>
              <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 shadow-2xs">
                <span className="text-[10px] font-bold uppercase text-indigo-800 block">Auto-Marked Present</span>
                <strong className="text-xl font-black font-mono text-indigo-950 mt-0.5 block">{loginHistoryStats.autoAttCount}</strong>
              </div>
              <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 shadow-2xs">
                <span className="text-[10px] font-bold uppercase text-amber-800 block">Mobile / App Logins</span>
                <strong className="text-xl font-black font-mono text-amber-950 mt-0.5 block">{loginHistoryStats.mobileCount}</strong>
              </div>
            </div>

            {/* Search, Staff & Branch Filter Strip */}
            <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={loginSearch}
                    onChange={(e) => setLoginSearch(e.target.value)}
                    placeholder="Search staff, username, branch, device..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <select
                  value={loginStaffFilter}
                  onChange={(e) => setLoginStaffFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-semibold text-slate-800"
                >
                  <option value="all">All Staff Members</option>
                  {loginStaffOptions.map((st) => (
                    <option key={st.id} value={st.id}>{st.full_name} ({st.staff_code})</option>
                  ))}
                </select>
                <select
                  value={loginBranchFilter}
                  onChange={(e) => setLoginBranchFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-semibold text-slate-800"
                >
                  <option value="all">All Branches</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>{loc.location_name}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={loadLoginHistory}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loginHistoryLoading ? 'animate-spin' : ''}`} />
                <span>Refresh Logs</span>
              </button>
            </div>

            {loginHistoryError && (
              <div className="print:hidden px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                {loginHistoryError}
              </div>
            )}

            {/* Login Logs Table */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden print:border-none print:shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                      <th className="p-3">Staff Member</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Branch</th>
                      <th className="p-3">Login Date &amp; Time</th>
                      <th className="p-3">Source / Device</th>
                      <th className="p-3 text-center">Attendance Trigger</th>
                      <th className="p-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loginHistoryLoading && filteredLoginLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-10 text-center text-slate-500">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-600" />
                          Loading staff login history logs...
                        </td>
                      </tr>
                    ) : filteredLoginLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-10 text-center text-slate-500">
                          No login history events match the current filter. New staff logins are logged automatically with attendance status.
                        </td>
                      </tr>
                    ) : (
                      filteredLoginLogs.map((log, idx) => (
                        <tr key={log.id || idx} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3">
                            <span className="font-bold text-slate-900 block">{log.full_name}</span>
                            <span className="text-[11px] font-mono text-slate-500">{log.staff_code} · @{log.username}</span>
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold">
                              {log.role}
                            </span>
                          </td>
                          <td className="p-3 text-slate-700 font-medium">{log.branch_name}</td>
                          <td className="p-3 font-mono text-slate-800 whitespace-nowrap">
                            <span className="font-bold block">{log.login_date}</span>
                            <span className="text-[11px] text-slate-500">{log.login_time} IST</span>
                          </td>
                          <td className="p-3">
                            <span className="font-semibold text-slate-800 block">{log.source || 'Web Browser'}</span>
                            <span className="text-[11px] text-slate-500">{log.device || 'Desktop'}</span>
                          </td>
                          <td className="p-3 text-center">
                            {log.attendance_auto_marked ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                Auto-Marked Present
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-semibold">
                                Already Marked
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold uppercase">
                              {log.status || 'success'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bill Edit / Cancel / Audit Trail Modal */}
      {activeBillModal && (
        <BillEditCancelModal
          bill={activeBillModal.bill}
          mode={activeBillModal.mode}
          onClose={() => setActiveBillModal(null)}
          onSuccess={handleBillActionSuccess}
        />
      )}
    </div>
  );
}
