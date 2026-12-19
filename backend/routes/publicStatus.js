import { Router } from 'express';
import { getStore } from '../db.js';
import {
  normalizePaymentMode,
  formatPaymentModeLabel,
  resolveSettlementLedger
} from '../utils/paymentModes.js';
import { calculatePledgeAccruedInterest } from '../services/calculationService.js';

const router = Router();

function isValidPledgeLookupCode(code) {
  return typeof code === 'string' && /^[A-Za-z0-9\-_]{3,40}$/.test(code.trim());
}

function buildPublicPledgePayload(pledge, store) {
  const customer = (store.customers || []).find((c) => c.id === pledge.customer_id);
  const branch = (store.locations || []).find((l) => l.id === Number(pledge.location_id || 1)) || store.locations?.[0];
  const scheme = (store.schemes || []).find((s) => s.id === pledge.scheme_id) || store.schemes?.[0];

  const disDate = new Date(pledge.disbursement_date);
  const dueDate = new Date(pledge.due_date);
  const today = new Date();
  const overdueDays = today > dueDate && pledge.status !== 'closed'
    ? Math.floor((today - dueDate) / (1000 * 60 * 60 * 24))
    : 0;

  const currentPrincipal = Number(pledge.current_principal_balance ?? pledge.loan_amount ?? 0);
  const monthlyRate = Number(pledge.interest_rate_monthly || scheme?.interest_rate_monthly || 1.5);
  const isClosed = pledge.status === 'closed' || currentPrincipal <= 0;

  const pubLoanDate = pledge.loan_date || pledge.disbursement_date || today.toISOString().split('T')[0];
  const pubResetDate = pledge.interest_reset_date || pledge.last_interest_paid_until || null;
  const pubIsReset = Boolean(pubResetDate && pubResetDate >= pubLoanDate);
  const pubStartDate = pubIsReset ? pubResetDate : pubLoanDate;
  const activePubReps = (store.repayments || []).filter(
    (r) => (Number(r.pledge_id) === Number(pledge.id) || r.pledge_no === pledge.pledge_no) && r.bill_status !== 'cancelled'
  );
  const pastIntPaid = (pubIsReset
    ? activePubReps.filter((r) =>
        pledge.interest_reset_at && r.created_at
          ? r.created_at > pledge.interest_reset_at
          : String(r.payment_date || '') > pubResetDate
      )
    : activePubReps
  ).reduce((s, r) => s + Number(r.interest_paid || 0), 0);
  const calc = !isClosed
    ? calculatePledgeAccruedInterest({
      principal: currentPrincipal,
      loanDate: pubStartDate,
      paymentDate: today.toISOString().split('T')[0],
      pledgeMonthlyRate: monthlyRate,
      scheme: scheme || {},
      interestMethod: pubIsReset ? 'post' : (pledge.interest_method || 'post'),
      advanceInterestDeducted: pubIsReset ? 0 : Number(pledge.advance_interest_deducted || 0),
      pastInterestPaid: pastIntPaid
    })
    : { calculatedInterest: 0, effectiveMonthlyRate: monthlyRate };

  const accruedInterest = isClosed ? 0 : calc.calculatedInterest;
  const penaltyRate = Number(scheme?.overdue_penalty_rate || 2.0);
  const penaltyAmount = !isClosed && overdueDays > 0
    ? Math.round(currentPrincipal * ((penaltyRate / 100) / 30) * overdueDays)
    : 0;

  const loanType = pledge.loan_repayment_type === 'emi' ? 'emi' : 'interest';
  const emiSchedule = Array.isArray(pledge.emi_schedule) ? pledge.emi_schedule : [];
  const nextPendingEmi = emiSchedule.find((row) => row.status !== 'paid') || null;
  const paidEmiCount = emiSchedule.filter((row) => row.status === 'paid').length;

  // Strictly hide internal bank repledge status — expose ONLY customer-safe status
  let publicStatus = 'Active';
  if (pledge.status === 'closed' || currentPrincipal <= 0) {
    publicStatus = 'Closed';
  } else if (pledge.status === 'cancelled' || pledge.bill_status === 'cancelled') {
    publicStatus = 'Cancelled';
  } else if (overdueDays > 0) {
    publicStatus = 'Overdue';
  }

  const activeItems = (Array.isArray(pledge.items) ? pledge.items : [])
    .filter((it) => it.status !== 'released')
    .map((it) => ({
      item_type: it.item_type || 'Gold Ornament',
      quantity: Number(it.quantity || 1),
      net_weight: Number(it.net_weight || 0),
      purity: it.purity || pledge.purity_karat || '22K'
    }));

  const dueNowAmount = isClosed
    ? 0
    : loanType === 'emi' && nextPendingEmi
      ? Number(nextPendingEmi.emi_amount || 0) + penaltyAmount
      : accruedInterest + penaltyAmount;

  const totalSettlementAmount = isClosed ? 0 : currentPrincipal + accruedInterest + penaltyAmount;

  // Build safe UPI payment details
  const company = (store.companies || []).find((c) => c.id === pledge.company_id) ||
    (store.companies || []).find((c) => c.is_default) ||
    store.companies?.[0] || {};
  const companyProfile = store.settings?.company_profile || {};
  const upiId = company.upi_id || companyProfile.upi_id || store.settings?.upi_id || 'MRT Goldgold@upi';
  const merchantName = company.company_name || companyProfile.company_name || store.settings?.company_name || 'MRT Gold Gold Finance';
  const paymentQrImage = company.payment_qr_image || companyProfile.payment_qr_image || store.settings?.payment_qr_image || '';
  const defaultPayAmount = dueNowAmount > 0 ? dueNowAmount : Math.min(currentPrincipal, 5000);
  const upiNote = `MRT Gold ${pledge.pledge_no}`;
  const upiDeepLink = defaultPayAmount > 0
    ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(merchantName)}&am=${encodeURIComponent(defaultPayAmount)}&cu=INR&tn=${encodeURIComponent(upiNote)}`
    : '';

  const recentReceipts = (store.repayments || [])
    .filter((r) => r.pledge_id === pledge.id && r.bill_status !== 'cancelled')
    .slice(0, 5)
    .map((r) => ({
      receipt_no: r.receipt_no,
      payment_date: r.payment_date,
      payment_type: r.payment_type,
      total_paid: Number(r.total_paid || 0),
      payment_mode: formatPaymentModeLabel(r.payment_mode),
      remaining_principal: Number(r.remaining_principal || 0)
    }));

  const custodyStatus =
    publicStatus === 'Closed'
      ? 'Released to Customer'
      : publicStatus === 'Cancelled'
        ? 'Cancelled'
        : 'In Safe Vault Custody';

  const emiSummary = loanType === 'emi'
    ? {
      emi_amount: Number(pledge.emi_amount || nextPendingEmi?.emi_amount || 0),
      total_installments: Number(pledge.emi_tenure_months || emiSchedule.length || 12),
      paid_installments: paidEmiCount,
      next_installment: nextPendingEmi
    }
    : null;

  return {
    company: {
      name: merchantName,
      logo_url: company.logo_url || companyProfile.logo_url || '',
      payment_qr_image: paymentQrImage,
      license_no: company.license_no || companyProfile.license_no || store.settings?.license_no || '',
      gstin: company.gst_no || companyProfile.gstin || store.settings?.gstin || '',
      branch_name: branch?.location_name || 'T. Nagar Main Branch',
      branch_phone: branch?.phone || company.phone || companyProfile.phone || '+91 44 2434 5678'
    },
    pledge: {
      pledge_no: pledge.pledge_no,
      customer_code: customer?.customer_code || `CUST-${1000 + Number(pledge.customer_id || 0)}`,
      customer_name: customer?.full_name || 'Valued Customer',
      status: publicStatus,
      is_overdue: overdueDays > 0 && !isClosed,
      overdue_days: overdueDays,
      loan_repayment_type: loanType,
      disbursement_date: pledge.disbursement_date,
      due_date: pledge.due_date,
      purity_karat: pledge.purity_karat || '22K',
      net_weight: Number(pledge.net_weight || 0),
      item_summary: pledge.item_summary || 'Gold Ornaments',
      active_items: activeItems,
      custody_status: custodyStatus
    },
    dues: {
      sanctioned_amount: Number(pledge.loan_amount || 0),
      principal_balance: currentPrincipal,
      monthly_rate: monthlyRate,
      accrued_interest: accruedInterest,
      penalty_amount: penaltyAmount,
      due_now_amount: dueNowAmount,
      total_due: totalSettlementAmount
    },
    emi: emiSummary,
    upi_payment: {
      enabled: !isClosed && currentPrincipal > 0,
      upi_id: upiId,
      merchant_name: merchantName,
      payment_qr_image: paymentQrImage,
      suggested_amount: defaultPayAmount,
      upi_link: upiDeepLink
    },
    recent_receipts: recentReceipts
  };
}

// GET /api/public/pledge-status/:pledgeNo — Customer Self-Service QR Status Check (Zero Repledge Info)
router.get('/pledge-status/:pledgeNo', (req, res) => {
  try {
    const rawCode = String(req.params.pledgeNo || '').trim();
    if (!isValidPledgeLookupCode(rawCode)) {
      return res.status(400).json({ error: 'Invalid Pledge or Packet Number format.' });
    }

    const store = getStore();
    const lookupUpper = rawCode.toUpperCase();
    const pledge = (store.pledges || []).find(
      (p) =>
        String(p.pledge_no || '').toUpperCase() === lookupUpper ||
        String(p.packet_barcode || '').toUpperCase() === lookupUpper
    );

    if (!pledge) {
      return res.status(404).json({ error: `No pledge record found for "${rawCode}". Please check your receipt number.` });
    }

    return res.json(buildPublicPledgePayload(pledge, store));
  } catch (err) {
    console.error('[MRT Gold Public QR Status] Error:', err);
    return res.status(500).json({ error: 'Unable to fetch pledge status right now.' });
  }
});

// POST /api/public/pledge-status/:pledgeNo/upi-pay — Record Customer Online UPI Payment & Sync Accounts
router.post('/pledge-status/:pledgeNo/upi-pay', (req, res) => {
  try {
    const rawCode = String(req.params.pledgeNo || '').trim();
    if (!isValidPledgeLookupCode(rawCode)) {
      return res.status(400).json({ error: 'Invalid Pledge Number.' });
    }

    const { amount, payment_purpose = 'interest_only', upi_ref = '', utr_ref = '', transaction_ref = '' } = req.body || {};
    const payAmount = Math.round(Number(amount) || 0);
    const cleanRef = String(utr_ref || upi_ref || transaction_ref || '').trim();

    if (!Number.isFinite(payAmount) || payAmount <= 0 || payAmount > 50000000) {
      return res.status(400).json({ error: 'Please enter a valid UPI payment amount greater than ₹0.' });
    }
    if (cleanRef.length < 4 || !/^[A-Za-z0-9/\-_. ]{4,40}$/.test(cleanRef)) {
      return res.status(400).json({ error: 'Please enter a valid UPI Transaction Reference / UTR (4–40 characters).' });
    }

    const store = getStore();
    const lookupUpper = rawCode.toUpperCase();
    const pledge = (store.pledges || []).find(
      (p) =>
        String(p.pledge_no || '').toUpperCase() === lookupUpper ||
        String(p.packet_barcode || '').toUpperCase() === lookupUpper
    );

    if (!pledge) {
      return res.status(404).json({ error: 'Pledge record not found.' });
    }
    if (pledge.status === 'closed' || pledge.status === 'cancelled') {
      return res.status(400).json({ error: 'This loan is already closed and does not accept further payments.' });
    }

    const customer = (store.customers || []).find((c) => c.id === pledge.customer_id);
    const today = new Date().toISOString().split('T')[0];
    const year = new Date().getFullYear();

    // Split payment safely into principal vs interest depending on purpose
    let prinPaid = 0;
    let intPaid = 0;
    let resolvedType = 'interest_only';

    if (payment_purpose === 'emi_installment' && pledge.loan_repayment_type === 'emi' && Array.isArray(pledge.emi_schedule)) {
      const nextEmi = pledge.emi_schedule.find((row) => row.status !== 'paid');
      if (nextEmi) {
        intPaid = Math.min(payAmount, Number(nextEmi.interest_component || 0));
        prinPaid = Math.max(0, Math.min(Number(pledge.current_principal_balance || 0), payAmount - intPaid));
        nextEmi.status = 'paid';
        nextEmi.paid_date = today;
        resolvedType = 'emi_installment';
      } else {
        intPaid = payAmount;
      }
    } else if (payment_purpose === 'part_principal') {
      prinPaid = Math.min(Number(pledge.current_principal_balance || 0), payAmount);
      intPaid = Math.max(0, payAmount - prinPaid);
      resolvedType = 'part_principal';
    } else {
      intPaid = payAmount;
      resolvedType = 'interest_only';
    }

    const newPrincipalBalance = Math.max(0, Number(pledge.current_principal_balance || 0) - prinPaid);
    const nextId = store.repayments.length > 0 ? Math.max(...store.repayments.map((r) => r.id)) + 1 : 1;
    const rcpPrefix = String(store.settings?.prefix_settings?.receipt_prefix || 'RCP').trim().toUpperCase();
    const receiptNo = `${rcpPrefix}-${year}-${String(nextId).padStart(4, '0')}`;

    const receiptRecord = {
      id: nextId,
      receipt_no: receiptNo,
      pledge_id: pledge.id,
      pledge_no: pledge.pledge_no,
      customer_id: pledge.customer_id,
      customer_name: customer?.full_name || 'Customer',
      customer_phone: customer?.phone || '',
      payment_date: today,
      payment_type: resolvedType,
      principal_paid: prinPaid,
      interest_paid: intPaid,
      penalty_paid: 0,
      discount_amount: 0,
      total_paid: payAmount,
      payment_mode: normalizePaymentMode('upi'),
      transaction_ref: cleanRef,
      remaining_principal: newPrincipalBalance,
      packet_released_from_vault: 0,
      remarks: `Online Customer UPI Self-Service Payment (${cleanRef})`,
      bill_status: 'active',
      audit_trail: [],
      created_by: 'Customer QR UPI Portal',
      created_at: new Date().toISOString()
    };

    if (resolvedType === 'emi_installment' && Array.isArray(pledge.emi_schedule)) {
      const justPaid = pledge.emi_schedule.find((row) => row.status === 'paid' && !row.receipt_no);
      if (justPaid) justPaid.receipt_no = receiptNo;
    }

    store.repayments.unshift(receiptRecord);
    pledge.current_principal_balance = newPrincipalBalance;

    // Real-time Accounts sync to Bank Book (UPI settles into Bank Account)
    const bankLedger = resolveSettlementLedger(store.ledgers, 'upi');
    const interestLedger = (store.ledgers || []).find((l) => String(l.name || '').toLowerCase().includes('interest yield'));
    const principalLedger = (store.ledgers || []).find((l) => String(l.name || '').toLowerCase().includes('principal advance'));

    if (bankLedger) bankLedger.current_balance = Number(bankLedger.current_balance || 0) + payAmount;
    if (interestLedger && intPaid > 0) interestLedger.current_balance = Number(interestLedger.current_balance || 0) + intPaid;
    if (principalLedger && prinPaid > 0) principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) - prinPaid);

    if (Array.isArray(store.vouchers)) {
      const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
      const vchPrefix = String(store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      store.vouchers.unshift({
        id: nextVchId,
        voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
        date: today,
        type: 'Receipt',
        debit_ledger: bankLedger?.name || 'Indian Bank Current A/c',
        credit_ledger: intPaid >= prinPaid ? (interestLedger?.name || 'Gold Loan Interest Yield Income') : (principalLedger?.name || 'Gold Loan Principal Advance'),
        amount: payAmount,
        mode: 'UPI',
        ref_no: `${pledge.pledge_no} / ${cleanRef}`,
        party: customer?.full_name || 'Customer',
        narration: `Customer QR UPI online payment (${receiptNo})`
      });
    }

    const company = (store.companies || []).find((c) => c.id === pledge.company_id) ||
      (store.companies || []).find((c) => c.is_default) ||
      store.companies?.[0] || {};
    const companyProfile = store.settings?.company_profile || {};
    const merchantName = company.company_name || companyProfile.company_name || store.settings?.company_name || 'MRT Gold Gold Finance';

    return res.status(201).json({
      message: `UPI payment of ₹${payAmount.toLocaleString('en-IN')} recorded successfully.`,
      receipt: {
        id: nextId,
        receipt_no: receiptNo,
        payment_date: today,
        total_paid: payAmount,
        principal_paid: prinPaid,
        interest_paid: intPaid,
        payment_mode: 'UPI',
        transaction_ref: cleanRef,
        remaining_principal: newPrincipalBalance,
        pledge_no: pledge.pledge_no,
        customer_name: customer?.full_name || 'Customer',
        customer_phone: customer?.phone || '',
        company_name: merchantName,
        license_no: company.license_no || companyProfile.license_no || store.settings?.license_no || '',
        gstin: company.gst_no || companyProfile.gstin || store.settings?.gstin || '',
        created_at: receiptRecord.created_at
      },
      pledge,
      status: buildPublicPledgePayload(pledge, store)
    });
  } catch (err) {
    console.error('[MRT Gold Public UPI Pay] Error:', err);
    return res.status(500).json({ error: 'Unable to record UPI payment.' });
  }
});

export default router;
