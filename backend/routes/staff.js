import { Router } from 'express';
import { getStore, hashPassword, persistStore } from '../db.js';
import {
  ALL_MODULE_PERMISSIONS,
  ALL_CRUD_SCREENS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_DEFAULT_CRUD_PERMISSIONS,
  VALID_ROLES,
  getCurrentBranchTimeHHMM,
  getEffectiveCrudPermissions,
  normalizeCrudPermissions,
  deriveLegacyPermissionsFromCrud,
  hasAnyCrudPermission,
  requireCrudPermission
} from './auth.js';
import {
  ensureStaffHrCollections,
  getDefaultSalaryForRole,
  getIstDateParts,
  computeWorkHours,
  computeStaffMonthlySalary
} from '../utils/staffHrUtils.js';
import { normalizePaymentMode, resolveSettlementLedger, formatPaymentModeLabel } from '../utils/paymentModes.js';
import { getCompanyById } from '../utils/companyUtils.js';

const router = Router();
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function sanitizeStaff(staff, locations = [], companies = []) {
  const branch = locations.find((l) => l.id === Number(staff.branch_location_id));
  const crudPermissions = getEffectiveCrudPermissions(staff);
  const legacyPermissions = deriveLegacyPermissionsFromCrud(crudPermissions);
  const allCompanyIds = companies.length > 0 ? companies.map((c) => c.id) : [1];
  const allowedCompanies =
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
    role: staff.role,
    phone: staff.phone || '',
    branch_location_id: staff.branch_location_id,
    branch_name: branch?.location_name || staff.branch_name || 'Main Branch',
    all_branches: Boolean(staff.all_branches || staff.role === 'Super Admin'),
    login_from_time: staff.login_from_time || '00:00',
    login_to_time: staff.login_to_time || '23:59',
    permissions: legacyPermissions,
    crud_permissions: crudPermissions,
    allowed_company_ids: allowedCompanies.length > 0 ? allowedCompanies : [allCompanyIds[0]],
    monthly_salary: Number(staff.monthly_salary ?? getDefaultSalaryForRole(staff.role)),
    is_active: Number(staff.is_active) === 1 ? 1 : 0
  };
}

// GET /api/staff — List all staff with branch metadata, CRUD matrix, allowed companies & current IST clock
router.get('/', (req, res) => {
  try {
    const store = getStore();
    const companies = store.companies || [];
    const list = (store.staff || []).map((s) => sanitizeStaff(s, store.locations || [], companies));
    res.json({
      staff: list,
      companies,
      roles: VALID_ROLES,
      role_defaults: ROLE_DEFAULT_PERMISSIONS,
      role_default_crud: ROLE_DEFAULT_CRUD_PERMISSIONS,
      all_modules: ALL_MODULE_PERMISSIONS,
      all_crud_screens: ALL_CRUD_SCREENS,
      server_time_ist: getCurrentBranchTimeHHMM()
    });
  } catch (err) {
    console.error('[MRT Gold Staff] Fetch error:', err);
    res.status(500).json({ error: 'Failed to load staff directory.' });
  }
});

// POST /api/staff — Create staff member with Role, Credentials, Login Window, Branch & CRUD Permissions
router.post('/', requireCrudPermission('staff', 'create'), (req, res) => {
  try {
    const {
      full_name,
      username,
      password,
      role = 'Office Staff',
      phone = '',
      branch_location_id,
      all_branches = false,
      login_from_time = '09:00',
      login_to_time = '20:00',
      permissions,
      crud_permissions,
      allowed_company_ids,
      monthly_salary,
      is_active = 1
    } = req.body || {};

    const cleanName = String(full_name || '').trim();
    const cleanUsername = String(username || '').trim();
    const rawPassword = typeof password === 'string' ? password : '';

    if (!cleanName) {
      return res.status(400).json({ error: 'Staff full name is required.' });
    }
    if (!cleanUsername || !/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUsername)) {
      return res.status(400).json({ error: 'Username must be 3–40 characters (letters, numbers, ., _, -).' });
    }
    if (rawPassword.length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters.' });
    }
    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: `Invalid role. Must be one of: ${VALID_ROLES.join(', ')}.` });
    }
    if (!TIME_REGEX.test(String(login_from_time)) || !TIME_REGEX.test(String(login_to_time))) {
      return res.status(400).json({ error: 'Login From Time and To Time must be valid HH:MM times.' });
    }

    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (cleanPhone && cleanPhone.length !== 10) {
      return res.status(400).json({ error: 'Mobile number must be strictly 10 numeric digits.' });
    }

    const store = getStore();
    const duplicate = (store.staff || []).some(
      (s) => s.username.toLowerCase() === cleanUsername.toLowerCase()
    );
    if (duplicate) {
      return res.status(409).json({ error: `Username "${cleanUsername}" is already taken.` });
    }

    const locations = store.locations || [];
    const parsedBranchId = Number(branch_location_id) || locations[0]?.id || 1;
    const branch = locations.find((l) => l.id === parsedBranchId);
    if (!branch) {
      return res.status(400).json({ error: 'Selected branch location does not exist.' });
    }

    const normalizedCrud = normalizeCrudPermissions(crud_permissions, role, permissions);
    if (!hasAnyCrudPermission(normalizedCrud)) {
      return res.status(400).json({ error: 'Please tick at least one screen access permission.' });
    }
    const effectivePerms = deriveLegacyPermissionsFromCrud(normalizedCrud);

    const nextId = store.staff.length > 0 ? Math.max(...store.staff.map((s) => s.id)) + 1 : 1;
    const staffPrefix = String(store.settings?.prefix_settings?.staff_prefix || 'STF').trim().toUpperCase();
    const staffCode = `${staffPrefix}-${String(nextId).padStart(2, '0')}`;

    const companies = store.companies || [];
    const allCompanyIds = companies.map((c) => c.id);
    const requestedCompanies = Array.isArray(allowed_company_ids)
      ? allowed_company_ids.map((cid) => Number(cid)).filter((cid) => allCompanyIds.includes(cid))
      : [];
    const finalCompanyIds = role === 'Super Admin'
      ? allCompanyIds
      : requestedCompanies.length > 0
        ? requestedCompanies
        : allCompanyIds.slice(0, 1);

    const newStaff = {
      id: nextId,
      staff_code: staffCode,
      username: cleanUsername,
      password_hash: hashPassword(rawPassword),
      full_name: cleanName,
      role,
      phone: cleanPhone,
      branch_location_id: branch.id,
      branch_name: branch.location_name,
      all_branches: role === 'Super Admin' ? true : Boolean(all_branches),
      login_from_time: String(login_from_time),
      login_to_time: String(login_to_time),
      permissions: effectivePerms,
      crud_permissions: normalizedCrud,
      allowed_company_ids: finalCompanyIds,
      monthly_salary: Math.max(0, Number(monthly_salary ?? getDefaultSalaryForRole(role)) || 0),
      is_active: Number(is_active) === 1 ? 1 : 0
    };

    store.staff.push(newStaff);
    persistStore();

    return res.status(201).json({
      message: `Staff account "${cleanName}" (${role}) created successfully.`,
      staff: sanitizeStaff(newStaff, locations, companies)
    });
  } catch (err) {
    console.error('[MRT Gold Staff] Create error:', err);
    return res.status(500).json({ error: 'Failed to create staff member.' });
  }
});

// =========================================================================
// STAFF ATTENDANCE, AUTO-LOGIN TRACKING & SALARY SLIP GENERATION
// =========================================================================

// GET /api/staff/attendance
router.get('/attendance', (req, res) => {
  try {
    const store = getStore();
    ensureStaffHrCollections(store);
    const { date = '', month = '', staff_id = '', branch_id = '' } = req.query || {};
    const { date: todayDate, month: currentMonth } = getIstDateParts(new Date());
    const targetDate = String(date || '').trim();
    const targetMonth = String(month || '').trim() || (targetDate ? targetDate.slice(0, 7) : currentMonth);

    const staffList = (store.staff || []).map((s) => sanitizeStaff(s, store.locations || [], store.companies || []));
    const filteredRecords = (store.staffAttendance || []).filter((a) => {
      if (targetDate && a.date !== targetDate) return false;
      if (!targetDate && targetMonth && !String(a.date || '').startsWith(targetMonth)) return false;
      if (staff_id && staff_id !== 'all' && Number(a.staff_id) !== Number(staff_id)) return false;
      if (branch_id && branch_id !== 'all' && Number(a.branch_id) !== Number(branch_id)) return false;
      return true;
    });

    const todayRecords = (store.staffAttendance || []).filter((a) => a.date === (targetDate || todayDate));
    const summary = {
      totalStaff: staffList.filter((s) => s.is_active === 1).length,
      presentCount: todayRecords.filter((a) => a.status === 'Present').length,
      halfDayCount: todayRecords.filter((a) => a.status === 'Half Day').length,
      leaveCount: todayRecords.filter((a) => a.status === 'Leave').length,
      absentCount: todayRecords.filter((a) => a.status === 'Absent').length,
      autoLoginCount: todayRecords.filter((a) => a.source === 'auto_login').length
    };

    return res.json({
      date: targetDate || todayDate,
      month: targetMonth,
      records: filteredRecords,
      staff: staffList,
      summary
    });
  } catch (err) {
    console.error('[MRT Gold Staff] Attendance fetch error:', err);
    return res.status(500).json({ error: 'Failed to load staff attendance.' });
  }
});

// POST /api/staff/attendance — Create or update manual/check-out attendance record
router.post('/attendance', requireCrudPermission('staff', 'edit'), (req, res) => {
  try {
    const store = getStore();
    ensureStaffHrCollections(store);
    const { date: todayDate, shortTime, iso } = getIstDateParts(new Date());
    const {
      staff_id,
      date = todayDate,
      status = 'Present',
      check_in_time = '',
      check_out_time = '',
      remarks = ''
    } = req.body || {};

    const validStatuses = ['Present', 'Half Day', 'Absent', 'Leave'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${validStatuses.join(', ')}.` });
    }

    const staff = (store.staff || []).find((s) => Number(s.id) === Number(staff_id));
    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found.' });
    }

    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '').trim()) ? String(date).trim() : todayDate;
    const cleanMonth = cleanDate.slice(0, 7);
    const branch = (store.locations || []).find((l) => Number(l.id) === Number(staff.branch_location_id));

    let record = store.staffAttendance.find(
      (a) => Number(a.staff_id) === Number(staff.id) && a.date === cleanDate
    );

    const effectiveIn = check_in_time !== ''
      ? String(check_in_time).trim()
      : record?.check_in_time || (status === 'Present' || status === 'Half Day' ? shortTime : '');
    const effectiveOut = check_out_time !== '' ? String(check_out_time).trim() : (record?.check_out_time || '');
    const workHours = computeWorkHours(effectiveIn, effectiveOut);

    if (record) {
      record.status = status;
      record.check_in_time = effectiveIn;
      record.check_out_time = effectiveOut;
      record.work_hours = workHours;
      record.source = 'manual';
      record.remarks = remarks !== undefined ? String(remarks).trim() : record.remarks;
      record.updated_by = req.auth?.user?.full_name || 'Admin';
      record.updated_at = iso;
    } else {
      const nextId = store.staffAttendance.length > 0
        ? Math.max(...store.staffAttendance.map((a) => Number(a.id) || 0)) + 1
        : 1;
      record = {
        id: nextId,
        staff_id: Number(staff.id),
        staff_code: staff.staff_code,
        full_name: staff.full_name,
        role: staff.role,
        branch_id: branch?.id || Number(staff.branch_location_id) || 1,
        branch_name: branch?.location_name || staff.branch_name || 'Main Branch',
        date: cleanDate,
        month: cleanMonth,
        status,
        check_in_time: effectiveIn,
        check_out_time: effectiveOut,
        work_hours: workHours,
        source: 'manual',
        last_login_time: '',
        remarks: String(remarks || '').trim() || `Marked ${status} manually`,
        updated_by: req.auth?.user?.full_name || 'Admin',
        updated_at: iso
      };
      store.staffAttendance.unshift(record);
    }

    persistStore();
    return res.json({
      message: `Attendance updated for ${staff.full_name} (${cleanDate}: ${status}).`,
      record
    });
  } catch (err) {
    console.error('[MRT Gold Staff] Attendance save error:', err);
    return res.status(500).json({ error: 'Failed to save attendance record.' });
  }
});

// GET /api/staff/salary-slips
router.get('/salary-slips', (req, res) => {
  try {
    const store = getStore();
    ensureStaffHrCollections(store);
    const { month = '', staff_id = '', branch_id = '' } = req.query || {};
    const { month: currentMonth } = getIstDateParts(new Date());
    const cleanMonth = /^\d{4}-\d{2}$/.test(String(month || '').trim()) ? String(month).trim() : currentMonth;

    const targetStaff = (store.staff || []).filter((s) => {
      if (staff_id && staff_id !== 'all' && Number(s.id) !== Number(staff_id)) return false;
      if (branch_id && branch_id !== 'all' && Number(s.branch_location_id) !== Number(branch_id)) return false;
      return true;
    });

    const slips = targetStaff.map((s) => computeStaffMonthlySalary(store, s, cleanMonth));
    return res.json({ month: cleanMonth, slips });
  } catch (err) {
    console.error('[MRT Gold Staff] Salary slip fetch error:', err);
    return res.status(500).json({ error: 'Failed to compute salary slips.' });
  }
});

// POST /api/staff/salary-slips — Generate, finalize, or mark Paid a staff Salary Slip
router.post('/salary-slips', requireCrudPermission('staff', 'edit'), (req, res) => {
  try {
    const store = getStore();
    ensureStaffHrCollections(store);
    const { date: todayDate, month: currentMonth, iso } = getIstDateParts(new Date());
    const {
      staff_id,
      month = currentMonth,
      base_salary,
      working_days,
      payable_days,
      allowances = 0,
      incentives = 0,
      deductions = 0,
      advance_adjusted = 0,
      payment_mode = 'bank',
      status = 'Generated',
      post_to_accounts = false,
      company_id = 1,
      remarks = ''
    } = req.body || {};

    const staff = (store.staff || []).find((s) => Number(s.id) === Number(staff_id));
    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found.' });
    }

    const cleanMonth = /^\d{4}-\d{2}$/.test(String(month || '').trim()) ? String(month).trim() : currentMonth;
    const computed = computeStaffMonthlySalary(store, staff, cleanMonth, {
      base_salary,
      working_days,
      payable_days,
      allowances,
      incentives,
      deductions,
      advance_adjusted,
      payment_mode: normalizePaymentMode(payment_mode),
      status: status === 'Paid' ? 'Paid' : 'Generated',
      remarks
    });

    let existingIdx = store.staffSalarySlips.findIndex(
      (sl) => Number(sl.staff_id) === Number(staff.id) && sl.month === cleanMonth
    );

    const savedSlip = {
      ...computed,
      id: existingIdx >= 0
        ? store.staffSalarySlips[existingIdx].id
        : (store.staffSalarySlips.length > 0
          ? Math.max(...store.staffSalarySlips.map((sl) => Number(sl.id) || 0)) + 1
          : 1),
      generated_by: req.auth?.user?.full_name || 'Admin',
      generated_at: existingIdx >= 0 ? (store.staffSalarySlips[existingIdx].generated_at || iso) : iso,
      paid_at: status === 'Paid' ? iso : (existingIdx >= 0 ? store.staffSalarySlips[existingIdx].paid_at : null)
    };

    if (existingIdx >= 0) {
      store.staffSalarySlips[existingIdx] = savedSlip;
    } else {
      store.staffSalarySlips.unshift(savedSlip);
    }

    // Optional Accounts expense voucher posting when Paid & requested
    if (status === 'Paid' && post_to_accounts && savedSlip.net_payable > 0 && !savedSlip.voucher_posted) {
      if (!Array.isArray(store.vouchers)) store.vouchers = [];
      if (!Array.isArray(store.ledgers)) store.ledgers = [];
      const co = getCompanyById(store, company_id);
      const cleanMode = normalizePaymentMode(payment_mode);
      const scopedLedgers = store.ledgers.filter((l) => (Number(l.company_id) || 1) === co.id);
      const payLedger = resolveSettlementLedger(scopedLedgers.length > 0 ? scopedLedgers : store.ledgers, cleanMode);
      const expLedger = (scopedLedgers.length > 0 ? scopedLedgers : store.ledgers).find((l) =>
        String(l.type || '').toLowerCase() === 'expense'
      );

      if (payLedger) {
        payLedger.current_balance = Number(payLedger.current_balance || 0) - savedSlip.net_payable;
      }
      if (expLedger) {
        expLedger.current_balance = Number(expLedger.current_balance || 0) + savedSlip.net_payable;
      }

      const nextVId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => Number(v.id) || 0)) + 1 : 1;
      const vPrefix = String(co.voucher_prefix || store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      store.vouchers.unshift({
        id: nextVId,
        company_id: co.id,
        company_name: co.company_name,
        voucher_no: `${vPrefix}-SAL-${new Date().getFullYear()}-${String(nextVId).padStart(3, '0')}`,
        date: todayDate,
        type: 'Payment',
        debit_ledger: expLedger?.name || 'Staff Salary & Payroll Expense',
        credit_ledger: payLedger?.name || 'Bank Current A/c',
        amount: savedSlip.net_payable,
        mode: formatPaymentModeLabel(cleanMode),
        ref_no: savedSlip.slip_no,
        party: `${staff.full_name} (${staff.staff_code})`,
        narration: `Staff Salary Paid for ${cleanMonth} (${savedSlip.payable_days}/${savedSlip.working_days} days)`
      });
      savedSlip.voucher_posted = true;
    }

    persistStore();
    return res.json({
      message: `Salary Slip ${savedSlip.slip_no} (${savedSlip.status}) saved for ${staff.full_name}.`,
      slip: savedSlip
    });
  } catch (err) {
    console.error('[MRT Gold Staff] Salary slip save error:', err);
    return res.status(500).json({ error: 'Failed to generate salary slip.' });
  }
});

// GET /api/staff/login-history
router.get('/login-history', (req, res) => {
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
          String(log.branch_name || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
    return res.json({ logs });
  } catch (err) {
    console.error('[MRT Gold Staff] Login history error:', err);
    return res.status(500).json({ error: 'Failed to load login history.' });
  }
});

// PUT /api/staff/:id — Update staff member details, optional password, role, window, branch, CRUD permissions
router.put('/:id', requireCrudPermission('staff', 'edit'), (req, res) => {
  try {
    const id = Number(req.params.id);
    const store = getStore();
    const staff = (store.staff || []).find((s) => s.id === id);

    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found.' });
    }

    const {
      full_name,
      username,
      password,
      role,
      phone,
      branch_location_id,
      all_branches,
      login_from_time,
      login_to_time,
      permissions,
      crud_permissions,
      allowed_company_ids,
      monthly_salary,
      is_active
    } = req.body || {};

    if (username !== undefined) {
      const cleanUsername = String(username).trim();
      if (!/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUsername)) {
        return res.status(400).json({ error: 'Username must be 3–40 characters (letters, numbers, ., _, -).' });
      }
      const duplicate = store.staff.some(
        (s) => s.id !== id && s.username.toLowerCase() === cleanUsername.toLowerCase()
      );
      if (duplicate) {
        return res.status(409).json({ error: `Username "${cleanUsername}" is already in use.` });
      }
      staff.username = cleanUsername;
    }

    if (full_name !== undefined) {
      const cleanName = String(full_name).trim();
      if (!cleanName) return res.status(400).json({ error: 'Staff full name cannot be empty.' });
      staff.full_name = cleanName;
    }

    if (typeof password === 'string' && password.length > 0) {
      if (password.length < 4) {
        return res.status(400).json({ error: 'New password must be at least 4 characters.' });
      }
      staff.password_hash = hashPassword(password);
    }

    if (role !== undefined) {
      if (!VALID_ROLES.includes(role)) {
        return res.status(400).json({ error: `Invalid role. Must be one of: ${VALID_ROLES.join(', ')}.` });
      }
      staff.role = role;
    }

    if (phone !== undefined) {
      const cleanPhone = String(phone).replace(/\D/g, '');
      if (cleanPhone && cleanPhone.length !== 10) {
        return res.status(400).json({ error: 'Mobile number must be strictly 10 numeric digits.' });
      }
      staff.phone = cleanPhone;
    }

    if (branch_location_id !== undefined) {
      const branch = (store.locations || []).find((l) => l.id === Number(branch_location_id));
      if (!branch) {
        return res.status(400).json({ error: 'Selected branch location not found.' });
      }
      staff.branch_location_id = branch.id;
      staff.branch_name = branch.location_name;
    }

    if (all_branches !== undefined) {
      staff.all_branches = staff.role === 'Super Admin' ? true : Boolean(all_branches);
    }

    if (login_from_time !== undefined) {
      if (!TIME_REGEX.test(String(login_from_time))) {
        return res.status(400).json({ error: 'Login From Time must be valid HH:MM.' });
      }
      staff.login_from_time = String(login_from_time);
    }

    if (login_to_time !== undefined) {
      if (!TIME_REGEX.test(String(login_to_time))) {
        return res.status(400).json({ error: 'Login To Time must be valid HH:MM.' });
      }
      staff.login_to_time = String(login_to_time);
    }

    if (crud_permissions && typeof crud_permissions === 'object') {
      const normalizedCrud = normalizeCrudPermissions(crud_permissions, staff.role);
      if (!hasAnyCrudPermission(normalizedCrud)) {
        return res.status(400).json({ error: 'Staff must have at least one screen access permission.' });
      }
      staff.crud_permissions = normalizedCrud;
      staff.permissions = deriveLegacyPermissionsFromCrud(normalizedCrud);
    } else if (Array.isArray(permissions)) {
      const filtered = permissions.filter((p) => ALL_MODULE_PERMISSIONS.includes(p));
      if (filtered.length === 0) {
        return res.status(400).json({ error: 'Staff must have at least one screen access permission.' });
      }
      staff.permissions = filtered;
      staff.crud_permissions = normalizeCrudPermissions(null, staff.role, filtered);
    }

    if (Array.isArray(allowed_company_ids)) {
      const allCompanyIds = (store.companies || []).map((c) => c.id);
      const validIds = allowed_company_ids.map((cid) => Number(cid)).filter((cid) => allCompanyIds.includes(cid));
      if (validIds.length === 0 && staff.role !== 'Super Admin') {
        return res.status(400).json({ error: 'Staff must be assigned at least one permitted Company Account.' });
      }
      staff.allowed_company_ids = staff.role === 'Super Admin' ? allCompanyIds : validIds;
    }

    if (monthly_salary !== undefined) {
      staff.monthly_salary = Math.max(0, Number(monthly_salary) || 0);
    }

    if (is_active !== undefined) {
      if (Number(is_active) === 0 && req.auth?.user?.id === id) {
        return res.status(400).json({ error: 'You cannot deactivate your own active session account.' });
      }
      staff.is_active = Number(is_active) === 1 ? 1 : 0;
    }

    persistStore();
    return res.json({
      message: `Staff account "${staff.full_name}" updated successfully.`,
      staff: sanitizeStaff(staff, store.locations || [], store.companies || [])
    });
  } catch (err) {
    console.error('[MRT Gold Staff] Update error:', err);
    return res.status(500).json({ error: 'Failed to update staff member.' });
  }
});

// DELETE /api/staff/:id
router.delete('/:id', requireCrudPermission('staff', 'delete'), (req, res) => {
  try {
    const id = Number(req.params.id);
    const store = getStore();
    const index = (store.staff || []).findIndex((s) => s.id === id);

    if (index === -1) {
      return res.status(404).json({ error: 'Staff member not found.' });
    }

    if (req.auth?.user?.id === id) {
      return res.status(400).json({ error: 'You cannot delete the currently signed-in account.' });
    }

    const target = store.staff[index];
    const remainingAdmins = store.staff.filter(
      (s) => s.id !== id && Number(s.is_active) === 1 && (s.role === 'Super Admin' || s.role === 'Admin')
    );
    if ((target.role === 'Super Admin' || target.role === 'Admin') && remainingAdmins.length === 0) {
      return res.status(400).json({ error: 'Cannot delete the last active Admin / Super Admin account.' });
    }

    store.staff.splice(index, 1);
    persistStore();
    return res.json({ message: `Staff member "${target.full_name}" deleted.` });
  } catch (err) {
    console.error('[MRT Gold Staff] Delete error:', err);
    return res.status(500).json({ error: 'Failed to delete staff member.' });
  }
});

export default router;
