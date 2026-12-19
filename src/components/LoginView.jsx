import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Eye,
  EyeOff,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  X,
  User,
  Lock,
  Building2,
  ChevronDown,
  Search,
  Check,
  Sparkles,
  Smartphone
} from 'lucide-react';
import { api } from '../services/api.js';
import showroomBg from '../assets/images/image_7244ff.jpg';
import showroomPanelBg from '../assets/images/gold_finance_showroom_1795173415018.jpg';

const USERNAME_OR_STAFF_PATTERN = /^[a-zA-Z0-9._-]{2,50}$/;

function MRT GoldLogo() {
  return (
    <div className="flex flex-col items-center justify-center text-center">
      <div className="flex items-center gap-3">
        <svg
          width="44"
          height="44"
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="shrink-0 drop-shadow-md"
        >
          <defs>
            <linearGradient id="p360LoginGold" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FCE181" />
              <stop offset="50%" stopColor="#D4A017" />
              <stop offset="100%" stopColor="#9A6F0C" />
            </linearGradient>
            <linearGradient id="p360InnerGold" x1="16" y1="16" x2="32" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF2B2" />
              <stop offset="60%" stopColor="#E2A91D" />
              <stop offset="100%" stopColor="#A2740E" />
            </linearGradient>
          </defs>
          <rect width="48" height="48" rx="14" fill="#071738" />
          <rect
            x="1"
            y="1"
            width="46"
            height="46"
            rx="13"
            stroke="url(#p360LoginGold)"
            strokeWidth="1.8"
          />
          <circle cx="24" cy="24" r="14" stroke="url(#p360LoginGold)" strokeWidth="2.2" />
          <circle cx="24" cy="24" r="10" stroke="#FCE181" strokeWidth="1" strokeDasharray="2.5 2.5" opacity="0.85" />
          <path d="M24 13.5L31.5 24L24 34.5L16.5 24L24 13.5Z" fill="url(#p360InnerGold)" />
          <circle cx="24" cy="24" r="3" fill="#071738" />
        </svg>

        <span className="text-[28px] font-black tracking-tight text-[#071738] leading-none">
          PLEDGE<span className="bg-gradient-to-r from-[#D4A017] via-[#C49010] to-[#8C6207] bg-clip-text text-transparent">360</span>
        </span>
      </div>

      <p className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#9A6F0C]">
        Gold Finance &amp; Vault CRM
      </p>
    </div>
  );
}

export default function LoginView({ onLoginSuccess, statusNotice = '' }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [branchId, setBranchId] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Dynamic active branches state (fetched strictly from backend API)
  const [branches, setBranches] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [branchesError, setBranchesError] = useState('');

  // Searchable branch dropdown UI state
  const [branchDropdownOpen, setBranchDropdownOpen] = useState(false);
  const [branchSearch, setBranchSearch] = useState('');
  const branchDropdownRef = useRef(null);
  const branchSearchInputRef = useRef(null);

  // Form validation & submission state
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Forgot Password modal state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotResult, setForgotResult] = useState(null);
  const [forgotError, setForgotError] = useState('');

  // Load remembered username/branch preferences (NEVER stores password)
  useEffect(() => {
    const prefs = api.getRememberedLoginPrefs();
    if (prefs?.identifier) {
      setIdentifier(prefs.identifier);
      setRememberMe(true);
    }
    if (prefs?.branchId) {
      setBranchId(prefs.branchId);
    }
  }, []);

  // Fetch active branches dynamically from backend API
  const fetchBranches = useCallback(async () => {
    setBranchesLoading(true);
    setBranchesError('');
    try {
      const data = await api.getActiveBranches();
      const activeList = Array.isArray(data)
        ? data.filter((b) => b && (b.is_active === undefined || b.is_active === true))
        : [];
      setBranches(activeList);

      // Verify or auto-select branch
      setBranchId((current) => {
        if (!current) {
          // If only 1 branch exists, pre-select it
          return activeList.length === 1 ? String(activeList[0].id) : '';
        }
        const stillExists = activeList.some((b) => String(b.id) === String(current));
        return stillExists ? current : (activeList.length === 1 ? String(activeList[0].id) : '');
      });
    } catch (err) {
      setBranches([]);
      setBranchesError(err.message || 'Unable to load active branches.');
    } finally {
      setBranchesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBranches();
  }, [fetchBranches]);

  // Handle click outside to close searchable branch dropdown
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (branchDropdownRef.current && !branchDropdownRef.current.contains(e.target)) {
        setBranchDropdownOpen(false);
      }
    };
    if (branchDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      if (branchSearchInputRef.current) {
        setTimeout(() => branchSearchInputRef.current?.focus(), 50);
      }
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [branchDropdownOpen]);

  // Selected branch object
  const selectedBranchObj = useMemo(() => {
    if (!branchId) return null;
    return branches.find((b) => String(b.id) === String(branchId)) || null;
  }, [branches, branchId]);

  // Filtered branches for searchable dropdown
  const filteredBranches = useMemo(() => {
    const term = branchSearch.trim().toLowerCase();
    if (!term) return branches;
    return branches.filter((b) => {
      const name = (b.location_name || '').toLowerCase();
      const code = (b.location_code || '').toLowerCase();
      const city = (b.city || '').toLowerCase();
      const addr = (b.address || '').toLowerCase();
      return name.includes(term) || code.includes(term) || city.includes(term) || addr.includes(term);
    });
  }, [branches, branchSearch]);

  const validateLoginForm = () => {
    const errors = {};
    const trimmedId = identifier.trim();

    if (!trimmedId) {
      errors.identifier = 'Please enter your username.';
    } else if (!USERNAME_OR_STAFF_PATTERN.test(trimmedId)) {
      errors.identifier = 'Enter a valid username or staff ID (minimum 2 characters).';
    }

    if (!password) {
      errors.password = 'Please enter your password.';
    } else if (password.length < 4) {
      errors.password = 'Password must be at least 4 characters.';
    }

    if (branchesLoading) {
      errors.branchId = 'Please wait while active branches finish loading.';
    } else if (branches.length === 0) {
      errors.branchId = 'No active branches available. Please retry loading branches.';
    } else if (!branchId) {
      errors.branchId = 'Branch selection is mandatory. Please choose your operating branch.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!validateLoginForm()) return;

    setIsSubmitting(true);
    try {
      const data = await api.login({
        identifier: identifier.trim(),
        username: identifier.trim(),
        password,
        branchId: Number(branchId),
        rememberMe
      });
      onLoginSuccess(data);
    } catch (err) {
      setErrorMessage(err.message || 'Invalid credentials or branch authorization.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setForgotError('');
    setForgotResult(null);

    const target = forgotIdentifier.trim();
    if (!target) {
      setForgotError('Enter your registered username or staff ID.');
      return;
    }

    setForgotLoading(true);
    try {
      const res = await api.requestPasswordReset({ identifier: target, username: target });
      setForgotResult(res);
    } catch (err) {
      setForgotError(err.message || 'Unable to process password reset request.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleFillSuperAdmin = () => {
    setIdentifier('admin');
    setPassword('password123');
    if (!branchId && branches.length > 0) {
      setBranchId(String(branches[0].id));
    }
    setFieldErrors({});
    setErrorMessage('');
  };

  return (
    <div
      className="relative min-h-dvh w-full overflow-x-hidden bg-slate-900 text-[#1C1917] flex items-center justify-center p-4 sm:p-6 font-sans antialiased select-none"
    >
      {/* Full-bleed Gold Finance Showroom Background Image */}
      <img
        src={showroomBg}
        alt="MRT Gold Gold Finance Showroom"
        fetchPriority="high"
        referrerPolicy="no-referrer"
        className="fixed inset-0 w-dvw h-dvh object-cover object-center select-none pointer-events-none z-0"
        style={{ width: '100dvw', height: '100dvh', objectFit: 'cover', objectPosition: 'center' }}
      />
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-gradient-to-t from-black/50 via-black/20 to-black/35 pointer-events-none z-0"
      />
      {/* MODERN SPLIT-SCREEN AURUM-STYLE WARM IVORY & CHAMPAGNE GOLD CRM LOGIN */}
      <div className="relative z-10 w-full max-w-[920px] my-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl bg-white border border-[#ECE7DD] shadow-[0_24px_60px_-15px_rgba(28,25,23,0.18)] text-[#1C1917]">
          {/* Left Editorial Brand & Trust Panel (Desktop) */}
          <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#F6F2EA] border-r border-[#ECE7DD] p-9 relative overflow-hidden rounded-l-3xl">
            <img
              src={showroomPanelBg}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-20 pointer-events-none select-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-[#F6F2EA]/80 via-[#F6F2EA]/75 to-[#F6F2EA]/92 pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute -bottom-24 -right-24 w-64 h-64 rounded-full bg-[#B8934A]/10 pointer-events-none"
            />
            <div className="space-y-6 relative z-10">
              <div className="inline-flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#C9A458] to-[#9E7B34] shadow-sm flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className="text-lg font-bold tracking-tight text-[#1C1917] block leading-none">
                    PLEDGE<span className="text-[#B8934A]">360</span>
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-[#78716C]">
                    Gold Finance CRM
                  </span>
                </div>
              </div>

              <div className="pt-4">
                <h2 className="text-2xl font-semibold text-[#1C1917] tracking-tight leading-snug">
                  Precision gold loan &amp; branch vault operations.
                </h2>
                <p className="text-xs text-[#78716C] mt-2 leading-relaxed">
                  Manage customer e-KYC, real-time bullion valuation, bank repledge margins, and multi-branch ledgers from one unified workspace.
                </p>
              </div>

              <div className="space-y-2.5 pt-2">
                {[
                  { title: 'Live LTV & Bullion Guard', desc: 'Instant 22K/24K rate sync & margin alerts' },
                  { title: 'Multi-Branch Cloud Sync', desc: 'Unified MongoDB Atlas state across counters' },
                  { title: 'Role-Based Vault Audit', desc: 'Scrypt-secured staff access & bill trails' }
                ].map((item) => (
                  <div
                    key={item.title}
                    className="p-3 rounded-xl bg-white/80 border border-[#E7E0D3]/80 flex items-start gap-2.5"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#B8934A] mt-1.5 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-[#1C1917]">{item.title}</p>
                      <p className="text-[11px] text-[#78716C]">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-6 border-t border-[#E7E0D3] relative z-10">
              <p className="text-[11px] text-[#78716C] font-medium flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block shrink-0" />
                <span>Encrypted Session · RBI-Compliant Gold LTV</span>
              </p>
            </div>
          </div>

          {/* Right Sign-In Form Panel */}
          <div className="lg:col-span-7 p-6 sm:p-10 bg-white rounded-3xl lg:rounded-l-none lg:rounded-r-3xl">
            {/* Mobile Logo */}
            <div className="lg:hidden mb-4">
              <MRT GoldLogo />
            </div>

            {/* Welcome Back Header */}
            <div className="mb-6 text-center lg:text-left">
              <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
                Sign in to your workspace
              </h1>
              <p className="text-xs text-[#78716C] font-medium mt-1">
                Enter your staff credentials and select your active branch
              </p>
            </div>

          {/* Status Notice (e.g. Session Expired) */}
          {statusNotice && !errorMessage && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-50/95 border border-amber-300 text-amber-950 text-xs font-semibold shadow-xs"
            >
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span className="leading-snug">{statusNotice}</span>
            </div>
          )}

          {/* Server Auth Error */}
          {errorMessage && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-red-50/95 border border-red-300 text-red-800 text-xs font-semibold shadow-xs"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span className="leading-snug">{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate autoComplete="off" className="space-y-4">
            
            {/* USERNAME INPUT */}
            <div className="space-y-1.5">
              <label
                htmlFor="login-identifier"
                className="block text-[13px] font-bold text-[#071738]"
              >
                Username <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#C49010] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-identifier"
                  type="text"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (fieldErrors.identifier) setFieldErrors((p) => ({ ...p, identifier: '' }));
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Enter username (e.g. admin)"
                  autoComplete="off"
                  disabled={isSubmitting}
                  className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/95 border text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 transition-all ${
                    fieldErrors.identifier
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                      : 'border-slate-300/90 focus:border-[#C49010] focus:ring-[#D4A017]/30'
                  }`}
                />
              </div>
              {fieldErrors.identifier && (
                <p className="text-xs font-semibold text-red-600">{fieldErrors.identifier}</p>
              )}
            </div>

            {/* PASSWORD INPUT WITH SHOW / HIDE TOGGLE */}
            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-[13px] font-bold text-[#071738]"
              >
                Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#C49010] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Enter password"
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  className={`w-full pl-10 pr-11 py-2.5 rounded-xl bg-white/95 border text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 transition-all ${
                    fieldErrors.password
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                      : 'border-slate-300/90 focus:border-[#C49010] focus:ring-[#D4A017]/30'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#071738] transition-colors cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-xs font-semibold text-red-600">{fieldErrors.password}</p>
              )}
            </div>

            {/* SEARCHABLE / FILTERABLE BRANCH SELECTOR (MANDATORY SELECTION) */}
            <div className="space-y-1.5 relative" ref={branchDropdownRef}>
              <div className="flex items-center justify-between">
                <label
                  id="branch-select-label"
                  className="block text-[13px] font-bold text-[#071738]"
                >
                  Branch <span className="text-red-500">*</span>
                </label>
                {branchesError && (
                  <button
                    type="button"
                    onClick={fetchBranches}
                    className="text-xs font-bold text-[#9A6F0C] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Retry
                  </button>
                )}
              </div>

              {/* Branch Trigger Button */}
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={branchDropdownOpen}
                aria-labelledby="branch-select-label"
                disabled={branchesLoading || isSubmitting || branches.length === 0}
                onClick={() => setBranchDropdownOpen((prev) => !prev)}
                className={`w-full flex items-center justify-between pl-10 pr-3.5 py-2.5 rounded-xl bg-white/95 border text-sm text-left transition-all cursor-pointer relative disabled:bg-slate-100/90 disabled:text-slate-400 disabled:cursor-not-allowed ${
                  fieldErrors.branchId || branchesError
                    ? 'border-red-400 ring-2 ring-red-200'
                    : branchDropdownOpen
                      ? 'border-[#C49010] ring-2 ring-[#D4A017]/30 bg-white'
                      : 'border-slate-300/90 hover:border-slate-400'
                }`}
              >
                <Building2 className="w-4 h-4 text-[#C49010] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                
                <div className="truncate pr-2">
                  {branchesLoading ? (
                    <span className="text-slate-400 flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Loading branches...
                    </span>
                  ) : branchesError ? (
                    <span className="text-red-600 font-medium">Unable to load branches</span>
                  ) : selectedBranchObj ? (
                    <div className="flex items-center gap-2 truncate">
                      <span className="font-bold text-[#071738] truncate">
                        {selectedBranchObj.location_name}
                      </span>
                      {selectedBranchObj.location_code && (
                        <span className="shrink-0 text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                          {selectedBranchObj.location_code}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-400 font-medium">
                      Select branch (Mandatory)...
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0 text-slate-500">
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      branchDropdownOpen ? 'rotate-180 text-[#C49010]' : ''
                    }`}
                  />
                </div>
              </button>

              {/* Popover Floating Searchable Branch Dropdown */}
              {branchDropdownOpen && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white/98 backdrop-blur-xl border border-amber-300/80 rounded-2xl shadow-2xl p-2.5 space-y-2 ring-1 ring-black/10 animate-in fade-in zoom-in-95 duration-150">
                  {/* Search Filter Input */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={branchSearchInputRef}
                      type="text"
                      value={branchSearch}
                      onChange={(e) => setBranchSearch(e.target.value)}
                      placeholder="Search branch name, code, city..."
                      className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#C49010] focus:ring-1 focus:ring-[#C49010] focus:outline-none"
                    />
                    {branchSearch && (
                      <button
                        type="button"
                        onClick={() => setBranchSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Branches List */}
                  <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
                    {filteredBranches.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-500">
                        No active branches match &ldquo;{branchSearch}&rdquo;
                      </div>
                    ) : (
                      filteredBranches.map((branch) => {
                        const isSelected = String(branch.id) === String(branchId);
                        return (
                          <button
                            key={branch.id}
                            type="button"
                            onClick={() => {
                              setBranchId(String(branch.id));
                              if (fieldErrors.branchId) setFieldErrors((p) => ({ ...p, branchId: '' }));
                              if (errorMessage) setErrorMessage('');
                              setBranchDropdownOpen(false);
                              setBranchSearch('');
                            }}
                            className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition-all cursor-pointer group ${
                              isSelected
                                ? 'bg-amber-100/80 border border-amber-300/80 text-[#071738]'
                                : 'hover:bg-amber-50/80 hover:text-[#071738] text-slate-800'
                            }`}
                          >
                            <div className="min-w-0 pr-2">
                              <p className="text-xs font-bold truncate">
                                {branch.location_name}
                              </p>
                              {(branch.city || branch.address) && (
                                <p className="text-[10px] text-slate-500 truncate">
                                  {[branch.city, branch.address].filter(Boolean).join(' · ')}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {branch.location_code && (
                                <span className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded border ${
                                  isSelected
                                    ? 'bg-[#071738] text-amber-300 border-[#071738]'
                                    : 'bg-slate-100 text-slate-700 border-slate-300 group-hover:bg-amber-100 group-hover:text-amber-900 group-hover:border-amber-300'
                                }`}>
                                  {branch.location_code}
                                </span>
                              )}
                              {isSelected && (
                                <Check className="w-4 h-4 text-[#C49010]" />
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {fieldErrors.branchId && (
                <p className="text-xs font-semibold text-red-600">{fieldErrors.branchId}</p>
              )}
              {branchesError && !fieldErrors.branchId && (
                <p className="text-xs font-semibold text-red-600">{branchesError}</p>
              )}
            </div>

            {/* REMEMBER ME & FORGOT PASSWORD */}
            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#57534E] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-[#D6CFC2] accent-[#B8934A] focus:ring-[#B8934A] cursor-pointer"
                />
                <span>Remember Me</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setForgotIdentifier(identifier.trim());
                  setForgotError('');
                  setForgotResult(null);
                  setShowForgotModal(true);
                }}
                className="text-xs font-semibold text-[#9A742E] hover:text-[#1C1917] transition-colors cursor-pointer"
              >
                Forgot Password?
              </button>
            </div>

            {/* 3. CHAMPAGNE GOLD CTA BUTTON LABELED "LOGIN" */}
            <button
              type="submit"
              disabled={isSubmitting || branchesLoading}
              className="w-full mt-2 py-3 px-6 rounded-xl bg-[#B8934A] hover:bg-[#A6823D] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-white" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign in to Workspace</span>
                  <Sparkles className="w-4 h-4 text-white/90" />
                </>
              )}
            </button>
          </form>

          {/* Trust & Security Tagline */}
          <div className="mt-5 pt-4 border-t border-[#F2EDE4] text-center lg:text-left">
            <p className="text-[11px] text-[#78716C] font-medium flex items-center justify-center lg:justify-start gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
              Protected by Scrypt Auth &amp; Rate-Limited Session Guard
            </p>
          </div>
          </div>
        </div>
      </div>

      {/* FORGOT PASSWORD RECOVERY MODAL */}
      {showForgotModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071429]/65 backdrop-blur-sm"
          onClick={() => setShowForgotModal(false)}
        >
          <div
            className="bg-white border border-[#D4A017]/40 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-extrabold text-[#071738]">Forgot Password</h2>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close password recovery dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {forgotResult ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1.5">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Recovery Request Submitted</span>
                  </div>
                  <p className="leading-relaxed">{forgotResult.message}</p>
                  {forgotResult.resetReference && (
                    <p className="font-mono text-xs font-bold pt-1">
                      Ref ID: {forgotResult.resetReference}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="w-full py-2.5 rounded-xl bg-[#071738] hover:bg-[#132E5B] text-white text-xs font-bold cursor-pointer"
                >
                  Back to Login
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Enter your registered username or staff ID to submit a password reset request to your Branch Administrator.
                </p>

                <div>
                  <label
                    htmlFor="forgot-identifier"
                    className="block text-xs font-bold text-[#071738] mb-1.5"
                  >
                    Username / Staff ID
                  </label>
                  <input
                    id="forgot-identifier"
                    type="text"
                    value={forgotIdentifier}
                    onChange={(e) => {
                      setForgotIdentifier(e.target.value);
                      if (forgotError) setForgotError('');
                    }}
                    placeholder="Enter username (e.g. admin)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:bg-white focus:border-[#C49010] focus:outline-none focus:ring-2 focus:ring-[#D4A017]/25"
                  />
                  {forgotError && (
                    <p className="text-xs font-semibold text-red-600 mt-1">{forgotError}</p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="px-5 py-2.5 rounded-xl bg-[#071738] hover:bg-[#132E5B] disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    {forgotLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>Submit Request</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
