/**
 * MRT Gold API Service
 * Handles all communication with the backend Express endpoints including JWT session auth
 */
import localDb from './localDb.js';
import syncEngine from './syncEngine.js';
import { calculatePledgeInterest } from '../utils/interestCalculator.js';

async function syncOfflineAccountsLedgerAndVoucher({
  companyId = 1,
  companyName = 'MRT Gold Gold Finance',
  date,
  type = 'Receipt',
  amount = 0,
  principalDelta = 0,
  interestDelta = 0,
  paymentMode = 'cash',
  refNo = '',
  party = 'Customer',
  narration = '',
  isDisbursement = false
}) {
  try {
    const acc = (await localDb.getCachedData('accounts', 'all')) || { ledgers: [], vouchers: [] };
    const ledgers = Array.isArray(acc.ledgers) ? acc.ledgers : [];
    const vouchers = Array.isArray(acc.vouchers) ? acc.vouchers : [];
    const cid = Number(companyId) || 1;
    const isCash = String(paymentMode || 'cash').toLowerCase() === 'cash';

    const cashOrBank = ledgers.find(
      (l) =>
        (Number(l.company_id) || 1) === cid &&
        (isCash
          ? String(l.name || '').toLowerCase().includes('cash') || String(l.group || '').toLowerCase() === 'cash-in-hand'
          : String(l.group || '').toLowerCase().includes('bank') || String(l.name || '').toLowerCase().includes('bank'))
    );
    const interestLedger = ledgers.find(
      (l) => (Number(l.company_id) || 1) === cid && String(l.name || '').toLowerCase().includes('interest yield')
    );
    const principalLedger = ledgers.find(
      (l) => (Number(l.company_id) || 1) === cid && String(l.name || '').toLowerCase().includes('principal advance')
    );

    if (isDisbursement) {
      if (cashOrBank) cashOrBank.current_balance = Number(cashOrBank.current_balance || 0) - Number(amount || 0);
      if (principalLedger) principalLedger.current_balance = Number(principalLedger.current_balance || 0) + Number(principalDelta || amount || 0);
    } else {
      if (cashOrBank) cashOrBank.current_balance = Number(cashOrBank.current_balance || 0) + Number(amount || 0);
      if (interestLedger && interestDelta > 0) {
        interestLedger.current_balance = Number(interestLedger.current_balance || 0) + Number(interestDelta || 0);
      }
      if (principalLedger && principalDelta > 0) {
        principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) - Number(principalDelta || 0));
      }
    }

    if (Number(amount || 0) > 0) {
      vouchers.unshift({
        id: Date.now(),
        voucher_no: `VCH-OFF-${Date.now().toString().slice(-5)}`,
        company_id: cid,
        company_name: companyName,
        date: date || new Date().toISOString().slice(0, 10),
        type,
        debit_ledger: isDisbursement
          ? (principalLedger?.name || 'Gold Loan Principal Advance')
          : (cashOrBank?.name || (isCash ? 'Cash in Hand (Safe Vault)' : 'Bank Current A/c')),
        credit_ledger: isDisbursement
          ? (cashOrBank?.name || (isCash ? 'Cash in Hand (Safe Vault)' : 'Bank Current A/c'))
          : (interestDelta > 0 ? (interestLedger?.name || 'Interest Yield Income') : (principalLedger?.name || 'Gold Loan Principal Advance')),
        amount: Number(amount || 0),
        mode: String(paymentMode || 'cash').toUpperCase(),
        ref_no: refNo,
        party,
        narration,
        offline: true
      });
    }

    await localDb.setCachedData('accounts', { ledgers, vouchers }, 'all');
  } catch {
    // Non-blocking offline cache sync
  }
}

const BASE_URL = '/api';
const TOKEN_STORAGE_KEY = 'MRT Gold_auth_token';
const LEGACY_TOKEN_KEY = 'pawn360_auth_token';
const REMEMBER_PREF_KEY = 'MRT Gold_remember_pref';

let unauthorizedHandler = null;
let inMemoryToken = '';

function isNativeCapacitor() {
  try {
    return Boolean(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function getStoredToken() {
  if (inMemoryToken) return inMemoryToken;
  try {
    if (isNativeCapacitor()) {
      return (
        localStorage.getItem(TOKEN_STORAGE_KEY) ||
        sessionStorage.getItem(TOKEN_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_TOKEN_KEY) ||
        sessionStorage.getItem(LEGACY_TOKEN_KEY) ||
        ''
      );
    }
    return '';
  } catch {
    return '';
  }
}

export function setStoredToken(token, rememberMe = true) {
  inMemoryToken = token || '';
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    sessionStorage.removeItem(LEGACY_TOKEN_KEY);
    // On web browsers, HttpOnly cookie handles persistence securely (never expose JWT in Web Storage).
    // On native Capacitor APK WebView, persist token for offline/native reload continuity.
    if (token && isNativeCapacitor()) {
      if (rememberMe) {
        localStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredToken() {
  setStoredToken('', false);
}

export function getTokenExpirationMs(token = getStoredToken()) {
  if (!token || typeof token !== 'string') return 0;
  const parts = token.split('.');
  if (parts.length !== 3) return 0;
  try {
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) base64 += '=';
    const payload = JSON.parse(atob(base64));
    return typeof payload.exp === 'number' ? payload.exp : 0;
  } catch {
    return 0;
  }
}

export function getRememberedLoginPrefs() {
  try {
    const raw = localStorage.getItem(REMEMBER_PREF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      identifier: typeof parsed.identifier === 'string' ? parsed.identifier : '',
      branchId: parsed.branchId ? String(parsed.branchId) : ''
    };
  } catch {
    return null;
  }
}

export function saveRememberedLoginPrefs(prefs) {
  try {
    if (prefs && prefs.identifier) {
      // Strictly store only non-sensitive username/branch preferences — NEVER password
      const safePrefs = {
        identifier: String(prefs.identifier).trim(),
        branchId: prefs.branchId ? String(prefs.branchId) : ''
      };
      localStorage.setItem(REMEMBER_PREF_KEY, JSON.stringify(safePrefs));
    } else {
      localStorage.removeItem(REMEMBER_PREF_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function safeFetch(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  const signal = options.signal || controller.signal;
  try {
    const res = await fetch(url, { credentials: 'same-origin', ...options, signal });
    clearTimeout(timeoutId);
    return res;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      throw new Error('Request timed out while contacting MRT Gold server. Please try again.');
    }
    throw new Error('Unable to reach MRT Gold server. Please check your network connection and try again.');
  }
}

async function handleResponse(res, { skipUnauthorizedCallback = false } = {}) {
  if (!res.ok) {
    let errorMsg = `Server error (${res.status})`;
    try {
      const data = await res.json();
      errorMsg = data.error || errorMsg;
    } catch {
      // ignore non-JSON body
    }

    if (res.status === 401 && !skipUnauthorizedCallback) {
      clearStoredToken();
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler(errorMsg);
      }
    }

    throw new Error(errorMsg);
  }
  return res.json();
}

function authFetch(url, options = {}, config = {}) {
  const token = getStoredToken();
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return safeFetch(url, { ...options, headers }).then((res) => handleResponse(res, config));
}

export const api = {
  // Auth token & Remember Me helpers
  getStoredToken,
  setStoredToken,
  clearStoredToken,
  getTokenExpirationMs,
  getRememberedLoginPrefs,
  saveRememberedLoginPrefs,
  setUnauthorizedHandler: (fn) => {
    unauthorizedHandler = fn;
  },

  // Generic HTTP helpers for modular views
  get: async (url, config = {}) => {
    const qs = config?.params
      ? '?' + new URLSearchParams(Object.entries(config.params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString()
      : '';
    const res = await safeFetch(`${BASE_URL}${url}${qs === '?' ? '' : qs}`, { cache: 'no-store' });
    const data = await handleResponse(res);
    return { data };
  },
  post: async (url, body = {}) => {
    const res = await safeFetch(`${BASE_URL}${url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await handleResponse(res);
    return { data };
  },
  put: async (url, body = {}) => {
    const res = await safeFetch(`${BASE_URL}${url}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await handleResponse(res);
    return { data };
  },
  delete: async (url) => {
    const res = await safeFetch(`${BASE_URL}${url}`, { method: 'DELETE' });
    const data = await handleResponse(res);
    return { data };
  },

  // Dynamic Active Branches (reuses existing Locations Master API, active only)
  getActiveBranches: () =>
    safeFetch(`${BASE_URL}/masters/locations?activeOnly=true`, { cache: 'no-store' }).then((res) =>
      handleResponse(res, { skipUnauthorizedCallback: true })
    ),

  // Authentication endpoints
  login: async ({ identifier, username, password, branchId, rememberMe = false }) => {
    const userIdentifier = (username || identifier || '').trim();
    const data = await safeFetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: userIdentifier, identifier: userIdentifier, password, branchId, rememberMe })
    }).then((res) => handleResponse(res, { skipUnauthorizedCallback: true }));

    if (data?.token) {
      setStoredToken(data.token, Boolean(rememberMe));
    }
    if (rememberMe) {
      saveRememberedLoginPrefs({ identifier: userIdentifier, branchId: String(branchId) });
    } else {
      saveRememberedLoginPrefs(null);
    }
    return data;
  },

  getCurrentUser: () =>
    authFetch(`${BASE_URL}/auth/me`, { cache: 'no-store' }, { skipUnauthorizedCallback: true }),

  logout: async () => {
    try {
      await authFetch(`${BASE_URL}/auth/logout`, { method: 'POST' }, { skipUnauthorizedCallback: true });
    } catch {
      // Proceed with local cleanup even if server session already expired
    } finally {
      clearStoredToken();
    }
  },

  requestPasswordReset: (payload) =>
    safeFetch(`${BASE_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then((res) => handleResponse(res, { skipUnauthorizedCallback: true })),

  // Stats (supports company_id filter & live offline calculation parity)
  getStats: async (companyId = 'all') => {
    const q = companyId && companyId !== 'all' ? `?company_id=${encodeURIComponent(companyId)}` : '';
    try {
      const data = await authFetch(`${BASE_URL}/stats${q}`, { cache: 'no-store' });
      await localDb.setCachedData('stats', data, companyId);
      return data;
    } catch (err) {
      const cached = await localDb.getCachedData('stats', companyId);
      const allPledges = (await localDb.getCachedData('pledges', 'all')) || [];
      const allReps = (await localDb.getCachedData('repayments', 'all')) || [];
      const allCustomers = (await localDb.getCachedData('customers', 'all')) || [];
      const allAccounts = (await localDb.getCachedData('accounts', 'all')) || null;

      if (allPledges.length === 0 && !cached) throw err;

      const cidNum = companyId && companyId !== 'all' ? Number(companyId) : null;
      const scopedPledges = cidNum ? allPledges.filter((p) => Number(p.company_id || 1) === cidNum) : allPledges;
      const validPledges = scopedPledges.filter((p) => p.status !== 'cancelled' && p.bill_status !== 'cancelled');
      const activeP = validPledges.filter((p) => p.status === 'active');
      const repledgedP = validPledges.filter((p) => p.status === 'repledged');
      const closedP = validPledges.filter((p) => p.status === 'closed');
      const openP = [...activeP, ...repledgedP];

      const scopedReps = (cidNum ? allReps.filter((r) => Number(r.company_id || 1) === cidNum) : allReps)
        .filter((r) => r.bill_status !== 'cancelled');
      const todayStr = new Date().toISOString().split('T')[0];
      const todayReps = scopedReps.filter((r) => String(r.payment_date || r.created_at || '').slice(0, 10) === todayStr);
      const todayPrin = todayReps.reduce((s, r) => s + Number(r.principal_paid || 0), 0);
      const todayInt = todayReps.reduce((s, r) => s + Number(r.interest_paid || 0), 0);

      let cashBalance = cached?.accounts?.cashBalance ?? 0;
      let bankBalance = cached?.accounts?.bankBalance ?? 0;
      if (allAccounts?.ledgers?.length) {
        const scopedLedgers = cidNum ? allAccounts.ledgers.filter((l) => Number(l.company_id || 1) === cidNum) : allAccounts.ledgers;
        cashBalance = Math.round(
          scopedLedgers
            .filter((l) => String(l.name || '').toLowerCase().includes('cash') || String(l.group || '').toLowerCase() === 'cash-in-hand')
            .reduce((s, l) => s + Number(l.current_balance || 0), 0)
        );
        bankBalance = Math.round(
          scopedLedgers
            .filter((l) => String(l.group || '').toLowerCase().includes('bank') || String(l.name || '').toLowerCase().includes('bank'))
            .reduce((s, l) => s + Number(l.current_balance || 0), 0)
        );
      }

      const today = new Date();
      const overdueCount = openP.filter((p) => p.due_date && new Date(p.due_date) < today).length;
      const auctionEligibleCount = openP.filter((p) => {
        if (!p.due_date) return false;
        return Math.floor((today - new Date(p.due_date)) / 86400000) > 90;
      }).length;

      return {
        ...(cached || {}),
        portfolio: {
          ...(cached?.portfolio || {}),
          totalCustomers: allCustomers.length || cached?.portfolio?.totalCustomers || 0,
          activePledgesCount: activeP.length,
          repledgedPledgesCount: repledgedP.length,
          closedPledgesCount: closedP.length,
          totalDisbursed: validPledges.reduce((s, p) => s + Number(p.loan_amount || 0), 0),
          activePrincipalOutstanding: openP.reduce((s, p) => s + Number(p.current_principal_balance ?? p.loan_amount ?? 0), 0),
          totalGoldGramsInVault: activeP.reduce((s, p) => s + Number(p.net_weight || 0), 0),
          totalGoldGramsInBanks: repledgedP.reduce((s, p) => s + Number(p.net_weight || 0), 0),
          totalGoldAllGrams: openP.reduce((s, p) => s + Number(p.net_weight || 0), 0)
        },
        collections: {
          ...(cached?.collections || {}),
          todayPrincipalCollected: todayPrin,
          todayInterestCollected: todayInt,
          todayTotalCollected: todayPrin + todayInt,
          totalPrincipalCollected: scopedReps.reduce((s, r) => s + Number(r.principal_paid || 0), 0),
          totalInterestCollected: scopedReps.reduce((s, r) => s + Number(r.interest_paid || 0), 0)
        },
        accounts: {
          ...(cached?.accounts || {}),
          cashBalance,
          bankBalance
        },
        alerts: {
          ...(cached?.alerts || {}),
          overdueCount,
          auctionEligibleCount
        },
        offlineComputed: true
      };
    }
  },

  // Gold Rates
  getGoldRates: async () => {
    try {
      const data = await authFetch(`${BASE_URL}/pledges/gold-rates`);
      await localDb.setCachedData('gold_rates', data, 'all');
      return data;
    } catch (err) {
      const cached = await localDb.getCachedData('gold_rates', 'all');
      if (cached) return cached;
      throw err;
    }
  },
  updateGoldRates: (rates) => authFetch(`${BASE_URL}/pledges/gold-rates`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(rates)
  }),

  // Customers (supports offline search & local caching)
  getCustomers: async (search = '') => {
    try {
      const data = await authFetch(`${BASE_URL}/customers?search=${encodeURIComponent(search)}`);
      if (Array.isArray(data)) {
        await localDb.setCachedData('customers', data, 'all');
      }
      return data;
    } catch (err) {
      const cached = (await localDb.getCachedData('customers', 'all')) || [];
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return cached.filter(
          (c) =>
            c.full_name?.toLowerCase().includes(q) ||
            c.customer_code?.toLowerCase().includes(q) ||
            c.phone?.includes(q)
        );
      }
      return cached;
    }
  },
  getCustomerById: (id) => authFetch(`${BASE_URL}/customers/${id}`),
  createCustomer: async (data) => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('Offline');
      }
      return await authFetch(`${BASE_URL}/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch (err) {
      // Offline fallback: save to outbox and local cache
      const branchId = data.branch_id || 1;
      const offlineId = Date.now();
      const offlineCust = {
        id: offlineId,
        customer_code: `CUST-BR${branchId}-${offlineId.toString().slice(-4)}`,
        ...data,
        is_active: 1,
        offline: true,
        created_at: new Date().toISOString()
      };
      await syncEngine.enqueueAction('CREATE_CUSTOMER', data, branchId);
      const cached = (await localDb.getCachedData('customers', 'all')) || [];
      cached.unshift(offlineCust);
      await localDb.setCachedData('customers', cached, 'all');
      return { message: 'Customer created successfully (saved locally)', customer: offlineCust };
    }
  },
  updateCustomer: (id, data) => authFetch(`${BASE_URL}/customers/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteCustomer: (id) => authFetch(`${BASE_URL}/customers/${id}`, {
    method: 'DELETE'
  }),

  // Schemes
  getSchemes: async () => {
    try {
      const data = await authFetch(`${BASE_URL}/schemes`);
      if (Array.isArray(data)) {
        await localDb.setCachedData('schemes', data, 'all');
      }
      return data;
    } catch (err) {
      const cached = await localDb.getCachedData('schemes', 'all');
      if (cached) return cached;
      throw err;
    }
  },
  createScheme: (data) => authFetch(`${BASE_URL}/schemes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateScheme: (id, data) => authFetch(`${BASE_URL}/schemes/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteScheme: (id) => authFetch(`${BASE_URL}/schemes/${id}`, {
    method: 'DELETE'
  }),
  simulateInterest: (data) => authFetch(`${BASE_URL}/schemes/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),

  // Pledges (supports company_id filter & offline caching)
  getPledges: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
    );
    const query = new URLSearchParams(cleanParams).toString();
    try {
      const data = await authFetch(`${BASE_URL}/pledges${query ? `?${query}` : ''}`, { cache: 'no-store' });
      if (Array.isArray(data)) {
        await localDb.setCachedData('pledges', data, cleanParams.company_id || 'all');
      }
      return data;
    } catch (err) {
      const exact = await localDb.getCachedData('pledges', cleanParams.company_id || 'all');
      if (Array.isArray(exact) && exact.length > 0) return exact;
      const all = (await localDb.getCachedData('pledges', 'all')) || [];
      return cleanParams.company_id
        ? all.filter((p) => Number(p.company_id || 1) === Number(cleanParams.company_id))
        : all;
    }
  },
  getPledgeById: (id) => authFetch(`${BASE_URL}/pledges/${id}`),
  createPledge: async (data) => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('Offline');
      }
      return await authFetch(`${BASE_URL}/pledges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch (err) {
      // Offline fallback: save to local outbox and local cache
      const branchId = data.location_id || 1;
      const offlineId = Date.now();
      const offlinePacketNo = `PKT-B${branchId}-OFF-${offlineId.toString().slice(-6)}`;
      const principal = Number(data.loan_amount || data.principal_amount || 0);
      const docFee = Number(data.doc_fee || data.doc_charges || 50);
      const appraisalFee = Number(data.appraisal_fee || 0);

      const offlinePledge = {
        id: offlineId,
        pledge_no: offlinePacketNo,
        customer_id: data.customer_id || 1,
        customer_name: data.customer_name || 'Customer',
        customer_phone: data.customer_phone || '',
        location_id: Number(branchId),
        company_id: Number(data.company_id || 1),
        loan_amount: principal,
        current_principal_balance: principal,
        disbursement_date: data.loan_date || new Date().toISOString().slice(0, 10),
        due_date: data.due_date || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
        purity_karat: data.purity_karat || '22K',
        gross_weight: Number(data.gross_weight || 0),
        net_weight: Number(data.net_weight || 0),
        interest_rate_monthly: Number(data.interest_rate_monthly || 2.0),
        doc_charges: docFee,
        appraisal_fee: appraisalFee,
        net_disbursed_amount: principal - docFee - appraisalFee,
        packet_barcode: offlinePacketNo,
        status: 'active',
        items: data.items || [],
        offline: true,
        created_at: new Date().toISOString()
      };

      await syncEngine.enqueueAction('CREATE_PLEDGE', { ...data, pledge_no: offlinePacketNo }, branchId);
      const cached = (await localDb.getCachedData('pledges', 'all')) || [];
      cached.unshift(offlinePledge);
      await localDb.setCachedData('pledges', cached, 'all');
      await syncOfflineAccountsLedgerAndVoucher({
        companyId: offlinePledge.company_id,
        date: offlinePledge.disbursement_date,
        type: 'Payment',
        amount: offlinePledge.net_disbursed_amount,
        principalDelta: principal,
        paymentMode: data.payment_mode || 'cash',
        refNo: offlinePacketNo,
        party: offlinePledge.customer_name,
        narration: `Offline Disbursement ${offlinePacketNo} (${offlinePledge.customer_name})`,
        isDisbursement: true
      });
      return { message: 'Loan created successfully (saved locally)', pledge: offlinePledge };
    }
  },
  updatePledge: (id, data) => authFetch(`${BASE_URL}/pledges/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  renewPledge: (id, data) => authFetch(`${BASE_URL}/pledges/${id}/renew`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  submitPledgeAudit: (id, data) => authFetch(`${BASE_URL}/pledges/${id}/audit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deletePledge: (id) => authFetch(`${BASE_URL}/pledges/${id}`, {
    method: 'DELETE'
  }),

  // Aadhaar e-KYC & CIBIL Verification Proxies
  verifyAadhaarKyc: (data) => authFetch(`${BASE_URL}/verify/aadhaar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  checkCibilScore: (data) => authFetch(`${BASE_URL}/verify/cibil`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),

  // Repledges (supports company_id filter & offline caching)
  getRepledges: async (companyId = 'all') => {
    const q = companyId && companyId !== 'all' ? `?company_id=${encodeURIComponent(companyId)}` : '';
    try {
      const data = await authFetch(`${BASE_URL}/repledges${q}`, { cache: 'no-store' });
      await localDb.setCachedData('repledges', data, companyId);
      return data;
    } catch (err) {
      const cached = await localDb.getCachedData('repledges', companyId);
      if (cached) return cached;
      throw err;
    }
  },
  getPartnerBanks: () => authFetch(`${BASE_URL}/repledges/banks`),
  createRepledge: async (data) => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('Offline');
      }
      return await authFetch(`${BASE_URL}/repledges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch (err) {
      const branchId = data.branch_id || 1;
      const offlineId = Date.now();
      const offlineRpl = {
        id: offlineId,
        repledge_no: `RPL-B${branchId}-OFF-${offlineId.toString().slice(-4)}`,
        pledge_id: Number(data.pledge_id || 1),
        pledge_no: data.pledge_no || '',
        bank_name: data.bank_name || 'Bank',
        bank_loan_amount: Number(data.bank_loan_amount || 0),
        status: 'active',
        offline: true,
        created_at: new Date().toISOString()
      };
      await syncEngine.enqueueAction('CREATE_REPLEDGE', data, branchId);
      return { message: 'Repledge recorded (saved locally)', repledge: offlineRpl };
    }
  },
  updateRepledge: (id, data) => authFetch(`${BASE_URL}/repledges/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteRepledge: (id) => authFetch(`${BASE_URL}/repledges/${id}`, {
    method: 'DELETE'
  }),
  releaseRepledge: async (id, data) => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('Offline');
      }
      return await authFetch(`${BASE_URL}/repledges/${id}/release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch (err) {
      const branchId = data.branch_id || 1;
      await syncEngine.enqueueAction('RELEASE_REPLEDGE', { id, ...data }, branchId);
      return { message: 'Repledge release recorded (saved locally)', repledge: { id, status: 'released' } };
    }
  },
  payRepledge: (id, data) => authFetch(`${BASE_URL}/repledges/${id}/payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  calculateRepledgeQuote: (id, data) => authFetch(`${BASE_URL}/repledges/${id}/calculate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data || {})
  }),

  // Repayments & Settlement (Online with exact Offline Calculation Parity)
  calculateRepaymentQuote: async (data) => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('Offline');
      }
      return await authFetch(`${BASE_URL}/repayments/calculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch {
      const todayIso = new Date().toISOString().split('T')[0];
      const effectiveDateStr = String(data?.payment_date || data?.as_of_date || data?.calculation_date || todayIso).trim();
      const cachedPledges = (await localDb.getCachedData('pledges', 'all')) || [];
      const cachedSchemes = (await localDb.getCachedData('schemes', 'all')) || [];
      const cachedReps = (await localDb.getCachedData('repayments', 'all')) || [];

      const pledge = cachedPledges.find((p) => Number(p.id) === Number(data?.pledge_id) || (data?.pledge_no && p.pledge_no === data.pledge_no));
      if (!pledge) throw new Error('Offline pledge data unavailable');

      const scheme = cachedSchemes.find((s) => Number(s.id) === Number(pledge.scheme_id)) || cachedSchemes[0] || {};
      const loanDateStr = pledge.loan_date || pledge.disbursement_date || todayIso;
      const pastInterestPaid = cachedReps
        .filter((r) => (Number(r.pledge_id) === Number(pledge.id) || r.pledge_no === pledge.pledge_no) && r.bill_status !== 'cancelled')
        .reduce((s, r) => s + Number(r.interest_paid || 0), 0);
      const principal = Number(pledge.current_principal_balance ?? pledge.loan_amount ?? 0);

      const resetDateStr = pledge.interest_reset_date || pledge.last_interest_paid_until || null;
      const isResetActive = Boolean(resetDateStr && resetDateStr >= loanDateStr);
      const effectiveStartDate = isResetActive ? resetDateStr : loanDateStr;
      const effectivePastInt = isResetActive
        ? activeReps
            .filter((r) =>
              pledge.interest_reset_at && r.created_at
                ? r.created_at > pledge.interest_reset_at
                : String(r.payment_date || '') > resetDateStr
            )
            .reduce((s, r) => s + Number(r.interest_paid || 0), 0)
        : pastInterestPaid;

      const calc = calculatePledgeInterest({
        principal,
        loanDate: effectiveStartDate,
        paymentDate: effectiveDateStr,
        pledgeMonthlyRate: pledge.interest_rate_monthly,
        scheme,
        interestMethod: isResetActive ? 'post' : (pledge.interest_method || 'post'),
        advanceInterestDeducted: isResetActive ? 0 : Number(pledge.advance_interest_deducted || 0),
        pastInterestPaid: effectivePastInt
      });

      const dueDate = new Date(pledge.due_date || loanDateStr);
      const calcDate = new Date(effectiveDateStr);
      const isOverdue = Date.UTC(calcDate.getFullYear(), calcDate.getMonth(), calcDate.getDate()) >
        Date.UTC(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
      const overdueDays = isOverdue
        ? Math.floor((Date.UTC(calcDate.getFullYear(), calcDate.getMonth(), calcDate.getDate()) - Date.UTC(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate())) / 86400000)
        : 0;
      const penalty = overdueDays > 0
        ? Math.round(principal * ((Number(scheme?.overdue_penalty_rate || 2) / 100) / 30) * overdueDays)
        : 0;

      const emiSchedule = Array.isArray(pledge.emi_schedule) ? pledge.emi_schedule : [];
      const nextPendingEmi = emiSchedule.find((row) => row.status !== 'paid') || null;

      return {
        pledge_id: pledge.id,
        pledge_no: pledge.pledge_no,
        customer_name: pledge.customer_name,
        customer_phone: pledge.customer_phone,
        loan_date: loanDateStr,
        disbursement_date: pledge.disbursement_date || loanDateStr,
        current_date: todayIso,
        calculation_date: effectiveDateStr,
        payment_date: effectiveDateStr,
        due_date: pledge.due_date,
        total_days: calc.totalDays,
        days_elapsed: calc.totalDays,
        is_overdue: isOverdue,
        overdue_days: overdueDays,
        current_principal: principal,
        accrued_interest: calc.calculatedInterest,
        calculated_interest: calc.calculatedInterest,
        pre_finish_interest: calc.preFinishInterest,
        post_finish_interest: calc.postFinishInterest,
        post_finish_applied: calc.postFinishApplied,
        finish_month: calc.finishMonth,
        after_int_pct: calc.afterIntPct,
        effective_monthly_rate: calc.effectiveMonthlyRate,
        penalty_amount: penalty,
        total_payoff_amount: principal + calc.calculatedInterest + penalty,
        calculation_notes: calc.notes,
        monthly_rate: pledge.interest_rate_monthly,
        scheme_name: scheme?.scheme_name || 'Standard Monthly',
        vault_status: pledge.status,
        interest_method: pledge.interest_method === 'pre' ? 'pre' : 'post',
        advance_interest_deducted: Number(pledge.advance_interest_deducted || 0),
        loan_repayment_type: pledge.loan_repayment_type === 'emi' ? 'emi' : 'interest',
        emi_amount: Number(pledge.emi_amount || 0),
        emi_tenure_months: Number(pledge.emi_tenure_months || 0),
        emi_schedule: emiSchedule,
        next_pending_emi: nextPendingEmi,
        offline: true
      };
    }
  },
  createRepayment: async (data) => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('Offline');
      }
      return await authFetch(`${BASE_URL}/repayments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch (err) {
      const branchId = data.branch_id || data.location_id || 1;
      const offlineId = Date.now();
      const receiptNo = `RCP-B${branchId}-OFF-${offlineId.toString().slice(-6)}`;
      const prinPaid = Number(data.principal_paid || 0);
      const intPaid = Number(data.interest_paid || 0);
      const penPaid = Number(data.penalty_paid || 0);
      const discPaid = Number(data.discount_amount || 0);
      const totalPaid = Number(data.total_paid || (prinPaid + intPaid + penPaid - discPaid));

      const offlineRep = {
        id: offlineId,
        receipt_no: receiptNo,
        voucher_no: receiptNo,
        pledge_id: data.pledge_id,
        pledge_no: data.pledge_no || '',
        customer_name: data.customer_name || 'Customer',
        payment_date: data.payment_date || new Date().toISOString().slice(0, 10),
        payment_type: data.payment_type || 'interest_only',
        payment_mode: data.payment_mode || 'cash',
        transaction_ref: data.transaction_ref || '',
        principal_paid: prinPaid,
        interest_paid: intPaid,
        penalty_paid: penPaid,
        discount_amount: discPaid,
        total_paid: totalPaid,
        remaining_principal: Number(data.remaining_principal || 0),
        packet_released_from_vault: Boolean(data.release_packet),
        release_signature_url: data.release_signature_url || '',
        remarks: data.remarks || '',
        offline: true,
        created_at: new Date().toISOString()
      };

      await syncEngine.enqueueAction('COLLECT_PAYMENT', { ...data, receipt_no: receiptNo }, branchId);

      // Also update cached pledges, repayments, and offline Accounts ledgers & vouchers
      try {
        const cachedPledges = (await localDb.getCachedData('pledges', 'all')) || [];
        const targetP = cachedPledges.find((p) => Number(p.id) === Number(data.pledge_id));
        if (targetP) {
          targetP.current_principal_balance = Math.max(0, Number(targetP.current_principal_balance || targetP.loan_amount || 0) - prinPaid);
          targetP.accrued_interest = Math.max(0, Number(targetP.accrued_interest || 0) - intPaid);
          if ((targetP.current_principal_balance === 0 && data.release_packet) || data.payment_type === 'full_settlement') {
            targetP.status = 'closed';
            targetP.accrued_interest = 0;
          }
          targetP.total_outstanding = Number(targetP.current_principal_balance || 0) + Number(targetP.accrued_interest || 0);
          offlineRep.remaining_principal = targetP.current_principal_balance;
          offlineRep.pledge_no = offlineRep.pledge_no || targetP.pledge_no;
          offlineRep.customer_name = offlineRep.customer_name || targetP.customer_name;
          await localDb.setCachedData('pledges', cachedPledges, 'all');
        }
        const cachedReps = (await localDb.getCachedData('repayments', 'all')) || [];
        cachedReps.unshift({ ...offlineRep, company_id: Number(data.company_id || targetP?.company_id || 1) });
        await localDb.setCachedData('repayments', cachedReps, 'all');
        await syncOfflineAccountsLedgerAndVoucher({
          companyId: Number(data.company_id || targetP?.company_id || 1),
          date: offlineRep.payment_date,
          type: 'Receipt',
          amount: totalPaid,
          principalDelta: prinPaid,
          interestDelta: intPaid + penPaid,
          paymentMode: data.payment_mode || 'cash',
          refNo: receiptNo,
          party: offlineRep.customer_name,
          narration: `Offline Repayment ${receiptNo} (${offlineRep.pledge_no})`,
          isDisbursement: false
        });
      } catch { }

      return {
        message: 'Payment recorded (saved locally)',
        repayment: offlineRep,
        receipt: offlineRep
      };
    }
  },
  recordRepayment: async (data) => {
    return api.createRepayment(data);
  },
  getRepayments: async (companyId = 'all') => {
    const q = companyId && companyId !== 'all' ? `?company_id=${encodeURIComponent(companyId)}` : '';
    try {
      const data = await authFetch(`${BASE_URL}/repayments${q}`, { cache: 'no-store' });
      if (Array.isArray(data)) {
        await localDb.setCachedData('repayments', data, companyId);
      }
      return data;
    } catch {
      const exact = await localDb.getCachedData('repayments', companyId);
      if (Array.isArray(exact) && exact.length > 0) return exact;
      const all = (await localDb.getCachedData('repayments', 'all')) || [];
      return companyId && companyId !== 'all'
        ? all.filter((r) => Number(r.company_id || 1) === Number(companyId))
        : all;
    }
  },
  getBillsReport: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
    );
    const query = new URLSearchParams(cleanParams).toString();
    try {
      const data = await authFetch(`${BASE_URL}/repayments/bills${query ? `?${query}` : ''}`, { cache: 'no-store' });
      await localDb.setCachedData('bills_report', data, cleanParams.company_id || 'all');
      return data;
    } catch {
      const cached = await localDb.getCachedData('bills_report', cleanParams.company_id || 'all');
      if (cached) return cached;
      const cachedReps = (await localDb.getCachedData('repayments', 'all')) || [];
      const bills = cachedReps.map((r) => ({
        bill_uid: `repayment-${r.id}`,
        source_type: 'repayment',
        source_id: r.id,
        billing_category: 'pledge',
        flow_direction: 'inflow',
        company_id: Number(r.company_id || 1),
        company_name: r.company_name || 'MRT Gold Gold Finance',
        bill_no: r.receipt_no,
        bill_type: r.payment_type === 'full_settlement' ? 'closure_bill' : 'collection_receipt',
        bill_type_label: r.payment_type === 'part_release' ? 'Part-Release Receipt' : (r.payment_type || 'Payment Receipt'),
        bill_date: r.payment_date || String(r.created_at || '').slice(0, 10),
        customer_name: r.customer_name || 'Customer',
        pledge_id: r.pledge_id,
        pledge_no: r.pledge_no || '-',
        principal_amount: Number(r.principal_paid || 0),
        interest_amount: Number(r.interest_paid || 0),
        penalty_amount: Number(r.penalty_paid || 0),
        discount_amount: Number(r.discount_amount || 0),
        total_amount: Number(r.total_paid || 0),
        payment_mode: r.payment_mode || 'cash',
        bill_status: r.bill_status || 'active',
        offline: true
      }));
      return { bills, offline: true };
    }
  },
  editRepaymentBill: (id, data) => authFetch(`${BASE_URL}/repayments/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  cancelRepaymentBill: (id, data) => authFetch(`${BASE_URL}/repayments/${id}/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  editPledgeBill: (id, data) => authFetch(`${BASE_URL}/pledges/${id}/bill`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  cancelPledgeBill: (id, data) => authFetch(`${BASE_URL}/pledges/${id}/cancel-bill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),

  // Masters - Branch Master (with offline cache fallback)
  getLocations: async () => {
    try {
      const data = await authFetch(`${BASE_URL}/masters/locations`);
      if (Array.isArray(data)) await localDb.setCachedData('locations', data, 'all');
      return data;
    } catch {
      return (await localDb.getCachedData('locations', 'all')) || [];
    }
  },
  createLocation: (data) => authFetch(`${BASE_URL}/masters/locations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateLocation: (id, data) => authFetch(`${BASE_URL}/masters/locations/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteLocation: (id) => authFetch(`${BASE_URL}/masters/locations/${id}`, {
    method: 'DELETE'
  }),

  // Branch Master Aliases
  getBranches: () => authFetch(`${BASE_URL}/masters/branches`),
  createBranch: (data) => authFetch(`${BASE_URL}/masters/branches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateBranch: (id, data) => authFetch(`${BASE_URL}/masters/branches/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteBranch: (id) => authFetch(`${BASE_URL}/masters/branches/${id}`, {
    method: 'DELETE'
  }),

  // Masters - Cascading Locations Master (State -> District -> City -> Taluk)
  getGeoLocations: () => authFetch(`${BASE_URL}/masters/geo-locations`),
  createGeoLocation: (entity, data) => authFetch(`${BASE_URL}/masters/geo-locations/${entity}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateGeoLocation: (entity, id, data) => authFetch(`${BASE_URL}/masters/geo-locations/${entity}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteGeoLocation: (entity, id) => authFetch(`${BASE_URL}/masters/geo-locations/${entity}/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  }),

  getAssociates: async () => {
    try {
      const data = await authFetch(`${BASE_URL}/masters/associates`);
      if (Array.isArray(data)) await localDb.setCachedData('associates', data, 'all');
      return data;
    } catch {
      return (await localDb.getCachedData('associates', 'all')) || [];
    }
  },
  createAssociate: (data) => authFetch(`${BASE_URL}/masters/associates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateAssociate: (id, data) => authFetch(`${BASE_URL}/masters/associates/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteAssociate: (id) => authFetch(`${BASE_URL}/masters/associates/${id}`, {
    method: 'DELETE'
  }),

  getJewels: async () => {
    try {
      const data = await authFetch(`${BASE_URL}/masters/jewels`);
      if (Array.isArray(data)) await localDb.setCachedData('jewels', data, 'all');
      return data;
    } catch {
      return (await localDb.getCachedData('jewels', 'all')) || [];
    }
  },
  createJewel: (data) => authFetch(`${BASE_URL}/masters/jewels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateJewel: (id, data) => authFetch(`${BASE_URL}/masters/jewels/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteJewel: (id) => authFetch(`${BASE_URL}/masters/jewels/${id}`, {
    method: 'DELETE'
  }),

  uploadJewelPhoto: (formData) => authFetch(`${BASE_URL}/pledges/upload-photo`, {
    method: 'POST',
    body: formData
  }),

  uploadCustomerPhoto: (formData) => authFetch(`${BASE_URL}/pledges/upload-photo`, {
    method: 'POST',
    body: formData
  }),

  // Staff Management (RBAC, Login Window, Branch & Screen Access)
  getStaff: () => authFetch(`${BASE_URL}/staff`, { cache: 'no-store' }),
  createStaff: (data) => authFetch(`${BASE_URL}/staff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateStaff: (id, data) => authFetch(`${BASE_URL}/staff/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteStaff: (id) => authFetch(`${BASE_URL}/staff/${id}`, {
    method: 'DELETE'
  }),

  // System Settings, Multi-Company Profiles, Cloud Telephony & Backup
  getSettings: async () => {
    try {
      const data = await authFetch(`${BASE_URL}/settings`, { cache: 'no-store' });
      if (data) await localDb.setCachedData('settings', data, 'all');
      return data;
    } catch {
      return (await localDb.getCachedData('settings', 'all')) || null;
    }
  },
  updateSettings: (data) => authFetch(`${BASE_URL}/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  getCompanies: () => authFetch(`${BASE_URL}/settings/companies`, { cache: 'no-store' }),
  createCompany: (data) => authFetch(`${BASE_URL}/settings/companies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateCompany: (id, data) => authFetch(`${BASE_URL}/settings/companies/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteCompany: (id) => authFetch(`${BASE_URL}/settings/companies/${id}`, {
    method: 'DELETE'
  }),
  updateTelephonySettings: (data) => authFetch(`${BASE_URL}/settings/telephony`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  downloadBackup: () => authFetch(`${BASE_URL}/settings/backup`, { cache: 'no-store' }),

  // Accounts (Persistent Chart of Accounts Ledgers & Vouchers — supports company_id & offline cache)
  getAccounts: async (companyId = 'all') => {
    const q = companyId && companyId !== 'all' ? `?company_id=${encodeURIComponent(companyId)}` : '';
    try {
      const data = await authFetch(`${BASE_URL}/accounts${q}`, { cache: 'no-store' });
      if (data) await localDb.setCachedData('accounts', data, companyId);
      return data;
    } catch {
      const exact = await localDb.getCachedData('accounts', companyId);
      if (exact) return exact;
      const all = (await localDb.getCachedData('accounts', 'all')) || { ledgers: [], vouchers: [] };
      if (!companyId || companyId === 'all') return all;
      const cid = Number(companyId);
      return {
        ledgers: (all.ledgers || []).filter((l) => Number(l.company_id || 1) === cid),
        vouchers: (all.vouchers || []).filter((v) => Number(v.company_id || 1) === cid)
      };
    }
  },
  createLedger: (data) => authFetch(`${BASE_URL}/accounts/ledgers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateLedger: (id, data) => authFetch(`${BASE_URL}/accounts/ledgers/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteLedger: (id) => authFetch(`${BASE_URL}/accounts/ledgers/${id}`, {
    method: 'DELETE'
  }),
  createVoucher: (data) => authFetch(`${BASE_URL}/accounts/vouchers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateVoucher: (id, data) => authFetch(`${BASE_URL}/accounts/vouchers/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  deleteVoucher: (id) => authFetch(`${BASE_URL}/accounts/vouchers/${id}`, {
    method: 'DELETE'
  }),

  // Vault Locker & Physical Audit Checklist
  getVaultAudit: () => authFetch(`${BASE_URL}/operations/vault`, { cache: 'no-store' }),
  createVaultLocker: (data) => authFetch(`${BASE_URL}/operations/vault/lockers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  assignPacketLocker: (data) => authFetch(`${BASE_URL}/operations/vault/assign`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  toggleVaultAuditPacket: (data) => authFetch(`${BASE_URL}/operations/vault/audit/toggle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  completeVaultAudit: (data) => authFetch(`${BASE_URL}/operations/vault/audit/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  resetVaultAudit: () => authFetch(`${BASE_URL}/operations/vault/audit/reset`, {
    method: 'POST'
  }),

  // Auction Workflow
  getAuctions: (minDays = 1) => authFetch(`${BASE_URL}/operations/auctions?minDays=${encodeURIComponent(minDays)}`, { cache: 'no-store' }),
  logAuctionNotice: (data) => authFetch(`${BASE_URL}/operations/auctions/notice`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  settleAuction: (data) => authFetch(`${BASE_URL}/operations/auctions/settle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),

  // Day-End Closing & Cash Tally
  getDayClose: (date = '') =>
    authFetch(`${BASE_URL}/operations/day-close${date ? `?date=${encodeURIComponent(date)}` : ''}`, { cache: 'no-store' }),
  saveDayClose: (data) => authFetch(`${BASE_URL}/operations/day-close`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  unlockDayClose: (id) => authFetch(`${BASE_URL}/operations/day-close/${id}/unlock`, {
    method: 'POST'
  }),

  // Part-Release of Jewels, Loan Top-Up & Margin Call Adjustment
  partReleasePledge: async (id, data) => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('Offline');
      }
      return await authFetch(`${BASE_URL}/pledges/${id}/part-release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch (err) {
      const branchId = data.branch_id || 1;
      const offlineId = Date.now();
      const receiptNo = `RCP-PR-B${branchId}-OFF-${offlineId.toString().slice(-6)}`;
      const prinPaid = Number(data.principal_paid || 0);
      const intPaid = Number(data.interest_paid || 0);
      const totalPaid = prinPaid + intPaid;

      // Update cached pledges
      let updatedPledge = null;
      let releasedItems = [];
      let remNet = 0;
      let releasedNet = 0;

      try {
        const cachedPledges = (await localDb.getCachedData('pledges', 'all')) || [];
        const pledge = cachedPledges.find((p) => Number(p.id) === Number(id));
        if (pledge) {
          const itemIds = (data.item_ids || []).map(Number);
          let remGross = 0;
          let remStone = 0;
          const remainingItemsList = [];
          if (Array.isArray(pledge.items)) {
            pledge.items.forEach((it, idx) => {
              const itemId = Number(it.id ?? idx + 1);
              it.id = itemId;
              if (itemIds.includes(itemId)) {
                it.status = 'released';
                it.released_at = new Date().toISOString();
                releasedNet += Number(it.net_weight || 0);
                releasedItems.push({ ...it });
              } else if (it.status !== 'released') {
                remGross += Number(it.gross_weight || 0);
                remStone += Number(it.stone_weight || 0);
                remNet += Number(it.net_weight || 0);
                remainingItemsList.push({ ...it });
              }
            });
          }
          const ratePerGram = Number(pledge.market_rate_per_gram || 7200);
          pledge.gross_weight = Number(remGross.toFixed(3));
          pledge.stone_weight = Number(remStone.toFixed(3));
          pledge.net_weight = Number(remNet.toFixed(3));
          pledge.market_valuation = Math.round(remNet * ratePerGram);
          pledge.max_eligible_loan = Math.round(pledge.market_valuation * (Number(pledge.ltv_percent || 75) / 100));
          pledge.current_principal_balance = Math.max(0, Number(pledge.current_principal_balance || pledge.loan_amount || 0) - prinPaid);
          pledge.accrued_interest = Math.max(0, Number(pledge.accrued_interest || 0) - intPaid);
          pledge.total_outstanding = pledge.current_principal_balance + pledge.accrued_interest;
          if (remainingItemsList.length > 0) {
            pledge.item_summary = remainingItemsList.map((it) => `${it.quantity || 1} ${it.item_type || it.item_description || 'Item'}`).join(', ');
          }
          updatedPledge = pledge;
          await localDb.setCachedData('pledges', cachedPledges, 'all');
        }
      } catch { }

      const receiptRecord = {
        receipt_no: receiptNo,
        voucher_no: receiptNo,
        company_id: Number(data.company_id || updatedPledge?.company_id || 1),
        pledge_id: Number(id),
        pledge_no: updatedPledge?.pledge_no || '',
        customer_name: updatedPledge?.customer_name || 'Borrower',
        customer_phone: updatedPledge?.customer_phone || '',
        payment_date: data.payment_date || new Date().toISOString().slice(0, 10),
        payment_type: 'part_release',
        payment_mode: data.payment_mode || 'cash',
        transaction_ref: data.transaction_ref || '',
        principal_paid: prinPaid,
        interest_paid: intPaid,
        total_paid: totalPaid,
        remaining_principal: updatedPledge?.current_principal_balance ?? 0,
        remaining_interest: updatedPledge?.accrued_interest ?? 0,
        released_items: releasedItems,
        releasedItems: releasedItems,
        released_net_weight: releasedNet,
        remaining_net_weight: remNet,
        gold_delivered_to: data.handed_over_to || updatedPledge?.customer_name || 'Borrower',
        release_signature_url: data.release_signature_url || '',
        isPartRelease: true,
        offline: true,
        created_at: new Date().toISOString()
      };

      try {
        const cachedReps = (await localDb.getCachedData('repayments', 'all')) || [];
        cachedReps.unshift(receiptRecord);
        await localDb.setCachedData('repayments', cachedReps, 'all');
        await syncOfflineAccountsLedgerAndVoucher({
          companyId: receiptRecord.company_id,
          date: receiptRecord.payment_date,
          type: 'Receipt',
          amount: totalPaid,
          principalDelta: prinPaid,
          interestDelta: intPaid,
          paymentMode: data.payment_mode || 'cash',
          refNo: receiptNo,
          party: receiptRecord.customer_name,
          narration: `Offline Part-Release ${receiptNo} (${receiptRecord.pledge_no})`,
          isDisbursement: false
        });
      } catch { }

      await syncEngine.enqueueAction('PART_RELEASE', { pledge_id: Number(id), ...data, receipt_no: receiptNo }, branchId);

      return {
        message: `Part-released ${releasedItems.length || data.item_ids?.length || 1} ornament(s) from ${updatedPledge?.pledge_no || 'packet'}. Saved locally.`,
        receipt: receiptRecord,
        pledge: updatedPledge || { id: Number(id), current_principal_balance: 0 }
      };
    }
  },
  topUpPledge: (id, data) => authFetch(`${BASE_URL}/pledges/${id}/topup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  marginAdjustPledge: (id, data) => authFetch(`${BASE_URL}/pledges/${id}/margin-adjustment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),

  // Public Customer Self-Service QR Status & UPI Payment (Unauthenticated)
  getPublicPledgeStatus: async (pledgeNo) => {
    const res = await fetch(`${BASE_URL}/public/pledge-status/${encodeURIComponent(pledgeNo)}`, {
      cache: 'no-store'
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
    return json;
  },
  submitPublicUpiPayment: async (pledgeNo, data) => {
    const res = await fetch(`${BASE_URL}/public/pledge-status/${encodeURIComponent(pledgeNo)}/upi-pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
    return json;
  },

  // Multi-Branch Inter-Branch Transfers & Consolidated Owner Dashboard
  getBranchTransfers: () => authFetch(`${BASE_URL}/operations/transfers`, { cache: 'no-store' }),
  createBranchTransfer: (data) => authFetch(`${BASE_URL}/operations/transfers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateBranchTransferStatus: (id, data) => authFetch(`${BASE_URL}/operations/transfers/${id}/status`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  getOwnerBranchOverview: () => authFetch(`${BASE_URL}/operations/owner-overview`, { cache: 'no-store' }),

  // Voice Call & Follow-up Process Module
  getVoiceCalls: (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
    );
    const query = new URLSearchParams(cleanParams).toString();
    return authFetch(`${BASE_URL}/operations/voice-calls${query ? `?${query}` : ''}`, { cache: 'no-store' });
  },
  initiateVoiceCall: (data) => authFetch(`${BASE_URL}/operations/voice-calls/initiate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  saveVoiceCallLog: (data) => authFetch(`${BASE_URL}/operations/voice-calls`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  updateVoiceCallLog: (id, data) => authFetch(`${BASE_URL}/operations/voice-calls/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),

  // Electronic Jewellery Weighing Scale
  getScaleLive: () => authFetch(`${BASE_URL}/scale/live`, { cache: 'no-store' }),
  simulateScaleWeight: (weight, isStable = true, scaleModel) => authFetch(`${BASE_URL}/scale/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ weight, is_stable: isStable, scale_model: scaleModel })
  }),
  tareScale: () => authFetch(`${BASE_URL}/scale/tare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  }),

  // Batch Data Imports (CSV / Excel) with hybrid offline sync
  batchImportPledges: async (records, companyId = 1, branchId = 1) => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('Offline');
      }
      return await authFetch(`${BASE_URL}/pledges/batch-import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records, company_id: companyId, branch_id: branchId })
      });
    } catch (err) {
      await syncEngine.enqueueAction('BATCH_IMPORT_PLEDGES', { records, company_id: companyId, branch_id: branchId }, branchId);
      return {
        success: true,
        offlineQueued: true,
        imported_count: records.length,
        message: `${records.length} records safely queued offline and will auto-sync.`
      };
    }
  },
  batchImportRepledges: async (records, companyId = 1, branchId = 1) => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('Offline');
      }
      return await authFetch(`${BASE_URL}/repledges/batch-import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records, company_id: companyId, branch_id: branchId })
      });
    } catch (err) {
      await syncEngine.enqueueAction('BATCH_IMPORT_REPLEDGES', { records, company_id: companyId, branch_id: branchId }, branchId);
      return {
        success: true,
        offlineQueued: true,
        imported_count: records.length,
        message: `${records.length} repledges safely queued offline and will auto-sync.`
      };
    }
  },

  // Staff Attendance, Salary Slips & Login History (with Offline Parity)
  getStaffAttendance: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
    );
    const query = new URLSearchParams(cleanParams).toString();
    const cacheKey = query || 'default';
    try {
      const data = await authFetch(`${BASE_URL}/staff/attendance${query ? `?${query}` : ''}`, { cache: 'no-store' });
      await localDb.setCachedData('staff_attendance', data, cacheKey).catch(() => {});
      return data;
    } catch (err) {
      const cached =
        (await localDb.getCachedData('staff_attendance', cacheKey)) ||
        (await localDb.getCachedData('staff_attendance', 'default'));
      if (cached) return { ...cached, offlineFallback: true };
      throw err;
    }
  },
  saveStaffAttendance: async (payload) => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) throw new Error('Offline');
      const res = await authFetch(`${BASE_URL}/staff/attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return res;
    } catch (err) {
      const msg = String(err.message || '');
      if (msg.includes('Status must be') || msg.includes('not found') || msg.includes('Permission denied')) throw err;
      const cleanDate = payload.date || new Date().toISOString().split('T')[0];
      const offlineRec = {
        id: `OFF-ATT-${Date.now()}`,
        staff_id: Number(payload.staff_id),
        date: cleanDate,
        month: cleanDate.slice(0, 7),
        status: payload.status || 'Present',
        check_in_time: payload.check_in_time || '',
        check_out_time: payload.check_out_time || '',
        work_hours: 0,
        source: 'manual',
        remarks: payload.remarks || 'Saved offline',
        offline: true
      };
      try {
        const cached = (await localDb.getCachedData('staff_attendance', 'default')) || { records: [], staff: [], summary: {} };
        const records = Array.isArray(cached.records) ? cached.records : [];
        const idx = records.findIndex((r) => Number(r.staff_id) === Number(offlineRec.staff_id) && r.date === cleanDate);
        if (idx >= 0) records[idx] = { ...records[idx], ...offlineRec };
        else records.unshift(offlineRec);
        await localDb.setCachedData('staff_attendance', { ...cached, records }, 'default');
      } catch {}
      await syncEngine.enqueueAction('MARK_ATTENDANCE', payload, payload.branch_id || 1);
      return { message: 'Attendance saved offline & queued for auto-sync.', record: offlineRec, offlineQueued: true };
    }
  },
  getSalarySlips: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
    );
    const query = new URLSearchParams(cleanParams).toString();
    const cacheKey = cleanParams.month || 'current';
    try {
      const data = await authFetch(`${BASE_URL}/staff/salary-slips${query ? `?${query}` : ''}`, { cache: 'no-store' });
      await localDb.setCachedData('salary_slips', data, cacheKey).catch(() => {});
      return data;
    } catch (err) {
      const cached =
        (await localDb.getCachedData('salary_slips', cacheKey)) ||
        (await localDb.getCachedData('salary_slips', 'current'));
      if (cached) return { ...cached, offlineFallback: true };
      throw err;
    }
  },
  generateSalarySlip: async (payload) => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) throw new Error('Offline');
      return await authFetch(`${BASE_URL}/staff/salary-slips`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (err) {
      const msg = String(err.message || '');
      if (msg.includes('not found') || msg.includes('Permission denied')) throw err;
      const month = payload.month || new Date().toISOString().slice(0, 7);
      const offlineSlip = {
        ...payload,
        id: `OFF-SLIP-${Date.now()}`,
        slip_no: `PAY-${month.replace('-', '')}-OFF`,
        month,
        status: payload.status || 'Generated',
        offline: true
      };
      try {
        const cached = (await localDb.getCachedData('salary_slips', month)) || { month, slips: [] };
        const slips = Array.isArray(cached.slips) ? cached.slips : [];
        const idx = slips.findIndex((s) => Number(s.staff_id) === Number(payload.staff_id));
        if (idx >= 0) slips[idx] = { ...slips[idx], ...offlineSlip };
        else slips.unshift(offlineSlip);
        await localDb.setCachedData('salary_slips', { month, slips }, month);
      } catch {}
      await syncEngine.enqueueAction('GENERATE_SALARY_SLIP', payload, payload.branch_id || 1);
      return { message: 'Salary slip saved offline & queued for auto-sync.', slip: offlineSlip, offlineQueued: true };
    }
  },
  getLoginHistory: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
    );
    const query = new URLSearchParams(cleanParams).toString();
    const cacheKey = query || 'all';
    try {
      const data = await authFetch(`${BASE_URL}/auth/login-history${query ? `?${query}` : ''}`, { cache: 'no-store' });
      await localDb.setCachedData('login_history', data, cacheKey).catch(() => {});
      return data;
    } catch (err) {
      const cached =
        (await localDb.getCachedData('login_history', cacheKey)) ||
        (await localDb.getCachedData('login_history', 'all'));
      if (cached) return { ...cached, offlineFallback: true };
      throw err;
    }
  },
  getPendingApprovals: async () => {
    try {
      return await authFetch(`${BASE_URL}/approvals/pending`, { cache: 'no-store' });
    } catch {
      return { highValueLoans: [], loanRequests: [], jewelRequests: [], totalCount: 0 };
    }
  },
  processApprovalAction: async (payload) => {
    return authFetch(`${BASE_URL}/approvals/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    });
  }
};

export default api;


