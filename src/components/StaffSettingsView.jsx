import React, { useState, useEffect, useCallback } from 'react';
import { compressImageFile } from '../utils/imageCompress.js';
import {
  ShieldCheck,
  Settings,
  UserPlus,
  Key,
  Save,
  CheckCircle2,
  Edit3,
  Trash2,
  X,
  Eye,
  EyeOff,
  ArrowLeft,
  Clock,
  Building2,
  Globe,
  Hash,
  HardDriveDownload,
  AlertCircle,
  Search,
  RefreshCw,
  CheckSquare,
  RotateCcw,
  Lock,
  PhoneCall,
  Plus,
  Star,
  QrCode,
  Upload,
  Scale,
  Printer,
  FileText,
  Check,
  Layout,
  Scissors,
  CalendarCheck,
  Receipt,
  Users
} from 'lucide-react';
import { api } from '../services/api.js';
import RowActionsMenu from './RowActionsMenu.jsx';
import { StaffAttendanceView, StaffSalarySlipView } from './StaffAttendanceAndPayroll.jsx';
import { scaleController, isWebSerialSupported } from '../utils/scaleService.js';
import { useIndicLanguage } from '../context/IndicLanguageContext.jsx';
import {
  CRUD_SCREEN_DEFINITIONS,
  CRUD_ACTIONS,
  ROLE_DEFAULT_CRUD,
  cloneCrudMatrix,
  deriveLegacyPermissions,
  countCrudStats,
  canDo
} from '../utils/permissions.js';

const STAFF_ROLES = ['Super Admin', 'Admin', 'Manager', 'Office Staff', 'Cashier'];

const LANGUAGE_OPTIONS = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം' }
];

function getRoleBadgeClass(role) {
  switch (role) {
    case 'Super Admin':
      return 'bg-purple-50 text-purple-800 border-purple-200';
    case 'Admin':
      return 'bg-amber-50 text-amber-900 border-amber-200';
    case 'Manager':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'Office Staff':
      return 'bg-teal-50 text-teal-800 border-teal-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export default function StaffSettingsView({
  defaultTab = 'staff',
  staffSubModule = 'directory',
  settingsSubModule = 'company_profile',
  locations = [],
  authUser = null,
  systemSettings = null,
  onSelectStaffSub,
  onSelectSettingsSub,
  onRefreshData
}) {
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [staffSub, setStaffSub] = useState(staffSubModule || 'directory');
  const [settingsSub, setSettingsSub] = useState(settingsSubModule || 'company_profile');
  const { setActiveLanguage } = useIndicLanguage();

  // Feedback banner
  const [banner, setBanner] = useState({ type: '', text: '' });
  const showBanner = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => {
      setBanner((prev) => (prev.text === text ? { type: '', text: '' } : prev));
    }, 5000);
  };

  // Staff directory state (backed by /api/staff)
  const [staffList, setStaffList] = useState([]);
  const [serverTimeIst, setServerTimeIst] = useState('');
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');

  // Staff modal states
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [viewingStaff, setViewingStaff] = useState(null);
  const [editingStaff, setEditingStaff] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [savingStaff, setSavingStaff] = useState(false);
  const [staffFormError, setStaffFormError] = useState('');

  const canCreateStaff = canDo(authUser, 'staff', 'create');
  const canEditStaff = canDo(authUser, 'staff', 'edit');
  const canDeleteStaff = canDo(authUser, 'staff', 'delete');

  const defaultBranchId = locations[0]?.id || 1;
  const [companiesList, setCompaniesList] = useState([]);
  const [editingCompany, setEditingCompany] = useState(null);
  const [showCompanyForm, setShowCompanyForm] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);
  const [companyForm, setCompanyForm] = useState({
    company_name: '',
    short_code: '',
    tagline: '',
    address: '',
    phone: '',
    email: '',
    upi_id: '',
    license_no: '',
    gst_no: '',
    logo_url: '',
    payment_qr_image: '',
    pledge_prefix: 'PKT',
    repledge_prefix: 'RPL',
    receipt_prefix: 'RCP',
    voucher_prefix: 'VCH',
    is_default: false
  });

  // Cloud Telephony API configuration state
  const [telephonyForm, setTelephonyForm] = useState({
    provider: 'Exotel',
    account_sid: '',
    api_key: '',
    api_token: '',
    caller_id: '+91-44-4000-3600',
    default_voice_language: 'Tamil',
    enabled: false,
    has_api_key: false,
    has_api_token: false,
    api_key_masked: '',
    api_token_masked: ''
  });
  const [savingTelephony, setSavingTelephony] = useState(false);

  const [staffForm, setStaffForm] = useState({
    full_name: '',
    username: '',
    password: '',
    role: 'Office Staff',
    phone: '',
    branch_location_id: defaultBranchId,
    all_branches: false,
    allowed_company_ids: [1],
    login_from_time: '09:00',
    login_to_time: '20:00',
    monthly_salary: 22000,
    crud_permissions: cloneCrudMatrix(ROLE_DEFAULT_CRUD['Office Staff'], 'Office Staff'),
    is_active: 1
  });

  // Settings states (backed by /api/settings)
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);

  const [companyProfile, setCompanyProfile] = useState({
    company_name: 'MRT Gold Gold Finance & Bankers',
    license_no: 'PB/CHN/2026/891',
    gstin: '33AAACP3601K1Z5',
    tagline: 'Authorized Pledge Bankers & Gold Loan Financiers',
    phone: '+91 44 2434 5678, +91 98401 12233',
    email: 'operations@MRT Gold.in',
    upi_id: 'srimurugangold@upi',
    address: 'No. 45, Bazaar Road, T. Nagar, Chennai - 600017',
    logo_url: '',
    payment_qr_image: '',
    receipt_printer_type: 'laser_a4',
    enable_photo_mandatory: true
  });

  const [multiLanguage, setMultiLanguage] = useState({
    default_language: 'en',
    enabled_languages: ['en', 'ta', 'hi', 'te', 'kn', 'ml'],
    enable_google_translate_print: true
  });

  const [prefixSettings, setPrefixSettings] = useState({
    customer_prefix: 'CUST',
    pledge_prefix: 'PKT',
    repledge_prefix: 'RPL',
    receipt_prefix: 'RCP',
    voucher_prefix: 'VCH',
    staff_prefix: 'STF'
  });

  const [backupSummary, setBackupSummary] = useState({
    customers_count: 0,
    pledges_count: 0,
    repledges_count: 0,
    repayments_count: 0,
    ledgers_count: 0,
    vouchers_count: 0,
    staff_count: 0,
    schemes_count: 0,
    locations_count: 0,
    history: []
  });

  const [weighingScale, setWeighingScale] = useState({
    enabled: true,
    connection_type: 'web_serial',
    baud_rate: 9600,
    data_bits: 8,
    stop_bits: 1,
    parity: 'none',
    bridge_url: 'http://localhost:8989/scale',
    model_name: 'Jewellery Precision Scale (0.001g)',
    tare_deduction_grams: 0,
    auto_capture_stability_ms: 800,
    allow_manual_override: true
  });
  const [scaleDiagnosticReading, setScaleDiagnosticReading] = useState(null);
  const [scaleDiagnosticLoading, setScaleDiagnosticLoading] = useState(false);
  const [scaleLiveWeight, setScaleLiveWeight] = useState(0);
  const [customerApp, setCustomerApp] = useState({
    enabled: true,
    live_gold_rate: true,
    loan_request: true,
    part_jewel_release: true,
    upi_payment: true,
    pledge_print: true,
    notices: true,
    gold_calculator: true,
    due_reminders: true,
    branch_contact: true,
    pdf_share: true,
    offline_cache: true
  });

  const DEFAULT_PLEDGE_PRINT_DESIGN = {
    header_title: 'PLEDGE TICKET & GOLD APPRAISAL CONTRACT',
    sub_title: 'Authorized Pawn Brokers & Gold Loan Bankers',
    print_layout: 'dual_copy', // 'dual_copy' | 'single_copy' | 'thermal_80mm'
    paper_size: 'a4', // 'a4' | 'a5' | 'thermal'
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
  };

  const [pledgePrintDesign, setPledgePrintDesign] = useState(DEFAULT_PLEDGE_PRINT_DESIGN);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    if (staffSubModule) {
      setStaffSub(staffSubModule);
    }
  }, [staffSubModule]);

  useEffect(() => {
    if (settingsSubModule) {
      setSettingsSub(settingsSubModule);
    }
  }, [settingsSubModule]);

  const loadStaff = useCallback(async () => {
    setStaffLoading(true);
    try {
      const res = await api.getStaff();
      setStaffList(res?.staff || []);
      if (Array.isArray(res?.companies)) setCompaniesList(res.companies);
      if (res?.server_time_ist) setServerTimeIst(res.server_time_ist);
    } catch (err) {
      showBanner('error', err.message || 'Unable to load staff directory.');
    } finally {
      setStaffLoading(false);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const res = await api.getSettings();
      if (res?.company_profile) setCompanyProfile(res.company_profile);
      if (res?.multi_language) setMultiLanguage(res.multi_language);
      if (res?.prefix_settings) setPrefixSettings(res.prefix_settings);
      if (res?.backup_summary) setBackupSummary(res.backup_summary);
      if (res?.weighing_scale) setWeighingScale((prev) => ({ ...prev, ...res.weighing_scale }));
      if (res?.customer_app) setCustomerApp((prev) => ({ ...prev, ...res.customer_app }));
      if (res?.pledge_print_design) setPledgePrintDesign((prev) => ({ ...prev, ...res.pledge_print_design }));
      if (Array.isArray(res?.companies)) setCompaniesList(res.companies);
      if (res?.telephony) {
        setTelephonyForm((prev) => ({
          ...prev,
          provider: res.telephony.provider || 'Exotel',
          account_sid: res.telephony.account_sid || '',
          api_key: '',
          api_token: '',
          caller_id: res.telephony.caller_id || '+91-44-4000-3600',
          default_voice_language: res.telephony.default_voice_language || 'Tamil',
          enabled: Boolean(res.telephony.enabled),
          has_api_key: Boolean(res.telephony.has_api_key),
          has_api_token: Boolean(res.telephony.has_api_token),
          api_key_masked: res.telephony.api_key_masked || '',
          api_token_masked: res.telephony.api_token_masked || ''
        }));
      }
    } catch (err) {
      showBanner('error', err.message || 'Unable to load settings.');
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'staff') {
      loadStaff();
    } else {
      loadSettings();
    }
  }, [activeTab, loadStaff, loadSettings]);

  // Seed settings immediately from App-level systemSettings if already fetched
  useEffect(() => {
    if (!systemSettings) return;
    if (systemSettings.company_profile) setCompanyProfile(systemSettings.company_profile);
    if (systemSettings.multi_language) setMultiLanguage(systemSettings.multi_language);
    if (systemSettings.prefix_settings) setPrefixSettings(systemSettings.prefix_settings);
    if (systemSettings.backup_summary) setBackupSummary(systemSettings.backup_summary);
    if (systemSettings.weighing_scale) setWeighingScale((prev) => ({ ...prev, ...systemSettings.weighing_scale }));
    if (systemSettings.customer_app) setCustomerApp((prev) => ({ ...prev, ...systemSettings.customer_app }));
    if (systemSettings.pledge_print_design) setPledgePrintDesign((prev) => ({ ...prev, ...systemSettings.pledge_print_design }));
    if (Array.isArray(systemSettings.companies)) setCompaniesList(systemSettings.companies);
    if (systemSettings.telephony) {
      setTelephonyForm((prev) => ({
        ...prev,
        provider: systemSettings.telephony.provider || prev.provider,
        account_sid: systemSettings.telephony.account_sid || prev.account_sid,
        caller_id: systemSettings.telephony.caller_id || prev.caller_id,
        default_voice_language: systemSettings.telephony.default_voice_language || prev.default_voice_language,
        enabled: Boolean(systemSettings.telephony.enabled),
        has_api_key: Boolean(systemSettings.telephony.has_api_key),
        has_api_token: Boolean(systemSettings.telephony.has_api_token),
        api_key_masked: systemSettings.telephony.api_key_masked || '',
        api_token_masked: systemSettings.telephony.api_token_masked || ''
      }));
    }
  }, [systemSettings]);


  // --- STAFF HANDLERS ---
  const handleOpenCreateStaff = () => {
    setEditingStaff(null);
    setStaffFormError('');
    setShowPassword(false);
    const defaultCompIds = companiesList.length > 0 ? companiesList.map((c) => c.id) : [1];
    setStaffForm({
      full_name: '',
      username: '',
      password: '',
      role: 'Office Staff',
      phone: '',
      branch_location_id: locations[0]?.id || 1,
      all_branches: false,
      allowed_company_ids: defaultCompIds,
      login_from_time: '09:00',
      login_to_time: '20:00',
      monthly_salary: 22000,
      crud_permissions: cloneCrudMatrix(ROLE_DEFAULT_CRUD['Office Staff'], 'Office Staff'),
      is_active: 1
    });
    setShowStaffModal(true);
  };

  const handleOpenEditStaff = (staff) => {
    setEditingStaff(staff);
    setStaffFormError('');
    setShowPassword(false);
    const allCompIds = companiesList.length > 0 ? companiesList.map((c) => c.id) : [1];
    const staffCompIds = Array.isArray(staff.allowed_company_ids) && staff.allowed_company_ids.length > 0
      ? staff.allowed_company_ids.map(Number)
      : allCompIds;
    setStaffForm({
      full_name: staff.full_name || '',
      username: staff.username || '',
      password: '',
      role: staff.role || 'Office Staff',
      phone: staff.phone || '',
      branch_location_id: staff.branch_location_id || locations[0]?.id || 1,
      all_branches: Boolean(staff.all_branches || staff.role === 'Super Admin'),
      allowed_company_ids: staffCompIds,
      login_from_time: staff.login_from_time || '00:00',
      login_to_time: staff.login_to_time || '23:59',
      monthly_salary: Number(staff.monthly_salary || 22000),
      crud_permissions: cloneCrudMatrix(staff.crud_permissions, staff.role || 'Office Staff'),
      is_active: Number(staff.is_active) === 1 ? 1 : 0
    });
    setShowStaffModal(true);
  };

  const toggleStaffCompany = (compId) => {
    setStaffForm((prev) => {
      const current = Array.isArray(prev.allowed_company_ids) ? prev.allowed_company_ids : [];
      const exists = current.includes(compId);
      if (exists && current.length <= 1) return prev;
      return {
        ...prev,
        allowed_company_ids: exists ? current.filter((id) => id !== compId) : [...current, compId]
      };
    });
  };

  const handleRoleChange = (newRole) => {
    setStaffForm((prev) => ({
      ...prev,
      role: newRole,
      all_branches: newRole === 'Super Admin' ? true : (newRole === 'Admin' ? prev.all_branches : false),
      crud_permissions: cloneCrudMatrix(ROLE_DEFAULT_CRUD[newRole], newRole)
    }));
  };

  const toggleCrudCell = (screenKey, action) => {
    setStaffForm((prev) => {
      const current = prev.crud_permissions?.[screenKey] || { create: false, view: false, edit: false, delete: false };
      const nextVal = !current[action];
      let nextRow = { ...current, [action]: nextVal };
      if (action === 'view' && !nextVal) {
        nextRow = { create: false, view: false, edit: false, delete: false };
      } else if (action !== 'view' && nextVal) {
        nextRow.view = true;
      }
      return {
        ...prev,
        crud_permissions: {
          ...prev.crud_permissions,
          [screenKey]: nextRow
        }
      };
    });
  };

  const toggleCrudRowAll = (screenKey) => {
    setStaffForm((prev) => {
      const row = prev.crud_permissions?.[screenKey] || { create: false, view: false, edit: false, delete: false };
      const allOn = row.create && row.view && row.edit && row.delete;
      return {
        ...prev,
        crud_permissions: {
          ...prev.crud_permissions,
          [screenKey]: allOn
            ? { create: false, view: false, edit: false, delete: false }
            : { create: true, view: true, edit: true, delete: true }
        }
      };
    });
  };

  const toggleCrudColumnAll = (action) => {
    setStaffForm((prev) => {
      const allOn = CRUD_SCREEN_DEFINITIONS.every((s) => Boolean(prev.crud_permissions?.[s.key]?.[action]));
      const nextVal = !allOn;
      const updated = {};
      for (const s of CRUD_SCREEN_DEFINITIONS) {
        const cur = prev.crud_permissions?.[s.key] || { create: false, view: false, edit: false, delete: false };
        if (action === 'view' && !nextVal) {
          updated[s.key] = { create: false, view: false, edit: false, delete: false };
        } else if (action !== 'view' && nextVal) {
          updated[s.key] = { ...cur, [action]: true, view: true };
        } else {
          updated[s.key] = { ...cur, [action]: nextVal };
        }
      }
      return { ...prev, crud_permissions: updated };
    });
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    setStaffFormError('');

    if (!staffForm.full_name.trim()) {
      setStaffFormError('Full name is required.');
      return;
    }
    if (!staffForm.username.trim() || staffForm.username.trim().length < 3) {
      setStaffFormError('Username must be at least 3 characters.');
      return;
    }
    if (!editingStaff && staffForm.password.length < 4) {
      setStaffFormError('Password must be at least 4 characters for new staff.');
      return;
    }
    if (editingStaff && staffForm.password.length > 0 && staffForm.password.length < 4) {
      setStaffFormError('New password must be at least 4 characters (or leave blank to keep current password).');
      return;
    }
    if (staffForm.phone && staffForm.phone.replace(/\D/g, '').length !== 10) {
      setStaffFormError('Mobile number must be strictly 10 numeric digits.');
      return;
    }
    const { totalTicks } = countCrudStats(staffForm.crud_permissions);
    if (totalTicks === 0) {
      setStaffFormError('Tick at least one Screen Access CRUD permission.');
      return;
    }

    setSavingStaff(true);
    try {
      const payload = {
        full_name: staffForm.full_name.trim(),
        username: staffForm.username.trim(),
        role: staffForm.role,
        phone: staffForm.phone.replace(/\D/g, ''),
        branch_location_id: Number(staffForm.branch_location_id),
        all_branches: staffForm.role === 'Super Admin' ? true : Boolean(staffForm.all_branches),
        allowed_company_ids: staffForm.role === 'Super Admin'
          ? (companiesList.length > 0 ? companiesList.map((c) => c.id) : [1])
          : (staffForm.allowed_company_ids?.length > 0 ? staffForm.allowed_company_ids : [1]),
        login_from_time: staffForm.login_from_time,
        login_to_time: staffForm.login_to_time,
        monthly_salary: Number(staffForm.monthly_salary || 0),
        crud_permissions: staffForm.crud_permissions,
        permissions: deriveLegacyPermissions(staffForm.crud_permissions),
        is_active: Number(staffForm.is_active)
      };
      if (staffForm.password) {
        payload.password = staffForm.password;
      }

      if (editingStaff) {
        const res = await api.updateStaff(editingStaff.id, payload);
        showBanner('success', res?.message || 'Staff profile updated.');
      } else {
        const res = await api.createStaff(payload);
        showBanner('success', res?.message || 'New staff account created.');
      }

      setShowStaffModal(false);
      await loadStaff();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      setStaffFormError(err.message || 'Failed to save staff account.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleConfirmDeleteStaff = async () => {
    if (!deleteTarget) return;
    try {
      const res = await api.deleteStaff(deleteTarget.id);
      setDeleteTarget(null);
      showBanner('success', res?.message || 'Staff member removed.');
      await loadStaff();
    } catch (err) {
      setDeleteTarget(null);
      showBanner('error', err.message || 'Unable to delete staff account.');
    }
  };

  // --- SETTINGS SAVE HANDLERS ---
  const handleOpenNewCompany = () => {
    setEditingCompany(null);
    setCompanyForm({
      company_name: '',
      short_code: '',
      tagline: 'Authorized Gold Finance & Bankers',
      address: companyProfile.address || '',
      phone: companyProfile.phone || '',
      email: companyProfile.email || '',
      upi_id: '',
      license_no: '',
      gst_no: '',
      logo_url: '',
      payment_qr_image: '',
      pledge_prefix: 'CMP',
      repledge_prefix: 'CRPL',
      receipt_prefix: 'CRCP',
      voucher_prefix: 'CVCH',
      is_default: false
    });
    setShowCompanyForm(true);
  };

  const handleOpenEditCompany = (comp) => {
    setEditingCompany(comp);
    setCompanyForm({
      company_name: comp.company_name || '',
      short_code: comp.short_code || '',
      tagline: comp.tagline || '',
      address: comp.address || '',
      phone: comp.phone || '',
      email: comp.email || '',
      upi_id: comp.upi_id || '',
      license_no: comp.license_no || '',
      gst_no: comp.gst_no || '',
      logo_url: comp.logo_url || '',
      payment_qr_image: comp.payment_qr_image || '',
      pledge_prefix: comp.pledge_prefix || 'PKT',
      repledge_prefix: comp.repledge_prefix || 'RPL',
      receipt_prefix: comp.receipt_prefix || 'RCP',
      voucher_prefix: comp.voucher_prefix || 'VCH',
      is_default: Boolean(comp.is_default)
    });
    setShowCompanyForm(true);
  };

  const handleCompanyQrUpload = async (file, targetSetter) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showBanner('error', 'Please upload a valid image file (PNG, JPG, WEBP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showBanner('error', 'Image file size must be under 5MB.');
      return;
    }
    const { dataUrl, error } = await compressImageFile(file, { maxWidth: 800, maxHeight: 800, quality: 0.82 });
    if (error) {
      showBanner('error', error);
      return;
    }
    if (dataUrl) {
      targetSetter(dataUrl);
      showBanner('success', 'Payment QR code image uploaded successfully.');
    }
  };

  const handleSaveMultiCompany = async (e) => {
    e.preventDefault();
    if (!companyForm.company_name.trim()) {
      showBanner('error', 'Company Name is required.');
      return;
    }
    setSavingCompany(true);
    try {
      if (editingCompany) {
        const res = await api.updateCompany(editingCompany.id, companyForm);
        showBanner('success', res?.message || 'Company profile updated.');
      } else {
        const res = await api.createCompany(companyForm);
        showBanner('success', res?.message || 'New company profile & starter ledgers created.');
      }
      setShowCompanyForm(false);
      await loadSettings();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to save company profile.');
    } finally {
      setSavingCompany(false);
    }
  };

  const handleDeleteCompany = async (comp) => {
    try {
      const res = await api.deleteCompany(comp.id);
      showBanner('success', res?.message || 'Company removed.');
      await loadSettings();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Cannot delete company.');
    }
  };

  const handleSaveTelephony = async (e) => {
    e.preventDefault();
    setSavingTelephony(true);
    try {
      const payload = {
        provider: telephonyForm.provider,
        account_sid: telephonyForm.account_sid,
        caller_id: telephonyForm.caller_id,
        default_voice_language: telephonyForm.default_voice_language,
        enabled: telephonyForm.enabled
      };
      if (telephonyForm.api_key.trim()) payload.api_key = telephonyForm.api_key.trim();
      if (telephonyForm.api_token.trim()) payload.api_token = telephonyForm.api_token.trim();
      const res = await api.updateTelephonySettings(payload);
      showBanner('success', res?.message || 'Cloud Telephony & Voice Reminder settings saved.');
      await loadSettings();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to save Cloud Telephony settings.');
    } finally {
      setSavingTelephony(false);
    }
  };

  const handleSaveCompanyProfile = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await api.updateSettings({ company_profile: companyProfile, customer_app: customerApp });
      showBanner('success', 'Company Profile & Customer App settings saved.');
      await loadSettings();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to save Company Profile.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveMultiLanguage = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await api.updateSettings({ multi_language: multiLanguage });
      if (multiLanguage.default_language) {
        setActiveLanguage(multiLanguage.default_language);
      }
      showBanner('success', 'Multi-Language & Print translation preferences saved.');
      await loadSettings();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to save Multi Language settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSavePrefixes = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await api.updateSettings({ prefix_settings: prefixSettings });
      showBanner('success', 'Prefix Settings updated! New IDs will automatically use these prefixes.');
      await loadSettings();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to save Prefix Settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveWeighingScale = async (e) => {
    if (e) e.preventDefault();
    setSavingSettings(true);
    try {
      await api.updateSettings({ weighing_scale: weighingScale });
      showBanner('success', 'Electronic Weighing Scale configuration saved and synced across all screens.');
      await loadSettings();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to save weighing scale configuration.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSavePledgePrintDesign = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await api.updateSettings({ pledge_print_design: pledgePrintDesign });
      if (res?.pledge_print_design) {
        setPledgePrintDesign((prev) => ({ ...prev, ...res.pledge_print_design }));
      }
      showBanner('success', 'Pledge Print Design settings saved successfully and applied to print tickets.');
      await loadSettings();
      if (typeof onRefreshData === 'function') onRefreshData();
    } catch (err) {
      showBanner('error', err.message || 'Failed to save pledge print design.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetPrintDesign = () => {
    setPledgePrintDesign(DEFAULT_PLEDGE_PRINT_DESIGN);
    showBanner('success', 'Pledge print design reset to standard defaults.');
  };

  const handleTestScaleDiagnostic = async () => {
    setScaleDiagnosticLoading(true);
    try {
      if (weighingScale.connection_type === 'web_serial') {
        const connected = await scaleController.connectWebSerial({
          baud_rate: weighingScale.baud_rate,
          data_bits: weighingScale.data_bits,
          stop_bits: weighingScale.stop_bits,
          parity: weighingScale.parity,
          model_name: weighingScale.model_name
        });
        if (connected) {
          showBanner('success', 'Web Serial scale connected! Reading live weight stream.');
        }
      } else {
        const res = await api.getScaleLive();
        setScaleDiagnosticReading(res);
        showBanner('success', `Live scale reading received: ${Number(res.weight || 0).toFixed(3)}g`);
      }
    } catch (err) {
      showBanner('error', `Scale test error: ${err.message}`);
    } finally {
      setScaleDiagnosticLoading(false);
    }
  };

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    try {
      const res = await api.downloadBackup();
      const jsonStr = JSON.stringify(res.snapshot, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename || `MRT Gold_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setBackupSummary((prev) => ({ ...prev, history: res.history || prev.history }));
      showBanner('success', `Full database backup downloaded (${res.filename}).`);
    } catch (err) {
      showBanner('error', err.message || 'Failed to export backup snapshot.');
    } finally {
      setDownloadingBackup(false);
    }
  };

  const toggleLanguageEnabled = (code) => {
    setMultiLanguage((prev) => {
      const exists = prev.enabled_languages.includes(code);
      if (exists && prev.enabled_languages.length <= 1) return prev;
      const next = exists
        ? prev.enabled_languages.filter((l) => l !== code)
        : [...prev.enabled_languages, code];
      return {
        ...prev,
        enabled_languages: next,
        default_language: next.includes(prev.default_language) ? prev.default_language : next[0]
      };
    });
  };

  const filteredStaff = staffList.filter((s) => {
    const matchesRole = roleFilter === 'All' || s.role === roleFilter;
    const q = staffSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.full_name?.toLowerCase().includes(q) ||
      s.username?.toLowerCase().includes(q) ||
      s.staff_code?.toLowerCase().includes(q) ||
      s.branch_name?.toLowerCase().includes(q) ||
      s.role?.toLowerCase().includes(q);
    return matchesRole && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header & Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            {activeTab === 'staff' ? (
              <>
                <ShieldCheck className="w-6 h-6 text-amber-600" />
                <span>
                  {staffSub === 'attendance'
                    ? 'Staff Attendance & Auto Login Register'
                    : staffSub === 'salary_slip'
                      ? 'Staff Payroll & Salary Slip Generator'
                      : 'Staff Management & Role Access'}
                </span>
              </>
            ) : (
              <>
                <Settings className="w-6 h-6 text-amber-600" />
                <span>
                  {settingsSub === 'company_profile'
                    ? 'Settings — Company Profile'
                    : settingsSub === 'telephony'
                      ? 'Settings — Cloud Telephony & Voice API'
                      : settingsSub === 'multi_language'
                        ? 'Settings — Multi Language'
                        : settingsSub === 'prefix_settings'
                          ? 'Settings — Prefix Settings'
                          : settingsSub === 'weighing_scale'
                            ? 'Settings — Electronic Weighing Scale'
                            : settingsSub === 'pledge_print_design'
                              ? 'Settings — Pledge Print Design'
                              : 'Settings — Database Backup'}
                </span>
              </>
            )}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {activeTab === 'staff'
              ? 'Manage staff credentials, branch assignments, shift login windows (From / To Time), and granular screen access.'
              : settingsSub === 'company_profile'
                ? 'Manage statutory pledge & gold loan license, GSTIN, branch address, and receipt format.'
                : settingsSub === 'telephony'
                  ? 'Configure Twilio / Exotel / Knowlarity API keys and automated voice call reminders.'
                  : settingsSub === 'multi_language'
                    ? 'Configure default workspace language and regional translation options for printed tickets.'
                    : settingsSub === 'prefix_settings'
                      ? 'Customize auto-numbering ID prefixes for customers, pledges, repledges, receipts, vouchers, and staff.'
                      : settingsSub === 'weighing_scale'
                        ? 'Configure Web Serial COM port, local scale bridge URL, baud rates, tare deductions, and live scale diagnostics.'
                        : settingsSub === 'pledge_print_design'
                          ? 'Customize pawn ticket layout (Dual / Single / Thermal), toggle loan dates, fees, interest method, EMI breakdown, item damage notes, and signatures with live preview.'
                          : 'Export full JSON snapshots of live ERP data and track backup history.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'staff' && serverTimeIst && (
            <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono tabular-nums text-slate-700 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>Branch Clock: {serverTimeIst} IST</span>
            </div>
          )}

          {activeTab === 'staff' && canCreateStaff && staffSub === 'directory' && (
            <button
              type="button"
              onClick={handleOpenCreateStaff}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Staff Member</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Status Banner */}
      {banner.text && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${banner.type === 'error'
            ? 'bg-red-50 border-red-200 text-red-800'
            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner({ type: '', text: '' })}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: STAFF MANAGEMENT WITH ATTENDANCE, SALARY SLIP & ACCESS     */}
      {/* ================================================================= */}
      {activeTab === 'staff' && (
        <div className="space-y-4">
          {/* Staff Module Horizontal Sub-Tabs */}
          <div className="print:hidden flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-2xl p-2 shadow-2xs">
            {[
              { id: 'directory', label: 'Staff & Roles', icon: Users },
              { id: 'attendance', label: 'Attendance (Auto-Login)', icon: CalendarCheck },
              { id: 'salary_slip', label: 'Salary Slip', icon: Receipt }
            ].map((sub) => {
              const SubIcon = sub.icon;
              const isAct = staffSub === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    setStaffSub(sub.id);
                    if (typeof onSelectStaffSub === 'function') onSelectStaffSub(sub.id);
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isAct
                      ? 'bg-[#0B1B3B] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <SubIcon className={`w-3.5 h-3.5 ${isAct ? 'text-amber-300' : 'text-slate-500'}`} />
                  <span>{sub.label}</span>
                </button>
              );
            })}
          </div>

          {staffSub === 'attendance' ? (
            <StaffAttendanceView
              locations={locations}
              authUser={authUser}
              onBanner={showBanner}
            />
          ) : staffSub === 'salary_slip' ? (
            <StaffSalarySlipView
              locations={locations}
              authUser={authUser}
              companyProfile={companyProfile}
              onBanner={showBanner}
              onRefreshData={onRefreshData}
            />
          ) : viewingStaff ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setViewingStaff(null)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Directory</span>
                  </button>
                  <div>
                    <h2 className="text-lg font-black text-slate-900">{viewingStaff.full_name}</h2>
                    <p className="text-xs text-slate-500 font-mono">
                      {viewingStaff.staff_code} · @{viewingStaff.username}
                    </p>
                  </div>
                </div>
                {canEditStaff && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingStaff;
                      setViewingStaff(null);
                      handleOpenEditStaff(target);
                    }}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Edit Staff &amp; CRUD Matrix</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block font-medium">Role</span>
                  <span className="font-bold text-slate-900 mt-1 block">{viewingStaff.role}</span>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block font-medium">Assigned Branch</span>
                  <span className="font-bold text-slate-900 mt-1 block">
                    {viewingStaff.all_branches ? 'All Active Branches' : viewingStaff.branch_name}
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block font-medium">Allowed Login Window</span>
                  <span className="font-mono font-bold text-slate-900 mt-1 block tabular-nums">
                    {viewingStaff.login_from_time} – {viewingStaff.login_to_time} IST
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block font-medium">Contact</span>
                  <span className="font-mono font-bold text-slate-900 mt-1 block">
                    {viewingStaff.phone || '—'}
                  </span>
                  <span className="text-slate-500 block text-xs">@{viewingStaff.username}</span>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                  Role-Based CRUD Permissions Matrix ({countCrudStats(viewingStaff.crud_permissions).screensEnabled} / {CRUD_SCREEN_DEFINITIONS.length} Screens Enabled)
                </h3>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase">
                          <th className="py-2.5 px-4">Screen / Module</th>
                          <th className="py-2.5 px-3 text-center">Create</th>
                          <th className="py-2.5 px-3 text-center">View</th>
                          <th className="py-2.5 px-3 text-center">Edit</th>
                          <th className="py-2.5 px-3 text-center">Delete</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {CRUD_SCREEN_DEFINITIONS.map((screen) => {
                          const row = viewingStaff.crud_permissions?.[screen.key] || {};
                          return (
                            <tr key={screen.key} className="hover:bg-slate-50">
                              <td className="py-2.5 px-4">
                                <span className="font-bold text-slate-900 block">{screen.label}</span>
                                <span className="text-slate-500">{screen.desc}</span>
                              </td>
                              {CRUD_ACTIONS.map((act) => (
                                <td key={act} className="py-2.5 px-3 text-center">
                                  {row[act] ? (
                                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-100 text-emerald-700 font-bold">✓</span>
                                  ) : (
                                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-100 text-slate-400">—</span>
                                  )}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              {/* Filter Bar */}
              <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                    placeholder="Search staff name, username, code, branch..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {['All', ...STAFF_ROLES].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRoleFilter(r)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${roleFilter === r
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Staff Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4">Staff &amp; Username</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Assigned Branch</th>
                      <th className="py-3 px-4">Login Window (IST)</th>
                      <th className="py-3 px-4">Screen Access</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {staffLoading && staffList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-600" />
                          Loading staff directory...
                        </td>
                      </tr>
                    ) : filteredStaff.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500">
                          No matching staff accounts found.
                        </td>
                      </tr>
                    ) : (
                      filteredStaff.map((staff) => (
                        <tr key={staff.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-900 block">{staff.full_name}</span>
                            <span className="text-[11px] font-mono text-slate-500">
                              {staff.staff_code} · @{staff.username}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`inline-block px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${getRoleBadgeClass(staff.role)}`}>
                              {staff.role}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 font-medium">
                            <div>{staff.all_branches ? 'All Active Branches' : staff.branch_name}</div>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {(Array.isArray(staff.allowed_company_ids) ? staff.allowed_company_ids : [1]).map((cid) => {
                                const cObj = companiesList.find((c) => Number(c.id) === Number(cid));
                                return (
                                  <span
                                    key={cid}
                                    className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[10px] font-bold"
                                  >
                                    {cObj?.short_code || cObj?.company_name || `Co #${cid}`}
                                  </span>
                                );
                              })}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                            {staff.login_from_time} – {staff.login_to_time}
                          </td>
                          <td className="py-3.5 px-4">
                            {(() => {
                              const cStats = countCrudStats(staff.crud_permissions);
                              return (
                                <>
                                  <span className="font-mono font-bold text-slate-900">
                                    {cStats.screensEnabled} / {CRUD_SCREEN_DEFINITIONS.length} Screens
                                  </span>
                                  <span className="text-xs text-slate-500 block">
                                    {cStats.totalTicks} / {cStats.maxTicks} CRUD ticks enabled
                                  </span>
                                </>
                              );
                            })()}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className={`font-semibold text-xs ${Number(staff.is_active) === 1 ? 'text-emerald-700' : 'text-red-600'}`}>
                              {Number(staff.is_active) === 1 ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <RowActionsMenu
                              onView={() => setViewingStaff(staff)}
                              onEdit={canEditStaff ? () => handleOpenEditStaff(staff) : null}
                              onDelete={canDeleteStaff ? () => setDeleteTarget(staff) : null}
                              deleteDisabled={authUser?.id === staff.id}
                              deleteTitle={authUser?.id === staff.id ? 'Cannot delete current user' : 'Delete Staff'}
                              viewTitle="View Staff & CRUD Permissions"
                              editTitle="Edit Staff & CRUD Permissions"
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: SETTINGS (Company Profile, Multi Language, Prefix, Backup) */}
      {/* ================================================================= */}
      {activeTab === 'settings' && (
        <div className="space-y-5">
          {settingsLoading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-xs text-slate-500">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-600" />
              Loading settings configuration...
            </div>
          ) : (
            <>
              {/* 1. COMPANY PROFILE (SINGLE-SHOP MULTI-COMPANY MANAGER + PRIMARY SETTINGS) */}
              {settingsSub === 'company_profile' && (
                <div className="space-y-6 max-w-5xl">
                  {/* Single-Shop Multi-Company Profiles Card */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                      <div>
                        <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                          <Building2 className="w-5 h-5 text-indigo-600" />
                          Single-Shop Multi-Company Accounts ({companiesList.length})
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Operate multiple company entities under one shop with independent bill/pledge prefixes, receipt headers, and ledgers.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleOpenNewCompany}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Company Profile</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {companiesList.map((comp) => (
                        <div
                          key={comp.id}
                          className={`rounded-2xl border p-4 space-y-2.5 transition ${comp.is_default
                            ? 'bg-amber-50/40 border-amber-300 ring-1 ring-amber-200'
                            : 'bg-slate-50/60 border-slate-200'
                            }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-sm text-slate-900">{comp.company_name}</span>
                                <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                                  {comp.short_code || `CO-${comp.id}`}
                                </span>
                                {comp.is_default && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> Default
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">{comp.address}</p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleOpenEditCompany(comp)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                                title="Edit Company"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              {!comp.is_default && companiesList.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCompany(comp)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                  title="Delete Company"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[11px] bg-white rounded-xl p-2.5 border border-slate-200/70">
                            <div>
                              <span className="text-slate-400 font-semibold block">License / GST</span>
                              <span className="font-mono font-bold text-slate-700">{comp.license_no || '—'}</span>
                              {comp.gst_no && <span className="block font-mono text-[10px] text-slate-500">GST: {comp.gst_no}</span>}
                            </div>
                            <div>
                              <span className="text-slate-400 font-semibold block">Bill Numbering Prefixes</span>
                              <span className="font-mono font-bold text-indigo-700">
                                {comp.pledge_prefix} / {comp.repledge_prefix} / {comp.receipt_prefix} / {comp.voucher_prefix}
                              </span>
                            </div>
                          </div>
                          {comp.payment_qr_image && (
                            <div className="mt-2.5 flex items-center gap-2 pt-2 border-t border-slate-100">
                              <img
                                src={comp.payment_qr_image}
                                alt="Payment QR"
                                className="w-7 h-7 rounded object-contain border border-slate-200 bg-white"
                              />
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                Payment QR Configured
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {showCompanyForm && (
                      <form
                        onSubmit={handleSaveMultiCompany}
                        className="rounded-2xl bg-indigo-50/40 border border-indigo-200 p-5 space-y-4 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-extrabold text-indigo-950">
                            {editingCompany ? `Edit Company: ${editingCompany.company_name}` : 'Create New Shop Company Profile'}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setShowCompanyForm(false)}
                            className="p-1 rounded-lg hover:bg-indigo-100 text-indigo-700"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block font-bold text-slate-700 mb-1">Company / Account Name *</label>
                            <input
                              type="text"
                              required
                              value={companyForm.company_name}
                              onChange={(e) => setCompanyForm({ ...companyForm, company_name: e.target.value })}
                              placeholder="e.g. Sri Murugan Gold Finance"
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Short Code</label>
                            <input
                              type="text"
                              maxLength={8}
                              value={companyForm.short_code}
                              onChange={(e) => setCompanyForm({ ...companyForm, short_code: e.target.value.toUpperCase() })}
                              placeholder="SMGF"
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Pledge / Pawn License No</label>
                            <input
                              type="text"
                              value={companyForm.license_no}
                              onChange={(e) => setCompanyForm({ ...companyForm, license_no: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">GSTIN</label>
                            <input
                              type="text"
                              value={companyForm.gst_no}
                              onChange={(e) => setCompanyForm({ ...companyForm, gst_no: e.target.value.toUpperCase() })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Phone</label>
                            <input
                              type="text"
                              value={companyForm.phone}
                              onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block font-bold text-slate-700 mb-1">Shop Address (Printed on Receipt)</label>
                            <input
                              type="text"
                              value={companyForm.address}
                              onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Company UPI ID</label>
                            <input
                              type="text"
                              value={companyForm.upi_id}
                              onChange={(e) => setCompanyForm({ ...companyForm, upi_id: e.target.value })}
                              placeholder="company@upi"
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-slate-900"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block font-bold text-slate-700 mb-1">Company Payment QR Code Image</label>
                            <div className="flex flex-wrap items-center gap-3 p-3 bg-white border border-slate-300 rounded-xl">
                              {companyForm.payment_qr_image ? (
                                <div className="relative group w-16 h-16 rounded-lg border border-slate-200 overflow-hidden bg-slate-50 shrink-0">
                                  <img
                                    src={companyForm.payment_qr_image}
                                    alt="Payment QR Code Preview"
                                    className="w-full h-full object-contain"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setCompanyForm({ ...companyForm, payment_qr_image: '' })}
                                    className="absolute inset-0 bg-red-900/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                    title="Remove QR Image"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              ) : (
                                <div className="w-16 h-16 rounded-lg border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 shrink-0">
                                  <QrCode className="w-6 h-6" />
                                  <span className="text-[9px] font-bold mt-0.5">No QR</span>
                                </div>
                              )}
                              <div className="flex-1 min-w-[200px]">
                                <input
                                  type="file"
                                  id="company-qr-upload"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      handleCompanyQrUpload(file, (dataUrl) =>
                                        setCompanyForm((prev) => ({ ...prev, payment_qr_image: dataUrl }))
                                      );
                                    }
                                  }}
                                />
                                <div className="flex flex-wrap items-center gap-2">
                                  <label
                                    htmlFor="company-qr-upload"
                                    className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs border border-indigo-200 cursor-pointer inline-flex items-center gap-1.5"
                                  >
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>{companyForm.payment_qr_image ? 'Change QR Image' : 'Upload Company QR'}</span>
                                  </label>
                                  {companyForm.payment_qr_image && (
                                    <button
                                      type="button"
                                      onClick={() => setCompanyForm({ ...companyForm, payment_qr_image: '' })}
                                      className="px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold text-xs border border-rose-200 cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Remove</span>
                                    </button>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 mt-1">
                                  Upload Google Pay / PhonePe / BharatPe QR image. Displayed on Customer Self-Service payment link.
                                </p>
                              </div>
                            </div>
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Pledge Prefix</label>
                            <input
                              type="text"
                              maxLength={6}
                              value={companyForm.pledge_prefix}
                              onChange={(e) => setCompanyForm({ ...companyForm, pledge_prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Repledge Prefix</label>
                            <input
                              type="text"
                              maxLength={6}
                              value={companyForm.repledge_prefix}
                              onChange={(e) => setCompanyForm({ ...companyForm, repledge_prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Receipt / Voucher Prefixes</label>
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                maxLength={6}
                                value={companyForm.receipt_prefix}
                                onChange={(e) => setCompanyForm({ ...companyForm, receipt_prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
                                placeholder="RCP"
                                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-slate-900"
                              />
                              <input
                                type="text"
                                maxLength={6}
                                value={companyForm.voucher_prefix}
                                onChange={(e) => setCompanyForm({ ...companyForm, voucher_prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
                                placeholder="VCH"
                                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-slate-900"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-indigo-200/70">
                          <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={companyForm.is_default}
                              onChange={(e) => setCompanyForm({ ...companyForm, is_default: e.target.checked })}
                              className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                            />
                            <span>Set as Default Shop Company</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowCompanyForm(false)}
                              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={savingCompany}
                              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Save className="w-4 h-4" />
                              <span>{savingCompany ? 'Saving...' : editingCompany ? 'Update Company' : 'Create Company'}</span>
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>

                  <form
                    onSubmit={handleSaveCompanyProfile}
                    className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5"
                  >
                    <div className="border-b border-slate-100 pb-3">
                      <h2 className="text-base font-black text-slate-900">Company Profile &amp; Statutory License</h2>
                      <p className="text-xs text-slate-500">
                        Printed on dual-copy Pledge Tickets, Auction Notices, and Government 12% Audit Reports.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Business / Company Name</label>
                        <input
                          type="text"
                          required
                          value={companyProfile.company_name}
                          onChange={(e) => setCompanyProfile({ ...companyProfile, company_name: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Pledge / Pawn Broker License No</label>
                        <input
                          type="text"
                          value={companyProfile.license_no}
                          onChange={(e) => setCompanyProfile({ ...companyProfile, license_no: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">GSTIN (Optional)</label>
                        <input
                          type="text"
                          value={companyProfile.gstin || ''}
                          onChange={(e) => setCompanyProfile({ ...companyProfile, gstin: e.target.value.toUpperCase() })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Business Tagline</label>
                        <input
                          type="text"
                          value={companyProfile.tagline}
                          onChange={(e) => setCompanyProfile({ ...companyProfile, tagline: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Branch Phone Numbers</label>
                        <input
                          type="text"
                          value={companyProfile.phone}
                          onChange={(e) => setCompanyProfile({ ...companyProfile, phone: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Official Email</label>
                        <input
                          type="email"
                          value={companyProfile.email || ''}
                          onChange={(e) => setCompanyProfile({ ...companyProfile, email: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block font-bold text-slate-700 mb-1.5">Registered Shop Address</label>
                        <textarea
                          rows={2}
                          value={companyProfile.address}
                          onChange={(e) => setCompanyProfile({ ...companyProfile, address: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Official UPI ID</label>
                        <input
                          type="text"
                          value={companyProfile.upi_id || ''}
                          onChange={(e) => setCompanyProfile({ ...companyProfile, upi_id: e.target.value })}
                          placeholder="srimurugangold@upi"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Default Receipt Printer Format</label>
                        <select
                          value={companyProfile.receipt_printer_type}
                          onChange={(e) => setCompanyProfile({ ...companyProfile, receipt_printer_type: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 bg-white focus:outline-none focus:border-amber-500"
                        >
                          <option value="laser_a4">A4 Laser (Single-Sheet Dual Copy)</option>
                          <option value="thermal_80mm">80mm Thermal POS Printer</option>
                          <option value="dot_matrix">Dot Matrix Continuous Form</option>
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block font-bold text-slate-700 mb-1.5">Official Payment QR Code Image</label>
                        <div className="flex flex-wrap items-center gap-3 p-3.5 bg-slate-50 border border-slate-300 rounded-xl">
                          {companyProfile.payment_qr_image ? (
                            <div className="relative group w-20 h-20 rounded-lg border border-slate-200 overflow-hidden bg-white shrink-0 shadow-xs">
                              <img
                                src={companyProfile.payment_qr_image}
                                alt="Payment QR Code Preview"
                                className="w-full h-full object-contain"
                              />
                              <button
                                type="button"
                                onClick={() => setCompanyProfile({ ...companyProfile, payment_qr_image: '' })}
                                className="absolute inset-0 bg-red-900/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                title="Remove QR Image"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <div className="w-20 h-20 rounded-lg border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 shrink-0 bg-white">
                              <QrCode className="w-7 h-7" />
                              <span className="text-[10px] font-bold mt-0.5">No QR</span>
                            </div>
                          )}
                          <div className="flex-1 min-w-[220px]">
                            <input
                              type="file"
                              id="primary-company-qr-upload"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  handleCompanyQrUpload(file, (dataUrl) =>
                                    setCompanyProfile((prev) => ({ ...prev, payment_qr_image: dataUrl }))
                                  );
                                }
                              }}
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <label
                                htmlFor="primary-company-qr-upload"
                                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>{companyProfile.payment_qr_image ? 'Change Official QR' : 'Upload Payment QR'}</span>
                              </label>
                              {companyProfile.payment_qr_image && (
                                <button
                                  type="button"
                                  onClick={() => setCompanyProfile({ ...companyProfile, payment_qr_image: '' })}
                                  className="px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 font-semibold text-xs border border-rose-200 cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Remove</span>
                                </button>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-1">
                              Official company payment QR shown to customers during online self-service status checks &amp; loan payments.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center pt-5">
                        <label className="inline-flex items-center gap-2.5 cursor-pointer font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            checked={Boolean(companyProfile.enable_photo_mandatory)}
                            onChange={(e) => setCompanyProfile({ ...companyProfile, enable_photo_mandatory: e.target.checked })}
                            className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                          />
                          <span>Require Customer &amp; Jewel Photos on Pledge Entry</span>
                        </label>
                      </div>
                    </div>

                    {/* Customer Mobile App (APK) Enable / Disable Feature Controls */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                        <div>
                          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                            Customer Mobile App (APK) Controls
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Enable or disable the Customer App and individual features shown to borrowers.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCustomerApp((prev) => ({ ...prev, enabled: !prev.enabled }))}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            customerApp.enabled
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-200 text-slate-700 border-slate-300'
                          }`}
                        >
                          {customerApp.enabled ? 'Customer App: ENABLED' : 'Customer App: DISABLED'}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                        {[
                          { key: 'live_gold_rate', label: 'Live Gold Rate Banner' },
                          { key: 'loan_request', label: 'Request New Loan' },
                          { key: 'part_jewel_release', label: 'Part Jewel Release Request' },
                          { key: 'upi_payment', label: 'QR / UPI Online Payment' },
                          { key: 'pledge_print', label: 'Pledge Print View' },
                          { key: 'notices', label: 'Interest & Auction Notices' },
                          { key: 'gold_calculator', label: 'Gold Loan Calculator' },
                          { key: 'due_reminders', label: 'Due / Maturity Reminders' },
                          { key: 'branch_contact', label: 'Branch Contact & Directions' },
                          { key: 'pdf_share', label: 'Receipt & Pledge PDF / Share' },
                          { key: 'offline_cache', label: 'Offline Cached Viewing' }
                        ].map((item) => (
                          <label
                            key={item.key}
                            className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 cursor-pointer"
                          >
                            <span className="font-semibold text-slate-700">{item.label}</span>
                            <input
                              type="checkbox"
                              checked={Boolean(customerApp[item.key])}
                              disabled={!customerApp.enabled}
                              onChange={(e) =>
                                setCustomerApp((prev) => ({ ...prev, [item.key]: e.target.checked }))
                              }
                              className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                            />
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
                      >
                        <Save className="w-4 h-4" />
                        <span>{savingSettings ? 'Saving...' : 'Save Company Profile'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* 1B. CLOUD TELEPHONY & VOICE REMINDERS API */}
              {settingsSub === 'telephony' && (
                <form
                  onSubmit={handleSaveTelephony}
                  className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5 max-w-4xl"
                >
                  <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                        <PhoneCall className="w-5 h-5 text-emerald-600" />
                        Cloud Telephony &amp; Automated Voice Reminder API
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Configure Exotel, Twilio, Knowlarity, or Kaleyra credentials for live Click-to-Call and automated Tamil/English IVR voice calls. API keys &amp; tokens are kept strictly server-side.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={telephonyForm.enabled}
                        onChange={(e) => setTelephonyForm({ ...telephonyForm, enabled: e.target.checked })}
                        className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                      />
                      <span>{telephonyForm.enabled ? 'Live API Enabled' : 'Simulation Mode Active'}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">Cloud Telephony Provider</label>
                      <select
                        value={telephonyForm.provider}
                        onChange={(e) => setTelephonyForm({ ...telephonyForm, provider: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
                      >
                        <option value="Exotel">Exotel (India Virtual ExoPhone)</option>
                        <option value="Twilio">Twilio Programmable Voice</option>
                        <option value="Knowlarity">Knowlarity SuperReceptionist</option>
                        <option value="Kaleyra">Kaleyra Cloud Voice</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">Account SID / Subdomain</label>
                      <input
                        type="text"
                        value={telephonyForm.account_sid}
                        onChange={(e) => setTelephonyForm({ ...telephonyForm, account_sid: e.target.value })}
                        placeholder="e.g. ACxxxxxxxxxxxxxxxx or MRT Gold_sid"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">
                        API Key {telephonyForm.has_api_key && <span className="text-emerald-700 font-mono">({telephonyForm.api_key_masked})</span>}
                      </label>
                      <input
                        type="password"
                        autoComplete="off"
                        value={telephonyForm.api_key}
                        onChange={(e) => setTelephonyForm({ ...telephonyForm, api_key: e.target.value })}
                        placeholder={telephonyForm.has_api_key ? 'Leave blank to keep existing API Key' : 'Enter provider API Key'}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">
                        API Token / Secret {telephonyForm.has_api_token && <span className="text-emerald-700 font-mono">({telephonyForm.api_token_masked})</span>}
                      </label>
                      <input
                        type="password"
                        autoComplete="off"
                        value={telephonyForm.api_token}
                        onChange={(e) => setTelephonyForm({ ...telephonyForm, api_token: e.target.value })}
                        placeholder={telephonyForm.has_api_token ? 'Leave blank to keep existing API Token' : 'Enter provider Auth Token'}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">Caller ID / Virtual Number</label>
                      <input
                        type="text"
                        value={telephonyForm.caller_id}
                        onChange={(e) => setTelephonyForm({ ...telephonyForm, caller_id: e.target.value })}
                        placeholder="+91-44-4000-3600"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">Default Automated Voice Language</label>
                      <select
                        value={telephonyForm.default_voice_language}
                        onChange={(e) => setTelephonyForm({ ...telephonyForm, default_voice_language: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
                      >
                        <option value="Tamil">Tamil (தமிழ் IVR TTS)</option>
                        <option value="English">English (Standard IVR TTS)</option>
                      </select>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingTelephony}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingTelephony ? 'Saving...' : 'Save Telephony API Settings'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* 2. MULTI LANGUAGE */}
              {settingsSub === 'multi_language' && (
                <form
                  onSubmit={handleSaveMultiLanguage}
                  className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5 max-w-4xl"
                >
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-base font-black text-slate-900">Multi Language &amp; Print Translation</h2>
                    <p className="text-xs text-slate-500">
                      Configure regional language options for customer pledge tickets, receipts, and statutory notices.
                    </p>
                  </div>

                  <div className="space-y-4 text-xs">
                    <div className="max-w-sm">
                      <label className="block font-bold text-slate-700 mb-1.5">Default Workspace &amp; Print Language</label>
                      <select
                        value={multiLanguage.default_language}
                        onChange={(e) => setMultiLanguage({ ...multiLanguage, default_language: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-amber-500"
                      >
                        {LANGUAGE_OPTIONS.filter((l) => multiLanguage.enabled_languages.includes(l.code)).map((lang) => (
                          <option key={lang.code} value={lang.code}>
                            {lang.name} ({lang.native})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-2">Enabled Regional Languages</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {LANGUAGE_OPTIONS.map((lang) => {
                          const checked = multiLanguage.enabled_languages.includes(lang.code);
                          return (
                            <label
                              key={lang.code}
                              className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${checked
                                ? 'bg-amber-50/70 border-amber-300 text-slate-900'
                                : 'bg-slate-50 border-slate-200 text-slate-500'
                                }`}
                            >
                              <div className="flex items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleLanguageEnabled(lang.code)}
                                  className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                                />
                                <div>
                                  <span className="font-bold block">{lang.name}</span>
                                  <span className="text-[11px] text-slate-500">{lang.native}</span>
                                </div>
                              </div>
                              <span className="font-mono text-[10px] uppercase text-slate-400">{lang.code}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2">
                      <label className="inline-flex items-center gap-2.5 cursor-pointer font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(multiLanguage.enable_google_translate_print)}
                          onChange={(e) =>
                            setMultiLanguage({ ...multiLanguage, enable_google_translate_print: e.target.checked })
                          }
                          className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                        />
                        <span>Enable Google Translate Regional Print Helper on Pledge Tickets &amp; Notices</span>
                      </label>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingSettings ? 'Saving...' : 'Save Language Settings'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* 3. PREFIX SETTINGS */}
              {settingsSub === 'prefix_settings' && (
                <form
                  onSubmit={handleSavePrefixes}
                  className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5 max-w-4xl"
                >
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-base font-black text-slate-900">Document &amp; ID Prefix Settings</h2>
                    <p className="text-xs text-slate-500">
                      Customize automatic numbering prefixes (2–8 uppercase letters/numbers) applied immediately to new records.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                    {[
                      { key: 'customer_prefix', label: 'Customer ID Prefix', sample: (v) => `${v || 'CUST'}-1004` },
                      { key: 'pledge_prefix', label: 'Pledge / Loan No Prefix', sample: (v) => `${v || 'PKT'}-2026-0004` },
                      { key: 'repledge_prefix', label: 'Repledge Ref Prefix', sample: (v) => `${v || 'RPL'}-BANK-2026-02` },
                      { key: 'receipt_prefix', label: 'Repayment Receipt Prefix', sample: (v) => `${v || 'RCP'}-2026-0002` },
                      { key: 'voucher_prefix', label: 'Account Voucher Prefix', sample: (v) => `${v || 'VCH'}-2026-105` },
                      { key: 'staff_prefix', label: 'Staff Code Prefix', sample: (v) => `${v || 'STF'}-06` }
                    ].map((field) => (
                      <div key={field.key} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <label className="block font-bold text-slate-700">{field.label}</label>
                        <input
                          type="text"
                          maxLength={8}
                          value={prefixSettings[field.key] || ''}
                          onChange={(e) =>
                            setPrefixSettings({
                              ...prefixSettings,
                              [field.key]: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                        <p className="text-[11px] text-slate-500">
                          Next format: <span className="font-mono font-bold text-amber-800">{field.sample(prefixSettings[field.key])}</span>
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingSettings ? 'Saving...' : 'Save Prefix Settings'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* 3B. ELECTRONIC WEIGHING SCALE INTEGRATION */}
              {settingsSub === 'weighing_scale' && (
                <form
                  onSubmit={handleSaveWeighingScale}
                  className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6 max-w-4xl"
                >
                  <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                        <Scale className="w-5 h-5 text-amber-600" />
                        <span>Electronic Jewellery Weighing Scale Integration</span>
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Connect electronic precision gold scales directly via Web Serial API (USB/RS-232 COM port) or local scale bridge daemon to capture verified weights with zero manual typing errors.
                      </p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-xs font-black uppercase ${weighingScale.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}>
                      {weighingScale.enabled ? 'Scale Enabled' : 'Scale Disabled'}
                    </span>
                  </div>

                  {/* Live Diagnostic & Test Weight Box */}
                  <div className="p-4 rounded-xl bg-slate-900 text-white shadow-inner space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-amber-400 font-bold uppercase tracking-wider">
                        <Scale className="w-4 h-4" />
                        <span>Live Scale Diagnostic Reader</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">
                        Browser Support: <strong className={isWebSerialSupported() ? 'text-emerald-400' : 'text-amber-400'}>
                          {isWebSerialSupported() ? 'Web Serial Ready' : 'Bridge / Manual Mode'}
                        </strong>
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-950 p-4 rounded-xl border border-slate-800">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">Active Weight Reading</span>
                        <div className="font-mono text-3xl font-black text-emerald-400 tracking-tight mt-0.5">
                          {Number(scaleLiveWeight > 0 ? scaleLiveWeight : (scaleDiagnosticReading?.weight || 0)).toFixed(3)}
                          <span className="text-sm font-sans font-bold text-emerald-200 ml-1.5">grams</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isWebSerialSupported() && (
                          <button
                            type="button"
                            onClick={handleTestScaleDiagnostic}
                            disabled={scaleDiagnosticLoading}
                            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${scaleDiagnosticLoading ? 'animate-spin' : ''}`} />
                            <span>Test Web Serial Connect</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            api.getScaleLive().then((res) => {
                              setScaleDiagnosticReading(res);
                              showBanner('success', `Scale bridge live reading: ${Number(res.weight || 0).toFixed(3)}g`);
                            }).catch((err) => {
                              showBanner('error', `Scale bridge offline: ${err.message}`);
                            });
                          }}
                          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer border border-slate-700"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Fetch Bridge Reading</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            scaleController.tare();
                            setScaleLiveWeight(0);
                            showBanner('success', 'Scale reading tared to 0.000g.');
                          }}
                          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer border border-slate-700"
                        >
                          Tare / Zero
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Settings Grid */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <input
                        type="checkbox"
                        id="scale_enabled"
                        checked={weighingScale.enabled}
                        onChange={(e) => setWeighingScale({ ...weighingScale, enabled: e.target.checked })}
                        className="w-4 h-4 rounded text-amber-600 accent-amber-600 cursor-pointer"
                      />
                      <label htmlFor="scale_enabled" className="text-xs font-bold text-slate-800 cursor-pointer">
                        Enable Electronic Jewellery Weighing Scale Integration across Pledge Entry &amp; Appraisals
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Primary Scale Connection Method
                        </label>
                        <select
                          value={weighingScale.connection_type}
                          onChange={(e) => setWeighingScale({ ...weighingScale, connection_type: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                        >
                          <option value="web_serial">Web Serial API (Direct USB / COM Port — Chrome &amp; Edge)</option>
                          <option value="bridge">Local Hardware Scale Bridge (HTTP Daemon endpoint)</option>
                          <option value="manual">Manual Entry Only (Fallback when scale is offline)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Scale Make &amp; Model Description
                        </label>
                        <input
                          type="text"
                          value={weighingScale.model_name || ''}
                          onChange={(e) => setWeighingScale({ ...weighingScale, model_name: e.target.value })}
                          placeholder="e.g. Sartorius / Essae / Phoenix Jewellery Scale 0.001g"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-medium text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>

                    {/* Serial Parameters */}
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700 block">
                        Serial / RS-232 Communication Parameters
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <label className="block font-medium text-slate-600 mb-1">Baud Rate</label>
                          <select
                            value={weighingScale.baud_rate}
                            onChange={(e) => setWeighingScale({ ...weighingScale, baud_rate: Number(e.target.value) })}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-slate-900"
                          >
                            <option value={2400}>2400</option>
                            <option value={4800}>4800</option>
                            <option value={9600}>9600 (Standard)</option>
                            <option value={19200}>19200</option>
                            <option value={115200}>115200</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-medium text-slate-600 mb-1">Data Bits</label>
                          <select
                            value={weighingScale.data_bits}
                            onChange={(e) => setWeighingScale({ ...weighingScale, data_bits: Number(e.target.value) })}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-slate-900"
                          >
                            <option value={8}>8 bits</option>
                            <option value={7}>7 bits</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-medium text-slate-600 mb-1">Stop Bits</label>
                          <select
                            value={weighingScale.stop_bits}
                            onChange={(e) => setWeighingScale({ ...weighingScale, stop_bits: Number(e.target.value) })}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-slate-900"
                          >
                            <option value={1}>1 bit</option>
                            <option value={2}>2 bits</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-medium text-slate-600 mb-1">Parity</label>
                          <select
                            value={weighingScale.parity}
                            onChange={(e) => setWeighingScale({ ...weighingScale, parity: e.target.value })}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-slate-900"
                          >
                            <option value="none">None</option>
                            <option value="even">Even</option>
                            <option value="odd">Odd</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Bridge Endpoint & Tare Deduction */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Hardware Scale Bridge Endpoint URL
                        </label>
                        <input
                          type="text"
                          value={weighingScale.bridge_url || ''}
                          onChange={(e) => setWeighingScale({ ...weighingScale, bridge_url: e.target.value })}
                          placeholder="http://localhost:8989/scale or /api/scale/live"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                        <p className="text-[11px] text-slate-400 mt-1">
                          Used when running a local USB/serial daemon or fallback proxy.
                        </p>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Default Tare / Bag Deduction (Grams)
                        </label>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={weighingScale.tare_deduction_grams}
                          onChange={(e) => setWeighingScale({ ...weighingScale, tare_deduction_grams: Number(e.target.value) })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                        <p className="text-[11px] text-slate-400 mt-1">
                          Default deduction for jewellery plastic zip pouches or scale tray.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <input
                        type="checkbox"
                        id="allow_manual_override"
                        checked={weighingScale.allow_manual_override}
                        onChange={(e) => setWeighingScale({ ...weighingScale, allow_manual_override: e.target.checked })}
                        className="w-4 h-4 rounded text-amber-600 accent-amber-600 cursor-pointer"
                      />
                      <label htmlFor="allow_manual_override" className="text-xs font-bold text-slate-800 cursor-pointer">
                        Allow manual weight typing override when scale is offline or undergoing calibration
                      </label>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs"
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingSettings ? 'Saving...' : 'Save Weighing Scale Settings'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* 5. PLEDGE PRINT DESIGN CUSTOMIZER & LIVE PREVIEW */}
              {settingsSub === 'pledge_print_design' && (
                <div className="space-y-6">
                  {/* Top Bar with Quick Actions */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 shrink-0">
                        <Printer className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                          Pledge Print Ticket &amp; Contract Customizer
                          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            Live Synced
                          </span>
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Customize layout, toggles, fee itemization, interest method, EMI split, and jewel item damage notes for official pawn tickets.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleResetPrintDesign}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                        title="Reset all settings to default"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Defaults</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingSettings}
                        onClick={handleSavePledgePrintDesign}
                        className="px-5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer transition-colors"
                      >
                        <Save className="w-4 h-4" />
                        <span>{savingSettings ? 'Saving...' : 'Save & Apply Design'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* LEFT COLUMN: Configuration Controls (7 Cols on XL) */}
                    <div className="xl:col-span-7 space-y-5">
                      {/* Section 1: Print Layout & Paper Size */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                          <Layout className="w-4 h-4 text-amber-600" />
                          <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                            1. Layout Geometry &amp; Paper Mode
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                          <div>
                            <label className="block font-bold text-slate-700 mb-1.5">Ticket Format / Layout</label>
                            <select
                              value={pledgePrintDesign.print_layout}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, print_layout: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
                            >
                              <option value="dual_copy">Dual Copy (Company + Customer on 1 Sheet)</option>
                              <option value="single_copy">Single Copy (Full Page Customer Copy)</option>
                              <option value="thermal_80mm">Thermal Roll (80mm POS Slip)</option>
                            </select>
                            <span className="text-[11px] text-slate-500 mt-1 block">
                              Dual Copy provides office record &amp; customer receipt with perforated cut line.
                            </span>
                          </div>

                          <div>
                            <label className="block font-bold text-slate-700 mb-1.5">Paper Media Size</label>
                            <select
                              value={pledgePrintDesign.paper_size}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, paper_size: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
                            >
                              <option value="a4">Standard A4 Sheet (Recommended)</option>
                              <option value="a5">Compact A5 Sheet</option>
                              <option value="thermal">80mm Continuous Thermal POS</option>
                            </select>
                            <span className="text-[11px] text-slate-500 mt-1 block">
                              Optimizes font scaling and print margins for targeted printer media.
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Section 2: Header Branding & Letterhead */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                          <Building2 className="w-4 h-4 text-amber-600" />
                          <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                            2. Letterhead Branding &amp; Headers
                          </h3>
                        </div>

                        <div className="space-y-3 text-xs">
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Pledge Ticket Main Title</label>
                            <input
                              type="text"
                              value={pledgePrintDesign.header_title}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, header_title: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
                              placeholder="e.g. PLEDGE TICKET & GOLD APPRAISAL CONTRACT"
                            />
                          </div>

                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Sub-Title / Statutory Tagline</label>
                            <input
                              type="text"
                              value={pledgePrintDesign.sub_title}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, sub_title: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
                              placeholder="e.g. Authorized Pawn Brokers & Gold Loan Bankers"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                              <div>
                                <span className="font-bold text-slate-800 text-xs block">Company Logo &amp; Name</span>
                                <span className="text-[11px] text-slate-500">Render brand mark on letterhead</span>
                              </div>
                              <input
                                type="checkbox"
                                checked={pledgePrintDesign.show_company_logo}
                                onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_company_logo: e.target.checked })}
                                className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                              />
                            </label>

                            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                              <div>
                                <span className="font-bold text-slate-800 text-xs block">Branch Details</span>
                                <span className="text-[11px] text-slate-500">Address, city, contact numbers</span>
                              </div>
                              <input
                                type="checkbox"
                                checked={pledgePrintDesign.show_branch_details}
                                onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_branch_details: e.target.checked })}
                                className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                              />
                            </label>

                            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                              <div>
                                <span className="font-bold text-slate-800 text-xs block">License &amp; GSTIN</span>
                                <span className="text-[11px] text-slate-500">Statutory pawn broker registration</span>
                              </div>
                              <input
                                type="checkbox"
                                checked={pledgePrintDesign.show_license_gst}
                                onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_license_gst: e.target.checked })}
                                className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                              />
                            </label>

                            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                              <div>
                                <span className="font-bold text-slate-800 text-xs block">Machine Barcode</span>
                                <span className="text-[11px] text-slate-500">Code128 scannable packet barcode</span>
                              </div>
                              <input
                                type="checkbox"
                                checked={pledgePrintDesign.show_barcode}
                                onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_barcode: e.target.checked })}
                                className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                              />
                            </label>

                            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                              <div>
                                <span className="font-bold text-slate-800 text-xs block">Customer QR Code</span>
                                <span className="text-[11px] text-slate-500">Mobile quick verification QR code</span>
                              </div>
                              <input
                                type="checkbox"
                                checked={pledgePrintDesign.show_qr_code}
                                onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_qr_code: e.target.checked })}
                                className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Section 3: Loan Details, Fees & Interest Method */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                          <FileText className="w-4 h-4 text-amber-600" />
                          <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                            3. Loan Dates, Fee Itemization &amp; Interest Method
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                            <div>
                              <span className="font-bold text-slate-800 text-xs block">Active Loan Date</span>
                              <span className="text-[11px] text-slate-500">Loan sanction / disbursement date</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_loan_date}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_loan_date: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                            <div>
                              <span className="font-bold text-slate-800 text-xs block">Maturity / Due Date</span>
                              <span className="text-[11px] text-slate-500">End of tenure &amp; statutory due date</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_due_date}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_due_date: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-800 text-xs">Doc &amp; Appraisal Fees</span>
                                <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">New</span>
                              </div>
                              <span className="text-[11px] text-slate-500">Itemize Doc Fee &amp; Appraisal Fee</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_doc_appraisal_fees}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_doc_appraisal_fees: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-800 text-xs">Interest Method (Pre / Post)</span>
                                <span className="px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">New</span>
                              </div>
                              <span className="text-[11px] text-slate-500">Show Pre-upfront or Post-arrears badge</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_interest_method}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_interest_method: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer sm:col-span-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-800 text-xs">EMI Schedule Breakdown</span>
                                <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">EMI Loans</span>
                              </div>
                              <span className="text-[11px] text-slate-500">Display Principal &amp; Interest installment split on EMI loan tickets</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_emi_breakdown}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_emi_breakdown: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>
                        </div>
                      </div>

                      {/* Section 4: Jewellery Appraisal & Weight Verification */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                          <Scale className="w-4 h-4 text-amber-600" />
                          <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                            4. Jewellery Items, Damage Notes &amp; Scale
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-800 text-xs">Item Damage / Condition</span>
                                <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">New</span>
                              </div>
                              <span className="text-[11px] text-slate-500">Show damage column in items table</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_damage_condition}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_damage_condition: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                            <div>
                              <span className="font-bold text-slate-800 text-xs block">Weighing Scale Badge</span>
                              <span className="text-[11px] text-slate-500">Show ⚖ Scale Verified stamp</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_scale_badge}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_scale_badge: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                            <div>
                              <span className="font-bold text-slate-800 text-xs block">Customer Photograph</span>
                              <span className="text-[11px] text-slate-500">Print customer photo on ticket</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_customer_photo}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_customer_photo: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                            <div>
                              <span className="font-bold text-slate-800 text-xs block">Jewellery Photograph</span>
                              <span className="text-[11px] text-slate-500">Print gold ornament photo on ticket</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_jewel_photo}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_jewel_photo: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>
                        </div>
                      </div>

                      {/* Section 5: Signatures & Legal Terms */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                          <Check className="w-4 h-4 text-amber-600" />
                          <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                            5. Signatures &amp; Statutory Terms
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                            <div>
                              <span className="font-bold text-slate-800 text-xs block">Borrower Signature</span>
                              <span className="text-[11px] text-slate-500">Signature line &amp; digital sign block</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_customer_signature}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_customer_signature: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer">
                            <div>
                              <span className="font-bold text-slate-800 text-xs block">Authorized Signatory</span>
                              <span className="text-[11px] text-slate-500">Branch seal &amp; officer signature line</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_authorized_signature}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_authorized_signature: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-amber-50/30 cursor-pointer sm:col-span-2">
                            <div>
                              <span className="font-bold text-slate-800 text-xs block">Include Statutory Terms</span>
                              <span className="text-[11px] text-slate-500">Print legal clause and pawn broker statutory notices</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={pledgePrintDesign.show_terms}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, show_terms: e.target.checked })}
                              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                            />
                          </label>
                        </div>

                        {pledgePrintDesign.show_terms && (
                          <div className="pt-2 text-xs">
                            <label className="block font-bold text-slate-700 mb-1">Custom Legal Terms &amp; Conditions</label>
                            <textarea
                              rows={3}
                              value={pledgePrintDesign.terms_text}
                              onChange={(e) => setPledgePrintDesign({ ...pledgePrintDesign, terms_text: e.target.value })}
                              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-amber-500 text-[11.5px] leading-relaxed"
                              placeholder="Type legal terms..."
                            />
                          </div>
                        )}
                      </div>

                      {/* Bottom Sticky Action Bar */}
                      <div className="flex items-center justify-end gap-3 pt-2">
                        <button
                          type="button"
                          onClick={handleResetPrintDesign}
                          className="px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Reset to Defaults
                        </button>
                        <button
                          type="button"
                          disabled={savingSettings}
                          onClick={handleSavePledgePrintDesign}
                          className="px-6 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer"
                        >
                          <Save className="w-4 h-4" />
                          <span>{savingSettings ? 'Saving Settings...' : 'Save & Apply to Pledge Print'}</span>
                        </button>
                      </div>
                    </div>

                    {/* RIGHT COLUMN: Live Interactive WYSIWYG Print Preview (5 Cols on XL) */}
                    <div className="xl:col-span-5 sticky top-6 space-y-3">
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                          <div className="flex items-center gap-2">
                            <Eye className="w-4 h-4 text-amber-600" />
                            <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                              Live Interactive Print Preview
                            </h3>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                            WYSIWYG Live
                          </span>
                        </div>

                        {/* Simulated Paper Container */}
                        <div className="bg-slate-100/80 p-3 rounded-xl border border-slate-200/90 overflow-hidden text-[9px] leading-tight font-sans">
                          {/* Simulated Dual Copy or Single Copy */}
                          <div className="space-y-3">
                            {/* Company Copy Half */}
                            <div className="bg-white border-2 border-slate-800 rounded-lg p-3 shadow-xs space-y-2">
                              {/* Header */}
                              <div className="flex items-start justify-between gap-2 border-b border-slate-900 pb-1.5">
                                <div>
                                  {pledgePrintDesign.show_company_logo && (
                                    <div className="font-black text-[12px] uppercase tracking-tight text-amber-900">
                                      MRT GOLD GOLD FINANCE
                                    </div>
                                  )}
                                  <div className="font-extrabold text-[10px] uppercase text-slate-900">
                                    {pledgePrintDesign.header_title || 'PLEDGE TICKET & GOLD APPRAISAL CONTRACT'}
                                  </div>
                                  {pledgePrintDesign.sub_title && (
                                    <div className="text-[8px] text-slate-600 italic">
                                      {pledgePrintDesign.sub_title}
                                    </div>
                                  )}
                                  {pledgePrintDesign.show_branch_details && (
                                    <div className="text-[8px] text-slate-600 mt-0.5">
                                      Main Branch &bull; 100 Feet Road, Chennai - 600017 &bull; Ph: 044-40003600
                                    </div>
                                  )}
                                  {pledgePrintDesign.show_license_gst && (
                                    <div className="text-[7.5px] font-mono text-slate-500">
                                      Lic: PB-CHN-2024-8841 &bull; GSTIN: 33AAACP3600F1Z4
                                    </div>
                                  )}
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="inline-block px-1.5 py-0.5 rounded text-[8px] font-black uppercase bg-slate-900 text-white">
                                    COMPANY COPY
                                  </span>
                                </div>
                              </div>

                              {/* Row 1: Loan & Customer Meta */}
                              <div className="grid grid-cols-12 gap-1.5 py-1 border-b border-slate-200">
                                <div className="col-span-8 space-y-1">
                                  <div className="grid grid-cols-3 gap-1 bg-slate-50 border border-slate-200 rounded px-1.5 py-1">
                                    <div>
                                      <span className="text-[7.5px] font-bold text-slate-500 block uppercase">Pledge No</span>
                                      <span className="font-mono font-black text-slate-900 text-[9.5px]">PLG-2026-0042</span>
                                    </div>
                                    {pledgePrintDesign.show_loan_date && (
                                      <div>
                                        <span className="text-[7.5px] font-bold text-slate-500 block uppercase">Loan Date</span>
                                        <span className="font-mono font-bold text-slate-800">2026-11-26</span>
                                      </div>
                                    )}
                                    {pledgePrintDesign.show_due_date && (
                                      <div>
                                        <span className="text-[7.5px] font-bold text-slate-500 block uppercase">Due Date</span>
                                        <span className="font-mono font-bold text-red-700">2027-11-25</span>
                                      </div>
                                    )}
                                  </div>

                                  <div className="text-[8.5px] space-y-0.5">
                                    <div className="font-extrabold text-slate-900">
                                      M. Rajesh Kumar <span className="text-amber-800 font-mono">(CUST-0028)</span>
                                    </div>
                                    <div className="text-slate-600 truncate">
                                      No. 45, Gandhi Road, T. Nagar, Chennai - 600017
                                    </div>
                                    <div className="text-slate-700 font-mono">
                                      Mobile: <strong>9876543210</strong> &bull; Aadhaar: <strong>XXXX-XXXX-8912</strong>
                                    </div>
                                    {pledgePrintDesign.show_barcode && (
                                      <div className="text-[7.5px] font-mono text-slate-500">
                                        ||| PLG-2026-0042 |||
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Photos */}
                                <div className="col-span-4 flex items-center justify-end gap-1.5">
                                  {pledgePrintDesign.show_customer_photo && (
                                    <div className="flex flex-col items-center">
                                      <div className="w-10 h-10 rounded border border-slate-300 bg-slate-200 flex items-center justify-center font-bold text-slate-600 text-[9px]">
                                        MR
                                      </div>
                                      <span className="text-[7px] text-slate-500 font-bold uppercase mt-0.5">Photo</span>
                                    </div>
                                  )}
                                  {pledgePrintDesign.show_jewel_photo && (
                                    <div className="flex flex-col items-center">
                                      <div className="w-10 h-10 rounded border border-amber-300 bg-amber-50 flex items-center justify-center font-bold text-amber-700 text-[8px]">
                                        Jewel
                                      </div>
                                      <span className="text-[7px] text-amber-800 font-bold uppercase mt-0.5">Ornaments</span>
                                    </div>
                                  )}
                                  {pledgePrintDesign.show_qr_code && (
                                    <div className="flex flex-col items-center">
                                      <div className="w-10 h-10 rounded border border-slate-300 bg-white flex items-center justify-center">
                                        <QrCode className="w-7 h-7 text-slate-800" />
                                      </div>
                                      <span className="text-[7px] text-slate-500 font-bold uppercase mt-0.5">Verify QR</span>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Row 2: Items Table with Damage Column */}
                              <div>
                                <table className="w-full text-left border border-slate-300 text-[8px]">
                                  <thead className="bg-slate-100 font-bold border-b border-slate-300">
                                    <tr>
                                      <th className="px-1 py-0.5">S.No</th>
                                      <th className="px-1 py-0.5">Item Description</th>
                                      {pledgePrintDesign.show_damage_condition && (
                                        <th className="px-1 py-0.5 text-rose-700">Damage / Condition</th>
                                      )}
                                      <th className="px-1 py-0.5 text-center">Qty</th>
                                      <th className="px-1 py-0.5 text-right">Gross (g)</th>
                                      <th className="px-1 py-0.5 text-right">Net (g)</th>
                                      <th className="px-1 py-0.5 text-center">Purity</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200 font-mono">
                                    <tr>
                                      <td className="px-1 py-0.5">1</td>
                                      <td className="px-1 py-0.5 font-sans font-semibold text-slate-900">Gold Bangles (Set)</td>
                                      {pledgePrintDesign.show_damage_condition && (
                                        <td className="px-1 py-0.5 font-sans text-rose-700 font-medium">None / Good</td>
                                      )}
                                      <td className="px-1 py-0.5 text-center">2</td>
                                      <td className="px-1 py-0.5 text-right">
                                        24.500
                                        {pledgePrintDesign.show_scale_badge && (
                                          <span className="block text-[6.5px] font-sans font-bold text-emerald-700">SCALE</span>
                                        )}
                                      </td>
                                      <td className="px-1 py-0.5 text-right font-bold text-amber-900">23.200</td>
                                      <td className="px-1 py-0.5 text-center font-bold">22K</td>
                                    </tr>
                                    <tr>
                                      <td className="px-1 py-0.5">2</td>
                                      <td className="px-1 py-0.5 font-sans font-semibold text-slate-900">Gold Necklace</td>
                                      {pledgePrintDesign.show_damage_condition && (
                                        <td className="px-1 py-0.5 font-sans text-rose-700 font-medium">Hook Dent</td>
                                      )}
                                      <td className="px-1 py-0.5 text-center">1</td>
                                      <td className="px-1 py-0.5 text-right">
                                        16.000
                                        {pledgePrintDesign.show_scale_badge && (
                                          <span className="block text-[6.5px] font-sans font-bold text-emerald-700">SCALE</span>
                                        )}
                                      </td>
                                      <td className="px-1 py-0.5 text-right font-bold text-amber-900">14.800</td>
                                      <td className="px-1 py-0.5 text-center font-bold">22K</td>
                                    </tr>
                                  </tbody>
                                  <tfoot className="bg-slate-50 font-bold border-t border-slate-300 font-mono">
                                    <tr>
                                      <td colSpan={pledgePrintDesign.show_damage_condition ? 3 : 2} className="px-1 py-0.5 text-right font-sans">
                                        {pledgePrintDesign.show_scale_badge && (
                                          <span className="inline-block text-[7px] text-emerald-800 bg-emerald-100 border border-emerald-300 px-1 py-0.2 rounded mr-1">
                                            ⚖ SCALE VERIFIED
                                          </span>
                                        )}
                                        Total Weight:
                                      </td>
                                      <td className="px-1 py-0.5 text-center">3</td>
                                      <td className="px-1 py-0.5 text-right">40.500g</td>
                                      <td className="px-1 py-0.5 text-right text-amber-950 font-black">38.000g</td>
                                      <td className="px-1 py-0.5 text-center">22K</td>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>

                              {/* Row 3: Financial Summary Box */}
                              <div className="bg-amber-50/70 border border-amber-200 rounded p-1.5 space-y-0.5 text-[8.5px]">
                                <div className="flex justify-between">
                                  <span>Scheme: <strong>Standard Gold Scheme (1.5%/mo)</strong></span>
                                  {pledgePrintDesign.show_interest_method && (
                                    <span className="font-bold px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-900 border border-indigo-200 text-[7.5px]">
                                      METHOD: PRE (Upfront Interest)
                                    </span>
                                  )}
                                </div>
                                <div className="flex justify-between">
                                  <span>Sanctioned Principal: <strong>₹1,50,000</strong></span>
                                  <span>Interest Rate: <strong>1.5% / mo</strong></span>
                                </div>
                                {pledgePrintDesign.show_doc_appraisal_fees && (
                                  <div className="flex justify-between text-slate-600 text-[8px]">
                                    <span>Doc Charges: <strong>-₹75</strong> &bull; Appraisal Fee: <strong>-₹150</strong></span>
                                    <span>Proc Fee: <strong>-₹250</strong></span>
                                  </div>
                                )}
                                {pledgePrintDesign.show_interest_method && (
                                  <div className="flex justify-between text-amber-900 text-[8px] font-semibold">
                                    <span>Advance Month 1 Interest Deducted Upfront:</span>
                                    <span>-₹2,250</span>
                                  </div>
                                )}
                                {pledgePrintDesign.show_emi_breakdown && (
                                  <div className="flex justify-between text-emerald-900 text-[8px] font-bold bg-emerald-50/80 px-1 py-0.5 rounded border border-emerald-200">
                                    <span>EMI Breakdown (6 Months):</span>
                                    <span>₹26,300/mo (Principal ₹25,000 + Interest ₹1,300)</span>
                                  </div>
                                )}
                                <div className="flex justify-between pt-0.5 border-t border-amber-300 font-black text-[9.5px] text-slate-900">
                                  <span>Net Cash Disbursed:</span>
                                  <span className="text-amber-950 font-mono">₹1,47,275</span>
                                </div>
                              </div>

                              {/* Legal Terms & Signatures */}
                              {pledgePrintDesign.show_terms && (
                                <p className="text-[7.5px] text-slate-500 leading-tight border-t border-slate-200 pt-1">
                                  {pledgePrintDesign.terms_text}
                                </p>
                              )}

                              <div className="grid grid-cols-2 gap-4 pt-1 text-center text-[8px]">
                                {pledgePrintDesign.show_customer_signature ? (
                                  <div className="border-t border-slate-700 pt-0.5 font-bold text-slate-800">
                                    Borrower Signature
                                  </div>
                                ) : <div />}
                                {pledgePrintDesign.show_authorized_signature ? (
                                  <div className="border-t border-slate-700 pt-0.5 font-extrabold text-slate-900">
                                    Authorized Signatory — MRT GOLD
                                  </div>
                                ) : <div />}
                              </div>
                            </div>

                            {/* Dual Copy Cut Line Preview */}
                            {pledgePrintDesign.print_layout === 'dual_copy' && (
                              <div className="border-t-2 border-dashed border-slate-400 py-1.5 flex items-center justify-center gap-2 text-[8px] font-bold uppercase text-slate-500 tracking-wider">
                                <Scissors className="w-3.5 h-3.5 text-slate-600" />
                                <span>Cut along dotted line — Detach Customer Copy</span>
                              </div>
                            )}

                            {/* Customer Copy Preview (if dual_copy) */}
                            {pledgePrintDesign.print_layout === 'dual_copy' && (
                              <div className="bg-white border-2 border-amber-700 rounded-lg p-2.5 shadow-xs opacity-90 text-[8px] space-y-1.5">
                                <div className="flex justify-between items-center border-b border-amber-900 pb-1">
                                  <span className="font-black text-amber-950 uppercase text-[9px]">
                                    CUSTOMER COPY (BORROWER RECEIPT)
                                  </span>
                                  <span className="font-mono font-bold text-slate-800">PLG-2026-0042</span>
                                </div>
                                <div className="flex justify-between text-slate-700">
                                  <span>Borrower: <strong>M. Rajesh Kumar</strong></span>
                                  <span>Net Weight: <strong>38.000g (22K)</strong></span>
                                  <span>Principal: <strong>₹1,50,000</strong></span>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 6. BACKUP */}
              {settingsSub === 'backup' && (
                <div className="space-y-5 max-w-4xl">
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                      <div>
                        <h2 className="text-base font-black text-slate-900">Full ERP Data Backup &amp; Export</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Export a complete, password-redacted JSON snapshot of customers, pledges, repledges, repayments, ledgers, vouchers, schemes, and settings.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={downloadingBackup}
                        onClick={handleDownloadBackup}
                        className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer whitespace-nowrap"
                      >
                        <HardDriveDownload className="w-4 h-4 text-amber-400" />
                        <span>{downloadingBackup ? 'Preparing Snapshot...' : 'Download Full JSON Backup'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
                      {[
                        { label: 'Customers', value: backupSummary.customers_count },
                        { label: 'Pledges', value: backupSummary.pledges_count },
                        { label: 'Repledges', value: backupSummary.repledges_count },
                        { label: 'Repayments', value: backupSummary.repayments_count },
                        { label: 'Vouchers', value: backupSummary.vouchers_count },
                        { label: 'Ledgers', value: backupSummary.ledgers_count },
                        { label: 'Staff Accounts', value: backupSummary.staff_count },
                        { label: 'Loan Schemes', value: backupSummary.schemes_count },
                        { label: 'Branches', value: backupSummary.locations_count }
                      ].map((stat) => (
                        <div key={stat.label} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <span className="text-[11px] font-semibold text-slate-500 block">{stat.label}</span>
                          <span className="text-lg font-black font-mono tabular-nums text-slate-900 mt-0.5 block">
                            {stat.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Backup Audit Log */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                    <div className="px-5 py-3.5 border-b border-slate-100">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Recent Backup Exports</h3>
                    </div>
                    {backupSummary.history && backupSummary.history.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase">
                              <th className="py-2.5 px-4">Snapshot File</th>
                              <th className="py-2.5 px-4">Exported By</th>
                              <th className="py-2.5 px-4 text-right">Records</th>
                              <th className="py-2.5 px-4 text-right">Size</th>
                              <th className="py-2.5 px-4 text-right">Timestamp</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {backupSummary.history.map((item) => (
                              <tr key={item.id}>
                                <td className="py-2.5 px-4 font-mono font-semibold text-slate-800">{item.filename}</td>
                                <td className="py-2.5 px-4 text-slate-700">{item.created_by}</td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{item.total_records}</td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">{item.size_kb} KB</td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                                  {new Date(item.created_at).toLocaleString('en-IN')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="p-8 text-center text-xs text-slate-500">
                        No backup snapshots downloaded in this session yet. Click &ldquo;Download Full JSON Backup&rdquo; above to generate your first archive.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* CREATE / EDIT STAFF MODAL (Roles, Window, Branch, Screen Ticks)   */}
      {/* ================================================================= */}
      {showStaffModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
          onClick={() => setShowStaffModal(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-white px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {editingStaff ? `Edit Staff: ${editingStaff.full_name}` : 'Create Staff Member & Permissions'}
                </h3>
                <p className="text-xs text-slate-500">
                  Configure credentials, role, allowed login hours, branch scope, and ticked screen access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStaffModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="p-6 space-y-5 text-xs">
              {staffFormError && (
                <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{staffFormError}</span>
                </div>
              )}

              {/* Identity & Role */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={staffForm.full_name}
                    onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })}
                    placeholder="e.g. A. Karthikeyan"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">Staff Role *</label>
                  <select
                    value={staffForm.role}
                    onChange={(e) => handleRoleChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
                  >
                    {STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                {/* Username & Password */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">Username *</label>
                  <input
                    type="text"
                    required
                    value={staffForm.username}
                    onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value.trim() })}
                    placeholder="e.g. karthik.staff"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    {editingStaff ? 'New Password (leave blank to keep current)' : 'Password *'}
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required={!editingStaff}
                      value={staffForm.password}
                      onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                      placeholder={editingStaff ? '•••••••• (unchanged)' : 'Minimum 4 characters'}
                      className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Branch Assignment */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">Assigned Branch *</label>
                  <select
                    value={staffForm.branch_location_id}
                    onChange={(e) => setStaffForm({ ...staffForm, branch_location_id: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-amber-500"
                  >
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.location_name} ({loc.location_code})
                      </option>
                    ))}
                  </select>
                  {(staffForm.role === 'Super Admin' || staffForm.role === 'Admin') && (
                    <label className="inline-flex items-center gap-2 mt-2 cursor-pointer text-[11px] font-semibold text-slate-600">
                      <input
                        type="checkbox"
                        checked={staffForm.role === 'Super Admin' ? true : staffForm.all_branches}
                        disabled={staffForm.role === 'Super Admin'}
                        onChange={(e) => setStaffForm({ ...staffForm, all_branches: e.target.checked })}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-amber-600"
                      />
                      <span>Allow sign-in across all active branches</span>
                    </label>
                  )}
                </div>

                {/* Status + Contact + Salary */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">Mobile (10 Digits)</label>
                    <input
                      type="text"
                      maxLength={10}
                      value={staffForm.phone}
                      onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                      placeholder="9840112233"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">Monthly Salary (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={staffForm.monthly_salary}
                      onChange={(e) => setStaffForm({ ...staffForm, monthly_salary: e.target.value })}
                      placeholder="22000"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">Account Status</label>
                    <select
                      value={staffForm.is_active}
                      onChange={(e) => setStaffForm({ ...staffForm, is_active: Number(e.target.value) })}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-amber-500"
                    >
                      <option value={1}>Active</option>
                      <option value={0}>Inactive</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Staff Company Access Control (Multi-Company Checkboxes) */}
              {companiesList.length > 0 && (
                <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-indigo-950">
                      <Building2 className="w-4 h-4 text-indigo-600" />
                      <span>Permitted Company Accounts (Single-Shop Multi-Company Access)</span>
                    </div>
                    <span className="text-[11px] font-semibold text-indigo-700">
                      {staffForm.role === 'Super Admin' ? 'Super Admin accesses all companies' : 'Tick companies this staff can view & post entries for'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {companiesList.map((comp) => {
                      const isChecked = staffForm.role === 'Super Admin' || (staffForm.allowed_company_ids || []).includes(comp.id);
                      return (
                        <label
                          key={comp.id}
                          className={`flex items-center justify-between gap-2 p-3 rounded-xl border cursor-pointer transition ${isChecked ? 'bg-white border-indigo-400 shadow-2xs' : 'bg-slate-50 border-slate-200 opacity-75'
                            }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={staffForm.role === 'Super Admin'}
                              onChange={() => toggleStaffCompany(comp.id)}
                              className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                            />
                            <div>
                              <span className="font-bold text-slate-900 block">{comp.company_name}</span>
                              <span className="text-[10px] font-mono text-slate-500">
                                Prefixes: {comp.pledge_prefix} / {comp.receipt_prefix}
                              </span>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                            {comp.short_code}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Login Time Window Restriction (From Time / To Time) */}
              <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <Clock className="w-4 h-4 text-amber-700" />
                    <span>Login Time Restriction (IST)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStaffForm((p) => ({ ...p, login_from_time: '09:00', login_to_time: '20:00' }))}
                      className="px-2.5 py-1 rounded-md bg-white border border-amber-300 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      09:00 – 20:00 Shift
                    </button>
                    <button
                      type="button"
                      onClick={() => setStaffForm((p) => ({ ...p, login_from_time: '00:00', login_to_time: '23:59' }))}
                      className="px-2.5 py-1 rounded-md bg-white border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      24/7 Access
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">From Time *</label>
                    <input
                      type="time"
                      required
                      value={staffForm.login_from_time}
                      onChange={(e) => setStaffForm({ ...staffForm, login_from_time: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-lg border border-amber-300 bg-white font-mono text-slate-900 focus:outline-none focus:border-amber-600"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">To Time *</label>
                    <input
                      type="time"
                      required
                      value={staffForm.login_to_time}
                      onChange={(e) => setStaffForm({ ...staffForm, login_to_time: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-lg border border-amber-300 bg-white font-mono text-slate-900 focus:outline-none focus:border-amber-600"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-amber-900/80">
                  Logins outside this window are blocked automatically by the authentication server.
                </p>
              </div>

              {/* Granular 14-Screen x 4-Column (Create, View, Edit, Delete) CRUD Permissions Matrix */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <Key className="w-4 h-4 text-amber-600" />
                    <span>
                      Role-Based CRUD Screen Access Matrix ({countCrudStats(staffForm.crud_permissions).screensEnabled}/14 screens · {countCrudStats(staffForm.crud_permissions).totalTicks}/56 ticks)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setStaffForm((p) => ({
                          ...p,
                          crud_permissions: cloneCrudMatrix(ROLE_DEFAULT_CRUD['Super Admin'], 'Super Admin')
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-xs font-bold text-emerald-900 cursor-pointer"
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>Tick All (Full CRUD)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setStaffForm((p) => ({
                          ...p,
                          crud_permissions: cloneCrudMatrix(ROLE_DEFAULT_CRUD[p.role], p.role)
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 border border-slate-200 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Role Defaults</span>
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-extrabold uppercase">
                          <th className="py-2.5 px-3.5">Screen / Module (14)</th>
                          {CRUD_ACTIONS.map((action) => {
                            const colAll = CRUD_SCREEN_DEFINITIONS.every((s) => Boolean(staffForm.crud_permissions?.[s.key]?.[action]));
                            return (
                              <th key={action} className="py-2.5 px-2.5 text-center whitespace-nowrap">
                                <label className="inline-flex flex-col items-center gap-1 cursor-pointer">
                                  <span>{action}</span>
                                  <input
                                    type="checkbox"
                                    checked={colAll}
                                    onChange={() => toggleCrudColumnAll(action)}
                                    title={`Toggle ${action} for all screens`}
                                    className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                                  />
                                </label>
                              </th>
                            );
                          })}
                          <th className="py-2.5 px-2.5 text-center">All</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {CRUD_SCREEN_DEFINITIONS.map((screen) => {
                          const row = staffForm.crud_permissions?.[screen.key] || { create: false, view: false, edit: false, delete: false };
                          const rowAll = row.create && row.view && row.edit && row.delete;
                          const anyOn = row.create || row.view || row.edit || row.delete;
                          return (
                            <tr
                              key={screen.key}
                              className={`transition-colors ${anyOn ? 'bg-emerald-50/35 hover:bg-emerald-50/60' : 'hover:bg-slate-50'}`}
                            >
                              <td className="py-2.5 px-3.5">
                                <span className="font-bold text-slate-900 block leading-snug">{screen.label}</span>
                                <span className="text-slate-500 text-xs block">{screen.desc}</span>
                              </td>
                              {CRUD_ACTIONS.map((action) => (
                                <td key={action} className="py-2.5 px-2.5 text-center">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(row[action])}
                                    onChange={() => toggleCrudCell(screen.key, action)}
                                    aria-label={`${screen.label} ${action}`}
                                    className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                  />
                                </td>
                              ))}
                              <td className="py-2.5 px-2.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => toggleCrudRowAll(screen.key)}
                                  className={`px-2 py-1 rounded-md text-xs font-bold border cursor-pointer ${rowAll
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                    }`}
                                >
                                  {rowAll ? 'Full' : 'All'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowStaffModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingStaff ? 'Saving...' : editingStaff ? 'Update Staff Account' : 'Create Staff Account'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL (No window.confirm) */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black text-slate-900">Remove Staff Account?</h3>
            <p className="text-slate-600 leading-relaxed">
              Are you sure you want to permanently remove <strong className="text-slate-900">{deleteTarget.full_name}</strong> ({deleteTarget.role} · @{deleteTarget.username})? They will immediately lose access to MRT Gold.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteStaff}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
              >
                Remove Staff
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
