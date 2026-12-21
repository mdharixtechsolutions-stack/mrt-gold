import express from 'express';
import { getStore, flushStoreSync } from '../db.js';

async function transaction(fn) {
  const store = getStore();
  const res = await fn(store);
  flushStoreSync();
  return res;
}

const router = express.Router();

const DEFAULT_BILL_DESIGN = {
  shopName: 'M.R Thangamaiyl (MRT Gold)',
  address: 'Main Bazaar, Tamil Nadu',
  phone: '+91 98765 43210',
  gstin: '33AAAAA0000A1Z5',
  logoUrl: '',
  layoutSize: 'A4', // 'A4' | 'THERMAL_80' | 'THERMAL_54'
  showBarcode: true,
  showHsn: true,
  showPurity: true,
  showMaking: true,
  showWastage: true,
  showGst: true,
  terms: '1. Goods once sold cannot be taken back.\n2. Subject to local jurisdiction.\n3. Certified 916 BIS Hallmarked New Gold.',
  footerText: 'Thank you for shopping with M.R Thangamaiyl!',
  signatureLabel: 'Authorized Signatory'
};

function ensureTradeCollections(store) {
  if (!Array.isArray(store.gold_suppliers)) store.gold_suppliers = [];
  if (!Array.isArray(store.gold_purchases)) store.gold_purchases = [];
  if (!Array.isArray(store.gold_inventory)) store.gold_inventory = [];
  if (!Array.isArray(store.gold_sales)) store.gold_sales = [];
  if (!Array.isArray(store.account_entries)) store.account_entries = [];
  if (!store.sales_bill_design) store.sales_bill_design = { ...DEFAULT_BILL_DESIGN };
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

// GET /api/gold-trade/suppliers
router.get('/suppliers', (req, res) => {
  const store = getStore();
  ensureTradeCollections(store);
  res.json({ suppliers: store.gold_suppliers });
});

// POST /api/gold-trade/suppliers
router.post('/suppliers', async (req, res, next) => {
  try {
    const { name, phone = '', gstin = '', pan = '', address = '', openingBalance = 0, active = true } = req.body;
    if (!name) return res.status(400).json({ error: 'Supplier name is required.' });
    const supplier = await transaction(async (store) => {
      ensureTradeCollections(store);
      const item = {
        id: Date.now(),
        name: String(name).trim(),
        phone: String(phone || ''),
        gstin: String(gstin || ''),
        pan: String(pan || ''),
        address: String(address || ''),
        opening_balance: Number(openingBalance || 0),
        payable_balance: Number(openingBalance || 0),
        active: Boolean(active),
        created_at: new Date().toISOString()
      };
      store.gold_suppliers.unshift(item);
      return item;
    });
    res.status(201).json({ supplier });
  } catch (err) {
    next(err);
  }
});

// PUT /api/gold-trade/suppliers/:id
router.put('/suppliers/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const supplier = await transaction(async (store) => {
      ensureTradeCollections(store);
      const idx = store.gold_suppliers.findIndex((s) => String(s.id) === String(id));
      if (idx === -1) throw Object.assign(new Error('Supplier not found'), { status: 404 });
      store.gold_suppliers[idx] = { ...store.gold_suppliers[idx], ...req.body, updated_at: new Date().toISOString() };
      return store.gold_suppliers[idx];
    });
    res.json({ supplier });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/gold-trade/suppliers/:id
router.delete('/suppliers/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    await transaction(async (store) => {
      ensureTradeCollections(store);
      store.gold_suppliers = store.gold_suppliers.filter((s) => String(s.id) !== String(id));
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/gold-trade/suppliers/:id/pay
router.post('/suppliers/:id/pay', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { amount, paymentMode = 'CASH', remarks = '' } = req.body;
    const amt = Number(amount || 0);
    if (amt <= 0) return res.status(400).json({ error: 'Positive payment amount is required.' });
    const result = await transaction(async (store) => {
      ensureTradeCollections(store);
      if (!Array.isArray(store.supplier_payments)) store.supplier_payments = [];
      const sup = store.gold_suppliers.find((s) => String(s.id) === String(id));
      if (!sup) throw Object.assign(new Error('Supplier not found'), { status: 404 });

      const today = new Date().toISOString().slice(0, 10);
      const voucherNo = `SPAY-${String(Date.now()).slice(-6)}`;
      sup.payable_balance = Math.max(0, Number(sup.payable_balance ?? sup.opening_balance ?? 0) - amt);

      const payment = {
        id: Date.now(),
        voucher_no: voucherNo,
        supplier_id: sup.id,
        supplier_name: sup.name,
        amount: amt,
        payment_mode: String(paymentMode).toUpperCase(),
        payment_date: today,
        remarks: String(remarks || ''),
        remaining_balance: sup.payable_balance,
        created_at: new Date().toISOString()
      };
      store.supplier_payments.unshift(payment);

      const creditAcc = String(paymentMode).toUpperCase() === 'CASH' ? 'Cash A/c' : 'Bank A/c';
      postDoubleEntry(store, {
        date: today,
        voucherNo,
        debitAccount: 'Supplier Payable A/c',
        creditAccount: creditAcc,
        amount: amt,
        narration: `Supplier payment to ${sup.name} (${voucherNo})`,
        refType: 'SUPPLIER_PAYMENT',
        refId: payment.id,
        paymentMode,
        user: req.user?.username || 'Admin'
      });

      return { supplier: sup, payment };
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/gold-trade/pending
router.get('/pending', (req, res) => {
  const store = getStore();
  ensureTradeCollections(store);
  const supplierPending = (store.gold_suppliers || []).filter((s) => Number(s.payable_balance ?? s.opening_balance ?? 0) > 0);
  const savingsDue = (store.savings_enrollments || []).filter((e) => e.status === 'ACTIVE' && Number(e.installments_paid || 0) < Number(e.duration_months || 11));
  const salesCreditPending = (store.gold_sales || []).filter((s) => Number(s.balance_amount || 0) > 0);
  res.json({ supplierPending, savingsDue, salesCreditPending });
});

// GET /api/gold-trade/purchases
router.get('/purchases', (req, res) => {
  const store = getStore();
  ensureTradeCollections(store);
  res.json({ purchases: store.gold_purchases });
});

// POST /api/gold-trade/purchases (Strictly NEW GOLD inward + auto-inventory + double-entry)
router.post('/purchases', async (req, res, next) => {
  try {
    const {
      supplierId = null,
      supplierName,
      supplierPhone = '',
      supplierGstin = '',
      invoiceNo = '',
      purchaseDate,
      paymentMode = 'BANK',
      paidAmount = null,
      gstPercent = 3,
      items = []
    } = req.body;

    if (!supplierName || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'supplierName and at least one item are required.' });
    }

    const result = await transaction(async (store) => {
      ensureTradeCollections(store);
      const today = purchaseDate || new Date().toISOString().slice(0, 10);
      const purNo = invoiceNo || `PUR-${String(Date.now()).slice(-6)}`;

      let subTotal = 0;
      let totalNetWeight = 0;
      const createdItems = [];

      items.forEach((raw, idx) => {
        const gross = Number(raw.grossWeight || 0);
        const less = Number(raw.lessWeight || 0);
        const net = Number(raw.netWeight || Math.max(0, gross - less));
        const rate = Number(raw.ratePerGram || 0);
        const making = Number(raw.makingCost || 0);
        const wastage = Number(raw.wastagePercent || 0);
        const itemTotal = Number(raw.totalAmount || (net * rate + making));

        subTotal += itemTotal;
        totalNetWeight += net;

        const qtyCount = Math.max(1, Number(raw.qty || 1));
        const perItemGross = Number((gross / qtyCount).toFixed(3));
        const perItemLess = Number((less / qtyCount).toFixed(3));
        const perItemNet = Number((net / qtyCount).toFixed(3));
        const perItemMaking = Number((making / qtyCount).toFixed(2));
        const perItemTotal = Number((itemTotal / qtyCount).toFixed(2));

        for (let q = 0; q < qtyCount; q++) {
          const suffix = `${String(Date.now()).slice(-5)}${idx + 1}${qtyCount > 1 ? `-${q + 1}` : ''}`;
          const code = (qtyCount === 1 && raw.itemCode) ? raw.itemCode : `MRTG-${suffix}`;
          const invItem = {
            id: Date.now() + idx * 100 + q + 1,
            item_code: code,
            barcode: code,
            item_name: String(raw.itemName || 'New Gold Item').trim(),
            category: String(raw.category || 'Jewellery').trim(),
            purity: String(raw.purity || '22K (916)').trim(),
            qty: 1,
            gross_weight: perItemGross,
            less_weight: perItemLess,
            net_weight: perItemNet,
            rate_per_gram: rate,
            making_cost: perItemMaking,
            wastage_percent: wastage,
            purchase_value: perItemTotal,
            tag_price: Number((perItemTotal * (1 + (wastage > 0 ? wastage / 100 : 0.08))).toFixed(2)),
            supplier_id: supplierId || null,
            supplier_name: String(supplierName).trim(),
            purchase_no: purNo,
            purchase_date: today,
            gold_type: 'NEW_GOLD',
            image_url: String(raw.imageUrl || ''),
            status: 'IN_STOCK',
            created_at: new Date().toISOString()
          };
          store.gold_inventory.unshift(invItem);
          createdItems.push(invItem);
        }
      });

      const gstAmount = Number(((subTotal * Number(gstPercent || 0)) / 100).toFixed(2));
      const grandTotal = Number((subTotal + gstAmount).toFixed(2));
      const modeUpper = String(paymentMode).toUpperCase();
      const paid = paidAmount !== null && paidAmount !== undefined && paidAmount !== ''
        ? Math.min(grandTotal, Math.max(0, Number(paidAmount)))
        : (modeUpper === 'CREDIT' ? 0 : grandTotal);
      const balance = Number(Math.max(0, grandTotal - paid).toFixed(2));

      if (balance > 0) {
        const sup = (store.gold_suppliers || []).find(
          (s) => (supplierId && String(s.id) === String(supplierId)) || String(s.name).toLowerCase() === String(supplierName).trim().toLowerCase()
        );
        if (sup) {
          sup.payable_balance = Number(sup.payable_balance ?? sup.opening_balance ?? 0) + balance;
        }
      }

      const purchase = {
        id: Date.now(),
        purchase_no: purNo,
        purchase_date: today,
        supplier_id: supplierId || null,
        supplier_name: String(supplierName).trim(),
        supplier_phone: String(supplierPhone || ''),
        supplier_gstin: String(supplierGstin || ''),
        payment_mode: modeUpper,
        gold_type: 'NEW_GOLD',
        item_count: createdItems.length,
        total_net_weight: Number(totalNetWeight.toFixed(3)),
        sub_total: Number(subTotal.toFixed(2)),
        gst_percent: Number(gstPercent || 0),
        gst_amount: gstAmount,
        grand_total: grandTotal,
        paid_amount: paid,
        balance_amount: balance,
        items: createdItems,
        created_by: req.user?.username || 'Admin',
        created_at: new Date().toISOString()
      };

      store.gold_purchases.unshift(purchase);

      const paidCreditAcc = modeUpper === 'CASH' ? 'Cash A/c' : 'Bank A/c';
      // Debit Inventory + Input GST; Credit Cash/Bank (paid) + Supplier Payable (balance)
      if (subTotal > 0) {
        const invPaidPart = Math.min(subTotal, paid);
        const invCreditPart = Number((subTotal - invPaidPart).toFixed(2));
        if (invPaidPart > 0) {
          postDoubleEntry(store, {
            date: today,
            voucherNo: purNo,
            debitAccount: 'New Gold Inventory A/c',
            creditAccount: paidCreditAcc,
            amount: invPaidPart,
            narration: `New Gold Purchase (${createdItems.length} tags, ${totalNetWeight.toFixed(3)}g) from ${supplierName}`,
            refType: 'NEW_GOLD_PURCHASE',
            refId: purchase.id,
            paymentMode: modeUpper,
            user: req.user?.username || 'Admin'
          });
        }
        if (invCreditPart > 0) {
          postDoubleEntry(store, {
            date: today,
            voucherNo: purNo,
            debitAccount: 'New Gold Inventory A/c',
            creditAccount: 'Supplier Payable A/c',
            amount: invCreditPart,
            narration: `Credit balance on New Gold Purchase ${purNo} - ${supplierName}`,
            refType: 'NEW_GOLD_PURCHASE_CREDIT',
            refId: purchase.id,
            paymentMode: 'CREDIT',
            user: req.user?.username || 'Admin'
          });
        }
      }

      if (gstAmount > 0) {
        const remainingPaidForGst = Math.max(0, Number((paid - subTotal).toFixed(2)));
        const gstPaidPart = Math.min(gstAmount, remainingPaidForGst);
        const gstCreditPart = Number((gstAmount - gstPaidPart).toFixed(2));
        if (gstPaidPart > 0) {
          postDoubleEntry(store, {
            date: today,
            voucherNo: purNo,
            debitAccount: 'Input GST A/c',
            creditAccount: paidCreditAcc,
            amount: gstPaidPart,
            narration: `Input GST on New Gold Purchase ${purNo}`,
            refType: 'NEW_GOLD_PURCHASE_GST',
            refId: purchase.id,
            paymentMode: modeUpper,
            user: req.user?.username || 'Admin'
          });
        }
        if (gstCreditPart > 0) {
          postDoubleEntry(store, {
            date: today,
            voucherNo: purNo,
            debitAccount: 'Input GST A/c',
            creditAccount: 'Supplier Payable A/c',
            amount: gstCreditPart,
            narration: `Input GST (Credit) on New Gold Purchase ${purNo} - ${supplierName}`,
            refType: 'NEW_GOLD_PURCHASE_GST_CREDIT',
            refId: purchase.id,
            paymentMode: 'CREDIT',
            user: req.user?.username || 'Admin'
          });
        }
      }

      return { purchase, inventoryItems: createdItems };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/gold-trade/inventory
router.get('/inventory', (req, res) => {
  const store = getStore();
  ensureTradeCollections(store);
  const { status, category, purity, q } = req.query;
  let items = store.gold_inventory;
  if (status) {
    items = items.filter((i) => String(i.status).toUpperCase() === String(status).toUpperCase());
  }
  if (category) {
    items = items.filter((i) => String(i.category).toLowerCase() === String(category).toLowerCase());
  }
  if (purity) {
    items = items.filter((i) => String(i.purity).toLowerCase().includes(String(purity).toLowerCase()));
  }
  if (q) {
    const query = String(q).toLowerCase();
    items = items.filter(
      (i) =>
        String(i.item_code).toLowerCase().includes(query) ||
        String(i.barcode).toLowerCase().includes(query) ||
        String(i.item_name).toLowerCase().includes(query)
    );
  }
  res.json({ items });
});

// GET /api/gold-trade/sales
router.get('/sales', (req, res) => {
  const store = getStore();
  ensureTradeCollections(store);
  res.json({ sales: store.gold_sales });
});

// POST /api/gold-trade/sales (New Gold Sales + auto-stock deduction + double-entry)
router.post('/sales', async (req, res, next) => {
  try {
    const {
      customerId = null,
      customerName = 'Walk-in Customer',
      customerPhone = '',
      saleDate,
      paymentMode = 'CASH',
      cashAmount = 0,
      bankAmount = 0,
      gstPercent = 3,
      discountAmount = 0,
      savingsEnrollmentId = null,
      savingsRedeemedAmount = 0,
      oldGoldValue = 0,
      oldGoldDetails = null,
      items = []
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'At least one item is required for sale.' });
    }

    const result = await transaction(async (store) => {
      ensureTradeCollections(store);
      const today = saleDate || new Date().toISOString().slice(0, 10);
      const invoiceNo = `INV-${String(Date.now()).slice(-6)}`;

      let subTotal = 0;
      let totalNetWeight = 0;
      const soldItems = [];

      for (const reqItem of items) {
        const inv = store.gold_inventory.find(
          (i) =>
            (String(i.id) === String(reqItem.inventoryId) || String(i.item_code) === String(reqItem.itemCode)) &&
            i.status === 'IN_STOCK'
        );
        if (!inv) {
          throw Object.assign(new Error(`Item ${reqItem.itemCode || reqItem.inventoryId} is not in stock or already sold.`), { status: 400 });
        }

        const rate = Number(reqItem.ratePerGram || inv.rate_per_gram || 0);
        const wastagePercent = Number(reqItem.wastagePercent || 0);
        const making = Number(reqItem.makingCharges ?? inv.making_cost ?? 0);
        const goldVal = inv.net_weight * rate;
        const wastageVal = (goldVal * wastagePercent) / 100;
        const lineTotal = Number(reqItem.lineTotal || (goldVal + wastageVal + making));

        inv.status = 'SOLD';
        inv.sold_invoice_no = invoiceNo;
        inv.sold_at = new Date().toISOString();

        subTotal += lineTotal;
        totalNetWeight += inv.net_weight;
        soldItems.push({
          inventory_id: inv.id,
          item_code: inv.item_code,
          item_name: inv.item_name,
          category: inv.category,
          purity: inv.purity,
          net_weight: inv.net_weight,
          rate_per_gram: rate,
          wastage_percent: wastagePercent,
          making_charges: making,
          line_total: Number(lineTotal.toFixed(2))
        });
      }

      const taxable = Math.max(0, subTotal - Number(discountAmount || 0));
      const gstAmount = Number(((taxable * Number(gstPercent || 0)) / 100).toFixed(2));
      const grandTotal = Number((taxable + gstAmount).toFixed(2));
      const savingsUsed = Math.min(grandTotal, Number(savingsRedeemedAmount || 0));
      const oldGoldDed = Math.min(Math.max(0, grandTotal - savingsUsed), Number(oldGoldValue || 0));
      const netPayable = Number(Math.max(0, grandTotal - savingsUsed - oldGoldDed).toFixed(2));
      const modeUpper = String(paymentMode).toUpperCase();
      const splitTotal = Number((Number(cashAmount || 0) + Number(bankAmount || 0)).toFixed(2));
      const salePaid = modeUpper === 'SPLIT' ? Math.min(netPayable, Math.max(0, splitTotal)) : netPayable;
      const saleBalance = Number(Math.max(0, netPayable - salePaid).toFixed(2));

      const sale = {
        id: Date.now(),
        invoice_no: invoiceNo,
        sale_date: today,
        customer_id: customerId,
        customer_name: String(customerName).trim(),
        customer_phone: String(customerPhone || ''),
        payment_mode: modeUpper,
        cash_amount: modeUpper === 'SPLIT' ? Number(cashAmount || 0) : (modeUpper === 'CASH' ? salePaid : 0),
        bank_amount: modeUpper === 'SPLIT' ? Number(bankAmount || 0) : (modeUpper === 'BANK' ? salePaid : 0),
        item_count: soldItems.length,
        total_net_weight: Number(totalNetWeight.toFixed(3)),
        sub_total: Number(subTotal.toFixed(2)),
        discount_amount: Number(discountAmount || 0),
        gst_percent: Number(gstPercent || 0),
        gst_amount: gstAmount,
        grand_total: grandTotal,
        paid_amount: salePaid,
        balance_amount: saleBalance,
        savings_enrollment_id: savingsEnrollmentId,
        savings_redeemed_amount: savingsUsed,
        old_gold_value: oldGoldDed,
        old_gold_details: oldGoldDetails,
        net_payable: netPayable,
        items: soldItems,
        created_by: req.user?.username || 'Admin',
        created_at: new Date().toISOString()
      };

      store.gold_sales.unshift(sale);

      const debitAcc = modeUpper === 'CASH' ? 'Cash A/c' : 'Bank A/c';
      if (netPayable > 0) {
        const revPortion = Math.max(0, Number((netPayable - gstAmount).toFixed(2)));
        if (modeUpper === 'SPLIT') {
          const cAmt = Number(cashAmount || 0);
          const bAmt = Number(bankAmount || 0);
          if (cAmt > 0) {
            postDoubleEntry(store, {
              date: today,
              voucherNo: invoiceNo,
              debitAccount: 'Cash A/c',
              creditAccount: 'New Gold Sales Revenue A/c',
              amount: cAmt,
              narration: `New Gold Sale ${invoiceNo} (Cash split) to ${sale.customer_name}`,
              refType: 'NEW_GOLD_SALE',
              refId: sale.id,
              paymentMode: 'CASH',
              user: req.user?.username || 'Admin'
            });
          }
          if (bAmt > 0) {
            postDoubleEntry(store, {
              date: today,
              voucherNo: invoiceNo,
              debitAccount: 'Bank A/c',
              creditAccount: 'New Gold Sales Revenue A/c',
              amount: bAmt,
              narration: `New Gold Sale ${invoiceNo} (Bank split) to ${sale.customer_name}`,
              refType: 'NEW_GOLD_SALE',
              refId: sale.id,
              paymentMode: 'BANK',
              user: req.user?.username || 'Admin'
            });
          }
          if (saleBalance > 0) {
            postDoubleEntry(store, {
              date: today,
              voucherNo: invoiceNo,
              debitAccount: 'Customer Receivable A/c',
              creditAccount: 'New Gold Sales Revenue A/c',
              amount: saleBalance,
              narration: `Pending balance on New Gold Sale ${invoiceNo} - ${sale.customer_name}`,
              refType: 'NEW_GOLD_SALE_CREDIT',
              refId: sale.id,
              paymentMode: 'CREDIT',
              user: req.user?.username || 'Admin'
            });
          }
        } else if (revPortion > 0) {
          postDoubleEntry(store, {
            date: today,
            voucherNo: invoiceNo,
            debitAccount: debitAcc,
            creditAccount: 'New Gold Sales Revenue A/c',
            amount: revPortion,
            narration: `New Gold Sale ${invoiceNo} to ${sale.customer_name}`,
            refType: 'NEW_GOLD_SALE',
            refId: sale.id,
            paymentMode: modeUpper,
            user: req.user?.username || 'Admin'
          });
        }
      }

      if (oldGoldDed > 0) {
        postDoubleEntry(store, {
          date: today,
          voucherNo: invoiceNo,
          debitAccount: 'Old Gold Exchange A/c',
          creditAccount: 'New Gold Sales Revenue A/c',
          amount: oldGoldDed,
          narration: `Old Gold Exchange adjusted against ${invoiceNo} - ${sale.customer_name}`,
          refType: 'OLD_GOLD_EXCHANGE',
          refId: sale.id,
          paymentMode: 'EXCHANGE',
          user: req.user?.username || 'Admin'
        });
      }

      if (savingsUsed > 0) {
        postDoubleEntry(store, {
          date: today,
          voucherNo: invoiceNo,
          debitAccount: 'Gold Savings Liability A/c',
          creditAccount: 'New Gold Sales Revenue A/c',
          amount: savingsUsed,
          narration: `Gold Savings redeemed against ${invoiceNo} - ${sale.customer_name}`,
          refType: 'GOLD_SAVINGS_REDEMPTION',
          refId: sale.id,
          paymentMode: 'ADJUSTMENT',
          user: req.user?.username || 'Admin'
        });
      }

      if (gstAmount > 0) {
        postDoubleEntry(store, {
          date: today,
          voucherNo: invoiceNo,
          debitAccount: debitAcc,
          creditAccount: 'Output GST A/c',
          amount: gstAmount,
          narration: `Output GST on New Gold Sale ${invoiceNo}`,
          refType: 'NEW_GOLD_SALE_GST',
          refId: sale.id,
          paymentMode: modeUpper,
          user: req.user?.username || 'Admin'
        });
      }

      return { sale };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/gold-trade/bill-design
router.get('/bill-design', (req, res) => {
  const store = getStore();
  ensureTradeCollections(store);
  res.json({ design: store.sales_bill_design });
});

// PUT /api/gold-trade/bill-design
router.put('/bill-design', async (req, res, next) => {
  try {
    const result = await transaction(async (store) => {
      ensureTradeCollections(store);
      store.sales_bill_design = {
        ...store.sales_bill_design,
        ...req.body,
        updated_at: new Date().toISOString()
      };
      return store.sales_bill_design;
    });
    res.json({ design: result });
  } catch (err) {
    next(err);
  }
});

export default router;
