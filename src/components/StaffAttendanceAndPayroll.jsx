import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CalendarCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Download,
  Printer,
  Edit3,
  Receipt,
  Building2,
  Users,
  Wallet
} from 'lucide-react';
import { api } from '../services/api.js';
import { exportToExcelCSV } from '../utils/exportUtils.js';
import { canDo } from '../utils/permissions.js';

function getTodayIso() {
  return new Date().toISOString().split('T')[0];
}

function getCurrentMonthIso() {
  return new Date().toISOString().slice(0, 7);
}

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

function getAttendanceBadge(status) {
  switch (status) {
    case 'Present':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Half Day':
      return 'bg-amber-50 text-amber-900 border-amber-200';
    case 'Leave':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'Absent':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function StaffAttendanceView({ locations = [], authUser = null, onBanner = null }) {
  const canEdit = canDo(authUser, 'staff', 'edit') || canDo(authUser, 'staff', 'create');
  const [viewMode, setViewMode] = useState('daily'); // 'daily' | 'monthly'
  const [selectedDate, setSelectedDate] = useState(getTodayIso());
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthIso());
  const [selectedBranch, setSelectedBranch] = useState('all');
  const [selectedStaffId, setSelectedStaffId] = useState('all');

  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [summary, setSummary] = useState({
    totalStaff: 0,
    presentCount: 0,
    halfDayCount: 0,
    leaveCount: 0,
    absentCount: 0,
    autoLoginCount: 0
  });
  const [error, setError] = useState('');

  // Manual attendance edit modal state
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    staff_id: '',
    date: getTodayIso(),
    status: 'Present',
    check_in_time: '09:30',
    check_out_time: '',
    remarks: ''
  });
  const [saving, setSaving] = useState(false);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params =
        viewMode === 'daily'
          ? { date: selectedDate, staff_id: selectedStaffId, branch_id: selectedBranch }
          : { month: selectedMonth, staff_id: selectedStaffId, branch_id: selectedBranch };
      const res = await api.getStaffAttendance(params);
      setRecords(Array.isArray(res?.records) ? res.records : []);
      if (Array.isArray(res?.staff)) setStaffList(res.staff);
      if (res?.summary) setSummary(res.summary);
    } catch (err) {
      setError(err?.message || 'Unable to load staff attendance.');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [viewMode, selectedDate, selectedMonth, selectedStaffId, selectedBranch]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  // In daily view, merge all active staff so missing logs still have one-click Mark/Override controls
  const dailyRows = useMemo(() => {
    if (viewMode !== 'daily') return records;
    const filteredStaff = staffList.filter((s) => {
      if (selectedBranch !== 'all' && Number(s.branch_location_id) !== Number(selectedBranch)) return false;
      if (selectedStaffId !== 'all' && Number(s.id) !== Number(selectedStaffId)) return false;
      return true;
    });

    if (filteredStaff.length === 0) return records;
    return filteredStaff.map((st) => {
      const existing = records.find((r) => Number(r.staff_id) === Number(st.id) && r.date === selectedDate);
      if (existing) return existing;
      return {
        id: `pending-${st.id}-${selectedDate}`,
        staff_id: st.id,
        staff_code: st.staff_code,
        full_name: st.full_name,
        role: st.role,
        branch_id: st.branch_location_id,
        branch_name: st.branch_name,
        date: selectedDate,
        status: 'Not Logged In',
        check_in_time: '',
        check_out_time: '',
        work_hours: 0,
        source: 'pending',
        remarks: 'Awaiting first login or manual entry'
      };
    });
  }, [viewMode, records, staffList, selectedDate, selectedBranch, selectedStaffId]);

  const handleOpenEdit = (row) => {
    setEditTarget(row);
    setEditForm({
      staff_id: row.staff_id,
      date: row.date || selectedDate,
      status: ['Present', 'Half Day', 'Absent', 'Leave'].includes(row.status) ? row.status : 'Present',
      check_in_time: row.check_in_time || '09:30',
      check_out_time: row.check_out_time || '',
      remarks: row.remarks && row.source !== 'pending' ? row.remarks : ''
    });
  };

  const handleSaveAttendance = async (e) => {
    e.preventDefault();
    if (!editForm.staff_id) return;
    setSaving(true);
    try {
      const res = await api.saveStaffAttendance({
        ...editForm,
        branch_id: editTarget?.branch_id || 1
      });
      setEditTarget(null);
      if (onBanner) onBanner('success', res?.message || 'Attendance saved cleanly.');
      await loadAttendance();
    } catch (err) {
      setError(err?.message || 'Failed to save attendance.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickMark = async (row, nextStatus, setCheckOutNow = false) => {
    const nowHHMM = new Date().toTimeString().slice(0, 5);
    setSaving(true);
    try {
      const res = await api.saveStaffAttendance({
        staff_id: row.staff_id,
        branch_id: row.branch_id || 1,
        date: row.date || selectedDate,
        status: nextStatus,
        check_in_time: row.check_in_time || (nextStatus === 'Present' || nextStatus === 'Half Day' ? nowHHMM : ''),
        check_out_time: setCheckOutNow ? nowHHMM : (row.check_out_time || ''),
        remarks: setCheckOutNow ? `Checked out at ${nowHHMM}` : `Marked ${nextStatus}`
      });
      if (onBanner) onBanner('success', res?.message || `Updated ${row.full_name} to ${nextStatus}`);
      await loadAttendance();
    } catch (err) {
      setError(err?.message || 'Unable to update attendance.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const exportRows = dailyRows.map((r) => ({
      'Date': r.date,
      'Staff Code': r.staff_code,
      'Staff Name': r.full_name,
      'Role': r.role,
      'Branch': r.branch_name,
      'Status': r.status,
      'Check-In': r.check_in_time || '—',
      'Check-Out': r.check_out_time || '—',
      'Hours': r.work_hours || 0,
      'Marked Source': r.source === 'auto_login' ? 'Auto Login' : r.source === 'manual' ? 'Manual Entry' : 'Pending',
      'Remarks': r.remarks || ''
    }));
    exportToExcelCSV(exportRows, `Staff_Attendance_${viewMode === 'daily' ? selectedDate : selectedMonth}`);
  };

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="print:hidden grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-slate-500 block">Active Staff</span>
          <strong className="text-xl font-black font-mono text-slate-900 mt-0.5 block">{summary.totalStaff}</strong>
        </div>
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-emerald-800 block">Present</span>
          <strong className="text-xl font-black font-mono text-emerald-900 mt-0.5 block">{summary.presentCount}</strong>
        </div>
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-3.5 shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-indigo-800 block">Auto Login Marked</span>
          <strong className="text-xl font-black font-mono text-indigo-950 mt-0.5 block">{summary.autoLoginCount}</strong>
        </div>
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-amber-800 block">Half Day</span>
          <strong className="text-xl font-black font-mono text-amber-950 mt-0.5 block">{summary.halfDayCount}</strong>
        </div>
        <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-3.5 shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-blue-800 block">On Leave</span>
          <strong className="text-xl font-black font-mono text-blue-900 mt-0.5 block">{summary.leaveCount}</strong>
        </div>
        <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-3.5 shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-rose-800 block">Absent</span>
          <strong className="text-xl font-black font-mono text-rose-900 mt-0.5 block">{summary.absentCount}</strong>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${viewMode === 'daily' ? 'bg-[#0B1B3B] text-white' : 'text-slate-600'}`}
            >
              Daily Roster
            </button>
            <button
              type="button"
              onClick={() => setViewMode('monthly')}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${viewMode === 'monthly' ? 'bg-[#0B1B3B] text-white' : 'text-slate-600'}`}
            >
              Monthly Log
            </button>
          </div>

          {viewMode === 'daily' ? (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 font-mono font-bold text-slate-900"
            />
          ) : (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 font-mono font-bold text-slate-900"
            />
          )}

          <select
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 font-semibold text-slate-800"
          >
            <option value="all">All Branches</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>{loc.location_name}</option>
            ))}
          </select>

          <select
            value={selectedStaffId}
            onChange={(e) => setSelectedStaffId(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 font-semibold text-slate-800"
          >
            <option value="all">All Staff</option>
            {staffList.map((st) => (
              <option key={st.id} value={st.id}>{st.full_name} ({st.staff_code})</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAttendance}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="print:hidden px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Printable Attendance Table */}
      <div
        id="MRT Gold-register-print"
        className="MRT Gold-register-print bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden print:border-none print:shadow-none"
      >
        <div className="hidden print:block text-center border-b-2 border-slate-900 pb-3 mb-3">
          <div className="text-base font-black uppercase">STAFF ATTENDANCE &amp; LOGIN CHECK-IN REGISTER</div>
          <div className="text-[10px] font-mono text-slate-600">
            Period: {viewMode === 'daily' ? selectedDate : selectedMonth} | Records: {dailyRows.length}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="p-3">Date</th>
                <th className="p-3">Staff Member</th>
                <th className="p-3">Branch</th>
                <th className="p-3 text-center">Check-In</th>
                <th className="p-3 text-center">Check-Out</th>
                <th className="p-3 text-center">Source</th>
                <th className="p-3 text-center">Status</th>
                {canEdit && <th className="p-3 text-right print:hidden">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && dailyRows.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 8 : 7} className="p-10 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-600" />
                    Loading staff attendance records...
                  </td>
                </tr>
              ) : dailyRows.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 8 : 7} className="p-10 text-center text-slate-500">
                    No attendance records found for the selected filter. Staff first login of the day automatically marks Present attendance.
                  </td>
                </tr>
              ) : (
                dailyRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3 font-mono text-slate-700 whitespace-nowrap">{row.date}</td>
                    <td className="p-3">
                      <span className="font-bold text-slate-900 block">{row.full_name}</span>
                      <span className="text-[11px] font-mono text-slate-500">{row.staff_code} · {row.role}</span>
                    </td>
                    <td className="p-3 text-slate-700">{row.branch_name || 'Main Branch'}</td>
                    <td className="p-3 text-center font-mono font-bold text-slate-900">
                      {row.check_in_time || '—'}
                    </td>
                    <td className="p-3 text-center font-mono text-slate-700">
                      {row.check_out_time ? (
                        <span>{row.check_out_time} {row.work_hours > 0 ? `(${row.work_hours}h)` : ''}</span>
                      ) : '—'}
                    </td>
                    <td className="p-3 text-center">
                      {row.source === 'auto_login' ? (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold">
                          Auto Login
                        </span>
                      ) : row.source === 'manual' ? (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
                          Manual
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-50 text-slate-400 border border-slate-200 text-[10px] font-semibold">
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${getAttendanceBadge(row.status)}`}>
                        {row.status}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="p-3 text-right print:hidden whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {row.status !== 'Present' && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleQuickMark(row, 'Present')}
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold cursor-pointer"
                            >
                              Present
                            </button>
                          )}
                          {row.status === 'Present' && !row.check_out_time && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleQuickMark(row, 'Present', true)}
                              className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-bold cursor-pointer"
                            >
                              Check-Out
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(row)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="Adjust Status / Timings"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust / Manual Attendance Modal */}
      {editTarget && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0B1B3B] text-white flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-sm">Update Attendance — {editTarget.full_name}</h3>
                <p className="text-[11px] text-blue-200">{editTarget.staff_code} · Date: {editForm.date}</p>
              </div>
              <button type="button" onClick={() => setEditTarget(null)} className="text-blue-200 hover:text-white p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAttendance} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Attendance Status *</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
                >
                  <option value="Present">Present (Full Day)</option>
                  <option value="Half Day">Half Day (0.5 Day)</option>
                  <option value="Leave">Approved Leave</option>
                  <option value="Absent">Absent</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Check-In (HH:MM)</label>
                  <input
                    type="time"
                    value={editForm.check_in_time}
                    onChange={(e) => setEditForm({ ...editForm, check_in_time: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Check-Out (HH:MM)</label>
                  <input
                    type="time"
                    value={editForm.check_out_time}
                    onChange={(e) => setEditForm({ ...editForm, check_out_time: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={editForm.remarks}
                  onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })}
                  placeholder="Shift note or leave reason..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setEditTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold cursor-pointer">
                  {saving ? 'Saving...' : 'Save Attendance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function StaffSalarySlipView({ locations = [], authUser = null, companyProfile = {}, onBanner = null, onRefreshData = null }) {
  const canEdit = canDo(authUser, 'staff', 'edit') || canDo(authUser, 'staff', 'create');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthIso());
  const [selectedBranch, setSelectedBranch] = useState('all');
  const [slips, setSlips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Adjust / Generate Modal
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    base_salary: 0,
    working_days: 30,
    payable_days: 0,
    allowances: 0,
    incentives: 0,
    deductions: 0,
    advance_adjusted: 0,
    payment_mode: 'bank',
    status: 'Generated',
    post_to_accounts: true,
    remarks: ''
  });
  const [saving, setSaving] = useState(false);

  // Printable Payslip Modal
  const [printSlip, setPrintSlip] = useState(null);

  const loadSlips = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getSalarySlips({ month: selectedMonth, branch_id: selectedBranch });
      setSlips(Array.isArray(res?.slips) ? res.slips : []);
    } catch (err) {
      setError(err?.message || 'Unable to compute salary slips.');
      setSlips([]);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, selectedBranch]);

  useEffect(() => {
    loadSlips();
  }, [loadSlips]);

  const totals = useMemo(() => {
    return slips.reduce(
      (acc, s) => ({
        baseTotal: acc.baseTotal + Number(s.base_salary || 0),
        grossTotal: acc.grossTotal + Number(s.gross_salary || 0),
        netTotal: acc.netTotal + Number(s.net_payable || 0),
        paidCount: acc.paidCount + (s.status === 'Paid' ? 1 : 0)
      }),
      { baseTotal: 0, grossTotal: 0, netTotal: 0, paidCount: 0 }
    );
  }, [slips]);

  const openAdjustModal = (slip) => {
    setAdjustTarget(slip);
    setAdjustForm({
      base_salary: Number(slip.base_salary || 0),
      working_days: Number(slip.working_days || 30),
      payable_days: Number(slip.payable_days || 0),
      allowances: Number(slip.allowances || 0),
      incentives: Number(slip.incentives || 0),
      deductions: Number(slip.deductions || 0),
      advance_adjusted: Number(slip.advance_adjusted || 0),
      payment_mode: slip.payment_mode || 'bank',
      status: slip.status === 'Paid' ? 'Paid' : 'Generated',
      post_to_accounts: false,
      remarks: slip.remarks || ''
    });
  };

  const liveAdjustPreview = useMemo(() => {
    const wd = Math.max(1, Number(adjustForm.working_days) || 30);
    const pd = Math.max(0, Number(adjustForm.payable_days) || 0);
    const bs = Math.max(0, Number(adjustForm.base_salary) || 0);
    const earned = Math.round((bs / wd) * pd);
    const gross = earned + (Number(adjustForm.allowances) || 0) + (Number(adjustForm.incentives) || 0);
    const ded = (Number(adjustForm.deductions) || 0) + (Number(adjustForm.advance_adjusted) || 0);
    return { earned, gross, ded, net: Math.max(0, gross - ded) };
  }, [adjustForm]);

  const handleSaveSlip = async (e) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setSaving(true);
    try {
      const res = await api.generateSalarySlip({
        staff_id: adjustTarget.staff_id,
        branch_id: adjustTarget.branch_id,
        month: selectedMonth,
        ...adjustForm
      });
      setAdjustTarget(null);
      if (res?.slip) setPrintSlip(res.slip);
      if (onBanner) onBanner('success', res?.message || 'Salary slip generated.');
      await loadSlips();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      setError(err?.message || 'Failed to generate salary slip.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const rows = slips.map((s) => ({
      'Slip No': s.slip_no,
      'Month': s.month,
      'Staff Code': s.staff_code,
      'Staff Name': s.full_name,
      'Role': s.role,
      'Branch': s.branch_name,
      'Base Salary': s.base_salary,
      'Working Days': s.working_days,
      'Present Days': s.present_days,
      'Half Days': s.half_days,
      'Payable Days': s.payable_days,
      'Earned Basic': s.earned_basic,
      'Allowances + Incentives': Number(s.allowances || 0) + Number(s.incentives || 0),
      'Deductions + Advance': Number(s.total_deductions || 0),
      'Net Payable': s.net_payable,
      'Status': s.status
    }));
    exportToExcelCSV(rows, `Salary_Slips_${selectedMonth}`);
  };

  return (
    <div className="space-y-4">
      {/* Payroll KPI Strip */}
      <div className="print:hidden grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-slate-500 block">Staff in Payroll ({selectedMonth})</span>
          <strong className="text-xl font-black font-mono text-slate-900 mt-0.5 block">{slips.length}</strong>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-slate-500 block">Total Base Salary Pool</span>
          <strong className="text-xl font-black font-mono text-slate-900 mt-0.5 block">{formatINR(totals.baseTotal)}</strong>
        </div>
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-emerald-800 block">Attendance-Driven Net Payable</span>
          <strong className="text-xl font-black font-mono text-emerald-900 mt-0.5 block">{formatINR(totals.netTotal)}</strong>
        </div>
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-indigo-800 block">Slips Marked Paid</span>
          <strong className="text-xl font-black font-mono text-indigo-950 mt-0.5 block">{totals.paidCount} / {slips.length}</strong>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5">
            <span className="font-bold text-slate-600">Payroll Month:</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent font-mono font-bold text-slate-900 focus:outline-none"
            />
          </label>
          <select
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-semibold text-slate-800"
          >
            <option value="all">All Branches</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>{loc.location_name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadSlips}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Recompute</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="print:hidden px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Salary Slips Table */}
      <div className="print:hidden bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="p-3">Staff &amp; Branch</th>
                <th className="p-3 text-right">Base Salary</th>
                <th className="p-3 text-center">Attendance (Days)</th>
                <th className="p-3 text-right">Earned + Add</th>
                <th className="p-3 text-right">Deductions</th>
                <th className="p-3 text-right">Net Payable</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && slips.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-600" />
                    Calculating monthly salary slips from login &amp; attendance records...
                  </td>
                </tr>
              ) : slips.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-slate-500">
                    No staff records match the selected branch filter.
                  </td>
                </tr>
              ) : (
                slips.map((sl) => (
                  <tr key={`${sl.staff_id}-${sl.month}`} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3">
                      <span className="font-bold text-slate-900 block">{sl.full_name}</span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {sl.staff_code} · {sl.role} · {sl.branch_name}
                      </span>
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-slate-800">
                      {formatINR(sl.base_salary)}
                      <span className="text-[10px] text-slate-500 block">{formatINR(sl.per_day_rate)}/day</span>
                    </td>
                    <td className="p-3 text-center font-mono">
                      <strong className="text-emerald-800">{sl.payable_days}</strong> / {sl.working_days}d
                      <span className="text-[10px] text-slate-500 block">
                        P:{sl.present_days} H:{sl.half_days} Auto:{sl.auto_login_days}
                      </span>
                    </td>
                    <td className="p-3 text-right font-mono text-slate-900">
                      {formatINR(sl.gross_salary)}
                      {(sl.allowances > 0 || sl.incentives > 0) && (
                        <span className="text-[10px] text-emerald-700 block">
                          +{formatINR(Number(sl.allowances || 0) + Number(sl.incentives || 0))}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right font-mono text-rose-700">
                      {formatINR(sl.total_deductions)}
                    </td>
                    <td className="p-3 text-right font-mono font-black text-emerald-800 text-sm">
                      {formatINR(sl.net_payable)}
                    </td>
                    <td className="p-3 text-center">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        sl.status === 'Paid'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : sl.status === 'Generated'
                            ? 'bg-amber-50 text-amber-900 border-amber-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}>
                        {sl.status}
                      </span>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openAdjustModal(sl)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-bold cursor-pointer"
                          >
                            Generate
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrintSlip(sl)}
                          className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Slip</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust & Generate Salary Slip Modal */}
      {adjustTarget && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-3.5 bg-[#0B1B3B] text-white flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-sm">Generate Salary Slip — {adjustTarget.full_name}</h3>
                <p className="text-[11px] text-blue-200">{adjustTarget.staff_code} · Month: {selectedMonth}</p>
              </div>
              <button type="button" onClick={() => setAdjustTarget(null)} className="text-blue-200 hover:text-white p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSlip} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Base Salary (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={adjustForm.base_salary}
                    onChange={(e) => setAdjustForm({ ...adjustForm, base_salary: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Working Days</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={adjustForm.working_days}
                    onChange={(e) => setAdjustForm({ ...adjustForm, working_days: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payable Days</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="31"
                    value={adjustForm.payable_days}
                    onChange={(e) => setAdjustForm({ ...adjustForm, payable_days: e.target.value })}
                    className="w-full bg-emerald-50 border border-emerald-300 rounded-xl px-3 py-2 font-mono font-bold text-emerald-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Allowances (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={adjustForm.allowances}
                    onChange={(e) => setAdjustForm({ ...adjustForm, allowances: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Incentives (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={adjustForm.incentives}
                    onChange={(e) => setAdjustForm({ ...adjustForm, incentives: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Deductions (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={adjustForm.deductions}
                    onChange={(e) => setAdjustForm({ ...adjustForm, deductions: e.target.value })}
                    className="w-full bg-rose-50/40 border border-rose-200 rounded-xl px-2.5 py-2 font-mono text-rose-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Advance Adj (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={adjustForm.advance_adjusted}
                    onChange={(e) => setAdjustForm({ ...adjustForm, advance_adjusted: e.target.value })}
                    className="w-full bg-rose-50/40 border border-rose-200 rounded-xl px-2.5 py-2 font-mono text-rose-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Slip Status</label>
                  <select
                    value={adjustForm.status}
                    onChange={(e) => setAdjustForm({ ...adjustForm, status: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
                  >
                    <option value="Generated">Generated (Approved)</option>
                    <option value="Paid">Paid &amp; Settled</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={adjustForm.payment_mode}
                    onChange={(e) => setAdjustForm({ ...adjustForm, payment_mode: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
                  >
                    <option value="bank">Bank Transfer / NEFT</option>
                    <option value="cash">Cash Disbursement</option>
                    <option value="upi">UPI Transfer</option>
                  </select>
                </div>
              </div>

              {adjustForm.status === 'Paid' && (
                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer font-semibold text-amber-950">
                  <input
                    type="checkbox"
                    checked={adjustForm.post_to_accounts}
                    onChange={(e) => setAdjustForm({ ...adjustForm, post_to_accounts: e.target.checked })}
                    className="w-4 h-4 rounded border-amber-400 text-amber-600"
                  />
                  <span>Also post Staff Salary Payment Voucher to Accounts &amp; Cash/Bank Ledger</span>
                </label>
              )}

              <div className="p-3.5 rounded-xl bg-[#0B1B3B] text-white flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-blue-200 block">Net Payable Salary</span>
                  <span className="text-[11px] font-mono text-blue-100">
                    Earned {formatINR(liveAdjustPreview.earned)} + Add - Ded {formatINR(liveAdjustPreview.ded)}
                  </span>
                </div>
                <strong className="text-xl font-black font-mono text-amber-300">
                  {formatINR(liveAdjustPreview.net)}
                </strong>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setAdjustTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold cursor-pointer">
                  {saving ? 'Saving...' : 'Generate & Open Payslip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Standalone Printable Salary Slip Modal */}
      {printSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs overflow-y-auto print:static print:inset-auto print:bg-white print:p-0">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto print:border-none print:shadow-none print:max-w-none print:w-full">
            <div className="print:hidden px-5 py-3 bg-[#0B1B3B] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-amber-400" />
                <span className="font-extrabold text-sm">Official Staff Salary Slip — {printSlip.slip_no}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Payslip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintSlip(null)}
                  className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              id="MRT Gold-print-document"
              data-printable="true"
              className="printable-area p-6 space-y-5 text-xs text-slate-900 bg-white"
            >
              {/* Letterhead */}
              <div className="text-center border-b-2 border-slate-900 pb-3">
                <h2 className="text-lg font-black uppercase tracking-tight text-slate-950">
                  {companyProfile?.company_name || 'MRT GOLD GOLD FINANCE & BANKERS'}
                </h2>
                <p className="text-[11px] text-slate-600">
                  {companyProfile?.address || 'No. 45, Bazaar Road, T. Nagar, Chennai - 600017'}
                </p>
                <div className="mt-2 inline-block px-3 py-0.5 rounded bg-slate-900 text-white text-[10px] font-black uppercase tracking-wider">
                  MONTHLY SALARY PAYSLIP ({printSlip.month})
                </div>
              </div>

              {/* Employee & Attendance Grid */}
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="space-y-1">
                  <div><span className="text-slate-500">Employee Name:</span> <strong>{printSlip.full_name}</strong></div>
                  <div><span className="text-slate-500">Staff ID / Code:</span> <strong className="font-mono">{printSlip.staff_code}</strong></div>
                  <div><span className="text-slate-500">Designation / Role:</span> <strong>{printSlip.role}</strong></div>
                  <div><span className="text-slate-500">Branch:</span> <strong>{printSlip.branch_name}</strong></div>
                </div>
                <div className="space-y-1 text-right font-mono">
                  <div><span className="text-slate-500 font-sans">Payslip No:</span> <strong>{printSlip.slip_no}</strong></div>
                  <div><span className="text-slate-500 font-sans">Working / Payable Days:</span> <strong>{printSlip.payable_days} / {printSlip.working_days}</strong></div>
                  <div><span className="text-slate-500 font-sans">Present / Half / Leave:</span> <strong>P:{printSlip.present_days} H:{printSlip.half_days} L:{printSlip.leave_days}</strong></div>
                  <div><span className="text-slate-500 font-sans">Payment Status:</span> <strong className="uppercase">{printSlip.status} ({String(printSlip.payment_mode || 'bank').toUpperCase()})</strong></div>
                </div>
              </div>

              {/* Earnings vs Deductions Table */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-slate-300 rounded-xl overflow-hidden">
                  <div className="bg-emerald-50 px-3 py-2 font-black text-emerald-950 uppercase border-b border-slate-300">
                    Earnings
                  </div>
                  <div className="p-3 space-y-2 font-mono">
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Base Monthly Salary:</span>
                      <strong>{formatINR(printSlip.base_salary)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Earned Salary ({printSlip.payable_days} days):</span>
                      <strong>{formatINR(printSlip.earned_basic)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Allowances:</span>
                      <strong>{formatINR(printSlip.allowances)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Incentives / Bonus:</span>
                      <strong>{formatINR(printSlip.incentives)}</strong>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-200 font-black text-emerald-900">
                      <span className="font-sans">Gross Earnings:</span>
                      <span>{formatINR(printSlip.gross_salary)}</span>
                    </div>
                  </div>
                </div>

                <div className="border border-slate-300 rounded-xl overflow-hidden">
                  <div className="bg-rose-50 px-3 py-2 font-black text-rose-950 uppercase border-b border-slate-300">
                    Deductions
                  </div>
                  <div className="p-3 space-y-2 font-mono">
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">General Deductions / LOP:</span>
                      <strong>{formatINR(printSlip.deductions)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Salary Advance Adjusted:</span>
                      <strong>{formatINR(printSlip.advance_adjusted)}</strong>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-200 font-black text-rose-800">
                      <span className="font-sans">Total Deductions:</span>
                      <span>{formatINR(printSlip.total_deductions)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Net Salary Banner */}
              <div className="p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-amber-300 font-bold block">
                    Net Salary Payable
                  </span>
                  {printSlip.remarks && (
                    <span className="text-[11px] text-slate-300 block mt-0.5">{printSlip.remarks}</span>
                  )}
                </div>
                <strong className="text-2xl font-black font-mono text-amber-400">
                  {formatINR(printSlip.net_payable)}
                </strong>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-8 text-[11px] font-bold text-slate-700">
                <div className="border-t border-slate-400 pt-1.5 text-center">Employee Signature</div>
                <div className="border-t border-slate-400 pt-1.5 text-center">Authorized Signatory</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
