import { Router } from 'express';
import crypto from 'crypto';
import { getStore, persistStore } from '../db.js';
import { getDefaultCompany, getCompanyById, findCompanyLedger } from '../utils/companyUtils.js';
import { resolveSettlementLedger } from '../utils/paymentModes.js';
import { calculatePledgeInterest } from '../../src/utils/interestCalculator.js';

const router = Router();

const SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'MRT Gold-customer-app-secret-2026';

export function getCustomerAppSettings(store) {
  return {
    enabled: true,
    live_gold_rate: true,
    loan_request: true,
    part_jewel_release: true,
    upi_payment: true,
    pledge_print: true,
    notices: true,
    gold_calculator: true,
    due_reminders: true,
    branch_contact: true,
    pdf_share: true,
    offline_cache: true,
    ...(store?.settings?.customer_app || {})
  };
}

function normalizeMobile(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(2, 12);
  return digits.slice(-10);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !String(storedHash).includes(':')) return false;
  const [salt, keyHex] = String(storedHash).split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function signCustomerToken(customer) {
  const payload = {
    sub: customer.id,
    code: customer.customer_code,
    phone: customer.phone,
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000
  };
  const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

function verifyCustomerToken(token) {
  try {
    if (!token || !token.includes('.')) return null;
    const [b64, sig] = token.split('.');
    const expectedSig = crypto.createHmac('sha256', SECRET).update(b64).digest('base64url');
    if (sig !== expectedSig) return null;
    const payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (!payload.sub || (payload.exp && Date.now() > payload.exp)) return null;
    return payload;
  } catch {
    return null;
  }
}

function requireCustomerAuth(req, res, next) {
  const hdr = req.headers.authorization || '';
  const token = hdr.startsWith('Bearer ') ? hdr.slice(7).trim() : '';
  const decoded = verifyCustomerToken(token);
  if (!decoded) {
    return res.status(401).json({ error: 'Customer session expired. Please sign in again.' });
  }
  const store = getStore();
  const customer = (store.customers || []).find((c) => Number(c.id) === Number(decoded.sub));
  if (!customer) {
    return res.status(401).json({ error: 'Customer account not found.' });
  }
  req.customer = customer;
  return next();
}

function safeCustomerProfile(c) {
  return {
    id: c.id,
    customer_code: c.customer_code,
    full_name: c.full_name,
    relative_relation: c.relative_relation || 'S/O',
    relative_name: c.relative_name || '',
    phone: c.phone,
    address: c.address || '',
    city: c.city || 'Chennai',
    photo_url: c.photo_url || '',
    thumb_url: c.thumb_url || '',
    kyc_status: c.kyc_status || 'verified'
  };
}

function enrichLoanForCustomer(pledge, store, targetDateIso = null) {
  const scheme = (store.schemes || []).find((s) => Number(s.id) === Number(pledge.scheme_id)) || store.schemes?.[0];
  const company = getCompanyById(store, pledge.company_id) || getDefaultCompany(store);
  const repayments = (store.repayments || [])
    .filter((r) => Number(r.pledge_id) === Number(pledge.id) && r.status !== 'cancelled' && r.bill_status !== 'cancelled')
    .sort((a, b) => String(b.payment_date || '').localeCompare(String(a.payment_date || '')));

  const calcDate = targetDateIso || new Date().toISOString().split('T')[0];
  const principalBalance = Math.max(0, Number(pledge.current_principal_balance ?? pledge.loan_amount ?? 0));
  const isClosed = pledge.status === 'closed' || pledge.status === 'released';
  let interestDue = 0;
  let daysElapsed = 0;
  let calcNotes = '';

  if (!isClosed && principalBalance > 0) {
    const calc = calculatePledgeInterest({
      principal: principalBalance,
      loanDate: pledge.last_interest_paid_until || pledge.disbursement_date || pledge.loan_date,
      paymentDate: calcDate,
      scheme: scheme || { interest_rate_monthly: pledge.interest_rate_monthly || 1.5, min_days_first_month: 15 },
      pledgeMonthlyRate: pledge.interest_rate_monthly,
      interestMethod: pledge.interest_method || 'post',
      advanceInterestDeducted: Number(pledge.advance_interest_deducted || 0),
      pastInterestPaid: Number(pledge.interest_paid_total || 0)
    });
    interestDue = Math.max(0, Math.round(calc.effectiveInterest ?? calc.calculatedInterest ?? 0));
    daysElapsed = calc.totalDays || 0;
    calcNotes = calc.notes || '';
  }

  const todayIso = new Date().toISOString().split('T')[0];
  const isPastDue = !isClosed && pledge.due_date && pledge.due_date < todayIso;
  const daysOverdue = isPastDue
    ? Math.max(0, Math.floor((Date.now() - new Date(`${pledge.due_date}T00:00:00`).getTime()) / 86400000))
    : 0;
  const dueDaysRemaining = (!isClosed && pledge.due_date && pledge.due_date >= todayIso)
    ? Math.max(0, Math.ceil((new Date(`${pledge.due_date}T00:00:00`).getTime() - Date.now()) / 86400000))
    : 0;

  const hasUnpaidOverdue = !isClosed && (pledge.status === 'overdue' || isPastDue || (daysElapsed >= 30 && interestDue > 0));
  const noticeType = hasUnpaidOverdue ? (daysOverdue >= 30 ? 'auction' : 'interest') : null;

  return {
    id: pledge.id,
    pledge_no: pledge.pledge_no,
    packet_barcode: pledge.packet_barcode || pledge.pledge_no,
    status: pledge.status,
    disbursement_date: pledge.disbursement_date || pledge.loan_date,
    due_date: pledge.due_date,
    due_days_remaining: dueDaysRemaining,
    is_due_soon: !isClosed && dueDaysRemaining > 0 && dueDaysRemaining <= 15,
    vault_location: pledge.vault_location || 'Vault-A',
    purity_karat: pledge.purity_karat || '22K (916)',
    net_weight: Number(pledge.total_net_weight_grams ?? pledge.net_weight ?? 0),
    gross_weight: Number(pledge.total_gross_weight_grams ?? pledge.gross_weight ?? 0),
    stone_weight: Number(pledge.total_stone_weight_grams ?? pledge.stone_weight ?? 0),
    scheme_id: scheme?.id || pledge.scheme_id || 1,
    scheme_name: scheme?.scheme_name || 'Standard Monthly Scheme',
    interest_rate_monthly: Number(scheme?.interest_rate_monthly ?? pledge.interest_rate_monthly ?? 1.5),
    finish_month: Number(scheme?.finish_month ?? 0),
    finish_month_after_int_pct: Number(scheme?.finish_month_after_int_pct ?? scheme?.after_interest_rate_monthly ?? 0),
    interest_method: pledge.interest_method || 'post',
    doc_charges: Number(pledge.doc_charges || 0),
    appraisal_charges: Number(pledge.appraisal_charges || 0),
    advance_interest_deducted: Number(pledge.advance_interest_deducted || 0),
    net_disbursed_amount: Number(pledge.net_disbursed_amount ?? pledge.loan_amount ?? 0),
    ltv_percent: Number(pledge.ltv_percent || 75),
    loan_amount: Number(pledge.loan_amount || 0),
    current_principal_balance: principalBalance,
    interest_due: interestDue,
    settlement_amount: principalBalance + interestDue,
    days_elapsed: daysElapsed,
    calc_notes: calcNotes,
    days_overdue: daysOverdue,
    has_unpaid_overdue: hasUnpaidOverdue,
    notice_type: noticeType,
    item_summary: pledge.item_summary || 'Gold Ornament(s)',
    items: Array.isArray(pledge.items) ? pledge.items : [],
    customer_photo_url: pledge.customer_photo_url || '',
    customer_thumb_url: pledge.customer_thumb_url || '',
    jewel_photo_url: pledge.jewel_photo_url || (Array.isArray(pledge.jewel_photos) ? pledge.jewel_photos[0] : '') || '',
    company_name: company?.company_name || 'MRT Gold Gold Finance',
    company_address: company?.address || store.settings?.address || '',
    company_phone: company?.phone || store.settings?.phone || '',
    company_upi_id: company?.upi_id || store.settings?.upi_id || 'MRT Gold@upi',
    company_qr_url: company?.qr_code_url || store.settings?.qr_code_url || '',
    repayments
  };
}

// GET /api/customer-app/config — Public config & live bullion rates
router.get('/config', (req, res) => {
  const store = getStore();
  const config = getCustomerAppSettings(store);
  const comp = getDefaultCompany(store);
  return res.json({
    config,
    goldRates: store.goldRates || { rate24k: 7850, rate22k: 7200, rate18k: 5890, silverRate10g: 960 },
    companyProfile: {
      company_name: comp?.company_name || store.settings?.company_name || 'MRT Gold Gold Finance',
      phone: comp?.phone || store.settings?.phone || '',
      address: comp?.address || store.settings?.address || '',
      upi_id: comp?.upi_id || store.settings?.upi_id || 'MRT Gold@upi',
      qr_code_url: comp?.qr_code_url || store.settings?.qr_code_url || ''
    }
  });
});

// POST /api/customer-app/auth/setup-password — Create / set customer mobile password
router.post('/auth/setup-password', (req, res) => {
  const store = getStore();
  const config = getCustomerAppSettings(store);
  if (!config.enabled) {
    return res.status(403).json({ error: 'Customer App is currently disabled by branch administrator.' });
  }

  const { phone, password } = req.body || {};
  const cleanPhone = normalizeMobile(phone);
  if (cleanPhone.length !== 10) {
    return res.status(400).json({ error: 'Enter a valid 10-digit registered mobile number.' });
  }
  if (!password || String(password).length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters.' });
  }

  const customer = (store.customers || []).find((c) => normalizeMobile(c.phone) === cleanPhone);
  if (!customer) {
    return res.status(404).json({ error: 'No customer profile found for this mobile number. Please contact branch.' });
  }

  customer.app_password_hash = hashPassword(password);
  persistStore();

  const token = signCustomerToken(customer);
  return res.json({
    success: true,
    message: 'Customer password created & signed in.',
    token,
    customer: safeCustomerProfile(customer)
  });
});

// POST /api/customer-app/auth/login — Customer Mobile + Password Sign In
router.post('/auth/login', (req, res) => {
  const store = getStore();
  const config = getCustomerAppSettings(store);
  if (!config.enabled) {
    return res.status(403).json({ error: 'Customer App is currently disabled by branch administrator.' });
  }

  const { phone, password } = req.body || {};
  const cleanPhone = normalizeMobile(phone);
  if (cleanPhone.length !== 10 || !password) {
    return res.status(400).json({ error: 'Mobile number and password are required.' });
  }

  const customer = (store.customers || []).find((c) => normalizeMobile(c.phone) === cleanPhone);
  if (!customer) {
    return res.status(401).json({ error: 'Mobile number not registered.' });
  }

  if (!customer.app_password_hash) {
    return res.status(400).json({
      needs_password_setup: true,
      error: 'No app password set yet. Tap "Create Password" to set your password.'
    });
  }

  if (!verifyPassword(password, customer.app_password_hash)) {
    return res.status(401).json({ error: 'Incorrect password.' });
  }

  const token = signCustomerToken(customer);
  return res.json({
    success: true,
    token,
    customer: safeCustomerProfile(customer)
  });
});

// GET /api/customer-app/dashboard — Customer summary, loans, notices, requests
router.get('/dashboard', requireCustomerAuth, (req, res) => {
  const store = getStore();
  const config = getCustomerAppSettings(store);
  if (!config.enabled) {
    return res.status(403).json({ error: 'Customer App is currently disabled.' });
  }

  const cust = req.customer;
  const custPledges = (store.pledges || [])
    .filter((p) => Number(p.customer_id) === Number(cust.id) && p.status !== 'cancelled' && p.bill_status !== 'cancelled')
    .map((p) => enrichLoanForCustomer(p, store));

  const totalLoanAmount = custPledges.reduce((s, p) => s + p.loan_amount, 0);
  const totalPaid = custPledges.reduce(
    (s, p) => s + p.repayments.reduce((rs, r) => rs + Number(r.total_paid || r.amount_paid || 0), 0),
    0
  );
  const remainingBalance = custPledges
    .filter((p) => p.status !== 'closed' && p.status !== 'released')
    .reduce((s, p) => s + p.settlement_amount, 0);

  const comp = getDefaultCompany(store);
  const loanRequests = (store.customerLoanRequests || []).filter(
    (rq) => Number(rq.customer_id) === Number(cust.id)
  );

  return res.json({
    config,
    goldRates: store.goldRates || { rate24k: 7850, rate22k: 7200, rate18k: 5890, silverRate10g: 960 },
    companyProfile: {
      company_name: comp?.company_name || store.settings?.company_name || 'MRT Gold Gold Finance',
      phone: comp?.phone || store.settings?.phone || '',
      address: comp?.address || store.settings?.address || '',
      upi_id: comp?.upi_id || store.settings?.upi_id || 'MRT Gold@upi',
      qr_code_url: comp?.qr_code_url || store.settings?.qr_code_url || ''
    },
    customer: safeCustomerProfile(cust),
    summary: {
      totalLoanAmount: Math.round(totalLoanAmount),
      totalPaid: Math.round(totalPaid),
      remainingBalance: Math.round(remainingBalance),
      activeCount: custPledges.filter((p) => p.status !== 'closed' && p.status !== 'released').length,
      closedCount: custPledges.filter((p) => p.status === 'closed' || p.status === 'released').length
    },
    loans: custPledges,
    loan_requests: loanRequests,
    schemes: (store.schemes || []).map((s) => ({
      id: s.id,
      scheme_name: s.scheme_name,
      interest_rate_monthly: Number(s.interest_rate_monthly || 1.5),
      ltv_percent: Number(s.ltv_percent || 75),
      tenure_months: Number(s.tenure_months || 12),
      min_days_first_month: Number(s.min_days_first_month || 15),
      finish_month: Number(s.finish_month || 0),
      finish_month_after_int_pct: Number(s.finish_month_after_int_pct ?? s.after_interest_rate_monthly ?? 0)
    })),
    pledge_print_design: store.settings?.pledge_print_design || {}
  });
});

// GET /api/customer-app/calculate-interest — Exact scheme interest up to selected payment_date
router.get('/calculate-interest', requireCustomerAuth, (req, res) => {
  const store = getStore();
  const { pledge_id, payment_date } = req.query || {};
  const pledge = (store.pledges || []).find(
    (p) => Number(p.id) === Number(pledge_id) && Number(p.customer_id) === Number(req.customer.id)
  );
  if (!pledge) {
    return res.status(404).json({ error: 'Loan packet not found.' });
  }
  const effectiveDate = /^\d{4}-\d{2}-\d{2}$/.test(String(payment_date || '').trim())
    ? String(payment_date).trim()
    : new Date().toISOString().split('T')[0];
  const enriched = enrichLoanForCustomer(pledge, store, effectiveDate);
  return res.json({
    pledge_id: pledge.id,
    payment_date: effectiveDate,
    total_days: enriched.days_elapsed,
    principal_balance: enriched.current_principal_balance,
    interest_due: enriched.interest_due,
    settlement_amount: enriched.settlement_amount,
    notes: enriched.calc_notes
  });
});

// POST /api/customer-app/loan-request — Submit New Loan / Part Jewel Release Request
router.post('/loan-request', requireCustomerAuth, (req, res) => {
  const store = getStore();
  const config = getCustomerAppSettings(store);
  if (!config.enabled || !config.loan_request) {
    return res.status(403).json({ error: 'Loan requests are disabled in Company Settings.' });
  }

  const {
    requested_amount = 0,
    jewel_description = '',
    estimated_weight_grams = 0,
    wants_part_release = false,
    pledge_no = '',
    notes = ''
  } = req.body || {};

  if (!wants_part_release && Number(requested_amount) <= 0) {
    return res.status(400).json({ error: 'Enter requested loan amount or select Part Jewel Release.' });
  }

  if (!Array.isArray(store.customerLoanRequests)) {
    store.customerLoanRequests = [];
  }

  const reqItem = {
    id: Date.now(),
    request_no: `REQ-${String(store.customerLoanRequests.length + 1).padStart(4, '0')}`,
    customer_id: req.customer.id,
    customer_code: req.customer.customer_code,
    customer_name: req.customer.full_name,
    phone: req.customer.phone,
    requested_amount: Math.round(Number(requested_amount) || 0),
    jewel_description: String(jewel_description || '').trim(),
    estimated_weight_grams: Number(estimated_weight_grams) || 0,
    wants_part_release: Boolean(wants_part_release),
    pledge_no: String(pledge_no || '').trim(),
    notes: String(notes || '').trim(),
    status: 'Pending Review',
    created_at: new Date().toISOString()
  };

  store.customerLoanRequests.unshift(reqItem);
  persistStore();

  return res.status(201).json({
    success: true,
    message: 'Request submitted to branch counter.',
    request: reqItem
  });
});

// POST /api/customer-app/pay — Scheme-based Interest / Part / Settlement UPI Payment + Auto Receipt + Full ERP Sync
router.post('/pay', requireCustomerAuth, (req, res) => {
  const store = getStore();
  const config = getCustomerAppSettings(store);
  if (!config.enabled || !config.upi_payment) {
    return res.status(403).json({ error: 'Customer UPI payment is disabled in Company Settings.' });
  }

  const {
    pledge_id,
    payment_type = 'interest_only',
    amount_paid = 0,
    transaction_ref = '',
    payment_date = ''
  } = req.body || {};

  const pledge = (store.pledges || []).find(
    (p) => Number(p.id) === Number(pledge_id) && Number(p.customer_id) === Number(req.customer.id)
  );
  if (!pledge) {
    return res.status(404).json({ error: 'Loan packet not found.' });
  }
  if (pledge.status === 'closed' || pledge.status === 'cancelled' || pledge.status === 'released') {
    return res.status(400).json({ error: 'Loan is already closed.' });
  }

  const amt = Math.round(Number(amount_paid) || 0);
  if (amt <= 0) {
    return res.status(400).json({ error: 'Payment amount must be greater than zero.' });
  }

  const effectiveDate = /^\d{4}-\d{2}-\d{2}$/.test(String(payment_date || '').trim())
    ? String(payment_date).trim()
    : new Date().toISOString().split('T')[0];

  const enriched = enrichLoanForCustomer(pledge, store, effectiveDate);
  let interestPaid = 0;
  let principalPaid = 0;

  if (payment_type === 'interest_only') {
    interestPaid = amt;
  } else if (payment_type === 'full_settlement') {
    interestPaid = Math.min(amt, enriched.interest_due);
    principalPaid = Math.max(0, amt - interestPaid);
    pledge.current_principal_balance = 0;
    pledge.status = 'closed';
    pledge.closed_date = effectiveDate;
    pledge.packet_released_from_vault = 1;
  } else {
    // part_principal
    interestPaid = Math.min(amt, enriched.interest_due);
    principalPaid = Math.max(0, amt - interestPaid);
    pledge.current_principal_balance = Math.max(
      0,
      Number(pledge.current_principal_balance ?? pledge.loan_amount) - principalPaid
    );
    if (pledge.current_principal_balance === 0) {
      pledge.status = 'closed';
      pledge.closed_date = effectiveDate;
      pledge.packet_released_from_vault = 1;
    }
  }

  const remainingPrincipal = Number(pledge.current_principal_balance ?? 0);
  const remainingInterest = Math.max(0, enriched.interest_due - interestPaid);
  const totalRemainingBalance = remainingPrincipal + remainingInterest;

  pledge.accrued_interest = remainingInterest;
  pledge.total_outstanding = totalRemainingBalance;
  pledge.interest_paid_total = Number(pledge.interest_paid_total || 0) + interestPaid;
  pledge.principal_paid_total = Number(pledge.principal_paid_total || 0) + principalPaid;
  pledge.last_payment_date = effectiveDate;
  pledge.last_interest_paid_until = effectiveDate;

  const company = getCompanyById(store, pledge.company_id) || getDefaultCompany(store);
  const cleanRef = String(transaction_ref || `UPI-${Date.now().toString().slice(-6)}`).trim();

  // Sync Company-Scoped Bank/UPI, Interest Yield Income, Principal Advance Ledgers & Branch Balance
  if (Array.isArray(store.ledgers)) {
    const targetBank = resolveSettlementLedger(
      store.ledgers.filter((l) => (Number(l.company_id) || 1) === Number(company.id || 1)),
      'upi'
    ) || resolveSettlementLedger(store.ledgers, 'upi');
    const interestLedger = findCompanyLedger(store.ledgers, company.id, (l) =>
      String(l.name || '').toLowerCase().includes('interest yield')
    );
    const principalLedger = findCompanyLedger(store.ledgers, company.id, (l) =>
      String(l.name || '').toLowerCase().includes('principal advance')
    );
    if (targetBank) targetBank.current_balance = Number(targetBank.current_balance || 0) + amt;
    if (interestLedger && interestPaid > 0) {
      interestLedger.current_balance = Number(interestLedger.current_balance || 0) + interestPaid;
    }
    if (principalLedger && principalPaid > 0) {
      principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) - principalPaid);
    }
  }

  const branchId = Number(pledge.location_id || 1);
  if (store.branchBankBalances) {
    store.branchBankBalances[branchId] = Number(store.branchBankBalances[branchId] || 0) + amt;
  }

  const nextRepId = (store.repayments || []).length > 0
    ? Math.max(...store.repayments.map((r) => Number(r.id) || 0)) + 1
    : 1;
  const receiptNo = `RCPT-APP-${String(nextRepId).padStart(4, '0')}`;

  if (Array.isArray(store.vouchers)) {
    const nextVchId = store.vouchers.length > 0
      ? Math.max(...store.vouchers.map((v) => Number(v.id) || 0)) + 1
      : 1;
    const vchPrefix = String(company?.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
    const year = effectiveDate.slice(0, 4);
    store.vouchers.unshift({
      id: nextVchId,
      voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
      company_id: company?.id || 1,
      company_name: company?.company_name || 'MRT Gold Gold Finance',
      date: effectiveDate,
      type: 'Receipt',
      debit_ledger: 'Indian Bank Current A/c',
      credit_ledger: (interestPaid > 0 && principalPaid > 0)
        ? 'Gold Loan Principal Advance & Gold Loan Interest Yield Income'
        : (interestPaid > 0 ? 'Gold Loan Interest Yield Income' : 'Gold Loan Principal Advance'),
      amount: amt,
      mode: 'UPI',
      ref_no: `${pledge.pledge_no} / ${cleanRef}`,
      party: req.customer.full_name,
      narration: `[Customer App UPI] Repayment ${receiptNo}: Principal ₹${principalPaid} + Interest ₹${interestPaid}`
    });
  }

  const receipt = {
    id: nextRepId,
    receipt_no: receiptNo,
    bill_no: receiptNo,
    pledge_id: pledge.id,
    pledge_no: pledge.pledge_no,
    customer_id: req.customer.id,
    customer_name: req.customer.full_name,
    customer_phone: req.customer.phone || '',
    company_id: company?.id || pledge.company_id || 1,
    company_name: company?.company_name || 'MRT Gold Gold Finance',
    payment_date: effectiveDate,
    payment_type,
    payment_mode: 'upi',
    transaction_ref: cleanRef,
    interest_paid: interestPaid,
    principal_paid: principalPaid,
    penalty_paid: 0,
    discount_amount: 0,
    total_paid: amt,
    amount_paid: amt,
    remaining_principal: remainingPrincipal,
    remaining_interest: remainingInterest,
    remaining_balance: remainingPrincipal,
    total_remaining_balance: totalRemainingBalance,
    bill_status: 'active',
    audit_trail: [],
    created_by: 'Customer App (UPI)',
    remarks: `Customer App UPI Payment (${cleanRef})`,
    source: 'customer_app',
    created_at: new Date().toISOString()
  };

  if (!Array.isArray(store.repayments)) store.repayments = [];
  store.repayments.unshift(receipt);
  persistStore();

  return res.status(201).json({
    success: true,
    message: `Payment of ₹${amt.toLocaleString('en-IN')} recorded & synced.`,
    receipt
  });
});

export default router;
