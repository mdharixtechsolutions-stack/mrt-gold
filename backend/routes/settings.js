import { Router } from 'express';
import { getStore, persistStore } from '../db.js';
import { requirePermission } from './auth.js';
import { getAllCompanies, getDefaultCompany, getAllowedCompanyIdsForUser, maskSecret } from '../utils/companyUtils.js';
import { getCustomerAppSettings } from './customerApp.js';

const router = Router();

const ALLOWED_LANGUAGES = ['en', 'ta', 'hi', 'te', 'kn', 'ml'];
const ALLOWED_TELEPHONY_PROVIDERS = ['exotel', 'twilio', 'knowlarity', 'kaleyra'];
const ALLOWED_VOICE_LANGUAGES = ['ta-IN', 'en-IN'];
const PREFIX_REGEX = /^[A-Z0-9]{2,8}$/;

function sanitizePrefix(val, fallback) {
  const cleaned = String(val || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return PREFIX_REGEX.test(cleaned) ? cleaned : fallback;
}

function buildSafeTelephonyConfig(telephony = {}) {
  const hasSid = Boolean(String(telephony.account_sid || '').trim());
  const hasKey = Boolean(String(telephony.api_key || '').trim());
  const hasToken = Boolean(String(telephony.api_token || '').trim());
  return {
    provider: ALLOWED_TELEPHONY_PROVIDERS.includes(telephony.provider) ? telephony.provider : 'exotel',
    account_sid_masked: maskSecret(telephony.account_sid),
    api_key_masked: maskSecret(telephony.api_key),
    api_token_masked: maskSecret(telephony.api_token),
    has_account_sid: hasSid,
    has_api_key: hasKey,
    has_api_token: hasToken,
    is_live_configured: hasKey && hasToken,
    caller_id: String(telephony.caller_id || '+91 44 2434 5678'),
    default_language: ALLOWED_VOICE_LANGUAGES.includes(telephony.default_language) ? telephony.default_language : 'ta-IN',
    enabled: Boolean(telephony.enabled && hasKey && hasToken)
  };
}

// GET /api/settings — Readable by any authenticated staff (returns companies, masked telephony, prefixes, language)
router.get('/', (req, res) => {
  try {
    const store = getStore();
    const s = store.settings || {};
    const companies = getAllCompanies(store);
    const defaultComp = getDefaultCompany(store);
    const allowedIds = getAllowedCompanyIdsForUser(req.auth?.user, store);
    const permittedCompanies = companies.filter((c) => allowedIds.includes(c.id));

    res.json({
      company_profile: {
        id: defaultComp.id,
        company_name: defaultComp.company_name || s.company_name || 'Sri Murugan Gold Finance',
        license_no: defaultComp.license_no || s.license_no || 'PB/CHN/2026/891',
        gstin: defaultComp.gst_no || s.gstin || '',
        tagline: defaultComp.tagline || s.tagline || '',
        phone: defaultComp.phone || s.phone || '',
        email: defaultComp.email || s.email || '',
        upi_id: defaultComp.upi_id || s.upi_id || 'srimurugangold@upi',
        address: defaultComp.address || s.address || '',
        logo_url: defaultComp.logo_url || '',
        payment_qr_image: defaultComp.payment_qr_image || s.payment_qr_image || '',
        receipt_printer_type: s.receipt_printer_type || 'laser_a4',
        enable_photo_mandatory: Boolean(s.enable_photo_mandatory)
      },
      companies,
      permitted_companies: permittedCompanies,
      telephony: buildSafeTelephonyConfig(s.telephony),
      multi_language: {
        default_language: s.multi_language?.default_language || 'en',
        enabled_languages: Array.isArray(s.multi_language?.enabled_languages)
          ? s.multi_language.enabled_languages
          : ALLOWED_LANGUAGES,
        enable_google_translate_print: s.multi_language?.enable_google_translate_print !== false
      },
      prefix_settings: {
        customer_prefix: s.prefix_settings?.customer_prefix || 'CUST',
        pledge_prefix: s.prefix_settings?.pledge_prefix || s.auto_barcode_prefix || 'PKT',
        repledge_prefix: s.prefix_settings?.repledge_prefix || 'RPL',
        receipt_prefix: s.prefix_settings?.receipt_prefix || 'RCP',
        voucher_prefix: s.prefix_settings?.voucher_prefix || 'VCH',
        staff_prefix: s.prefix_settings?.staff_prefix || 'STF'
      },
      weighing_scale: {
        enabled: s.weighing_scale?.enabled !== false,
        connection_type: s.weighing_scale?.connection_type || 'web_serial',
        baud_rate: Number(s.weighing_scale?.baud_rate || 9600),
        data_bits: Number(s.weighing_scale?.data_bits || 8),
        stop_bits: Number(s.weighing_scale?.stop_bits || 1),
        parity: s.weighing_scale?.parity || 'none',
        bridge_url: s.weighing_scale?.bridge_url || 'http://localhost:8989/scale',
        model_name: s.weighing_scale?.model_name || 'Jewellery Precision Scale (0.001g)',
        tare_deduction_grams: Number(s.weighing_scale?.tare_deduction_grams || 0),
        auto_capture_stability_ms: Number(s.weighing_scale?.auto_capture_stability_ms || 800),
        allow_manual_override: s.weighing_scale?.allow_manual_override !== false
      },
      pledge_print_design: {
        header_title: s.pledge_print_design?.header_title || 'PLEDGE TICKET & GOLD APPRAISAL CONTRACT',
        sub_title: s.pledge_print_design?.sub_title || 'Authorized Pawn Brokers & Gold Loan Bankers',
        print_layout: s.pledge_print_design?.print_layout || 'dual_copy',
        paper_size: s.pledge_print_design?.paper_size || 'a4',
        show_company_logo: s.pledge_print_design?.show_company_logo !== false,
        show_branch_details: s.pledge_print_design?.show_branch_details !== false,
        show_license_gst: s.pledge_print_design?.show_license_gst !== false,
        show_loan_date: s.pledge_print_design?.show_loan_date !== false,
        show_due_date: s.pledge_print_design?.show_due_date !== false,
        show_doc_appraisal_fees: s.pledge_print_design?.show_doc_appraisal_fees !== false,
        show_interest_method: s.pledge_print_design?.show_interest_method !== false,
        show_emi_breakdown: s.pledge_print_design?.show_emi_breakdown !== false,
        show_damage_condition: s.pledge_print_design?.show_damage_condition !== false,
        show_scale_badge: s.pledge_print_design?.show_scale_badge !== false,
        show_customer_photo: s.pledge_print_design?.show_customer_photo !== false,
        show_jewel_photo: s.pledge_print_design?.show_jewel_photo !== false,
        show_customer_signature: s.pledge_print_design?.show_customer_signature !== false,
        show_authorized_signature: s.pledge_print_design?.show_authorized_signature !== false,
        show_qr_code: s.pledge_print_design?.show_qr_code !== false,
        show_barcode: s.pledge_print_design?.show_barcode !== false,
        show_terms: s.pledge_print_design?.show_terms !== false,
        terms_text: s.pledge_print_design?.terms_text || '1. The borrower affirms unencumbered legal ownership of all pledged jewellery. 2. Interest and repayment shall be settled according to the selected scheme and terms. 3. Overdue notices will be served after the statutory grace period before any public auction procedure.'
      },
      backup_summary: {
        customers_count: (store.customers || []).length,
        pledges_count: (store.pledges || []).length,
        repledges_count: (store.repledges || []).length,
        repayments_count: (store.repayments || []).length,
        ledgers_count: (store.ledgers || []).length,
        vouchers_count: (store.vouchers || []).length,
        staff_count: (store.staff || []).length,
        schemes_count: (store.schemes || []).length,
        locations_count: (store.locations || []).length,
        companies_count: companies.length,
        history: Array.isArray(s.backup_history) ? s.backup_history : []
      }
    });
  } catch (err) {
    console.error('[MRT Gold Settings] Fetch error:', err);
    res.status(500).json({ error: 'Failed to load system settings.' });
  }
});

// GET /api/settings/companies — List all companies + user's permitted companies
router.get('/companies', (req, res) => {
  try {
    const store = getStore();
    const companies = getAllCompanies(store);
    const allowedIds = getAllowedCompanyIdsForUser(req.auth?.user, store);
    return res.json({
      companies,
      permitted_companies: companies.filter((c) => allowedIds.includes(c.id))
    });
  } catch (err) {
    console.error('[MRT Gold Settings] Companies list error:', err);
    return res.status(500).json({ error: 'Failed to load companies.' });
  }
});

// POST /api/settings/companies — Add a new Company Profile under the single shop
router.post('/companies', requirePermission('settings'), (req, res) => {
  try {
    const store = getStore();
    if (!Array.isArray(store.companies)) store.companies = getAllCompanies(store);
    const {
      company_name,
      short_code = '',
      tagline = '',
      address = '',
      phone = '',
      email = '',
      upi_id = '',
      license_no = '',
      gst_no = '',
      logo_url = '',
      payment_qr_image = '',
      pledge_prefix = 'PKT',
      repledge_prefix = 'RPL',
      receipt_prefix = 'RCP',
      voucher_prefix = 'VCH',
      is_default = false
    } = req.body || {};

    const cleanName = String(company_name || '').trim();
    if (!cleanName || cleanName.length < 2) {
      return res.status(400).json({ error: 'Company Name is required (min 2 characters).' });
    }
    const cleanLogo = String(logo_url || '').trim();
    if (cleanLogo && !/^https?:\/\//i.test(cleanLogo) && !cleanLogo.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Logo URL must be a valid http(s) URL or uploaded image.' });
    }

    const nextId = store.companies.length > 0 ? Math.max(...store.companies.map((c) => c.id)) + 1 : 1;
    const derivedShort = sanitizePrefix(short_code || cleanName.replace(/[^A-Za-z]/g, '').slice(0, 4), `CO${nextId}`);

    if (is_default) {
      store.companies.forEach((c) => { c.is_default = false; });
    }

    const newCompany = {
      id: nextId,
      company_name: cleanName,
      short_code: derivedShort,
      tagline: String(tagline || '').trim(),
      address: String(address || '').trim(),
      phone: String(phone || '').trim(),
      email: String(email || '').trim(),
      upi_id: String(upi_id || '').trim() || `${derivedShort.toLowerCase()}gold@upi`,
      license_no: String(license_no || '').trim(),
      gst_no: String(gst_no || '').trim().toUpperCase(),
      logo_url: cleanLogo,
      payment_qr_image: String(payment_qr_image || '').trim(),
      pledge_prefix: sanitizePrefix(pledge_prefix, derivedShort),
      repledge_prefix: sanitizePrefix(repledge_prefix, `${derivedShort.slice(0, 3)}RP`),
      receipt_prefix: sanitizePrefix(receipt_prefix, `${derivedShort.slice(0, 3)}RC`),
      voucher_prefix: sanitizePrefix(voucher_prefix, `${derivedShort.slice(0, 3)}VC`),
      is_default: Boolean(is_default),
      is_active: true
    };

    store.companies.push(newCompany);

    // Auto-create starter Cash, Bank, Loan & Interest ledgers for the new Company so accounting works immediately
    if (!Array.isArray(store.ledgers)) store.ledgers = [];
    let nextLedId = store.ledgers.length > 0 ? Math.max(...store.ledgers.map((l) => l.id)) + 1 : 1;
    const starterLedgers = [
      { name: `Cash in Hand (${derivedShort})`, group: 'Current Assets', type: 'Asset' },
      { name: `Bank Current A/c (${derivedShort})`, group: 'Bank Accounts', type: 'Asset' },
      { name: `Gold Loan Principal Advance (${derivedShort})`, group: 'Loans & Advances', type: 'Asset' },
      { name: `Gold Loan Interest Income (${derivedShort})`, group: 'Direct Incomes', type: 'Income' },
      { name: `Bank Refinance Borrowing (${derivedShort})`, group: 'Secured Loans', type: 'Liability' }
    ];
    starterLedgers.forEach((sl) => {
      store.ledgers.push({
        id: nextLedId,
        company_id: newCompany.id,
        company_name: newCompany.company_name,
        code: `LED-${1000 + nextLedId}`,
        name: sl.name,
        group: sl.group,
        type: sl.type,
        opening_balance: 0,
        current_balance: 0
      });
      nextLedId += 1;
    });

    // Automatically grant Super Admin / Admin staff access to the newly added company
    (store.staff || []).forEach((s) => {
      if (s.role === 'Super Admin' || s.role === 'Admin') {
        if (!Array.isArray(s.allowed_company_ids)) s.allowed_company_ids = [];
        if (!s.allowed_company_ids.includes(newCompany.id)) s.allowed_company_ids.push(newCompany.id);
      }
    });

    return res.status(201).json({
      message: `Company "${cleanName}" created with dedicated accounting ledgers & bill prefixes.`,
      company: newCompany,
      companies: store.companies
    });
  } catch (err) {
    console.error('[MRT Gold Settings] Create company error:', err);
    return res.status(500).json({ error: 'Failed to create company profile.' });
  }
});

// PUT /api/settings/companies/:id — Update an existing Company Profile
router.put('/companies/:id', requirePermission('settings'), (req, res) => {
  try {
    const id = Number(req.params.id);
    const store = getStore();
    if (!Array.isArray(store.companies)) store.companies = getAllCompanies(store);
    const company = store.companies.find((c) => c.id === id);
    if (!company) return res.status(404).json({ error: 'Company profile not found.' });

    const {
      company_name,
      short_code,
      tagline,
      address,
      phone,
      email,
      upi_id,
      license_no,
      gst_no,
      logo_url,
      payment_qr_image,
      pledge_prefix,
      repledge_prefix,
      receipt_prefix,
      voucher_prefix,
      is_default,
      is_active
    } = req.body || {};

    if (company_name !== undefined) {
      const cleanName = String(company_name).trim();
      if (!cleanName) return res.status(400).json({ error: 'Company Name cannot be empty.' });
      company.company_name = cleanName;
    }
    if (short_code !== undefined) company.short_code = sanitizePrefix(short_code, company.short_code);
    if (tagline !== undefined) company.tagline = String(tagline).trim();
    if (address !== undefined) company.address = String(address).trim();
    if (phone !== undefined) company.phone = String(phone).trim();
    if (email !== undefined) company.email = String(email).trim();
    if (upi_id !== undefined) company.upi_id = String(upi_id).trim();
    if (license_no !== undefined) company.license_no = String(license_no).trim();
    if (gst_no !== undefined) company.gst_no = String(gst_no).trim().toUpperCase();
    if (logo_url !== undefined) {
      const cleanLogo = String(logo_url || '').trim();
      if (cleanLogo && !/^https?:\/\//i.test(cleanLogo) && !cleanLogo.startsWith('data:image/')) {
        return res.status(400).json({ error: 'Logo URL must be a valid http(s) URL or uploaded image.' });
      }
      company.logo_url = cleanLogo;
    }
    if (payment_qr_image !== undefined) {
      company.payment_qr_image = String(payment_qr_image || '').trim();
    }
    if (pledge_prefix !== undefined) company.pledge_prefix = sanitizePrefix(pledge_prefix, company.pledge_prefix);
    if (repledge_prefix !== undefined) company.repledge_prefix = sanitizePrefix(repledge_prefix, company.repledge_prefix);
    if (receipt_prefix !== undefined) company.receipt_prefix = sanitizePrefix(receipt_prefix, company.receipt_prefix);
    if (voucher_prefix !== undefined) company.voucher_prefix = sanitizePrefix(voucher_prefix, company.voucher_prefix);
    if (is_active !== undefined) company.is_active = Boolean(is_active);
    if (is_default) {
      store.companies.forEach((c) => { c.is_default = c.id === id; });
      if (store.settings) {
        store.settings.company_name = company.company_name;
        store.settings.license_no = company.license_no;
        store.settings.gstin = company.gst_no;
        store.settings.address = company.address;
        store.settings.phone = company.phone;
        store.settings.upi_id = company.upi_id;
        if (company.payment_qr_image) {
          store.settings.payment_qr_image = company.payment_qr_image;
        }
      }
    }

    return res.json({
      message: `Company "${company.company_name}" updated successfully.`,
      company,
      companies: store.companies
    });
  } catch (err) {
    console.error('[MRT Gold Settings] Update company error:', err);
    return res.status(500).json({ error: 'Failed to update company profile.' });
  }
});

// DELETE /api/settings/companies/:id — Delete non-default company if more than 1 exists
router.delete('/companies/:id', requirePermission('settings'), (req, res) => {
  try {
    const id = Number(req.params.id);
    const store = getStore();
    if (!Array.isArray(store.companies) || store.companies.length <= 1) {
      return res.status(400).json({ error: 'At least one active Company Profile is required.' });
    }
    const idx = store.companies.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Company profile not found.' });
    if (store.companies[idx].is_default) {
      return res.status(400).json({ error: 'Set another company as Default before removing this company.' });
    }
    const [removed] = store.companies.splice(idx, 1);
    return res.json({
      message: `Company "${removed.company_name}" removed.`,
      companies: store.companies
    });
  } catch (err) {
    console.error('[MRT Gold Settings] Delete company error:', err);
    return res.status(500).json({ error: 'Failed to delete company profile.' });
  }
});

// PUT /api/settings/telephony — Save Cloud Telephony API config (never returns raw secret tokens)
router.put('/telephony', requirePermission('settings'), (req, res) => {
  try {
    const store = getStore();
    if (!store.settings) store.settings = {};
    const existing = store.settings.telephony || {};
    const {
      provider = existing.provider || 'exotel',
      account_sid,
      api_key,
      api_token,
      caller_id = existing.caller_id || '',
      default_language = existing.default_language || 'ta-IN',
      enabled = existing.enabled
    } = req.body || {};

    if (!ALLOWED_TELEPHONY_PROVIDERS.includes(String(provider))) {
      return res.status(400).json({ error: 'Unsupported telephony provider.' });
    }
    if (!ALLOWED_VOICE_LANGUAGES.includes(String(default_language))) {
      return res.status(400).json({ error: 'Voice language must be Tamil (ta-IN) or English (en-IN).' });
    }

    const nextSid = account_sid !== undefined && String(account_sid).trim() !== ''
      ? String(account_sid).trim()
      : existing.account_sid || '';
    const nextKey = api_key !== undefined && String(api_key).trim() !== ''
      ? String(api_key).trim()
      : existing.api_key || '';
    const nextToken = api_token !== undefined && String(api_token).trim() !== ''
      ? String(api_token).trim()
      : existing.api_token || '';

    store.settings.telephony = {
      provider: String(provider),
      account_sid: nextSid,
      api_key: nextKey,
      api_token: nextToken,
      caller_id: String(caller_id || '').trim(),
      default_language: String(default_language),
      enabled: Boolean(enabled && nextKey && nextToken)
    };

    return res.json({
      message: 'Cloud Telephony & Voice Reminder settings saved securely.',
      telephony: buildSafeTelephonyConfig(store.settings.telephony)
    });
  } catch (err) {
    console.error('[MRT Gold Settings] Telephony update error:', err);
    return res.status(500).json({ error: 'Failed to save telephony settings.' });
  }
});

// PUT /api/settings — Update Company Profile, Multi Language, or Prefix Settings (requires 'settings' permission)
router.put('/', requirePermission('settings'), (req, res) => {
  try {
    const store = getStore();
    if (!store.settings) store.settings = {};
    const { company_profile, multi_language, prefix_settings, weighing_scale, pledge_print_design, customer_app } = req.body || {};

    if (company_profile && typeof company_profile === 'object') {
      const defComp = getDefaultCompany(store);
      if (company_profile.company_name !== undefined) {
        const name = String(company_profile.company_name).trim();
        if (!name) return res.status(400).json({ error: 'Company name cannot be empty.' });
        store.settings.company_name = name;
        if (defComp) defComp.company_name = name;
      }
      if (company_profile.license_no !== undefined) {
        store.settings.license_no = String(company_profile.license_no).trim();
        if (defComp) defComp.license_no = store.settings.license_no;
      }
      if (company_profile.gstin !== undefined) {
        store.settings.gstin = String(company_profile.gstin).trim().toUpperCase();
        if (defComp) defComp.gst_no = store.settings.gstin;
      }
      if (company_profile.tagline !== undefined) {
        store.settings.tagline = String(company_profile.tagline).trim();
        if (defComp) defComp.tagline = store.settings.tagline;
      }
      if (company_profile.phone !== undefined) {
        store.settings.phone = String(company_profile.phone).trim();
        if (defComp) defComp.phone = store.settings.phone;
      }
      if (company_profile.email !== undefined) {
        store.settings.email = String(company_profile.email).trim();
        if (defComp) defComp.email = store.settings.email;
      }
      if (company_profile.address !== undefined) {
        store.settings.address = String(company_profile.address).trim();
        if (defComp) defComp.address = store.settings.address;
      }
      if (company_profile.receipt_printer_type !== undefined) {
        store.settings.receipt_printer_type = String(company_profile.receipt_printer_type);
      }
      if (company_profile.enable_photo_mandatory !== undefined) {
        store.settings.enable_photo_mandatory = company_profile.enable_photo_mandatory ? 1 : 0;
      }
      if (company_profile.upi_id !== undefined) {
        store.settings.upi_id = String(company_profile.upi_id).trim();
        if (defComp) defComp.upi_id = store.settings.upi_id;
      }
      if (company_profile.payment_qr_image !== undefined) {
        store.settings.payment_qr_image = String(company_profile.payment_qr_image || '').trim();
        if (defComp) defComp.payment_qr_image = store.settings.payment_qr_image;
      }
    }

    if (multi_language && typeof multi_language === 'object') {
      if (!store.settings.multi_language) store.settings.multi_language = {};
      if (multi_language.default_language !== undefined) {
        const lang = String(multi_language.default_language);
        if (!ALLOWED_LANGUAGES.includes(lang)) {
          return res.status(400).json({ error: 'Unsupported default language selection.' });
        }
        store.settings.multi_language.default_language = lang;
      }
      if (Array.isArray(multi_language.enabled_languages)) {
        const valid = multi_language.enabled_languages.filter((l) => ALLOWED_LANGUAGES.includes(l));
        store.settings.multi_language.enabled_languages = valid.length > 0 ? valid : ['en'];
      }
      if (multi_language.enable_google_translate_print !== undefined) {
        store.settings.multi_language.enable_google_translate_print = Boolean(multi_language.enable_google_translate_print);
      }
    }

    if (prefix_settings && typeof prefix_settings === 'object') {
      const current = store.settings.prefix_settings || {};
      const updated = {
        customer_prefix: sanitizePrefix(prefix_settings.customer_prefix, current.customer_prefix || 'CUST'),
        pledge_prefix: sanitizePrefix(prefix_settings.pledge_prefix, current.pledge_prefix || 'PKT'),
        repledge_prefix: sanitizePrefix(prefix_settings.repledge_prefix, current.repledge_prefix || 'RPL'),
        receipt_prefix: sanitizePrefix(prefix_settings.receipt_prefix, current.receipt_prefix || 'RCP'),
        voucher_prefix: sanitizePrefix(prefix_settings.voucher_prefix, current.voucher_prefix || 'VCH'),
        staff_prefix: sanitizePrefix(prefix_settings.staff_prefix, current.staff_prefix || 'STF')
      };
      store.settings.prefix_settings = updated;
      store.settings.auto_barcode_prefix = updated.pledge_prefix;
    }

    if (weighing_scale && typeof weighing_scale === 'object') {
      if (!store.settings.weighing_scale) store.settings.weighing_scale = {};
      if (weighing_scale.enabled !== undefined) store.settings.weighing_scale.enabled = Boolean(weighing_scale.enabled);
      if (weighing_scale.connection_type !== undefined) store.settings.weighing_scale.connection_type = String(weighing_scale.connection_type);
      if (weighing_scale.baud_rate !== undefined) store.settings.weighing_scale.baud_rate = Number(weighing_scale.baud_rate) || 9600;
      if (weighing_scale.data_bits !== undefined) store.settings.weighing_scale.data_bits = Number(weighing_scale.data_bits) || 8;
      if (weighing_scale.stop_bits !== undefined) store.settings.weighing_scale.stop_bits = Number(weighing_scale.stop_bits) || 1;
      if (weighing_scale.parity !== undefined) store.settings.weighing_scale.parity = String(weighing_scale.parity);
      if (weighing_scale.bridge_url !== undefined) store.settings.weighing_scale.bridge_url = String(weighing_scale.bridge_url).trim();
      if (weighing_scale.model_name !== undefined) store.settings.weighing_scale.model_name = String(weighing_scale.model_name).trim();
      if (weighing_scale.tare_deduction_grams !== undefined) store.settings.weighing_scale.tare_deduction_grams = Number(weighing_scale.tare_deduction_grams) || 0;
      if (weighing_scale.auto_capture_stability_ms !== undefined) store.settings.weighing_scale.auto_capture_stability_ms = Number(weighing_scale.auto_capture_stability_ms) || 800;
      if (weighing_scale.allow_manual_override !== undefined) store.settings.weighing_scale.allow_manual_override = Boolean(weighing_scale.allow_manual_override);
    }

    if (pledge_print_design && typeof pledge_print_design === 'object') {
      if (!store.settings.pledge_print_design) store.settings.pledge_print_design = {};
      const ppd = store.settings.pledge_print_design;
      if (pledge_print_design.header_title !== undefined) ppd.header_title = String(pledge_print_design.header_title).trim();
      if (pledge_print_design.sub_title !== undefined) ppd.sub_title = String(pledge_print_design.sub_title).trim();
      if (pledge_print_design.print_layout !== undefined) ppd.print_layout = String(pledge_print_design.print_layout);
      if (pledge_print_design.paper_size !== undefined) ppd.paper_size = String(pledge_print_design.paper_size);
      if (pledge_print_design.show_company_logo !== undefined) ppd.show_company_logo = Boolean(pledge_print_design.show_company_logo);
      if (pledge_print_design.show_branch_details !== undefined) ppd.show_branch_details = Boolean(pledge_print_design.show_branch_details);
      if (pledge_print_design.show_license_gst !== undefined) ppd.show_license_gst = Boolean(pledge_print_design.show_license_gst);
      if (pledge_print_design.show_loan_date !== undefined) ppd.show_loan_date = Boolean(pledge_print_design.show_loan_date);
      if (pledge_print_design.show_due_date !== undefined) ppd.show_due_date = Boolean(pledge_print_design.show_due_date);
      if (pledge_print_design.show_doc_appraisal_fees !== undefined) ppd.show_doc_appraisal_fees = Boolean(pledge_print_design.show_doc_appraisal_fees);
      if (pledge_print_design.show_interest_method !== undefined) ppd.show_interest_method = Boolean(pledge_print_design.show_interest_method);
      if (pledge_print_design.show_emi_breakdown !== undefined) ppd.show_emi_breakdown = Boolean(pledge_print_design.show_emi_breakdown);
      if (pledge_print_design.show_damage_condition !== undefined) ppd.show_damage_condition = Boolean(pledge_print_design.show_damage_condition);
      if (pledge_print_design.show_scale_badge !== undefined) ppd.show_scale_badge = Boolean(pledge_print_design.show_scale_badge);
      if (pledge_print_design.show_customer_photo !== undefined) ppd.show_customer_photo = Boolean(pledge_print_design.show_customer_photo);
      if (pledge_print_design.show_jewel_photo !== undefined) ppd.show_jewel_photo = Boolean(pledge_print_design.show_jewel_photo);
      if (pledge_print_design.show_customer_signature !== undefined) ppd.show_customer_signature = Boolean(pledge_print_design.show_customer_signature);
      if (pledge_print_design.show_authorized_signature !== undefined) ppd.show_authorized_signature = Boolean(pledge_print_design.show_authorized_signature);
      if (pledge_print_design.show_qr_code !== undefined) ppd.show_qr_code = Boolean(pledge_print_design.show_qr_code);
      if (pledge_print_design.show_barcode !== undefined) ppd.show_barcode = Boolean(pledge_print_design.show_barcode);
      if (pledge_print_design.show_terms !== undefined) ppd.show_terms = Boolean(pledge_print_design.show_terms);
      if (pledge_print_design.terms_text !== undefined) ppd.terms_text = String(pledge_print_design.terms_text).trim();
    }

    if (customer_app && typeof customer_app === 'object') {
      const ca = { ...getCustomerAppSettings(store) };
      const caKeys = [
        'enabled',
        'live_gold_rate',
        'loan_request',
        'part_jewel_release',
        'upi_payment',
        'pledge_print',
        'notices',
        'gold_calculator',
        'due_reminders',
        'branch_contact',
        'pdf_share',
        'offline_cache'
      ];
      for (const k of caKeys) {
        if (customer_app[k] !== undefined) ca[k] = Boolean(customer_app[k]);
      }
      store.settings.customer_app = ca;
      persistStore();
    }

    return res.json({
      message: 'Settings saved successfully.',
      pledge_print_design: store.settings.pledge_print_design,
      settings: {
        ...store.settings,
        telephony: buildSafeTelephonyConfig(store.settings.telephony)
      }
    });
  } catch (err) {
    console.error('[MRT Gold Settings] Update error:', err);
    return res.status(500).json({ error: 'Failed to save system settings.' });
  }
});

// GET /api/settings/backup — Generate sanitized full JSON backup snapshot (redacts password hashes & API tokens)
router.get('/backup', requirePermission('settings'), (req, res) => {
  try {
    const store = getStore();
    const timestamp = new Date().toISOString();
    const safeStaff = (store.staff || []).map(({ password_hash, ...rest }) => rest);
    const safeSettings = {
      ...(store.settings || {}),
      telephony: buildSafeTelephonyConfig(store.settings?.telephony)
    };

    const snapshot = {
      backup_meta: {
        application: 'MRT Gold Gold Finance & Bankers ERP',
        exported_at: timestamp,
        exported_by: req.auth?.user?.full_name || 'Administrator',
        exported_by_role: req.auth?.user?.role || 'Admin',
        branch: req.auth?.user?.branch_name || 'Main Branch',
        version: '3.0'
      },
      data: {
        settings: safeSettings,
        companies: store.companies || [],
        goldRates: store.goldRates,
        locations: store.locations,
        schemes: store.schemes,
        associates: store.associates,
        jewelMaster: store.jewelMaster,
        staff: safeStaff,
        customers: store.customers,
        pledges: store.pledges,
        repledges: store.repledges,
        repayments: store.repayments,
        ledgers: store.ledgers,
        vouchers: store.vouchers,
        voiceCallLogs: store.voiceCallLogs || []
      }
    };

    const totalRecords =
      (store.customers?.length || 0) +
      (store.pledges?.length || 0) +
      (store.repledges?.length || 0) +
      (store.repayments?.length || 0) +
      (store.ledgers?.length || 0) +
      (store.vouchers?.length || 0) +
      safeStaff.length;

    if (!Array.isArray(store.settings.backup_history)) {
      store.settings.backup_history = [];
    }
    const filename = `MRT Gold_backup_${timestamp.slice(0, 10)}_${Date.now().toString().slice(-4)}.json`;
    store.settings.backup_history.unshift({
      id: store.settings.backup_history.length + 1,
      filename,
      created_at: timestamp,
      created_by: req.auth?.user?.full_name || 'Administrator',
      total_records: totalRecords,
      size_kb: Math.max(1, Math.round(Buffer.byteLength(JSON.stringify(snapshot), 'utf8') / 1024))
    });
    store.settings.backup_history = store.settings.backup_history.slice(0, 20);

    return res.json({
      filename,
      snapshot,
      history: store.settings.backup_history
    });
  } catch (err) {
    console.error('[MRT Gold Settings] Backup error:', err);
    return res.status(500).json({ error: 'Failed to generate backup snapshot.' });
  }
});

export default router;

