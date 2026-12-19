-- ============================================================================
-- PAWN360 - ENTERPRISE GOLD FINANCE & PAWN BROKER ERP DATABASE SCHEMA
-- Target Database: MySQL 8.0+
-- Engine: InnoDB | Character Set: utf8mb4 | Collation: utf8mb4_unicode_ci
-- ============================================================================

CREATE DATABASE IF NOT EXISTS pawn360_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pawn360_db;

-- 1. LOCATIONS MASTER (Branches & Vault Warehouses)
CREATE TABLE IF NOT EXISTS locations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  location_code VARCHAR(30) NOT NULL UNIQUE COMMENT 'e.g. LOC-TNG-01',
  location_name VARCHAR(120) NOT NULL,
  location_type ENUM('branch', 'vault_warehouse', 'head_office') NOT NULL DEFAULT 'branch',
  address TEXT NOT NULL,
  city VARCHAR(60) NOT NULL DEFAULT 'Chennai',
  state VARCHAR(60) NOT NULL DEFAULT 'Tamil Nadu',
  pincode VARCHAR(10) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  in_charge VARCHAR(100),
  vault_capacity_kg DECIMAL(8, 2) DEFAULT 50.00,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. SCHEME MASTER (Dynamic Interest Schemes & Slabs)
CREATE TABLE IF NOT EXISTS schemes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  scheme_code VARCHAR(30) NOT NULL UNIQUE COMMENT 'e.g. SCH-MON-18',
  scheme_name VARCHAR(100) NOT NULL,
  description VARCHAR(255),
  calc_type ENUM('monthly', 'daily', 'slab') NOT NULL DEFAULT 'monthly',
  interest_rate_monthly DECIMAL(5, 2) NOT NULL,
  interest_rate_annual DECIMAL(5, 2) NOT NULL,
  min_days INT NOT NULL DEFAULT 7,
  max_tenure_months INT NOT NULL DEFAULT 12,
  slab_config JSON NULL COMMENT 'Slab tier matrix',
  overdue_penalty_rate DECIMAL(5, 2) NOT NULL DEFAULT 2.00,
  processing_fee_percent DECIMAL(4, 2) DEFAULT 0.50,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. ASSOCIATE MASTER (Bank & NBFC Tie-ups for Refinance / Repledging)
CREATE TABLE IF NOT EXISTS associates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  associate_code VARCHAR(30) NOT NULL UNIQUE COMMENT 'e.g. ASSOC-SBI-01',
  name VARCHAR(120) NOT NULL,
  institution_type ENUM('commercial_bank', 'cooperative_bank', 'nbfc', 'private_financier') NOT NULL DEFAULT 'commercial_bank',
  branch VARCHAR(100) NOT NULL,
  ifsc_code VARCHAR(20),
  contact_person VARCHAR(100),
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(100),
  base_interest_rate_pa DECIMAL(5, 2) NOT NULL COMMENT 'Refinance interest rate charged by bank',
  max_credit_limit DECIMAL(14, 2) DEFAULT 10000000.00,
  active_repledged_amount DECIMAL(14, 2) DEFAULT 0.00,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. JEWEL MASTER (Item Types, Categories & Standards)
CREATE TABLE IF NOT EXISTS jewel_master (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category ENUM('Gold', 'Silver', 'Diamond', 'Platinum') NOT NULL DEFAULT 'Gold',
  item_name VARCHAR(100) NOT NULL COMMENT 'e.g. Bangles, Chain, Choker, Sovereign Coin',
  standard_purity VARCHAR(20) NOT NULL DEFAULT '22K (916)' COMMENT '22K (916), 24K (999), 18K (750), 925 Silver',
  deduction_rule VARCHAR(100) DEFAULT 'Actual Stone Deduction',
  description VARCHAR(255),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. CUSTOMER MASTER (Customer ID Driven Management)
CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_code VARCHAR(30) NOT NULL UNIQUE COMMENT 'Strict Customer ID e.g. CUST-1001',
  full_name VARCHAR(120) NOT NULL,
  relative_relation ENUM('S/O', 'D/O', 'W/O', 'C/O') DEFAULT 'S/O',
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
  id_proof_type ENUM('Aadhaar', 'PAN Card', 'Voter ID', 'Driving License') DEFAULT 'Aadhaar',
  id_proof_url LONGTEXT,
  kyc_status ENUM('verified', 'pending', 'rejected') DEFAULT 'verified',
  credit_rating VARCHAR(10) DEFAULT 'A+',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_customer_code (customer_code),
  INDEX idx_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. PLEDGE ENTRY (அடகு பதிவு & Packet Barcode)
CREATE TABLE IF NOT EXISTS pledges (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pledge_no VARCHAR(40) NOT NULL UNIQUE COMMENT 'Unique Packet Barcode e.g. PKT-2026-0041',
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
  net_disbursed_amount DECIMAL(12, 2) NOT NULL,
  jewel_photo_url LONGTEXT COMMENT 'Uploaded jewel image file path or data URL',
  packet_barcode VARCHAR(50) NOT NULL,
  vault_location VARCHAR(80) NOT NULL DEFAULT 'Vault-A / Shelf-2 / Locker-08',
  status ENUM('active', 'repledged', 'closed', 'overdue') NOT NULL DEFAULT 'active',
  repledge_id INT NULL,
  item_summary VARCHAR(255) NOT NULL,
  notes TEXT,
  closed_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (scheme_id) REFERENCES schemes(id),
  INDEX idx_pledge_no (pledge_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. PLEDGE APPRAISAL ITEMS (Individual Ornaments & Photos)
CREATE TABLE IF NOT EXISTS pledge_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pledge_id INT NOT NULL,
  jewel_master_id INT NULL,
  item_type VARCHAR(80) NOT NULL,
  item_description VARCHAR(150) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  gross_weight DECIMAL(8, 3) NOT NULL,
  stone_weight DECIMAL(8, 3) DEFAULT 0.000,
  net_weight DECIMAL(8, 3) NOT NULL,
  purity VARCHAR(20) DEFAULT '22K (916)',
  photo_url LONGTEXT COMMENT 'Individual jewel photo filepath',
  FOREIGN KEY (pledge_id) REFERENCES pledges(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. REPLEDGE ENTRY (Bank Refinancing & Associate Margins)
CREATE TABLE IF NOT EXISTS repledges (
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
  status ENUM('active', 'released') NOT NULL DEFAULT 'active',
  release_date DATE NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pledge_id) REFERENCES pledges(id),
  FOREIGN KEY (associate_id) REFERENCES associates(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 9. REPAYMENTS & CLOSURES (Interest, Part Principal, Release Vouchers)
CREATE TABLE IF NOT EXISTS repayments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  receipt_no VARCHAR(40) NOT NULL UNIQUE,
  pledge_id INT NOT NULL,
  customer_id INT NOT NULL,
  payment_date DATE NOT NULL,
  payment_type ENUM('interest_only', 'part_principal', 'full_settlement', 'top_up') NOT NULL,
  principal_paid DECIMAL(12, 2) DEFAULT 0.00,
  interest_paid DECIMAL(12, 2) DEFAULT 0.00,
  penalty_paid DECIMAL(10, 2) DEFAULT 0.00,
  discount_amount DECIMAL(10, 2) DEFAULT 0.00,
  total_paid DECIMAL(12, 2) NOT NULL,
  payment_mode ENUM('cash', 'upi', 'bank_transfer', 'cheque') DEFAULT 'cash',
  transaction_ref VARCHAR(100),
  remaining_principal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  packet_released_from_vault BOOLEAN DEFAULT FALSE,
  gold_delivered_to VARCHAR(120),
  remarks TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pledge_id) REFERENCES pledges(id),
  FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 10. ACCOUNTS DAY-BOOK & CASHBOOK
CREATE TABLE IF NOT EXISTS accounts_daybook (
  id INT AUTO_INCREMENT PRIMARY KEY,
  voucher_no VARCHAR(40) NOT NULL UNIQUE,
  voucher_date DATE NOT NULL,
  account_head VARCHAR(100) NOT NULL COMMENT 'e.g. Gold Loan Disbursement, Interest Received, Vault Refinance',
  transaction_type ENUM('receipt', 'payment') NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  payment_mode ENUM('cash', 'bank', 'upi') DEFAULT 'cash',
  reference_type VARCHAR(50) COMMENT 'pledge, repayment, repledge, expense',
  reference_id INT NULL,
  narration TEXT,
  created_by VARCHAR(50) DEFAULT 'admin',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 11. STAFF & ROLE-BASED ACCESS
CREATE TABLE IF NOT EXISTS staff (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_code VARCHAR(30) NOT NULL UNIQUE,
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
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Seed default Super Admin (admin / admin@pledge360.com with password123)
INSERT INTO staff (staff_code, username, password_hash, full_name, role, phone, email, branch_location_id, branch_name, all_branches, login_from_time, login_to_time, permissions, allowed_company_ids, is_active)
VALUES ('STF-01', 'admin', 'scrypt$c25db0e6e4689165246dcfe2a09a2c73$552b7974e9dc01573d80012fe90ecfa4529a15851fb0dfc4958a192a5a42b539f08bb6f9351271e4ebc913b392dafd61b43d1af8c0adfd8338fb47f460bea5c2', 'System Super Administrator', 'Super Admin', '9840001100', 'admin@pledge360.com', 1, 'T. Nagar Main Branch', 1, '00:00', '23:59', '["dashboard","masters","customer","entry","action_list","pending_list","reports","accounts","staff","settings"]', '[1,2]', 1)
ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role), is_active = VALUES(is_active);

-- 12. SYSTEM & RECEIPT SETTINGS
CREATE TABLE IF NOT EXISTS settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  company_name VARCHAR(150) NOT NULL DEFAULT 'Pawn360 Gold Finance',
  license_no VARCHAR(60) DEFAULT 'PB/CHN/2026/891',
  tagline VARCHAR(200) DEFAULT 'Authorized Pawn Brokers & Bankers',
  phone VARCHAR(50) DEFAULT '+91 98401 12233',
  address TEXT,
  receipt_printer_type ENUM('laser_a4', 'thermal_3inch') DEFAULT 'laser_a4',
  auto_barcode_prefix VARCHAR(10) DEFAULT 'PKT',
  enable_photo_mandatory BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
