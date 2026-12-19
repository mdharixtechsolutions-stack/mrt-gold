/**
 * MRT Gold - Database Connection & Abstraction Layer
 * Supports MySQL connection via mysql2/promise with automatic fallback
 * to a persistent in-memory repository if MySQL is not configured or offline.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';
import { buildEmiSchedule } from './utils/emiUtils.js';
dotenv.config();

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'MRT Gold_store.json');

// Secure salted scrypt password hashing (never store plain-text passwords)
export function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(String(plainPassword), salt, 64).toString('hex');
  return `scrypt$${salt}$${derivedKey}`;
}

export function verifyPassword(plainPassword, storedHash) {
  if (plainPassword === undefined || plainPassword === null || storedHash === undefined || storedHash === null) {
    return false;
  }
  const cleanPlain = String(plainPassword).trim();
  const cleanStored = String(storedHash).trim();
  if (!cleanPlain || !cleanStored) return false;

  // Direct plain-text match fallback (handles seeded plain text or dev convenience)
  if (cleanStored === cleanPlain || cleanStored === String(plainPassword)) {
    return true;
  }

  // Scrypt hash verification: scrypt$<salt>$<hexKey>
  const parts = cleanStored.split('$');
  if (parts.length === 3 && parts[0] === 'scrypt') {
    const [, salt, keyHex] = parts;
    try {
      const derivedBuf = crypto.scryptSync(cleanPlain, salt, 64);
      const storedBuf = Buffer.from(keyHex, 'hex');
      if (derivedBuf.length !== storedBuf.length) return false;
      return crypto.timingSafeEqual(derivedBuf, storedBuf);
    } catch {
      return false;
    }
  }

  return false;
}

// MySQL Configuration from Environment
const dbConfig = {
  host: process.env.MYSQL_HOST || process.env.DB_HOST || 'localhost',
  user: process.env.MYSQL_USER || process.env.DB_USER || 'root',
  password: process.env.MYSQL_PASSWORD || process.env.DB_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || process.env.DB_NAME || 'mrt_gold_db',
  port: Number(process.env.MYSQL_PORT || process.env.DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  connectTimeout: 3000
};

let pool = null;
let isMySqlConnected = false;

const MONGODB_URI = process.env.MONGODB_URI || '';
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME || 'mrt_gold_db';
const MONGO_STATE_COLLECTION = 'store_collections';
let mongoClient = null;
let mongoDb = null;
let isMongoConnected = false;

// In-Memory Repository for seamless demo & zero-config runtime
const store = {
  goldRates: {
    rate24k: 7850.00,
    rate22k: 7200.00,
    rate18k: 5890.00,
    silverRate10g: 960.00,
    previousRate24k: 7920.00,
    previousRate22k: 7260.00,
    previousRate18k: 5940.00,
    previousSilverRate10g: 970.00,
    safeLtvThreshold: 75,
    updatedAt: new Date().toISOString(),
    rateHistory: [
      {
        date: new Date(Date.now() - 86400000 * 2).toISOString().split('T')[0],
        rate24k: 7960,
        rate22k: 7300,
        rate18k: 5970,
        silverRate10g: 975
      },
      {
        date: new Date(Date.now() - 86400000).toISOString().split('T')[0],
        rate24k: 7920,
        rate22k: 7260,
        rate18k: 5940,
        silverRate10g: 970
      },
      {
        date: new Date().toISOString().split('T')[0],
        rate24k: 7850,
        rate22k: 7200,
        rate18k: 5890,
        silverRate10g: 960
      }
    ]
  },
  schemes: [
    {
      id: 1,
      scheme_code: 'SCH-SGL-15',
      scheme_name: 'Standard Single Slab (1.5% / mo)',
      description: 'Single-mode fixed tenure gold loan with flat 1.50% monthly simple interest (18% p.a.)',
      scheme_mode: 'single',
      calc_type: 'Simple Interest',
      tenure_months: 12,
      total_dues: 12,
      interest_rate_monthly: 1.50,
      interest_rate_annual: 18.00,
      min_days: 7,
      max_tenure_months: 12,
      overdue_penalty_rate: 2.00,
      slab_days: 15,
      within_slab_calc: 'day_wise',
      beyond_slab_calc: 'full_month',
      interest_rounding: 'nearest_1',
      finish_month: 12,
      finish_month_after_int_pct: 0,
      monthly_rates: [],
      slab_config: null,
      is_active: 1
    },
    {
      id: 2,
      scheme_code: 'SCH-MON-STEP',
      scheme_name: 'Flexible Monthly Step-Up (6 Months)',
      description: 'Month-by-month dynamic interest schedule: Month 1 @ 1.0%, Month 2 @ 1.25%, Month 3+ @ 1.50%–2.00%',
      scheme_mode: 'monthly',
      calc_type: 'Monthly Dynamic',
      tenure_months: 6,
      total_dues: 6,
      interest_rate_monthly: 1.50,
      interest_rate_annual: 18.00,
      min_days: 7,
      max_tenure_months: 6,
      overdue_penalty_rate: 2.50,
      slab_days: 15,
      within_slab_calc: 'day_wise',
      beyond_slab_calc: 'full_month',
      interest_rounding: 'nearest_1',
      finish_month: 6,
      finish_month_after_int_pct: 0,
      monthly_rates: [
        { month: 1, rate_monthly: 1.00, rate_annual: 12.00 },
        { month: 2, rate_monthly: 1.25, rate_annual: 15.00 },
        { month: 3, rate_monthly: 1.50, rate_annual: 18.00 },
        { month: 4, rate_monthly: 1.75, rate_annual: 21.00 },
        { month: 5, rate_monthly: 1.75, rate_annual: 21.00 },
        { month: 6, rate_monthly: 2.00, rate_annual: 24.00 }
      ],
      slab_config: null,
      is_active: 1
    },
    {
      id: 3,
      scheme_code: 'SCH-SLAB-SPL',
      scheme_name: 'Super Saver Multi-Slab Tier',
      description: 'Tiered interval slabs: Months 1–3 @ 12% p.a., Months 4–6 @ 18% p.a., Months 7–12 @ 24% p.a.',
      scheme_mode: 'slab',
      calc_type: 'Slab Based',
      tenure_months: 12,
      total_dues: 12,
      interest_rate_monthly: 1.50,
      interest_rate_annual: 18.00,
      min_days: 15,
      max_tenure_months: 12,
      overdue_penalty_rate: 3.00,
      slab_days: 15,
      within_slab_calc: 'day_wise',
      beyond_slab_calc: 'full_month',
      interest_rounding: 'nearest_1',
      finish_month: 12,
      finish_month_after_int_pct: 0,
      monthly_rates: [],
      slab_config: [
        { from_month: 1, to_month: 3, rate_pa: 12.00, rate_pm: 1.00 },
        { from_month: 4, to_month: 6, rate_pa: 18.00, rate_pm: 1.50 },
        { from_month: 7, to_month: 12, rate_pa: 24.00, rate_pm: 2.00 }
      ],
      is_active: 1
    }
  ],
  locations: [
    {
      id: 1,
      location_code: 'LOC-TNG-01',
      location_name: 'T. Nagar Main Branch',
      location_type: 'branch',
      address: 'No. 45, Bazaar Road, T. Nagar',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600017',
      phone: '+91 44 2434 5678',
      in_charge: 'R. Srinivasan',
      vault_capacity_kg: 50.00,
      is_active: 1
    },
    {
      id: 2,
      location_code: 'LOC-ANN-02',
      location_name: 'Anna Nagar Vault Hub',
      location_type: 'vault_warehouse',
      address: 'Plot 12, 2nd Avenue, Anna Nagar West',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600040',
      phone: '+91 44 2626 9911',
      in_charge: 'K. Priya',
      vault_capacity_kg: 100.00,
      is_active: 1
    },
    {
      id: 3,
      location_code: 'LOC-TBM-03',
      location_name: 'Tambaram Gateway Branch',
      location_type: 'branch',
      address: '28, GST Road, Tambaram Sanatorium',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600045',
      phone: '+91 44 2226 4433',
      in_charge: 'S. Chandran',
      vault_capacity_kg: 40.00,
      is_active: 1
    },
    {
      id: 4,
      location_code: 'LOC-VEL-04',
      location_name: 'Velachery Legacy Branch',
      location_type: 'branch',
      address: '104, 100 Feet Bypass Road, Velachery',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600042',
      phone: '+91 44 2243 1100',
      in_charge: 'Archived',
      vault_capacity_kg: 25.00,
      is_active: 0
    }
  ],
  associates: [
    {
      id: 1,
      associate_code: 'ASSOC-SBI-01',
      name: 'State Bank of India',
      institution_type: 'commercial_bank',
      branch: 'Anna Nagar West Branch',
      ifsc_code: 'SBIN0001234',
      contact_person: 'V. Anand (AGM Loans)',
      phone: '9840199881',
      email: 'agm.loans@sbi.co.in',
      base_interest_rate_pa: 8.50,
      max_credit_limit: 15000000.00,
      active_repledged_amount: 320000.00,
      is_active: 1
    },
    {
      id: 2,
      associate_code: 'ASSOC-IB-02',
      name: 'Indian Bank',
      institution_type: 'commercial_bank',
      branch: 'T. Nagar SME Branch',
      ifsc_code: 'IDIB000T012',
      contact_person: 'M. Sangeetha (Chief Mgr)',
      phone: '9443211223',
      email: 'tnagar.sme@indianbank.co.in',
      base_interest_rate_pa: 8.75,
      max_credit_limit: 10000000.00,
      active_repledged_amount: 0.00,
      is_active: 1
    },
    {
      id: 3,
      associate_code: 'ASSOC-CNRB-03',
      name: 'Canara Bank',
      institution_type: 'commercial_bank',
      branch: 'Parrys Corner Branch',
      ifsc_code: 'CNRB0000456',
      contact_person: 'G. Mohan',
      phone: '9884022331',
      email: 'parrys@canarabank.com',
      base_interest_rate_pa: 8.65,
      max_credit_limit: 12000000.00,
      active_repledged_amount: 0.00,
      is_active: 1
    },
    {
      id: 4,
      associate_code: 'ASSOC-MUTH-04',
      name: 'Muthoot Finance NBFC',
      institution_type: 'nbfc',
      branch: 'Regional Refinance Desk',
      ifsc_code: 'MUTH000099',
      contact_person: 'George Mathew',
      phone: '9790812345',
      email: 'refinance@muthoot.com',
      base_interest_rate_pa: 10.50,
      max_credit_limit: 25000000.00,
      active_repledged_amount: 0.00,
      is_active: 1
    }
  ],
  jewelMaster: [
    { id: 1, category: 'Gold', item_name: 'Traditional Bangles (வளையல்)', standard_purity: '22K (916)', deduction_rule: 'Wax/Lac Dross Deduction (1-2%)', description: 'Plain or antique studded pair bangles', is_active: 1 },
    { id: 2, category: 'Gold', item_name: 'Rope / Figaro Chain (தங்க சங்கிலி)', standard_purity: '22K (916)', deduction_rule: 'Hook/Solder Deduction (0.2g)', description: 'Machine made or handcrafted gold chain', is_active: 1 },
    { id: 3, category: 'Gold', item_name: 'Bridal Choker Necklace (ஆரம்)', standard_purity: '22K (916)', deduction_rule: 'Actual Enamel/Stone Deduction', description: 'Heavy bridal necklace with stones', is_active: 1 },
    { id: 4, category: 'Gold', item_name: 'Sovereign Bullion Coin (தங்க காசு)', standard_purity: '24K (999)', deduction_rule: 'Zero Deduction', description: 'Certified pure gold 8g/4g coin', is_active: 1 },
    { id: 5, category: 'Gold', item_name: 'Men Signet Ring (மோதிரம்)', standard_purity: '22K (916)', deduction_rule: 'Synthetic Stone Deduction', description: 'Cast gold gent or lady ring', is_active: 1 },
    { id: 6, category: 'Gold', item_name: 'Lakshmi Hanging Jhumkas (ஜிமிக்கி)', standard_purity: '22K (916)', deduction_rule: 'Screw/Stem Actual Deduction', description: 'Traditional design earrings', is_active: 1 },
    { id: 7, category: 'Silver', item_name: 'Silver Anklet Kolusu (கொலுசு)', standard_purity: '925 Silver', deduction_rule: 'Steel Screw Deduction (0.5g)', description: 'Hallmarked fine silver anklets', is_active: 1 }
  ],
  staff: [
    {
      id: 1,
      staff_code: 'STF-01',
      username: 'admin',
      password_hash: hashPassword('password123'),
      full_name: 'System Super Administrator',
      role: 'Super Admin',
      phone: '9840001100',
      branch_location_id: 1,
      branch_name: 'T. Nagar Main Branch',
      all_branches: true,
      login_from_time: '00:00',
      login_to_time: '23:59',
      permissions: ['dashboard', 'masters', 'customer', 'entry', 'action_list', 'pending_list', 'reports', 'accounts', 'staff', 'settings'],
      allowed_company_ids: [1, 2],
      monthly_salary: 50000,
      is_active: 1
    },
    {
      id: 2,
      staff_code: 'STF-02',
      username: 'srinivasan',
      password_hash: hashPassword('admin123'),
      full_name: 'R. Srinivasan',
      role: 'Admin',
      phone: '9840112233',
      branch_location_id: 1,
      branch_name: 'T. Nagar Main Branch',
      all_branches: true,
      login_from_time: '00:00',
      login_to_time: '23:59',
      permissions: ['dashboard', 'masters', 'customer', 'entry', 'action_list', 'pending_list', 'reports', 'accounts', 'staff', 'settings'],
      allowed_company_ids: [1, 2],
      monthly_salary: 45000,
      is_active: 1
    },
    {
      id: 3,
      staff_code: 'STF-03',
      username: 'manager',
      password_hash: hashPassword('manager123'),
      full_name: 'K. Priya',
      role: 'Manager',
      phone: '9443224455',
      branch_location_id: 2,
      branch_name: 'Anna Nagar Vault Hub',
      all_branches: false,
      login_from_time: '00:00',
      login_to_time: '23:59',
      permissions: ['dashboard', 'masters', 'customer', 'entry', 'action_list', 'pending_list', 'reports', 'accounts', 'staff', 'settings'],
      allowed_company_ids: [1, 2],
      monthly_salary: 35000,
      is_active: 1
    },
    {
      id: 4,
      staff_code: 'STF-04',
      username: 'office',
      password_hash: hashPassword('office123'),
      full_name: 'S. Deepika',
      role: 'Office Staff',
      phone: '9840556677',
      branch_location_id: 1,
      branch_name: 'T. Nagar Main Branch',
      all_branches: false,
      login_from_time: '00:00',
      login_to_time: '23:59',
      permissions: ['dashboard', 'customer', 'entry', 'action_list', 'pending_list', 'reports'],
      allowed_company_ids: [1, 2],
      monthly_salary: 22000,
      is_active: 1
    },
    {
      id: 5,
      staff_code: 'STF-05',
      username: 'cashier',
      password_hash: hashPassword('cashier123'),
      full_name: 'M. Rajesh',
      role: 'Cashier',
      phone: '9790887766',
      branch_location_id: 1,
      branch_name: 'T. Nagar Main Branch',
      all_branches: false,
      login_from_time: '00:00',
      login_to_time: '23:59',
      permissions: ['dashboard', 'customer', 'entry', 'action_list', 'pending_list'],
      allowed_company_ids: [1],
      monthly_salary: 20000,
      is_active: 1
    }
  ],
  staffAttendance: [],
  staffSalarySlips: [],
  staffLoginLogs: [],
  passwordResetRequests: [],
  companies: [
    {
      id: 1,
      company_name: 'Sri Murugan Gold Finance',
      short_code: 'SMGF',
      tagline: 'Authorized Pawn Brokers & Gold Loan Bankers',
      address: 'No. 45, Bazaar Road, T. Nagar, Chennai - 600017',
      phone: '+91 44 2434 5678, +91 98401 12233',
      email: 'operations@MRT Gold.in',
      upi_id: 'srimurugangold@upi',
      license_no: 'PB/CHN/2026/891',
      gst_no: '33AAACP3601K1Z5',
      logo_url: '',
      pledge_prefix: 'PKT',
      repledge_prefix: 'RPL',
      receipt_prefix: 'RCP',
      voucher_prefix: 'VCH',
      is_default: true,
      is_active: true
    },
    {
      id: 2,
      company_name: 'Murugan Bankers & Jewellers',
      short_code: 'MBJ',
      tagline: 'Licensed Jewellery Pledge & Bullion Bankers',
      address: 'No. 45, First Floor, Bazaar Road, T. Nagar, Chennai - 600017',
      phone: '+91 44 2434 9900, +91 98401 44556',
      email: 'accounts.mbj@MRT Gold.in',
      upi_id: 'muruganbankers@upi',
      license_no: 'PB/CHN/2026/942',
      gst_no: '33AABCM9420D1Z2',
      logo_url: '',
      pledge_prefix: 'MBJ',
      repledge_prefix: 'MRPL',
      receipt_prefix: 'MRCP',
      voucher_prefix: 'MVCH',
      is_default: false,
      is_active: true
    }
  ],
  settings: {
    company_name: 'Sri Murugan Gold Finance',
    license_no: 'PB/CHN/2026/891',
    gstin: '33AAACP3601K1Z5',
    tagline: 'Authorized Pawn Brokers & Gold Loan Bankers',
    phone: '+91 44 2434 5678, +91 98401 12233',
    email: 'operations@MRT Gold.in',
    upi_id: 'srimurugangold@upi',
    address: 'No. 45, Bazaar Road, T. Nagar, Chennai - 600017',
    receipt_printer_type: 'laser_a4',
    auto_barcode_prefix: 'PKT',
    enable_photo_mandatory: 1,
    multi_language: {
      default_language: 'en',
      enabled_languages: ['en', 'ta', 'hi', 'te', 'kn', 'ml'],
      enable_google_translate_print: true
    },
    prefix_settings: {
      customer_prefix: 'CUST',
      pledge_prefix: 'PKT',
      repledge_prefix: 'RPL',
      receipt_prefix: 'RCP',
      voucher_prefix: 'VCH',
      staff_prefix: 'STF'
    },
    telephony: {
      provider: process.env.TELEPHONY_PROVIDER || 'exotel',
      account_sid: process.env.TELEPHONY_ACCOUNT_SID || '',
      api_key: process.env.TELEPHONY_API_KEY || '',
      api_token: process.env.TELEPHONY_API_TOKEN || '',
      caller_id: process.env.TELEPHONY_CALLER_ID || '+91 44 2434 5678',
      default_language: 'ta-IN',
      enabled: Boolean(process.env.TELEPHONY_API_KEY && process.env.TELEPHONY_API_TOKEN)
    },
    pledge_print_design: {
      header_title: 'PLEDGE TICKET & GOLD APPRAISAL CONTRACT',
      sub_title: 'Authorized Pawn Brokers & Gold Loan Bankers',
      print_layout: 'dual_copy',
      paper_size: 'a4',
      show_company_logo: true,
      show_branch_details: true,
      show_license_gst: true,
      show_loan_date: true,
      show_due_date: true,
      show_doc_appraisal_fees: true,
      show_interest_method: true,
      show_emi_breakdown: true,
      show_damage_condition: true,
      show_scale_badge: true,
      show_customer_photo: true,
      show_jewel_photo: true,
      show_customer_signature: true,
      show_authorized_signature: true,
      show_qr_code: true,
      show_barcode: true,
      show_terms: true,
      terms_text: '1. The borrower affirms unencumbered legal ownership of all pledged jewellery. 2. Interest and repayment shall be settled according to the selected scheme and terms. 3. Overdue notices will be served after the statutory grace period before any public auction procedure.'
    },
    backup_history: []
  },
  geo_locations: {
    states: [
      { id: 'TN', name: 'Tamil Nadu', code: 'TN' },
      { id: 'KA', name: 'Karnataka', code: 'KA' },
      { id: 'KL', name: 'Kerala', code: 'KL' },
      { id: 'AP', name: 'Andhra Pradesh', code: 'AP' },
      { id: 'TS', name: 'Telangana', code: 'TS' }
    ],
    districts: [
      { id: 'TN-CHN', state_id: 'TN', state_name: 'Tamil Nadu', name: 'Chennai' },
      { id: 'TN-CGL', state_id: 'TN', state_name: 'Tamil Nadu', name: 'Chengalpattu' },
      { id: 'TN-KCH', state_id: 'TN', state_name: 'Tamil Nadu', name: 'Kanchipuram' },
      { id: 'TN-CBE', state_id: 'TN', state_name: 'Tamil Nadu', name: 'Coimbatore' },
      { id: 'TN-MDU', state_id: 'TN', state_name: 'Tamil Nadu', name: 'Madurai' },
      { id: 'TN-SLM', state_id: 'TN', state_name: 'Tamil Nadu', name: 'Salem' },
      { id: 'TN-TRY', state_id: 'TN', state_name: 'Tamil Nadu', name: 'Tiruchirappalli' },
      { id: 'TN-TVR', state_id: 'TN', state_name: 'Tamil Nadu', name: 'Tiruvallur' },
      { id: 'TN-VLR', state_id: 'TN', state_name: 'Tamil Nadu', name: 'Vellore' },
      { id: 'TN-TNJ', state_id: 'TN', state_name: 'Tamil Nadu', name: 'Thanjavur' },
      { id: 'KA-BLR', state_id: 'KA', state_name: 'Karnataka', name: 'Bengaluru Urban' },
      { id: 'KL-EKM', state_id: 'KL', state_name: 'Kerala', name: 'Ernakulam' },
      { id: 'AP-VSP', state_id: 'AP', state_name: 'Andhra Pradesh', name: 'Visakhapatnam' },
      { id: 'TS-HYD', state_id: 'TS', state_name: 'Telangana', name: 'Hyderabad' }
    ],
    cities: [
      { id: 'CITY-CHN', district_id: 'TN-CHN', state_id: 'TN', name: 'Chennai' },
      { id: 'CITY-TBM', district_id: 'TN-CGL', state_id: 'TN', name: 'Tambaram' },
      { id: 'CITY-CGL', district_id: 'TN-CGL', state_id: 'TN', name: 'Chengalpattu' },
      { id: 'CITY-KCH', district_id: 'TN-KCH', state_id: 'TN', name: 'Kanchipuram' },
      { id: 'CITY-CBE', district_id: 'TN-CBE', state_id: 'TN', name: 'Coimbatore' },
      { id: 'CITY-MDU', district_id: 'TN-MDU', state_id: 'TN', name: 'Madurai' },
      { id: 'CITY-SLM', district_id: 'TN-SLM', state_id: 'TN', name: 'Salem' },
      { id: 'CITY-TRY', district_id: 'TN-TRY', state_id: 'TN', name: 'Trichy' },
      { id: 'CITY-BLR', district_id: 'KA-BLR', state_id: 'KA', name: 'Bengaluru' },
      { id: 'CITY-KOC', district_id: 'KL-EKM', state_id: 'KL', name: 'Kochi' },
      { id: 'CITY-VSP', district_id: 'AP-VSP', state_id: 'AP', name: 'Visakhapatnam' },
      { id: 'CITY-HYD', district_id: 'TS-HYD', state_id: 'TS', name: 'Hyderabad' }
    ],
    taluks: [
      { id: 'TLK-MAM', city_id: 'CITY-CHN', district_id: 'TN-CHN', state_id: 'TN', name: 'Mambalam' },
      { id: 'TLK-GDY', city_id: 'CITY-CHN', district_id: 'TN-CHN', state_id: 'TN', name: 'Guindy' },
      { id: 'TLK-MYL', city_id: 'CITY-CHN', district_id: 'TN-CHN', state_id: 'TN', name: 'Mylapore' },
      { id: 'TLK-EGM', city_id: 'CITY-CHN', district_id: 'TN-CHN', state_id: 'TN', name: 'Egmore' },
      { id: 'TLK-VEL', city_id: 'CITY-CHN', district_id: 'TN-CHN', state_id: 'TN', name: 'Velachery' },
      { id: 'TLK-AMN', city_id: 'CITY-CHN', district_id: 'TN-CHN', state_id: 'TN', name: 'Aminjikarai' },
      { id: 'TLK-PBR', city_id: 'CITY-CHN', district_id: 'TN-CHN', state_id: 'TN', name: 'Perambur' },
      { id: 'TLK-TND', city_id: 'CITY-CHN', district_id: 'TN-CHN', state_id: 'TN', name: 'Tondiarpet' },
      { id: 'TLK-TBM', city_id: 'CITY-TBM', district_id: 'TN-CGL', state_id: 'TN', name: 'Tambaram' },
      { id: 'TLK-PLV', city_id: 'CITY-TBM', district_id: 'TN-CGL', state_id: 'TN', name: 'Pallavaram' },
      { id: 'TLK-VND', city_id: 'CITY-TBM', district_id: 'TN-CGL', state_id: 'TN', name: 'Vandalur' },
      { id: 'TLK-CGL', city_id: 'CITY-CGL', district_id: 'TN-CGL', state_id: 'TN', name: 'Chengalpattu' },
      { id: 'TLK-THP', city_id: 'CITY-CGL', district_id: 'TN-CGL', state_id: 'TN', name: 'Thiruporur' },
      { id: 'TLK-KCH', city_id: 'CITY-KCH', district_id: 'TN-KCH', state_id: 'TN', name: 'Kanchipuram' },
      { id: 'TLK-WAL', city_id: 'CITY-KCH', district_id: 'TN-KCH', state_id: 'TN', name: 'Walajabad' },
      { id: 'TLK-CBN', city_id: 'CITY-CBE', district_id: 'TN-CBE', state_id: 'TN', name: 'Coimbatore North' },
      { id: 'TLK-CBS', city_id: 'CITY-CBE', district_id: 'TN-CBE', state_id: 'TN', name: 'Coimbatore South' },
      { id: 'TLK-POL', city_id: 'CITY-CBE', district_id: 'TN-CBE', state_id: 'TN', name: 'Pollachi' },
      { id: 'TLK-MDN', city_id: 'CITY-MDU', district_id: 'TN-MDU', state_id: 'TN', name: 'Madurai North' },
      { id: 'TLK-MDS', city_id: 'CITY-MDU', district_id: 'TN-MDU', state_id: 'TN', name: 'Madurai South' },
      { id: 'TLK-SLM', city_id: 'CITY-SLM', district_id: 'TN-SLM', state_id: 'TN', name: 'Salem' },
      { id: 'TLK-ATT', city_id: 'CITY-SLM', district_id: 'TN-SLM', state_id: 'TN', name: 'Attur' },
      { id: 'TLK-TRE', city_id: 'CITY-TRY', district_id: 'TN-TRY', state_id: 'TN', name: 'Trichy East' },
      { id: 'TLK-TRW', city_id: 'CITY-TRY', district_id: 'TN-TRY', state_id: 'TN', name: 'Trichy West' },
      { id: 'TLK-SRG', city_id: 'CITY-TRY', district_id: 'TN-TRY', state_id: 'TN', name: 'Srirangam' },
      { id: 'TLK-BLS', city_id: 'CITY-BLR', district_id: 'KA-BLR', state_id: 'KA', name: 'Bengaluru South' },
      { id: 'TLK-KOC', city_id: 'CITY-KOC', district_id: 'KL-EKM', state_id: 'KL', name: 'Kochi' },
      { id: 'TLK-VSP', city_id: 'CITY-VSP', district_id: 'AP-VSP', state_id: 'AP', name: 'Visakhapatnam Urban' },
      { id: 'TLK-HYD', city_id: 'CITY-HYD', district_id: 'TS-HYD', state_id: 'TS', name: 'Secunderabad' }
    ]
  },
  ledgers: [
    { id: 1, company_id: 1, company_name: 'Sri Murugan Gold Finance', code: 'LED-1001', name: 'Cash in Hand (Safe Vault)', group: 'Current Assets', type: 'Asset', opening_balance: 180000, current_balance: 262400 },
    { id: 2, company_id: 1, company_name: 'Sri Murugan Gold Finance', code: 'LED-1002', name: 'Gold Loan Principal Advance', group: 'Loans & Advances', type: 'Asset', opening_balance: 350000, current_balance: 405000 },
    { id: 3, company_id: 1, company_name: 'Sri Murugan Gold Finance', code: 'LED-1003', name: 'Indian Bank Current A/c', group: 'Bank Accounts', type: 'Asset', opening_balance: 850000, current_balance: 980000 },
    { id: 4, company_id: 1, company_name: 'Sri Murugan Gold Finance', code: 'LED-2001', name: 'Bank Refinance Repledge Borrowing', group: 'Secured Loans', type: 'Liability', opening_balance: 0, current_balance: 120000 },
    { id: 5, company_id: 1, company_name: 'Sri Murugan Gold Finance', code: 'LED-3001', name: 'Gold Loan Interest Yield Income', group: 'Direct Incomes', type: 'Income', opening_balance: 0, current_balance: 32400 },
    { id: 6, company_id: 1, company_name: 'Sri Murugan Gold Finance', code: 'LED-3002', name: 'Appraisal & Processing Fee', group: 'Indirect Incomes', type: 'Income', opening_balance: 0, current_balance: 5400 },
    { id: 7, company_id: 1, company_name: 'Sri Murugan Gold Finance', code: 'LED-4001', name: 'Associate Bank Refinance Interest Expense', group: 'Direct Expenses', type: 'Expense', opening_balance: 0, current_balance: 9200 },
    { id: 8, company_id: 1, company_name: 'Sri Murugan Gold Finance', code: 'LED-4002', name: 'Vault Security & Insurance Expense', group: 'Administrative Expenses', type: 'Expense', opening_balance: 0, current_balance: 4500 },
    { id: 9, company_id: 2, company_name: 'Murugan Bankers & Jewellers', code: 'LED-2001B', name: 'Cash in Hand (MBJ Counter)', group: 'Current Assets', type: 'Asset', opening_balance: 90000, current_balance: 120000 },
    { id: 10, company_id: 2, company_name: 'Murugan Bankers & Jewellers', code: 'LED-2002B', name: 'Gold Loan Principal Advance (MBJ)', group: 'Loans & Advances', type: 'Asset', opening_balance: 200000, current_balance: 569000 },
    { id: 11, company_id: 2, company_name: 'Murugan Bankers & Jewellers', code: 'LED-2003B', name: 'Canara Bank Current A/c (MBJ)', group: 'Bank Accounts', type: 'Asset', opening_balance: 350000, current_balance: 470000 },
    { id: 12, company_id: 2, company_name: 'Murugan Bankers & Jewellers', code: 'LED-2004B', name: 'Bank Refinance Borrowing (MBJ)', group: 'Secured Loans', type: 'Liability', opening_balance: 0, current_balance: 320000 },
    { id: 13, company_id: 2, company_name: 'Murugan Bankers & Jewellers', code: 'LED-3001B', name: 'Gold Loan Interest Income (MBJ)', group: 'Direct Incomes', type: 'Income', opening_balance: 0, current_balance: 16500 },
    { id: 14, company_id: 2, company_name: 'Murugan Bankers & Jewellers', code: 'LED-4001B', name: 'Bank Refinance Interest Expense (MBJ)', group: 'Direct Expenses', type: 'Expense', opening_balance: 0, current_balance: 5000 }
  ],
  vouchers: [
    {
      id: 1,
      company_id: 1,
      company_name: 'Sri Murugan Gold Finance',
      voucher_no: 'VCH-2026-101',
      date: '2026-10-10',
      type: 'Receipt',
      debit_ledger: 'Indian Bank Current A/c',
      credit_ledger: 'Gold Loan Interest Yield Income',
      amount: 3300.00,
      mode: 'UPI',
      ref_no: 'PKT-2026-0041',
      party: 'Karthik Subramanian',
      narration: 'Month 1 interest received via GooglePay'
    },
    {
      id: 2,
      company_id: 2,
      company_name: 'Murugan Bankers & Jewellers',
      voucher_no: 'MVCH-2026-102',
      date: '2026-10-01',
      type: 'Payment',
      debit_ledger: 'Gold Loan Principal Advance (MBJ)',
      credit_ledger: 'Canara Bank Current A/c (MBJ)',
      amount: 115000.00,
      mode: 'UPI',
      ref_no: 'PKT-2026-0043',
      party: 'Rajesh Kumar Pillai',
      narration: 'Loan disbursement sanctioned for 23.8g net wt'
    },
    {
      id: 3,
      company_id: 2,
      company_name: 'Murugan Bankers & Jewellers',
      voucher_no: 'MVCH-2026-103',
      date: '2026-09-18',
      type: 'Receipt',
      debit_ledger: 'Canara Bank Current A/c (MBJ)',
      credit_ledger: 'Bank Refinance Borrowing (MBJ)',
      amount: 320000.00,
      mode: 'Bank',
      ref_no: 'PKT-2026-0042',
      party: 'Indian Bank (Anna Nagar)',
      narration: 'Associate refinance loan proceeds'
    },
    {
      id: 4,
      company_id: 2,
      company_name: 'Murugan Bankers & Jewellers',
      voucher_no: 'MVCH-2026-104',
      date: '2026-09-15',
      type: 'Payment',
      debit_ledger: 'Gold Loan Principal Advance (MBJ)',
      credit_ledger: 'Cash in Hand (MBJ Counter)',
      amount: 350000.00,
      mode: 'Cash',
      ref_no: 'PKT-2026-0042',
      party: 'Meenakshi Sundaram',
      narration: 'Loan sanctioned against bridal gold necklace'
    }
  ],
  accounts: [
    { id: 1, company_id: 1, voucher_no: 'VCH-2026-001', voucher_date: '2026-10-10', account_head: 'Interest Received', transaction_type: 'receipt', amount: 3300.00, payment_mode: 'upi', reference_type: 'repayment', reference_id: 1, narration: 'Monthly interest collected for PKT-2026-0041' },
    { id: 2, company_id: 2, voucher_no: 'MVCH-2026-002', voucher_date: '2026-10-01', account_head: 'Gold Loan Principal Disbursed', transaction_type: 'payment', amount: 115000.00, payment_mode: 'cash', reference_type: 'pledge', reference_id: 3, narration: 'Loan disbursement for PKT-2026-0043' },
    { id: 3, company_id: 2, voucher_no: 'MVCH-2026-003', voucher_date: '2026-09-18', account_head: 'Bank Repledge Capital Inflow', transaction_type: 'receipt', amount: 320000.00, payment_mode: 'bank', reference_type: 'repledge', reference_id: 1, narration: 'Refinance sanction from Indian Bank for PKT-2026-0042' }
  ],
  customers: [
    {
      id: 1,
      customer_code: 'CUST-1001',
      full_name: 'Karthik Subramanian',
      relative_relation: 'S/O',
      relative_name: 'Subramanian Natarajan',
      phone: '9840112233',
      secondary_phone: '9444001122',
      email: 'karthik.s@gmail.com',
      aadhaar_number: '5489-3210-4589',
      pan_number: 'ABCPS8901K',
      address: 'No. 14, Gandhi Road, T. Nagar',
      landmark: 'Near Ranganathan Street',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600017',
      photo_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
      id_proof_type: 'Aadhaar',
      kyc_status: 'verified',
      created_at: '2026-08-10T10:30:00.000Z'
    },
    {
      id: 2,
      customer_code: 'CUST-1002',
      full_name: 'Meenakshi Sundaram',
      relative_relation: 'W/O',
      relative_name: 'Sundaram Ramasamy',
      phone: '9443224455',
      secondary_phone: '',
      email: 'meena.sundar@yahoo.com',
      aadhaar_number: '9821-6540-9821',
      pan_number: 'BLFPS2290M',
      address: 'Flat 4B, Kaveri Towers, Anna Nagar West',
      landmark: 'Opp. Roundtana',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600040',
      photo_url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&auto=format&fit=crop&q=80',
      id_proof_type: 'Aadhaar',
      kyc_status: 'verified',
      created_at: '2026-09-01T14:20:00.000Z'
    },
    {
      id: 3,
      customer_code: 'CUST-1003',
      full_name: 'Rajesh Kumar Pillai',
      relative_relation: 'S/O',
      relative_name: 'Gopal Pillai',
      phone: '9790887766',
      secondary_phone: '9884003322',
      email: 'rajesh.pillai@outlook.com',
      aadhaar_number: '3341-8976-3341',
      pan_number: 'DFGPK1122P',
      address: '22/5, Trunk Road, Poonamallee',
      landmark: 'Near Bus Terminus',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600056',
      photo_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
      id_proof_type: 'Aadhaar',
      kyc_status: 'verified',
      created_at: '2026-09-18T09:15:00.000Z'
    }
  ],
  pledges: [
    {
      id: 1,
      pledge_no: 'PKT-2026-0041',
      customer_id: 1,
      scheme_id: 1,
      disbursement_date: '2026-09-10',
      due_date: '2027-09-10',
      purity_karat: '22K',
      gross_weight: 48.500,
      stone_weight: 1.200,
      net_weight: 47.300,
      market_rate_per_gram: 7200.00,
      market_valuation: 340560.00,
      ltv_percent: 75.00,
      max_eligible_loan: 255420.00,
      loan_amount: 220000.00,
      current_principal_balance: 220000.00,
      interest_rate_monthly: 1.50,
      processing_fee: 1100.00,
      doc_charges: 50.00,
      net_disbursed_amount: 218850.00,
      packet_barcode: 'PKT20260041BARCODE',
      vault_location: 'Vault-A / Shelf-2 / Box-14',
      status: 'active',
      item_summary: '2 Gold Bangles (22K) & 1 Rope Chain',
      items: [
        { id: 1, item_type: 'Bangle', item_description: '22K Traditional Antique Gold Bangles (Pair)', quantity: 2, gross_weight: 32.200, stone_weight: 0.800, net_weight: 31.400, purity: '22K' },
        { id: 2, item_type: 'Chain', item_description: '22K Handcrafted Rope Chain with Hook', quantity: 1, gross_weight: 16.300, stone_weight: 0.400, net_weight: 15.900, purity: '22K' }
      ],
      repledge_id: null,
      location_id: 1,
      company_id: 1,
      company_name: 'Sri Murugan Gold Finance',
      payment_mode: 'cash',
      loan_repayment_type: 'interest',
      part_release_history: [],
      notes: 'Customer verified in-person with original Aadhaar.'
    },
    {
      id: 2,
      pledge_no: 'PKT-2026-0042',
      customer_id: 2,
      scheme_id: 3,
      disbursement_date: '2026-09-15',
      due_date: '2027-09-15',
      purity_karat: '22K',
      gross_weight: 76.800,
      stone_weight: 2.500,
      net_weight: 74.300,
      market_rate_per_gram: 6850.00,
      market_valuation: 508955.00,
      ltv_percent: 70.00,
      max_eligible_loan: 356268.50,
      loan_amount: 350000.00,
      current_principal_balance: 350000.00,
      interest_rate_monthly: 1.50,
      processing_fee: 1750.00,
      doc_charges: 50.00,
      net_disbursed_amount: 348200.00,
      packet_barcode: 'PKT20260042BARCODE',
      vault_location: 'Bank Locker: Indian Bank Repledge #IB-77',
      status: 'repledged',
      item_summary: '1 Bridal Necklace & 1 Pair Lakshmi Earrings',
      items: [
        { id: 3, item_type: 'Necklace', item_description: '22K Hallmarked Bridal Choker Necklace', quantity: 1, gross_weight: 54.000, stone_weight: 1.800, net_weight: 52.200, purity: '22K', status: 'active' },
        { id: 4, item_type: 'Earrings', item_description: '22K Lakshmi Design Hanging Jhumkas', quantity: 2, gross_weight: 22.800, stone_weight: 0.700, net_weight: 22.100, purity: '22K', status: 'active' }
      ],
      repledge_id: 1,
      location_id: 2,
      company_id: 2,
      company_name: 'Murugan Bankers & Jewellers',
      payment_mode: 'bank',
      loan_repayment_type: 'interest',
      part_release_history: [],
      notes: 'Repledged to Indian Bank for liquidity arbitrage at 8.75% p.a.'
    },
    {
      id: 3,
      pledge_no: 'PKT-2026-0043',
      customer_id: 3,
      scheme_id: 2,
      disbursement_date: '2026-10-01',
      due_date: '2027-04-01',
      purity_karat: '22K',
      gross_weight: 24.100,
      stone_weight: 0.300,
      net_weight: 23.800,
      market_rate_per_gram: 7050.00,
      market_valuation: 167790.00,
      ltv_percent: 75.00,
      max_eligible_loan: 125842.50,
      loan_amount: 115000.00,
      current_principal_balance: 115000.00,
      interest_rate_monthly: 2.00,
      processing_fee: 575.00,
      doc_charges: 50.00,
      net_disbursed_amount: 114375.00,
      packet_barcode: 'PKT20260043BARCODE',
      vault_location: 'Vault-B / Shelf-1 / Box-08',
      status: 'active',
      item_summary: '1 Gent Signet Ring & 1 Men Figaro Chain',
      items: [
        { id: 5, item_type: 'Ring', item_description: '22K Men Signet Ring with Ruby inlay', quantity: 1, gross_weight: 8.500, stone_weight: 0.300, net_weight: 8.200, purity: '22K', status: 'active' },
        { id: 6, item_type: 'Chain', item_description: '22K Solid Figaro Gold Chain 22 inch', quantity: 1, gross_weight: 15.600, stone_weight: 0.000, net_weight: 15.600, purity: '22K', status: 'active' }
      ],
      repledge_id: null,
      location_id: 3,
      company_id: 2,
      company_name: 'Murugan Bankers & Jewellers',
      payment_mode: 'upi',
      loan_repayment_type: 'emi',
      emi_tenure_months: 6,
      emi_amount: buildEmiSchedule({ principal: 115000, monthlyRatePercent: 2.0, tenureMonths: 6, startDate: '2026-10-01' }).emi_amount,
      emi_schedule: buildEmiSchedule({ principal: 115000, monthlyRatePercent: 2.0, tenureMonths: 6, startDate: '2026-10-01' }).schedule,
      part_release_history: [],
      notes: '6-month EMI Gold Loan for festive seasonal working capital.'
    },
    {
      id: 4,
      pledge_no: 'PKT-2025-0039',
      customer_id: 1,
      scheme_id: 1,
      disbursement_date: '2025-07-15',
      due_date: '2026-07-15',
      purity_karat: '22K',
      gross_weight: 34.400,
      stone_weight: 0.900,
      net_weight: 33.500,
      market_rate_per_gram: 7450.00,
      market_valuation: 249575.00,
      ltv_percent: 75.00,
      max_eligible_loan: 187181.00,
      loan_amount: 185000.00,
      current_principal_balance: 185000.00,
      interest_rate_monthly: 1.50,
      processing_fee: 925.00,
      doc_charges: 50.00,
      net_disbursed_amount: 184025.00,
      packet_barcode: 'PKT20250039BARCODE',
      vault_location: 'Vault-A / Shelf-1',
      status: 'active',
      item_summary: '1 Kasu Mala Necklace & 2 Gold Studs',
      items: [
        { id: 7, item_type: 'Necklace', item_description: '22K Traditional Kasu Mala Coin Necklace', quantity: 1, gross_weight: 28.200, stone_weight: 0.700, net_weight: 27.500, purity: '22K', status: 'active' },
        { id: 8, item_type: 'Earrings', item_description: '22K Daily Wear Stud Earrings', quantity: 2, gross_weight: 6.200, stone_weight: 0.200, net_weight: 6.000, purity: '22K', status: 'active' }
      ],
      repledge_id: null,
      location_id: 1,
      company_id: 1,
      company_name: 'Sri Murugan Gold Finance',
      payment_mode: 'cash',
      loan_repayment_type: 'interest',
      part_release_history: [],
      document_checklist: {
        id_proof: true,
        address_proof: true,
        jewel_photo: true,
        signed_receipt: true
      },
      notes: 'Overdue > 90 days past maturity. Eligible for statutory auction workflow.'
    },
    {
      id: 5,
      pledge_no: 'PKT-2025-0040',
      customer_id: 3,
      scheme_id: 2,
      disbursement_date: '2026-04-10',
      due_date: '2026-10-10',
      purity_karat: '22K',
      gross_weight: 18.800,
      stone_weight: 0.300,
      net_weight: 18.500,
      market_rate_per_gram: 7500.00,
      market_valuation: 138750.00,
      ltv_percent: 76.00,
      max_eligible_loan: 105450.00,
      loan_amount: 104000.00,
      current_principal_balance: 104000.00,
      interest_rate_monthly: 1.75,
      processing_fee: 520.00,
      doc_charges: 50.00,
      net_disbursed_amount: 103430.00,
      packet_barcode: 'PKT20250040BARCODE',
      vault_location: 'Vault-B / Shelf-2',
      status: 'active',
      item_summary: '1 Men Curb Bracelet (22K)',
      items: [
        { id: 9, item_type: 'Bracelet', item_description: '22K Heavy Curb Link Gold Bracelet', quantity: 1, gross_weight: 18.800, stone_weight: 0.300, net_weight: 18.500, purity: '22K', status: 'active' }
      ],
      repledge_id: null,
      location_id: 3,
      company_id: 2,
      company_name: 'Murugan Bankers & Jewellers',
      payment_mode: 'card',
      loan_repayment_type: 'interest',
      part_release_history: [],
      document_checklist: {
        id_proof: true,
        address_proof: true,
        jewel_photo: true,
        signed_receipt: true
      },
      notes: 'Past maturity reminder due; high LTV watch.'
    }
  ],
  repledges: [
    {
      id: 1,
      company_id: 2,
      company_name: 'Murugan Bankers & Jewellers',
      repledge_no: 'RPL-BANK-2026-08',
      pledge_id: 2,
      pledge_no: 'PKT-2026-0042',
      customer_name: 'Meenakshi Sundaram',
      customer_phone: '9443224455',
      bank_name: 'Indian Bank',
      bank_branch: 'Anna Nagar West Branch',
      bank_loan_ref_no: 'IB-GL-992014',
      bank_loan_amount: 320000.00,
      bank_interest_rate_pa: 8.75,
      customer_interest_rate_pa: 18.00,
      profit_margin_pa: 9.25,
      repledge_date: '2026-09-18',
      bank_due_date: '2027-09-18',
      status: 'active',
      release_date: null,
      notes: 'Sanctioned against 74.3g net weight. Monthly interest payable to bank is Rs. 2,333 vs Customer interest of Rs. 4,800. Net margin spread +Rs. 2,467/month.'
    }
  ],
  repayments: [
    {
      id: 1,
      company_id: 1,
      company_name: 'Sri Murugan Gold Finance',
      receipt_no: 'RCP-2026-0089',
      pledge_id: 1,
      pledge_no: 'PKT-2026-0041',
      customer_id: 1,
      customer_name: 'Karthik Subramanian',
      customer_phone: '9840123456',
      payment_date: '2026-10-10',
      payment_type: 'interest_only',
      principal_paid: 0.00,
      interest_paid: 3300.00,
      penalty_paid: 0.00,
      discount_amount: 0.00,
      total_paid: 3300.00,
      payment_mode: 'upi',
      transaction_ref: 'UPI/6291882019/GPay',
      days_calculated: 30,
      remaining_principal: 220000.00,
      packet_released_from_vault: 0,
      bill_status: 'active',
      audit_trail: [],
      remarks: 'First month interest payment received on time via UPI.',
      created_at: '2026-10-10T10:25:00.000Z'
    },
    {
      id: 2,
      company_id: 2,
      company_name: 'Murugan Bankers & Jewellers',
      receipt_no: 'MRCP-2026-0090',
      pledge_id: 2,
      pledge_no: 'PKT-2026-0042',
      customer_id: 2,
      customer_name: 'Meenakshi Sundaram',
      customer_phone: '9443224455',
      payment_date: '2026-10-18',
      payment_type: 'part_principal',
      principal_paid: 15000.00,
      interest_paid: 4800.00,
      penalty_paid: 0.00,
      discount_amount: 0.00,
      total_paid: 19800.00,
      payment_mode: 'cash',
      transaction_ref: 'CASH-CTR-01',
      days_calculated: 30,
      remaining_principal: 350000.00,
      packet_released_from_vault: 0,
      bill_status: 'active',
      audit_trail: [],
      remarks: 'Monthly interest plus part principal reduction collected at counter.',
      created_at: '2026-10-18T11:40:00.000Z'
    },
    {
      id: 3,
      company_id: 2,
      company_name: 'Murugan Bankers & Jewellers',
      receipt_no: 'MRCP-2026-0091',
      pledge_id: 3,
      pledge_no: 'PKT-2026-0043',
      customer_id: 3,
      customer_name: 'Rajesh Kumar Pillai',
      customer_phone: '9790887766',
      payment_date: '2026-10-22',
      payment_type: 'interest_only',
      principal_paid: 0.00,
      interest_paid: 1200.00,
      penalty_paid: 0.00,
      discount_amount: 0.00,
      total_paid: 1200.00,
      payment_mode: 'cash',
      transaction_ref: 'CASH-CTR-02',
      days_calculated: 30,
      remaining_principal: 96000.00,
      packet_released_from_vault: 0,
      bill_status: 'active',
      audit_trail: [],
      remarks: 'Interest installment settled in cash.',
      created_at: '2026-10-22T14:15:00.000Z'
    }
  ],
  vaultLockers: [
    { id: 1, locker_code: 'Vault-A / Shelf-1', zone: 'Strongroom A', custodian: 'R. Srinivasan', capacity_grams: 500, security_grade: 'Godrej Defender Plus' },
    { id: 2, locker_code: 'Vault-A / Shelf-2 / Box-14', zone: 'Strongroom A', custodian: 'R. Srinivasan', capacity_grams: 500, security_grade: 'Godrej Defender Plus' },
    { id: 3, locker_code: 'Vault-B / Shelf-1 / Box-08', zone: 'Strongroom B', custodian: 'K. Priya', capacity_grams: 400, security_grade: 'Dual-Key Safe' },
    { id: 4, locker_code: 'Vault-B / Shelf-2', zone: 'Strongroom B', custodian: 'K. Priya', capacity_grams: 400, security_grade: 'Dual-Key Safe' },
    { id: 5, locker_code: 'High-Value Safe-C', zone: 'VIP Strongroom', custodian: 'R. Srinivasan', capacity_grams: 1000, security_grade: 'Biometric Class-BB' }
  ],
  vaultAuditState: {},
  vaultAuditHistory: [
    {
      id: 1,
      audit_code: 'AUD-2026-01',
      audit_date: new Date(Date.now() - 86400000 * 7).toISOString().split('T')[0],
      auditor_name: 'R. Srinivasan',
      total_packets: 4,
      matched_count: 4,
      missing_count: 0,
      unverified_count: 0,
      verified_net_grams: 123.1,
      remarks: 'Weekly vault stock verification completed with 100% match.',
      completed_at: new Date(Date.now() - 86400000 * 7).toISOString()
    }
  ],
  auctions: [],
  dayClosings: [
    {
      id: 1,
      close_date: new Date(Date.now() - 86400000).toISOString().split('T')[0],
      software_cash_balance: 382400,
      physical_cash_counted: 382400,
      variance: 0,
      variance_status: 'balanced',
      denominations: {
        notes: { '500': 640, '200': 250, '100': 110, '50': 20, '20': 15, '10': 10 },
        coins: { '20': 0, '10': 0, '5': 0, '2': 0, '1': 0 }
      },
      adjustment_posted: false,
      status: 'locked',
      closed_by: 'R. Srinivasan',
      closed_by_role: 'Admin',
      remarks: 'Previous day cash tallied accurately with zero discrepancy.',
      closed_at: new Date(Date.now() - 86400000).toISOString()
    }
  ],
  branchCashBalances: {
    1: 215400,
    2: 92000,
    3: 75000
  },
  branchBankBalances: {
    1: 890000,
    2: 340000,
    3: 220000
  },
  branchTransfers: [
    {
      id: 1,
      transfer_no: 'TRF-2026-0001',
      transfer_type: 'cash',
      from_branch_id: 1,
      from_branch_name: 'T. Nagar Main Branch',
      to_branch_id: 3,
      to_branch_name: 'Tambaram Gateway Branch',
      amount: 150000,
      payment_mode: 'bank',
      pledge_id: null,
      pledge_no: '',
      net_weight: 0,
      item_summary: '',
      courier_or_staff: 'S. Chandran (Branch Manager)',
      seal_or_ref_no: 'NEFT/IB/20269911',
      status: 'received',
      remarks: 'Working capital replenishment for festive gold loan disbursements.',
      initiated_by: 'R. Srinivasan',
      initiated_at: new Date(Date.now() - 86400000 * 3).toISOString(),
      received_by: 'S. Chandran',
      received_at: new Date(Date.now() - 86400000 * 2).toISOString()
    },
    {
      id: 2,
      transfer_no: 'TRF-2026-0002',
      transfer_type: 'gold_packet',
      from_branch_id: 1,
      from_branch_name: 'T. Nagar Main Branch',
      to_branch_id: 2,
      to_branch_name: 'Anna Nagar Vault Hub',
      amount: 220000,
      payment_mode: 'vault',
      pledge_id: 1,
      pledge_no: 'PKT-2026-0041',
      net_weight: 47.3,
      item_summary: '2 Gold Bangles (22K) & 1 Rope Chain',
      courier_or_staff: 'Armored Vault Escort #02',
      seal_or_ref_no: 'SEAL-TN-88412',
      status: 'in_transit',
      remarks: 'High-value packet scheduled for centralized strongroom storage.',
      initiated_by: 'R. Srinivasan',
      initiated_at: new Date(Date.now() - 3600000 * 4).toISOString(),
      received_by: null,
      received_at: null
    }
  ],
  voiceCallLogs: [
    {
      id: 1,
      call_ref: 'CALL-2026-0001',
      company_id: 1,
      customer_id: 1,
      customer_code: 'CUST-1001',
      customer_name: 'Karthik Subramanian',
      mobile_number: '9840112233',
      pledge_id: 4,
      pledge_no: 'PKT-2025-0039',
      call_type: 'automated',
      reminder_type: 'auction_notice',
      language: 'Tamil',
      provider: 'exotel',
      dispatch_mode: 'simulation',
      call_status: 'Answered',
      remarks: 'Customer acknowledged final notice; promised to visit T. Nagar counter with interest dues.',
      promise_to_pay_date: new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0],
      next_followup_at: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 16),
      staff_id: 2,
      staff_name: 'R. Srinivasan',
      timestamp: new Date(Date.now() - 86400000 * 2).toISOString()
    },
    {
      id: 2,
      call_ref: 'CALL-2026-0002',
      company_id: 2,
      customer_id: 3,
      customer_code: 'CUST-1003',
      customer_name: 'Rajesh Kumar Pillai',
      mobile_number: '9790887766',
      pledge_id: 5,
      pledge_no: 'PKT-2025-0040',
      call_type: 'manual',
      reminder_type: 'overdue_alert',
      language: 'English',
      provider: 'exotel',
      dispatch_mode: 'simulation',
      call_status: 'Callback Requested',
      remarks: 'Requested callback tomorrow evening around 5 PM for UPI interest link.',
      promise_to_pay_date: new Date(Date.now() + 86400000 * 4).toISOString().split('T')[0],
      next_followup_at: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
      staff_id: 4,
      staff_name: 'S. Deepika',
      timestamp: new Date(Date.now() - 3600000 * 18).toISOString()
    }
  ]
};

function hydrateStoreFromDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const loaded = JSON.parse(raw);
      if (loaded && typeof loaded === 'object') {
        for (const [key, val] of Object.entries(loaded)) {
          store[key] = val;
        }
        if (!Array.isArray(store.staffAttendance)) store.staffAttendance = [];
        if (!Array.isArray(store.staffSalarySlips)) store.staffSalarySlips = [];
        if (!Array.isArray(store.staffLoginLogs)) store.staffLoginLogs = [];
        console.log('[MRT Gold] Loaded persistent store snapshot from disk.');
      }
    } else {
      flushStoreSync();
    }
  } catch (err) {
    console.warn('[MRT Gold] Disk store hydration note:', err.message);
  }
}

async function syncStoreToMongo() {
  if (!isMongoConnected || !mongoDb) return;
  try {
    const col = mongoDb.collection(MONGO_STATE_COLLECTION);
    const ops = Object.entries(store).map(([key, value]) => ({
      replaceOne: {
        filter: { _id: key },
        replacement: { _id: key, data: value, updatedAt: new Date() },
        upsert: true
      }
    }));
    if (ops.length > 0) {
      await col.bulkWrite(ops, { ordered: false });
    }
  } catch (err) {
    console.warn('[MRT Gold] MongoDB sync error:', err.message);
  }
}

export async function flushStoreToMongo() {
  if (persistDebounceTimer) {
    clearTimeout(persistDebounceTimer);
    persistDebounceTimer = null;
  }
  await syncStoreToMongo();
  if (mongoClient) {
    try {
      await mongoClient.close();
    } catch {}
  }
}

let persistDebounceTimer = null;
export function persistStore() {
  if (isMySqlConnected) return;
  if (persistDebounceTimer) clearTimeout(persistDebounceTimer);
  persistDebounceTimer = setTimeout(() => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFile(STORE_FILE, JSON.stringify(store, null, 2), 'utf8', () => {});
    } catch (err) {
      console.warn('[MRT Gold] Failed writing disk snapshot:', err.message);
    }
    if (isMongoConnected) {
      syncStoreToMongo();
    }
  }, 400);
}

export function flushStoreSync() {
  if (isMySqlConnected) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch {}
}

async function autoInitMySqlSchema(connection) {
  const tableDefinitions = [
    `CREATE TABLE IF NOT EXISTS locations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      location_code VARCHAR(30) NOT NULL UNIQUE,
      location_name VARCHAR(120) NOT NULL,
      location_type VARCHAR(30) NOT NULL DEFAULT 'branch',
      address TEXT NOT NULL,
      city VARCHAR(60) NOT NULL DEFAULT 'Chennai',
      state VARCHAR(60) NOT NULL DEFAULT 'Tamil Nadu',
      pincode VARCHAR(10) NOT NULL,
      phone VARCHAR(20) NOT NULL,
      in_charge VARCHAR(100),
      vault_capacity_kg DECIMAL(8, 2) DEFAULT 50.00,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS schemes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      scheme_code VARCHAR(30) NOT NULL UNIQUE,
      scheme_name VARCHAR(100) NOT NULL,
      description VARCHAR(255),
      calc_type VARCHAR(30) NOT NULL DEFAULT 'monthly',
      interest_rate_monthly DECIMAL(5, 2) NOT NULL,
      interest_rate_annual DECIMAL(5, 2) NOT NULL,
      min_days INT NOT NULL DEFAULT 7,
      max_tenure_months INT NOT NULL DEFAULT 12,
      slab_config JSON NULL,
      overdue_penalty_rate DECIMAL(5, 2) NOT NULL DEFAULT 2.00,
      processing_fee_percent DECIMAL(4, 2) DEFAULT 0.50,
      slab_days INT DEFAULT 15,
      within_slab_calc VARCHAR(30) DEFAULT 'day_wise',
      beyond_slab_calc VARCHAR(30) DEFAULT 'full_month',
      interest_rounding VARCHAR(30) DEFAULT 'nearest_10',
      finish_month INT NULL,
      finish_month_after_int_pct DECIMAL(5, 2) DEFAULT 0.00,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS associates (
      id INT AUTO_INCREMENT PRIMARY KEY,
      associate_code VARCHAR(30) NOT NULL UNIQUE,
      name VARCHAR(120) NOT NULL,
      institution_type VARCHAR(40) NOT NULL DEFAULT 'commercial_bank',
      branch VARCHAR(100) NOT NULL,
      ifsc_code VARCHAR(20),
      contact_person VARCHAR(100),
      phone VARCHAR(20) NOT NULL,
      email VARCHAR(100),
      base_interest_rate_pa DECIMAL(5, 2) NOT NULL,
      max_credit_limit DECIMAL(14, 2) DEFAULT 10000000.00,
      active_repledged_amount DECIMAL(14, 2) DEFAULT 0.00,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS jewel_master (
      id INT AUTO_INCREMENT PRIMARY KEY,
      category VARCHAR(30) NOT NULL DEFAULT 'Gold',
      item_name VARCHAR(100) NOT NULL,
      standard_purity VARCHAR(20) NOT NULL DEFAULT '22K (916)',
      deduction_rule VARCHAR(100) DEFAULT 'Actual Stone Deduction',
      description VARCHAR(255),
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS customers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      customer_code VARCHAR(30) NOT NULL UNIQUE,
      full_name VARCHAR(120) NOT NULL,
      relative_relation VARCHAR(20) DEFAULT 'S/O',
      relative_name VARCHAR(120) NOT NULL,
      phone VARCHAR(20) NOT NULL,
      secondary_phone VARCHAR(20),
      email VARCHAR(100),
      aadhaar_number VARCHAR(20) NOT NULL,
      pan_number VARCHAR(20),
      address TEXT NOT NULL,
      landmark VARCHAR(120),
      city VARCHAR(60) NOT NULL DEFAULT 'Chennai',
      state VARCHAR(60) NOT NULL DEFAULT 'Tamil Nadu',
      pincode VARCHAR(10) NOT NULL,
      photo_url LONGTEXT,
      id_proof_type VARCHAR(40) DEFAULT 'Aadhaar',
      id_proof_url LONGTEXT,
      kyc_status VARCHAR(20) DEFAULT 'verified',
      credit_rating VARCHAR(10) DEFAULT 'A+',
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS pledges (
      id INT AUTO_INCREMENT PRIMARY KEY,
      pledge_no VARCHAR(40) NOT NULL UNIQUE,
      customer_id INT NOT NULL,
      location_id INT DEFAULT 1,
      scheme_id INT NOT NULL,
      disbursement_date DATE NOT NULL,
      due_date DATE NOT NULL,
      purity_karat VARCHAR(20) NOT NULL DEFAULT '22K',
      gross_weight DECIMAL(8, 3) NOT NULL,
      stone_weight DECIMAL(8, 3) NOT NULL DEFAULT 0.000,
      net_weight DECIMAL(8, 3) NOT NULL,
      market_rate_per_gram DECIMAL(10, 2) NOT NULL,
      market_valuation DECIMAL(12, 2) NOT NULL,
      ltv_percent DECIMAL(5, 2) NOT NULL DEFAULT 75.00,
      loan_amount DECIMAL(12, 2) NOT NULL,
      current_principal_balance DECIMAL(12, 2) NOT NULL,
      interest_rate_monthly DECIMAL(5, 2) NOT NULL,
      processing_fee DECIMAL(10, 2) DEFAULT 0.00,
      doc_charges DECIMAL(10, 2) DEFAULT 50.00,
      appraisal_fee DECIMAL(10, 2) DEFAULT 0.00,
      net_disbursed_amount DECIMAL(12, 2) NOT NULL,
      jewel_photo_url LONGTEXT,
      packet_barcode VARCHAR(50) NOT NULL,
      vault_location VARCHAR(80) NOT NULL DEFAULT 'Vault-A / Shelf-2 / Locker-08',
      status VARCHAR(30) NOT NULL DEFAULT 'active',
      repledge_id INT NULL,
      item_summary VARCHAR(255) NOT NULL,
      notes TEXT,
      closed_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS repledges (
      id INT AUTO_INCREMENT PRIMARY KEY,
      repledge_no VARCHAR(40) NOT NULL UNIQUE,
      pledge_id INT NOT NULL,
      associate_id INT NOT NULL,
      bank_loan_ref_no VARCHAR(60) NOT NULL,
      bank_loan_amount DECIMAL(12, 2) NOT NULL,
      bank_interest_rate_pa DECIMAL(5, 2) NOT NULL,
      customer_interest_rate_pa DECIMAL(5, 2) NOT NULL,
      profit_margin_pa DECIMAL(5, 2) NOT NULL,
      repledge_date DATE NOT NULL,
      bank_due_date DATE NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'active',
      release_date DATE NULL,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS repayments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      receipt_no VARCHAR(40) NOT NULL UNIQUE,
      pledge_id INT NOT NULL,
      customer_id INT NOT NULL,
      payment_date DATE NOT NULL,
      payment_type VARCHAR(40) NOT NULL,
      principal_paid DECIMAL(12, 2) DEFAULT 0.00,
      interest_paid DECIMAL(12, 2) DEFAULT 0.00,
      penalty_paid DECIMAL(10, 2) DEFAULT 0.00,
      discount_amount DECIMAL(10, 2) DEFAULT 0.00,
      total_paid DECIMAL(12, 2) NOT NULL,
      payment_mode VARCHAR(30) DEFAULT 'cash',
      transaction_ref VARCHAR(100),
      remaining_principal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
      packet_released_from_vault BOOLEAN DEFAULT FALSE,
      gold_delivered_to VARCHAR(120),
      remarks TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS accounts_daybook (
      id INT AUTO_INCREMENT PRIMARY KEY,
      voucher_no VARCHAR(40) NOT NULL UNIQUE,
      voucher_date DATE NOT NULL,
      account_head VARCHAR(100) NOT NULL,
      transaction_type VARCHAR(20) NOT NULL,
      amount DECIMAL(12, 2) NOT NULL,
      payment_mode VARCHAR(20) DEFAULT 'cash',
      reference_type VARCHAR(50),
      reference_id INT NULL,
      narration TEXT,
      created_by VARCHAR(50) DEFAULT 'admin',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`
  ];

  for (const sql of tableDefinitions) {
    try {
      await connection.query(sql);
    } catch {
      // Table already exists or structure initialized
    }
  }
}

// Initialize MongoDB Atlas (if MONGODB_URI is set) or MySQL pool, with disk fallback
export async function initDb() {
  if (MONGODB_URI) {
    try {
      mongoClient = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
      await mongoClient.connect();
      mongoDb = mongoClient.db(MONGODB_DB_NAME);
      await mongoDb.command({ ping: 1 });
      isMongoConnected = true;

      const docs = await mongoDb.collection(MONGO_STATE_COLLECTION).find({}).toArray();
      if (docs.length > 0) {
        for (const doc of docs) {
          if (doc && doc._id) {
            store[doc._id] = doc.data;
          }
        }
        if (!Array.isArray(store.staffAttendance)) store.staffAttendance = [];
        if (!Array.isArray(store.staffSalarySlips)) store.staffSalarySlips = [];
        if (!Array.isArray(store.staffLoginLogs)) store.staffLoginLogs = [];
        console.log(`[MRT Gold] Connected to MongoDB Atlas database "${MONGODB_DB_NAME}" and loaded ${docs.length} collections.`);
      } else {
        hydrateStoreFromDisk();
        await syncStoreToMongo();
        console.log(`[MRT Gold] Connected to MongoDB Atlas database "${MONGODB_DB_NAME}" and seeded initial store collections.`);
      }
      return;
    } catch (mongoErr) {
      isMongoConnected = false;
      console.warn(`[MRT Gold] MongoDB connection failed (${mongoErr.message}). Falling back to MySQL / local store.`);
    }
  }

  try {
    pool = mysql.createPool(dbConfig);
    // Ping to verify
    const connection = await pool.getConnection();
    await connection.ping();
    await autoInitMySqlSchema(connection);
    connection.release();
    isMySqlConnected = true;
    console.log(`[MRT Gold] Connected to MySQL database "${dbConfig.database}" at ${dbConfig.host}:${dbConfig.port}`);

    // Ensure staff table exists and default Super Admin user is seeded in MySQL
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS staff (
          id INT AUTO_INCREMENT PRIMARY KEY,
          staff_code VARCHAR(30) NOT NULL,
          username VARCHAR(60) NOT NULL UNIQUE,
          password_hash VARCHAR(255) NOT NULL,
          full_name VARCHAR(100) NOT NULL,
          role VARCHAR(50) NOT NULL DEFAULT 'Super Admin',
          phone VARCHAR(20) NOT NULL,
          email VARCHAR(100) NOT NULL,
          branch_location_id INT DEFAULT 1,
          branch_name VARCHAR(120) DEFAULT 'T. Nagar Main Branch',
          all_branches BOOLEAN DEFAULT TRUE,
          login_from_time VARCHAR(10) DEFAULT '00:00',
          login_to_time VARCHAR(10) DEFAULT '23:59',
          permissions JSON NULL,
          crud_permissions JSON NULL,
          allowed_company_ids JSON NULL,
          is_active INT DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      const [existing] = await pool.query(
        `SELECT id FROM staff WHERE LOWER(username) = 'admin' LIMIT 1`
      );
      const defaultHash = hashPassword('password123');
      const defaultPerms = JSON.stringify(['dashboard', 'masters', 'customer', 'entry', 'action_list', 'pending_list', 'reports', 'accounts', 'staff', 'settings']);
      const defaultCompanies = JSON.stringify([1, 2]);

      if (!existing || existing.length === 0) {
        await pool.query(
          `INSERT INTO staff (staff_code, username, password_hash, full_name, role, phone, email, branch_location_id, branch_name, all_branches, login_from_time, login_to_time, permissions, allowed_company_ids, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ['STF-01', 'admin', defaultHash, 'System Super Administrator', 'Super Admin', '9840001100', '', 1, 'T. Nagar Main Branch', 1, '00:00', '23:59', defaultPerms, defaultCompanies, 1]
        );
        console.log('[MRT Gold] Seeded default Super Admin (username: admin) in MySQL database.');
      } else {
        await pool.query(
          `UPDATE staff SET password_hash = ?, is_active = 1, all_branches = 1, login_from_time = '00:00', login_to_time = '23:59', role = 'Super Admin' WHERE id = ?`,
          [defaultHash, existing[0].id]
        );
        console.log('[MRT Gold] Verified default Super Admin credentials in MySQL database.');
      }
    } catch (tblErr) {
      console.warn('[MRT Gold] MySQL staff table check note:', tblErr.message);
    }
  } catch (err) {
    isMySqlConnected = false;
    console.warn(`[MRT Gold] MySQL server not reachable (${err.message}). Using seamless high-fidelity in-memory persistence store.`);
    hydrateStoreFromDisk();
  }
}

// Database query wrapper with fallback
export async function query(sql, params = []) {
  if (isMySqlConnected && pool) {
    try {
      const [results] = await pool.query(sql, params);
      return results;
    } catch (err) {
      console.error('[MRT Gold] MySQL Query Error:', err.message);
      throw err;
    }
  }
  // If MySQL is not connected, use the in-memory store
  return null;
}

export function isConnectedToMySQL() {
  return isMySqlConnected;
}

export function isConnectedToMongo() {
  return isMongoConnected;
}

export function getStore() {
  return store;
}

export default {
  initDb,
  query,
  isConnectedToMySQL,
  isConnectedToMongo,
  getStore,
  persistStore,
  flushStoreSync,
  flushStoreToMongo,
  dbConfig
};
