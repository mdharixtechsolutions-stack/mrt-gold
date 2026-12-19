import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { query, isConnectedToMySQL, getStore, persistStore } from '../db.js';
import { requireCrudPermission, requirePermission } from './auth.js';
import { buildBillAuditEntry } from './repayments.js';
import {
  normalizePaymentMode,
  isCashPaymentMode,
  formatPaymentModeLabel,
  resolveSettlementLedger
} from '../utils/paymentModes.js';
import { buildEmiSchedule } from '../utils/emiUtils.js';
import {
  filterListByCompany,
  resolveEntryCompany,
  getCompanyById,
  findCompanyLedger
} from '../utils/companyUtils.js';
import { calculatePledgeAccruedInterest } from '../services/calculationService.js';

function resolveCompanySettlementLedger(ledgers, companyId, mode) {
  const cid = Number(companyId) || 1;
  const scoped = (Array.isArray(ledgers) ? ledgers : []).filter((l) => (Number(l.company_id) || 1) === cid);
  return resolveSettlementLedger(scoped.length > 0 ? scoped : ledgers, mode);
}

const router = Router();

// Configure Multer storage for jewel photos
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    const prefix = file.fieldname === 'customer_photo' ? 'customer-' : 'jewel-';
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, prefix + uniqueSuffix + ext);
  }
});

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif'
]);

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext);
    if (ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype) && safeExt) {
      return cb(null, true);
    }
    return cb(new Error('Only valid image files (.jpg, .jpeg, .png, .webp, .gif) are allowed.'));
  }
});

// POST upload customer photo or one/multiple jewel photos
router.post(
  '/upload-photo',
  upload.fields([
    { name: 'jewel_photo', maxCount: 8 },
    { name: 'customer_photo', maxCount: 1 },
    { name: 'photo', maxCount: 1 }
  ]),
  (req, res) => {
    try {
      const filesObj = req.files || {};
      const customerFiles = filesObj.customer_photo || [];
      const jewelFiles = filesObj.jewel_photo || [];
      const genericFiles = filesObj.photo || [];
      const allFiles = [...customerFiles, ...jewelFiles, ...genericFiles];

      if (allFiles.length === 0) {
        return res.status(400).json({ error: 'No image file uploaded' });
      }

      const photoUrls = allFiles.map((f) => `/uploads/${f.filename}`);
      return res.json({
        message: 'Photo uploaded successfully',
        filename: allFiles[0].filename,
        photo_url: photoUrls[0],
        photo_urls: photoUrls
      });
    } catch (err) {
      console.error('Upload error:', err);
      return res.status(500).json({ error: 'Failed to process image upload' });
    }
  }
);

// GET live gold rates
router.get('/gold-rates', (req, res) => {
  const store = getStore();
  res.json(store.goldRates);
});

// PUT update live gold & silver benchmark rates (preserves previous rates for market-drop & LTV alerts)
router.put('/gold-rates', requirePermission(['masters', 'settings']), (req, res) => {
  const { rate24k, rate22k, rate18k, silverRate10g, safeLtvThreshold } = req.body || {};
  const store = getStore();
  const prev = store.goldRates || {};

  const next24 = rate24k !== undefined && Number(rate24k) > 0 ? Number(rate24k) : Number(prev.rate24k || 7850);
  const next22 = rate22k !== undefined && Number(rate22k) > 0 ? Number(rate22k) : Number(prev.rate22k || 7200);
  const next18 = rate18k !== undefined && Number(rate18k) > 0 ? Number(rate18k) : Number(prev.rate18k || 5890);
  const nextSilver = silverRate10g !== undefined && Number(silverRate10g) > 0 ? Number(silverRate10g) : Number(prev.silverRate10g || 960);
  const nextSafeLtv =
    safeLtvThreshold !== undefined && Number(safeLtvThreshold) >= 40 && Number(safeLtvThreshold) <= 95
      ? Number(safeLtvThreshold)
      : Number(prev.safeLtvThreshold || 75);

  // Preserve previous rate when rate actually changes
  if (next24 !== Number(prev.rate24k)) prev.previousRate24k = Number(prev.rate24k || next24);
  if (next22 !== Number(prev.rate22k)) prev.previousRate22k = Number(prev.rate22k || next22);
  if (next18 !== Number(prev.rate18k)) prev.previousRate18k = Number(prev.rate18k || next18);
  if (nextSilver !== Number(prev.silverRate10g)) prev.previousSilverRate10g = Number(prev.silverRate10g || nextSilver);

  prev.rate24k = next24;
  prev.rate22k = next22;
  prev.rate18k = next18;
  prev.silverRate10g = nextSilver;
  prev.safeLtvThreshold = nextSafeLtv;
  prev.updatedAt = new Date().toISOString();

  if (!Array.isArray(prev.rateHistory)) prev.rateHistory = [];
  const todayStr = new Date().toISOString().split('T')[0];
  const existingIdx = prev.rateHistory.findIndex((r) => r.date === todayStr);
  const histEntry = { date: todayStr, rate24k: next24, rate22k: next22, rate18k: next18, silverRate10g: nextSilver };
  if (existingIdx !== -1) prev.rateHistory[existingIdx] = histEntry;
  else prev.rateHistory.push(histEntry);
  if (prev.rateHistory.length > 14) prev.rateHistory = prev.rateHistory.slice(-14);

  store.goldRates = prev;
  persistStore();

  res.json({
    message: 'Daily gold & silver benchmark rates synced across valuation & LTV alerts',
    rates: store.goldRates
  });
});

function buildEnrichedPledge(pledge, store) {
  const customer = store.customers.find((c) => c.id === pledge.customer_id);
  const scheme = store.schemes.find((s) => s.id === pledge.scheme_id);
  const repledge = pledge.repledge_id
    ? store.repledges.find((r) => r.id === pledge.repledge_id)
    : store.repledges.find((r) => r.pledge_id === pledge.id && r.status === 'active') || null;
  const repayments = (store.repayments || []).filter((r) => r.pledge_id === pledge.id);

  // Calculate accrued interest to date using unified scheme/slab/finish-month rules
  const loanDateStr = pledge.loan_date || pledge.disbursement_date || new Date().toISOString().split('T')[0];
  const todayIso = new Date().toISOString().split('T')[0];
  const monthlyRate = Number(pledge.interest_rate_monthly || scheme?.interest_rate_monthly || 1.5);

  const activeRepayments = repayments.filter((r) => r.bill_status !== 'cancelled');
  const totalInterestPaid = activeRepayments.reduce((sum, r) => sum + Number(r.interest_paid || 0), 0);
  const totalPrincipalPaid = activeRepayments.reduce((sum, r) => sum + Number(r.principal_paid || 0), 0);

  const resetDateStr = pledge.interest_reset_date || pledge.last_interest_paid_until || null;
  const effectiveInterestStartDate = resetDateStr && resetDateStr >= loanDateStr ? resetDateStr : loanDateStr;
  const isResetActive = Boolean(resetDateStr && resetDateStr >= loanDateStr);
  const interestPaidAfterReset = isResetActive
    ? activeRepayments
        .filter((r) => {
          if (pledge.interest_reset_at && r.created_at) return r.created_at > pledge.interest_reset_at;
          return String(r.payment_date || '') > resetDateStr;
        })
        .reduce((sum, r) => sum + Number(r.interest_paid || 0), 0)
    : totalInterestPaid;

  const accruedCalc = calculatePledgeAccruedInterest({
    principal: Number(pledge.current_principal_balance ?? pledge.loan_amount ?? 0),
    loanDate: effectiveInterestStartDate,
    paymentDate: todayIso,
    pledgeMonthlyRate: monthlyRate,
    scheme: scheme || {},
    interestMethod: isResetActive ? 'post' : (pledge.interest_method || 'post'),
    advanceInterestDeducted: isResetActive ? 0 : Number(pledge.advance_interest_deducted || 0),
    pastInterestPaid: interestPaidAfterReset
  });
  const daysElapsed = accruedCalc.totalDays;
  const accruedInterest = Math.max(0, Number(accruedCalc.calculatedInterest || 0));

  const normalizedJewelPhotos = Array.isArray(pledge.jewel_photos) && pledge.jewel_photos.length > 0
    ? pledge.jewel_photos.filter(Boolean)
    : (pledge.jewel_photo_url ? [pledge.jewel_photo_url] : []);

  const resolvedCustomerPhoto = pledge.customer_photo_url || customer?.photo_url || '';
  const resolvedCustomerThumb = pledge.customer_thumb_url || customer?.thumb_url || '';

  // Live mark-to-market gold valuation & real-time LTV alert calculation
  const itemsList = Array.isArray(pledge.items) ? pledge.items : [];
  const activeItems = itemsList.filter((it) => it.status !== 'released');
  const releasedItems = itemsList.filter((it) => it.status === 'released');
  const activeNetWeight = activeItems.length > 0
    ? Number(activeItems.reduce((sum, it) => sum + Number(it.net_weight || 0), 0).toFixed(3))
    : Number(pledge.net_weight || 0);

  const purityUpper = String(pledge.purity_karat || '22K').toUpperCase();
  const liveRatePerGram = purityUpper.includes('24')
    ? Number(store.goldRates?.rate24k || 7850)
    : purityUpper.includes('18')
      ? Number(store.goldRates?.rate18k || 5890)
      : purityUpper.includes('SILVER')
        ? Math.round(Number(store.goldRates?.silverRate10g || 960) / 10)
        : Number(store.goldRates?.rate22k || 7200);
  const liveMarketValuation = Math.round(activeNetWeight * liveRatePerGram);
  const currentPrincipal = Number(pledge.current_principal_balance ?? pledge.loan_amount ?? 0);
  const liveLtvPercent =
    liveMarketValuation > 0 && pledge.status !== 'closed' && pledge.status !== 'auctioned'
      ? Number(((currentPrincipal / liveMarketValuation) * 100).toFixed(1))
      : 0;
  const safeLtvThreshold = Number(store.goldRates?.safeLtvThreshold || 75);
  const pledgeLtvCap = Math.min(90, Math.max(50, Number(pledge.ltv_percent || safeLtvThreshold)));
  const isActiveExposure = pledge.status !== 'closed' && pledge.status !== 'auctioned' && pledge.status !== 'cancelled';
  const isLtvBreach = isActiveExposure && liveLtvPercent > safeLtvThreshold;
  const maxLiveEligibleLoan = isActiveExposure ? Math.round(liveMarketValuation * (pledgeLtvCap / 100)) : 0;
  const availableTopupAmount = isActiveExposure ? Math.max(0, maxLiveEligibleLoan - currentPrincipal) : 0;
  const safeMaxPrincipal = isActiveExposure ? Math.floor(liveMarketValuation * (safeLtvThreshold / 100)) : 0;
  const marginShortfallPrincipal = isActiveExposure ? Math.max(0, currentPrincipal - safeMaxPrincipal) : 0;
  const originationRate = Number(pledge.market_rate_per_gram || liveRatePerGram);
  const isRateDrop = isActiveExposure && liveRatePerGram < originationRate;
  const branch = (store.locations || []).find((loc) => Number(loc.id) === Number(pledge.location_id || 1));
  const company = getCompanyById(store, pledge.company_id);

  return {
    ...pledge,
    company_id: company.id,
    company_name: pledge.company_name || company.company_name,
    company_info: {
      id: company.id,
      company_name: company.company_name,
      short_code: company.short_code || '',
      tagline: company.tagline || '',
      address: company.address || '',
      phone: company.phone || '',
      email: company.email || '',
      upi_id: company.upi_id || '',
      license_no: company.license_no || '',
      gst_no: company.gst_no || '',
      logo_url: company.logo_url || ''
    },
    customer,
    customer_code: customer?.customer_code || `CUST-${1000 + Number(pledge.customer_id || 0)}`,
    customer_name: customer?.full_name || 'Unknown',
    customer_phone: customer?.phone || '',
    customer_secondary_phone: customer?.secondary_phone || '',
    customer_email: customer?.email || '',
    customer_address: customer?.address || '',
    customer_city: customer?.city || 'Chennai',
    customer_state: customer?.state || 'Tamil Nadu',
    customer_pincode: customer?.pincode || '',
    customer_aadhaar: customer?.aadhaar_number || '',
    customer_pan: customer?.pan_number || '',
    customer_kyc_status: customer?.kyc_status || 'verified',
    customer_photo: resolvedCustomerPhoto,
    customer_photo_url: resolvedCustomerPhoto,
    customer_thumb_url: resolvedCustomerThumb,
    customer_relative: `${customer?.relative_relation || 'S/O'} ${customer?.relative_name || ''}`.trim(),
    jewel_photos: normalizedJewelPhotos,
    jewel_photo_url: normalizedJewelPhotos[0] || pledge.jewel_photo_url || '',
    customer_signature_url: pledge.customer_signature_url || '',
    document_checklist: pledge.document_checklist || {
      id_proof: true,
      address_proof: true,
      jewel_photo: normalizedJewelPhotos.length > 0,
      signed_receipt: Boolean(pledge.customer_signature_url)
    },
    branch_name: branch?.location_name || 'Main Branch',
    payment_mode: normalizePaymentMode(pledge.payment_mode || 'cash'),
    transaction_ref: pledge.transaction_ref || '',
    loan_repayment_type: pledge.loan_repayment_type === 'emi' ? 'emi' : 'interest',
    repayment_type: pledge.loan_repayment_type === 'emi' ? 'emi' : 'interest',
    emi_tenure_months: Number(pledge.emi_tenure_months || 0),
    tenure_months: Number(pledge.emi_tenure_months || 0),
    emi_amount: Number(pledge.emi_amount || 0),
    emi_schedule: Array.isArray(pledge.emi_schedule) ? pledge.emi_schedule : [],
    part_release_history: Array.isArray(pledge.part_release_history) ? pledge.part_release_history : [],
    topup_history: Array.isArray(pledge.topup_history) ? pledge.topup_history : [],
    margin_call_history: Array.isArray(pledge.margin_call_history) ? pledge.margin_call_history : [],
    active_items_count: activeItems.length,
    released_items_count: releasedItems.length,
    scheme_name: scheme?.scheme_name || 'Standard Monthly',
    scheme_type: scheme?.calc_type || 'monthly',
    scheme_annual_rate: scheme?.interest_rate_annual || Number(monthlyRate) * 12,
    finish_month: accruedCalc.finishMonth || scheme?.finish_month || null,
    finish_month_after_int_pct: accruedCalc.afterIntPct || Number(scheme?.finish_month_after_int_pct || 0),
    post_finish_applied: accruedCalc.postFinishApplied,
    effective_monthly_rate: accruedCalc.effectiveMonthlyRate,
    repledge_info: repledge,
    repayments,
    total_interest_paid: totalInterestPaid,
    total_principal_paid: totalPrincipalPaid,
    bill_status: pledge.bill_status || (pledge.status === 'cancelled' ? 'cancelled' : 'active'),
    audit_trail: Array.isArray(pledge.audit_trail) ? pledge.audit_trail : [],
    renewal_count: Number(pledge.renewal_count || 0),
    renewal_history: Array.isArray(pledge.renewal_history) ? pledge.renewal_history : [],
    live_rate_per_gram: liveRatePerGram,
    live_market_valuation: liveMarketValuation,
    live_ltv_percent: liveLtvPercent,
    safe_ltv_threshold: safeLtvThreshold,
    is_ltv_breach: isLtvBreach,
    is_rate_drop: isRateDrop,
    max_live_eligible_loan: maxLiveEligibleLoan,
    available_topup_amount: availableTopupAmount,
    safe_max_principal: safeMaxPrincipal,
    margin_shortfall_principal: marginShortfallPrincipal,
    days_elapsed: daysElapsed,
    accrued_interest: accruedInterest,
    total_outstanding: Number(pledge.current_principal_balance) + accruedInterest,
    loan_date: pledge.loan_date || pledge.disbursement_date,
    doc_charges: Number(pledge.doc_charges ?? pledge.doc_fee ?? 50),
    doc_fee: Number(pledge.doc_charges ?? pledge.doc_fee ?? 50),
    appraisal_fee: Number(pledge.appraisal_fee || 0),
    interest_method: pledge.interest_method === 'pre' ? 'pre' : 'post',
    advance_interest_deducted: Number(pledge.advance_interest_deducted || 0),
    weight_capture_mode: pledge.weight_capture_mode || 'manual',
    scale_model: pledge.scale_model || '',
    scale_reading_at: pledge.scale_reading_at || null
  };
}

// GET all pledges with filtering
router.get('/', (req, res) => {
  try {
    const { status, search, customerId } = req.query;
    const store = getStore();

    let list = filterListByCompany(store.pledges, req, store);

    if (status && status !== 'all') {
      list = list.filter((p) => p.status === status);
    }

    if (customerId) {
      list = list.filter((p) => p.customer_id === Number(customerId));
    }

    const enriched = list.map((pledge) => buildEnrichedPledge(pledge, store));

    if (search) {
      const q = search.toLowerCase();
      return res.json(
        enriched.filter(
          (p) =>
            p.pledge_no?.toLowerCase().includes(q) ||
            p.customer_name?.toLowerCase().includes(q) ||
            p.customer_code?.toLowerCase().includes(q) ||
            p.customer_phone?.includes(q) ||
            p.vault_location?.toLowerCase().includes(q) ||
            p.item_summary?.toLowerCase().includes(q)
        )
      );
    }

    return res.json(enriched);
  } catch (err) {
    console.error('Fetch pledges error:', err);
    return res.status(500).json({ error: 'Failed to retrieve pledges' });
  }
});

// GET pledge details by ID
router.get('/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();

    const pledge = store.pledges.find((p) => p.id === id);
    if (!pledge) {
      return res.status(404).json({ error: 'Pledge packet not found' });
    }

    const enriched = buildEnrichedPledge(pledge, store);
    const scheme = store.schemes.find((s) => s.id === pledge.scheme_id);

    return res.json({
      ...enriched,
      scheme,
      repledge: enriched.repledge_info
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to retrieve pledge' });
  }
});

// POST create a new pledge (Appraisal + Barcode packet generation + Dual Images)
router.post('/', (req, res) => {
  try {
    const {
      customer_id,
      scheme_id,
      loan_date,
      due_date: passedDueDate,
      items = [],
      purity_karat = '22K',
      gross_weight,
      stone_weight = 0,
      net_weight,
      market_rate_per_gram,
      market_valuation,
      ltv_percent = 75,
      loan_amount,
      processing_fee = 0,
      doc_charges = 50,
      doc_fee,
      appraisal_fee = 0,
      interest_method = 'post',
      vault_location = 'Vault-A / Shelf-1',
      customer_photo_url = '',
      customer_thumb_url = '',
      jewel_photo_url = '',
      jewel_photos = [],
      customer_signature_url = '',
      document_checklist = null,
      location_id = 1,
      company_id = null,
      payment_mode = 'cash',
      transaction_ref = '',
      loan_repayment_type = 'interest',
      emi_tenure_months = null,
      notes = '',
      weight_capture_mode = 'manual',
      scale_model = '',
      scale_reading_at = null
    } = req.body;

    if (!customer_id || !loan_amount || !net_weight) {
      return res.status(400).json({ error: 'Customer, loan amount and net weight are required' });
    }

    const store = getStore();
    const resolvedCompany = resolveEntryCompany(req, store, company_id);
    if (resolvedCompany.error) {
      return res.status(resolvedCompany.status || 403).json({ error: resolvedCompany.error });
    }
    const company = resolvedCompany.company;

    const customer = store.customers.find((c) => c.id === Number(customer_id));
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    // Persist newly captured/uploaded Customer Image & Thumb onto customer profile
    if (customer_photo_url && String(customer_photo_url).trim()) {
      customer.photo_url = String(customer_photo_url).trim();
    }
    if (customer_thumb_url && String(customer_thumb_url).trim()) {
      customer.thumb_url = String(customer_thumb_url).trim();
    }

    const scheme = store.schemes.find((s) => s.id === Number(scheme_id)) || store.schemes[0];
    const cleanMode = normalizePaymentMode(payment_mode);
    const rawRepaymentType = req.body.loan_repayment_type !== undefined ? req.body.loan_repayment_type : req.body.repayment_type;
    const cleanRepaymentType = String(rawRepaymentType || 'interest').toLowerCase() === 'emi' ? 'emi' : 'interest';
    const cleanInterestMethod = String(interest_method || 'post').toLowerCase() === 'pre' ? 'pre' : 'post';
    const rawTenureMonths = req.body.emi_tenure_months !== undefined ? req.body.emi_tenure_months : req.body.tenure_months;
    const cleanTenureMonths = Math.max(
      1,
      Math.min(60, Math.round(Number(rawTenureMonths) || Number(scheme?.max_tenure_months) || 12))
    );

    const nextId = store.pledges.length > 0 ? Math.max(...store.pledges.map((p) => p.id)) + 1 : 1;
    const companyPledgeCount = store.pledges.filter((p) => (Number(p.company_id) || 1) === company.id).length + 1;
    const packetSerial = String(companyPledgeCount).padStart(4, '0');
    const pktPrefix = String(company.pledge_prefix || store.settings?.prefix_settings?.pledge_prefix || store.settings?.auto_barcode_prefix || 'PKT').trim().toUpperCase();
    const year = new Date().getFullYear();
    const pledge_no = `${pktPrefix}-${year}-${packetSerial}`;
    const packet_barcode = `${pktPrefix}${year}${packetSerial}BARCODE`;

    const normalizeDateIso = (raw) => {
      if (!raw) return '';
      const clean = String(raw).split('T')[0].trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(clean) && !Number.isNaN(new Date(`${clean}T00:00:00`).getTime())) {
        return clean;
      }
      const dmy = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (dmy) {
        const iso = `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
        if (!Number.isNaN(new Date(`${iso}T00:00:00`).getTime())) return iso;
      }
      return '';
    };

    const cleanLoanDate = normalizeDateIso(loan_date) || new Date().toISOString().split('T')[0];
    const disbursement_date = cleanLoanDate;

    let due_date = normalizeDateIso(passedDueDate);
    if (!due_date) {
      const dueDateObj = new Date(`${cleanLoanDate}T00:00:00`);
      dueDateObj.setMonth(dueDateObj.getMonth() + (cleanRepaymentType === 'emi' ? cleanTenureMonths : (scheme.max_tenure_months || 12)));
      due_date = dueDateObj.toISOString().split('T')[0];
    }

    const gross = Math.max(0, Number(gross_weight) || 0);
    const stone = Math.max(0, Number(stone_weight) || 0);
    const net = net_weight !== undefined && net_weight !== '' && net_weight !== null
      ? Math.max(0, Number(net_weight) || 0)
      : Math.max(0, gross - stone);

    const goldRate =
      Number(market_rate_per_gram) ||
      (purity_karat === '24K' ? store.goldRates.rate24k : purity_karat === '18K' ? store.goldRates.rate18k : store.goldRates.rate22k);
    const valuation = Number(market_valuation) || Math.round(net * goldRate);
    const maxLoan = Math.round(valuation * (Number(ltv_percent) / 100));
    const principal = Number(loan_amount);
    const procFee = Number(processing_fee) || 0;
    const docChg = Number(doc_charges !== undefined ? doc_charges : (doc_fee !== undefined ? doc_fee : 50)) || 0;
    const appFee = Number(appraisal_fee || 0);

    const emiPlan = cleanRepaymentType === 'emi'
      ? buildEmiSchedule({
        principal,
        monthlyRatePercent: Number(scheme.interest_rate_monthly),
        tenureMonths: cleanTenureMonths,
        startDate: disbursement_date
      })
      : null;

    let advanceInterest = 0;
    if (cleanInterestMethod === 'pre') {
      advanceInterest = cleanRepaymentType === 'emi'
        ? (emiPlan?.schedule?.[0]?.interest_component || Math.round(principal * (Number(scheme.interest_rate_monthly) / 100)))
        : Math.round(principal * (Number(scheme.interest_rate_monthly) / 100));
    }

    const netDisbursed = Math.max(0, principal - procFee - docChg - appFee - advanceInterest);

    const summaryParts =
      items.length > 0
        ? items.map((it) => `${it.quantity || 1} ${it.item_type || it.item_description || 'Item'}`).join(', ')
        : `${gross.toFixed(2)}g Gold Ornaments`;

    const formattedItems = items.map((it, idx) => ({
      id: idx + 1,
      item_type: it.item_type || 'Ornament',
      item_description: it.item_description || `${purity_karat} Gold Item`,
      quantity: Number(it.quantity) || 1,
      gross_weight: Number(it.gross_weight) || 0,
      stone_weight: Number(it.stone_weight) || 0,
      net_weight: Number(it.net_weight) || 0,
      purity: it.purity || purity_karat,
      damage: String(it.damage || it.damage_condition || it.item_condition || 'None / Good Condition').trim(),
      weight_capture_mode: it.weight_capture_mode || weight_capture_mode || 'manual',
      scale_reading_at: it.scale_reading_at || (weight_capture_mode === 'scale' ? new Date().toISOString() : null),
      status: 'active'
    }));

    const cleanedJewelPhotos = Array.isArray(jewel_photos)
      ? jewel_photos.filter((u) => typeof u === 'string' && u.trim().length > 0)
      : [];
    if (cleanedJewelPhotos.length === 0 && jewel_photo_url) {
      cleanedJewelPhotos.push(jewel_photo_url);
    }

    const branchId = Number(location_id) || 1;
    const newPledge = {
      id: nextId,
      pledge_no,
      company_id: company.id,
      company_name: company.company_name,
      customer_id: Number(customer_id),
      scheme_id: scheme.id,
      loan_date: cleanLoanDate,
      disbursement_date: cleanLoanDate,
      due_date,
      purity_karat,
      gross_weight: gross,
      stone_weight: stone,
      net_weight: net,
      market_rate_per_gram: goldRate,
      market_valuation: valuation,
      ltv_percent: Number(ltv_percent),
      max_eligible_loan: maxLoan,
      loan_amount: principal,
      current_principal_balance: principal,
      interest_rate_monthly: Number(scheme.interest_rate_monthly),
      processing_fee: procFee,
      doc_charges: docChg,
      doc_fee: docChg,
      appraisal_fee: appFee,
      interest_method: cleanInterestMethod,
      customer_photo_url: customer_photo_url || customer.photo_url || '',
      customer_thumb_url: customer_thumb_url || customer.thumb_url || '',
      advance_interest_deducted: advanceInterest,
      net_disbursed_amount: netDisbursed,
      payment_mode: cleanMode,
      transaction_ref: String(transaction_ref || '').trim(),
      loan_repayment_type: cleanRepaymentType,
      emi_tenure_months: cleanRepaymentType === 'emi' ? cleanTenureMonths : 0,
      emi_amount: emiPlan ? emiPlan.emi_amount : 0,
      emi_schedule: emiPlan ? emiPlan.schedule : [],
      part_release_history: [],
      packet_barcode,
      vault_location,
      customer_photo_url: customer_photo_url || customer.photo_url || '',
      jewel_photo_url: cleanedJewelPhotos[0] || '',
      jewel_photos: cleanedJewelPhotos,
      customer_signature_url: typeof customer_signature_url === 'string' ? customer_signature_url : '',
      document_checklist: document_checklist && typeof document_checklist === 'object'
        ? document_checklist
        : { id_proof: true, address_proof: true, jewel_photo: cleanedJewelPhotos.length > 0, signed_receipt: Boolean(customer_signature_url) },
      location_id: branchId,
      status: 'active',
      item_summary: summaryParts,
      items: formattedItems,
      weight_capture_mode: String(weight_capture_mode || 'manual'),
      scale_model: String(scale_model || ''),
      scale_reading_at: scale_reading_at || (weight_capture_mode === 'scale' ? new Date().toISOString() : null),
      repledge_id: null,
      notes,
      created_at: new Date().toISOString()
    };

    store.pledges.unshift(newPledge);

    // Sync Company-Scoped Accounts Ledgers (Cash vs Bank/UPI/Card) & Vouchers in real time on loan disbursement
    const settlementLedger = resolveCompanySettlementLedger(store.ledgers, company.id, cleanMode);
    const principalLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
    const feeLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('processing fee') || String(l.name || '').toLowerCase().includes('fee'));
    if (settlementLedger) settlementLedger.current_balance = Number(settlementLedger.current_balance || 0) - netDisbursed;
    if (principalLedger) principalLedger.current_balance = Number(principalLedger.current_balance || 0) + principal;
    const totalFees = procFee + docChg + appFee;
    if (feeLedger && totalFees > 0) feeLedger.current_balance = Number(feeLedger.current_balance || 0) + totalFees;
    const intLedger = findCompanyLedger(store.ledgers, company.id, (l) => {
      const n = String(l.name || '').toLowerCase();
      return n.includes('interest yield') || n.includes('interest income');
    });
    if (cleanInterestMethod === 'pre' && advanceInterest > 0 && intLedger) {
      intLedger.current_balance = Number(intLedger.current_balance || 0) + advanceInterest;
    }

    // Sync branch-level cash/bank balance tracker
    if (isCashPaymentMode(cleanMode)) {
      if (store.branchCashBalances) {
        store.branchCashBalances[branchId] = Number(store.branchCashBalances[branchId] || 0) - netDisbursed;
      }
    } else if (store.branchBankBalances) {
      store.branchBankBalances[branchId] = Number(store.branchBankBalances[branchId] || 0) - netDisbursed;
    }

    if (Array.isArray(store.vouchers)) {
      let nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
      const vchPrefix = String(company.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      const settlementName = settlementLedger?.name || (isCashPaymentMode(cleanMode) ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c');
      store.vouchers.unshift({
        id: nextVchId++,
        voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
        company_id: company.id,
        company_name: company.company_name,
        date: cleanLoanDate,
        type: 'Payment',
        debit_ledger: principalLedger?.name || 'Gold Loan Principal Advance',
        credit_ledger: settlementName,
        amount: principal,
        mode: formatPaymentModeLabel(cleanMode),
        ref_no: transaction_ref ? `${pledge_no} / ${transaction_ref}` : pledge_no,
        party: customer.full_name,
        narration: `[${company.short_code || company.company_name}] ${cleanRepaymentType === 'emi' ? 'EMI ' : ''}Loan principal disbursed via ${formatPaymentModeLabel(cleanMode)} for ${net}g net gold (${pledge_no})`
      });
      if (cleanInterestMethod === 'pre' && advanceInterest > 0) {
        store.vouchers.unshift({
          id: nextVchId++,
          voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
          company_id: company.id,
          company_name: company.company_name,
          date: cleanLoanDate,
          type: 'Receipt',
          debit_ledger: settlementName,
          credit_ledger: intLedger?.name || 'Gold Loan Interest Yield Income',
          amount: advanceInterest,
          mode: formatPaymentModeLabel(cleanMode),
          ref_no: `${pledge_no} / PRE-INT`,
          party: customer.full_name,
          narration: `[Pre-Interest] Advance Month-1 interest deducted on ${pledge_no}`
        });
      }
      if (totalFees > 0) {
        store.vouchers.unshift({
          id: nextVchId++,
          voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
          company_id: company.id,
          company_name: company.company_name,
          date: cleanLoanDate,
          type: 'Receipt',
          debit_ledger: settlementName,
          credit_ledger: feeLedger?.name || 'Doc & Appraisal Fee Income',
          amount: totalFees,
          mode: formatPaymentModeLabel(cleanMode),
          ref_no: `${pledge_no} / FEE`,
          party: customer.full_name,
          narration: `[Fees] Doc (₹${docChg}) & Appraisal (₹${appFee}) collected on ${pledge_no}`
        });
      }
    }

    return res.status(201).json({
      message: 'Pawn packet created and loan disbursed successfully',
      pledge: buildEnrichedPledge(newPledge, store)
    });
  } catch (err) {
    console.error('Create pledge error:', err);
    return res.status(500).json({ error: 'Failed to create pledge packet' });
  }
});

// PUT update pledge (Full Loan Edit matching Loan Entry + real-time Accounts & Audit sync)
router.put('/:id', requireCrudPermission('pledge', 'edit'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid pledge ID' });
    }

    const store = getStore();
    const idx = store.pledges.findIndex((p) => p.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Pledge packet not found' });
    }

    const existing = store.pledges[idx];
    const body = req.body || {};

    // Validate staff access to existing company AND target company
    const oldCompanyCheck = resolveEntryCompany(req, store, existing.company_id || 1);
    if (oldCompanyCheck.error) {
      return res.status(oldCompanyCheck.status || 403).json({ error: oldCompanyCheck.error });
    }
    const targetCompanyId = body.company_id !== undefined ? Number(body.company_id) : (Number(existing.company_id) || 1);
    const targetCompanyCheck = resolveEntryCompany(req, store, targetCompanyId);
    if (targetCompanyCheck.error) {
      return res.status(targetCompanyCheck.status || 403).json({ error: targetCompanyCheck.error });
    }
    const oldCompany = oldCompanyCheck.company;
    const newCompany = targetCompanyCheck.company;

    // Resolve customer
    const targetCustomerId = body.customer_id !== undefined ? Number(body.customer_id) : Number(existing.customer_id);
    const customer = store.customers.find((c) => c.id === targetCustomerId);
    if (!customer) {
      return res.status(404).json({ error: 'Selected customer not found' });
    }

    // Update customer photo if provided
    const nextCustomerPhoto =
      body.customer_photo_url !== undefined
        ? String(body.customer_photo_url || '').trim()
        : (existing.customer_photo_url || customer.photo_url || '');
    if (body.customer_photo_url && String(body.customer_photo_url).trim()) {
      customer.photo_url = String(body.customer_photo_url).trim();
    }
    const nextCustomerThumb =
      body.customer_thumb_url !== undefined
        ? String(body.customer_thumb_url || '').trim()
        : (existing.customer_thumb_url || customer.thumb_url || '');
    if (body.customer_thumb_url && String(body.customer_thumb_url).trim()) {
      customer.thumb_url = String(body.customer_thumb_url).trim();
    }

    // Resolve scheme & repayment plan
    const targetSchemeId = body.scheme_id !== undefined ? Number(body.scheme_id) : Number(existing.scheme_id);
    const scheme = store.schemes.find((s) => s.id === targetSchemeId) || store.schemes.find((s) => s.id === existing.scheme_id) || store.schemes[0];

    const cleanMode = body.payment_mode !== undefined
      ? normalizePaymentMode(body.payment_mode)
      : normalizePaymentMode(existing.payment_mode || 'cash');
    const oldMode = normalizePaymentMode(existing.payment_mode || 'cash');

    const reqRepaymentType = body.loan_repayment_type !== undefined ? body.loan_repayment_type : body.repayment_type;
    const cleanRepaymentType = reqRepaymentType !== undefined
      ? (String(reqRepaymentType).toLowerCase() === 'emi' ? 'emi' : 'interest')
      : (String(existing.loan_repayment_type || 'interest').toLowerCase() === 'emi' ? 'emi' : 'interest');

    const reqTenureMonths = body.emi_tenure_months !== undefined ? body.emi_tenure_months : body.tenure_months;
    const cleanTenureMonths = reqTenureMonths !== undefined
      ? Math.max(1, Math.min(60, Math.round(Number(reqTenureMonths) || Number(scheme?.max_tenure_months) || 12)))
      : (Number(existing.emi_tenure_months) || Number(scheme?.max_tenure_months) || 12);

    const purity_karat = body.purity_karat !== undefined ? String(body.purity_karat) : (existing.purity_karat || '22K');

    // Items & weights
    let nextItems = Array.isArray(existing.items) ? existing.items : [];
    if (Array.isArray(body.items) && body.items.length > 0) {
      nextItems = body.items.map((it, itemIdx) => ({
        id: Number(it.id) || itemIdx + 1,
        item_type: String(it.item_type || 'Ornament').trim(),
        item_description: String(it.item_description || `${it.purity || purity_karat} Gold Item`).trim(),
        quantity: Math.max(1, Number(it.quantity) || 1),
        gross_weight: Math.max(0, Number(it.gross_weight) || 0),
        stone_weight: Math.max(0, Number(it.stone_weight) || 0),
        net_weight: Math.max(0, Number(it.net_weight) || Math.max(0, (Number(it.gross_weight) || 0) - (Number(it.stone_weight) || 0))),
        purity: String(it.purity || purity_karat),
        damage: String(it.damage || it.damage_condition || it.item_condition || 'None / Good Condition').trim(),
        weight_capture_mode: it.weight_capture_mode || (body.weight_capture_mode !== undefined ? body.weight_capture_mode : 'manual'),
        scale_reading_at: it.scale_reading_at || null,
        status: it.status === 'released' ? 'released' : 'active'
      }));
    }

    const activeItems = nextItems.filter((it) => it.status !== 'released');
    const itemsGross = activeItems.reduce((sum, it) => sum + Number(it.gross_weight || 0), 0);
    const itemsStone = activeItems.reduce((sum, it) => sum + Number(it.stone_weight || 0), 0);
    const itemsNet = activeItems.reduce((sum, it) => sum + Number(it.net_weight || 0), 0);

    const gross = body.gross_weight !== undefined ? Math.max(0, Number(body.gross_weight)) : (activeItems.length > 0 ? Number(itemsGross.toFixed(2)) : Number(existing.gross_weight || 0));
    const stone = body.stone_weight !== undefined ? Math.max(0, Number(body.stone_weight)) : (activeItems.length > 0 ? Number(itemsStone.toFixed(2)) : Number(existing.stone_weight || 0));
    const net = body.net_weight !== undefined ? Math.max(0, Number(body.net_weight)) : (activeItems.length > 0 ? Number(itemsNet.toFixed(2)) : Math.max(0, Number((gross - stone).toFixed(2))));

    if (net <= 0) {
      return res.status(400).json({ error: 'Net gold weight must be greater than zero' });
    }

    const goldRate = body.market_rate_per_gram !== undefined
      ? Math.max(1, Number(body.market_rate_per_gram))
      : Number(existing.market_rate_per_gram || (purity_karat === '24K' ? store.goldRates.rate24k : purity_karat === '18K' ? store.goldRates.rate18k : store.goldRates.rate22k));
    const valuation = body.market_valuation !== undefined ? Math.max(0, Math.round(Number(body.market_valuation))) : Math.round(net * goldRate);
    const ltv = body.ltv_percent !== undefined ? Math.max(1, Math.min(100, Number(body.ltv_percent))) : Number(existing.ltv_percent || 75);
    const maxLoan = Math.round(valuation * (ltv / 100));

    const oldPrincipal = Number(existing.loan_amount || 0);
    const newPrincipal = body.loan_amount !== undefined ? Math.round(Number(body.loan_amount)) : oldPrincipal;
    if (!Number.isFinite(newPrincipal) || newPrincipal <= 0) {
      return res.status(400).json({ error: 'Sanctioned loan amount must be greater than zero' });
    }

    const oldProcFee = Number(existing.processing_fee || 0);
    const oldDocChg = Number(existing.doc_charges || existing.doc_fee || 0);
    const oldAppFee = Number(existing.appraisal_fee || 0);
    const procFee = body.processing_fee !== undefined ? Math.max(0, Math.round(Number(body.processing_fee))) : oldProcFee;
    const docChg = body.doc_charges !== undefined ? Math.max(0, Math.round(Number(body.doc_charges))) : (body.doc_fee !== undefined ? Math.max(0, Math.round(Number(body.doc_fee))) : oldDocChg);
    const appFee = body.appraisal_fee !== undefined ? Math.max(0, Math.round(Number(body.appraisal_fee))) : oldAppFee;
    const cleanInterestMethod = body.interest_method !== undefined
      ? (String(body.interest_method).toLowerCase() === 'pre' ? 'pre' : 'post')
      : (existing.interest_method === 'pre' ? 'pre' : 'post');

    const nextLoanDate = body.loan_date
      ? String(body.loan_date).split('T')[0]
      : (body.disbursement_date ? String(body.disbursement_date).split('T')[0] : (existing.loan_date || existing.disbursement_date));

    const principalDelta = newPrincipal - oldPrincipal;
    const oldCurrentBalance = Number(existing.current_principal_balance ?? oldPrincipal);
    const nextCurrentBalance = body.current_principal_balance !== undefined
      ? Math.max(0, Math.round(Number(body.current_principal_balance)))
      : Math.max(0, oldCurrentBalance + principalDelta);

    const nextInterestRate = body.interest_rate_monthly !== undefined
      ? Math.max(0.1, Number(body.interest_rate_monthly))
      : (body.scheme_id !== undefined && scheme ? Number(scheme.interest_rate_monthly) : Number(existing.interest_rate_monthly || scheme?.interest_rate_monthly || 1.5));

    // Recalculate due date if explicitly passed or repayment type/tenure changed
    let nextDueDate = body.due_date ? String(body.due_date).trim() : existing.due_date;
    if (!body.due_date && (body.loan_repayment_type !== undefined || body.emi_tenure_months !== undefined || body.scheme_id !== undefined || body.loan_date !== undefined)) {
      const baseDate = new Date(`${nextLoanDate || existing.disbursement_date || new Date().toISOString().split('T')[0]}T00:00:00`);
      if (!Number.isNaN(baseDate.getTime())) {
        baseDate.setMonth(baseDate.getMonth() + (cleanRepaymentType === 'emi' ? cleanTenureMonths : (Number(scheme?.max_tenure_months) || 12)));
        nextDueDate = baseDate.toISOString().split('T')[0];
      }
    }

    // Recalculate EMI schedule when EMI loan settings change, preserving already-paid installments if same count
    let nextEmiAmount = existing.emi_amount || 0;
    let nextEmiSchedule = Array.isArray(existing.emi_schedule) ? existing.emi_schedule : [];
    if (cleanRepaymentType === 'emi') {
      const needsRecalc =
        existing.loan_repayment_type !== 'emi' ||
        newPrincipal !== oldPrincipal ||
        nextInterestRate !== Number(existing.interest_rate_monthly) ||
        cleanTenureMonths !== Number(existing.emi_tenure_months) ||
        nextEmiSchedule.length === 0;
      if (needsRecalc) {
        const prevPaidCount = nextEmiSchedule.filter((row) => row.status === 'paid').length;
        const plan = buildEmiSchedule({
          principal: newPrincipal,
          monthlyRatePercent: nextInterestRate,
          tenureMonths: cleanTenureMonths,
          startDate: nextLoanDate || existing.disbursement_date
        });
        nextEmiAmount = plan.emi_amount;
        nextEmiSchedule = plan.schedule.map((row, rIdx) => (
          rIdx < prevPaidCount
            ? { ...row, status: 'paid', paid_date: nextEmiSchedule[rIdx]?.paid_date || nextLoanDate }
            : row
        ));
      }
    } else {
      nextEmiAmount = 0;
      nextEmiSchedule = [];
    }

    let advanceInterest = 0;
    if (cleanInterestMethod === 'pre') {
      advanceInterest = cleanRepaymentType === 'emi'
        ? (nextEmiSchedule[0]?.interest_component || Math.round(newPrincipal * (nextInterestRate / 100)))
        : Math.round(newPrincipal * (nextInterestRate / 100));
    }
    const oldNetDisbursed = Number(existing.net_disbursed_amount ?? Math.max(0, oldPrincipal - oldProcFee - oldDocChg - oldAppFee - (existing.advance_interest_deducted || 0)));
    const newNetDisbursed = Math.max(0, newPrincipal - procFee - docChg - appFee - advanceInterest);

    // Photos & signature
    let cleanedJewelPhotos = Array.isArray(existing.jewel_photos) ? [...existing.jewel_photos] : [];
    if (Array.isArray(body.jewel_photos)) {
      cleanedJewelPhotos = body.jewel_photos.filter((u) => typeof u === 'string' && u.trim().length > 0);
    } else if (body.jewel_photo_url !== undefined) {
      cleanedJewelPhotos = body.jewel_photo_url ? [String(body.jewel_photo_url)] : [];
    }
    if (cleanedJewelPhotos.length === 0 && body.jewel_photo_url) {
      cleanedJewelPhotos = [String(body.jewel_photo_url)];
    }

    const nextSignature = body.customer_signature_url !== undefined
      ? (typeof body.customer_signature_url === 'string' ? body.customer_signature_url : '')
      : (existing.customer_signature_url || '');

    const nextChecklist = body.document_checklist && typeof body.document_checklist === 'object'
      ? { ...body.document_checklist }
      : (existing.document_checklist || {
        id_proof: true,
        address_proof: true,
        jewel_photo: cleanedJewelPhotos.length > 0,
        signed_receipt: Boolean(nextSignature)
      });

    const summaryParts = activeItems.length > 0
      ? activeItems.map((it) => `${it.quantity || 1} ${it.item_type || it.item_description || 'Item'}`).join(', ')
      : (body.item_summary || existing.item_summary || `${gross.toFixed(2)}g Gold Ornaments`);

    const oldBranchId = Number(existing.location_id) || 1;
    const newBranchId = body.location_id !== undefined ? (Number(body.location_id) || oldBranchId) : oldBranchId;

    // Audit trail entry
    const changeParts = [];
    if (oldPrincipal !== newPrincipal) changeParts.push(`Loan: ₹${oldPrincipal.toLocaleString('en-IN')} → ₹${newPrincipal.toLocaleString('en-IN')}`);
    if (Number(existing.net_weight) !== net) changeParts.push(`Net Wt: ${existing.net_weight}g → ${net}g`);
    if (oldMode !== cleanMode) changeParts.push(`Mode: ${oldMode.toUpperCase()} → ${cleanMode.toUpperCase()}`);
    if (oldCompany.id !== newCompany.id) changeParts.push(`Company: ${oldCompany.company_name} → ${newCompany.company_name}`);
    if (existing.loan_repayment_type !== cleanRepaymentType) changeParts.push(`Type: ${existing.loan_repayment_type || 'interest'} → ${cleanRepaymentType}`);
    const changesSummary = changeParts.length > 0 ? changeParts.join(' | ') : 'Updated appraisal/locker/terms';

    const editAuditEntry = buildBillAuditEntry(
      req,
      'edited',
      String(body.edit_reason || 'Full Loan Edit updated via Loan Edit screen').trim(),
      changesSummary
    );

    const updatedPledge = {
      ...existing,
      id,
      company_id: newCompany.id,
      company_name: newCompany.company_name,
      customer_id: customer.id,
      scheme_id: scheme.id,
      loan_date: nextLoanDate,
      disbursement_date: nextLoanDate,
      due_date: nextDueDate,
      purity_karat,
      gross_weight: gross,
      stone_weight: stone,
      net_weight: net,
      market_rate_per_gram: goldRate,
      market_valuation: valuation,
      ltv_percent: ltv,
      max_eligible_loan: maxLoan,
      loan_amount: newPrincipal,
      current_principal_balance: nextCurrentBalance,
      interest_rate_monthly: nextInterestRate,
      processing_fee: procFee,
      doc_charges: docChg,
      doc_fee: docChg,
      appraisal_fee: appFee,
      interest_method: cleanInterestMethod,
      customer_photo_url: customer_photo_url || customer.photo_url || '',
      customer_thumb_url: customer_thumb_url || customer.thumb_url || '',
      advance_interest_deducted: advanceInterest,
      net_disbursed_amount: newNetDisbursed,
      payment_mode: cleanMode,
      transaction_ref: body.transaction_ref !== undefined ? String(body.transaction_ref || '').trim() : (existing.transaction_ref || ''),
      loan_repayment_type: cleanRepaymentType,
      emi_tenure_months: cleanRepaymentType === 'emi' ? cleanTenureMonths : 0,
      emi_amount: nextEmiAmount,
      emi_schedule: nextEmiSchedule,
      vault_location: body.vault_location !== undefined ? String(body.vault_location || '').trim() : existing.vault_location,
      customer_photo_url: nextCustomerPhoto,
      customer_thumb_url: nextCustomerThumb,
      jewel_photo_url: cleanedJewelPhotos[0] || '',
      jewel_photos: cleanedJewelPhotos,
      customer_signature_url: nextSignature,
      document_checklist: nextChecklist,
      location_id: newBranchId,
      item_summary: summaryParts,
      items: nextItems,
      weight_capture_mode: body.weight_capture_mode !== undefined ? String(body.weight_capture_mode) : (existing.weight_capture_mode || 'manual'),
      scale_model: body.scale_model !== undefined ? String(body.scale_model) : (existing.scale_model || ''),
      scale_reading_at: body.scale_reading_at !== undefined ? body.scale_reading_at : (existing.scale_reading_at || null),
      notes: body.notes !== undefined ? String(body.notes || '') : (existing.notes || ''),
      updated_at: new Date().toISOString(),
      audit_logs: [editAuditEntry, ...(Array.isArray(existing.audit_logs) ? existing.audit_logs : [])]
    };

    store.pledges[idx] = updatedPledge;

    // Real-time Accounts Ledger, Branch Balance & Voucher sync whenever financial terms, payment mode, branch, or company changed
    const financialChanged =
      oldCompany.id !== newCompany.id ||
      oldMode !== cleanMode ||
      oldBranchId !== newBranchId ||
      oldPrincipal !== newPrincipal ||
      oldNetDisbursed !== newNetDisbursed ||
      (oldProcFee + oldDocChg + oldAppFee) !== (procFee + docChg + appFee);

    if (financialChanged) {
      // 1. Reverse old ledger impacts
      const oldSettlementLedger = resolveCompanySettlementLedger(store.ledgers, oldCompany.id, oldMode);
      const oldPrincipalLedger = findCompanyLedger(store.ledgers, oldCompany.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
      const oldFeeLedger = findCompanyLedger(store.ledgers, oldCompany.id, (l) => String(l.name || '').toLowerCase().includes('processing fee') || String(l.name || '').toLowerCase().includes('fee'));

      if (oldSettlementLedger) oldSettlementLedger.current_balance = Number(oldSettlementLedger.current_balance || 0) + oldNetDisbursed;
      if (oldPrincipalLedger) oldPrincipalLedger.current_balance = Number(oldPrincipalLedger.current_balance || 0) - oldPrincipal;
      if (oldFeeLedger && (oldProcFee + oldDocChg + oldAppFee) > 0) oldFeeLedger.current_balance = Number(oldFeeLedger.current_balance || 0) - (oldProcFee + oldDocChg + oldAppFee);

      if (isCashPaymentMode(oldMode)) {
        if (store.branchCashBalances) store.branchCashBalances[oldBranchId] = Number(store.branchCashBalances[oldBranchId] || 0) + oldNetDisbursed;
      } else if (store.branchBankBalances) {
        store.branchBankBalances[oldBranchId] = Number(store.branchBankBalances[oldBranchId] || 0) + oldNetDisbursed;
      }

      // 2. Apply updated ledger impacts
      const newSettlementLedger = resolveCompanySettlementLedger(store.ledgers, newCompany.id, cleanMode);
      const newPrincipalLedger = findCompanyLedger(store.ledgers, newCompany.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
      const newFeeLedger = findCompanyLedger(store.ledgers, newCompany.id, (l) => String(l.name || '').toLowerCase().includes('processing fee') || String(l.name || '').toLowerCase().includes('fee'));

      if (newSettlementLedger) newSettlementLedger.current_balance = Number(newSettlementLedger.current_balance || 0) - newNetDisbursed;
      if (newPrincipalLedger) newPrincipalLedger.current_balance = Number(newPrincipalLedger.current_balance || 0) + newPrincipal;
      if (newFeeLedger && (procFee + docChg + appFee) > 0) newFeeLedger.current_balance = Number(newFeeLedger.current_balance || 0) + (procFee + docChg + appFee);

      if (isCashPaymentMode(cleanMode)) {
        if (store.branchCashBalances) store.branchCashBalances[newBranchId] = Number(store.branchCashBalances[newBranchId] || 0) - newNetDisbursed;
      } else if (store.branchBankBalances) {
        store.branchBankBalances[newBranchId] = Number(store.branchBankBalances[newBranchId] || 0) - newNetDisbursed;
      }

      // 3. Update existing disbursement voucher or post an adjustment voucher
      if (Array.isArray(store.vouchers)) {
        const matchedVch = store.vouchers.find((v) => String(v.ref_no || '').startsWith(existing.pledge_no) && v.type === 'Payment');
        if (matchedVch) {
          matchedVch.company_id = newCompany.id;
          matchedVch.company_name = newCompany.company_name;
          matchedVch.debit_ledger = newPrincipalLedger?.name || matchedVch.debit_ledger;
          matchedVch.credit_ledger = newSettlementLedger?.name || matchedVch.credit_ledger;
          matchedVch.amount = newNetDisbursed;
          matchedVch.mode = formatPaymentModeLabel(cleanMode);
          matchedVch.party = customer.full_name;
          matchedVch.ref_no = updatedPledge.transaction_ref ? `${existing.pledge_no} / ${updatedPledge.transaction_ref}` : existing.pledge_no;
          matchedVch.narration = `[${newCompany.short_code || newCompany.company_name}] Updated ${cleanRepaymentType === 'emi' ? 'EMI ' : ''}Loan (${existing.pledge_no}) via ${formatPaymentModeLabel(cleanMode)} for ${net}g net gold`;
        } else {
          const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
          const vchPrefix = String(newCompany.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
          const year = new Date().getFullYear();
          store.vouchers.unshift({
            id: nextVchId,
            voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
            company_id: newCompany.id,
            company_name: newCompany.company_name,
            date: new Date().toISOString().split('T')[0],
            type: 'Journal',
            debit_ledger: newPrincipalLedger?.name || 'Gold Loan Principal Advance',
            credit_ledger: newSettlementLedger?.name || 'Cash in Hand (Safe Vault)',
            amount: Math.abs(newNetDisbursed - oldNetDisbursed) || newNetDisbursed,
            mode: formatPaymentModeLabel(cleanMode),
            ref_no: existing.pledge_no,
            party: customer.full_name,
            narration: `[${newCompany.short_code || newCompany.company_name}] Loan Edit adjustment for ${existing.pledge_no} (₹${oldPrincipal.toLocaleString('en-IN')} → ₹${newPrincipal.toLocaleString('en-IN')})`
          });
        }
      }
    }

    return res.json({
      message: `Loan ${existing.pledge_no} updated and synced across reports & accounts`,
      pledge: buildEnrichedPledge(updatedPledge, store)
    });
  } catch (err) {
    console.error('Update pledge error:', err);
    return res.status(500).json({ error: 'Failed to update pledge' });
  }
});

// POST renew / re-value an existing pledge keeping the EXACT SAME Loan No (pledge_no)
router.post('/:id/renew', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const idx = store.pledges.findIndex((p) => p.id === id);

    if (idx === -1) {
      return res.status(404).json({ error: 'Pledge packet not found for renewal' });
    }

    const existing = store.pledges[idx];
    const {
      settled_interest = 0,
      settled_principal = 0,
      new_loan_amount,
      scheme_id,
      ltv_percent,
      market_rate_per_gram,
      market_valuation,
      purity_karat,
      gross_weight,
      stone_weight,
      net_weight,
      items,
      processing_fee = 0,
      doc_charges = 50,
      payment_mode = 'cash',
      vault_location,
      customer_photo_url,
      customer_thumb_url,
      jewel_photos,
      customer_signature_url,
      document_checklist,
      notes = ''
    } = req.body || {};

    const freshLoanPrincipal = Number(new_loan_amount);
    if (!Number.isFinite(freshLoanPrincipal) || freshLoanPrincipal <= 0) {
      return res.status(400).json({ error: 'New re-valued loan principal must be greater than zero' });
    }

    const interestPaid = Math.max(0, Math.round(Number(settled_interest) || 0));
    const principalSettled = Math.max(0, Math.round(Number(settled_principal) || 0));
    const totalSettled = interestPaid + principalSettled;

    const scheme = store.schemes.find((s) => s.id === Number(scheme_id || existing.scheme_id)) || store.schemes[0];
    const today = new Date();
    const renewalDate = today.toISOString().split('T')[0];

    const dueDateObj = new Date(today);
    dueDateObj.setMonth(dueDateObj.getMonth() + (Number(scheme?.max_tenure_months) || 12));
    const newDueDate = dueDateObj.toISOString().split('T')[0];

    // Record renewal settlement voucher in repayments if any interest/principal was settled
    const cleanRenewalMode = normalizePaymentMode(payment_mode);
    const renewalCompany = getCompanyById(store, existing.company_id);
    let receiptNo = null;
    if (totalSettled > 0) {
      const nextRepId = store.repayments.length > 0 ? Math.max(...store.repayments.map((r) => r.id)) + 1 : 1;
      const rcpPrefix = String(renewalCompany.receipt_prefix || 'RCP').trim().toUpperCase();
      receiptNo = `${rcpPrefix}-RNW-${String(nextRepId).padStart(4, '0')}`;
      store.repayments.unshift({
        id: nextRepId,
        receipt_no: receiptNo,
        company_id: renewalCompany.id,
        company_name: renewalCompany.company_name,
        pledge_id: existing.id,
        pledge_no: existing.pledge_no,
        customer_id: existing.customer_id,
        payment_date: renewalDate,
        payment_type: 'renewal_settlement',
        interest_paid: interestPaid,
        principal_paid: principalSettled,
        penalty_paid: 0,
        discount_given: 0,
        total_paid: totalSettled,
        payment_mode: cleanRenewalMode,
        reference_no: `RNW-${existing.pledge_no}`,
        notes: `Loan Renewal & Re-Valuation Settlement (${existing.pledge_no})`,
        created_at: new Date().toISOString()
      });
    }

    const prevPrincipal = Number(existing.current_principal_balance || existing.loan_amount || 0);
    const remainingCarryPrincipal = Math.max(0, prevPrincipal - principalSettled);
    const procFee = Math.max(0, Math.round(Number(processing_fee) || 0));
    const docChg = Math.max(0, Math.round(Number(doc_charges) || 0));
    // Positive = cash paid out to borrower (top-up / fresh cycle); Negative = net cash collected from borrower
    const netCashFlowToBorrower = freshLoanPrincipal - remainingCarryPrincipal - interestPaid - procFee - docChg;

    // Sync Company-Scoped Accounts ledgers & vouchers on renewal in real time
    const renewalLedger = resolveCompanySettlementLedger(store.ledgers, renewalCompany.id, cleanRenewalMode);
    const principalLedger = findCompanyLedger(store.ledgers, renewalCompany.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
    const interestLedger = findCompanyLedger(store.ledgers, renewalCompany.id, (l) => String(l.name || '').toLowerCase().includes('interest yield'));
    const feeLedger = findCompanyLedger(store.ledgers, renewalCompany.id, (l) => String(l.name || '').toLowerCase().includes('processing fee'));

    if (renewalLedger && netCashFlowToBorrower !== 0) {
      renewalLedger.current_balance = Number(renewalLedger.current_balance || 0) - netCashFlowToBorrower;
    }
    if (principalLedger) {
      principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) + (freshLoanPrincipal - prevPrincipal));
    }
    if (interestLedger && interestPaid > 0) {
      interestLedger.current_balance = Number(interestLedger.current_balance || 0) + interestPaid;
    }
    if (feeLedger && (procFee + docChg) > 0) {
      feeLedger.current_balance = Number(feeLedger.current_balance || 0) + procFee + docChg;
    }

    const renewalBranchId = Number(existing.location_id || 1);
    if (netCashFlowToBorrower !== 0) {
      if (isCashPaymentMode(cleanRenewalMode) && store.branchCashBalances) {
        store.branchCashBalances[renewalBranchId] = Number(store.branchCashBalances[renewalBranchId] || 0) - netCashFlowToBorrower;
      } else if (!isCashPaymentMode(cleanRenewalMode) && store.branchBankBalances) {
        store.branchBankBalances[renewalBranchId] = Number(store.branchBankBalances[renewalBranchId] || 0) - netCashFlowToBorrower;
      }
      if (Array.isArray(store.vouchers)) {
        const customer = (store.customers || []).find((c) => c.id === existing.customer_id);
        const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
        const vchPrefix = String(renewalCompany.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
        store.vouchers.unshift({
          id: nextVchId,
          voucher_no: `${vchPrefix}-${today.getFullYear()}-${100 + nextVchId}`,
          company_id: renewalCompany.id,
          company_name: renewalCompany.company_name,
          date: renewalDate,
          type: netCashFlowToBorrower > 0 ? 'Payment' : 'Receipt',
          debit_ledger: netCashFlowToBorrower > 0
            ? (principalLedger?.name || 'Gold Loan Principal Advance')
            : (renewalLedger?.name || 'Cash in Hand (Safe Vault)'),
          credit_ledger: netCashFlowToBorrower > 0
            ? (renewalLedger?.name || 'Cash in Hand (Safe Vault)')
            : (interestLedger?.name || 'Gold Loan Interest Yield Income'),
          amount: Math.abs(netCashFlowToBorrower),
          mode: formatPaymentModeLabel(cleanRenewalMode),
          ref_no: existing.pledge_no,
          party: customer?.full_name || 'Customer',
          narration: `Loan Renewal (${existing.pledge_no}) via ${formatPaymentModeLabel(cleanRenewalMode)}`
        });
      }
    }

    const updatedGross = gross_weight !== undefined ? Number(gross_weight) : existing.gross_weight;
    const updatedStone = stone_weight !== undefined ? Number(stone_weight) : existing.stone_weight;
    const updatedNet = net_weight !== undefined ? Number(net_weight) : Math.max(0, updatedGross - updatedStone);
    const updatedPurity = purity_karat || existing.purity_karat;
    const updatedRate = Number(market_rate_per_gram) || existing.market_rate_per_gram || store.goldRates.rate22k;
    const updatedValuation = Number(market_valuation) || Math.round(updatedNet * updatedRate);
    const updatedLtv = Number(ltv_percent) || existing.ltv_percent || 75;
    const updatedMaxLoan = Math.round(updatedValuation * (updatedLtv / 100));

    const updatedItems = Array.isArray(items) && items.length > 0
      ? items.map((it, i) => ({
        id: i + 1,
        item_type: it.item_type || 'Ornament',
        item_description: it.item_description || `${updatedPurity} Gold Item`,
        quantity: Number(it.quantity) || 1,
        gross_weight: Number(it.gross_weight) || 0,
        stone_weight: Number(it.stone_weight) || 0,
        net_weight: Number(it.net_weight) || 0,
        purity: it.purity || updatedPurity,
        status: it.status || 'active'
      }))
      : existing.items;

    const updatedSummary = Array.isArray(updatedItems) && updatedItems.length > 0
      ? updatedItems.filter((it) => it.status !== 'released').map((it) => `${it.quantity || 1} ${it.item_type || it.item_description || 'Item'}`).join(', ')
      : existing.item_summary;

    const cleanedJewelPhotos = Array.isArray(jewel_photos) && jewel_photos.length > 0
      ? jewel_photos.filter((u) => typeof u === 'string' && u.trim().length > 0)
      : (existing.jewel_photos || (existing.jewel_photo_url ? [existing.jewel_photo_url] : []));

    const renewalNo = Number(existing.renewal_count || 0) + 1;
    const historyEntry = {
      renewal_no: renewalNo,
      date: renewalDate,
      previous_principal: prevPrincipal,
      settled_interest: interestPaid,
      settled_principal: principalSettled,
      new_loan_amount: freshLoanPrincipal,
      net_cash_flow_to_borrower: netCashFlowToBorrower,
      payment_mode: cleanRenewalMode,
      scheme_name: scheme?.scheme_name || existing.scheme_name || 'Standard Monthly',
      receipt_no: receiptNo,
      notes: notes || `Renewal Cycle #${renewalNo} (Same Loan No ${existing.pledge_no})`
    };

    const updatedPledge = {
      ...existing,
      id: existing.id,
      pledge_no: existing.pledge_no,
      packet_barcode: existing.packet_barcode,
      scheme_id: scheme ? scheme.id : existing.scheme_id,
      interest_rate_monthly: scheme ? Number(scheme.interest_rate_monthly) : existing.interest_rate_monthly,
      disbursement_date: renewalDate,
      due_date: newDueDate,
      purity_karat: updatedPurity,
      gross_weight: updatedGross,
      stone_weight: updatedStone,
      net_weight: updatedNet,
      market_rate_per_gram: updatedRate,
      market_valuation: updatedValuation,
      ltv_percent: updatedLtv,
      max_eligible_loan: updatedMaxLoan,
      loan_amount: freshLoanPrincipal,
      current_principal_balance: freshLoanPrincipal,
      processing_fee: procFee,
      doc_charges: docChg,
      payment_mode: cleanRenewalMode,
      net_disbursed_amount: Math.max(0, freshLoanPrincipal - procFee - docChg),
      vault_location: vault_location || existing.vault_location,
      customer_photo_url: customer_photo_url || existing.customer_photo_url || '',
      customer_thumb_url: customer_thumb_url || existing.customer_thumb_url || '',
      jewel_photos: cleanedJewelPhotos,
      jewel_photo_url: cleanedJewelPhotos[0] || existing.jewel_photo_url || '',
      customer_signature_url: customer_signature_url || existing.customer_signature_url || '',
      document_checklist: document_checklist && typeof document_checklist === 'object' ? document_checklist : existing.document_checklist,
      item_summary: updatedSummary,
      items: updatedItems,
      status: 'active',
      notes: notes || existing.notes,
      renewal_count: renewalNo,
      last_renewed_at: new Date().toISOString(),
      renewal_history: [historyEntry, ...(Array.isArray(existing.renewal_history) ? existing.renewal_history : [])]
    };

    store.pledges[idx] = updatedPledge;

    return res.json({
      message: `Loan ${existing.pledge_no} renewed & re-valued successfully (Cycle #${renewalNo})`,
      receipt_no: receiptNo,
      net_cash_flow_to_borrower: netCashFlowToBorrower,
      pledge: buildEnrichedPledge(updatedPledge, store)
    });
  } catch (err) {
    console.error('Renew pledge error:', err);
    return res.status(500).json({ error: 'Failed to renew and re-value loan' });
  }
});

// POST /api/pledges/:id/part-release — Part-Release individual jewel ornament(s) from a multi-item pledge
router.post('/:id/part-release', requireCrudPermission(['pledge', 'action_list', 'customer'], 'edit'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const pledge = (store.pledges || []).find((p) => p.id === id);

    if (!pledge) {
      return res.status(404).json({ error: 'Pledge packet not found.' });
    }
    if (pledge.status === 'repledged' || pledge.repledge_id) {
      return res.status(400).json({
        error: 'Bank Custody Alert: This pledge packet is currently repledged in a bank. Please release the packet from the Repledge module first before part-releasing any jewel item.'
      });
    }
    if (pledge.status === 'closed' || pledge.status === 'cancelled' || pledge.status === 'auctioned') {
      return res.status(400).json({ error: `Cannot part-release jewels from a ${pledge.status} pledge.` });
    }

    const {
      item_ids = [],
      company_id = null,
      payment_date = null,
      principal_paid = 0,
      interest_paid = 0,
      penalty_paid = 0,
      discount_amount = 0,
      payment_mode = 'cash',
      transaction_ref = '',
      handed_over_to = '',
      release_signature_url = '',
      remarks = ''
    } = req.body || {};

    const requestedIds = Array.isArray(item_ids)
      ? item_ids.map((v) => Number(v)).filter((v) => Number.isFinite(v) && v > 0)
      : [];

    if (requestedIds.length === 0) {
      return res.status(400).json({ error: 'Please select at least one jewel item to release.' });
    }

    const allItems = Array.isArray(pledge.items) ? pledge.items : [];
    const normalizedItems = allItems.map((it, idx) => ({ ...it, id: Number(it.id ?? idx + 1) }));
    const activeItems = normalizedItems.filter((it) => it.status !== 'released');
    const itemsToRelease = activeItems.filter((it) => requestedIds.includes(Number(it.id)));

    if (itemsToRelease.length === 0) {
      return res.status(400).json({ error: 'Selected jewel item(s) are not active or already released.' });
    }
    const remainingActiveItems = activeItems.filter((it) => !requestedIds.includes(Number(it.id)));
    if (remainingActiveItems.length === 0) {
      return res.status(400).json({
        error: 'At least one jewel ornament must remain pledged for a Part-Release. To release all jewels, please use Full Settlement & Closure.'
      });
    }

    const prinPaid = Math.max(0, Math.round(Number(principal_paid) || 0));
    const intPaid = Math.max(0, Math.round(Number(interest_paid) || 0));
    const penPaid = Math.max(0, Math.round(Number(penalty_paid) || 0));
    const discPaid = Math.max(0, Math.round(Number(discount_amount) || 0));
    const totalPaid = Math.max(0, prinPaid + intPaid + penPaid - discPaid);
    const currentPrincipal = Number(pledge.current_principal_balance || 0);
    if (prinPaid > currentPrincipal) {
      return res.status(400).json({ error: `Principal payment (₹${prinPaid}) cannot exceed remaining principal (₹${currentPrincipal}).` });
    }

    const cleanMode = normalizePaymentMode(payment_mode);
    const todayIso = new Date().toISOString().split('T')[0];
    const effectiveDate = payment_date && String(payment_date).trim() ? String(payment_date).trim() : todayIso;
    const year = new Date().getFullYear();
    const customer = (store.customers || []).find((c) => c.id === pledge.customer_id);

    const prCompany = getCompanyById(store, company_id ?? pledge.company_id);
    const nextRepId = store.repayments.length > 0 ? Math.max(...store.repayments.map((r) => r.id)) + 1 : 1;
    const rcpPrefix = String(prCompany.receipt_prefix || store.settings?.prefix_settings?.receipt_prefix || 'RCP').trim().toUpperCase();
    const receiptNo = `${rcpPrefix}-PR-${year}-${String(nextRepId).padStart(4, '0')}`;

    const releasedGross = Number(itemsToRelease.reduce((s, it) => s + Number(it.gross_weight || 0), 0).toFixed(3));
    const releasedNet = Number(itemsToRelease.reduce((s, it) => s + Number(it.net_weight || 0), 0).toFixed(3));

    // Mark released items cleanly while preserving remaining active ornaments
    const releasedTimestamp = new Date().toISOString();
    pledge.items = normalizedItems.map((it) =>
      requestedIds.includes(Number(it.id))
        ? {
          ...it,
          status: 'released',
          released_at: releasedTimestamp,
          release_receipt_no: receiptNo,
          handed_over_to: handed_over_to || customer?.full_name || 'Borrower'
        }
        : { ...it, status: it.status || 'active' }
    );

    // Recalculate remaining weights, market valuation, eligible loan & balance
    const remGross = Number(remainingActiveItems.reduce((s, it) => s + Number(it.gross_weight || 0), 0).toFixed(3));
    const remStone = Number(remainingActiveItems.reduce((s, it) => s + Number(it.stone_weight || 0), 0).toFixed(3));
    const remNet = Number(remainingActiveItems.reduce((s, it) => s + Number(it.net_weight || 0), 0).toFixed(3));
    const ratePerGram = Number(pledge.market_rate_per_gram || store.goldRates?.rate22k || 7200);
    const newMarketValuation = Math.round(remNet * ratePerGram);
    const newMaxEligibleLoan = Math.round(newMarketValuation * (Number(pledge.ltv_percent || 75) / 100));
    const newPrincipalBalance = Math.max(0, currentPrincipal - prinPaid);

    const activePastReps = (store.repayments || []).filter(
      (r) => (Number(r.pledge_id) === Number(pledge.id) || r.pledge_no === pledge.pledge_no) && r.bill_status !== 'cancelled'
    );
    const pastIntPaid = activePastReps.reduce((s, r) => s + Number(r.interest_paid || 0), 0);
    const scheme = (store.schemes || []).find((s) => s.id === pledge.scheme_id) || store.schemes?.[0] || {};
    const prLoanDate = pledge.loan_date || pledge.disbursement_date || effectiveDate;
    const prResetDate = pledge.interest_reset_date || pledge.last_interest_paid_until || null;
    const prIsReset = Boolean(prResetDate && prResetDate >= prLoanDate);
    const prStartDate = prIsReset ? prResetDate : prLoanDate;
    const prPastIntPaid = prIsReset
      ? (store.repayments || [])
          .filter((r) => Number(r.pledge_id) === Number(pledge.id) && r.bill_status !== 'cancelled' && (pledge.interest_reset_at && r.created_at ? r.created_at > pledge.interest_reset_at : String(r.payment_date || '') > prResetDate))
          .reduce((s, r) => s + Number(r.interest_paid || 0), 0)
      : pastIntPaid;

    const schemeCalc = calculatePledgeAccruedInterest({
      principal: currentPrincipal,
      loanDate: prStartDate,
      paymentDate: effectiveDate,
      pledgeMonthlyRate: pledge.interest_rate_monthly,
      scheme,
      interestMethod: prIsReset ? 'post' : (pledge.interest_method || 'post'),
      advanceInterestDeducted: prIsReset ? 0 : Number(pledge.advance_interest_deducted || 0),
      pastInterestPaid: prPastIntPaid
    });
    const curInt = Number(schemeCalc.calculatedInterest || 0);
    const newInterestBalance = Math.max(0, curInt - intPaid);

    pledge.gross_weight = remGross;
    pledge.stone_weight = remStone;
    pledge.net_weight = remNet;
    pledge.market_valuation = newMarketValuation;
    pledge.max_eligible_loan = newMaxEligibleLoan;
    pledge.current_principal_balance = newPrincipalBalance;
    pledge.accrued_interest = newInterestBalance;
    pledge.total_outstanding = newPrincipalBalance + newInterestBalance;
    // Keep original loan_date & disbursement_date unchanged; reset interest calculation start date when accrued interest is cleared
    if (newInterestBalance === 0 && (intPaid > 0 || curInt === 0)) {
      pledge.last_interest_paid_until = effectiveDate;
      pledge.interest_reset_date = effectiveDate;
      pledge.interest_reset_at = releasedTimestamp;
    }
    pledge.part_release_count = (Number(pledge.part_release_count) || 0) + 1;
    pledge.active_items_count = remainingActiveItems.length;
    pledge.released_items_count = pledge.items.filter((it) => it.status === 'released').length;
    pledge.item_summary = remainingActiveItems
      .map((it) => `${it.quantity || 1} ${it.item_type || it.item_description || 'Item'}`)
      .join(', ');

    // Recalculate remaining EMI schedule if this is an EMI loan
    if (pledge.loan_repayment_type === 'emi' && Array.isArray(pledge.emi_schedule)) {
      const paidRows = pledge.emi_schedule.filter((row) => row.status === 'paid');
      const remainingCount = Math.max(1, pledge.emi_schedule.length - paidRows.length);
      if (newPrincipalBalance > 0) {
        const rebuilt = buildEmiSchedule({
          principal: newPrincipalBalance,
          monthlyRatePercent: Number(pledge.interest_rate_monthly || 1.5),
          tenureMonths: remainingCount,
          startDate: effectiveDate
        });
        pledge.emi_amount = rebuilt.emi_amount;
        pledge.emi_schedule = [
          ...paidRows,
          ...rebuilt.schedule.map((row, idx) => ({
            ...row,
            installment_no: paidRows.length + idx + 1
          }))
        ];
      }
    }

    const releasedSummary = itemsToRelease
      .map((it) => `${it.quantity || 1} ${it.item_type || it.item_description} (${Number(it.net_weight || 0).toFixed(2)}g)`)
      .join(', ');

    // Post repayment record & sync Cash/Bank/UPI/Card ledgers
    const repaymentRecord = {
      id: nextRepId,
      receipt_no: receiptNo,
      company_id: prCompany.id,
      company_name: prCompany.company_name,
      pledge_id: pledge.id,
      pledge_no: pledge.pledge_no,
      customer_id: pledge.customer_id,
      customer_name: customer?.full_name || 'Customer',
      customer_phone: customer?.phone || '',
      payment_date: effectiveDate,
      payment_type: 'part_release',
      principal_paid: prinPaid,
      interest_paid: intPaid,
      penalty_paid: penPaid,
      discount_amount: discPaid,
      total_paid: totalPaid,
      payment_mode: cleanMode,
      transaction_ref: String(transaction_ref || '').trim(),
      remaining_principal: newPrincipalBalance,
      remaining_interest: newInterestBalance,
      total_remaining_balance: newPrincipalBalance + newInterestBalance,
      released_items: itemsToRelease.map((it) => ({
        id: it.id,
        item_type: it.item_type,
        item_description: it.item_description,
        net_weight: Number(it.net_weight || 0)
      })),
      retained_items: remainingActiveItems.map((it) => ({
        id: it.id,
        item_type: it.item_type,
        item_description: it.item_description,
        net_weight: Number(it.net_weight || 0)
      })),
      released_net_weight: releasedNet,
      remaining_net_weight: remNet,
      gold_delivered_to: handed_over_to || customer?.full_name || 'Borrower',
      release_signature_url: typeof release_signature_url === 'string' ? release_signature_url : '',
      remarks: remarks || `Part-Release of ${releasedSummary} (${pledge.pledge_no})`,
      bill_status: 'active',
      audit_trail: [],
      created_by: req.auth?.user?.full_name || 'Staff',
      created_at: releasedTimestamp
    };

    store.repayments.unshift(repaymentRecord);

    if (totalPaid > 0) {
      const targetLedger = resolveCompanySettlementLedger(store.ledgers, prCompany.id, cleanMode);
      const interestLedger = findCompanyLedger(store.ledgers, prCompany.id, (l) => String(l.name || '').toLowerCase().includes('interest yield'));
      const principalLedger = findCompanyLedger(store.ledgers, prCompany.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
      if (targetLedger) targetLedger.current_balance = Number(targetLedger.current_balance || 0) + totalPaid;
      if (interestLedger && (intPaid + penPaid) > 0) {
        interestLedger.current_balance = Number(interestLedger.current_balance || 0) + intPaid + penPaid;
      }
      if (principalLedger && prinPaid > 0) {
        principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) - prinPaid);
      }

      const branchId = Number(pledge.location_id || 1);
      if (isCashPaymentMode(cleanMode) && store.branchCashBalances) {
        store.branchCashBalances[branchId] = Number(store.branchCashBalances[branchId] || 0) + totalPaid;
      } else if (!isCashPaymentMode(cleanMode) && store.branchBankBalances) {
        store.branchBankBalances[branchId] = Number(store.branchBankBalances[branchId] || 0) + totalPaid;
      }

      if (Array.isArray(store.vouchers)) {
        const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
        const vchPrefix = String(prCompany.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
        store.vouchers.unshift({
          id: nextVchId,
          voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
          company_id: prCompany.id,
          company_name: prCompany.company_name,
          date: effectiveDate,
          type: 'Receipt',
          debit_ledger: targetLedger?.name || (isCashPaymentMode(cleanMode) ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
          credit_ledger: prinPaid >= intPaid ? (principalLedger?.name || 'Gold Loan Principal Advance') : (interestLedger?.name || 'Gold Loan Interest Yield Income'),
          amount: totalPaid,
          mode: formatPaymentModeLabel(cleanMode),
          ref_no: transaction_ref ? `${receiptNo} / ${transaction_ref}` : receiptNo,
          party: customer?.full_name || 'Customer',
          narration: `Part-Release (${pledge.pledge_no}): Released ${releasedSummary} | Principal ₹${prinPaid} + Interest ₹${intPaid}`
        });
      }
    }

    if (!Array.isArray(pledge.part_release_history)) pledge.part_release_history = [];
    pledge.part_release_history.unshift({
      receipt_no: receiptNo,
      date: effectiveDate,
      released_items: itemsToRelease.map((it) => ({
        id: it.id,
        item_type: it.item_type,
        item_description: it.item_description,
        gross_weight: Number(it.gross_weight || 0),
        net_weight: Number(it.net_weight || 0)
      })),
      released_gross_weight: releasedGross,
      released_net_weight: releasedNet,
      remaining_net_weight: remNet,
      principal_paid: prinPaid,
      interest_paid: intPaid,
      penalty_paid: penPaid,
      total_paid: totalPaid,
      payment_mode: cleanMode,
      remaining_principal: newPrincipalBalance,
      handed_over_to: handed_over_to || customer?.full_name || 'Borrower',
      processed_by: req.auth?.user?.full_name || 'Staff',
      timestamp: releasedTimestamp
    });

    persistStore();

    return res.status(201).json({
      message: `Part-released ${itemsToRelease.length} ornament(s) (${releasedNet.toFixed(2)}g) from ${pledge.pledge_no}. Remaining ${remainingActiveItems.length} item(s) (${remNet.toFixed(2)}g) stay active.`,
      receipt: repaymentRecord,
      pledge: buildEnrichedPledge(pledge, store)
    });
  } catch (err) {
    console.error('Part-release error:', err);
    return res.status(500).json({ error: 'Failed to process part-release of jewels.' });
  }
});

// POST /api/pledges/:id/topup — Jewel Value-Based Loan Top-Up disbursement with real-time Accounts, EMI & Audit sync
router.post('/:id/topup', requireCrudPermission('pledge', 'edit'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid pledge ID.' });
    }

    const store = getStore();
    const pledge = (store.pledges || []).find((p) => p.id === id);
    if (!pledge) {
      return res.status(404).json({ error: 'Pledge packet not found.' });
    }
    if (pledge.status === 'closed' || pledge.status === 'cancelled' || pledge.status === 'auctioned') {
      return res.status(400).json({ error: `Cannot disburse a Loan Top-Up on a ${pledge.status} loan.` });
    }

    const {
      company_id = null,
      topup_amount = 0,
      payment_mode = 'cash',
      transaction_ref = '',
      ltv_percent = null,
      current_rate_per_gram = null,
      remarks = ''
    } = req.body || {};

    const resolvedCompany = resolveEntryCompany(req, store, company_id ?? pledge.company_id);
    if (resolvedCompany.error) {
      return res.status(resolvedCompany.status || 403).json({ error: resolvedCompany.error });
    }
    const company = resolvedCompany.company;

    // Server-side valuation & top-up eligibility verification
    const purityUpper = String(pledge.purity_karat || '22K').toUpperCase();
    const liveRate = purityUpper.includes('24')
      ? Number(store.goldRates?.rate24k || 8200)
      : purityUpper.includes('18')
        ? Number(store.goldRates?.rate18k || 6150)
        : purityUpper.includes('SILVER')
          ? Math.round(Number(store.goldRates?.silverRate10g || 960) / 10)
          : Number(store.goldRates?.rate22k || 7500);

    const parsedRate = Number(current_rate_per_gram);
    const rateUsed = Number.isFinite(parsedRate) && parsedRate > 0 ? Math.min(parsedRate, liveRate * 1.15) : liveRate;
    const activeItems = (Array.isArray(pledge.items) ? pledge.items : []).filter((it) => it.status !== 'released');
    const netWeight = activeItems.length > 0
      ? Number(activeItems.reduce((s, it) => s + Number(it.net_weight || 0), 0).toFixed(3))
      : Number(pledge.net_weight || 0);

    const cleanLtv = Math.min(90, Math.max(50, Number(ltv_percent) || Number(pledge.ltv_percent) || Number(store.goldRates?.safeLtvThreshold || 75)));
    const currentValuation = Math.round(netWeight * rateUsed);
    const maxEligibleLoan = Math.round(currentValuation * (cleanLtv / 100));
    const previousPrincipal = Number(pledge.current_principal_balance ?? pledge.loan_amount ?? 0);
    const availableTopup = Math.max(0, maxEligibleLoan - previousPrincipal);

    const topupAmt = Math.round(Number(topup_amount) || 0);
    if (!Number.isFinite(topupAmt) || topupAmt <= 0) {
      return res.status(400).json({ error: 'Top-Up disbursement amount must be greater than zero.' });
    }
    if (topupAmt > availableTopup) {
      return res.status(400).json({
        error: `Top-Up amount (₹${topupAmt.toLocaleString('en-IN')}) exceeds current valuation eligibility of ₹${availableTopup.toLocaleString('en-IN')}.`
      });
    }

    const cleanMode = normalizePaymentMode(payment_mode);
    const isCashMode = isCashPaymentMode(cleanMode);
    const today = new Date().toISOString().split('T')[0];
    const year = new Date().getFullYear();
    const customer = store.customers.find((c) => c.id === pledge.customer_id);
    const existingTopups = Array.isArray(pledge.topup_history) ? pledge.topup_history : [];
    const totalTopupSeq = (store.pledges || []).reduce((s, p) => s + (Array.isArray(p.topup_history) ? p.topup_history.length : 0), 0) + 1;
    const topupPrefix = String(company.pledge_prefix || 'PKT').trim().toUpperCase();
    const topupNo = `${topupPrefix}-TOP-${year}-${String(totalTopupSeq).padStart(4, '0')}`;

    const newPrincipalBalance = previousPrincipal + topupAmt;
    pledge.loan_amount = Number(pledge.loan_amount || previousPrincipal) + topupAmt;
    pledge.current_principal_balance = newPrincipalBalance;
    pledge.market_rate_per_gram = rateUsed;
    pledge.market_valuation = currentValuation;
    pledge.ltv_percent = cleanLtv;
    pledge.max_eligible_loan = maxEligibleLoan;
    pledge.updated_at = new Date().toISOString();

    // Recalculate EMI schedule for remaining installments if EMI loan
    if (pledge.loan_repayment_type === 'emi' && Array.isArray(pledge.emi_schedule)) {
      const paidRows = pledge.emi_schedule.filter((row) => row.status === 'paid');
      const remainingMonths = Math.max(1, Number(pledge.emi_tenure_months || pledge.emi_schedule.length) - paidRows.length);
      const updatedPlan = buildEmiSchedule({
        principal: newPrincipalBalance,
        monthlyRatePercent: Number(pledge.interest_rate_monthly || 1.5),
        tenureMonths: remainingMonths,
        startDate: today
      });
      pledge.emi_amount = updatedPlan.emi_amount;
      pledge.emi_schedule = [
        ...paidRows,
        ...updatedPlan.schedule.map((row, idx) => ({
          ...row,
          installment_no: paidRows.length + idx + 1
        }))
      ];
    }

    const topupRecord = {
      id: `TOP-${Date.now()}`,
      topup_no: topupNo,
      company_id: company.id,
      company_name: company.company_name,
      topup_date: today,
      previous_principal: previousPrincipal,
      topup_amount: topupAmt,
      new_principal: newPrincipalBalance,
      rate_per_gram: rateUsed,
      current_valuation: currentValuation,
      ltv_percent: cleanLtv,
      max_eligible_loan: maxEligibleLoan,
      ltv_after: currentValuation > 0 ? Number(((newPrincipalBalance / currentValuation) * 100).toFixed(1)) : 0,
      payment_mode: cleanMode,
      transaction_ref: String(transaction_ref || '').trim(),
      remarks: String(remarks || 'Jewel value-based Loan Top-Up disbursement').trim(),
      staff_name: req.auth?.user?.full_name || 'Staff',
      created_at: new Date().toISOString()
    };

    pledge.topup_history = [topupRecord, ...existingTopups];
    const topupAudit = buildBillAuditEntry(
      req,
      'edited',
      topupRecord.remarks,
      `Loan Top-Up +₹${topupAmt.toLocaleString('en-IN')} (${topupNo}) | Principal ₹${previousPrincipal.toLocaleString('en-IN')} → ₹${newPrincipalBalance.toLocaleString('en-IN')} via ${cleanMode.toUpperCase()}`
    );
    pledge.audit_logs = [topupAudit, ...(Array.isArray(pledge.audit_logs) ? pledge.audit_logs : [])];

    // Real-time Accounts Ledgers, Branch Balances & Disbursement Voucher sync
    const settlementLedger = resolveCompanySettlementLedger(store.ledgers, company.id, cleanMode);
    const principalLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
    if (settlementLedger) settlementLedger.current_balance = Number(settlementLedger.current_balance || 0) - topupAmt;
    if (principalLedger) principalLedger.current_balance = Number(principalLedger.current_balance || 0) + topupAmt;

    const branchId = Number(pledge.location_id || 1);
    if (isCashMode && store.branchCashBalances) {
      store.branchCashBalances[branchId] = Number(store.branchCashBalances[branchId] || 0) - topupAmt;
    } else if (!isCashMode && store.branchBankBalances) {
      store.branchBankBalances[branchId] = Number(store.branchBankBalances[branchId] || 0) - topupAmt;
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
        type: 'Payment',
        debit_ledger: principalLedger?.name || 'Gold Loan Principal Advance',
        credit_ledger: settlementLedger?.name || (isCashMode ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
        amount: topupAmt,
        mode: formatPaymentModeLabel(cleanMode),
        ref_no: transaction_ref ? `${topupNo} / ${transaction_ref}` : topupNo,
        party: customer?.full_name || 'Customer',
        narration: `[${company.short_code || company.company_name}] Loan Top-Up ${topupNo} on ${pledge.pledge_no} via ${formatPaymentModeLabel(cleanMode)} (Val @ ₹${rateUsed}/g)`
      });
    }

    return res.status(201).json({
      message: `Loan Top-Up of ₹${topupAmt.toLocaleString('en-IN')} disbursed on ${pledge.pledge_no} (${topupNo}). New Principal: ₹${newPrincipalBalance.toLocaleString('en-IN')}.`,
      topup: topupRecord,
      pledge: buildEnrichedPledge(pledge, store)
    });
  } catch (err) {
    console.error('Loan top-up error:', err);
    return res.status(500).json({ error: 'Failed to disburse loan top-up.' });
  }
});

// POST /api/pledges/:id/margin-adjustment — Gold Rate Drop / Margin Call Part-Principal + Interest Adjustment & Restructuring
router.post('/:id/margin-adjustment', requireCrudPermission(['pledge', 'action_list', 'pending_list', 'bill_reports'], 'create'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid pledge ID.' });
    }

    const store = getStore();
    const pledge = (store.pledges || []).find((p) => p.id === id);
    if (!pledge) {
      return res.status(404).json({ error: 'Pledge packet not found.' });
    }
    if (pledge.status === 'closed' || pledge.status === 'cancelled' || pledge.status === 'auctioned') {
      return res.status(400).json({ error: `Cannot record margin adjustment on a ${pledge.status} loan.` });
    }

    const {
      company_id = null,
      principal_paid = 0,
      interest_paid = 0,
      payment_mode = 'cash',
      transaction_ref = '',
      current_rate_per_gram = null,
      safe_ltv_threshold = 75,
      restructure_valuation = true,
      extend_months = 0,
      remarks = ''
    } = req.body || {};

    const resolvedCompany = resolveEntryCompany(req, store, company_id ?? pledge.company_id);
    if (resolvedCompany.error) {
      return res.status(resolvedCompany.status || 403).json({ error: resolvedCompany.error });
    }
    const company = resolvedCompany.company;

    const currentPrincipal = Number(pledge.current_principal_balance ?? pledge.loan_amount ?? 0);
    const prinPaid = Math.max(0, Math.round(Number(principal_paid) || 0));
    const intPaid = Math.max(0, Math.round(Number(interest_paid) || 0));
    const totalPaid = prinPaid + intPaid;

    if (totalPaid <= 0) {
      return res.status(400).json({ error: 'Please enter Part Principal and/or Interest payment greater than zero.' });
    }
    if (prinPaid > currentPrincipal) {
      return res.status(400).json({ error: 'Part Principal payment cannot exceed current principal balance.' });
    }

    const purityUpper = String(pledge.purity_karat || '22K').toUpperCase();
    const liveRate = purityUpper.includes('24')
      ? Number(store.goldRates?.rate24k || 8200)
      : purityUpper.includes('18')
        ? Number(store.goldRates?.rate18k || 6150)
        : purityUpper.includes('SILVER')
          ? Math.round(Number(store.goldRates?.silverRate10g || 960) / 10)
          : Number(store.goldRates?.rate22k || 7500);

    const evalRate = Number(current_rate_per_gram) > 0 ? Number(current_rate_per_gram) : liveRate;
    const activeItems = (Array.isArray(pledge.items) ? pledge.items : []).filter((it) => it.status !== 'released');
    const netWeight = activeItems.length > 0
      ? Number(activeItems.reduce((s, it) => s + Number(it.net_weight || 0), 0).toFixed(3))
      : Number(pledge.net_weight || 0);
    const currentValuation = Math.round(netWeight * evalRate);
    const ltvBefore = currentValuation > 0 ? Number(((currentPrincipal / currentValuation) * 100).toFixed(1)) : 0;

    const newPrincipalBalance = Math.max(0, currentPrincipal - prinPaid);
    const ltvAfter = currentValuation > 0 ? Number(((newPrincipalBalance / currentValuation) * 100).toFixed(1)) : 0;
    const isFullyClosed = newPrincipalBalance <= 0;

    const cleanMode = normalizePaymentMode(payment_mode);
    const isCashMode = isCashPaymentMode(cleanMode);
    const today = new Date().toISOString().split('T')[0];
    const year = new Date().getFullYear();
    const customer = store.customers.find((c) => c.id === pledge.customer_id);

    const nextRepId = store.repayments.length > 0 ? Math.max(...store.repayments.map((r) => r.id)) + 1 : 1;
    const rcpPrefix = String(company.receipt_prefix || store.settings?.prefix_settings?.receipt_prefix || 'RCP').trim().toUpperCase();
    const receiptNo = `${rcpPrefix}-MC-${year}-${String(nextRepId).padStart(4, '0')}`;

    const repaymentRecord = {
      id: nextRepId,
      receipt_no: receiptNo,
      company_id: company.id,
      company_name: company.company_name,
      pledge_id: pledge.id,
      pledge_no: pledge.pledge_no,
      customer_id: pledge.customer_id,
      customer_name: customer?.full_name || 'Customer',
      customer_phone: customer?.phone || '',
      payment_date: today,
      payment_type: 'margin_call_adjustment',
      principal_paid: prinPaid,
      interest_paid: intPaid,
      penalty_paid: 0,
      discount_amount: 0,
      total_paid: totalPaid,
      payment_mode: cleanMode,
      transaction_ref: String(transaction_ref || '').trim(),
      remaining_principal: newPrincipalBalance,
      packet_released_from_vault: isFullyClosed ? 1 : 0,
      previous_vault_location: pledge.vault_location,
      remarks: String(remarks || `Gold rate drop margin call adjustment (LTV ${ltvBefore}% -> ${ltvAfter}%)`).trim(),
      bill_status: 'active',
      audit_trail: [],
      created_by: req.auth?.user?.full_name || 'Staff',
      created_at: new Date().toISOString()
    };

    store.repayments.unshift(repaymentRecord);

    // Update & restructure pledge balance cleanly
    pledge.current_principal_balance = newPrincipalBalance;
    if (restructure_valuation) {
      pledge.market_rate_per_gram = evalRate;
      pledge.market_valuation = currentValuation;
      pledge.max_eligible_loan = Math.round(currentValuation * (Number(safe_ltv_threshold || 75) / 100));
    }

    const extMonths = Math.max(0, Math.min(24, Math.round(Number(extend_months) || 0)));
    if (extMonths > 0 && !isFullyClosed) {
      const baseDue = new Date(`${pledge.due_date || today}T00:00:00`);
      if (!Number.isNaN(baseDue.getTime())) {
        baseDue.setMonth(baseDue.getMonth() + extMonths);
        pledge.due_date = baseDue.toISOString().split('T')[0];
      }
    }

    if (isFullyClosed) {
      pledge.status = 'closed';
      pledge.closed_at = new Date().toISOString();
      pledge.vault_location = 'Released to Borrower';
    } else if (pledge.loan_repayment_type === 'emi' && Array.isArray(pledge.emi_schedule)) {
      const paidRows = pledge.emi_schedule.filter((row) => row.status === 'paid');
      const remainingMonths = Math.max(1, Number(pledge.emi_tenure_months || pledge.emi_schedule.length) - paidRows.length);
      const updatedPlan = buildEmiSchedule({
        principal: newPrincipalBalance,
        monthlyRatePercent: Number(pledge.interest_rate_monthly || 1.5),
        tenureMonths: remainingMonths,
        startDate: today
      });
      pledge.emi_amount = updatedPlan.emi_amount;
      pledge.emi_schedule = [
        ...paidRows,
        ...updatedPlan.schedule.map((row, idx) => ({
          ...row,
          installment_no: paidRows.length + idx + 1
        }))
      ];
    }

    const adjustmentEntry = {
      id: `MC-${Date.now()}`,
      receipt_no: receiptNo,
      date: today,
      rate_per_gram: evalRate,
      valuation: currentValuation,
      principal_before: currentPrincipal,
      principal_paid: prinPaid,
      interest_paid: intPaid,
      total_paid: totalPaid,
      principal_after: newPrincipalBalance,
      ltv_before: ltvBefore,
      ltv_after: ltvAfter,
      restructured_valuation: Boolean(restructure_valuation),
      extended_months: extMonths,
      payment_mode: cleanMode,
      remarks: repaymentRecord.remarks,
      staff_name: req.auth?.user?.full_name || 'Staff',
      created_at: new Date().toISOString()
    };

    pledge.margin_call_history = [adjustmentEntry, ...(Array.isArray(pledge.margin_call_history) ? pledge.margin_call_history : [])];
    pledge.updated_at = new Date().toISOString();

    const auditEntry = buildBillAuditEntry(
      req,
      'edited',
      repaymentRecord.remarks,
      `Margin Call Adjust (${receiptNo}): Part-Principal ₹${prinPaid.toLocaleString('en-IN')} + Interest ₹${intPaid.toLocaleString('en-IN')} | LTV ${ltvBefore}% → ${ltvAfter}%`
    );
    pledge.audit_logs = [auditEntry, ...(Array.isArray(pledge.audit_logs) ? pledge.audit_logs : [])];

    // Sync Accounts Ledgers, Branch Balances & Receipt Voucher in real time
    const targetLedger = resolveCompanySettlementLedger(store.ledgers, company.id, cleanMode);
    const principalLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
    const interestLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('interest yield'));

    if (targetLedger) targetLedger.current_balance = Number(targetLedger.current_balance || 0) + totalPaid;
    if (principalLedger && prinPaid > 0) principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) - prinPaid);
    if (interestLedger && intPaid > 0) interestLedger.current_balance = Number(interestLedger.current_balance || 0) + intPaid;

    const branchId = Number(pledge.location_id || 1);
    if (isCashMode && store.branchCashBalances) {
      store.branchCashBalances[branchId] = Number(store.branchCashBalances[branchId] || 0) + totalPaid;
    } else if (!isCashMode && store.branchBankBalances) {
      store.branchBankBalances[branchId] = Number(store.branchBankBalances[branchId] || 0) + totalPaid;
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
        debit_ledger: targetLedger?.name || (isCashMode ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
        credit_ledger: prinPaid >= intPaid ? (principalLedger?.name || 'Gold Loan Principal Advance') : (interestLedger?.name || 'Gold Loan Interest Yield Income'),
        amount: totalPaid,
        mode: formatPaymentModeLabel(cleanMode),
        ref_no: transaction_ref ? `${receiptNo} / ${transaction_ref}` : receiptNo,
        party: customer?.full_name || 'Customer',
        narration: `[${company.short_code || company.company_name}] Margin Call Adjustment ${receiptNo} (${pledge.pledge_no}): Part-Principal ₹${prinPaid} + Interest ₹${intPaid} | LTV ${ltvBefore}% → ${ltvAfter}%`
      });
    }

    return res.status(201).json({
      message: `Margin call adjustment ${receiptNo} recorded. Principal reduced to ₹${newPrincipalBalance.toLocaleString('en-IN')} (LTV ${ltvBefore}% → ${ltvAfter}%).`,
      receipt: repaymentRecord,
      adjustment: adjustmentEntry,
      pledge: buildEnrichedPledge(pledge, store)
    });
  } catch (err) {
    console.error('Margin adjustment error:', err);
    return res.status(500).json({ error: 'Failed to process margin call adjustment.' });
  }
});

// PUT /api/pledges/:id/bill — Edit Pledge Disbursement Bill with mandatory reason, ledger sync & user audit trail
router.put('/:id/bill', requireCrudPermission(['bill_reports', 'pledge', 'customer'], 'edit'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const pledge = (store.pledges || []).find((p) => p.id === id);

    if (!pledge) {
      return res.status(404).json({ error: 'Pledge bill not found.' });
    }
    if (pledge.bill_status === 'cancelled' || pledge.status === 'cancelled') {
      return res.status(400).json({ error: 'Cancelled pledge bills cannot be edited.' });
    }

    const { loan_amount, processing_fee, doc_charges, vault_location, notes, reason } = req.body || {};
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      return res.status(400).json({ error: 'Please provide a clear edit reason (at least 3 characters) for the audit trail.' });
    }

    const oldLoan = Number(pledge.loan_amount || 0);
    const oldProcFee = Number(pledge.processing_fee || 0);
    const oldDocChg = Number(pledge.doc_charges || 0);
    const oldNetDisb = Number(pledge.net_disbursed_amount ?? (oldLoan - oldProcFee - oldDocChg));

    const newLoan = loan_amount !== undefined ? Math.max(100, Number(loan_amount) || 0) : oldLoan;
    const newProcFee = processing_fee !== undefined ? Math.max(0, Number(processing_fee) || 0) : oldProcFee;
    const newDocChg = doc_charges !== undefined ? Math.max(0, Number(doc_charges) || 0) : oldDocChg;
    const newNetDisb = Math.max(0, newLoan - newProcFee - newDocChg);

    const deltaLoan = newLoan - oldLoan;
    const deltaFees = (newProcFee + newDocChg) - (oldProcFee + oldDocChg);
    const deltaNetDisb = newNetDisb - oldNetDisb;

    // Sync Company-Scoped Accounts Ledgers using the pledge's disbursement payment mode
    const editCompany = getCompanyById(store, pledge.company_id);
    const settlementLedger = resolveCompanySettlementLedger(store.ledgers, editCompany.id, pledge.payment_mode || 'cash');
    const principalLedger = findCompanyLedger(store.ledgers, editCompany.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
    const feeLedger = findCompanyLedger(store.ledgers, editCompany.id, (l) => String(l.name || '').toLowerCase().includes('processing fee'));

    if (settlementLedger && deltaNetDisb !== 0) {
      settlementLedger.current_balance = Number(settlementLedger.current_balance || 0) - deltaNetDisb;
    }
    if (principalLedger && deltaLoan !== 0) {
      principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) + deltaLoan);
    }
    if (feeLedger && deltaFees !== 0) {
      feeLedger.current_balance = Math.max(0, Number(feeLedger.current_balance || 0) + deltaFees);
    }

    // Update current principal balance by delta
    if (deltaLoan !== 0) {
      pledge.current_principal_balance = Math.max(0, Number(pledge.current_principal_balance || 0) + deltaLoan);
    }

    // Post adjustment voucher
    if (Array.isArray(store.vouchers) && (deltaLoan !== 0 || deltaFees !== 0)) {
      const customer = (store.customers || []).find((c) => c.id === pledge.customer_id);
      const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
      const vchPrefix = String(editCompany.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      const today = new Date().toISOString().split('T')[0];
      const year = new Date().getFullYear();
      store.vouchers.unshift({
        id: nextVchId,
        voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
        company_id: editCompany.id,
        company_name: editCompany.company_name,
        date: today,
        type: 'Journal',
        debit_ledger: principalLedger?.name || 'Gold Loan Principal Advance',
        credit_ledger: settlementLedger?.name || 'Cash in Hand (Safe Vault)',
        amount: Math.abs(deltaNetDisb || deltaLoan),
        mode: formatPaymentModeLabel(pledge.payment_mode || 'cash'),
        ref_no: pledge.pledge_no,
        party: customer?.full_name || 'Customer',
        narration: `Pledge Bill Edit (${pledge.pledge_no}): ₹${oldLoan} -> ₹${newLoan} | Reason: ${cleanReason} (By ${req.auth?.user?.full_name || 'Staff'})`
      });
    }

    const changeParts = [];
    if (oldLoan !== newLoan) changeParts.push(`Loan ₹${oldLoan.toLocaleString('en-IN')} → ₹${newLoan.toLocaleString('en-IN')}`);
    if (oldProcFee !== newProcFee) changeParts.push(`Processing Fee ₹${oldProcFee} → ₹${newProcFee}`);
    if (oldDocChg !== newDocChg) changeParts.push(`Doc Charges ₹${oldDocChg} → ₹${newDocChg}`);
    if (vault_location && vault_location !== pledge.vault_location) changeParts.push(`Vault ${pledge.vault_location} → ${vault_location}`);
    if (changeParts.length === 0) changeParts.push('Updated pledge bill notes/details');

    const auditEntry = buildBillAuditEntry(req, 'edited', cleanReason, changeParts.join(' · '));

    pledge.loan_amount = newLoan;
    pledge.processing_fee = newProcFee;
    pledge.doc_charges = newDocChg;
    pledge.net_disbursed_amount = newNetDisb;
    if (vault_location !== undefined && String(vault_location).trim()) pledge.vault_location = String(vault_location).trim();
    if (notes !== undefined) pledge.notes = String(notes).trim();
    pledge.bill_status = 'edited';
    pledge.last_edited_by = auditEntry.staff_name;
    pledge.last_edited_at = auditEntry.timestamp;
    if (!Array.isArray(pledge.audit_trail)) pledge.audit_trail = [];
    pledge.audit_trail.unshift(auditEntry);

    return res.json({
      message: `Pledge Bill ${pledge.pledge_no} updated and audited by ${auditEntry.staff_name}.`,
      pledge: buildEnrichedPledge(pledge, store),
      audit_entry: auditEntry
    });
  } catch (err) {
    console.error('Edit pledge bill error:', err);
    return res.status(500).json({ error: 'Failed to update pledge bill.' });
  }
});

// POST /api/pledges/:id/cancel-bill — Cancel Pledge Disbursement Bill with mandatory reason, full reversal & audit trail
router.post('/:id/cancel-bill', requireCrudPermission(['bill_reports', 'pledge', 'customer'], 'delete'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const pledge = (store.pledges || []).find((p) => p.id === id);

    if (!pledge) {
      return res.status(404).json({ error: 'Pledge bill not found.' });
    }
    if (pledge.bill_status === 'cancelled' || pledge.status === 'cancelled') {
      return res.status(400).json({ error: 'This pledge bill is already cancelled.' });
    }
    if (pledge.status === 'repledged') {
      return res.status(400).json({ error: 'Cannot cancel a pledge bill currently repledged in a bank. Release it from the bank first.' });
    }
    const hasActiveRepayments = (store.repayments || []).some(
      (r) => (Number(r.pledge_id) === Number(pledge.id) || r.pledge_no === pledge.pledge_no) && r.bill_status !== 'cancelled'
    );
    if (hasActiveRepayments) {
      return res.status(400).json({ error: 'Cannot cancel a pledge bill while active payment receipts exist. Cancel the payment receipts first.' });
    }

    const { reason } = req.body || {};
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      return res.status(400).json({ error: 'Please provide a mandatory cancellation reason (at least 3 characters).' });
    }

    const loanAmt = Number(pledge.loan_amount || 0);
    const procFee = Number(pledge.processing_fee || 0);
    const docChg = Number(pledge.doc_charges ?? pledge.doc_fee ?? 0);
    const appFee = Number(pledge.appraisal_fee || 0);
    const totalFees = procFee + docChg + appFee;
    const advanceInterest = Number(pledge.advance_interest_deducted || 0);
    const netDisb = Number(pledge.net_disbursed_amount ?? Math.max(0, loanAmt - totalFees - advanceInterest));
    const cleanMode = normalizePaymentMode(pledge.payment_mode || 'cash');
    const branchId = Number(pledge.location_id || 1);

    // Reverse Company-Scoped Accounts Ledgers using the pledge's disbursement payment mode
    const cancelCompany = getCompanyById(store, pledge.company_id);
    const settlementLedger = resolveCompanySettlementLedger(store.ledgers, cancelCompany.id, cleanMode);
    const principalLedger = findCompanyLedger(store.ledgers, cancelCompany.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
    const feeLedger = findCompanyLedger(store.ledgers, cancelCompany.id, (l) => {
      const n = String(l.name || '').toLowerCase();
      return n.includes('processing fee') || n.includes('fee');
    });
    const intLedger = findCompanyLedger(store.ledgers, cancelCompany.id, (l) => {
      const n = String(l.name || '').toLowerCase();
      return n.includes('interest yield') || n.includes('interest income');
    });

    if (settlementLedger) settlementLedger.current_balance = Number(settlementLedger.current_balance || 0) + netDisb;
    if (principalLedger) principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) - Number(pledge.current_principal_balance ?? loanAmt));
    if (feeLedger && totalFees > 0) feeLedger.current_balance = Math.max(0, Number(feeLedger.current_balance || 0) - totalFees);
    if (intLedger && advanceInterest > 0) intLedger.current_balance = Math.max(0, Number(intLedger.current_balance || 0) - advanceInterest);

    // Reverse branch-level cash/bank balance tracker
    if (isCashPaymentMode(cleanMode)) {
      if (store.branchCashBalances) {
        store.branchCashBalances[branchId] = Number(store.branchCashBalances[branchId] || 0) + netDisb;
      }
    } else if (store.branchBankBalances) {
      store.branchBankBalances[branchId] = Number(store.branchBankBalances[branchId] || 0) + netDisb;
    }

    // Post balanced Reversal Vouchers
    if (Array.isArray(store.vouchers) && (loanAmt > 0 || netDisb > 0)) {
      const customer = (store.customers || []).find((c) => c.id === pledge.customer_id);
      let nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
      const vchPrefix = String(cancelCompany.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      const today = new Date().toISOString().split('T')[0];
      const year = new Date().getFullYear();
      const settlementName = settlementLedger?.name || (isCashPaymentMode(cleanMode) ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c');
      store.vouchers.unshift({
        id: nextVchId++,
        voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
        company_id: cancelCompany.id,
        company_name: cancelCompany.company_name,
        date: today,
        type: 'Receipt',
        debit_ledger: settlementName,
        credit_ledger: principalLedger?.name || 'Gold Loan Principal Advance',
        amount: loanAmt,
        mode: formatPaymentModeLabel(cleanMode),
        ref_no: pledge.pledge_no,
        party: customer?.full_name || 'Customer',
        narration: `Pledge Bill CANCELLED (${pledge.pledge_no}): Reversed Principal ₹${loanAmt} | Reason: ${cleanReason} (By ${req.auth?.user?.full_name || 'Staff'})`
      });
      if (totalFees > 0) {
        store.vouchers.unshift({
          id: nextVchId++,
          voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
          company_id: cancelCompany.id,
          company_name: cancelCompany.company_name,
          date: today,
          type: 'Payment',
          debit_ledger: feeLedger?.name || 'Doc & Appraisal Fee Income',
          credit_ledger: settlementName,
          amount: totalFees,
          mode: formatPaymentModeLabel(cleanMode),
          ref_no: `${pledge.pledge_no} / FEE-REV`,
          party: customer?.full_name || 'Customer',
          narration: `Pledge Bill CANCELLED (${pledge.pledge_no}): Reversed Fees ₹${totalFees}`
        });
      }
      if (advanceInterest > 0) {
        store.vouchers.unshift({
          id: nextVchId++,
          voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
          company_id: cancelCompany.id,
          company_name: cancelCompany.company_name,
          date: today,
          type: 'Payment',
          debit_ledger: intLedger?.name || 'Gold Loan Interest Yield Income',
          credit_ledger: settlementName,
          amount: advanceInterest,
          mode: formatPaymentModeLabel(cleanMode),
          ref_no: `${pledge.pledge_no} / PRE-INT-REV`,
          party: customer?.full_name || 'Customer',
          narration: `Pledge Bill CANCELLED (${pledge.pledge_no}): Reversed Pre-Interest ₹${advanceInterest}`
        });
      }
    }

    const auditEntry = buildBillAuditEntry(
      req,
      'cancelled',
      cleanReason,
      `Cancelled Pledge Loan ₹${loanAmt.toLocaleString('en-IN')} (Net Cash Reversed ₹${netDisb.toLocaleString('en-IN')})`
    );

    pledge.bill_status = 'cancelled';
    pledge.status = 'cancelled';
    pledge.current_principal_balance = 0;
    pledge.accrued_interest = 0;
    pledge.total_outstanding = 0;
    pledge.vault_location = 'Cancelled / Returned';
    pledge.cancelled_by = auditEntry.staff_name;
    pledge.cancelled_at = auditEntry.timestamp;
    pledge.cancel_reason = cleanReason;
    if (!Array.isArray(pledge.audit_trail)) pledge.audit_trail = [];
    pledge.audit_trail.unshift(auditEntry);

    return res.json({
      message: `Pledge Bill ${pledge.pledge_no} cancelled and ledgers reversed by ${auditEntry.staff_name}.`,
      pledge: buildEnrichedPledge(pledge, store),
      audit_entry: auditEntry
    });
  } catch (err) {
    console.error('Cancel pledge bill error:', err);
    return res.status(500).json({ error: 'Failed to cancel pledge bill.' });
  }
});

// POST batch import pledges from CSV/Excel
router.post('/batch-import', requireCrudPermission('pledge', 'create'), (req, res) => {
  try {
    const { records = [], company_id = null } = req.body;
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'No pledge records provided for import' });
    }

    const store = getStore();
    const resolvedCompany = resolveEntryCompany(req, store, company_id);
    const company = resolvedCompany.company || store.companies?.[0] || { id: 1, company_name: 'MRT Gold Main Shop', pledge_prefix: 'PKT' };

    const imported = [];
    const errors = [];
    const year = new Date().getFullYear();
    const pktPrefix = String(company.pledge_prefix || store.settings?.prefix_settings?.pledge_prefix || 'PKT').trim().toUpperCase();

    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      try {
        const custName = String(rec.customer_name || '').trim();
        const custPhone = String(rec.customer_phone || '').trim();
        const loanAmount = Number(rec.loan_amount || rec.principal || 0);

        if (!custName || loanAmount <= 0) {
          errors.push({ row: i + 1, error: 'Customer Name and valid Principal Amount are required' });
          continue;
        }

        // 1. Resolve or Create Customer
        let customer = (store.customers || []).find(
          (c) => (custPhone && String(c.phone).trim() === custPhone) ||
            (String(c.full_name).trim().toLowerCase() === custName.toLowerCase() && c.phone === custPhone)
        );

        if (!customer) {
          const nextCustId = store.customers.length > 0 ? Math.max(...store.customers.map((c) => c.id)) + 1 : 1;
          const cleanCustCode = rec.customer_code && String(rec.customer_code).trim()
            ? String(rec.customer_code).trim()
            : `CUST-${1000 + nextCustId}`;

          customer = {
            id: nextCustId,
            customer_code: cleanCustCode,
            full_name: custName,
            phone: custPhone || '+91 98000 00000',
            address: rec.customer_address || 'Imported Customer Address',
            city: rec.customer_city || 'Chennai',
            state: 'Tamil Nadu',
            aadhaar_number: rec.customer_aadhaar || '',
            pan_number: rec.customer_pan || '',
            kyc_status: 'verified',
            photo_url: '',
            created_at: new Date().toISOString()
          };
          store.customers.push(customer);
        }

        // 2. Resolve Scheme
        let scheme = (store.schemes || []).find(
          (s) => (rec.scheme_name && s.scheme_name?.toLowerCase() === String(rec.scheme_name).toLowerCase()) ||
            (rec.scheme_code && s.scheme_code?.toLowerCase() === String(rec.scheme_code).toLowerCase()) ||
            (rec.scheme_id && Number(s.id) === Number(rec.scheme_id))
        ) || store.schemes?.[0] || { id: 1, scheme_name: 'Standard Gold Scheme', interest_rate_monthly: 1.5, max_tenure_months: 12 };

        const monthlyRate = Number(rec.interest_rate !== undefined && rec.interest_rate !== null && rec.interest_rate !== '' ? rec.interest_rate : scheme.interest_rate_monthly || 1.5);
        const tenureMonths = Number(rec.tenure_months || scheme.max_tenure_months || 12);
        const cleanLoanDate = rec.loan_date && !Number.isNaN(new Date(rec.loan_date).getTime())
          ? String(rec.loan_date).split('T')[0]
          : new Date().toISOString().split('T')[0];

        let dueDate = rec.due_date;
        if (!dueDate || Number.isNaN(new Date(dueDate).getTime())) {
          const dObj = new Date(`${cleanLoanDate}T00:00:00`);
          dObj.setMonth(dObj.getMonth() + tenureMonths);
          dueDate = dObj.toISOString().split('T')[0];
        }

        // 3. Unique Pledge No & Barcode
        const nextId = store.pledges.length > 0 ? Math.max(...store.pledges.map((p) => p.id)) + 1 : 1;
        const serialStr = String(store.pledges.length + 1).padStart(4, '0');
        const pledgeNo = (rec.pledge_no && String(rec.pledge_no).trim()) || `${pktPrefix}-${year}-${serialStr}`;
        const barcode = `${pledgeNo}BARCODE`;

        const isPre = String(rec.interest_method || 'post').toLowerCase() === 'pre';
        const isEmi = String(rec.loan_repayment_type || 'interest').toLowerCase() === 'emi';

        const grossWeight = Number(rec.gross_weight || rec.net_weight || 10);
        const netWeight = Number(rec.net_weight || rec.gross_weight || 10);
        const docCharges = Number(rec.doc_fee ?? rec.doc_charges ?? 50);
        const appraisalFee = Number(rec.appraisal_fee ?? 0);
        const processingCharges = Number(rec.processing_charges ?? rec.processing_fee ?? 0);
        const advanceInterest = isPre ? Math.round(loanAmount * (monthlyRate / 100)) : 0;
        const netDisbursed = Math.max(0, loanAmount - advanceInterest - docCharges - appraisalFee - processingCharges);

        const jewelItem = {
          id: 1,
          item_name: rec.ornaments || rec.item_name || 'Gold Ornaments',
          category: 'Gold',
          purity: rec.purity || '22K (916)',
          count: Number(rec.item_count || 1),
          gross_weight: grossWeight,
          net_weight: netWeight,
          stone_weight: Math.max(0, grossWeight - netWeight),
          damage_remarks: rec.damage_remarks || 'Good Purity / Standard Hallmarked'
        };

        const newPledge = {
          id: nextId,
          company_id: company.id,
          company_name: company.company_name,
          pledge_no: pledgeNo,
          packet_barcode: barcode,
          customer_id: customer.id,
          scheme_id: scheme.id,
          loan_date: cleanLoanDate,
          disbursement_date: cleanLoanDate,
          due_date: dueDate,
          gross_weight: grossWeight,
          net_weight: netWeight,
          stone_weight: Math.max(0, grossWeight - netWeight),
          market_rate_per_gram: Number(rec.market_rate_per_gram || 7200),
          market_valuation: Number(rec.market_valuation || netWeight * 7200),
          ltv_percent: Number(rec.ltv_percent || 75),
          loan_amount: loanAmount,
          current_principal_balance: Number(rec.current_principal_balance !== undefined ? rec.current_principal_balance : loanAmount),
          current_interest_balance: Number(rec.current_interest_balance || 0),
          interest_rate_monthly: monthlyRate,
          interest_rate_annual: Number((monthlyRate * 12).toFixed(2)),
          interest_method: isPre ? 'pre' : 'post',
          advance_interest_deducted: advanceInterest,
          net_cash_disbursed: netDisbursed,
          doc_charges: docCharges,
          doc_fee: docCharges,
          appraisal_fee: appraisalFee,
          processing_charges: processingCharges,
          processing_fee: processingCharges,
          loan_repayment_type: isEmi ? 'emi' : 'interest',
          repayment_type: isEmi ? 'emi' : 'interest',
          emi_tenure_months: tenureMonths,
          status: 'active',
          bill_status: 'active',
          vault_location: rec.vault_location || 'Locker-A / Shelf-1',
          items: [jewelItem],
          notes: rec.notes || 'Imported via CSV/Excel Batch Import',
          created_at: `${cleanLoanDate}T10:00:00.000Z`
        };

        // 4. Accounting Voucher Integration (Real-time Accounts sync)
        if (store.accounts && Array.isArray(store.accounts.vouchers)) {
          const nextVoucherNo = `VCH-IMP-${newPledge.id}-${Date.now().toString().slice(-4)}`;
          store.accounts.vouchers.push({
            id: `vch-imp-${newPledge.id}`,
            voucher_no: nextVoucherNo,
            voucher_type: 'payment',
            date: cleanLoanDate,
            company_id: company.id,
            company_name: company.company_name,
            account_debit: 'Pawn Loan Portfolio Assets',
            account_credit: 'Main Branch Cash in Hand',
            amount: loanAmount,
            narration: `Batch Import: Gold Loan Disbursement for ${pledgeNo} (${customer.full_name})`,
            created_at: new Date().toISOString()
          });
        }

        store.pledges.unshift(newPledge);
        imported.push(newPledge);
      } catch (rowErr) {
        errors.push({ row: i + 1, error: rowErr.message });
      }
    }

    return res.status(201).json({
      success: true,
      message: `Successfully imported ${imported.length} loan records.`,
      imported_count: imported.length,
      error_count: errors.length,
      imported,
      errors
    });
  } catch (err) {
    console.error('Batch pledge import error:', err);
    return res.status(500).json({ error: 'Failed to execute batch loan import: ' + err.message });
  }
});

// POST Auditor Jewel Purity & Purity-Based Loan Value Verification
router.post('/:id/audit', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const idx = (store.pledges || []).findIndex((p) => p.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Pledge packet not found for audit' });
    }

    const pledge = store.pledges[idx];
    const {
      audited_purity = '22K/916',
      audited_net_weight,
      audited_condition = 'Good / Intact',
      audit_status = 'Verified',
      audit_remarks = '',
      purity_based_loan_value = 0,
      purity_market_valuation = 0,
      disbursed_principal = 0,
      variance_amount = 0,
      actual_ltv_percent = 0
    } = req.body || {};

    const allowedStatuses = new Set(['Verified', 'Purity Mismatch', 'Over-Loan Flag', 'Vault Check']);
    const cleanStatus = allowedStatuses.has(audit_status) ? audit_status : 'Verified';

    const verification = {
      audited_purity: String(audited_purity || '22K/916').trim(),
      audited_net_weight: Number(audited_net_weight ?? pledge.total_net_weight_grams ?? 0),
      audited_condition: String(audited_condition || 'Good / Intact').trim(),
      audit_status: cleanStatus,
      audit_remarks: String(audit_remarks || '').trim(),
      purity_market_valuation: Math.round(Number(purity_market_valuation) || 0),
      purity_based_loan_value: Math.round(Number(purity_based_loan_value) || 0),
      disbursed_principal: Math.round(Number(disbursed_principal) || 0),
      variance_amount: Math.round(Number(variance_amount) || 0),
      actual_ltv_percent: Number(actual_ltv_percent) || 0,
      audited_by: req.auth?.user?.full_name || req.auth?.user?.username || 'Auditor',
      audited_by_role: req.auth?.user?.role || 'Auditor',
      audited_at: new Date().toISOString()
    };

    pledge.auditor_verification = verification;
    persistStore();

    return res.json({
      success: true,
      message: `Auditor verification saved for ${pledge.pledge_no}`,
      pledge,
      auditor_verification: verification
    });
  } catch (err) {
    console.error('Auditor verification error:', err);
    return res.status(500).json({ error: 'Failed to save auditor verification' });
  }
});

// DELETE / void pledge
router.delete('/:id', requireCrudPermission('pledge', 'delete'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    store.pledges = store.pledges.filter(p => p.id !== id);
    res.json({ success: true, message: 'Pledge packet removed / voided' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete pledge' });
  }
});

export default router;
