import express from 'express';
import { getStore, flushStoreSync } from '../db.js';

async function transaction(fn) {
  const store = getStore();
  const res = await fn(store);
  flushStoreSync();
  return res;
}

const router = express.Router();

function ensureSavingsCollections(store) {
  if (!Array.isArray(store.savings_schemes)) store.savings_schemes = [];
  if (!Array.isArray(store.savings_enrollments)) store.savings_enrollments = [];
  if (!Array.isArray(store.savings_installments)) store.savings_installments = [];
  if (!Array.isArray(store.account_entries)) store.account_entries = [];
}

function postDoubleEntry(store, { date, voucherNo, debitAccount, creditAccount, amount, narration, refType, refId, paymentMode = 'CASH', user = 'System' }) {
  const amt = Number(amount || 0);
  if (amt <= 0) return;
  const now = new Date().toISOString();
  const baseId = Date.now() + Math.floor(Math.random() * 1000);
  store.account_entries.push(
    {
      id: baseId,
      voucher_no: voucherNo,
      entry_date: date,
      account_name: debitAccount,
      debit: amt,
      credit: 0,
      payment_mode: paymentMode,
      narration,
      ref_type: refType,
      ref_id: refId,
      created_by: user,
      created_at: now
    },
    {
      id: baseId + 1,
      voucher_no: voucherNo,
      entry_date: date,
      account_name: creditAccount,
      debit: 0,
      credit: amt,
      payment_mode: paymentMode,
      narration,
      ref_type: refType,
      ref_id: refId,
      created_by: user,
      created_at: now
    }
  );
}

// GET /api/gold-savings/schemes
router.get('/schemes', (req, res) => {
  const store = getStore();
  ensureSavingsCollections(store);
  res.json({ schemes: store.savings_schemes });
});

// POST /api/gold-savings/schemes
router.post('/schemes', async (req, res, next) => {
  try {
    const { name, type = 'AMOUNT', durationMonths = 11, monthlyAmount = 0, bonusPercent = 0, description = '' } = req.body;
    if (!name || !durationMonths) {
      return res.status(400).json({ error: 'Scheme name and durationMonths are required.' });
    }
    const result = await transaction(async (store) => {
      ensureSavingsCollections(store);
      const scheme = {
        id: Date.now(),
        name: String(name).trim(),
        type: String(type).toUpperCase() === 'WEIGHT' ? 'WEIGHT' : 'AMOUNT',
        duration_months: Number(durationMonths),
        monthly_amount: Number(monthlyAmount || 0),
        bonus_percent: Number(bonusPercent || 0),
        description: String(description || ''),
        status: 'ACTIVE',
        created_at: new Date().toISOString()
      };
      store.savings_schemes.unshift(scheme);
      return scheme;
    });
    res.status(201).json({ scheme: result });
  } catch (err) {
    next(err);
  }
});

// GET /api/gold-savings/enrollments
router.get('/enrollments', (req, res) => {
  const store = getStore();
  ensureSavingsCollections(store);
  const { customerId, status } = req.query;
  let list = store.savings_enrollments;
  if (customerId) {
    list = list.filter((e) => String(e.customer_id) === String(customerId));
  }
  if (status) {
    list = list.filter((e) => String(e.status).toUpperCase() === String(status).toUpperCase());
  }
  const enriched = list.map((enr) => {
    const installments = store.savings_installments.filter((i) => String(i.enrollment_id) === String(enr.id));
    return { ...enr, installments };
  });
  res.json({ enrollments: enriched });
});

// POST /api/gold-savings/enrollments
router.post('/enrollments', async (req, res, next) => {
  try {
    const { customerId, schemeId, startDate, monthlyAmount } = req.body;
    if (!customerId || !schemeId) {
      return res.status(400).json({ error: 'customerId and schemeId are required.' });
    }
    const result = await transaction(async (store) => {
      ensureSavingsCollections(store);
      const customer = (store.customers || []).find((c) => String(c.id) === String(customerId));
      const scheme = store.savings_schemes.find((s) => String(s.id) === String(schemeId));
      if (!customer) throw Object.assign(new Error('Customer not found'), { status: 404 });
      if (!scheme) throw Object.assign(new Error('Savings scheme not found'), { status: 404 });

      const start = startDate ? new Date(startDate) : new Date();
      const maturity = new Date(start);
      maturity.setMonth(maturity.getMonth() + Number(scheme.duration_months || 11));

      const enrollment = {
        id: Date.now(),
        passbook_no: `GS-${String(Date.now()).slice(-6)}`,
        customer_id: customer.id,
        customer_name: customer.name || customer.full_name || 'Customer',
        customer_phone: customer.phone || customer.mobile || '',
        scheme_id: scheme.id,
        scheme_name: scheme.name,
        scheme_type: scheme.type,
        duration_months: Number(scheme.duration_months),
        monthly_amount: Number(monthlyAmount || scheme.monthly_amount || 0),
        paid_amount: 0,
        paid_grams: 0,
        installments_paid: 0,
        start_date: start.toISOString().slice(0, 10),
        maturity_date: maturity.toISOString().slice(0, 10),
        status: 'ACTIVE',
        created_at: new Date().toISOString()
      };
      store.savings_enrollments.unshift(enrollment);
      return enrollment;
    });
    res.status(201).json({ enrollment: result });
  } catch (err) {
    next(err);
  }
});

// POST /api/gold-savings/installments
router.post('/installments', async (req, res, next) => {
  try {
    const { enrollmentId, amount, goldRate = 0, paymentMode = 'CASH', remarks = '' } = req.body;
    if (!enrollmentId || !amount || Number(amount) <= 0) {
      return res.status(400).json({ error: 'enrollmentId and positive amount are required.' });
    }
    const result = await transaction(async (store) => {
      ensureSavingsCollections(store);
      const enr = store.savings_enrollments.find((e) => String(e.id) === String(enrollmentId));
      if (!enr) throw Object.assign(new Error('Enrollment not found'), { status: 404 });
      if (enr.status === 'REDEEMED') throw Object.assign(new Error('Enrollment already redeemed'), { status: 400 });

      const amt = Number(amount);
      const rate = Number(goldRate || 0);
      const grams = rate > 0 ? Number((amt / rate).toFixed(4)) : 0;
      const today = new Date().toISOString().slice(0, 10);
      const receiptNo = `GSR-${String(Date.now()).slice(-6)}`;

      const installment = {
        id: Date.now(),
        receipt_no: receiptNo,
        enrollment_id: enr.id,
        passbook_no: enr.passbook_no,
        customer_id: enr.customer_id,
        customer_name: enr.customer_name,
        installment_no: Number(enr.installments_paid || 0) + 1,
        amount: amt,
        gold_rate: rate,
        grams_credited: grams,
        payment_mode: String(paymentMode).toUpperCase(),
        payment_date: today,
        remarks: String(remarks || ''),
        created_by: req.user?.username || 'Admin',
        created_at: new Date().toISOString()
      };

      store.savings_installments.unshift(installment);
      enr.paid_amount = Number(enr.paid_amount || 0) + amt;
      enr.paid_grams = Number((Number(enr.paid_grams || 0) + grams).toFixed(4));
      enr.installments_paid = Number(enr.installments_paid || 0) + 1;
      if (enr.installments_paid >= enr.duration_months) {
        enr.status = 'MATURED';
      }

      const debitAcc = String(paymentMode).toUpperCase() === 'CASH' ? 'Cash A/c' : 'Bank A/c';
      postDoubleEntry(store, {
        date: today,
        voucherNo: receiptNo,
        debitAccount: debitAcc,
        creditAccount: 'Gold Savings Liability A/c',
        amount: amt,
        narration: `Gold Savings installment #${installment.installment_no} - ${enr.customer_name} (${enr.passbook_no})`,
        refType: 'GOLD_SAVINGS_INSTALLMENT',
        refId: installment.id,
        paymentMode,
        user: req.user?.username || 'Admin'
      });

      return { installment, enrollment: enr };
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// PUT /api/gold-savings/enrollments/:id
router.put('/enrollments/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const enrollment = await transaction(async (store) => {
      ensureSavingsCollections(store);
      const idx = store.savings_enrollments.findIndex((e) => String(e.id) === String(id));
      if (idx === -1) throw Object.assign(new Error('Enrollment not found'), { status: 404 });
      store.savings_enrollments[idx] = { ...store.savings_enrollments[idx], ...req.body, updated_at: new Date().toISOString() };
      return store.savings_enrollments[idx];
    });
    res.json({ enrollment });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/gold-savings/enrollments/:id
router.delete('/enrollments/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    await transaction(async (store) => {
      ensureSavingsCollections(store);
      const removedInstIds = store.savings_installments
        .filter((i) => String(i.enrollment_id) === String(id))
        .map((i) => String(i.id));
      store.savings_enrollments = store.savings_enrollments.filter((e) => String(e.id) !== String(id));
      store.savings_installments = store.savings_installments.filter((i) => String(i.enrollment_id) !== String(id));
      store.account_entries = store.account_entries.filter(
        (a) => !(a.ref_type === 'GOLD_SAVINGS_INSTALLMENT' && removedInstIds.includes(String(a.ref_id))) &&
               !(a.ref_type === 'GOLD_SAVINGS_REDEMPTION' && String(a.ref_id) === String(id))
      );
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/gold-savings/enrollments/:id/redeem
router.post('/enrollments/:id/redeem', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { bonusAmount = 0, redeemedIntoSaleId = null, remarks = '' } = req.body;
    const result = await transaction(async (store) => {
      ensureSavingsCollections(store);
      const enr = store.savings_enrollments.find((e) => String(e.id) === String(id));
      if (!enr) throw Object.assign(new Error('Enrollment not found'), { status: 404 });
      if (enr.status === 'REDEEMED') throw Object.assign(new Error('Already redeemed'), { status: 400 });

      const today = new Date().toISOString().slice(0, 10);
      const totalValue = Number(enr.paid_amount || 0) + Number(bonusAmount || 0);
      enr.status = 'REDEEMED';
      enr.redeemed_at = new Date().toISOString();
      enr.redeemed_value = totalValue;
      enr.redeemed_sale_id = redeemedIntoSaleId;
      enr.redemption_remarks = remarks;

      postDoubleEntry(store, {
        date: today,
        voucherNo: `GSRD-${String(Date.now()).slice(-6)}`,
        debitAccount: 'Gold Savings Liability A/c',
        creditAccount: redeemedIntoSaleId ? 'New Gold Sales Revenue A/c' : 'Cash A/c',
        amount: totalValue,
        narration: `Gold Savings redemption - ${enr.customer_name} (${enr.passbook_no})`,
        refType: 'GOLD_SAVINGS_REDEMPTION',
        refId: enr.id,
        paymentMode: redeemedIntoSaleId ? 'ADJUSTMENT' : 'CASH',
        user: req.user?.username || 'Admin'
      });

      return enr;
    });
    res.json({ enrollment: result });
  } catch (err) {
    next(err);
  }
});

export default router;
