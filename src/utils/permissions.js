// Granular Staff Role-Based CRUD Permissions Matrix Helpers (14 Screens x 4 Actions)

export const CRUD_ACTIONS = ['create', 'view', 'edit', 'delete'];

export const CRUD_SCREEN_DEFINITIONS = [
  { key: 'dashboard', label: 'Dashboard', desc: 'Portfolio KPIs, live gold rate alerts & overview' },
  { key: 'masters', label: 'Masters', desc: 'Branches, schemes, jewels & associates master data' },
  { key: 'customer', label: 'Customer', desc: 'Borrower KYC directory, profiles & 360° bill history' },
  { key: 'pledge', label: 'Pledge', desc: 'Gold loan appraisal, creation, renewal & repayment' },
  { key: 'repledge', label: 'Repledge', desc: 'Bank refinancing, spread tracking & packet release' },
  { key: 'action_list', label: 'Action List', desc: 'Vault audit checklist, auction notices & settlements' },
  { key: 'pending_list', label: 'Pending List', desc: 'Overdue accounts, maturity tracking & reminders' },
  { key: 'reports', label: 'Reports', desc: 'Daily collection, pledge, repledge & interest reports' },
  { key: 'govt_reports', label: 'Govt Reports', desc: 'Statutory Form-A, Form-B & police audit registers' },
  { key: 'bill_reports', label: 'Bill Reports', desc: 'All pledge bills, receipts, edits, cancellations & audit' },
  { key: 'gold_value_over', label: 'Gold Value Over Report', desc: 'Loan-time vs current gold rate & LTV variance report' },
  { key: 'accounts', label: 'Accounts', desc: 'Day-end cash tally, ledgers, vouchers & profit/loss' },
  { key: 'staff', label: 'Staff', desc: 'Staff accounts, login time windows & CRUD roles' },
  { key: 'settings', label: 'Settings', desc: 'Company profile, multi-language, prefixes & backups' }
];

const FULL = { create: true, view: true, edit: true, delete: true };
const NONE = { create: false, view: false, edit: false, delete: false };
const VIEW_ONLY = { create: false, view: true, edit: false, delete: false };
const CREATE_VIEW = { create: true, view: true, edit: false, delete: false };
const CREATE_VIEW_EDIT = { create: true, view: true, edit: true, delete: false };

function buildRoleMatrix(overrides = {}, fallback = NONE) {
  const result = {};
  for (const screen of CRUD_SCREEN_DEFINITIONS) {
    const cfg = overrides[screen.key] || fallback;
    result[screen.key] = {
      create: Boolean(cfg.create),
      view: Boolean(cfg.view || cfg.create || cfg.edit || cfg.delete),
      edit: Boolean(cfg.edit),
      delete: Boolean(cfg.delete)
    };
  }
  return result;
}

export const ROLE_DEFAULT_CRUD = {
  'Super Admin': buildRoleMatrix({}, FULL),
  'Admin': buildRoleMatrix({}, FULL),
  'Manager': buildRoleMatrix({
    dashboard: FULL,
    masters: FULL,
    customer: FULL,
    pledge: FULL,
    repledge: FULL,
    action_list: FULL,
    pending_list: FULL,
    reports: FULL,
    govt_reports: FULL,
    bill_reports: FULL,
    gold_value_over: FULL,
    accounts: FULL,
    staff: FULL,
    settings: FULL
  }),
  'Office Staff': buildRoleMatrix({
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
    accounts: NONE,
    staff: NONE,
    settings: NONE
  }),
  'Cashier': buildRoleMatrix({
    dashboard: VIEW_ONLY,
    masters: NONE,
    customer: CREATE_VIEW,
    pledge: CREATE_VIEW,
    repledge: NONE,
    action_list: CREATE_VIEW,
    pending_list: VIEW_ONLY,
    reports: NONE,
    govt_reports: NONE,
    bill_reports: VIEW_ONLY,
    gold_value_over: NONE,
    accounts: NONE,
    staff: NONE,
    settings: NONE
  })
};

export function cloneCrudMatrix(matrix, role = 'Office Staff') {
  const base = matrix && typeof matrix === 'object' ? matrix : ROLE_DEFAULT_CRUD[role] || ROLE_DEFAULT_CRUD['Office Staff'];
  const cloned = {};
  for (const screen of CRUD_SCREEN_DEFINITIONS) {
    const row = base[screen.key] || NONE;
    cloned[screen.key] = {
      create: Boolean(row.create),
      view: Boolean(row.view || row.create || row.edit || row.delete),
      edit: Boolean(row.edit),
      delete: Boolean(row.delete)
    };
  }
  return cloned;
}

export function deriveLegacyPermissions(crudMatrix) {
  const perms = new Set();
  const hasV = (k) => Boolean(crudMatrix?.[k]?.view || crudMatrix?.[k]?.create || crudMatrix?.[k]?.edit || crudMatrix?.[k]?.delete);
  if (hasV('dashboard')) perms.add('dashboard');
  if (hasV('masters')) perms.add('masters');
  if (hasV('customer')) perms.add('customer');
  if (hasV('pledge') || hasV('repledge')) perms.add('entry');
  if (hasV('action_list')) perms.add('action_list');
  if (hasV('pending_list')) perms.add('pending_list');
  if (hasV('reports') || hasV('govt_reports') || hasV('bill_reports') || hasV('gold_value_over')) perms.add('reports');
  if (hasV('accounts')) perms.add('accounts');
  if (hasV('staff')) perms.add('staff');
  if (hasV('settings')) perms.add('settings');
  return Array.from(perms);
}

/**
 * Checks whether the authenticated user has a specific CRUD permission (`create` | `view` | `edit` | `delete`)
 * on a screen key (or any of an array of screen keys).
 */
export function canDo(authUser, screenOrList, action = 'view') {
  if (!authUser) return false;
  const crud = authUser.crud_permissions;
  const screens = Array.isArray(screenOrList) ? screenOrList : [screenOrList];

  if (crud && typeof crud === 'object') {
    if (
      authUser.role === 'Manager' &&
      screens.some((s) => s === 'staff' || s === 'settings')
    ) {
      return true;
    }
    return screens.some((screen) => Boolean(crud?.[screen]?.[action]));
  }

  // Fallback for legacy sessions without crud_permissions
  if (action === 'view') {
    const legacy = Array.isArray(authUser.permissions) ? authUser.permissions : [];
    return screens.some((s) => {
      if (legacy.includes(s)) return true;
      if ((s === 'pledge' || s === 'repledge') && legacy.includes('entry')) return true;
      if ((s === 'govt_reports' || s === 'bill_reports' || s === 'gold_value_over') && legacy.includes('reports')) return true;
      return false;
    });
  }
  return authUser.role === 'Super Admin' || authUser.role === 'Admin';
}

export function canViewModule(authUser, moduleKey) {
  if (!authUser) return false;
  if (moduleKey === 'entry') return canDo(authUser, ['pledge', 'repledge'], 'view');
  if (moduleKey === 'billing') return canDo(authUser, ['pledge', 'bill_reports', 'customer'], 'view');
  if (moduleKey === 'reports') return canDo(authUser, ['reports', 'govt_reports', 'bill_reports', 'gold_value_over'], 'view');
  if (moduleKey === 'multi_branch') return canDo(authUser, ['dashboard', 'accounts', 'masters'], 'view');
  return canDo(authUser, moduleKey, 'view');
}

export function countCrudStats(crudMatrix) {
  let screensEnabled = 0;
  let totalTicks = 0;
  for (const s of CRUD_SCREEN_DEFINITIONS) {
    const row = crudMatrix?.[s.key];
    if (!row) continue;
    const rowCount = Number(Boolean(row.create)) + Number(Boolean(row.view)) + Number(Boolean(row.edit)) + Number(Boolean(row.delete));
    if (rowCount > 0) screensEnabled += 1;
    totalTicks += rowCount;
  }
  return { screensEnabled, totalTicks, maxTicks: CRUD_SCREEN_DEFINITIONS.length * 4 };
}
