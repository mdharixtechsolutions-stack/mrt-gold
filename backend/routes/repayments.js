import { Router } from 'express';
import { getStore } from '../db.js';
import { requireCrudPermission } from './auth.js';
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
import { calculatePledgeAccruedInterest } from '../services/calculationService.js';

const router = Router();

function formatAuditTimestamp(dateObj = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(dateObj);
  } catch {
    return dateObj.toLocaleString('en-IN');
  }
}

export function buildBillAuditEntry(req, action, reason, changes = '') {
  const user = req.auth?.user || {};
  const now = new Date();
  return {
    id: `AUD-${now.getTime()}-${Math.floor(Math.random() * 1000)}`,
    action, // 'edited' | 'cancelled'
    reason: String(reason || '').trim(),
    changes: String(changes || '').trim(),
    staff_id: user.id || null,
    staff_code: user.staff_code || 'STF-00',
    staff_name: user.full_name || user.username || 'System Staff',
    staff_role: user.role || 'Staff',
    timestamp: now.toISOString(),
    formatted_time: formatAuditTimestamp(now)
  };
}

function findCashOrBankLedger(ledgers, mode, companyId = null) {
  if (companyId) {
    const cid = Number(companyId);
    const scoped = (Array.isArray(ledgers) ? ledgers : []).filter((l) => (Number(l.company_id) || 1) === cid);
    if (scoped.length > 0) return resolveSettlementLedger(scoped, mode);
  }
  return resolveSettlementLedger(ledgers, mode);
}

// GET all repayments history
router.get('/', (req, res) => {
  try {
    const store = getStore();
    const scoped = filterListByCompany(store.repayments, req, store);
    const list = scoped.map((r) => {
      const comp = getCompanyById(store, r.company_id);
      return {
        ...r,
        company_id: comp.id,
        company_name: r.company_name || comp.company_name,
        bill_status: r.bill_status || 'active',
        audit_trail: Array.isArray(r.audit_trail) ? r.audit_trail : []
      };
    });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve repayment receipts' });
  }
});

// GET unified Bill Reports (Pledge Bills + Interest/Principal Receipts + Renewal & Closure Bills)
router.get('/bills', (req, res) => {
  try {
    const store = getStore();
    const { status, bill_type, billing_category, from_date, to_date, search, customer_id } = req.query || {};
    const customersById = new Map((store.customers || []).map((c) => [Number(c.id), c]));
    const pledgesById = new Map((store.pledges || []).map((p) => [Number(p.id), p]));

    const bills = [];

    const scopedPledges = filterListByCompany(store.pledges, req, store);
    const scopedRepayments = filterListByCompany(store.repayments, req, store);

    // 1. All Pledge Disbursement Bills
    for (const p of scopedPledges) {
      const cust = customersById.get(Number(p.customer_id));
      const comp = getCompanyById(store, p.company_id);
      const auditTrail = Array.isArray(p.audit_trail) ? p.audit_trail : [];
      const billStatus = p.bill_status || (p.status === 'cancelled' ? 'cancelled' : 'active');
      bills.push({
        bill_uid: `pledge-${p.id}`,
        source_type: 'pledge',
        source_id: p.id,
        billing_category: 'pledge',
        flow_direction: 'outflow',
        company_id: comp.id,
        company_name: p.company_name || comp.company_name,
        bill_no: p.pledge_no,
        bill_type: 'pledge_bill',
        bill_type_label: 'Pledge Loan Bill',
        bill_date: p.disbursement_date || String(p.created_at || '').slice(0, 10),
        customer_id: p.customer_id,
        customer_code: cust?.customer_code || `CUST-${1000 + Number(p.customer_id || 0)}`,
        customer_name: cust?.full_name || p.customer_name || 'Customer',
        customer_phone: cust?.phone || p.customer_phone || '',
        pledge_id: p.id,
        pledge_no: p.pledge_no,
        principal_amount: Number(p.loan_amount || 0),
        interest_amount: 0,
        penalty_amount: 0,
        discount_amount: 0,
        processing_fee: Number(p.processing_fee || 0),
        doc_charges: Number(p.doc_charges || 0),
        total_amount: Number(p.loan_amount || 0),
        net_disbursed_amount: Number(p.net_disbursed_amount ?? p.loan_amount ?? 0),
        payment_mode: normalizePaymentMode(p.payment_mode || 'cash'),
        vault_location: p.vault_location || '',
        pledge_status: p.status || 'active',
        bill_status: billStatus,
        remarks: p.notes || p.item_summary || '',
        audit_trail: auditTrail,
        last_audit: auditTrail[0] || null,
        created_at: p.created_at || `${p.disbursement_date}T09:00:00.000Z`
      });

      // 1b. Loan Top-Up Disbursement Bills
      const topups = Array.isArray(p.topup_history) ? p.topup_history : [];
      for (const tu of topups) {
        const tuComp = getCompanyById(store, tu.company_id || p.company_id);
        bills.push({
          bill_uid: `topup-${p.id}-${tu.topup_no || tu.id}`,
          source_type: 'topup',
          source_id: p.id,
          billing_category: 'pledge',
          flow_direction: 'outflow',
          company_id: tuComp.id,
          company_name: tu.company_name || tuComp.company_name,
          bill_no: tu.topup_no || `${p.pledge_no}-TOP`,
          bill_type: 'pledge_bill',
          bill_type_label: 'Loan Top-Up Bill',
          bill_date: tu.topup_date || String(tu.created_at || '').slice(0, 10),
          customer_id: p.customer_id,
          customer_code: cust?.customer_code || `CUST-${1000 + Number(p.customer_id || 0)}`,
          customer_name: cust?.full_name || p.customer_name || 'Customer',
          customer_phone: cust?.phone || p.customer_phone || '',
          pledge_id: p.id,
          pledge_no: p.pledge_no,
          principal_amount: Number(tu.topup_amount || 0),
          interest_amount: 0,
          penalty_amount: 0,
          discount_amount: 0,
          processing_fee: 0,
          doc_charges: 0,
          total_amount: Number(tu.topup_amount || 0),
          net_disbursed_amount: Number(tu.topup_amount || 0),
          payment_mode: normalizePaymentMode(tu.payment_mode || 'cash'),
          transaction_ref: tu.transaction_ref || '',
          vault_location: p.vault_location || '',
          pledge_status: p.status || 'active',
          bill_status: 'active',
          remarks: tu.remarks || 'Jewel Value-Based Loan Top-Up',
          audit_trail: [],
          last_audit: null,
          created_at: tu.created_at || `${tu.topup_date}T12:00:00.000Z`
        });
      }
    }

    // 2. All Collection, Renewal, Part-Release, Margin Call & Loan Closure Receipts
    for (const r of scopedRepayments) {
      const cust = customersById.get(Number(r.customer_id));
      const pl = pledgesById.get(Number(r.pledge_id));
      const comp = getCompanyById(store, r.company_id || pl?.company_id);
      const auditTrail = Array.isArray(r.audit_trail) ? r.audit_trail : [];
      const billStatus = r.bill_status || 'active';

      let billType = 'collection_receipt';
      let billTypeLabel = 'Interest / Principal Receipt';
      if (r.payment_type === 'full_settlement') {
        billType = 'closure_bill';
        billTypeLabel = 'Loan Closure Bill';
      } else if (r.payment_type === 'renewal_settlement') {
        billType = 'renewal_bill';
        billTypeLabel = 'Renewal Settlement Bill';
      } else if (r.payment_type === 'part_release') {
        billType = 'collection_receipt';
        billTypeLabel = 'Part-Release Receipt';
      } else if (r.payment_type === 'margin_call_adjustment') {
        billType = 'collection_receipt';
        billTypeLabel = 'Margin Call Adjustment Receipt';
      } else if (r.payment_type === 'emi_installment') {
        billType = 'collection_receipt';
        billTypeLabel = 'EMI Installment Receipt';
      } else if (r.payment_type === 'principal_only') {
        billType = 'collection_receipt';
        billTypeLabel = 'Part-Principal Receipt';
      } else if (r.payment_type === 'principal_interest' || r.payment_type === 'part_principal') {
        billType = 'collection_receipt';
        billTypeLabel = 'Principal + Interest Receipt';
      } else if (r.payment_type === 'interest_only') {
        billType = 'collection_receipt';
        billTypeLabel = 'Interest Receipt';
      }

      bills.push({
        bill_uid: `repayment-${r.id}`,
        source_type: 'repayment',
        source_id: r.id,
        billing_category: 'pledge',
        flow_direction: 'inflow',
        company_id: comp.id,
        company_name: r.company_name || comp.company_name,
        bill_no: r.receipt_no,
        bill_type: billType,
        bill_type_label: billTypeLabel,
        payment_type: r.payment_type || 'interest_only',
        bill_date: r.payment_date || String(r.created_at || '').slice(0, 10),
        customer_id: r.customer_id,
        customer_code: cust?.customer_code || `CUST-${1000 + Number(r.customer_id || 0)}`,
        customer_name: cust?.full_name || r.customer_name || 'Customer',
        customer_phone: cust?.phone || r.customer_phone || '',
        pledge_id: r.pledge_id,
        pledge_no: r.pledge_no || pl?.pledge_no || '-',
        principal_amount: Number(r.principal_paid || 0),
        interest_amount: Number(r.interest_paid || 0),
        penalty_amount: Number(r.penalty_paid || 0),
        discount_amount: Number(r.discount_amount || 0),
        processing_fee: 0,
        doc_charges: 0,
        total_amount: Number(r.total_paid || 0),
        payment_mode: r.payment_mode || 'cash',
        transaction_ref: r.transaction_ref || '',
        pledge_status: pl?.status || 'active',
        bill_status: billStatus,
        remarks: r.remarks || r.notes || '',
        audit_trail: auditTrail,
        last_audit: auditTrail[0] || null,
        created_at: r.created_at || `${r.payment_date}T12:00:00.000Z`
      });
    }

    // 3. All Repledge Transactions (Associate Bank Initial Inflow, Payments, and Releases)
    const scopedRepledges = filterListByCompany(store.repledges, req, store);
    for (const rep of scopedRepledges) {
      const pl = pledgesById.get(Number(rep.pledge_id));
      const comp = getCompanyById(store, rep.company_id || pl?.company_id);

      // 3a. Initial Repledge Bank Refinance Inflow
      bills.push({
        bill_uid: `repledge-initial-${rep.id}`,
        source_type: 'repledge',
        source_id: rep.id,
        billing_category: 'repledge',
        flow_direction: 'inflow',
        company_id: comp.id,
        company_name: comp.company_name,
        bill_no: rep.repledge_no,
        bill_type: 'repledge_initial',
        bill_type_label: 'Bank Repledge Credit',
        bill_date: rep.repledge_date || String(rep.created_at || '').slice(0, 10),
        customer_id: pl?.customer_id,
        customer_code: pl?.customer_id ? `CUST-${1000 + Number(pl.customer_id)}` : 'BANK',
        customer_name: rep.pledged_in_name || rep.customer_name || 'Staff Authorized',
        customer_phone: '',
        pledge_id: rep.pledge_id,
        pledge_no: rep.pledge_no || '-',
        bank_name: rep.bank_name,
        bank_branch: rep.bank_branch,
        bank_loan_ref_no: rep.bank_loan_ref_no,
        principal_amount: Number(rep.bank_loan_amount || 0),
        interest_amount: 0,
        penalty_amount: 0,
        discount_amount: 0,
        processing_fee: 0,
        doc_charges: 0,
        total_amount: Number(rep.bank_loan_amount || 0),
        total_days: 0,
        payment_mode: normalizePaymentMode(rep.payment_mode || 'bank'),
        transaction_ref: rep.transaction_ref || '',
        pledge_status: rep.status,
        bill_status: 'active',
        remarks: `Bank Repledge Refinance from ${rep.bank_name}`,
        created_at: rep.created_at || `${rep.repledge_date}T10:00:00.000Z`
      });

      // 3b. Payments made to Associate Bank
      const payments = Array.isArray(rep.payment_history) ? rep.payment_history : [];
      for (const pm of payments) {
        const pDate = pm.payment_date || pm.date || String(pm.created_at || '').slice(0, 10);
        bills.push({
          bill_uid: `repledge-pay-${rep.id}-${pm.receipt_no || pm.id || pDate}`,
          source_type: 'repledge',
          source_id: rep.id,
          billing_category: 'repledge',
          flow_direction: 'outflow',
          company_id: comp.id,
          company_name: comp.company_name,
          bill_no: pm.receipt_no || `RPAY-${rep.repledge_no}`,
          bill_type: 'repledge_payment',
          bill_type_label: pm.type === 'interest' ? 'Bank Repledge Interest Bill' : pm.type === 'settled' ? 'Bank Repledge Settlement Bill' : 'Bank Repledge Part-Principal Bill',
          bill_date: pDate,
          customer_id: pl?.customer_id,
          customer_code: pl?.customer_id ? `CUST-${1000 + Number(pl.customer_id)}` : 'BANK',
          customer_name: rep.pledged_in_name || rep.customer_name || 'Staff Authorized',
          customer_phone: '',
          pledge_id: rep.pledge_id,
          pledge_no: rep.pledge_no || '-',
          bank_name: rep.bank_name,
          bank_branch: rep.bank_branch,
          bank_loan_ref_no: rep.bank_loan_ref_no,
          principal_amount: Number(pm.principal_paid || 0),
          interest_amount: Number(pm.interest_paid || (pm.type === 'interest' ? pm.total_amount || pm.amount : 0)),
          penalty_amount: 0,
          discount_amount: 0,
          processing_fee: 0,
          doc_charges: 0,
          total_amount: Number(pm.total_amount || pm.amount || 0),
          total_days: Number(pm.total_days || pm.days_elapsed || 0),
          payment_mode: normalizePaymentMode(pm.payment_mode || 'bank'),
          transaction_ref: pm.transaction_ref || '',
          pledge_status: rep.status,
          bill_status: 'active',
          remarks: pm.remarks || `Repledge payment to ${rep.bank_name} by ${pm.handled_by || 'Staff'}`,
          created_at: pm.created_at || `${pDate}T12:00:00.000Z`
        });
      }

      // 3c. Release from Bank
      if (rep.status === 'released' && rep.release_date) {
        bills.push({
          bill_uid: `repledge-rel-${rep.id}`,
          source_type: 'repledge',
          source_id: rep.id,
          billing_category: 'repledge',
          flow_direction: 'outflow',
          company_id: comp.id,
          company_name: comp.company_name,
          bill_no: rep.release_receipt_no || `REL-${rep.repledge_no}`,
          bill_type: 'repledge_release',
          bill_type_label: 'Bank Release & Gatepass Bill',
          bill_date: rep.release_date,
          customer_id: pl?.customer_id,
          customer_code: pl?.customer_id ? `CUST-${1000 + Number(pl.customer_id)}` : 'BANK',
          customer_name: rep.pledged_in_name || rep.customer_name || 'Staff Authorized',
          customer_phone: '',
          pledge_id: rep.pledge_id,
          pledge_no: rep.pledge_no || '-',
          bank_name: rep.bank_name,
          bank_branch: rep.bank_branch,
          bank_loan_ref_no: rep.bank_loan_ref_no,
          principal_amount: Number(rep.release_principal_paid || 0),
          interest_amount: Number(rep.bank_interest_paid || 0),
          penalty_amount: 0,
          discount_amount: 0,
          processing_fee: 0,
          doc_charges: 0,
          total_amount: Number(rep.total_release_amount || (Number(rep.release_principal_paid || 0) + Number(rep.bank_interest_paid || 0)) || rep.bank_interest_paid || 0),
          total_days: Number(rep.total_days_in_bank || rep.total_days || 0),
          payment_mode: normalizePaymentMode(rep.release_payment_mode || 'bank'),
          transaction_ref: rep.release_transaction_ref || '',
          pledge_status: 'released',
          bill_status: 'active',
          remarks: rep.notes || `Packet retrieved from ${rep.bank_name} by ${rep.handled_by || 'Staff'}`,
          created_at: rep.released_at || `${rep.release_date}T15:00:00.000Z`
        });
      }
    }

    // Sort newest first
    bills.sort((a, b) => new Date(b.created_at || b.bill_date).getTime() - new Date(a.created_at || a.bill_date).getTime());

    // Optional server-side filtering
    let filtered = bills;
    if (customer_id) {
      filtered = filtered.filter((b) => Number(b.customer_id) === Number(customer_id));
    }
    if (status && status !== 'all') {
      filtered = filtered.filter((b) => b.bill_status === String(status).toLowerCase());
    }
    if (billing_category && billing_category !== 'all') {
      filtered = filtered.filter((b) => b.billing_category === String(billing_category).toLowerCase());
    }
    if (bill_type && bill_type !== 'all') {
      filtered = filtered.filter((b) => b.bill_type === String(bill_type).toLowerCase());
    }
    if (from_date) {
      filtered = filtered.filter((b) => !b.bill_date || b.bill_date >= String(from_date));
    }
    if (to_date) {
      filtered = filtered.filter((b) => !b.bill_date || b.bill_date <= String(to_date));
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      filtered = filtered.filter((b) =>
        String(b.bill_no || '').toLowerCase().includes(q) ||
        String(b.pledge_no || '').toLowerCase().includes(q) ||
        String(b.customer_code || '').toLowerCase().includes(q) ||
        String(b.customer_name || '').toLowerCase().includes(q) ||
        String(b.customer_phone || '').toLowerCase().includes(q) ||
        String(b.bank_name || '').toLowerCase().includes(q) ||
        String(b.bank_loan_ref_no || '').toLowerCase().includes(q)
      );
    }

    res.json({
      bills: filtered,
      summary: {
        total_count: filtered.length,
        active_count: filtered.filter((b) => b.bill_status === 'active').length,
        edited_count: filtered.filter((b) => b.bill_status === 'edited').length,
        cancelled_count: filtered.filter((b) => b.bill_status === 'cancelled').length,
        active_total_amount: filtered
          .filter((b) => b.bill_status !== 'cancelled')
          .reduce((s, b) => s + Number(b.total_amount || 0), 0),
        cancelled_total_amount: filtered
          .filter((b) => b.bill_status === 'cancelled')
          .reduce((s, b) => s + Number(b.total_amount || 0), 0)
      }
    });
  } catch (err) {
    console.error('Bill reports error:', err);
    res.status(500).json({ error: 'Failed to compile Bill Reports' });
  }
});

// POST calculate accrued interest & payoff quote for a pledge
router.post('/calculate', (req, res) => {
  try {
    const { pledge_id, as_of_date, calculation_date, payment_date } = req.body;
    const store = getStore();
    const pledge = store.pledges.find(p => p.id === Number(pledge_id));

    if (!pledge) {
      return res.status(404).json({ error: 'Pledge packet not found' });
    }

    const customer = store.customers.find(c => c.id === pledge.customer_id);
    const scheme = store.schemes.find(s => s.id === pledge.scheme_id) || store.schemes[0];

    const todayIso = new Date().toISOString().split('T')[0];
    const effectiveDateStr = String(payment_date || as_of_date || calculation_date || todayIso).trim();

    const loanDateStr = pledge.loan_date || pledge.disbursement_date || todayIso;
    const disDate = new Date(loanDateStr);
    const calcDate = new Date(effectiveDateStr);
    const dueDate = new Date(pledge.due_date || loanDateStr);

    // Compute exact calendar days difference using UTC to avoid DST/tz skew
    const utcLoan = Date.UTC(disDate.getFullYear(), disDate.getMonth(), disDate.getDate());
    const utcCalc = Date.UTC(calcDate.getFullYear(), calcDate.getMonth(), calcDate.getDate());
    const utcDue = Date.UTC(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());

    const diffMs = Math.max(0, utcCalc - utcLoan);
    const daysElapsed = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));

    // Check overdue
    const isOverdue = utcCalc > utcDue;
    const overdueDays = isOverdue ? Math.floor((utcCalc - utcDue) / (1000 * 60 * 60 * 24)) : 0;

    const principal = Number(pledge.current_principal_balance);
    const activePastRepayments = (store.repayments || []).filter(
      (r) => (Number(r.pledge_id) === Number(pledge.id) || r.pledge_no === pledge.pledge_no) && r.bill_status !== 'cancelled'
    );
    const resetDateStr = pledge.interest_reset_date || pledge.last_interest_paid_until || null;
    const isResetActive = Boolean(resetDateStr && resetDateStr >= loanDateStr);
    const effectiveInterestStartDate = isResetActive ? resetDateStr : loanDateStr;
    const pastInterestPaid = (isResetActive
      ? activePastRepayments.filter((r) =>
          pledge.interest_reset_at && r.created_at
            ? r.created_at > pledge.interest_reset_at
            : String(r.payment_date || '') > resetDateStr
        )
      : activePastRepayments
    ).reduce((s, r) => s + Number(r.interest_paid || 0), 0);

    const calcResult = calculatePledgeAccruedInterest({
      principal,
      loanDate: effectiveInterestStartDate,
      paymentDate: effectiveDateStr,
      pledgeMonthlyRate: pledge.interest_rate_monthly,
      scheme: scheme || {},
      interestMethod: isResetActive ? 'post' : (pledge.interest_method || 'post'),
      advanceInterestDeducted: isResetActive ? 0 : Number(pledge.advance_interest_deducted || 0),
      pastInterestPaid
    });

    const effectiveAccruedInterest = calcResult.calculatedInterest;
    const calculationNotes = calcResult.calculationNotes;

    // Overdue penalty
    let penalty = 0;
    if (overdueDays > 0 && scheme) {
      const penaltyRateDaily = (Number(scheme.overdue_penalty_rate || 0) / 100) / 30;
      penalty = Math.round(principal * penaltyRateDaily * overdueDays);
    }

    const totalPayoff = principal + effectiveAccruedInterest + penalty;
    const emiSchedule = Array.isArray(pledge.emi_schedule) ? pledge.emi_schedule : [];
    const nextPendingEmi = emiSchedule.find((row) => row.status !== 'paid') || null;

    res.json({
      pledge_id: pledge.id,
      pledge_no: pledge.pledge_no,
      customer_name: customer?.full_name,
      customer_phone: customer?.phone,
      loan_date: loanDateStr,
      disbursement_date: pledge.disbursement_date || loanDateStr,
      current_date: todayIso,
      calculation_date: effectiveDateStr,
      payment_date: effectiveDateStr,
      due_date: pledge.due_date,
      total_days: daysElapsed,
      days_elapsed: daysElapsed,
      is_overdue: isOverdue,
      overdue_days: overdueDays,
      current_principal: principal,
      accrued_interest: effectiveAccruedInterest,
      calculated_interest: effectiveAccruedInterest,
      pre_finish_interest: calcResult.preFinishInterest,
      post_finish_interest: calcResult.postFinishInterest,
      post_finish_applied: calcResult.postFinishApplied,
      finish_month: calcResult.finishMonth,
      after_int_pct: calcResult.afterIntPct,
      effective_monthly_rate: calcResult.effectiveMonthlyRate,
      penalty_amount: penalty,
      total_payoff_amount: totalPayoff,
      calculation_notes: calculationNotes,
      monthly_rate: pledge.interest_rate_monthly,
      scheme_name: scheme?.scheme_name || 'Standard Monthly',
      vault_status: pledge.status,
      interest_method: pledge.interest_method === 'pre' ? 'pre' : 'post',
      advance_interest_deducted: Number(pledge.advance_interest_deducted || 0),
      loan_repayment_type: pledge.loan_repayment_type === 'emi' ? 'emi' : 'interest',
      emi_amount: Number(pledge.emi_amount || 0),
      emi_tenure_months: Number(pledge.emi_tenure_months || 0),
      emi_schedule: emiSchedule,
      next_pending_emi: nextPendingEmi
    });
  } catch (err) {
    console.error('Repayment calculation error:', err);
    res.status(500).json({ error: 'Failed to calculate repayment quote' });
  }
});

// POST process repayment & release
router.post('/', requireCrudPermission(['pledge', 'action_list', 'bill_reports', 'customer'], 'create'), (req, res) => {
  try {
    const {
      pledge_id,
      company_id = null,
      payment_date = null,
      payment_type, // 'interest_only', 'part_principal', 'full_settlement'
      principal_paid = 0,
      interest_paid = 0,
      penalty_paid = 0,
      discount_amount = 0,
      payment_mode = 'cash',
      transaction_ref = '',
      release_packet = false,
      gold_delivered_to = '',
      release_signature_url = '',
      release_checklist = null,
      remarks = ''
    } = req.body;

    const store = getStore();
    const pledge = store.pledges.find(p => p.id === Number(pledge_id));

    if (!pledge) {
      return res.status(404).json({ error: 'Pledge packet not found' });
    }

    const resolvedCompany = resolveEntryCompany(req, store, company_id ?? pledge.company_id);
    if (resolvedCompany.error) {
      return res.status(resolvedCompany.status || 403).json({ error: resolvedCompany.error });
    }
    const company = resolvedCompany.company;

    if (pledge.status === 'closed' || pledge.status === 'cancelled') {
      return res.status(400).json({ error: 'This pawn loan is already closed or cancelled' });
    }

    if (pledge.status === 'repledged' && (payment_type === 'full_settlement' || release_packet)) {
      return res.status(400).json({
        error: 'Packet is currently repledged in a bank. Please release the packet from the bank under the Repledge module first before handing over to the customer.'
      });
    }

    const customer = store.customers.find(c => c.id === pledge.customer_id);

    const prinPaid = Number(principal_paid) || 0;
    const intPaid = Number(interest_paid) || 0;
    const penPaid = Number(penalty_paid) || 0;
    const disc = Number(discount_amount) || 0;
    const totalPaid = (prinPaid + intPaid + penPaid) - disc;

    const activePastRepayments = (store.repayments || []).filter(
      (r) => (Number(r.pledge_id) === Number(pledge.id) || r.pledge_no === pledge.pledge_no) && r.bill_status !== 'cancelled'
    );
    const pastInterestPaid = activePastRepayments.reduce((s, r) => s + Number(r.interest_paid || 0), 0);

    const schemeForCalc = (store.schemes || []).find((s) => s.id === pledge.scheme_id) || store.schemes?.[0] || {};
    const calcFallback = calculatePledgeAccruedInterest({
      principal: Number(pledge.current_principal_balance || pledge.loan_amount || 0),
      loanDate: pledge.loan_date || pledge.disbursement_date || new Date().toISOString().split('T')[0],
      paymentDate: payment_date || new Date().toISOString().split('T')[0],
      pledgeMonthlyRate: pledge.interest_rate_monthly,
      scheme: schemeForCalc,
      interestMethod: pledge.interest_method || 'post',
      advanceInterestDeducted: Number(pledge.advance_interest_deducted || 0),
      pastInterestPaid
    });

    let currentInt = 0;
    if (pledge.accrued_interest !== undefined && pledge.accrued_interest !== null) {
      currentInt = Math.max(0, Number(pledge.accrued_interest));
    } else {
      currentInt = calcFallback.calculatedInterest;
    }

    const currentPrin = Number(pledge.current_principal_balance);
    const newPrincipalBalance = Math.max(0, currentPrin - prinPaid);
    const newInterestBalance = Math.max(0, currentInt - intPaid);

    const isFullyClosed = payment_type === 'full_settlement' || (newPrincipalBalance <= 0 && newInterestBalance <= 0);
    const remainingPrincipal = isFullyClosed ? 0 : newPrincipalBalance;
    const remainingInterest = isFullyClosed ? 0 : newInterestBalance;
    const totalRemainingBalance = remainingPrincipal + remainingInterest;

    const nextId = store.repayments.length > 0 ? Math.max(...store.repayments.map(r => r.id)) + 1 : 1;
    const companyRcpCount = store.repayments.filter((r) => (Number(r.company_id) || 1) === company.id).length + 1;
    const rcpPrefix = String(company.receipt_prefix || store.settings?.prefix_settings?.receipt_prefix || 'RCP').trim().toUpperCase();
    const year = new Date().getFullYear();
    const receipt_no = `${rcpPrefix}-${year}-${String(companyRcpCount).padStart(4, '0')}`;
    const today = new Date().toISOString().split('T')[0];
    const effectivePaymentDate = (payment_date && typeof payment_date === 'string' && payment_date.trim())
      ? payment_date.trim()
      : today;

    // Sync Company-Scoped Cash/Bank/UPI/Card & Income/Principal ledgers and auto-post Receipt voucher
    const cleanMode = normalizePaymentMode(payment_mode);
    const isCashMode = isCashPaymentMode(cleanMode);
    const targetCashOrBank = findCashOrBankLedger(store.ledgers, cleanMode, company.id);
    const interestLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('interest yield'));
    const principalLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
    if (targetCashOrBank) targetCashOrBank.current_balance = Number(targetCashOrBank.current_balance || 0) + totalPaid;
    if (interestLedger && intPaid > 0) interestLedger.current_balance = Number(interestLedger.current_balance || 0) + intPaid;
    if (principalLedger && prinPaid > 0) principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) - prinPaid);

    const branchId = Number(pledge.location_id || 1);
    if (totalPaid > 0) {
      if (isCashMode && store.branchCashBalances) {
        store.branchCashBalances[branchId] = Number(store.branchCashBalances[branchId] || 0) + totalPaid;
      } else if (!isCashMode && store.branchBankBalances) {
        store.branchBankBalances[branchId] = Number(store.branchBankBalances[branchId] || 0) + totalPaid;
      }
    }

    if (Array.isArray(store.vouchers) && totalPaid > 0) {
      const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
      const vchPrefix = String(company.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      store.vouchers.unshift({
        id: nextVchId,
        voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
        company_id: company.id,
        company_name: company.company_name,
        date: effectivePaymentDate,
        type: 'Receipt',
        debit_ledger: targetCashOrBank?.name || (isCashMode ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
        credit_ledger: (intPaid > 0 && prinPaid > 0)
          ? `${principalLedger?.name || 'Gold Loan Principal Advance'} & ${interestLedger?.name || 'Gold Loan Interest Yield Income'}`
          : (intPaid > 0 ? (interestLedger?.name || 'Gold Loan Interest Yield Income') : (principalLedger?.name || 'Gold Loan Principal Advance')),
        amount: totalPaid,
        mode: formatPaymentModeLabel(cleanMode),
        ref_no: transaction_ref ? `${pledge.pledge_no} / ${transaction_ref}` : pledge.pledge_no,
        party: customer?.full_name || 'Customer',
        narration: `[${company.short_code || company.company_name}] Repayment ${receipt_no} via ${formatPaymentModeLabel(cleanMode)}: Principal ₹${prinPaid} + Interest ₹${intPaid}`
      });
    }

    const previousVaultLocation = pledge.vault_location;

    const repaymentRecord = {
      id: nextId,
      receipt_no,
      company_id: company.id,
      company_name: company.company_name,
      pledge_id: pledge.id,
      pledge_no: pledge.pledge_no,
      customer_id: pledge.customer_id,
      customer_name: customer?.full_name || 'Customer',
      customer_phone: customer?.phone || '',
      payment_date: effectivePaymentDate,
      payment_type,
      principal_paid: prinPaid,
      interest_paid: intPaid,
      penalty_paid: penPaid,
      discount_amount: disc,
      total_paid: totalPaid,
      payment_mode: cleanMode,
      transaction_ref,
      remaining_principal: remainingPrincipal,
      remaining_interest: remainingInterest,
      total_remaining_balance: totalRemainingBalance,
      packet_released_from_vault: isFullyClosed ? 1 : 0,
      previous_vault_location: previousVaultLocation,
      gold_delivered_to: isFullyClosed ? (gold_delivered_to || customer?.full_name) : null,
      release_signature_url: typeof release_signature_url === 'string' ? release_signature_url : '',
      release_checklist: release_checklist && typeof release_checklist === 'object' ? release_checklist : null,
      remarks: remarks || (isFullyClosed ? 'Loan closed and gold packet handed over to borrower' : payment_type === 'emi_installment' ? 'EMI installment settled' : payment_type === 'principal_only' ? 'Part-Principal installment paid' : payment_type === 'interest_only' ? 'Interest installment paid' : 'Partial/Interest installment paid'),
      bill_status: 'active',
      audit_trail: [],
      created_by: req.auth?.user?.full_name || 'Staff',
      created_at: new Date().toISOString()
    };

    store.repayments.unshift(repaymentRecord);

    // Update pledge state & mark EMI schedule installment(s) if applicable
    pledge.current_principal_balance = remainingPrincipal;
    pledge.accrued_interest = remainingInterest;
    pledge.total_outstanding = totalRemainingBalance;
    if (pledge.loan_repayment_type === 'emi' && Array.isArray(pledge.emi_schedule)) {
      if (isFullyClosed) {
        pledge.emi_schedule.forEach((row) => {
          if (row.status !== 'paid') {
            row.status = 'paid';
            row.paid_date = today;
            row.receipt_no = receipt_no;
            row.paid_amount = Number(row.emi_amount || row.total || 0);
          }
        });
      } else if (payment_type === 'emi_installment') {
        const nextRow = pledge.emi_schedule.find((row) => row.status !== 'paid');
        if (nextRow) {
          nextRow.status = 'paid';
          nextRow.paid_date = today;
          nextRow.receipt_no = receipt_no;
          nextRow.paid_amount = totalPaid;
          nextRow.principal_paid = prinPaid;
          nextRow.interest_paid = intPaid;
        }
      }
    }

    if (isFullyClosed) {
      pledge.status = 'closed';
      pledge.closed_at = new Date().toISOString();
      pledge.vault_location = 'Released to Borrower';
      if (release_signature_url) pledge.release_signature_url = release_signature_url;
      if (release_checklist) pledge.release_checklist = release_checklist;
    }

    res.status(201).json({
      message: isFullyClosed
        ? 'Loan closed and gold packet released from vault successfully'
        : 'Payment recorded successfully',
      receipt: repaymentRecord,
      pledge
    });
  } catch (err) {
    console.error('Process repayment error:', err);
    res.status(500).json({ error: 'Failed to process payment' });
  }
});

// PUT /api/repayments/:id — Edit receipt / bill with mandatory reason, real-time ledger & balance sync, and user audit trail
router.put('/:id', requireCrudPermission(['bill_reports', 'pledge', 'customer'], 'edit'), (req, res) => {
  try {
    const id = Number(req.params.id);
    const store = getStore();
    const receipt = (store.repayments || []).find((r) => Number(r.id) === id);

    if (!receipt) {
      return res.status(404).json({ error: 'Receipt / bill not found.' });
    }
    if (receipt.bill_status === 'cancelled') {
      return res.status(400).json({ error: 'Cancelled receipts cannot be edited.' });
    }

    const {
      principal_paid,
      interest_paid,
      penalty_paid,
      discount_amount,
      payment_mode,
      transaction_ref,
      remarks,
      reason
    } = req.body || {};

    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      return res.status(400).json({ error: 'Please provide a clear edit reason (at least 3 characters) for the audit trail.' });
    }

    const oldPrin = Number(receipt.principal_paid || 0);
    const oldInt = Number(receipt.interest_paid || 0);
    const oldPen = Number(receipt.penalty_paid || 0);
    const oldDisc = Number(receipt.discount_amount || 0);
    const oldTotal = Number(receipt.total_paid || 0);
    const oldMode = String(receipt.payment_mode || 'cash').toLowerCase();

    const newPrin = principal_paid !== undefined ? Math.max(0, Number(principal_paid) || 0) : oldPrin;
    const newInt = interest_paid !== undefined ? Math.max(0, Number(interest_paid) || 0) : oldInt;
    const newPen = penalty_paid !== undefined ? Math.max(0, Number(penalty_paid) || 0) : oldPen;
    const newDisc = discount_amount !== undefined ? Math.max(0, Number(discount_amount) || 0) : oldDisc;
    const newMode = payment_mode !== undefined ? String(payment_mode || 'cash').toLowerCase() : oldMode;
    const newTotal = Math.max(0, newPrin + newInt + newPen - newDisc);

    if (newTotal <= 0) {
      return res.status(400).json({ error: 'Updated total receipt amount must be greater than zero.' });
    }

    const deltaPrin = newPrin - oldPrin;
    const deltaInt = newInt - oldInt;
    const deltaTotal = newTotal - oldTotal;

    // 1. Sync Company-Scoped Accounts Ledgers
    const editComp = getCompanyById(store, receipt.company_id);
    const oldLedger = findCashOrBankLedger(store.ledgers, oldMode, editComp.id);
    const newLedger = findCashOrBankLedger(store.ledgers, newMode, editComp.id);
    const interestLedger = findCompanyLedger(store.ledgers, editComp.id, (l) => String(l.name || '').toLowerCase().includes('interest yield'));
    const principalLedger = findCompanyLedger(store.ledgers, editComp.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));

    if (oldLedger && newLedger && oldLedger.id === newLedger.id) {
      oldLedger.current_balance = Number(oldLedger.current_balance || 0) + deltaTotal;
    } else {
      if (oldLedger) oldLedger.current_balance = Number(oldLedger.current_balance || 0) - oldTotal;
      if (newLedger) newLedger.current_balance = Number(newLedger.current_balance || 0) + newTotal;
    }

    if (interestLedger && deltaInt !== 0) {
      interestLedger.current_balance = Math.max(0, Number(interestLedger.current_balance || 0) + deltaInt);
    }
    if (principalLedger && deltaPrin !== 0) {
      principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) - deltaPrin);
    }

    // 2. Sync Pledge Balance
    const pledge = (store.pledges || []).find((p) => Number(p.id) === Number(receipt.pledge_id));
    if (pledge && deltaPrin !== 0) {
      const updatedBal = Math.max(0, Number(pledge.current_principal_balance || 0) - deltaPrin);
      pledge.current_principal_balance = updatedBal;
      if (updatedBal > 0 && pledge.status === 'closed') {
        pledge.status = 'active';
        pledge.closed_at = null;
        if (receipt.previous_vault_location) pledge.vault_location = receipt.previous_vault_location;
      } else if (updatedBal <= 0 && pledge.status === 'active') {
        pledge.status = 'closed';
        pledge.closed_at = new Date().toISOString();
      }
      receipt.remaining_principal = updatedBal;
    }

    // 3. Record adjustment voucher if net amount or payment mode changed
    if (Array.isArray(store.vouchers) && (deltaTotal !== 0 || oldMode !== newMode)) {
      const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
      const vchPrefix = String(editComp.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      const today = new Date().toISOString().split('T')[0];
      const year = new Date().getFullYear();
      store.vouchers.unshift({
        id: nextVchId,
        voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
        company_id: editComp.id,
        company_name: editComp.company_name,
        date: today,
        type: deltaTotal >= 0 ? 'Journal' : 'Payment',
        debit_ledger: newLedger?.name || 'Cash in Hand (Safe Vault)',
        credit_ledger: interestLedger?.name || 'Gold Loan Interest Yield Income',
        amount: Math.abs(deltaTotal || newTotal),
        mode: formatPaymentModeLabel(newMode),
        ref_no: receipt.receipt_no,
        party: receipt.customer_name || 'Customer',
        narration: `Bill Edit Adjustment (${receipt.receipt_no}): ₹${oldTotal} -> ₹${newTotal} | Reason: ${cleanReason} (By ${req.auth?.user?.full_name || 'Staff'})`
      });
    }

    // 4. Build change summary & append audit entry
    const changeNotes = [];
    if (oldTotal !== newTotal) changeNotes.push(`Total ₹${oldTotal.toLocaleString('en-IN')} → ₹${newTotal.toLocaleString('en-IN')}`);
    if (oldPrin !== newPrin) changeNotes.push(`Principal ₹${oldPrin.toLocaleString('en-IN')} → ₹${newPrin.toLocaleString('en-IN')}`);
    if (oldInt !== newInt) changeNotes.push(`Interest ₹${oldInt.toLocaleString('en-IN')} → ₹${newInt.toLocaleString('en-IN')}`);
    if (oldPen !== newPen) changeNotes.push(`Penalty ₹${oldPen.toLocaleString('en-IN')} → ₹${newPen.toLocaleString('en-IN')}`);
    if (oldMode !== newMode) changeNotes.push(`Mode ${oldMode.toUpperCase()} → ${newMode.toUpperCase()}`);
    if (changeNotes.length === 0) changeNotes.push('Updated receipt details / remarks');

    const auditEntry = buildBillAuditEntry(req, 'edited', cleanReason, changeNotes.join(' · '));

    receipt.principal_paid = newPrin;
    receipt.interest_paid = newInt;
    receipt.penalty_paid = newPen;
    receipt.discount_amount = newDisc;
    receipt.total_paid = newTotal;
    receipt.payment_mode = newMode;
    if (transaction_ref !== undefined) receipt.transaction_ref = String(transaction_ref).trim();
    if (remarks !== undefined) receipt.remarks = String(remarks).trim();
    receipt.bill_status = 'edited';
    receipt.last_edited_by = auditEntry.staff_name;
    receipt.last_edited_at = auditEntry.timestamp;
    if (!Array.isArray(receipt.audit_trail)) receipt.audit_trail = [];
    receipt.audit_trail.unshift(auditEntry);

    return res.json({
      message: `Receipt ${receipt.receipt_no} updated and audit logged by ${auditEntry.staff_name}.`,
      receipt,
      audit_entry: auditEntry
    });
  } catch (err) {
    console.error('Edit repayment error:', err);
    return res.status(500).json({ error: 'Failed to update receipt.' });
  }
});

// POST /api/repayments/:id/cancel — Cancel receipt / bill with mandatory reason, full ledger & pledge reversal, and user audit trail
router.post('/:id/cancel', requireCrudPermission(['bill_reports', 'pledge', 'customer'], 'delete'), (req, res) => {
  try {
    const id = Number(req.params.id);
    const store = getStore();
    const receipt = (store.repayments || []).find((r) => Number(r.id) === id);

    if (!receipt) {
      return res.status(404).json({ error: 'Receipt / bill not found.' });
    }
    if (receipt.bill_status === 'cancelled') {
      return res.status(400).json({ error: 'This receipt is already cancelled.' });
    }

    const { reason } = req.body || {};
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      return res.status(400).json({ error: 'Please provide a mandatory cancellation reason (at least 3 characters).' });
    }

    const prinPaid = Number(receipt.principal_paid || 0);
    const intPaid = Number(receipt.interest_paid || 0);
    const totalPaid = Number(receipt.total_paid || 0);
    const mode = normalizePaymentMode(receipt.payment_mode || 'cash');
    const isCashMode = isCashPaymentMode(mode);

    // 1. Reverse Company-Scoped Accounts Ledgers
    const cancelComp = getCompanyById(store, receipt.company_id);
    const targetLedger = findCashOrBankLedger(store.ledgers, mode, cancelComp.id);
    const interestLedger = findCompanyLedger(store.ledgers, cancelComp.id, (l) => String(l.name || '').toLowerCase().includes('interest yield'));
    const principalLedger = findCompanyLedger(store.ledgers, cancelComp.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));

    if (targetLedger && totalPaid > 0) {
      targetLedger.current_balance = Number(targetLedger.current_balance || 0) - totalPaid;
    }
    if (interestLedger && intPaid > 0) {
      interestLedger.current_balance = Math.max(0, Number(interestLedger.current_balance || 0) - intPaid);
    }
    if (principalLedger && prinPaid > 0) {
      principalLedger.current_balance = Number(principalLedger.current_balance || 0) + prinPaid;
    }

    // 2. Restore Pledge Principal Balance, branch cash/bank balances, EMI schedule & reopen if previously closed
    const pledge = (store.pledges || []).find((p) => Number(p.id) === Number(receipt.pledge_id));
    const branchId = Number(pledge?.location_id || 1);
    if (totalPaid > 0) {
      if (isCashMode && store.branchCashBalances) {
        store.branchCashBalances[branchId] = Number(store.branchCashBalances[branchId] || 0) - totalPaid;
      } else if (!isCashMode && store.branchBankBalances) {
        store.branchBankBalances[branchId] = Number(store.branchBankBalances[branchId] || 0) - totalPaid;
      }
    }

    if (pledge) {
      if (prinPaid > 0) {
        pledge.current_principal_balance = Number(pledge.current_principal_balance || 0) + prinPaid;
      }
      pledge.total_outstanding = Number(pledge.current_principal_balance || 0) + Number(pledge.accrued_interest || 0);
      if (pledge.loan_repayment_type === 'emi' && Array.isArray(pledge.emi_schedule)) {
        pledge.emi_schedule.forEach((row) => {
          if (row.receipt_no === receipt.receipt_no) {
            row.status = 'pending';
            row.paid_date = null;
            row.receipt_no = null;
            row.paid_amount = 0;
            row.principal_paid = 0;
            row.interest_paid = 0;
          }
        });
      }
      if (pledge.status === 'closed' && (receipt.payment_type === 'full_settlement' || Number(receipt.packet_released_from_vault) === 1 || prinPaid > 0)) {
        pledge.status = 'active';
        pledge.closed_at = null;
        pledge.vault_location = receipt.previous_vault_location || 'Vault-A / Shelf-1';
      }
    }

    // 3. Post Reversal Voucher in Accounts
    if (Array.isArray(store.vouchers) && totalPaid > 0) {
      const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
      const vchPrefix = String(cancelComp.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      const today = new Date().toISOString().split('T')[0];
      const year = new Date().getFullYear();
      store.vouchers.unshift({
        id: nextVchId,
        voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
        company_id: cancelComp.id,
        company_name: cancelComp.company_name,
        date: today,
        type: 'Payment',
        debit_ledger: intPaid >= prinPaid ? (interestLedger?.name || 'Gold Loan Interest Yield Income') : (principalLedger?.name || 'Gold Loan Principal Advance'),
        credit_ledger: targetLedger?.name || (isCashMode ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
        amount: totalPaid,
        mode: formatPaymentModeLabel(mode),
        ref_no: receipt.receipt_no,
        party: receipt.customer_name || 'Customer',
        narration: `Receipt CANCELLED (${receipt.receipt_no}): Reversed ₹${totalPaid} | Reason: ${cleanReason} (By ${req.auth?.user?.full_name || 'Staff'})`
      });
    }

    const auditEntry = buildBillAuditEntry(
      req,
      'cancelled',
      cleanReason,
      `Reversed ₹${totalPaid.toLocaleString('en-IN')} (Principal ₹${prinPaid.toLocaleString('en-IN')}, Interest ₹${intPaid.toLocaleString('en-IN')})`
    );

    receipt.bill_status = 'cancelled';
    receipt.cancelled_by = auditEntry.staff_name;
    receipt.cancelled_at = auditEntry.timestamp;
    receipt.cancel_reason = cleanReason;
    if (!Array.isArray(receipt.audit_trail)) receipt.audit_trail = [];
    receipt.audit_trail.unshift(auditEntry);

    return res.json({
      message: `Receipt ${receipt.receipt_no} cancelled and balances reversed by ${auditEntry.staff_name}.`,
      receipt,
      audit_entry: auditEntry
    });
  } catch (err) {
    console.error('Cancel repayment error:', err);
    return res.status(500).json({ error: 'Failed to cancel receipt.' });
  }
});

export default router;
