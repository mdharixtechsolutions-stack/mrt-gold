import { Router } from 'express';
import { getStore, persistStore } from '../db.js';
import { requireAuth, requirePermission, verifyToken, extractBearerToken } from './auth.js';

const router = Router();

// ==========================================
// 1. BRANCH MASTER (Branches & Warehouses - Locations)
// ==========================================
function handleGetLocations(req, res) {
  const store = getStore();
  const allLocations = store.locations || [];

  // Reuse existing locations master for Login Branch Dropdown (active branches only, sanitized)
  if (req.query.activeOnly === 'true') {
    const activeBranches = allLocations
      .filter((loc) => Boolean(loc.is_active))
      .map((loc) => ({
        id: loc.id,
        location_code: loc.location_code,
        location_name: loc.location_name,
        location_type: loc.location_type,
        city: loc.city
      }));
    return res.json(activeBranches);
  }

  // Full locations master records require authenticated session
  const token = extractBearerToken(req);
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Authentication required. Please sign in to MRT Gold.' });
  }
  return res.json(allLocations);
}

router.get('/locations', handleGetLocations);
router.get('/branches', handleGetLocations);

// Protect all mutating location endpoints and all other master modules
router.use(requireAuth);

function handleCreateLocation(req, res) {
  const store = getStore();
  const { location_name, location_type = 'branch', address, city = 'Chennai', state = 'Tamil Nadu', pincode = '600017', phone, in_charge } = req.body;
  if (!location_name || !phone) {
    return res.status(400).json({ error: 'Location name and phone are required' });
  }
  const nextId = (store.locations?.length || 0) + 1;
  const newLoc = {
    id: nextId,
    location_code: `LOC-${city.slice(0, 3).toUpperCase()}-${String(nextId).padStart(2, '0')}`,
    location_name,
    location_type,
    address,
    city,
    state,
    pincode,
    phone,
    in_charge,
    vault_capacity_kg: 50.00,
    is_active: 1
  };
  if (!store.locations) store.locations = [];
  store.locations.push(newLoc);
  res.status(201).json(newLoc);
}

function handleUpdateLocation(req, res) {
  const store = getStore();
  const id = parseInt(req.params.id, 10);
  const idx = store.locations.findIndex(l => l.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Location not found' });
  store.locations[idx] = { ...store.locations[idx], ...req.body, id };
  res.json(store.locations[idx]);
}

function handleDeleteLocation(req, res) {
  const store = getStore();
  const id = parseInt(req.params.id, 10);
  store.locations = store.locations.filter(l => l.id !== id);
  res.json({ success: true, message: 'Location deleted' });
}

router.post('/locations', requirePermission('masters'), handleCreateLocation);
router.post('/branches', requirePermission('masters'), handleCreateLocation);

router.put('/locations/:id', requirePermission('masters'), handleUpdateLocation);
router.put('/branches/:id', requirePermission('masters'), handleUpdateLocation);

router.delete('/locations/:id', requirePermission('masters'), handleDeleteLocation);
router.delete('/branches/:id', requirePermission('masters'), handleDeleteLocation);

// ==========================================
// 1B. LOCATIONS MASTER (Cascading State -> District -> City -> Taluk)
// ==========================================
router.get('/geo-locations', (req, res) => {
  const store = getStore();
  if (!store.geo_locations) {
    store.geo_locations = { states: [], districts: [], cities: [], taluks: [] };
  }
  res.json(store.geo_locations);
});

router.post('/geo-locations/:entity', requirePermission('masters'), (req, res) => {
  const { entity } = req.params;
  const store = getStore();
  if (!store.geo_locations) {
    store.geo_locations = { states: [], districts: [], cities: [], taluks: [] };
  }
  const targetList = store.geo_locations[entity];
  if (!Array.isArray(targetList)) {
    return res.status(400).json({ error: `Invalid geo-location entity: ${entity}. Must be states, districts, cities, or taluks.` });
  }

  const { name, code, state_id, state_name, district_id, city_id } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Name is required' });
  }

  const cleanName = String(name).trim();
  const nextId = `${entity.slice(0, 3).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
  const newItem = {
    id: req.body.id || nextId,
    name: cleanName,
    ...(code ? { code: String(code).trim().toUpperCase() } : {}),
    ...(state_id ? { state_id } : {}),
    ...(state_name ? { state_name } : {}),
    ...(district_id ? { district_id } : {}),
    ...(city_id ? { city_id } : {})
  };

  targetList.push(newItem);
  persistStore();
  res.status(201).json(newItem);
});

router.put('/geo-locations/:entity/:id', requirePermission('masters'), (req, res) => {
  const { entity, id } = req.params;
  const store = getStore();
  if (!store.geo_locations || !Array.isArray(store.geo_locations[entity])) {
    return res.status(404).json({ error: 'Entity collection not found' });
  }
  const idx = store.geo_locations[entity].findIndex((it) => String(it.id) === String(id));
  if (idx === -1) {
    return res.status(404).json({ error: 'Geo location item not found' });
  }
  store.geo_locations[entity][idx] = { ...store.geo_locations[entity][idx], ...req.body, id };
  persistStore();
  res.json(store.geo_locations[entity][idx]);
});

router.delete('/geo-locations/:entity/:id', requirePermission('masters'), (req, res) => {
  const { entity, id } = req.params;
  const store = getStore();
  if (!store.geo_locations || !Array.isArray(store.geo_locations[entity])) {
    return res.status(404).json({ error: 'Entity collection not found' });
  }
  store.geo_locations[entity] = store.geo_locations[entity].filter((it) => String(it.id) !== String(id));
  persistStore();
  res.json({ success: true, message: 'Geo location item deleted' });
});

// ==========================================
// 2. ASSOCIATE MASTER (Bank/NBFC Refinance)
// ==========================================
router.get('/associates', (req, res) => {
  const store = getStore();
  res.json(store.associates || []);
});

router.post('/associates', requirePermission('masters'), (req, res) => {
  const store = getStore();
  const { name, institution_type = 'commercial_bank', branch, ifsc_code = '', contact_person = '', phone, email = '', base_interest_rate_pa } = req.body;
  if (!name || !branch || !phone || !base_interest_rate_pa) {
    return res.status(400).json({ error: 'Associate name, branch, phone and base interest rate are required' });
  }
  const nextId = (store.associates?.length || 0) + 1;
  const newAssoc = {
    id: nextId,
    associate_code: `ASSOC-${String(name).slice(0, 4).toUpperCase()}-${String(nextId).padStart(2, '0')}`,
    name,
    institution_type,
    branch,
    ifsc_code,
    contact_person,
    phone,
    email,
    base_interest_rate_pa: Number(base_interest_rate_pa),
    max_credit_limit: 10000000.00,
    active_repledged_amount: 0.00,
    is_active: 1
  };
  if (!store.associates) store.associates = [];
  store.associates.push(newAssoc);
  res.status(201).json(newAssoc);
});

router.put('/associates/:id', requirePermission('masters'), (req, res) => {
  const store = getStore();
  const id = parseInt(req.params.id, 10);
  const idx = store.associates.findIndex(a => a.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Associate not found' });
  store.associates[idx] = { ...store.associates[idx], ...req.body, id };
  res.json(store.associates[idx]);
});

router.delete('/associates/:id', requirePermission('masters'), (req, res) => {
  const store = getStore();
  const id = parseInt(req.params.id, 10);
  store.associates = store.associates.filter(a => a.id !== id);
  res.json({ success: true, message: 'Associate deleted' });
});

// ==========================================
// 3. JEWEL MASTER (Items, Purity Standards)
// ==========================================
router.get('/jewels', (req, res) => {
  const store = getStore();
  res.json(store.jewelMaster || []);
});

router.post('/jewels', requirePermission('masters'), (req, res) => {
  const store = getStore();
  const { category = 'Gold', item_name, standard_purity = '22K (916)', deduction_rule = 'Actual Stone Deduction', description = '' } = req.body;
  if (!item_name) {
    return res.status(400).json({ error: 'Jewel item name is required' });
  }
  const nextId = (store.jewelMaster?.length || 0) + 1;
  const newJewel = {
    id: nextId,
    category,
    item_name,
    standard_purity,
    deduction_rule,
    description,
    is_active: 1
  };
  if (!store.jewelMaster) store.jewelMaster = [];
  store.jewelMaster.push(newJewel);
  res.status(201).json(newJewel);
});

router.put('/jewels/:id', requirePermission('masters'), (req, res) => {
  const store = getStore();
  const id = parseInt(req.params.id, 10);
  const idx = store.jewelMaster.findIndex(j => j.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Jewel item not found' });
  store.jewelMaster[idx] = { ...store.jewelMaster[idx], ...req.body, id };
  res.json(store.jewelMaster[idx]);
});

router.delete('/jewels/:id', requirePermission('masters'), (req, res) => {
  const store = getStore();
  const id = parseInt(req.params.id, 10);
  store.jewelMaster = store.jewelMaster.filter(j => j.id !== id);
  res.json({ success: true, message: 'Jewel item deleted' });
});

// ==========================================
// 4. SCHEME MASTER
// ==========================================
router.get('/schemes', (req, res) => {
  const store = getStore();
  res.json(store.schemes || []);
});

router.post('/schemes', requirePermission('masters'), (req, res) => {
  const store = getStore();
  const {
    scheme_name,
    scheme_code,
    scheme_mode = 'single',
    tenure_months = 12,
    total_dues = 12,
    interest_rate_monthly,
    interest_rate_annual,
    min_days = 7,
    max_days = 365,
    overdue_penalty_rate = 2.0,
    calc_type = 'Simple Interest',
    monthly_rates = [],
    slab_config = null,
    description = ''
  } = req.body;
  if (!scheme_name) {
    return res.status(400).json({ error: 'Scheme name is required' });
  }
  const nextId = (store.schemes?.length || 0) + 1;
  const baseMonthly = Number(
    interest_rate_monthly ||
      (Array.isArray(monthly_rates) && monthly_rates[0]?.rate_monthly) ||
      (Array.isArray(slab_config) && slab_config[0]?.rate_pm) ||
      1.5
  );
  const newScheme = {
    id: nextId,
    scheme_code: scheme_code || `SCH-${String(nextId).padStart(2, '0')}`,
    scheme_name,
    scheme_mode,
    tenure_months: Number(tenure_months),
    total_dues: Number(total_dues),
    max_tenure_months: Number(tenure_months),
    interest_rate_monthly: baseMonthly,
    interest_rate_annual: Number(interest_rate_annual || Number((baseMonthly * 12).toFixed(2))),
    min_days: Number(min_days),
    max_days: Number(max_days),
    overdue_penalty_rate: Number(overdue_penalty_rate),
    calc_type,
    monthly_rates: Array.isArray(monthly_rates) ? monthly_rates : [],
    slab_config: Array.isArray(slab_config) ? slab_config : null,
    description,
    is_active: 1
  };
  if (!store.schemes) store.schemes = [];
  store.schemes.push(newScheme);
  res.status(201).json(newScheme);
});

router.put('/schemes/:id', requirePermission('masters'), (req, res) => {
  const store = getStore();
  const id = parseInt(req.params.id, 10);
  const idx = store.schemes.findIndex(s => s.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Scheme not found' });
  store.schemes[idx] = { ...store.schemes[idx], ...req.body, id };
  res.json(store.schemes[idx]);
});

router.delete('/schemes/:id', requirePermission('masters'), (req, res) => {
  const store = getStore();
  const id = parseInt(req.params.id, 10);
  store.schemes = store.schemes.filter(s => s.id !== id);
  res.json({ success: true, message: 'Scheme deleted' });
});

export default router;
