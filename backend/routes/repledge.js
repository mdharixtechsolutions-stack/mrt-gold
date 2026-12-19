import { Router } from 'express';
import { query, isConnectedToMySQL, getStore } from '../db.js';
import {
  normalizePaymentMode,
  isCashPaymentMode,
  formatPaymentModeLabel,
  resolveSettlementLedger
} from '../utils/paymentModes.js';
import {
  filterListByCompany,
  resolveEntryCompany,
  getCompanyById,
  findCompanyLedger
} from '../utils/companyUtils.js';

function resolveCompanySettlementLedger(ledgers, companyId, mode) {
  const cid = Number(companyId) || 1;
  const scoped = (Array.isArray(ledgers) ? ledgers : []).filter((l) => (Number(l.company_id) || 1) === cid);
  return resolveSettlementLedger(scoped.length > 0 ? scoped : ledgers, mode);
}

const router = Router();

// Popular Tamil Nadu and National Banks for Gold Refinance
export const PARTNER_BANKS = [
  { name: 'State Bank of India', code: 'SBI', baseRatePa: 8.50 },
  { name: 'Indian Bank', code: 'IB', baseRatePa: 8.75 },
  { name: 'Canara Bank', code: 'CNRB', baseRatePa: 8.65 },
  { name: 'Bank of Baroda', code: 'BOB', baseRatePa: 8.85 },
  { name: 'HDFC Bank', code: 'HDFC', baseRatePa: 9.25 },
  { name: 'ICICI Bank', code: 'ICICI', baseRatePa: 9.50 },
  { name: 'Muthoot Finance', code: 'MUTHOOT', baseRatePa: 10.50 },
  { name: 'Manappuram Finance', code: 'MANAPPURAM', baseRatePa: 11.00 },
  { name: 'Tamilnad Mercantile Bank', code: 'TMB', baseRatePa: 9.00 }
];

// GET partner bank references (dynamically synchronized with Associate Banks added in Masters)
router.get('/banks', (req, res) => {
  try {
    const store = getStore();
    const masterAssociates = store.masters?.associates || [];
    const banksFromMasters = masterAssociates
      .filter((a) => a.is_active !== false)
      .map((a) => ({
        id: a.id,
        name: a.name,
        code: a.code || (a.name || '').slice(0, 4).toUpperCase(),
        branch: a.branch || '',
        baseRatePa: Number(a.base_interest_rate_pa || 8.5)
      }));

    const map = new Map();
    // 1. Add banks configured in Masters first
    banksFromMasters.forEach((b) => map.set(b.name.toLowerCase().trim(), b));
    // 2. Add fallback partner banks if not already present
    PARTNER_BANKS.forEach((b) => {
      const key = b.name.toLowerCase().trim();
      if (!map.has(key)) {
        map.set(key, b);
      }
    });

    res.json(Array.from(map.values()));
  } catch (err) {
    res.json(PARTNER_BANKS);
  }
});

// GET all repledge records with aggregated margin analytics
router.get('/', (req, res) => {
  try {
    const store = getStore();
    const scopedRepledges = filterListByCompany(store.repledges, req, store);
    const list = scopedRepledges.map(item => {
      const pledge = store.pledges.find(p => p.id === item.pledge_id);
      const customer = pledge ? store.customers.find(c => c.id === pledge.customer_id) : null;
      const comp = getCompanyById(store, item.company_id || pledge?.company_id);

      const monthlyBankInterest = Math.round((Number(item.bank_loan_amount) * (Number(item.bank_interest_rate_pa) / 100)) / 12);
      const monthlyCustomerInterest = pledge 
        ? Math.round(Number(pledge.current_principal_balance) * (Number(pledge.interest_rate_monthly) / 100))
        : Math.round((Number(item.bank_loan_amount) * (Number(item.customer_interest_rate_pa) / 100)) / 12);

      const netMonthlySpread = monthlyCustomerInterest - monthlyBankInterest;

      return {
        ...item,
        company_id: comp.id,
        company_name: item.company_name || comp.company_name,
        pledge_no: pledge?.pledge_no || item.pledge_no,
        customer_name: customer?.full_name || item.customer_name || 'Customer',
        customer_phone: customer?.phone || item.customer_phone || '',
        gold_weight_grams: Number(item.gold_weight_grams || (item.items && item.items.reduce((s, it) => s + Number(it.net_weight || 0), 0)) || pledge?.net_weight || 0),
        gross_weight_grams: Number(item.gross_weight_grams || (item.items && item.items.reduce((s, it) => s + Number(it.gross_weight || 0), 0)) || pledge?.gross_weight || 0),
        pledged_in_name: item.pledged_in_name || '',
        handled_by: item.handled_by || '',
        items: Array.isArray(item.items) && item.items.length > 0 ? item.items : (pledge?.items || []),
        selected_item_ids: Array.isArray(item.selected_item_ids) ? item.selected_item_ids : [],
        repledged_items_count: (item.items && item.items.length) || item.repledged_items_count || (pledge?.items ? pledge.items.length : 1),
        current_bank_loan_balance: item.current_bank_loan_balance !== undefined ? Number(item.current_bank_loan_balance) : Number(item.bank_loan_amount || 0),
        total_principal_paid: Number(item.total_principal_paid || 0),
        total_interest_paid: Number(item.total_interest_paid || 0),
        payment_history: Array.isArray(item.payment_history) ? item.payment_history : [],
        release_history: Array.isArray(item.release_history) ? item.release_history : [],
        monthlyBankInterest,
        monthlyCustomerInterest,
        netMonthlySpread,
        pledge_status: pledge?.status || 'active'
      };
    });

    // Aggregates
    const activeRepledges = list.filter(r => r.status === 'active');
    const totalRefinanced = activeRepledges.reduce((sum, r) => sum + Number(r.bank_loan_amount || 0), 0);
    const totalGoldRefinancedGrams = activeRepledges.reduce((sum, r) => sum + Number(r.gold_weight_grams || 0), 0);
    const totalMonthlyBankPayable = activeRepledges.reduce((sum, r) => sum + Number(r.monthlyBankInterest || 0), 0);
    const totalMonthlyCustomerReceivable = activeRepledges.reduce((sum, r) => sum + Number(r.monthlyCustomerInterest || 0), 0);
    const totalMonthlyNetSpread = totalMonthlyCustomerReceivable - totalMonthlyBankPayable;
    const avgBankRate = activeRepledges.length > 0 
      ? (activeRepledges.reduce((sum, r) => sum + Number(r.bank_interest_rate_pa), 0) / activeRepledges.length).toFixed(2)
      : '0.00';
    const avgSpreadRate = activeRepledges.length > 0 
      ? (activeRepledges.reduce((sum, r) => sum + Number(r.profit_margin_pa), 0) / activeRepledges.length).toFixed(2)
      : '0.00';

    res.json({
      repledges: list,
      analytics: {
        activeCount: activeRepledges.length,
        totalRefinanced,
        totalGoldRefinancedGrams,
        totalMonthlyBankPayable,
        totalMonthlyCustomerReceivable,
        totalMonthlyNetSpread,
        avgBankRate,
        avgSpreadRate
      }
    });
  } catch (err) {
    console.error('Fetch repledges error:', err);
    res.status(500).json({ error: 'Failed to retrieve bank repledges' });
  }
});

// POST create bank repledge (மறு அடகு)
router.post('/', (req, res) => {
  try {
    const {
      pledge_id,
      bank_name,
      bank_branch = 'Main Branch',
      bank_loan_ref_no,
      bank_loan_amount,
      bank_interest_rate_pa,
      bank_due_date,
      company_id = null,
      payment_mode = 'bank',
      transaction_ref = '',
      pledged_in_name = '',
      items = [],
      selected_item_ids = [],
      gold_weight_grams,
      gross_weight_grams,
      notes = ''
    } = req.body;

    if (!pledge_id || !bank_name || !bank_loan_ref_no || !bank_loan_amount || !bank_interest_rate_pa) {
      return res.status(400).json({ error: 'Missing mandatory bank repledge information' });
    }

    const store = getStore();
    const pledge = store.pledges.find(p => p.id === Number(pledge_id));

    if (!pledge) {
      return res.status(404).json({ error: 'Selected pawn packet not found' });
    }

    const resolvedCompany = resolveEntryCompany(req, store, company_id ?? pledge.company_id);
    if (resolvedCompany.error) {
      return res.status(resolvedCompany.status || 403).json({ error: resolvedCompany.error });
    }
    const company = resolvedCompany.company;

    if (pledge.status === 'repledged') {
      return res.status(400).json({ error: 'This packet is already repledged in another bank' });
    }

    if (pledge.status === 'closed') {
      return res.status(400).json({ error: 'Closed pawn packets cannot be repledged' });
    }

    const customer = store.customers.find(c => c.id === pledge.customer_id);
    const cleanMode = normalizePaymentMode(payment_mode || 'bank');

    const nextId = store.repledges.length > 0 ? Math.max(...store.repledges.map(r => r.id)) + 1 : 1;
    const companyRplCount = store.repledges.filter((r) => (Number(r.company_id) || 1) === company.id).length + 1;
    const rplPrefix = String(company.repledge_prefix || store.settings?.prefix_settings?.repledge_prefix || 'RPL').trim().toUpperCase();
    const year = new Date().getFullYear();
    const repledge_no = `${rplPrefix}-BANK-${year}-${String(companyRplCount).padStart(2, '0')}`;
    const today = new Date().toISOString().split('T')[0];

    const bankRate = Number(bank_interest_rate_pa);
    const customerRatePa = Number(pledge.interest_rate_monthly) * 12; // e.g. 1.5% * 12 = 18.00%
    const spreadMargin = customerRatePa - bankRate;

    const chosenItems = Array.isArray(items) && items.length > 0 
      ? items 
      : (Array.isArray(selected_item_ids) && selected_item_ids.length > 0 && Array.isArray(pledge.items)
          ? pledge.items.filter(it => selected_item_ids.includes(it.id))
          : (pledge.items || []));

    const totalRepledgedNet = Number(gold_weight_grams) || chosenItems.reduce((s, it) => s + Number(it.net_weight || 0), 0) || Number(pledge.net_weight || 0);
    const totalRepledgedGross = Number(gross_weight_grams) || chosenItems.reduce((s, it) => s + Number(it.gross_weight || 0), 0) || Number(pledge.gross_weight || 0);

    const newRepledge = {
      id: nextId,
      repledge_no,
      company_id: company.id,
      company_name: company.company_name,
      pledge_id: pledge.id,
      pledge_no: pledge.pledge_no,
      customer_name: customer?.full_name || 'Customer',
      customer_phone: customer?.phone || '',
      pledged_in_name: String(pledged_in_name || '').trim(),
      items: chosenItems,
      selected_item_ids: Array.isArray(selected_item_ids) && selected_item_ids.length > 0 ? selected_item_ids : chosenItems.map(it => it.id),
      repledged_items_count: chosenItems.length || 1,
      gold_weight_grams: totalRepledgedNet,
      gross_weight_grams: totalRepledgedGross,
      bank_name,
      bank_branch,
      bank_loan_ref_no,
      bank_loan_amount: Number(bank_loan_amount),
      current_bank_loan_balance: Number(bank_loan_amount),
      total_principal_paid: 0,
      total_interest_paid: 0,
      bank_interest_rate_pa: bankRate,
      customer_interest_rate_pa: customerRatePa,
      profit_margin_pa: Number(spreadMargin.toFixed(2)),
      payment_mode: cleanMode,
      transaction_ref: String(transaction_ref || bank_loan_ref_no || '').trim(),
      repledge_date: today,
      bank_due_date: bank_due_date || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      status: 'active',
      release_date: null,
      payment_history: [],
      release_history: [],
      notes
    };

    store.repledges.unshift(newRepledge);

    // Sync Company-Scoped Accounts Ledgers (Cash vs Bank/UPI/Card) & Vouchers in real time
    const settlementLedger = resolveCompanySettlementLedger(store.ledgers, company.id, cleanMode);
    const borrowLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('repledge'));
    const inflow = Number(bank_loan_amount) || 0;
    if (settlementLedger) settlementLedger.current_balance = Number(settlementLedger.current_balance || 0) + inflow;
    if (borrowLedger) borrowLedger.current_balance = Number(borrowLedger.current_balance || 0) + inflow;

    const branchId = Number(pledge.location_id || 1);
    if (isCashPaymentMode(cleanMode) && store.branchCashBalances) {
      store.branchCashBalances[branchId] = Number(store.branchCashBalances[branchId] || 0) + inflow;
    } else if (!isCashPaymentMode(cleanMode) && store.branchBankBalances) {
      store.branchBankBalances[branchId] = Number(store.branchBankBalances[branchId] || 0) + inflow;
    }

    if (Array.isArray(store.vouchers)) {
      const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
      const vchPrefix = String(company.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      store.vouchers.unshift({
        id: nextVchId,
        voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
        company_id: company.id,
        company_name: company.company_name,
        date: today,
        type: 'Receipt',
        debit_ledger: settlementLedger?.name || (isCashPaymentMode(cleanMode) ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
        credit_ledger: borrowLedger?.name || 'Bank Refinance Repledge Borrowing',
        amount: inflow,
        mode: formatPaymentModeLabel(cleanMode),
        ref_no: transaction_ref ? `${pledge.pledge_no} / ${transaction_ref}` : pledge.pledge_no,
        party: `${bank_name} (${bank_branch})`,
        narration: `[${company.short_code || company.company_name}] Bank repledge refinance inflow via ${formatPaymentModeLabel(cleanMode)} (${repledge_no})`
      });
    }

    // Update pledge status and location
    pledge.status = 'repledged';
    pledge.repledge_id = nextId;
    pledge.vault_location = `Bank Custody: ${bank_name} (${bank_branch}) Ref #${bank_loan_ref_no}`;

    res.status(201).json({
      message: 'Gold packet successfully repledged to bank',
      repledge: newRepledge,
      pledge
    });
  } catch (err) {
    console.error('Repledge creation error:', err);
    res.status(500).json({ error: 'Failed to record bank repledge' });
  }
});

// POST calculate accrued bank interest & settlement quote for a repledge
router.post('/:id/calculate', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { payment_date, as_of_date, calculation_date } = req.body || {};
    const store = getStore();
    const repledge = store.repledges.find((r) => r.id === id);

    if (!repledge) {
      return res.status(404).json({ error: 'Repledge record not found' });
    }

    const todayIso = new Date().toISOString().split('T')[0];
    const effectivePaymentDate = String(payment_date || as_of_date || calculation_date || todayIso).trim();
    const repledgeDateStr = repledge.repledge_date || todayIso;

    const dRep = new Date(repledgeDateStr);
    const dPay = new Date(effectivePaymentDate);

    const utcRep = Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate());
    const utcPay = Date.UTC(dPay.getFullYear(), dPay.getMonth(), dPay.getDate());
    const totalDays = Math.max(0, Math.floor((utcPay - utcRep) / (1000 * 60 * 60 * 24)));

    const principal = Number(repledge.current_bank_loan_balance !== undefined ? repledge.current_bank_loan_balance : repledge.bank_loan_amount) || 0;
    const bankRatePa = Number(repledge.bank_interest_rate_pa) || 8.5;
    const dailyRate = (bankRatePa / 100) / 365;
    const calculatedInterest = Math.round(principal * dailyRate * totalDays);
    const totalPayoff = principal + calculatedInterest;

    res.json({
      repledge_id: repledge.id,
      repledge_no: repledge.repledge_no,
      pledge_no: repledge.pledge_no,
      customer_name: repledge.customer_name,
      bank_name: repledge.bank_name,
      bank_branch: repledge.bank_branch,
      bank_loan_ref_no: repledge.bank_loan_ref_no,
      pledged_in_name: repledge.pledged_in_name || repledge.customer_name,
      repledge_date: repledgeDateStr,
      current_date: todayIso,
      payment_date: effectivePaymentDate,
      total_days: totalDays,
      days_elapsed: totalDays,
      bank_principal: principal,
      bank_interest_rate_pa: bankRatePa,
      calculated_bank_interest: calculatedInterest,
      total_settlement_due: totalPayoff,
      profit_margin_pa: repledge.profit_margin_pa
    });
  } catch (err) {
    console.error('Repledge calculation error:', err);
    res.status(500).json({ error: 'Failed to calculate repledge quote' });
  }
});

// POST record payment to Associate Bank (Interest, Principal, or Settled) with Real-Time Accounts Sync & Instant Receipt
router.post('/:id/payment', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const {
      type = 'interest', // 'interest' | 'principal' | 'settled'
      payment_date = null,
      amount = 0,
      interest_amount = 0,
      principal_amount = 0,
      payment_mode = 'bank',
      transaction_ref = '',
      handled_by = '',
      remarks = ''
    } = req.body || {};

    const store = getStore();
    const repledge = store.repledges.find((r) => r.id === id);
    if (!repledge) {
      return res.status(404).json({ error: 'Repledge record not found' });
    }

    if (repledge.status === 'released') {
      return res.status(400).json({ error: 'Repledge packet is already fully released from bank' });
    }

    const cleanMode = normalizePaymentMode(payment_mode || 'bank');
    const today = new Date().toISOString().split('T')[0];
    const effectivePaymentDate = (payment_date && typeof payment_date === 'string' && payment_date.trim())
      ? payment_date.trim()
      : today;
    const year = new Date().getFullYear();
    const pledge = store.pledges.find((p) => p.id === repledge.pledge_id);
    const relCompany = getCompanyById(store, repledge.company_id || pledge?.company_id);

    // Calculate exact days between repledge date and payment date
    const dRep = new Date(repledge.repledge_date || today);
    const dPay = new Date(effectivePaymentDate);
    const utcRep = Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate());
    const utcPay = Date.UTC(dPay.getFullYear(), dPay.getMonth(), dPay.getDate());
    const totalDays = Math.max(0, Math.floor((utcPay - utcRep) / (1000 * 60 * 60 * 24)));

    const prevBalance = Number(repledge.bank_loan_amount || 0);
    const totalAmount = Number(amount) || (Number(interest_amount) + Number(principal_amount)) || 0;
    if (totalAmount <= 0) {
      return res.status(400).json({ error: 'Please enter a valid payment amount greater than zero' });
    }

    let paidPrincipal = 0;
    let paidInterest = 0;

    if (type === 'interest') {
      paidInterest = totalAmount;
    } else if (type === 'principal') {
      paidPrincipal = Math.min(prevBalance, totalAmount);
      paidInterest = Math.max(0, totalAmount - paidPrincipal);
    } else if (type === 'settled') {
      paidPrincipal = prevBalance;
      paidInterest = Math.max(0, totalAmount - paidPrincipal);
    } else {
      paidInterest = Number(interest_amount) || 0;
      paidPrincipal = Number(principal_amount) || 0;
    }

    const newBalance = Math.max(0, prevBalance - paidPrincipal);
    repledge.bank_loan_amount = newBalance;
    repledge.current_bank_loan_balance = newBalance;
    repledge.total_principal_paid = (repledge.total_principal_paid || 0) + paidPrincipal;
    repledge.total_interest_paid = (repledge.total_interest_paid || 0) + paidInterest;

    if (newBalance === 0 || type === 'settled') {
      repledge.status = 'settled';
    }

    // Generate Instant Repledge Payment Receipt
    const rcpPrefix = String(relCompany.receipt_prefix || store.settings?.prefix_settings?.receipt_prefix || 'RCP').trim().toUpperCase();
    const historyCount = (repledge.payment_history?.length || 0) + 1;
    const receipt_no = `${rcpPrefix}-RPLPAY-${year}-${String(repledge.id).padStart(3, '0')}-${historyCount}`;

    const receiptRecord = {
      receipt_no,
      date: effectivePaymentDate,
      payment_date: effectivePaymentDate,
      repledge_date: repledge.repledge_date,
      current_date: today,
      total_days: totalDays,
      days_elapsed: totalDays,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
      category: 'repledge_payment',
      type,
      total_amount: totalAmount,
      principal_paid: paidPrincipal,
      interest_paid: paidInterest,
      previous_balance: prevBalance,
      remaining_balance: newBalance,
      payment_mode: cleanMode,
      transaction_ref: transaction_ref || '',
      handled_by: handled_by || 'Staff',
      bank_name: repledge.bank_name,
      bank_branch: repledge.bank_branch,
      bank_loan_ref_no: repledge.bank_loan_ref_no,
      pledged_in_name: repledge.pledged_in_name || '',
      repledge_no: repledge.repledge_no,
      pledge_no: repledge.pledge_no,
      customer_name: repledge.customer_name,
      remarks: remarks || ''
    };

    if (!Array.isArray(repledge.payment_history)) {
      repledge.payment_history = [];
    }
    repledge.payment_history.unshift(receiptRecord);

    // Sync Company Accounts ledgers in real time
    const settlementLedger = resolveCompanySettlementLedger(store.ledgers, relCompany.id, cleanMode);
    const borrowLedger = findCompanyLedger(store.ledgers, relCompany.id, (l) => String(l.name || '').toLowerCase().includes('repledge'));
    const interestExpenseLedger = findCompanyLedger(store.ledgers, relCompany.id, (l) => String(l.name || '').toLowerCase().includes('refinance interest'));

    if (settlementLedger && totalAmount > 0) {
      settlementLedger.current_balance = Number(settlementLedger.current_balance || 0) - totalAmount;
    }
    if (borrowLedger && paidPrincipal > 0) {
      borrowLedger.current_balance = Math.max(0, Number(borrowLedger.current_balance || 0) - paidPrincipal);
    }
    if (interestExpenseLedger && paidInterest > 0) {
      interestExpenseLedger.current_balance = Number(interestExpenseLedger.current_balance || 0) + paidInterest;
    }

    const branchId = Number(pledge?.location_id || 1);
    if (totalAmount > 0) {
      if (isCashPaymentMode(cleanMode) && store.branchCashBalances) {
        store.branchCashBalances[branchId] = Number(store.branchCashBalances[branchId] || 0) - totalAmount;
      } else if (!isCashPaymentMode(cleanMode) && store.branchBankBalances) {
        store.branchBankBalances[branchId] = Number(store.branchBankBalances[branchId] || 0) - totalAmount;
      }
    }

    if (Array.isArray(store.vouchers) && totalAmount > 0) {
      const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
      const vchPrefix = String(relCompany.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      store.vouchers.unshift({
        id: nextVchId,
        voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
        company_id: relCompany.id,
        company_name: relCompany.company_name,
        date: effectivePaymentDate,
        type: 'Payment',
        debit_ledger: paidPrincipal > 0 ? (borrowLedger?.name || 'Bank Refinance Repledge Borrowing') : (interestExpenseLedger?.name || 'Associate Bank Refinance Interest Expense'),
        credit_ledger: settlementLedger?.name || (isCashPaymentMode(cleanMode) ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
        amount: totalAmount,
        mode: formatPaymentModeLabel(cleanMode),
        ref_no: transaction_ref ? `${repledge.repledge_no} / ${transaction_ref}` : repledge.repledge_no,
        party: `${repledge.bank_name} (${repledge.bank_branch || 'Main'})`,
        narration: `Associate Bank Repledge ${type.toUpperCase()} payment of ₹${totalAmount.toLocaleString('en-IN')} (${repledge.repledge_no})`
      });
    }

    res.json({
      message: `Repledge ${type.toUpperCase()} payment of ₹${totalAmount.toLocaleString('en-IN')} recorded successfully`,
      repledge,
      receipt: receiptRecord
    });
  } catch (err) {
    console.error('Repledge payment error:', err);
    res.status(500).json({ error: 'Failed to record repledge payment: ' + err.message });
  }
});

// POST release repledge from bank (Back to shop vault) with item selection, Who Went & Instant Handover Receipt
router.post('/:id/release', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const {
      released_item_ids = [],
      release_date = null,
      handled_by = '',
      return_vault_location = 'Vault-A / Shelf-2',
      payment_mode = 'bank',
      transaction_ref = '',
      bank_interest_paid = 0,
      remarks = ''
    } = req.body || {};
    const store = getStore();

    const repledge = store.repledges.find((r) => r.id === id);
    if (!repledge) {
      return res.status(404).json({ error: 'Repledge record not found' });
    }

    if (repledge.status === 'released') {
      return res.status(400).json({ error: 'Packet is already released from bank' });
    }

    const cleanMode = normalizePaymentMode(payment_mode || 'bank');
    const today = new Date().toISOString().split('T')[0];
    const effectiveReleaseDate = (release_date && typeof release_date === 'string' && release_date.trim())
      ? release_date.trim()
      : today;
    const year = new Date().getFullYear();
    const principalOutflow = Number(repledge.bank_loan_amount || 0);
    const interestOutflow = Math.max(0, Number(bank_interest_paid) || 0);
    const totalOutflow = principalOutflow + interestOutflow;

    // Calculate exact days between repledge date and release date
    const dRep = new Date(repledge.repledge_date || today);
    const dRel = new Date(effectiveReleaseDate);
    const utcRep = Date.UTC(dRep.getFullYear(), dRep.getMonth(), dRep.getDate());
    const utcRel = Date.UTC(dRel.getFullYear(), dRel.getMonth(), dRel.getDate());
    const totalDays = Math.max(0, Math.floor((utcRel - utcRep) / (1000 * 60 * 60 * 24)));

    // Determine items being released
    const allRepledgeItems = Array.isArray(repledge.items) && repledge.items.length > 0 
      ? repledge.items 
      : (store.pledges.find((p) => p.id === repledge.pledge_id)?.items || []);

    const releasedItems = Array.isArray(released_item_ids) && released_item_ids.length > 0
      ? allRepledgeItems.filter((it) => released_item_ids.includes(it.id))
      : allRepledgeItems;

    const releasedGross = releasedItems.reduce((s, it) => s + Number(it.gross_weight || 0), 0);
    const releasedNet = releasedItems.reduce((s, it) => s + Number(it.net_weight || 0), 0);

    repledge.status = 'released';
    repledge.release_date = effectiveReleaseDate;
    repledge.release_payment_mode = cleanMode;
    repledge.release_transaction_ref = String(transaction_ref || '').trim();
    repledge.handled_by = String(handled_by || 'Authorized Staff').trim();
    if (remarks) {
      repledge.notes = (repledge.notes ? repledge.notes + ' | ' : '') + `Released from bank on ${effectiveReleaseDate} handled by ${repledge.handled_by}: ${remarks}`;
    }

    // Generate Instant Release & Vault Handover Gatepass Receipt
    const pledge = store.pledges.find((p) => p.id === repledge.pledge_id);
    const relCompany = getCompanyById(store, repledge.company_id || pledge?.company_id);
    const rcpPrefix = String(relCompany.receipt_prefix || store.settings?.prefix_settings?.receipt_prefix || 'RCP').trim().toUpperCase();
    const release_receipt_no = `${rcpPrefix}-RELGATE-${year}-${String(repledge.id).padStart(3, '0')}`;

    const releaseReceipt = {
      receipt_no: release_receipt_no,
      date: effectiveReleaseDate,
      release_date: effectiveReleaseDate,
      repledge_date: repledge.repledge_date,
      current_date: today,
      total_days: totalDays,
      days_elapsed: totalDays,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
      category: 'repledge_release',
      repledge_no: repledge.repledge_no,
      pledge_no: repledge.pledge_no,
      customer_name: repledge.customer_name,
      bank_name: repledge.bank_name,
      bank_branch: repledge.bank_branch,
      bank_loan_ref_no: repledge.bank_loan_ref_no,
      pledged_in_name: repledge.pledged_in_name || '',
      handled_by: repledge.handled_by,
      return_vault_location: return_vault_location || 'Vault-A / Shelf-2',
      items: releasedItems,
      released_items_count: releasedItems.length,
      released_gross_weight: releasedGross,
      released_net_weight: releasedNet,
      principal_paid: principalOutflow,
      interest_paid: interestOutflow,
      total_paid: totalOutflow,
      payment_mode: cleanMode,
      transaction_ref: transaction_ref || '',
      remarks: remarks || ''
    };

    if (!Array.isArray(repledge.release_history)) {
      repledge.release_history = [];
    }
    repledge.release_history.unshift(releaseReceipt);

    // Update parent customer pledge: restore status to active and vault location to shop safe
    if (pledge) {
      pledge.status = 'active';
      pledge.repledge_id = null;
      pledge.vault_location = return_vault_location;
    }

    // Sync Company-Scoped Accounts ledgers & post Bank Repayment voucher
    const settlementLedger = resolveCompanySettlementLedger(store.ledgers, relCompany.id, cleanMode);
    const borrowLedger = findCompanyLedger(store.ledgers, relCompany.id, (l) => String(l.name || '').toLowerCase().includes('repledge'));
    const interestExpenseLedger = findCompanyLedger(store.ledgers, relCompany.id, (l) => String(l.name || '').toLowerCase().includes('refinance interest'));

    if (settlementLedger && totalOutflow > 0) {
      settlementLedger.current_balance = Number(settlementLedger.current_balance || 0) - totalOutflow;
    }
    if (borrowLedger && principalOutflow > 0) {
      borrowLedger.current_balance = Math.max(0, Number(borrowLedger.current_balance || 0) - principalOutflow);
    }
    if (interestExpenseLedger && interestOutflow > 0) {
      interestExpenseLedger.current_balance = Number(interestExpenseLedger.current_balance || 0) + interestOutflow;
    }

    const branchId = Number(pledge?.location_id || 1);
    if (totalOutflow > 0) {
      if (isCashPaymentMode(cleanMode) && store.branchCashBalances) {
        store.branchCashBalances[branchId] = Number(store.branchCashBalances[branchId] || 0) - totalOutflow;
      } else if (!isCashPaymentMode(cleanMode) && store.branchBankBalances) {
        store.branchBankBalances[branchId] = Number(store.branchBankBalances[branchId] || 0) - totalOutflow;
      }
    }

    if (Array.isArray(store.vouchers) && totalOutflow > 0) {
      const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
      const vchPrefix = String(relCompany.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      store.vouchers.unshift({
        id: nextVchId,
        voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
        company_id: relCompany.id,
        company_name: relCompany.company_name,
        date: effectiveReleaseDate,
        type: 'Payment',
        debit_ledger: borrowLedger?.name || 'Bank Refinance Repledge Borrowing',
        credit_ledger: settlementLedger?.name || (isCashPaymentMode(cleanMode) ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
        amount: totalOutflow,
        mode: formatPaymentModeLabel(cleanMode),
        ref_no: transaction_ref ? `${repledge.repledge_no} / ${transaction_ref}` : repledge.repledge_no,
        party: `${repledge.bank_name} (${repledge.bank_branch || 'Main'})`,
        narration: `Bank repledge redeemed and jewels returned to shop vault via ${formatPaymentModeLabel(cleanMode)} (${repledge.pledge_no})`
      });
    }

    res.json({
      message: `Packet ${repledge.pledge_no} successfully redeemed from ${repledge.bank_name} and returned to vault. Handled by ${repledge.handled_by}.`,
      repledge,
      pledge,
      receipt: releaseReceipt
    });
  } catch (err) {
    console.error('Repledge release error:', err);
    res.status(500).json({ error: 'Failed to release packet from bank: ' + err.message });
  }
});

// PUT update repledge details
router.put('/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const index = store.repledges.findIndex(r => r.id === id);
    if (index === -1) {
      return res.status(404).json({ error: 'Repledge record not found' });
    }

    const {
      bank_name,
      bank_branch,
      bank_loan_ref_no,
      bank_loan_amount,
      bank_interest_rate_pa,
      bank_due_date,
      notes
    } = req.body;

    const existing = store.repledges[index];
    const bankRate = bank_interest_rate_pa !== undefined ? Number(bank_interest_rate_pa) : existing.bank_interest_rate_pa;
    const customerRatePa = existing.customer_interest_rate_pa || 18;
    const profit_margin_pa = Number((customerRatePa - bankRate).toFixed(2));

    store.repledges[index] = {
      ...existing,
      bank_name: bank_name || existing.bank_name,
      bank_branch: bank_branch || existing.bank_branch,
      bank_loan_ref_no: bank_loan_ref_no || existing.bank_loan_ref_no,
      bank_loan_amount: bank_loan_amount !== undefined ? Number(bank_loan_amount) : existing.bank_loan_amount,
      bank_interest_rate_pa: bankRate,
      profit_margin_pa,
      bank_due_date: bank_due_date || existing.bank_due_date,
      notes: notes !== undefined ? notes : existing.notes
    };

    res.json({
      message: 'Repledge terms updated successfully',
      repledge: store.repledges[index]
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update repledge record' });
  }
});

// POST batch import repledges from CSV/Excel
router.post('/batch-import', (req, res) => {
  try {
    const { records = [], company_id = null } = req.body;
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'No repledge records provided for import' });
    }

    const store = getStore();
    const company = (store.companies || []).find((c) => Number(c.id) === Number(company_id)) || store.companies?.[0] || { id: 1, company_name: 'MRT Gold Main Shop' };
    const imported = [];
    const errors = [];
    const year = new Date().getFullYear();

    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      try {
        const bankName = String(rec.bank_name || rec.bank || '').trim();
        const loanAmount = Number(rec.bank_loan_amount || rec.loan_amount || rec.principal || 0);

        if (!bankName || loanAmount <= 0) {
          errors.push({ row: i + 1, error: 'Associate Bank Name and valid Principal are required' });
          continue;
        }

        const nextId = store.repledges.length > 0 ? Math.max(...store.repledges.map((r) => r.id)) + 1 : 1;
        const serialStr = String(nextId).padStart(3, '0');
        const repledgeNo = rec.repledge_no && String(rec.repledge_no).trim()
          ? String(rec.repledge_no).trim()
          : `RPL-${bankName.slice(0, 4).toUpperCase()}-${year}-${serialStr}`;

        const cleanDate = rec.repledge_date && !Number.isNaN(new Date(rec.repledge_date).getTime())
          ? String(rec.repledge_date).split('T')[0]
          : new Date().toISOString().split('T')[0];

        // Link parent pledge if provided
        const linkedPledgeNo = rec.linked_pledge_no || rec.pledge_no;
        const linkedPledge = linkedPledgeNo
          ? (store.pledges || []).find((p) => p.pledge_no?.toLowerCase() === String(linkedPledgeNo).trim().toLowerCase())
          : null;

        if (linkedPledge) {
          linkedPledge.status = 'repledged';
          linkedPledge.repledge_id = nextId;
          linkedPledge.vault_location = `Repledged @ ${bankName}`;
        }

        const bankRatePa = Number(rec.bank_interest_rate_pa || rec.bank_interest_rate || 8.5);
        const customerRatePa = linkedPledge ? Number(linkedPledge.interest_rate_monthly || 1.5) * 12 : 18;
        const profitMarginPa = customerRatePa - bankRatePa;

        const grossGrams = Number(rec.gross_weight || linkedPledge?.gross_weight || 10);
        const netGrams = Number(rec.net_weight || linkedPledge?.net_weight || 10);

        const newRepledge = {
          id: nextId,
          company_id: company.id,
          company_name: company.company_name,
          pledge_id: linkedPledge?.id || null,
          pledge_no: linkedPledge?.pledge_no || linkedPledgeNo || '-',
          repledge_no: repledgeNo,
          bank_name: bankName,
          bank_branch: rec.bank_branch || 'Main Branch',
          bank_loan_ref_no: rec.bank_loan_ref_no || repledgeNo,
          bank_loan_amount: loanAmount,
          current_bank_loan_balance: Number(rec.current_bank_loan_balance !== undefined ? rec.current_bank_loan_balance : loanAmount),
          bank_interest_rate_pa: bankRatePa,
          profit_margin_pa: profitMarginPa,
          repledge_date: cleanDate,
          bank_due_date: rec.bank_due_date || rec.due_date || null,
          status: 'active',
          payment_mode: normalizePaymentMode(rec.payment_mode || 'bank'),
          transaction_ref: rec.transaction_ref || repledgeNo,
          pledged_in_name: rec.pledged_in_name || 'Staff Authorized',
          items_description: rec.items_description || linkedPledge?.item_summary || 'Gold Ornaments',
          gross_weight_grams: grossGrams,
          gold_weight_grams: netGrams,
          handled_by: rec.handled_by || 'Staff Authorized',
          payment_history: [],
          notes: rec.notes || 'Imported via CSV/Excel Batch Import',
          created_at: `${cleanDate}T10:00:00.000Z`
        };

        // Accounting Voucher Integration (Refinance Inflow)
        if (store.accounts && Array.isArray(store.accounts.vouchers)) {
          const nextVoucherNo = `VCH-RPLIMP-${newRepledge.id}-${Date.now().toString().slice(-4)}`;
          store.accounts.vouchers.push({
            id: `vch-rplimp-${newRepledge.id}`,
            voucher_no: nextVoucherNo,
            voucher_type: 'receipt',
            date: cleanDate,
            company_id: company.id,
            company_name: company.company_name,
            account_debit: 'Bank Account Refinance Inflow',
            account_credit: `${bankName} Repledge Payable`,
            amount: loanAmount,
            narration: `Batch Import: Repledge Refinance Credit for ${repledgeNo} from ${bankName}`,
            created_at: new Date().toISOString()
          });
        }

        store.repledges.unshift(newRepledge);
        imported.push(newRepledge);
      } catch (rowErr) {
        errors.push({ row: i + 1, error: rowErr.message });
      }
    }

    return res.status(201).json({
      success: true,
      message: `Successfully imported ${imported.length} repledge records.`,
      imported_count: imported.length,
      error_count: errors.length,
      imported,
      errors
    });
  } catch (err) {
    console.error('Batch repledge import error:', err);
    return res.status(500).json({ error: 'Failed to execute batch repledge import: ' + err.message });
  }
});

// DELETE delete/void repledge record
router.delete('/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const index = store.repledges.findIndex(r => r.id === id);
    if (index === -1) {
      return res.status(404).json({ error: 'Repledge record not found' });
    }

    const repledge = store.repledges[index];
    // Restore parent pledge status to active in vault if it was repledged
    const pledge = store.pledges.find(p => p.id === repledge.pledge_id);
    if (pledge && pledge.status === 'repledged') {
      pledge.status = 'active';
      pledge.repledge_id = null;
      pledge.vault_location = 'Vault-A / Shelf-1 (Restored)';
    }

    store.repledges.splice(index, 1);
    res.json({ message: 'Repledge record deleted and packet restored to vault' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete repledge record' });
  }
});

export default router;
