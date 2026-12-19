import { Router } from 'express';
import { query, isConnectedToMySQL, getStore, persistStore } from '../db.js';
import { requireCrudPermission } from './auth.js';
import { filterListByCompany, assertBranchAccess } from '../utils/companyUtils.js';

const router = Router();

const MOBILE_REGEX = /^\d{10}$/;
const AADHAAR_REGEX = /^\d{12}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

function normalizeMobile(v = '') {
  return String(v || '').replace(/\D/g, '');
}

function normalizeAadhaarDigits(v = '') {
  return String(v || '').replace(/\D/g, '');
}

function formatAadhaarDigits(digits = '') {
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function normalizePan(v = '') {
  return String(v || '').trim().toUpperCase();
}

// GET all customers with optional search query
router.get('/', async (req, res) => {
  try {
    const { search } = req.query;
    const store = getStore();

    if (isConnectedToMySQL()) {
      let sql = 'SELECT * FROM customers WHERE is_active = TRUE';
      const params = [];
      if (search) {
        sql += ' AND (full_name LIKE ? OR phone LIKE ? OR customer_code LIKE ? OR aadhaar_number LIKE ?)';
        const term = `%${search}%`;
        params.push(term, term, term, term);
      }
      sql += ' ORDER BY id DESC';
      const rows = await query(sql, params);
      return res.json(rows);
    }

    // Fallback / MongoDB store (branch + company scoped)
    let list = filterListByCompany(store.customers, req, store);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(c => 
        c.full_name?.toLowerCase().includes(q) ||
        c.phone?.includes(q) ||
        c.customer_code?.toLowerCase().includes(q) ||
        c.aadhaar_number?.toLowerCase().includes(q)
      );
    }
    // Augment with active loan count and total borrowed
    const augmented = list.map(cust => {
      const custPledges = store.pledges.filter(p => p.customer_id === cust.id && p.status !== 'cancelled' && p.bill_status !== 'cancelled');
      const activePledges = custPledges.filter(p => p.status === 'active' || p.status === 'repledged');
      const totalBorrowed = custPledges.reduce((sum, p) => sum + Number(p.loan_amount || 0), 0);
      const activePrincipal = activePledges.reduce((sum, p) => sum + Number(p.current_principal_balance || 0), 0);
      const goldPledgedGrams = custPledges.reduce((sum, p) => sum + Number(p.net_weight || 0), 0);
      return {
        ...cust,
        activePledgesCount: activePledges.length,
        totalPledgesCount: custPledges.length,
        totalBorrowed,
        activePrincipal,
        goldPledgedGrams
      };
    });

    return res.json(augmented);
  } catch (err) {
    console.error('Customer fetch error:', err);
    res.status(500).json({ error: 'Failed to retrieve customers' });
  }
});

// GET single customer by ID
router.get('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();

    const customer = store.customers.find(c => c.id === id);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const pledges = store.pledges.filter(p => p.customer_id === id);
    const repayments = store.repayments.filter(r => r.customer_id === id);

    res.json({
      ...customer,
      pledges,
      repayments
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve customer profile' });
  }
});

// POST create customer
router.post('/', requireCrudPermission('customer', 'create'), async (req, res) => {
  try {
    const {
      full_name,
      relative_relation = 'S/O',
      relative_name,
      phone,
      secondary_phone = '',
      email = '',
      aadhaar_number = '',
      pan_number = '',
      address,
      landmark = '',
      city = 'Chennai',
      state = 'Tamil Nadu',
      pincode = '600001',
      photo_url = '',
      thumb_url = '',
      id_proof_type = 'Aadhaar',
      id_proof_url = '',
      kyc_status = 'verified'
    } = req.body;

    if (!full_name || !phone || !address || !relative_name) {
      return res.status(400).json({ error: 'Full name, relationship, phone and address are required' });
    }

    const cleanPhone = normalizeMobile(phone);
    if (!MOBILE_REGEX.test(cleanPhone)) {
      return res.status(400).json({ error: 'Mobile number must be strictly 10 numeric digits.' });
    }

    const cleanAadhaarDigits = normalizeAadhaarDigits(aadhaar_number);
    if (!AADHAAR_REGEX.test(cleanAadhaarDigits)) {
      return res.status(400).json({ error: 'Aadhaar number must be strictly 12 numeric digits.' });
    }
    const formattedAadhaar = formatAadhaarDigits(cleanAadhaarDigits);

    const cleanPan = normalizePan(pan_number);
    if (cleanPan && !PAN_REGEX.test(cleanPan)) {
      return res.status(400).json({ error: 'Invalid PAN format. Must match 5 letters, 4 digits, 1 letter (e.g., ABCDE1234F).' });
    }

    const store = getStore();
    const nextId = store.customers.length > 0 ? Math.max(...store.customers.map(c => c.id)) + 1 : 1;
    const custPrefix = String(store.settings?.prefix_settings?.customer_prefix || 'CUST').trim().toUpperCase();
    const customer_code = `${custPrefix}-${1000 + nextId}`;

    const branchId = Number(req.auth?.user?.active_branch_id || req.auth?.user?.branch_location_id || 1);
    const newCustomer = {
      id: nextId,
      customer_code,
      branch_location_id: branchId,
      branch_id: branchId,
      full_name: String(full_name).trim(),
      relative_relation,
      relative_name: String(relative_name).trim(),
      phone: cleanPhone,
      secondary_phone: secondary_phone ? normalizeMobile(secondary_phone) : '',
      email,
      aadhaar_number: formattedAadhaar,
      pan_number: cleanPan,
      address,
      landmark,
      city,
      state,
      pincode,
      photo_url: photo_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&auto=format&fit=crop&q=80',
      thumb_url: thumb_url ? String(thumb_url).trim() : '',
      id_proof_type,
      id_proof_url,
      kyc_status,
      created_at: new Date().toISOString()
    };

    store.customers.unshift(newCustomer);

    if (isConnectedToMySQL()) {
      try {
        await query(
          `INSERT INTO customers (customer_code, full_name, relative_relation, relative_name, phone, secondary_phone, email, aadhaar_number, pan_number, address, landmark, city, state, pincode, photo_url, id_proof_type, kyc_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [customer_code, full_name, relative_relation, relative_name, phone, secondary_phone, email, aadhaar_number, pan_number, address, landmark, city, state, pincode, photo_url, id_proof_type, kyc_status]
        );
      } catch (e) {
        console.warn('MySQL insert customer sync warning:', e.message);
      }
    }

    res.status(201).json(newCustomer);
  } catch (err) {
    console.error('Customer create error:', err);
    res.status(500).json({ error: 'Failed to create customer record' });
  }
});

// PUT update customer
router.put('/:id', requireCrudPermission('customer', 'edit'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const index = store.customers.findIndex(c => c.id === id);

    if (index === -1) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    if (req.body.phone !== undefined) {
      const cleanPhone = normalizeMobile(req.body.phone);
      if (!MOBILE_REGEX.test(cleanPhone)) {
        return res.status(400).json({ error: 'Mobile number must be strictly 10 numeric digits.' });
      }
      req.body.phone = cleanPhone;
    }

    if (req.body.aadhaar_number !== undefined && String(req.body.aadhaar_number).trim() !== '') {
      const cleanAadhaarDigits = normalizeAadhaarDigits(req.body.aadhaar_number);
      if (!AADHAAR_REGEX.test(cleanAadhaarDigits)) {
        return res.status(400).json({ error: 'Aadhaar number must be strictly 12 numeric digits.' });
      }
      req.body.aadhaar_number = formatAadhaarDigits(cleanAadhaarDigits);
    }

    if (req.body.pan_number !== undefined && String(req.body.pan_number).trim() !== '') {
      const cleanPan = normalizePan(req.body.pan_number);
      if (!PAN_REGEX.test(cleanPan)) {
        return res.status(400).json({ error: 'Invalid PAN format. Must match 5 letters, 4 digits, 1 letter (e.g., ABCDE1234F).' });
      }
      req.body.pan_number = cleanPan;
    }

    store.customers[index] = {
      ...store.customers[index],
      ...req.body,
      id // preserve ID
    };

    res.json(store.customers[index]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update customer' });
  }
});

// DELETE customer
router.delete('/:id', requireCrudPermission('customer', 'delete'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    store.customers = store.customers.filter(c => c.id !== id);
    res.json({ success: true, message: 'Customer record deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete customer' });
  }
});

export default router;
