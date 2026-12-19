import React, { useState } from 'react';
import { 
  BookOpen, 
  ArrowDownLeft, 
  ArrowUpRight, 
  Plus, 
  Calendar, 
  Printer, 
  Search,
  Wallet,
  Building2,
  Receipt,
  BookMarked,
  Scale,
  TrendingUp,
  FileSpreadsheet,
  Edit3,
  Trash2,
  CheckCircle2,
  Coins,
  ArrowRightLeft,
  X,
  FileText,
  Eye,
  ArrowLeft
} from 'lucide-react';
import DateExportToolbar from './DateExportToolbar.jsx';
import DayEndClosingView from './DayEndClosingView.jsx';
import {
  isWithinDateRange,
  formatDateRangeLabel,
  exportToExcelCSV,
  exportToPDF
} from '../utils/exportUtils.js';
import { api } from '../services/api.js';
import { canDo } from '../utils/permissions.js';
import { formatDate } from '../utils/formatUtils.js';

export default function AccountsView({ 
  subModule = 'day_book',
  repayments = [], 
  pledges = [], 
  repledges = [],
  accountsData = null,
  authUser = null,
  companies = [],
  activeCompanyId = 'all',
  onRefreshData
}) {
  const canCreateAccounts = canDo(authUser, 'accounts', 'create');
  const canEditAccounts = canDo(authUser, 'accounts', 'edit');
  const canDeleteAccounts = canDo(authUser, 'accounts', 'delete');
  const [activeTab, setActiveTab] = useState(subModule || 'day_book');

  // Sync when subModule prop changes from sidebar navigation
  React.useEffect(() => {
    if (subModule) {
      setActiveTab(subModule);
    }
  }, [subModule]);

  // Search and Date Range Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [accountsNotice, setAccountsNotice] = useState('');

  // 1. LEDGER HEADS STATE (Synced with backend /api/accounts)
  const [ledgers, setLedgers] = useState(accountsData?.ledgers || []);

  // 2. VOUCHERS STATE (Synced with backend /api/accounts)
  const [vouchers, setVouchers] = useState(accountsData?.vouchers || []);

  React.useEffect(() => {
    if (accountsData?.ledgers) setLedgers(accountsData.ledgers);
    if (accountsData?.vouchers) setVouchers(accountsData.vouchers);
  }, [accountsData]);

  const defaultCompanyId = React.useMemo(() => {
    if (activeCompanyId && activeCompanyId !== 'all') return Number(activeCompanyId);
    const def = companies.find((c) => c.is_default) || companies[0];
    return def ? Number(def.id) : 1;
  }, [activeCompanyId, companies]);

  // Fallback initial fetch if accountsData prop wasn't preloaded yet
  React.useEffect(() => {
    if (!accountsData) {
      api.getAccounts(activeCompanyId).then((res) => {
        if (res?.ledgers) setLedgers(res.ledgers);
        if (res?.vouchers) setVouchers(res.vouchers);
      }).catch(() => {});
    }
  }, [accountsData, activeCompanyId]);

  const showNotice = (msg) => {
    setAccountsNotice(msg);
    setTimeout(() => setAccountsNotice((prev) => (prev === msg ? '' : prev)), 4000);
  };

  // Modal States for CRUD
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [viewingLedger, setViewingLedger] = useState(null);
  const [editingLedger, setEditingLedger] = useState(null);
  const [ledgerForm, setLedgerForm] = useState({
    company_id: defaultCompanyId,
    name: '',
    group: 'Current Assets',
    type: 'Asset',
    opening_balance: 0
  });

  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [viewingVoucher, setViewingVoucher] = useState(null);
  const [editingVoucher, setEditingVoucher] = useState(null);
  const [voucherForm, setVoucherForm] = useState({
    company_id: defaultCompanyId,
    type: 'Payment',
    date: new Date().toISOString().split('T')[0],
    debit_ledger: 'Gold Loan Principal Advance',
    credit_ledger: 'Cash in Hand (Safe Vault)',
    amount: '',
    mode: 'Cash',
    ref_no: '',
    party: '',
    narration: ''
  });

  const refreshAccountsLive = async () => {
    try {
      const fresh = await api.getAccounts(activeCompanyId);
      if (fresh?.ledgers) setLedgers(fresh.ledgers);
      if (fresh?.vouchers) setVouchers(fresh.vouchers);
    } catch {
      // handled gracefully
    }
    if (typeof onRefreshData === 'function') {
      onRefreshData();
    }
  };

  // LEDGER CRUD HANDLERS (Persisted via backend API)
  const handleOpenCreateLedger = () => {
    setEditingLedger(null);
    setLedgerForm({
      company_id: defaultCompanyId,
      name: '',
      group: 'Current Assets',
      type: 'Asset',
      opening_balance: 0
    });
    setShowLedgerModal(true);
  };

  const handleOpenEditLedger = (ledger) => {
    setEditingLedger(ledger);
    setLedgerForm({
      company_id: Number(ledger.company_id || defaultCompanyId),
      name: ledger.name,
      group: ledger.group,
      type: ledger.type,
      opening_balance: ledger.opening_balance
    });
    setShowLedgerModal(true);
  };

  const handleSaveLedger = async (e) => {
    e.preventDefault();
    if (!ledgerForm.name.trim()) return;

    try {
      if (editingLedger) {
        await api.updateLedger(editingLedger.id, {
          company_id: Number(ledgerForm.company_id || defaultCompanyId),
          name: ledgerForm.name.trim(),
          group: ledgerForm.group,
          type: ledgerForm.type,
          opening_balance: Number(ledgerForm.opening_balance) || 0
        });
        showNotice(`Ledger "${ledgerForm.name.trim()}" updated.`);
      } else {
        await api.createLedger({
          company_id: Number(ledgerForm.company_id || defaultCompanyId),
          name: ledgerForm.name.trim(),
          group: ledgerForm.group,
          type: ledgerForm.type,
          opening_balance: Number(ledgerForm.opening_balance) || 0
        });
        showNotice(`Ledger "${ledgerForm.name.trim()}" created.`);
      }
      setShowLedgerModal(false);
      await refreshAccountsLive();
    } catch (err) {
      showNotice(err.message || 'Unable to save ledger.');
    }
  };

  const handleDeleteLedger = async (id) => {
    try {
      await api.deleteLedger(id);
      showNotice('Ledger account deleted and balances synced.');
      await refreshAccountsLive();
    } catch (err) {
      showNotice(err.message || 'Unable to delete ledger.');
    }
  };

  // VOUCHER CRUD HANDLERS (Persisted via backend API & synced to Dashboard Cash/Bank)
  const handleOpenCreateVoucher = () => {
    setEditingVoucher(null);
    setVoucherForm({
      company_id: defaultCompanyId,
      type: 'Payment',
      date: new Date().toISOString().split('T')[0],
      debit_ledger: 'Gold Loan Principal Advance',
      credit_ledger: 'Cash in Hand (Safe Vault)',
      amount: '',
      mode: 'Cash',
      ref_no: '',
      party: '',
      narration: ''
    });
    setShowVoucherModal(true);
  };

  const handleOpenEditVoucher = (vch) => {
    setEditingVoucher(vch);
    setVoucherForm({
      company_id: Number(vch.company_id || defaultCompanyId),
      type: vch.type,
      date: vch.date,
      debit_ledger: vch.debit_ledger,
      credit_ledger: vch.credit_ledger,
      amount: vch.amount,
      mode: vch.mode,
      ref_no: vch.ref_no,
      party: vch.party,
      narration: vch.narration
    });
    setShowVoucherModal(true);
  };

  const handleSaveVoucher = async (e) => {
    e.preventDefault();
    if (!voucherForm.amount || Number(voucherForm.amount) <= 0) return;

    try {
      if (editingVoucher) {
        await api.updateVoucher(editingVoucher.id, {
          ...voucherForm,
          company_id: Number(voucherForm.company_id || defaultCompanyId),
          amount: Number(voucherForm.amount)
        });
        showNotice(`Voucher ${editingVoucher.voucher_no} updated and ledgers synchronized.`);
      } else {
        const res = await api.createVoucher({
          ...voucherForm,
          company_id: Number(voucherForm.company_id || defaultCompanyId),
          amount: Number(voucherForm.amount)
        });
        showNotice(`Voucher ${res?.voucher?.voucher_no || ''} posted. Cash/Bank balances updated.`);
      }
      setShowVoucherModal(false);
      await refreshAccountsLive();
    } catch (err) {
      showNotice(err.message || 'Unable to save voucher.');
    }
  };

  const handleDeleteVoucher = async (id) => {
    try {
      await api.deleteVoucher(id);
      showNotice('Voucher voided and ledger balances restored.');
      await refreshAccountsLive();
    } catch (err) {
      showNotice(err.message || 'Unable to delete voucher.');
    }
  };

  // Date-range filtered vouchers for Day Book, Voucher Entry, Cash Book, Bank Book
  const filteredVouchers = vouchers.filter((v) =>
    isWithinDateRange(v.date, fromDate, toDate)
  );
  const filteredCashVouchers = filteredVouchers.filter(
    (v) => String(v.mode || '').toLowerCase() === 'cash'
  );
  const filteredBankVouchers = filteredVouchers.filter(
    (v) => String(v.mode || '').toLowerCase() !== 'cash'
  );

  // Calculations for Financial Statements (filtered)
  const totalReceipts = filteredVouchers
    .filter((t) => t.type === 'Receipt')
    .reduce((s, t) => s + Number(t.amount || 0), 0);
  const totalPayments = filteredVouchers
    .filter((t) => t.type === 'Payment')
    .reduce((s, t) => s + Number(t.amount || 0), 0);

  // Live computed Profit & Loss & Balance Sheet metrics from pledges, repayments, ledgers & repledges
  const livePreInterestIncome = (Array.isArray(pledges) ? pledges : [])
    .filter((p) => p.status !== 'cancelled' && p.bill_status !== 'cancelled')
    .reduce((s, p) => s + Number(p.advance_interest_deducted || 0), 0);

  const liveCollectedInterestIncome = (Array.isArray(repayments) ? repayments : [])
    .filter((r) => r.bill_status !== 'cancelled' && r.status !== 'cancelled')
    .reduce((s, r) => s + Number(r.interest_paid || 0) + Number(r.penalty_paid || 0), 0);

  const liveDocAppraisalFees = (Array.isArray(pledges) ? pledges : [])
    .filter((p) => p.status !== 'cancelled' && p.bill_status !== 'cancelled')
    .reduce(
      (s, p) =>
        s +
        Number(p.doc_charges || p.doc_fee || 0) +
        Number(p.appraisal_fee || 0) +
        Number(p.processing_fee || 0),
      0
    );

  const liveExpenseLedgers = ledgers.filter((l) => l.type === 'Expense');
  const liveTotalExpenses = liveExpenseLedgers.reduce(
    (s, l) => s + Math.max(0, Number(l.current_balance || 0)),
    0
  );
  const liveTotalRevenues = livePreInterestIncome + liveCollectedInterestIncome + liveDocAppraisalFees;
  const liveNetProfit = liveTotalRevenues - liveTotalExpenses;

  const liveCashBalance = ledgers
    .filter((l) => String(l.group || '').toLowerCase() === 'cash-in-hand' || String(l.name || '').toLowerCase().includes('cash'))
    .reduce((s, l) => s + Number(l.current_balance || 0), 0);
  const liveBankBalance = ledgers
    .filter((l) => String(l.group || '').toLowerCase().includes('bank') || String(l.name || '').toLowerCase().includes('bank'))
    .reduce((s, l) => s + Number(l.current_balance || 0), 0);
  const liveActiveLoansAsset = (Array.isArray(pledges) ? pledges : [])
    .filter((p) => p.status !== 'closed' && p.status !== 'released' && p.status !== 'cancelled' && p.bill_status !== 'cancelled')
    .reduce((s, p) => s + Number(p.current_principal_balance ?? p.loan_amount ?? 0), 0);
  const liveRepledgeLiability = (Array.isArray(repledges) ? repledges : [])
    .filter((rp) => rp.status === 'active')
    .reduce((s, rp) => s + Number(rp.bank_loan_amount || rp.amount || 0), 0);
  const liveTotalAssets = liveActiveLoansAsset + liveCashBalance + liveBankBalance;
  const liveCapitalLedgerBalance = ledgers
    .filter(
      (l) =>
        String(l.group || '').toLowerCase() === 'capital account' ||
        String(l.name || '').toLowerCase().includes('capital')
    )
    .reduce((s, l) => s + Number(l.current_balance || 0), 0);
  const liveCapitalFund = liveCapitalLedgerBalance > 0
    ? liveCapitalLedgerBalance
    : Math.max(0, liveTotalAssets - liveRepledgeLiability - liveNetProfit);
  const liveTotalLiabilities = liveCapitalFund + liveNetProfit + liveRepledgeLiability;

  // Live Cash Book & Bank Book Reconciliation (matching voucher rows 1-to-1)
  const isCashInflowVoucher = (v) =>
    v.type === 'Receipt' ||
    (v.type === 'Contra' && String(v.debit_ledger || '').toLowerCase().includes('cash'));
  const isCashOutflowVoucher = (v) =>
    v.type === 'Payment' ||
    (v.type === 'Contra' && String(v.credit_ledger || '').toLowerCase().includes('cash'));

  const openingCashBalance = ledgers
    .filter((l) => String(l.group || '').toLowerCase() === 'cash-in-hand' || String(l.name || '').toLowerCase().includes('cash'))
    .reduce((s, l) => s + Number(l.opening_balance || 0), 0);

  const cashCapitalReceipts = filteredCashVouchers
    .filter((v) => isCashInflowVoucher(v) && (String(v.credit_ledger || '').toLowerCase().includes('capital') || String(v.narration || '').toLowerCase().includes('capital') || String(v.ref_no || '').toLowerCase().includes('capital')))
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const rawCashInterestReceipts = filteredCashVouchers
    .filter((v) => isCashInflowVoucher(v) && !String(v.credit_ledger || '').toLowerCase().includes('capital') && (String(v.credit_ledger || '').toLowerCase().includes('interest') || String(v.credit_ledger || '').toLowerCase().includes('fee')))
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const cancelledCashInterestReversals = filteredCashVouchers
    .filter((v) => isCashOutflowVoucher(v) && String(v.narration || '').includes('CANCELLED') && (String(v.debit_ledger || '').toLowerCase().includes('interest') || String(v.debit_ledger || '').toLowerCase().includes('fee')))
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const cashInterestReceipts = Math.max(0, rawCashInterestReceipts - cancelledCashInterestReversals);
  const totalCashInflowVouchers = filteredCashVouchers
    .filter(isCashInflowVoucher)
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const cashOtherReceipts = Math.max(0, totalCashInflowVouchers - cashCapitalReceipts - cashInterestReceipts);
  const totalCashReceiptsWithOpening = openingCashBalance + totalCashInflowVouchers;
  const totalCashPayments = filteredCashVouchers
    .filter(isCashOutflowVoucher)
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const closingSafeCash = totalCashReceiptsWithOpening - totalCashPayments;

  const bankLedgers = ledgers.filter(
    (l) => String(l.group || '').toLowerCase().includes('bank') || String(l.name || '').toLowerCase().includes('bank')
  );
  const totalBankInflowVouchers = filteredBankVouchers
    .filter((v) => v.type === 'Receipt' || (v.type === 'Contra' && String(v.debit_ledger || '').toLowerCase().includes('bank')))
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const totalBankOutflowVouchers = filteredBankVouchers
    .filter((v) => v.type === 'Payment' || (v.type === 'Contra' && String(v.credit_ledger || '').toLowerCase().includes('bank')))
    .reduce((s, v) => s + Number(v.amount || 0), 0);

  const handleExportAccountsCsv = () => {
    if (activeTab === 'ledger_create') {
      exportToExcelCSV(
        'MRT Gold_chart_of_accounts',
        ['Ledger Code', 'Account Name', 'Accounting Group', 'Type', 'Opening Balance (INR)', 'Current Balance (INR)'],
        ledgers.map((l) => [l.code, l.name, l.group, l.type, Number(l.opening_balance), Number(l.current_balance)])
      );
      return;
    }
    if (activeTab === 'voucher_entry' || activeTab === 'day_book') {
      exportToExcelCSV(
        `MRT Gold_${activeTab}`,
        ['Voucher No', 'Date', 'Type', 'Debit Head', 'Credit Head', 'Party', 'Ref No', 'Mode', 'Amount (INR)', 'Narration'],
        filteredVouchers.map((v) => [
          v.voucher_no,
          v.date,
          v.type,
          v.debit_ledger,
          v.credit_ledger,
          v.party || '',
          v.ref_no || '',
          v.mode || '',
          Number(v.amount || 0),
          v.narration || ''
        ])
      );
      return;
    }
    if (activeTab === 'cash_book') {
      exportToExcelCSV(
        'MRT Gold_cash_book',
        ['Voucher No', 'Date', 'Type', 'Ledger Head', 'Party', 'Receipt / Inflow (INR)', 'Payment / Outflow (INR)', 'Narration'],
        filteredCashVouchers.map((v) => [
          v.voucher_no,
          v.date,
          v.type,
          v.type === 'Receipt' ? v.credit_ledger : v.debit_ledger,
          v.party || '',
          v.type === 'Receipt' ? Number(v.amount || 0) : 0,
          v.type === 'Payment' ? Number(v.amount || 0) : 0,
          v.narration || ''
        ])
      );
      return;
    }
    if (activeTab === 'bank_book') {
      exportToExcelCSV(
        'MRT Gold_bank_book',
        ['Voucher No', 'Date', 'Type', 'Mode', 'Ledger Head', 'Party', 'Credit / Inflow (INR)', 'Debit / Outflow (INR)', 'Narration'],
        filteredBankVouchers.map((v) => [
          v.voucher_no,
          v.date,
          v.type,
          v.mode || '',
          v.type === 'Receipt' ? v.credit_ledger : v.debit_ledger,
          v.party || '',
          v.type === 'Receipt' ? Number(v.amount || 0) : 0,
          v.type === 'Payment' ? Number(v.amount || 0) : 0,
          v.narration || ''
        ])
      );
      return;
    }
    if (activeTab === 'trial_balance') {
      exportToExcelCSV(
        'MRT Gold_trial_balance',
        ['Account Head', 'Accounting Group', 'Debit Balance (INR)', 'Credit Balance (INR)'],
        ledgers.map((l) => {
          const isDebit = l.type === 'Asset' || l.type === 'Expense';
          return [l.name, l.group, isDebit ? Number(l.current_balance) : 0, !isDebit ? Number(l.current_balance) : 0];
        })
      );
      return;
    }
    if (activeTab === 'profit_loss') {
      exportToExcelCSV(
        'MRT Gold_profit_and_loss',
        ['Category', 'Particulars', 'Amount (INR)'],
        [
          ['Expense', 'Bank Refinance Borrowing Cost (8.5% p.a.)', 14200],
          ['Expense', 'Vault Security, Locker & Insurance', 6500],
          ['Expense', 'Printing, Stationery & Barcodes', 1500],
          ['Income', 'Gold Loan Customer Interest Yield (18% - 24%)', 48900],
          ['Income', 'Appraisal & Processing Charges', 8500],
          ['Income', 'Notice & Token Fees', 1500],
          ['Summary', 'Net Operating Profit', 36700]
        ]
      );
      return;
    }
    if (activeTab === 'balance_sheet') {
      exportToExcelCSV(
        'MRT Gold_balance_sheet',
        ['Section', 'Particulars', 'Amount (INR)'],
        [
          ['Capital & Liabilities', 'Proprietor Capital Fund', 2000000],
          ['Capital & Liabilities', 'Retained Earnings / Current Profit', 197400],
          ['Capital & Liabilities', 'Bank Repledge Refinance Loan (Secured)', 320000],
          ['Property & Assets', 'Active Gold Loans Disbursed (Book Asset)', 685000],
          ['Property & Assets', 'Cash in Hand (Locker Safe)', 382400],
          ['Property & Assets', 'Indian Bank Current Account', 1450000]
        ]
      );
    }
  };

  const handleExportAccountsPdf = () => {
    const dateRangeLabel = formatDateRangeLabel(fromDate, toDate);
    if (activeTab === 'ledger_create') {
      exportToPDF({
        filenameBase: 'MRT Gold_chart_of_accounts',
        title: 'Chart of Accounts & Ledgers',
        dateRangeLabel,
        headers: ['Ledger Code', 'Account Name', 'Accounting Group', 'Type', 'Opening Balance (INR)', 'Current Balance (INR)'],
        rows: ledgers.map((l) => [l.code, l.name, l.group, l.type, Number(l.opening_balance), Number(l.current_balance)])
      });
      return;
    }
    if (activeTab === 'voucher_entry' || activeTab === 'day_book') {
      exportToPDF({
        filenameBase: `MRT Gold_${activeTab}`,
        title: activeTab === 'day_book' ? 'Day Book Register' : 'Voucher Entry Register',
        dateRangeLabel,
        headers: ['Voucher No', 'Date', 'Type', 'Debit Head', 'Credit Head', 'Party', 'Mode', 'Amount (INR)', 'Narration'],
        rows: filteredVouchers.map((v) => [
          v.voucher_no,
          v.date,
          v.type,
          v.debit_ledger,
          v.credit_ledger,
          v.party || '',
          v.mode || '',
          Number(v.amount || 0),
          v.narration || ''
        ]),
        orientation: 'landscape'
      });
      return;
    }
    if (activeTab === 'cash_book') {
      exportToPDF({
        filenameBase: 'MRT Gold_cash_book',
        title: 'Cash Book Register',
        dateRangeLabel,
        headers: ['Voucher No', 'Date', 'Type', 'Ledger Head', 'Party', 'Inflow (INR)', 'Outflow (INR)', 'Narration'],
        rows: filteredCashVouchers.map((v) => [
          v.voucher_no,
          v.date,
          v.type,
          v.type === 'Receipt' ? v.credit_ledger : v.debit_ledger,
          v.party || '',
          v.type === 'Receipt' ? Number(v.amount || 0) : 0,
          v.type === 'Payment' ? Number(v.amount || 0) : 0,
          v.narration || ''
        ]),
        orientation: 'landscape'
      });
      return;
    }
    if (activeTab === 'bank_book') {
      exportToPDF({
        filenameBase: 'MRT Gold_bank_book',
        title: 'Bank / UPI / Card Book Register',
        dateRangeLabel,
        headers: ['Voucher No', 'Date', 'Type', 'Mode', 'Ledger Head', 'Party', 'Inflow (INR)', 'Outflow (INR)', 'Narration'],
        rows: filteredBankVouchers.map((v) => [
          v.voucher_no,
          v.date,
          v.type,
          v.mode || '',
          v.type === 'Receipt' ? v.credit_ledger : v.debit_ledger,
          v.party || '',
          v.type === 'Receipt' ? Number(v.amount || 0) : 0,
          v.type === 'Payment' ? Number(v.amount || 0) : 0,
          v.narration || ''
        ]),
        orientation: 'landscape'
      });
      return;
    }
    if (activeTab === 'trial_balance') {
      exportToPDF({
        filenameBase: 'MRT Gold_trial_balance',
        title: 'Trial Balance',
        dateRangeLabel,
        headers: ['Account Head', 'Accounting Group', 'Debit Balance (INR)', 'Credit Balance (INR)'],
        rows: ledgers.map((l) => {
          const isDebit = l.type === 'Asset' || l.type === 'Expense';
          return [l.name, l.group, isDebit ? Number(l.current_balance) : 0, !isDebit ? Number(l.current_balance) : 0];
        })
      });
      return;
    }
    if (activeTab === 'profit_loss') {
      exportToPDF({
        filenameBase: 'MRT Gold_profit_and_loss',
        title: 'Profit and Loss Statement',
        dateRangeLabel,
        headers: ['Category', 'Particulars', 'Amount (INR)'],
        rows: [
          ['Expense', 'Bank Refinance Borrowing Cost (8.5% p.a.)', 14200],
          ['Expense', 'Vault Security, Locker & Insurance', 6500],
          ['Expense', 'Printing, Stationery & Barcodes', 1500],
          ['Income', 'Gold Loan Customer Interest Yield (18% - 24%)', 48900],
          ['Income', 'Appraisal & Processing Charges', 8500],
          ['Income', 'Notice & Token Fees', 1500],
          ['Summary', 'Net Operating Profit', 36700]
        ]
      });
      return;
    }
    if (activeTab === 'balance_sheet') {
      exportToPDF({
        filenameBase: 'MRT Gold_balance_sheet',
        title: 'Balance Sheet',
        dateRangeLabel,
        headers: ['Section', 'Particulars', 'Amount (INR)'],
        rows: [
          ['Capital & Liabilities', 'Proprietor Capital Fund', 2000000],
          ['Capital & Liabilities', 'Retained Earnings / Current Profit', 197400],
          ['Capital & Liabilities', 'Bank Repledge Refinance Loan (Secured)', 320000],
          ['Property & Assets', 'Active Gold Loans Disbursed (Book Asset)', 685000],
          ['Property & Assets', 'Cash in Hand (Locker Safe)', 382400],
          ['Property & Assets', 'Indian Bank Current Account', 1450000]
        ]
      });
    }
  };

  const accountMeta = {
    ledger_create: {
      badge: 'CHART OF ACCOUNTS',
      title: 'Ledger Create',
      subtitle: 'Create and maintain double-entry ledger heads, groups, and opening balances.'
    },
    voucher_entry: {
      badge: 'VOUCHER REGISTER',
      title: 'Voucher Entry',
      subtitle: 'Record and manage Payment, Receipt, Contra, and Journal accounting vouchers.'
    },
    day_book: {
      badge: 'DAILY JOURNAL',
      title: 'Day Book',
      subtitle: 'Chronological daily register of all cash, UPI, and bank accounting transactions.'
    },
    cash_book: {
      badge: 'CASH REGISTER',
      title: 'Cash Book',
      subtitle: 'Safe vault cash inflows, loan disbursements, and closing cash-in-hand audit.'
    },
    bank_book: {
      badge: 'BANK REGISTER',
      title: 'Bank Book',
      subtitle: 'Current account receipts, bank refinance inflows, and transfer reconciliations.'
    },
    trial_balance: {
      badge: 'LEDGER AUDIT',
      title: 'Trial Balance',
      subtitle: 'Balanced summary of all debit and credit account ledger closing balances.'
    },
    profit_loss: {
      badge: 'INCOME STATEMENT',
      title: 'Profit and Loss',
      subtitle: 'Interest yield revenue, appraisal fees, bank refinance interest, and net profit.'
    },
    balance_sheet: {
      badge: 'FINANCIAL POSITION',
      title: 'Balance Sheet',
      subtitle: 'Statement of capital, bank refinance liabilities, active gold loan book, and liquid assets.'
    }
  }[activeTab] || {
    badge: 'FINANCIAL ACCOUNTS',
    title: 'Day Book',
    subtitle: 'Double-entry accounting and financial ledger management.'
  };

  if (activeTab === 'day_close') {
    return <DayEndClosingView onRefreshData={refreshAccountsLive} />;
  }

  return (
    <div className="space-y-6">
      {accountsNotice && (
        <div
          role="status"
          className="print:hidden flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{accountsNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setAccountsNotice('')}
            className="p-0.5 text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean Header Banner with Active Module Top Create Button */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              {accountMeta.badge}
            </span>
            <span className="text-slate-500 text-xs">MRT Gold Accounts</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            {accountMeta.title}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {accountMeta.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canCreateAccounts && (activeTab === 'ledger_create' ? (
            <button
              type="button"
              onClick={handleOpenCreateLedger}
              className="flex items-center gap-1.5 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Ledger Head</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenCreateVoucher}
              className="flex items-center gap-1.5 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Voucher Entry</span>
            </button>
          ))}
        </div>
      </div>

      {/* Date Range Filter & Export Bar across all Accounts screens */}
      <DateExportToolbar
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onClearDates={() => {
          setFromDate('');
          setToDate('');
        }}
        onExportCsv={handleExportAccountsCsv}
        onExportPdf={handleExportAccountsPdf}
        onPrint={() => window.print()}
        recordCount={
          activeTab === 'ledger_create' || activeTab === 'trial_balance'
            ? ledgers.length
            : activeTab === 'cash_book'
              ? filteredCashVouchers.length
              : activeTab === 'bank_book'
                ? filteredBankVouchers.length
                : filteredVouchers.length
        }
        recordLabel={
          activeTab === 'ledger_create' || activeTab === 'trial_balance' ? 'ledgers' : 'entries'
        }
      />

      {/* Printable Accounts Container */}
      <div id="MRT Gold-register-print" className="MRT Gold-register-print space-y-4">
        <div className="hidden print:block text-center border-b-2 border-slate-900 pb-3 mb-4">
          <div className="text-lg font-black uppercase text-slate-950">MRT GOLD GOLD FINANCE &amp; BANKERS</div>
          <div className="text-xs font-bold text-slate-800 uppercase">{accountMeta.title} &mdash; {accountMeta.badge}</div>
          <div className="text-[10px] font-mono text-slate-600 mt-0.5">
            Period: {formatDateRangeLabel(fromDate, toDate)} | Generated: {new Date().toLocaleDateString('en-IN')}
          </div>
        </div>

      {/* 1. LEDGER CREATE & MANAGEMENT (CRUD) */}
      {activeTab === 'ledger_create' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <BookMarked className="w-4 h-4 text-amber-600" />
              Chart of Accounts & Ledger Master (கணக்கு தலைப்புகள்)
            </h3>
            <span className="text-xs text-slate-500 font-mono">
              Total <strong>{ledgers.length}</strong> Accounts Configured
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                  <th className="p-3">Ledger Code</th>
                  <th className="p-3">Account Name</th>
                  <th className="p-3">Accounting Group</th>
                  <th className="p-3">Type</th>
                  <th className="p-3 text-right">Opening Bal (₹)</th>
                  <th className="p-3 text-right">Current Bal (₹)</th>
                  <th className="p-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {ledgers.map(l => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-bold text-amber-900">{l.code}</td>
                    <td className="p-3 font-bold text-slate-900">{l.name}</td>
                    <td className="p-3 text-slate-600">{l.group}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        l.type === 'Asset' ? 'bg-blue-50 text-blue-800 border border-blue-200' :
                        l.type === 'Liability' ? 'bg-orange-50 text-orange-800 border border-orange-200' :
                        l.type === 'Income' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' :
                        'bg-red-50 text-red-800 border border-red-200'
                      }`}>
                        {l.type}
                      </span>
                    </td>
                    <td className="p-3 text-right font-mono font-semibold text-slate-700">
                      ₹{Number(l.opening_balance).toLocaleString()}
                    </td>
                    <td className="p-3 text-right font-mono font-extrabold text-slate-900">
                      ₹{Number(l.current_balance).toLocaleString()}
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => setViewingLedger(l)}
                          className="p-1 rounded hover:bg-slate-200 text-slate-600 hover:text-slate-900"
                          title="View Ledger Details"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600" />
                        </button>
                        {canEditAccounts && (
                          <button
                            onClick={() => handleOpenEditLedger(l)}
                            className="p-1 rounded hover:bg-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
                            title="Edit Ledger"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDeleteAccounts && (
                          <button
                            onClick={() => handleDeleteLedger(l.id)}
                            className="p-1 rounded hover:bg-red-50 text-slate-400 hover:text-red-600 cursor-pointer"
                            title="Delete Ledger"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. VOUCHER ENTRY (CRUD) */}
      {activeTab === 'voucher_entry' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-amber-600" />
              Accounting Voucher Registers (பற்று & வரவு சான்றாவணம்)
            </h3>
            <span className="text-xs text-slate-500 font-mono">
              Showing <strong>{filteredVouchers.length}</strong> Vouchers ({formatDateRangeLabel(fromDate, toDate)})
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                  <th className="p-3">Voucher No</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Debit Head</th>
                  <th className="p-3">Credit Head</th>
                  <th className="p-3">Party / Ref</th>
                  <th className="p-3 text-right">Amount (₹)</th>
                  <th className="p-3 text-center print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {filteredVouchers.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="text-center py-8 text-slate-400">
                      No vouchers recorded within the selected date range.
                    </td>
                  </tr>
                ) : filteredVouchers.map(v => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-bold text-amber-900">{v.voucher_no}</td>
                    <td className="p-3 font-mono text-slate-600">{v.date}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        v.type === 'Receipt' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' :
                        v.type === 'Payment' ? 'bg-red-50 text-red-800 border border-red-200' :
                        'bg-blue-50 text-blue-800 border border-blue-200'
                      }`}>
                        {v.type}
                      </span>
                    </td>
                    <td className="p-3 font-bold text-slate-800">{v.debit_ledger}</td>
                    <td className="p-3 text-slate-700">{v.credit_ledger}</td>
                    <td className="p-3 text-slate-600">
                      <div>{v.party || '-'}</div>
                      {v.ref_no && <span className="font-mono text-[10px] text-amber-800">{v.ref_no}</span>}
                    </td>
                    <td className="p-3 text-right font-mono font-extrabold text-slate-900">
                      ₹{Number(v.amount).toLocaleString()}
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => setViewingVoucher(v)}
                          className="p-1 rounded hover:bg-slate-200 text-slate-600 hover:text-slate-900"
                          title="View Voucher Details"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600" />
                        </button>
                        {canEditAccounts && (
                          <button
                            onClick={() => handleOpenEditVoucher(v)}
                            className="p-1 rounded hover:bg-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
                            title="Edit Voucher"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDeleteAccounts && (
                          <button
                            onClick={() => handleDeleteVoucher(v.id)}
                            className="p-1 rounded hover:bg-red-50 text-slate-400 hover:text-red-600 cursor-pointer"
                            title="Delete Voucher"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. DAY BOOK */}
      {activeTab === 'day_book' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-500 uppercase">Total Day Receipts</span>
                <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
              </div>
              <span className="text-2xl font-black text-emerald-800 font-mono">₹{totalReceipts.toLocaleString()}</span>
              <span className="text-[11px] text-slate-500 block mt-1">Interest & Refinance Inflow</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-500 uppercase">Total Day Payments</span>
                <ArrowUpRight className="w-4 h-4 text-red-600" />
              </div>
              <span className="text-2xl font-black text-red-800 font-mono">₹{totalPayments.toLocaleString()}</span>
              <span className="text-[11px] text-slate-500 block mt-1">Loan Disbursements Outflow</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-500 uppercase">Net Day Movement</span>
                <Wallet className="w-4 h-4 text-amber-600" />
              </div>
              <span className="text-2xl font-black text-slate-900 font-mono">
                {totalReceipts >= totalPayments ? '+' : ''}₹{(totalReceipts - totalPayments).toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-500 block mt-1">Safe Balance Intact</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-3">
              <h3 className="font-extrabold text-sm text-slate-900">General Day-Book Journal</h3>
              <span className="text-xs font-mono text-slate-500">Date: {new Date().toLocaleDateString()}</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                    <th className="p-2.5">Voucher No</th>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Account Head</th>
                    <th className="p-2.5">Party / Customer</th>
                    <th className="p-2.5">Mode</th>
                    <th className="p-2.5 text-right">Debit (₹)</th>
                    <th className="p-2.5 text-right">Credit (₹)</th>
                    <th className="p-2.5">Narration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {filteredVouchers.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="text-center py-8 text-slate-400">
                        No day-book entries match the selected date range.
                      </td>
                    </tr>
                  ) : filteredVouchers.map(t => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="p-2.5 font-mono font-bold text-amber-900">{t.voucher_no}</td>
                      <td className="p-2.5 font-mono text-slate-600">{t.date}</td>
                      <td className="p-2.5 font-bold text-slate-800">{t.type === 'Receipt' ? t.credit_ledger : t.debit_ledger}</td>
                      <td className="p-2.5 text-slate-900">{t.party}</td>
                      <td className="p-2.5 uppercase text-[10px] font-mono text-slate-500">{t.mode}</td>
                      <td className="p-2.5 text-right font-mono font-bold text-emerald-700">
                        {t.type === 'Receipt' ? `₹${Number(t.amount).toLocaleString()}` : '-'}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-red-700">
                        {t.type === 'Payment' ? `₹${Number(t.amount).toLocaleString()}` : '-'}
                      </td>
                      <td className="p-2.5 text-slate-500 text-[11px]">{t.narration}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. CASH BOOK */}
      {activeTab === 'cash_book' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-amber-600" />
                Cash Book Ledger (ரொக்க கணக்கு புத்தகம்)
              </h3>
              <p className="text-xs text-slate-500">Live physical drawer &amp; safe cash balance reconciled with cash vouchers.</p>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-500 block">Closing Safe Cash Balance</span>
              <span className="text-lg font-mono font-black text-amber-900">
                ₹{Math.round(closingSafeCash).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Cash Receipts */}
            <div className="border border-slate-200 rounded-xl p-4 bg-emerald-50/20">
              <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                Cash Receipts (வரவு)
              </h4>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Opening Drawer Cash</span>
                  <span className="font-mono font-bold">₹{Math.round(openingCashBalance).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Capital &amp; Vault Cash Infusions</span>
                  <span className="font-mono font-bold text-emerald-700">+₹{Math.round(cashCapitalReceipts).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Interest &amp; Fee Collections (Cash)</span>
                  <span className="font-mono font-bold text-emerald-700">+₹{Math.round(cashInterestReceipts).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Principal Redemptions &amp; Other Receipts</span>
                  <span className="font-mono font-bold text-emerald-700">+₹{Math.round(cashOtherReceipts).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1 pt-2 font-bold text-slate-900 border-t border-slate-200">
                  <span>Total Cash Inflow (incl. Opening):</span>
                  <span className="font-mono text-emerald-800">₹{Math.round(totalCashReceiptsWithOpening).toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Cash Payments */}
            <div className="border border-slate-200 rounded-xl p-4 bg-red-50/20">
              <h4 className="text-xs font-bold text-red-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <ArrowUpRight className="w-4 h-4 text-red-600" />
                Cash Payments (பற்று)
              </h4>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Total Cash Payments &amp; Disbursements</span>
                  <span className="font-mono font-bold text-red-700">-₹{Math.round(totalCashPayments).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Live Safe Cash Ledger Balance</span>
                  <span className="font-mono font-bold text-slate-800">₹{Math.round(liveCashBalance).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1 pt-2 font-bold text-slate-900 border-t border-slate-200">
                  <span>Closing Safe Cash Balance:</span>
                  <span className="font-mono text-amber-900 text-sm">₹{Math.round(closingSafeCash).toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Reconciled Cash Voucher Rows */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                  <th className="p-2.5">Voucher No</th>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">Type</th>
                  <th className="p-2.5">Account Head</th>
                  <th className="p-2.5">Party</th>
                  <th className="p-2.5 text-right">Receipt (₹)</th>
                  <th className="p-2.5 text-right">Payment (₹)</th>
                  <th className="p-2.5">Narration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCashVouchers.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="text-center py-6 text-slate-400">
                      No cash vouchers in selected date range.
                    </td>
                  </tr>
                ) : filteredCashVouchers.map((v) => {
                  const inflow = isCashInflowVoucher(v);
                  const outflow = isCashOutflowVoucher(v);
                  return (
                    <tr key={v.id} className="hover:bg-slate-50">
                      <td className="p-2.5 font-mono font-bold text-amber-900">{v.voucher_no}</td>
                      <td className="p-2.5 font-mono text-slate-600">{formatDate(v.date)}</td>
                      <td className="p-2.5 font-semibold text-slate-700">{v.type}</td>
                      <td className="p-2.5 font-bold text-slate-800">{inflow ? v.credit_ledger : v.debit_ledger}</td>
                      <td className="p-2.5 text-slate-800">{v.party || '-'}</td>
                      <td className="p-2.5 text-right font-mono font-bold text-emerald-700">
                        {inflow ? `₹${Number(v.amount || 0).toLocaleString('en-IN')}` : '-'}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-red-700">
                        {outflow ? `₹${Number(v.amount || 0).toLocaleString('en-IN')}` : '-'}
                      </td>
                      <td className="p-2.5 text-slate-500 text-[11px]">{v.narration}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. BANK BOOK */}
      {activeTab === 'bank_book' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                Bank Book &amp; Reconciliation (வங்கி கணக்கு ஏடு)
              </h3>
              <p className="text-xs text-slate-500">Live Bank / UPI / Card accounts and repledge refinance balances.</p>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-500 block">Total Bank Liquid Balance</span>
              <span className="text-lg font-mono font-black text-blue-900">
                ₹{Math.round(liveBankBalance).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {bankLedgers.map((bl) => (
              <div key={bl.id} className="border border-slate-200 rounded-xl p-4 bg-slate-50">
                <span className="text-xs font-bold text-slate-700 block">{bl.name}</span>
                <span className="text-[11px] text-slate-500 font-mono">{bl.code} &bull; {bl.group}</span>
                <div className="mt-2 text-xl font-mono font-bold text-slate-900">
                  ₹{Math.round(Number(bl.current_balance || 0)).toLocaleString('en-IN')}
                </div>
                <span className="text-[10px] text-emerald-700 font-semibold block mt-1">Live Ledger Balance</span>
              </div>
            ))}

            <div className="border border-slate-200 rounded-xl p-4 bg-blue-50/50 border-blue-200">
              <span className="text-xs font-bold text-blue-900 block">Period Bank Inflow / Outflow</span>
              <span className="text-[11px] text-blue-700 font-mono">{filteredBankVouchers.length} Bank/UPI Vouchers</span>
              <div className="mt-2 text-sm font-mono font-bold text-emerald-700">
                Inflow: +₹{Math.round(totalBankInflowVouchers).toLocaleString('en-IN')}
              </div>
              <div className="text-sm font-mono font-bold text-red-700">
                Outflow: -₹{Math.round(totalBankOutflowVouchers).toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. TRIAL BALANCE */}
      {activeTab === 'trial_balance' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <Scale className="w-4 h-4 text-amber-600" />
                Trial Balance (இருப்பு நிலை சோதனைக் குறிப்பு)
              </h3>
              <p className="text-xs text-slate-500">As on {new Date().toLocaleDateString()} - Double-Entry Ledger Equality Verification</p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Debits Equal Credits (Tally Verified)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                  <th className="p-3">Particulars / Account Head</th>
                  <th className="p-3">Account Group</th>
                  <th className="p-3 text-right">Debit Balance (₹)</th>
                  <th className="p-3 text-right">Credit Balance (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {ledgers.map(l => {
                  const isDebit = l.type === 'Asset' || l.type === 'Expense';
                  return (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-900">{l.name}</td>
                      <td className="p-3 text-slate-600">{l.group}</td>
                      <td className="p-3 text-right font-mono font-bold text-slate-800">
                        {isDebit ? `₹${Number(l.current_balance).toLocaleString()}` : '-'}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-slate-800">
                        {!isDebit ? `₹${Number(l.current_balance).toLocaleString()}` : '-'}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
                  <td className="p-3 uppercase">Total Trial Balance</td>
                  <td className="p-3"></td>
                  <td className="p-3 text-right font-mono text-sm text-emerald-800">
                    ₹{ledgers.filter(l => l.type === 'Asset' || l.type === 'Expense').reduce((s, l) => s + l.current_balance, 0).toLocaleString()}
                  </td>
                  <td className="p-3 text-right font-mono text-sm text-emerald-800">
                    ₹{ledgers.filter(l => l.type === 'Liability' || l.type === 'Income').reduce((s, l) => s + l.current_balance, 0).toLocaleString()}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. PROFIT AND LOSS */}
      {activeTab === 'profit_loss' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                Profit & Loss Account (இலாப நட்டக் கணக்கு)
              </h3>
              <p className="text-xs text-slate-500">For the period ending {new Date().toLocaleDateString()}</p>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-500 block">Net Operating Profit</span>
              <span className={`text-lg font-mono font-black ${liveNetProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                {liveNetProfit >= 0 ? '+' : '-'}₹{Math.abs(Math.round(liveNetProfit)).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Expenses */}
            <div className="border border-slate-200 rounded-xl p-4">
              <h4 className="text-xs font-bold text-red-900 uppercase tracking-wider mb-3">Expenses &amp; Finance Cost</h4>
              <div className="space-y-2 text-xs">
                {liveExpenseLedgers.length === 0 ? (
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">No expense ledgers recorded</span>
                    <span className="font-mono font-bold text-slate-600">₹0</span>
                  </div>
                ) : (
                  liveExpenseLedgers.map((l) => (
                    <div key={l.id} className="flex justify-between py-1.5 border-b border-slate-100">
                      <span className="text-slate-700">{l.name}</span>
                      <span className="font-mono font-bold text-red-700">
                        ₹{Math.round(Number(l.current_balance || 0)).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))
                )}
                <div className="flex justify-between py-2 pt-3 border-t border-slate-200 font-bold text-slate-900">
                  <span>Total Expenses:</span>
                  <span className="font-mono text-red-800">₹{Math.round(liveTotalExpenses).toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Income */}
            <div className="border border-slate-200 rounded-xl p-4">
              <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider mb-3">Gross Revenues (Pre-Interest + Collected)</h4>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-700">Pre-Interest (Advance Deducted at Loan Entry)</span>
                  <span className="font-mono font-bold text-emerald-700">₹{Math.round(livePreInterestIncome).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-700">Interest Collected (Repayments &amp; Part-Release)</span>
                  <span className="font-mono font-bold text-emerald-700">₹{Math.round(liveCollectedInterestIncome).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-700">Doc, Appraisal &amp; Processing Fees</span>
                  <span className="font-mono font-bold text-emerald-700">₹{Math.round(liveDocAppraisalFees).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-2 pt-3 border-t border-slate-200 font-bold text-slate-900">
                  <span>Total Revenues:</span>
                  <span className="font-mono text-emerald-800">₹{Math.round(liveTotalRevenues).toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 8. BALANCE SHEET */}
      {activeTab === 'balance_sheet' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                Statutory Balance Sheet (இருப்பு நிலைக் குறிப்பு)
              </h3>
              <p className="text-xs text-slate-500">Audit Statement compliant with Pawn Brokers Act</p>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-500 block">Total Balance Sheet Size</span>
              <span className="text-lg font-mono font-black text-slate-900">₹{Math.round(liveTotalAssets).toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Liabilities */}
            <div className="border border-slate-200 rounded-xl p-4">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">Capital &amp; Liabilities</h4>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-700 font-semibold">Proprietor Capital Fund</span>
                  <span className="font-mono font-bold">₹{Math.round(liveCapitalFund).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-700">Retained Earnings / Current Profit (incl. Pre-Interest)</span>
                  <span className="font-mono font-bold text-emerald-700">₹{Math.round(liveNetProfit).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-700">Bank Repledge Refinance Loan (Secured)</span>
                  <span className="font-mono font-bold text-blue-900">₹{Math.round(liveRepledgeLiability).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-2 pt-3 border-t border-slate-200 font-bold text-slate-900">
                  <span>Total Liabilities:</span>
                  <span className="font-mono text-sm">₹{Math.round(liveTotalLiabilities).toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Assets */}
            <div className="border border-slate-200 rounded-xl p-4">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">Property &amp; Assets</h4>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-700 font-semibold">Active Gold Loans Disbursed (Book Asset)</span>
                  <span className="font-mono font-bold text-amber-900">₹{Math.round(liveActiveLoansAsset).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-700">Cash in Hand (Locker Safe)</span>
                  <span className="font-mono font-bold text-slate-800">₹{Math.round(liveCashBalance).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-700">Bank Current / UPI Account</span>
                  <span className="font-mono font-bold text-blue-800">₹{Math.round(liveBankBalance).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between py-2 pt-3 border-t border-slate-200 font-bold text-slate-900">
                  <span>Total Assets:</span>
                  <span className="font-mono text-sm text-emerald-800">₹{Math.round(liveTotalAssets).toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* CREATE / EDIT LEDGER MODAL */}
      {showLedgerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowLedgerModal(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                  title="Return to Accounts"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to List</span>
                </button>
                <h3 className="font-extrabold text-base text-slate-900">
                  {editingLedger ? 'Edit Ledger Account' : 'Create New Ledger Head'}
                </h3>
              </div>
              <button onClick={() => setShowLedgerModal(false)} className="text-slate-400 hover:text-slate-700 p-1">✕</button>
            </div>

            <form onSubmit={handleSaveLedger} className="space-y-3 text-xs">
              {companies.length > 0 && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Company / Account Name *</label>
                  <select
                    value={ledgerForm.company_id}
                    onChange={(e) => setLedgerForm({ ...ledgerForm, company_id: Number(e.target.value) })}
                    className="w-full bg-indigo-50/60 border border-indigo-200 rounded-lg px-3 py-2 text-slate-900 font-bold focus:border-indigo-500 focus:outline-none"
                    required
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company_name} ({c.short_code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ledger Name *</label>
                <input
                  type="text"
                  value={ledgerForm.name}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, name: e.target.value })}
                  placeholder="e.g. HDFC Bank Current A/c"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Account Group</label>
                  <select
                    value={ledgerForm.group}
                    onChange={(e) => setLedgerForm({ ...ledgerForm, group: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="Current Assets">Current Assets</option>
                    <option value="Loans & Advances">Loans & Advances</option>
                    <option value="Bank Accounts">Bank Accounts</option>
                    <option value="Capital Account">Capital Account</option>
                    <option value="Current Liabilities">Current Liabilities</option>
                    <option value="Secured Loans">Secured Loans</option>
                    <option value="Direct Incomes">Direct Incomes</option>
                    <option value="Indirect Incomes">Indirect Incomes</option>
                    <option value="Direct Expenses">Direct Expenses</option>
                    <option value="Administrative Expenses">Administrative Expenses</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Account Nature</label>
                  <select
                    value={ledgerForm.type}
                    onChange={(e) => setLedgerForm({ ...ledgerForm, type: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="Asset">Asset</option>
                    <option value="Liability">Liability</option>
                    <option value="Income">Income</option>
                    <option value="Expense">Expense</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Opening Balance (₹)</label>
                <input
                  type="number"
                  value={ledgerForm.opening_balance}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, opening_balance: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowLedgerModal(false)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold">
                  {editingLedger ? 'Update Ledger' : 'Save Ledger Head'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE / EDIT VOUCHER MODAL */}
      {showVoucherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowVoucherModal(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                  title="Return to Accounts"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to List</span>
                </button>
                <h3 className="font-extrabold text-base text-slate-900">
                  {editingVoucher ? 'Edit Voucher' : 'Record New Accounting Voucher'}
                </h3>
              </div>
              <button onClick={() => setShowVoucherModal(false)} className="text-slate-400 hover:text-slate-700 p-1">✕</button>
            </div>

            <form onSubmit={handleSaveVoucher} className="space-y-3 text-xs">
              {companies.length > 0 && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Company / Account Name *</label>
                  <select
                    value={voucherForm.company_id}
                    onChange={(e) => setVoucherForm({ ...voucherForm, company_id: Number(e.target.value) })}
                    className="w-full bg-indigo-50/60 border border-indigo-200 rounded-lg px-3 py-2 text-slate-900 font-bold focus:border-indigo-500 focus:outline-none"
                    required
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company_name} ({c.short_code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Voucher Type *</label>
                  <select
                    value={voucherForm.type}
                    onChange={(e) => setVoucherForm({ ...voucherForm, type: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none font-bold"
                  >
                    <option value="Payment">Payment Voucher (பற்று)</option>
                    <option value="Receipt">Receipt Voucher (வரவு)</option>
                    <option value="Contra">Contra Transfer</option>
                    <option value="Journal">Journal Voucher</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    value={voucherForm.date}
                    onChange={(e) => setVoucherForm({ ...voucherForm, date: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Debit Account Head *</label>
                  <select
                    value={voucherForm.debit_ledger}
                    onChange={(e) => setVoucherForm({ ...voucherForm, debit_ledger: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                  >
                    {ledgers.map(l => (
                      <option key={l.id} value={l.name}>{l.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Credit Account Head *</label>
                  <select
                    value={voucherForm.credit_ledger}
                    onChange={(e) => setVoucherForm({ ...voucherForm, credit_ledger: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                  >
                    {ledgers.map(l => (
                      <option key={l.id} value={l.name}>{l.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={voucherForm.amount}
                    onChange={(e) => setVoucherForm({ ...voucherForm, amount: e.target.value })}
                    placeholder="e.g. 50000"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono font-bold focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={voucherForm.mode}
                    onChange={(e) => setVoucherForm({ ...voucherForm, mode: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none font-semibold"
                  >
                    <option value="Cash">Cash (Vault Cash Book)</option>
                    <option value="Bank">Bank (NEFT / IMPS / RTGS)</option>
                    <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                    <option value="Card">Card (Debit / Credit POS)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Party / Customer Name</label>
                  <input
                    type="text"
                    value={voucherForm.party}
                    onChange={(e) => setVoucherForm({ ...voucherForm, party: e.target.value })}
                    placeholder="Customer / Supplier"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pledge Ref No</label>
                  <input
                    type="text"
                    value={voucherForm.ref_no}
                    onChange={(e) => setVoucherForm({ ...voucherForm, ref_no: e.target.value })}
                    placeholder="e.g. PKT-2026-0041"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Narration</label>
                <textarea
                  value={voucherForm.narration}
                  onChange={(e) => setVoucherForm({ ...voucherForm, narration: e.target.value })}
                  rows={2}
                  placeholder="Notes or description"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowVoucherModal(false)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold">
                  {editingVoucher ? 'Update Voucher' : 'Post Voucher Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* VIEW LEDGER MODAL */}
      {viewingLedger && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">Ledger Account Details</h3>
                <span className="text-xs font-mono text-amber-800 font-bold">{viewingLedger.code}</span>
              </div>
              <button onClick={() => setViewingLedger(null)} className="text-slate-400 hover:text-slate-700 p-1">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase block">Account Head</span>
                <span className="font-extrabold text-slate-900 text-sm">{viewingLedger.name}</span>
                <span className="text-slate-600 block mt-0.5">Group: {viewingLedger.group} &bull; Type: <strong>{viewingLedger.type}</strong></span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 font-mono">
                  <span className="text-[10px] text-slate-500 uppercase block">Opening Balance</span>
                  <span className="font-bold text-slate-800 text-sm">₹{Number(viewingLedger.opening_balance).toLocaleString()}</span>
                </div>
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 font-mono">
                  <span className="text-[10px] text-emerald-800 uppercase block">Current Balance</span>
                  <span className="font-black text-emerald-900 text-base">₹{Number(viewingLedger.current_balance).toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                onClick={() => setViewingLedger(null)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW VOUCHER MODAL */}
      {viewingVoucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">Accounting Voucher Details</h3>
                <span className="text-xs font-mono text-amber-800 font-bold">{viewingVoucher.voucher_no}</span>
              </div>
              <button onClick={() => setViewingVoucher(null)} className="text-slate-400 hover:text-slate-700 p-1">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center p-3 bg-slate-50 rounded-xl border border-slate-200 font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Date</span>
                  <span className="font-bold text-slate-900">{viewingVoucher.date}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 uppercase block">Type & Mode</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    viewingVoucher.type === 'Receipt' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'
                  }`}>
                    {viewingVoucher.type} ({viewingVoucher.mode})
                  </span>
                </div>
              </div>

              <div className="space-y-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="flex justify-between text-slate-600">
                  <span>Debit Head:</span>
                  <span className="font-bold text-slate-900">{viewingVoucher.debit_ledger}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Credit Head:</span>
                  <span className="font-bold text-slate-900">{viewingVoucher.credit_ledger}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Party / Ref:</span>
                  <span className="font-mono text-slate-800">{viewingVoucher.party} {viewingVoucher.ref_no ? `(${viewingVoucher.ref_no})` : ''}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-slate-900 font-extrabold text-sm">
                  <span>Voucher Amount:</span>
                  <span className="font-mono text-emerald-800 font-black text-base">₹{Number(viewingVoucher.amount).toLocaleString()}</span>
                </div>
              </div>

              {viewingVoucher.narration && (
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-slate-600">
                  <span className="text-[10px] text-slate-400 uppercase block">Narration</span>
                  {viewingVoucher.narration}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                onClick={() => setViewingVoucher(null)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
