import { Router } from 'express';
import crypto from 'crypto';
import { getStore, verifyPassword, isConnectedToMySQL, query } from '../db.js';
import {
  ensureStaffHrCollections,
  recordStaffLoginAndAutoAttendance
} from '../utils/staffHrUtils.js';

const router = Router();

const TOKEN_SECRET =
  process.env.MRT_GOLD_JWT_SECRET ||
  process.env.JWT_SECRET ||
  process.env.PAWN360_JWT_SECRET ||
  crypto.randomBytes(32).toString('hex');
const DEFAULT_TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const REMEMBER_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const APP_TIMEZONE = process.env.APP_TIMEZONE || 'Asia/Kolkata';

// Login brute-force protection (sliding window per IP)
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 15;
const loginAttemptsByIp = new Map();

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function isLoginRateLimited(ip) {
  const now = Date.now();
  const entries = (loginAttemptsByIp.get(ip) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (entries.length === 0) {
    loginAttemptsByIp.delete(ip);
    return false;
  }
  loginAttemptsByIp.set(ip, entries);
  return entries.length >= LOGIN_MAX_FAILURES;
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const entries = (loginAttemptsByIp.get(ip) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  entries.push(now);
  loginAttemptsByIp.set(ip, entries);
}

function clearFailedLogins(ip) {
  loginAttemptsByIp.delete(ip);
}

// Revoked session token IDs (jti -> exp)
const revokedTokenIds = new Map();

export const ALL_MODULE_PERMISSIONS = [
  'dashboard',
  'masters',
  'customer',
  'entry',
  'action_list',
  'pending_list',
  'reports',
  'accounts',
  'staff',
  'settings'
];

export const ALL_CRUD_SCREENS = [
  'dashboard',
  'masters',
  'customer',
  'pledge',
  'repledge',
  'action_list',
  'pending_list',
  'reports',
  'govt_reports',
  'bill_reports',
  'gold_value_over',
  'accounts',
  'staff',
  'settings'
];

export const CRUD_ACTIONS = ['create', 'view', 'edit', 'delete'];

export const VALID_ROLES = [
  'Super Admin',
  'Admin',
  'Manager',
  'Office Staff',
  'Cashier'
];

export const ROLE_DEFAULT_PERMISSIONS = {
  'Super Admin': [...ALL_MODULE_PERMISSIONS],
  'Admin': [...ALL_MODULE_PERMISSIONS],
  'Manager': ['dashboard', 'masters', 'customer', 'entry', 'action_list', 'pending_list', 'reports', 'accounts', 'staff', 'settings'],
  'Office Staff': ['dashboard', 'customer', 'entry', 'action_list', 'pending_list', 'reports'],
  'Cashier': ['dashboard', 'customer', 'entry', 'action_list', 'pending_list']
};

function makeCrudMatrix(overrides = {}, fallback = { create: false, view: false, edit: false, delete: false }) {
  const matrix = {};
  for (const screen of ALL_CRUD_SCREENS) {
    const cfg = overrides[screen] || fallback;
    const c = Boolean(cfg.create);
    const e = Boolean(cfg.edit);
    const d = Boolean(cfg.delete);
    const v = Boolean(cfg.view || c || e || d);
    matrix[screen] = { create: c, view: v, edit: e, delete: d };
  }
  return matrix;
}

const FULL_CRUD = { create: true, view: true, edit: true, delete: true };
const NO_CRUD = { create: false, view: false, edit: false, delete: false };
const VIEW_ONLY = { create: false, view: true, edit: false, delete: false };
const CREATE_VIEW = { create: true, view: true, edit: false, delete: false };
const CREATE_VIEW_EDIT = { create: true, view: true, edit: true, delete: false };

export const ROLE_DEFAULT_CRUD_PERMISSIONS = {
  'Super Admin': makeCrudMatrix({}, FULL_CRUD),
  'Admin': makeCrudMatrix({}, FULL_CRUD),
  'Manager': makeCrudMatrix(
    {
      dashboard: FULL_CRUD,
      masters: FULL_CRUD,
      customer: FULL_CRUD,
      pledge: FULL_CRUD,
      repledge: FULL_CRUD,
      action_list: FULL_CRUD,
      pending_list: FULL_CRUD,
      reports: FULL_CRUD,
      govt_reports: FULL_CRUD,
      bill_reports: FULL_CRUD,
      gold_value_over: FULL_CRUD,
      accounts: FULL_CRUD,
      staff: FULL_CRUD,
      settings: FULL_CRUD
    },
    NO_CRUD
  ),
  'Office Staff': makeCrudMatrix(
    {
      dashboard: VIEW_ONLY,
      masters: VIEW_ONLY,
      customer: CREATE_VIEW_EDIT,
      pledge: CREATE_VIEW_EDIT,
      repledge: CREATE_VIEW,
      action_list: CREATE_VIEW,
      pending_list: VIEW_ONLY,
      reports: VIEW_ONLY,
      govt_reports: VIEW_ONLY,
      bill_reports: VIEW_ONLY,
      gold_value_over: VIEW_ONLY,
      accounts: NO_CRUD,
      staff: NO_CRUD,
      settings: NO_CRUD
    },
    NO_CRUD
  ),
  'Cashier': makeCrudMatrix(
    {
      dashboard: VIEW_ONLY,
      masters: NO_CRUD,
      customer: CREATE_VIEW,
      pledge: CREATE_VIEW,
      repledge: NO_CRUD,
      action_list: CREATE_VIEW,
      pending_list: VIEW_ONLY,
      reports: NO_CRUD,
      govt_reports: NO_CRUD,
      bill_reports: VIEW_ONLY,
      gold_value_over: NO_CRUD,
      accounts: NO_CRUD,
      staff: NO_CRUD,
      settings: NO_CRUD
    },
    NO_CRUD
  )
};

export function normalizeCrudPermissions(inputCrud, role = 'Office Staff', legacyPermissions = null) {
  const roleDefaults = ROLE_DEFAULT_CRUD_PERMISSIONS[role] || ROLE_DEFAULT_CRUD_PERMISSIONS['Office Staff'];

  // If explicit crud_permissions object is supplied, normalize strictly
  if (inputCrud && typeof inputCrud === 'object' && !Array.isArray(inputCrud)) {
    const normalized = {};
    for (const screen of ALL_CRUD_SCREENS) {
      const raw = inputCrud[screen];
      if (raw && typeof raw === 'object') {
        const c = Boolean(raw.create);
        const e = Boolean(raw.edit);
        const d = Boolean(raw.delete);
        const v = Boolean(raw.view || c || e || d);
        normalized[screen] = { create: c, view: v, edit: e, delete: d };
      } else {
        normalized[screen] = { create: false, view: false, edit: false, delete: false };
      }
    }
    return normalized;
  }

  // Fallback: migrate from legacy permissions array + role action capabilities
  if (Array.isArray(legacyPermissions)) {
    const legacySet = new Set(legacyPermissions);
    const normalized = {};
    const legacyMap = {
      dashboard: 'dashboard',
      masters: 'masters',
      customer: 'customer',
      pledge: 'entry',
      repledge: 'entry',
      action_list: 'action_list',
      pending_list: 'pending_list',
      reports: 'reports',
      govt_reports: 'reports',
      bill_reports: 'reports',
      gold_value_over: 'reports',
      accounts: 'accounts',
      staff: 'staff',
      settings: 'settings'
    };
    for (const screen of ALL_CRUD_SCREENS) {
      const legacyKey = legacyMap[screen];
      const allowed = legacySet.has(screen) || legacySet.has(legacyKey);
      if (allowed) {
        const def = roleDefaults[screen];
        const hasAnyDef = def && (def.view || def.create || def.edit || def.delete);
        normalized[screen] = hasAnyDef
          ? { ...def }
          : {
              create: role === 'Super Admin' || role === 'Admin' || role === 'Manager',
              view: true,
              edit: role === 'Super Admin' || role === 'Admin' || role === 'Manager',
              delete: role === 'Super Admin' || role === 'Admin' || role === 'Manager'
            };
      } else {
        normalized[screen] = { create: false, view: false, edit: false, delete: false };
      }
    }
    return normalized;
  }

  return makeCrudMatrix(roleDefaults, NO_CRUD);
}

export function deriveLegacyPermissionsFromCrud(crudMatrix) {
  const perms = new Set();
  if (!crudMatrix || typeof crudMatrix !== 'object') return [];
  const hasView = (key) => Boolean(crudMatrix[key]?.view || crudMatrix[key]?.create || crudMatrix[key]?.edit || crudMatrix[key]?.delete);

  if (hasView('dashboard')) perms.add('dashboard');
  if (hasView('masters')) perms.add('masters');
  if (hasView('customer')) perms.add('customer');
  if (hasView('pledge') || hasView('repledge')) perms.add('entry');
  if (hasView('action_list')) perms.add('action_list');
  if (hasView('pending_list')) perms.add('pending_list');
  if (hasView('reports') || hasView('govt_reports') || hasView('bill_reports') || hasView('gold_value_over')) {
    perms.add('reports');
  }
  if (hasView('accounts')) perms.add('accounts');
  if (hasView('staff')) perms.add('staff');
  if (hasView('settings')) perms.add('settings');

  return Array.from(perms);
}

export function hasAnyCrudPermission(crudMatrix) {
  if (!crudMatrix || typeof crudMatrix !== 'object') return false;
  return ALL_CRUD_SCREENS.some((s) => {
    const p = crudMatrix[s];
    return Boolean(p && (p.create || p.view || p.edit || p.delete));
  });
}

export function getEffectiveCrudPermissions(staff) {
  if (!staff) return makeCrudMatrix({}, NO_CRUD);
  if (staff.role === 'Super Admin') {
    return makeCrudMatrix({}, FULL_CRUD);
  }
  const matrix = normalizeCrudPermissions(staff.crud_permissions, staff.role, staff.permissions);
  if (staff.role === 'Manager') {
    if (!matrix.staff?.view) matrix.staff = { ...FULL_CRUD };
    if (!matrix.settings?.view) matrix.settings = { ...FULL_CRUD };
  }
  return matrix;
}

export function hasCrudPermission(user, screenOrList, action = 'view') {
  if (!user) return false;
  const crud = user.crud_permissions || getEffectiveCrudPermissions(user);
  const screens = Array.isArray(screenOrList) ? screenOrList : [screenOrList];
  return screens.some((screen) => Boolean(crud?.[screen]?.[action]));
}

export function getCurrentBranchTimeHHMM() {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: APP_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(new Date());
    const hh = parts.find((p) => p.type === 'hour')?.value || '00';
    const mm = parts.find((p) => p.type === 'minute')?.value || '00';
    return `${hh === '24' ? '00' : hh}:${mm}`;
  } catch {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isWithinLoginWindow(fromTime, toTime, nowHHMM = getCurrentBranchTimeHHMM()) {
  const fromMin = parseTimeToMinutes(fromTime);
  const toMin = parseTimeToMinutes(toTime);

  // Unconfigured or full-day window (00:00 - 23:59) is always allowed
  if (fromMin === null || toMin === null) return true;
  if (fromMin === 0 && toMin === 23 * 60 + 59) return true;

  const nowMin = parseTimeToMinutes(nowHHMM);
  if (nowMin === null) return true;

  if (fromMin <= toMin) {
    return nowMin >= fromMin && nowMin <= toMin;
  }
  // Overnight shift window (e.g. 22:00 to 06:00)
  return nowMin >= fromMin || nowMin <= toMin;
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  let padded = String(str).replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4) padded += '=';
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signAuthToken(payload, ttlMs = DEFAULT_TOKEN_TTL_MS) {
  const now = Date.now();
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      jti: crypto.randomUUID(),
      iat: now,
      exp: now + ttlMs
    })
  );
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', TOKEN_SECRET).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${signature}`;
}

export function verifyAuthToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, body, sig] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', TOKEN_SECRET).update(`${header}.${body}`).digest()
  );

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(base64UrlDecode(body));
    if (!decoded.exp || Date.now() > decoded.exp) {
      return null;
    }
    if (decoded.jti && revokedTokenIds.has(decoded.jti)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export const verifyToken = verifyAuthToken;

function cleanupRevokedTokens() {
  const now = Date.now();
  for (const [jti, exp] of revokedTokenIds.entries()) {
    if (exp < now) revokedTokenIds.delete(jti);
  }
}

export function getEffectivePermissions(staff) {
  if (!staff) return [];
  if (staff.role === 'Super Admin') {
    return [...ALL_MODULE_PERMISSIONS];
  }
  if (staff.crud_permissions && typeof staff.crud_permissions === 'object') {
    return deriveLegacyPermissionsFromCrud(getEffectiveCrudPermissions(staff));
  }
  if (Array.isArray(staff.permissions)) {
    const base = staff.permissions.filter((p) => ALL_MODULE_PERMISSIONS.includes(p));
    if (staff.role === 'Manager') {
      return Array.from(new Set([...base, 'staff', 'settings']));
    }
    return base;
  }
  return ROLE_DEFAULT_PERMISSIONS[staff.role] || [];
}

function formatSafeUser(staff, activeBranch) {
  const branch = activeBranch || {
    id: staff.branch_location_id,
    location_name: staff.branch_name || 'Main Branch',
    location_code: '',
    city: ''
  };

  const initials = String(staff.full_name || staff.username || 'U')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || 'U';

  const crudPermissions = getEffectiveCrudPermissions(staff);
  const legacyPermissions = deriveLegacyPermissionsFromCrud(crudPermissions);
  const store = getStore();
  const allCompanyIds = Array.isArray(store.companies) && store.companies.length > 0
    ? store.companies.map((c) => c.id)
    : [1];
  const allowedCompanyIds =
    staff.role === 'Super Admin'
      ? allCompanyIds
      : Array.isArray(staff.allowed_company_ids) && staff.allowed_company_ids.length > 0
        ? staff.allowed_company_ids.map((cid) => Number(cid)).filter((cid) => allCompanyIds.includes(cid))
        : staff.role === 'Admin'
          ? allCompanyIds
          : [allCompanyIds[0]];

  return {
    id: staff.id,
    staff_code: staff.staff_code,
    username: staff.username,
    full_name: staff.full_name,
    initials,
    role: staff.role,
    phone: staff.phone || '',
    all_branches: Boolean(staff.all_branches || staff.role === 'Super Admin'),
    login_from_time: staff.login_from_time || '00:00',
    login_to_time: staff.login_to_time || '23:59',
    branch_location_id: branch.id,
    branch_id: branch.id,
    branch_name: branch.location_name,
    branch_code: branch.location_code || '',
    branch_city: branch.city || '',
    permissions: legacyPermissions,
    crud_permissions: crudPermissions,
    allowed_company_ids: allowedCompanyIds.length > 0 ? allowedCompanyIds : [allCompanyIds[0]]
  };
}

const SESSION_COOKIE_NAME = 'MRT Gold_session';

function parseCookieValue(cookieHeader = '', name = SESSION_COOKIE_NAME) {
  if (!cookieHeader || typeof cookieHeader !== 'string') return '';
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(pair.slice(idx + 1).trim());
      } catch {
        return pair.slice(idx + 1).trim();
      }
    }
  }
  return '';
}

function setSessionCookie(res, req, token, ttlMs) {
  const maxAgeSec = Math.max(60, Math.floor(ttlMs / 1000));
  const secureFlag = req.secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}${secureFlag}`
  );
}

function clearSessionCookie(res, req) {
  const secureFlag = req.secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`
  );
}

export function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
}

export function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in to continue.' });
  }

  const decoded = verifyAuthToken(token);
  if (!decoded) {
    return res.status(401).json({ error: 'Your session has expired or is invalid. Please log in again.' });
  }

  const store = getStore();
  const staff = (store.staff || []).find((s) => s.id === decoded.sub && Number(s.is_active) === 1);
  if (!staff) {
    return res.status(401).json({ error: 'Account is inactive or no longer exists.' });
  }

  const branch = (store.locations || []).find((l) => l.id === decoded.branch_id && Boolean(l.is_active));
  if (!branch) {
    return res.status(401).json({ error: 'Selected branch is no longer active. Please sign in again.' });
  }

  // Enforce login time window continuously on protected calls (Super Admin has no login time restrictions)
  if (staff.role !== 'Super Admin') {
    const nowHHMM = getCurrentBranchTimeHHMM();
    if (!isWithinLoginWindow(staff.login_from_time, staff.login_to_time, nowHHMM)) {
      return res.status(401).json({
        error: `Access is restricted to ${staff.login_from_time} – ${staff.login_to_time} IST (current time ${nowHHMM} IST).`
      });
    }
  }

  const safeUser = formatSafeUser(staff, branch);
  req.auth = {
    token,
    jti: decoded.jti,
    exp: decoded.exp,
    user: safeUser
  };
  req.user = safeUser;
  return next();
}

export function requirePermission(requiredPermissions) {
  const requiredList = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];
  return (req, res, next) => {
    if (req.auth?.user?.role === 'Super Admin') {
      return next();
    }
    const perms = req.auth?.user?.permissions || [];
    const crud = req.auth?.user?.crud_permissions || {};
    const allowed = requiredList.some((p) => perms.includes(p) || Boolean(crud?.[p]?.view));
    if (!allowed) {
      return res.status(403).json({
        error: `Access denied. Your role (${req.auth?.user?.role || 'Staff'}) does not have permission for this module.`
      });
    }
    return next();
  };
}

export function requireCrudPermission(screenOrList, action = 'view') {
  const screens = Array.isArray(screenOrList) ? screenOrList : [screenOrList];
  return (req, res, next) => {
    if (req.auth?.user?.role === 'Super Admin') {
      return next();
    }
    const allowed = hasCrudPermission(req.auth?.user, screens, action);
    if (!allowed) {
      const actionLabel = action.charAt(0).toUpperCase() + action.slice(1);
      return res.status(403).json({
        error: `Permission denied. Your role (${req.auth?.user?.role || 'Staff'}) does not have "${actionLabel}" permission for this screen.`
      });
    }
    return next();
  };
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const clientIp = getClientIp(req);
    if (isLoginRateLimited(clientIp)) {
      return res.status(429).json({
        error: 'Too many failed login attempts. Please wait 15 minutes before trying again.'
      });
    }

    const { identifier, username, password, branchId, branch_id, rememberMe = false } = req.body || {};

    const rawId = String(username || identifier || '').trim();
    const rawPassword = typeof password === 'string' ? password : '';
    const rawBranchId = branchId ?? branch_id;
    const parsedBranchId = rawBranchId !== undefined && rawBranchId !== null && rawBranchId !== '' ? Number(rawBranchId) : null;

    if (!rawId) {
      return res.status(400).json({ error: 'Username or staff ID is required.' });
    }
    if (!rawPassword) {
      return res.status(400).json({ error: 'Password is required.' });
    }

    const store = getStore();
    const locations = store.locations || [];
    const normalizedId = rawId.toLowerCase();

    // 1. Locate Staff: Query MySQL if connected, otherwise search in-memory store
    let staff = null;
    if (isConnectedToMySQL()) {
      try {
        const rows = await query(
          `SELECT * FROM staff WHERE LOWER(username) = ? OR LOWER(staff_code) = ? LIMIT 1`,
          [normalizedId, normalizedId]
        );
        if (rows && rows.length > 0) {
          staff = { ...rows[0] };
          if (typeof staff.permissions === 'string') {
            try { staff.permissions = JSON.parse(staff.permissions); } catch { staff.permissions = []; }
          }
          if (typeof staff.crud_permissions === 'string') {
            try { staff.crud_permissions = JSON.parse(staff.crud_permissions); } catch { staff.crud_permissions = null; }
          }
          if (typeof staff.allowed_company_ids === 'string') {
            try { staff.allowed_company_ids = JSON.parse(staff.allowed_company_ids); } catch { staff.allowed_company_ids = [1, 2]; }
          }
        }
      } catch (dbErr) {
        // Fallback to in-memory store
      }
    }

    if (!staff) {
      staff = (store.staff || []).find(
        (s) =>
          s.username?.toLowerCase() === normalizedId ||
          s.staff_code?.toLowerCase() === normalizedId ||
          ((normalizedId === 'admin' || normalizedId === 'superadmin') && s.role === 'Super Admin')
      );
    }

    if (!staff) {
      recordFailedLogin(clientIp);
      return res.status(401).json({ error: 'Invalid credentials. Please check your username and password.' });
    }

    if (Number(staff.is_active) !== 1) {
      return res.status(403).json({ error: 'This staff account is deactivated. Please contact your branch administrator.' });
    }

    // 2. Resolve Active Branch (defaults to assigned branch or branch 1 if not passed in API)
    let targetBranchId = parsedBranchId;
    if (!targetBranchId || Number.isNaN(targetBranchId)) {
      targetBranchId = Number(staff.branch_location_id) || (locations[0]?.id ?? 1);
    }

    const branch = locations.find((l) => l.id === targetBranchId) || locations[0];

    if (!branch) {
      return res.status(400).json({ error: 'Selected branch was not found.' });
    }
    if (!Boolean(branch.is_active)) {
      return res.status(403).json({ error: 'Selected branch is currently inactive. Please select an active branch.' });
    }

    // Verify Password strictly against branch-specific hash (if configured) or staff salted scrypt hash
    const expectedHash =
      (staff.branch_passwords && staff.branch_passwords[String(branch.id)]) ||
      staff.password_hash;
    const isPasswordValid = verifyPassword(rawPassword, expectedHash);

    if (!isPasswordValid) {
      recordFailedLogin(clientIp);
      return res.status(401).json({ error: 'Invalid credentials. Please check your username/email and password.' });
    }

    clearFailedLogins(clientIp);

    // 3. Verify Login Time Window (From Time – To Time)
    // Super Admin has NO login time restrictions
    const isSuperAdmin = staff.role === 'Super Admin';
    const nowHHMM = getCurrentBranchTimeHHMM();
    if (!isSuperAdmin && !isWithinLoginWindow(staff.login_from_time, staff.login_to_time, nowHHMM)) {
      return res.status(403).json({
        error: `Login not permitted right now. Allowed hours for ${staff.full_name} (${staff.role}): ${staff.login_from_time} – ${staff.login_to_time} IST (current branch time: ${nowHHMM} IST).`
      });
    }

    // 4. Verify branch authorization
    const canAccessAllBranches = Boolean(staff.all_branches) || isSuperAdmin;
    if (!canAccessAllBranches && Number(staff.branch_location_id) !== branch.id) {
      return res.status(403).json({
        error: `You are not authorized to access "${branch.location_name}". Assigned branch: "${staff.branch_name}".`
      });
    }

    const effectivePerms = getEffectivePermissions(staff);
    if (effectivePerms.length === 0) {
      return res.status(403).json({
        error: 'No module screen permissions are assigned to this account. Please contact your Administrator.'
      });
    }

    const ttlMs = rememberMe ? REMEMBER_TOKEN_TTL_MS : DEFAULT_TOKEN_TTL_MS;
    const safeUser = formatSafeUser(staff, branch);
    const token = signAuthToken(
      {
        sub: staff.id,
        username: staff.username,
        role: staff.role,
        branch_id: branch.id,
        branch_name: branch.location_name,
        permissions: safeUser.permissions
      },
      ttlMs
    );

    const hrEvent = recordStaffLoginAndAutoAttendance(store, {
      staff,
      branch,
      ipAddress: req.headers['x-forwarded-for'] || req.ip || '',
      userAgent: req.headers['user-agent'] || '',
      source: req.body?.source || '',
      status: 'success'
    });

    setSessionCookie(res, req, token, ttlMs);

    return res.json({
      message: 'Authenticated successfully',
      token,
      expires_in_seconds: Math.floor(ttlMs / 1000),
      user: safeUser,
      attendance_marked: hrEvent.attendanceCreated,
      login_log: hrEvent.loginLog
    });
  } catch (err) {
    console.error('[MRT Gold Auth] Login error:', err);
    return res.status(500).json({ error: 'Authentication service failed. Please try again.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  return res.json({
    authenticated: true,
    server_time_ist: getCurrentBranchTimeHHMM(),
    expires_at_ms: req.auth.exp || 0,
    user: req.auth.user
  });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    const decoded = verifyAuthToken(token);
    if (decoded?.jti && decoded?.exp) {
      revokedTokenIds.set(decoded.jti, decoded.exp);
      cleanupRevokedTokens();
    }
  }
  clearSessionCookie(res, req);
  res.setHeader('Clear-Site-Data', '"cookies", "storage"');
  return res.json({ message: 'Logged out successfully' });
});

// GET /api/auth/login-history — Shared endpoint for Reports (Login History) and Staff Admin
router.get('/login-history', requireAuth, requirePermission(['reports', 'staff']), (req, res) => {
  try {
    const store = getStore();
    ensureStaffHrCollections(store);
    const { fromDate = '', toDate = '', staff_id = '', branch_id = '', search = '' } = req.query || {};

    const logs = (store.staffLoginLogs || []).filter((log) => {
      if (fromDate && String(log.login_date || '') < String(fromDate)) return false;
      if (toDate && String(log.login_date || '') > String(toDate)) return false;
      if (staff_id && staff_id !== 'all' && Number(log.staff_id) !== Number(staff_id)) return false;
      if (branch_id && branch_id !== 'all' && Number(log.branch_id) !== Number(branch_id)) return false;
      if (String(search || '').trim()) {
        const q = String(search).trim().toLowerCase();
        const hit =
          String(log.full_name || '').toLowerCase().includes(q) ||
          String(log.username || '').toLowerCase().includes(q) ||
          String(log.staff_code || '').toLowerCase().includes(q) ||
          String(log.role || '').toLowerCase().includes(q) ||
          String(log.branch_name || '').toLowerCase().includes(q) ||
          String(log.device || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    return res.json({
      logs,
      staff: (store.staff || []).map((s) => ({
        id: s.id,
        staff_code: s.staff_code,
        full_name: s.full_name,
        role: s.role,
        branch_location_id: s.branch_location_id
      })),
      branches: (store.locations || []).map((l) => ({
        id: l.id,
        location_name: l.location_name
      }))
    });
  } catch (err) {
    console.error('[MRT Gold Auth] Login history fetch error:', err);
    return res.status(500).json({ error: 'Failed to load staff login history.' });
  }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', (req, res) => {
  try {
    const { identifier, username } = req.body || {};
    const rawId = String(username || identifier || '').trim();

    if (!rawId) {
      return res.status(400).json({ error: 'Please enter your registered username or staff ID.' });
    }

    const store = getStore();
    const normalized = rawId.toLowerCase();
    const staff = (store.staff || []).find(
      (s) =>
        s.username?.toLowerCase() === normalized ||
        s.staff_code?.toLowerCase() === normalized
    );

    const requestRef = `RST-${Date.now().toString().slice(-6)}`;
    if (!Array.isArray(store.passwordResetRequests)) {
      store.passwordResetRequests = [];
    }

    if (staff) {
      store.passwordResetRequests.unshift({
        id: store.passwordResetRequests.length + 1,
        reference: requestRef,
        staff_id: staff.id,
        username: staff.username,
        requested_at: new Date().toISOString(),
        status: 'pending_admin_verification'
      });
    }

    return res.json({
      message: 'If an active MRT Gold staff account matches your input, a password reset ticket has been logged for your Branch Administrator.',
      resetReference: requestRef
    });
  } catch (err) {
    console.error('[MRT Gold Auth] Forgot password error:', err);
    return res.status(500).json({ error: 'Failed to submit password reset request.' });
  }
});

export default router;
