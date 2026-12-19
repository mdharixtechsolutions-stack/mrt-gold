/**
 * Shared Staff Login History, Auto-Attendance & Salary Slip Helpers
 */
import { persistStore } from '../db.js';

const APP_TIMEZONE = process.env.APP_TIMEZONE || 'Asia/Kolkata';

const ROLE_BASE_SALARIES = {
  'Super Admin': 50000,
  'Admin': 45000,
  'Manager': 35000,
  'Office Staff': 22000,
  'Cashier': 20000
};

export function getDefaultSalaryForRole(role = 'Office Staff') {
  return ROLE_BASE_SALARIES[role] || 20000;
}

export function ensureStaffHrCollections(store) {
  if (!Array.isArray(store.staffLoginLogs)) store.staffLoginLogs = [];
  if (!Array.isArray(store.staffAttendance)) store.staffAttendance = [];
  if (!Array.isArray(store.staffSalarySlips)) store.staffSalarySlips = [];
}

export function getIstDateParts(dateObj = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: APP_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).formatToParts(dateObj);

    const map = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    const hour = map.hour === '24' ? '00' : map.hour;
    const date = `${map.year}-${map.month}-${map.day}`;
    const month = `${map.year}-${map.month}`;
    const shortTime = `${hour}:${map.minute}`;
    const time = `${hour}:${map.minute}:${map.second}`;
    return { date, month, time, shortTime, iso: dateObj.toISOString() };
  } catch {
    const iso = dateObj.toISOString();
    return {
      date: iso.slice(0, 10),
      month: iso.slice(0, 7),
      time: iso.slice(11, 19),
      shortTime: iso.slice(11, 16),
      iso
    };
  }
}

export function computeWorkHours(checkIn = '', checkOut = '') {
  if (!checkIn || !checkOut) return 0;
  const parseMinutes = (t) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(t).trim());
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  };
  const inM = parseMinutes(checkIn);
  const outM = parseMinutes(checkOut);
  if (inM === null || outM === null || outM <= inM) return 0;
  return Number(((outM - inM) / 60).toFixed(2));
}

function detectDeviceSummary(userAgent = '', explicitSource = '') {
  const ua = String(userAgent || '');
  const isMobile = /android|iphone|ipad|mobile|capacitor|cordova/i.test(ua);
  const source = explicitSource || (isMobile ? 'Mobile App / Browser' : 'Web Browser');
  let browser = 'Web Client';
  if (/edg/i.test(ua)) browser = 'Microsoft Edge';
  else if (/chrome|crios/i.test(ua)) browser = 'Google Chrome';
  else if (/firefox/i.test(ua)) browser = 'Mozilla Firefox';
  else if (/safari/i.test(ua)) browser = 'Safari';
  else if (/node|undici|fetch/i.test(ua)) browser = 'API / Terminal Sync';
  return {
    source,
    device: isMobile ? `Mobile (${browser})` : `Desktop (${browser})`
  };
}

/**
 * Records a staff login log entry and automatically marks Present attendance
 * on the staff member's first successful login of the day.
 */
export function recordStaffLoginAndAutoAttendance(
  store,
  { staff, branch, ipAddress = '', userAgent = '', source = '', status = 'success' } = {}
) {
  if (!store || !staff) return { loginLog: null, attendance: null, attendanceCreated: false };
  ensureStaffHrCollections(store);

  const { date, month, time, shortTime, iso } = getIstDateParts(new Date());
  const { source: resolvedSource, device } = detectDeviceSummary(userAgent, source);

  const nextLogId =
    store.staffLoginLogs.length > 0
      ? Math.max(...store.staffLoginLogs.map((l) => Number(l.id) || 0)) + 1
      : 1;

  let attendanceRecord = null;
  let attendanceCreated = false;

  if (status === 'success') {
    attendanceRecord = store.staffAttendance.find(
      (a) => Number(a.staff_id) === Number(staff.id) && a.date === date
    );

    if (!attendanceRecord) {
      const nextAttId =
        store.staffAttendance.length > 0
          ? Math.max(...store.staffAttendance.map((a) => Number(a.id) || 0)) + 1
          : 1;
      attendanceRecord = {
        id: nextAttId,
        staff_id: Number(staff.id),
        staff_code: staff.staff_code || `STF-${String(staff.id).padStart(2, '0')}`,
        full_name: staff.full_name || staff.username,
        role: staff.role || 'Office Staff',
        branch_id: branch?.id || Number(staff.branch_location_id) || 1,
        branch_name: branch?.location_name || staff.branch_name || 'Main Branch',
        date,
        month,
        status: 'Present',
        check_in_time: shortTime,
        check_out_time: '',
        work_hours: 0,
        source: 'auto_login',
        last_login_time: shortTime,
        remarks: `Auto-marked Present on first login (${shortTime} IST)`,
        updated_by: 'System (Auto Login)',
        updated_at: iso
      };
      store.staffAttendance.unshift(attendanceRecord);
      attendanceCreated = true;
    } else {
      attendanceRecord.last_login_time = shortTime;
      if (!attendanceRecord.check_in_time && attendanceRecord.status !== 'Absent' && attendanceRecord.status !== 'Leave') {
        attendanceRecord.check_in_time = shortTime;
      }
      attendanceRecord.updated_at = iso;
    }
  }

  const loginLog = {
    id: nextLogId,
    staff_id: Number(staff.id),
    staff_code: staff.staff_code || `STF-${String(staff.id).padStart(2, '0')}`,
    username: staff.username,
    full_name: staff.full_name || staff.username,
    role: staff.role || 'Office Staff',
    branch_id: branch?.id || Number(staff.branch_location_id) || 1,
    branch_name: branch?.location_name || staff.branch_name || 'Main Branch',
    login_date: date,
    login_month: month,
    login_time: time,
    login_at: iso,
    source: resolvedSource,
    device,
    ip_address: String(ipAddress || '').slice(0, 64),
    attendance_auto_marked: attendanceCreated,
    status
  };

  store.staffLoginLogs.unshift(loginLog);
  if (store.staffLoginLogs.length > 2000) {
    store.staffLoginLogs.length = 2000;
  }

  persistStore();
  return { loginLog, attendance: attendanceRecord, attendanceCreated };
}

/**
 * Computes monthly salary slip summary for a single staff member from attendance logs.
 */
export function computeStaffMonthlySalary(store, staff, targetMonth, overrides = {}) {
  ensureStaffHrCollections(store);
  const { month: currentMonth } = getIstDateParts(new Date());
  const cleanMonth = /^\d{4}-\d{2}$/.test(String(targetMonth || '').trim())
    ? String(targetMonth).trim()
    : currentMonth;

  const [yStr, mStr] = cleanMonth.split('-');
  const yearNum = Number(yStr) || new Date().getFullYear();
  const monthNum = Number(mStr) || (new Date().getMonth() + 1);
  const daysInMonth = new Date(yearNum, monthNum, 0).getDate() || 30;

  const existingSlip = store.staffSalarySlips.find(
    (s) => Number(s.staff_id) === Number(staff.id) && s.month === cleanMonth
  );

  const monthRecords = store.staffAttendance.filter(
    (a) => Number(a.staff_id) === Number(staff.id) && String(a.date || '').startsWith(cleanMonth)
  );

  let presentDays = 0;
  let halfDays = 0;
  let leaveDays = 0;
  let absentDays = 0;
  let autoLoginDays = 0;

  for (const rec of monthRecords) {
    if (rec.status === 'Present') presentDays += 1;
    else if (rec.status === 'Half Day') halfDays += 1;
    else if (rec.status === 'Leave') leaveDays += 1;
    else if (rec.status === 'Absent') absentDays += 1;
    if (rec.source === 'auto_login') autoLoginDays += 1;
  }

  const workingDays = Math.max(
    1,
    Number(overrides.working_days ?? existingSlip?.working_days ?? daysInMonth)
  );
  const payableDays =
    overrides.payable_days !== undefined
      ? Math.max(0, Number(overrides.payable_days) || 0)
      : Number((presentDays + halfDays * 0.5).toFixed(2));

  const baseSalary = Math.max(
    0,
    Number(
      overrides.base_salary ??
      existingSlip?.base_salary ??
      staff.monthly_salary ??
      getDefaultSalaryForRole(staff.role)
    )
  );
  const perDayRate = Number((baseSalary / workingDays).toFixed(2));
  const earnedBasic = Math.round((baseSalary / workingDays) * payableDays);

  const allowances = Math.max(0, Math.round(Number(overrides.allowances ?? existingSlip?.allowances ?? 0)));
  const incentives = Math.max(0, Math.round(Number(overrides.incentives ?? existingSlip?.incentives ?? 0)));
  const deductions = Math.max(0, Math.round(Number(overrides.deductions ?? existingSlip?.deductions ?? 0)));
  const advanceAdjusted = Math.max(
    0,
    Math.round(Number(overrides.advance_adjusted ?? existingSlip?.advance_adjusted ?? 0))
  );

  const grossSalary = earnedBasic + allowances + incentives;
  const totalDeductions = deductions + advanceAdjusted;
  const netPayable = Math.max(0, grossSalary - totalDeductions);

  const branch = (store.locations || []).find((l) => Number(l.id) === Number(staff.branch_location_id));

  return {
    id: existingSlip?.id || null,
    slip_no: existingSlip?.slip_no || `PAY-${cleanMonth.replace('-', '')}-${staff.staff_code || staff.id}`,
    staff_id: Number(staff.id),
    staff_code: staff.staff_code,
    full_name: staff.full_name,
    username: staff.username,
    role: staff.role,
    branch_id: Number(staff.branch_location_id) || 1,
    branch_name: branch?.location_name || staff.branch_name || 'Main Branch',
    month: cleanMonth,
    working_days: workingDays,
    present_days: presentDays,
    half_days: halfDays,
    leave_days: leaveDays,
    absent_days: absentDays,
    auto_login_days: autoLoginDays,
    payable_days: payableDays,
    base_salary: baseSalary,
    per_day_rate: perDayRate,
    earned_basic: earnedBasic,
    allowances,
    incentives,
    gross_salary: grossSalary,
    deductions,
    advance_adjusted: advanceAdjusted,
    total_deductions: totalDeductions,
    net_payable: netPayable,
    payment_mode: overrides.payment_mode || existingSlip?.payment_mode || 'bank',
    status: overrides.status || existingSlip?.status || 'Auto-Computed',
    remarks: overrides.remarks !== undefined ? overrides.remarks : (existingSlip?.remarks || ''),
    generated_by: existingSlip?.generated_by || null,
    generated_at: existingSlip?.generated_at || null,
    paid_at: existingSlip?.paid_at || null
  };
}
