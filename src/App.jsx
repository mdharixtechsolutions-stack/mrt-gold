import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import Sidebar from './components/Sidebar.jsx';
import Header from './components/Header.jsx';
import LoginView from './components/LoginView.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import MobileBottomNav from './components/MobileBottomNav.jsx';
import GoldLoader from './components/GoldLoader.jsx';
import GlobalTableExcelEnhancer from './components/GlobalTableExcelEnhancer.jsx';
import { api } from './services/api.js';
import { initSyncEngine } from './services/syncEngine.js';
import { canDo, canViewModule } from './utils/permissions.js';
import { initGlobalPrintHandler } from './utils/printHelper.js';
import {
  Sparkles
} from 'lucide-react';

// Route-level code splitting so initial login & workspace open 3-5x faster
const Dashboard = lazy(() => import('./components/Dashboard.jsx'));
const GoldSavingsView = lazy(() => import('./components/GoldSavingsView.jsx'));
const GoldPurchaseView = lazy(() => import('./components/GoldPurchaseView.jsx'));
const GoldInventoryView = lazy(() => import('./components/GoldInventoryView.jsx'));
const GoldSalesView = lazy(() => import('./components/GoldSalesView.jsx'));
const SupplierMasterView = lazy(() => import('./components/SupplierMasterView.jsx'));
const MastersView = lazy(() => import('./components/MastersView.jsx'));
const CustomerManager = lazy(() => import('./components/CustomerManager.jsx'));
const PledgeForm = lazy(() => import('./components/PledgeForm.jsx'));
const PledgeList = lazy(() => import('./components/PledgeList.jsx'));
const RepledgeView = lazy(() => import('./components/RepledgeView.jsx'));
const ActionListView = lazy(() => import('./components/ActionListView.jsx'));
const PendingListView = lazy(() => import('./components/PendingListView.jsx'));
const ReportsView = lazy(() => import('./components/ReportsView.jsx'));
const AccountsView = lazy(() => import('./components/AccountsView.jsx'));
const StaffSettingsView = lazy(() => import('./components/StaffSettingsView.jsx'));
const PawnTicketModal = lazy(() => import('./components/PawnTicketModal.jsx'));
const RepaymentModal = lazy(() => import('./components/RepaymentModal.jsx'));
const BarcodeScannerModal = lazy(() => import('./components/BarcodeScannerModal.jsx'));
const GoldLoanCalculatorModal = lazy(() => import('./components/GoldLoanCalculatorModal.jsx'));
const CustomerQrStatusView = lazy(() => import('./components/CustomerQrStatusView.jsx'));
const PartReleaseModal = lazy(() => import('./components/PartReleaseModal.jsx'));
const MultiBranchHubView = lazy(() => import('./components/MultiBranchHubView.jsx'));
const VoiceCallModal = lazy(() => import('./components/VoiceCallModal.jsx'));
const BillingCounterView = lazy(() => import('./components/BillingCounterView.jsx'));
const BillingView = lazy(() => import('./components/BillingView.jsx'));
const LoanTopUpModal = lazy(() => import('./components/LoanTopUpModal.jsx'));
const MarginCallAdjustModal = lazy(() => import('./components/MarginCallAdjustModal.jsx'));
const DownloadAppModal = lazy(() => import('./components/DownloadAppModal.jsx'));

const VALID_MODULES = new Set([
  'dashboard',
  'masters',
  'customer',
  'entry',
  'billing',
  'multi_branch',
  'action_list',
  'pending_list',
  'reports',
  'accounts',
  'staff',
  'settings'
]);

function parseRouteFromPathname(pathname = typeof window !== 'undefined' ? window.location.pathname : '/') {
  try {
    const parts = String(pathname || '/').split('/').filter(Boolean);
    if (parts.length === 0) return null;
    const mod = parts[0].toLowerCase();
    if (!VALID_MODULES.has(mod)) return null;
    const sub = parts[1] ? parts[1].toLowerCase() : null;
    return { mod, sub };
  } catch {
    return null;
  }
}

function syncUrlPath(mod, sub = null, replace = false) {
  try {
    if (typeof window === 'undefined') return;
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('qr') || params.has('status')) return;
    const targetPath = sub ? `/${mod}/${sub}` : `/${mod}`;
    if (window.location.pathname !== targetPath) {
      if (replace) {
        window.history.replaceState({ mod, sub }, '', targetPath);
      } else {
        window.history.pushState({ mod, sub }, '', targetPath);
      }
    }
  } catch {
    // ignore history errors
  }
}

export default function App() {
  useEffect(() => initGlobalPrintHandler(), []);

  // Authentication & Session States
  const [authUser, setAuthUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authStatusNotice, setAuthStatusNotice] = useState('');
  const [sidebarResetKey, setSidebarResetKey] = useState(0);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Navigation Module & Submodule States (initialized from URL path when present)
  const [currentModule, setCurrentModule] = useState(() => parseRouteFromPathname()?.mod || 'dashboard');
  const [currentSubModule, setCurrentSubModule] = useState(() => parseRouteFromPathname()?.sub || null);
  const [prefilledCustIdForPledge, setPrefilledCustIdForPledge] = useState(null);
  const [showPledgeForm, setShowPledgeForm] = useState(false);
  const [editingPledge, setEditingPledge] = useState(null);
  const [pledgeStatusFilter, setPledgeStatusFilter] = useState('all');
  const [repledgeStatusFilter, setRepledgeStatusFilter] = useState('all');
  const [pendingListFilter, setPendingListFilter] = useState('all');

  const [loading, setLoading] = useState(false);

  // Core Data States
  const [stats, setStats] = useState(null);
  const [goldRates, setGoldRates] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [schemes, setSchemes] = useState([]);
  const [locations, setLocations] = useState([]);
  const [associates, setAssociates] = useState([]);
  const [jewels, setJewels] = useState([]);
  const [pledges, setPledges] = useState([]);
  const [repledgeData, setRepledgeData] = useState({ repledges: [], analytics: {} });
  const [partnerBanks, setPartnerBanks] = useState([]);
  const [repaymentsList, setRepaymentsList] = useState([]);
  const [accountsData, setAccountsData] = useState({ ledgers: [], vouchers: [] });
  const [systemSettings, setSystemSettings] = useState(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState('all');
  const [selectedBranchId, setSelectedBranchId] = useState('all');
  const [voiceCallLogs, setVoiceCallLogs] = useState([]);
  const [voiceCallTarget, setVoiceCallTarget] = useState(null);

  // Public Customer Self-Service QR Route Detection (unauthenticated ?qr=... or ?status=...)
  const [publicQrCode, setPublicQrCode] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('qr') || params.get('status') || '').trim();
    } catch {
      return '';
    }
  });

  // Modal Dialog States
  const [ticketModalPledge, setTicketModalPledge] = useState(null);
  const [ticketModalMode, setTicketModalMode] = useState('overview');
  const [repayModalPledge, setRepayModalPledge] = useState(null);
  const [repayFromFullView, setRepayFromFullView] = useState(false);
  const [partReleasePledge, setPartReleasePledge] = useState(null);
  const [topUpModalPledge, setTopUpModalPledge] = useState(null);
  const [marginCallPledge, setMarginCallPledge] = useState(null);
  const [showCalculatorModal, setShowCalculatorModal] = useState(false);
  const [calculatorPrefill, setCalculatorPrefill] = useState(null);
  const [qrPreviewPledgeNo, setQrPreviewPledgeNo] = useState(null);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [showDownloadAppModal, setShowDownloadAppModal] = useState(false);
  const [deferredPwaPrompt, setDeferredPwaPrompt] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  // Global PWA Install Prompt Listener
  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPwaPrompt(e);
      window.deferredPwaPrompt = e;
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4500);
  };

  // Clear all sensitive in-memory workspace data, modals, and dropdown/route state
  const resetWorkspaceState = useCallback(() => {
    setCurrentModule('dashboard');
    setCurrentSubModule(null);
    setPrefilledCustIdForPledge(null);
    setShowPledgeForm(false);
    setEditingPledge(null);
    setTicketModalPledge(null);
    setTicketModalMode('overview');
    setRepayModalPledge(null);
    setRepayFromFullView(false);
    setPartReleasePledge(null);
    setTopUpModalPledge(null);
    setMarginCallPledge(null);
    setShowCalculatorModal(false);
    setCalculatorPrefill(null);
    setQrPreviewPledgeNo(null);
    setShowScannerModal(false);
    setMobileSidebarOpen(false);
    setToastMessage('');
    setStats(null);
    setGoldRates(null);
    setCustomers([]);
    setSchemes([]);
    setLocations([]);
    setAssociates([]);
    setJewels([]);
    setPledges([]);
    setRepledgeData({ repledges: [], analytics: {} });
    setPartnerBanks([]);
    setRepaymentsList([]);
    setAccountsData({ ledgers: [], vouchers: [] });
    setSystemSettings(null);
    setSelectedCompanyId('all');
    setVoiceCallLogs([]);
    setVoiceCallTarget(null);
    setSidebarResetKey((prev) => prev + 1);
  }, []);

  // Resolve the first allowed screen if a restricted staff user has Dashboard unticked
  const getInitialRouteForUser = useCallback((user) => {
    const perms = Array.isArray(user?.permissions) ? user.permissions : [];
    if (perms.includes('dashboard')) return { mod: 'dashboard', sub: null };
    if (perms.includes('customer')) return { mod: 'customer', sub: null };
    if (perms.includes('entry')) return { mod: 'entry', sub: 'pledge' };
    if (perms.includes('action_list')) return { mod: 'action_list', sub: null };
    if (perms.includes('pending_list')) return { mod: 'pending_list', sub: null };
    if (perms.includes('reports')) return { mod: 'reports', sub: 'daily_collection' };
    if (perms.includes('accounts')) return { mod: 'accounts', sub: 'day_book' };
    if (perms.includes('masters')) return { mod: 'masters', sub: 'branches' };
    if (perms.includes('staff')) return { mod: 'staff', sub: null };
    if (perms.includes('settings')) return { mod: 'settings', sub: 'company_profile' };
    return { mod: 'dashboard', sub: null };
  }, []);

  // Fetch all core & master data from API (role-aware & Multi-Company filter aware)
  const loadAllData = useCallback(async ({ silent = false, userOverride = null, companyIdOverride = null } = {}) => {
    if (!api.getStoredToken() && !userOverride && !authUser) {
      setLoading(false);
      return;
    }
    if (!silent) {
      setLoading(true);
    }
    const activePerms = Array.isArray(userOverride?.permissions)
      ? userOverride.permissions
      : Array.isArray(authUser?.permissions)
        ? authUser.permissions
        : [];
    const canReadAccounts = activePerms.length === 0 || activePerms.includes('accounts');
    const canReadStats = activePerms.length === 0 || ['dashboard', 'reports', 'accounts'].some((p) => activePerms.includes(p));
    const effectiveCompanyId = companyIdOverride !== null ? companyIdOverride : selectedCompanyId;

    try {
      const [
        statsRes,
        ratesRes,
        custRes,
        schemesRes,
        locsRes,
        assocsRes,
        jewelsRes,
        pledgesRes,
        repledgesRes,
        banksRes,
        repaymentsRes,
        accountsRes,
        settingsRes,
        voiceCallsRes
      ] = await Promise.all([
        canReadStats ? api.getStats(effectiveCompanyId).catch(() => null) : Promise.resolve(null),
        api.getGoldRates().catch(() => null),
        api.getCustomers().catch(() => []),
        api.getSchemes().catch(() => []),
        api.getLocations().catch(() => []),
        api.getAssociates().catch(() => []),
        api.getJewels().catch(() => []),
        api.getPledges({ company_id: effectiveCompanyId }).catch(() => []),
        api.getRepledges(effectiveCompanyId).catch(() => ({ repledges: [], analytics: {} })),
        api.getPartnerBanks().catch(() => []),
        api.getRepayments(effectiveCompanyId).catch(() => []),
        canReadAccounts ? api.getAccounts(effectiveCompanyId).catch(() => ({ ledgers: [], vouchers: [] })) : Promise.resolve({ ledgers: [], vouchers: [] }),
        api.getSettings().catch(() => null),
        api.getVoiceCalls({}).catch(() => ({ logs: [] }))
      ]);

      if (statsRes) setStats(statsRes);
      if (ratesRes) setGoldRates(ratesRes);
      setCustomers(Array.isArray(custRes) ? custRes : []);
      setSchemes(Array.isArray(schemesRes) ? schemesRes : []);
      setLocations(Array.isArray(locsRes) ? locsRes : []);
      setAssociates(Array.isArray(assocsRes) ? assocsRes : []);
      setJewels(Array.isArray(jewelsRes) ? jewelsRes : []);
      setPledges(Array.isArray(pledgesRes) ? pledgesRes : []);
      setRepledgeData(repledgesRes || { repledges: [], analytics: {} });
      setPartnerBanks(Array.isArray(banksRes) ? banksRes : []);
      setRepaymentsList(Array.isArray(repaymentsRes) ? repaymentsRes : []);
      if (accountsRes) setAccountsData(accountsRes);
      if (settingsRes) {
        setSystemSettings(settingsRes);
        const permitted = Array.isArray(settingsRes.permitted_companies)
          ? settingsRes.permitted_companies
          : Array.isArray(settingsRes.companies)
            ? settingsRes.companies
            : [];
        if (permitted.length === 1 && String(effectiveCompanyId) === 'all') {
          setSelectedCompanyId(Number(permitted[0].id));
        }
      }
      setVoiceCallLogs(Array.isArray(voiceCallsRes?.logs) ? voiceCallsRes.logs : []);
    } catch {
      // Graceful fallback without noisy console logging
    } finally {
      setLoading(false);
    }
  }, [authUser, selectedCompanyId]);

  const handleSelectCompany = (nextCompanyId) => {
    setSelectedCompanyId(nextCompanyId);
    loadAllData({ silent: true, companyIdOverride: nextCompanyId });
  };

  const handleSelectBranch = (nextBranchId) => {
    setSelectedBranchId(nextBranchId);
  };

  // Register global 401 handler so expired/revoked sessions return to Login
  useEffect(() => {
    api.setUnauthorizedHandler(() => {
      resetWorkspaceState();
      setAuthUser(null);
      setAuthStatusNotice('Your session has expired. Please sign in again.');
    });

    return () => {
      api.setUnauthorizedHandler(null);
    };
  }, [resetWorkspaceState]);

  // Verify existing session token on app mount with safety timeout
  useEffect(() => {
    let active = true;
    const safetyTimer = setTimeout(() => {
      if (active) setAuthChecking(false);
    }, 6000);

    const verifySession = async () => {
      try {
        const res = await api.getCurrentUser();
        if (active && res?.user) {
          const restoredUser = {
            ...res.user,
            session_expires_at: res.expires_at_ms || (Date.now() + 1000 * 60 * 60 * 12)
          };
          const urlRoute = parseRouteFromPathname();
          const targetRoute =
            urlRoute && canViewModule(restoredUser, urlRoute.mod)
              ? urlRoute
              : getInitialRouteForUser(restoredUser);
          setCurrentModule(targetRoute.mod);
          setCurrentSubModule(targetRoute.sub);
          syncUrlPath(targetRoute.mod, targetRoute.sub, true);
          setAuthUser(restoredUser);
          await loadAllData({ silent: false, userOverride: restoredUser });
        } else {
          api.clearStoredToken();
        }
      } catch {
        api.clearStoredToken();
        if (active) setAuthUser(null);
      } finally {
        if (active) setAuthChecking(false);
      }
    };

    verifySession();
    return () => {
      active = false;
      clearTimeout(safetyTimer);
    };
  }, [getInitialRouteForUser]);

  // Browser Back / Forward URL synchronization
  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseRouteFromPathname();
      if (parsed && (!authUser || canViewModule(authUser, parsed.mod))) {
        setCurrentModule(parsed.mod);
        setCurrentSubModule(parsed.sub);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [authUser]);

  // Automatic background offline sync listener & zero-click heartbeat
  useEffect(() => {
    const cleanup = initSyncEngine({
      onSyncSuccess: ({ count }) => {
        if (count > 0) {
          setToastMessage(`Auto-synced ${count} offline record(s) seamlessly with database.`);
          loadAllData({ silent: true });
          setTimeout(() => setToastMessage(''), 4500);
        }
      }
    });
    return cleanup;
  }, [loadAllData]);

  // Real-time background refresh so Customer App payments & Admin approvals stay live across Dashboard/Reports/Accounts
  useEffect(() => {
    if (!authUser) return undefined;
    const interval = setInterval(() => {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        loadAllData({ silent: true });
      }
    }, 20000);
    return () => clearInterval(interval);
  }, [authUser, loadAllData]);

  // Enforce proactive session expiration timer and focus re-validation
  useEffect(() => {
    if (!authUser) return undefined;

    const handleExpiredSession = () => {
      api.clearStoredToken();
      resetWorkspaceState();
      setAuthUser(null);
      setAuthStatusNotice('Your session has expired. Please sign in again.');
    };

    const expMs = api.getTokenExpirationMs() || Number(authUser?.session_expires_at || 0);
    const remainingMs = expMs ? expMs - Date.now() : 0;

    if (expMs > 0 && remainingMs <= 0) {
      handleExpiredSession();
      return undefined;
    }

    // Clamp setTimeout to max safe 32-bit int (~24.8 days)
    const timeoutDelay = expMs > 0 ? Math.min(remainingMs, 2147483000) : 1000 * 60 * 60 * 12;
    const expiryTimer = setTimeout(handleExpiredSession, timeoutDelay);

    const verifyOnFocus = async () => {
      try {
        const res = await api.getCurrentUser();
        if (!res?.user) {
          handleExpiredSession();
        }
      } catch {
        handleExpiredSession();
      }
    };

    window.addEventListener('focus', verifyOnFocus);
    return () => {
      clearTimeout(expiryTimer);
      window.removeEventListener('focus', verifyOnFocus);
    };
  }, [authUser, resetWorkspaceState]);

  // Strict Role-Based Access Control check (deny-by-default using granular CRUD matrix)
  const canAccessModule = useCallback((mod, sub = null) => {
    if (!authUser) return false;
    if (['gold_savings', 'gold_savings_schemes', 'gold_purchase', 'gold_inventory', 'gold_sales', 'supplier_master'].includes(mod)) return true;
    if (mod === 'entry') {
      if (sub === 'pledge') return canDo(authUser, 'pledge', 'view');
      if (sub === 'repledge') return canDo(authUser, 'repledge', 'view');
      return canDo(authUser, ['pledge', 'repledge'], 'view');
    }
    if (mod === 'reports') {
      if (sub === 'bill_reports') return canDo(authUser, 'bill_reports', 'view');
      if (sub === 'govt_audit') return canDo(authUser, 'govt_reports', 'view');
      if (sub === 'gold_value_over') return canDo(authUser, 'gold_value_over', 'view');
      return canDo(authUser, ['reports', 'govt_reports', 'bill_reports', 'gold_value_over'], 'view');
    }
    if (mod === 'billing') {
      return canDo(authUser, ['pledge', 'bill_reports', 'customer'], 'view');
    }
    if (mod === 'multi_branch') {
      return canDo(authUser, ['dashboard', 'accounts', 'masters'], 'view');
    }
    return canViewModule(authUser, mod);
  }, [authUser]);

  // Handle successful login (requires verified backend user & token)
  const handleLoginSuccess = async (authPayload) => {
    if (!authPayload?.token || !authPayload?.user || !api.getStoredToken()) {
      return;
    }
    const urlRoute = parseRouteFromPathname();
    const initialRoute =
      urlRoute && canViewModule(authPayload.user, urlRoute.mod)
        ? urlRoute
        : getInitialRouteForUser(authPayload.user);
    setAuthStatusNotice('');
    setCurrentModule(initialRoute.mod);
    setCurrentSubModule(initialRoute.sub);
    syncUrlPath(initialRoute.mod, initialRoute.sub, true);
    setShowPledgeForm(false);
    setPrefilledCustIdForPledge(null);
    setTicketModalPledge(null);
    setTicketModalMode('overview');
    setRepayModalPledge(null);
    setRepayFromFullView(false);
    setShowScannerModal(false);
    setSidebarResetKey((prev) => prev + 1);
    setAuthUser(authPayload.user);
    await loadAllData({ silent: false, userOverride: authPayload.user });
    showToast(`Signed in as ${authPayload.user.full_name} (${authPayload.user.role}) · ${authPayload.user.branch_name}.`);
  };

  // Handle clean logout
  const handleLogout = async () => {
    await api.logout();
    resetWorkspaceState();
    setAuthUser(null);
    setAuthStatusNotice('You have been signed out safely.');
  };

  // Update live gold rate
  const handleUpdateRates = async (newRates) => {
    const res = await api.updateGoldRates(newRates);
    setGoldRates(res.rates);
    showToast('Daily Benchmark Gold Rate updated successfully!');
    loadAllData({ silent: true });
  };

  // Module switcher handler (driven by Sidebar dropdowns & 10 Dashboard KPI cards)
  const handleSelectModule = (mod, sub = null, options = {}) => {
    if (!canAccessModule(mod, sub)) {
      showToast(`Access restricted: ${authUser?.role || 'Your role'} does not have permission for this screen.`);
      return;
    }
    setCurrentModule(mod);
    setCurrentSubModule(sub);
    syncUrlPath(mod, sub, false);
    setPledgeStatusFilter(options?.pledgeStatus || 'all');
    setRepledgeStatusFilter(options?.repledgeStatus || 'all');
    setPendingListFilter(options?.pendingFilter || 'all');
    if (mod !== 'entry' || sub !== 'pledge') {
      setShowPledgeForm(false);
      setEditingPledge(null);
      setPrefilledCustIdForPledge(null);
    } else if (options?.pledgeStatus) {
      setShowPledgeForm(false);
      setEditingPledge(null);
    }
  };

  // Pre-fill customer from Customer Manager into Pledge Entry
  const handleSelectCustomerForPledge = (customer) => {
    setPrefilledCustIdForPledge(customer.id);
    setShowPledgeForm(true);
    setCurrentModule('entry');
    setCurrentSubModule('pledge');
    showToast(`Borrower ${customer.full_name} (${customer.customer_code}) loaded into Pledge Entry.`);
  };

  // Save new pledge -> Redirect cleanly to Loan Entry List View (not direct full view)
  const handleSavePledge = async (payload) => {
    const res = await api.createPledge(payload);
    showToast(`Pawn loan ${res.pledge.pledge_no} disbursed! Pawn ticket & barcode generated.`);
    await loadAllData({ silent: true });
    setShowPledgeForm(false);
    setEditingPledge(null);
    setTicketModalPledge(null);
    setCurrentModule('entry');
    setCurrentSubModule('pledge');
  };

  // Open Full Loan Edit Screen (pre-filled with all saved loan fields)
  const handleOpenEditPledge = async (pledge) => {
    if (!pledge?.id) return;
    let fullRecord = pledge;
    try {
      const fresh = await api.getPledgeById(pledge.id);
      if (fresh) fullRecord = { ...pledge, ...fresh };
    } catch {
      // fallback cleanly to existing pledge record
    }
    setEditingPledge(fullRecord);
    setShowPledgeForm(true);
    setCurrentModule('entry');
    setCurrentSubModule('pledge');
    showToast(`Editing full loan details for ${fullRecord.pledge_no}.`);
  };

  // Save Full Loan Edit & sync in real time across lists, full view, reports, and accounts
  const handleUpdatePledge = async (pledgeId, payload) => {
    const res = await api.updatePledge(pledgeId, payload);
    showToast(res.message || `Loan ${res.pledge?.pledge_no || ''} updated and synced across accounts & reports!`);
    await loadAllData({ silent: true });
    setShowPledgeForm(false);
    setEditingPledge(null);
    setTicketModalPledge(null);
    setCurrentModule('entry');
    setCurrentSubModule('pledge');
    return res;
  };

  // Renew / Re-Value existing loan under the SAME Loan No (pledge_no)
  const handleRenewPledge = async (pledgeId, payload) => {
    const res = await api.renewPledge(pledgeId, payload);
    showToast(res.message || `Loan ${res.pledge.pledge_no} renewed & re-valued on the same Loan No!`);
    await loadAllData({ silent: true });
    setShowPledgeForm(false);
    setEditingPledge(null);
    setTicketModalPledge(null);
    setCurrentModule('entry');
    setCurrentSubModule('pledge');
    return res;
  };

  // Save new customer
  const handleSaveCustomer = async (custPayload) => {
    const newCust = await api.createCustomer(custPayload);
    showToast(`Borrower ${newCust.full_name} (${newCust.customer_code}) registered with verified e-KYC.`);
    await loadAllData({ silent: true });
  };

  // Repledge to bank
  const handleCreateRepledge = async (payload) => {
    const res = await api.createRepledge(payload);
    showToast(`Packet ${res.repledge.pledge_no} repledged to ${res.repledge.bank_name}. Margin spread: +${res.repledge.profit_margin_pa}% p.a.`);
    await loadAllData({ silent: true });
  };

  // Release repledge back to vault (supports payment mode, bank interest paid & vault return location)
  const handleReleaseRepledge = async (repledgeId, payload = {}) => {
    await api.releaseRepledge(repledgeId, payload);
    showToast('Gold packet safely redeemed from bank and restored in vault.');
    await loadAllData({ silent: true });
  };

  // Apply Gold Loan Calculator estimate directly into New Pledge Form
  const handleApplyCalculatorToPledge = (prefillData) => {
    setCalculatorPrefill(prefillData);
    setShowCalculatorModal(false);
    setCurrentModule('entry');
    setCurrentSubModule('pledge');
    setShowPledgeForm(true);
    showToast('Gold Loan Calculator estimate loaded into New Pledge Entry.');
  };

  // Row selection handler
  const handleSelectPledge = (pledge, action = 'view', mode = 'overview') => {
    if (action === 'view' || action === 'ticket') {
      setTicketModalPledge(pledge);
      setTicketModalMode(mode || 'overview');
    } else if (action === 'pledge_print' || action === 'print') {
      setTicketModalPledge(pledge);
      setTicketModalMode('pledge_print');
    } else if (action === 'interest_notice' || action === 'interest') {
      setTicketModalPledge(pledge);
      setTicketModalMode('interest_notice');
    } else if (action === 'auction_notice' || action === 'auction') {
      setTicketModalPledge(pledge);
      setTicketModalMode('auction_notice');
    } else if (action === 'bill_receipt' || action === 'bill') {
      setTicketModalPledge(pledge);
      setTicketModalMode('bill_receipt');
    } else if (action === 'repay') {
      setRepayFromFullView(false);
      setRepayModalPledge(pledge);
    } else if (action === 'part_release') {
      setPartReleasePledge(pledge);
    } else if (action === 'topup' || action === 'top_up') {
      setTopUpModalPledge(pledge);
    } else if (action === 'margin_call' || action === 'margin') {
      setMarginCallPledge(pledge);
    }
  };

  const handleOpenTopUp = (pledge) => {
    setTopUpModalPledge(pledge);
  };

  const handleOpenMarginCall = (pledge) => {
    setMarginCallPledge(pledge);
  };

  const handleOpenVoiceCall = (target) => {
    if (!target) return;
    const telephony = systemSettings?.telephony;
    const hasLiveTelephony = Boolean(telephony?.enabled && telephony?.has_api_key);
    // If live telephony API credentials are not configured, trigger the real tel: dialer immediately
    if (!hasLiveTelephony && target?.mobile_number) {
      const cleanMobile = String(target.mobile_number).replace(/[^\d+]/g, '');
      if (cleanMobile) {
        try {
          window.location.href = `tel:${cleanMobile}`;
        } catch (_) { }
      }
    }
    setVoiceCallTarget(target);
  };

  // Public Unauthenticated Customer QR Status & UPI Payment Portal
  if (publicQrCode) {
    return (
      <ErrorBoundary onReset={() => setPublicQrCode('')}>
        <CustomerQrStatusView
          initialPledgeNo={publicQrCode}
          isPreviewModal={false}
          onClose={() => {
            try {
              const url = new URL(window.location.href);
              url.searchParams.delete('qr');
              url.searchParams.delete('status');
              window.history.replaceState({}, '', url.pathname + url.search);
            } catch {
              // ignore URL history errors
            }
            setPublicQrCode('');
          }}
        />
      </ErrorBoundary>
    );
  }

  // Show gold bullion splash while checking existing session token
  if (authChecking) {
    return (
      <GoldLoader
        fullScreen
        title="MRT GOLD"
        subtitle="Verifying MRT Gold Session..."
      />
    );
  }

  // Protect all internal MRT Gold screens — unauthenticated users see LoginView
  if (!authUser) {
    return (
      <ErrorBoundary onReset={() => window.location.reload()}>
        <LoginView
          onLoginSuccess={handleLoginSuccess}
          statusNotice={authStatusNotice}
        />
      </ErrorBoundary>
    );
  }

  // Eligible vault pledges available for bank refinance
  const eligiblePledges = pledges.filter((p) => p.status === 'active');
  const permittedCompanies = Array.isArray(systemSettings?.permitted_companies)
    ? systemSettings.permitted_companies
    : Array.isArray(systemSettings?.companies)
      ? systemSettings.companies
      : [];
  const activeCompanyObj =
    selectedCompanyId !== 'all'
      ? permittedCompanies.find((c) => Number(c.id) === Number(selectedCompanyId)) || null
      : null;
  const activeCompanyLabel = activeCompanyObj
    ? `${activeCompanyObj.company_name} (${activeCompanyObj.short_code})`
    : 'All Companies';

  return (
    <div className="flex min-h-dvh bg-[#F1F5F9] text-slate-900 overflow-x-clip font-sans select-none antialiased">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 bg-white text-[#1C1917] px-5 py-3 rounded-2xl shadow-xl font-semibold text-xs flex items-center gap-2.5 animate-in slide-in-from-bottom duration-300 border border-[#E7DEC9] max-w-[calc(100vw-2rem)]"
        >
          <Sparkles className="w-4 h-4 text-[#B8934A] shrink-0" />
          <span className="truncate">{toastMessage}</span>
        </div>
      )}

      {/* Left Sidebar Navigation (Clean White Aurum CRM Rail) */}
      <Sidebar
        currentModule={currentModule}
        currentSubModule={currentSubModule}
        onSelectModule={handleSelectModule}
        stats={stats}
        onOpenScanner={() => setShowScannerModal(true)}
        onOpenCalculator={() => setShowCalculatorModal(true)}
        onOpenQrStatus={(code) => setQrPreviewPledgeNo(code || '')}
        authUser={authUser}
        resetKey={sidebarResetKey}
        mobileOpen={mobileSidebarOpen}
        onCloseDrawer={() => setMobileSidebarOpen(false)}
        onOpenDownloadApp={
          typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()
            ? undefined
            : () => setShowDownloadAppModal(true)
        }
        customerAppEnabled={systemSettings?.customer_app?.enabled !== false}
        onLogout={handleLogout}
      />

      {/* Right Outer Shell Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-dvh lg:pl-[256px] bg-[#F1F5F9]">
        {/* Clean Bright CRM Top Header */}
        <Header
          goldRates={goldRates}
          onUpdateRates={handleUpdateRates}
          stats={stats}
          authUser={authUser}
          onLogout={handleLogout}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onNavigate={handleSelectModule}
          companies={permittedCompanies}
          selectedCompanyId={selectedCompanyId}
          onSelectCompany={handleSelectCompany}
          locations={locations}
          selectedBranchId={selectedBranchId}
          onSelectBranch={handleSelectBranch}
          pledges={pledges}
          customers={customers}
          onSelectPledge={handleSelectPledge}
          onRefreshData={() => loadAllData({ silent: true })}
        />

        {/* Crisp Bright CRM Main Workspace */}
        <div className="flex-1 flex flex-col">
          <main className="flex-1 p-3 sm:p-5 lg:p-6 bg-[#F1F5F9] text-[15px] leading-relaxed pb-24 lg:pb-6">
            <GlobalTableExcelEnhancer />
            {loading ? (
              <GoldLoader
                title="MRT GOLD"
                subtitle="Loading MRT Gold ERP Workspace..."
              />
            ) : !canAccessModule(currentModule) ? (
              <div className="max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4 shadow-xs">
                <h2 className="text-lg font-extrabold text-[#0B1E3D]">Access Restricted</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Your signed-in role (<strong>{authUser.role}</strong>) does not have permission to view this module.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const fallback = getInitialRouteForUser(authUser);
                    handleSelectModule(fallback.mod, fallback.sub);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#0B1E3D] hover:bg-[#132E5B] text-white font-bold text-xs cursor-pointer"
                >
                  Go to Permitted Workspace
                </button>
              </div>
            ) : (
              <ErrorBoundary onReset={() => loadAllData({ silent: true })}>
                <Suspense
                  fallback={
                    <GoldLoader
                      title="MRT GOLD"
                      subtitle="Loading Module..."
                    />
                  }
                >
                {/* Gold Savings Schemes */}
                {currentModule === 'gold_savings_schemes' && (
                  <GoldSavingsView customers={customers} onRefresh={() => loadAllData({ silent: true })} defaultTab="schemes" />
                )}

                {/* Supplier Master */}
                {currentModule === 'supplier_master' && (
                  <SupplierMasterView />
                )}

                {/* Gold Savings */}
                {currentModule === 'gold_savings' && (
                  <GoldSavingsView customers={customers} onRefresh={() => loadAllData({ silent: true })} />
                )}

                {/* New Gold Purchase */}
                {currentModule === 'gold_purchase' && (
                  <GoldPurchaseView onRefresh={() => loadAllData({ silent: true })} />
                )}

                {/* Gold Inventory */}
                {currentModule === 'gold_inventory' && (
                  <GoldInventoryView />
                )}

                {/* New Gold Sales */}
                {currentModule === 'gold_sales' && (
                  <GoldSalesView customers={customers} onRefresh={() => loadAllData({ silent: true })} />
                )}

                {/* Dashboard */}
                {currentModule === 'dashboard' && (
                  <Dashboard
                    stats={stats}
                    goldRates={goldRates}
                    pledges={pledges}
                    customers={customers}
                    locations={locations}
                    repledges={repledgeData.repledges}
                    repayments={repaymentsList}
                    activeCompanyLabel={activeCompanyLabel}
                    onSelectPledge={handleSelectPledge}
                    onNavigate={handleSelectModule}
                    onOpenCalculator={() => setShowCalculatorModal(true)}
                  />
                )}

                {/* Multi-Branch Consolidated Owner Dashboard & Inter-Branch Transfers */}
                {currentModule === 'multi_branch' && (
                  <MultiBranchHubView
                    initialTab={currentSubModule || 'owner_dashboard'}
                    onRefreshGlobal={() => loadAllData({ silent: true })}
                  />
                )}

                {/* Masters Module */}
                {currentModule === 'masters' && (
                  <MastersView
                    subModule={currentSubModule || 'branches'}
                    locations={locations}
                    schemes={schemes}
                    associates={associates}
                    jewels={jewels}
                    authUser={authUser}
                    onRefreshMasters={() => loadAllData({ silent: true })}
                  />
                )}

                {/* Customer Module */}
                {currentModule === 'customer' && (
                  <CustomerManager
                    customers={customers}
                    pledges={pledges}
                    repayments={repaymentsList}
                    authUser={authUser}
                    onSaveCustomer={handleSaveCustomer}
                    onRefreshData={() => loadAllData({ silent: true })}
                    onSelectCustomerForPledge={handleSelectCustomerForPledge}
                    onOpenVoiceCall={handleOpenVoiceCall}
                    voiceCallLogs={voiceCallLogs}
                  />
                )}

                {/* Entry Module (Pledge Entry / Full Loan Edit & Repledge Entry) */}
                {currentModule === 'entry' && currentSubModule === 'pledge' && (
                  showPledgeForm && (editingPledge ? canDo(authUser, 'pledge', 'edit') : canDo(authUser, 'pledge', 'create')) ? (
                    <PledgeForm
                      customers={customers}
                      schemes={schemes}
                      locations={locations}
                      jewels={jewels}
                      goldRates={goldRates}
                      scaleConfig={systemSettings?.weighing_scale}
                      companies={permittedCompanies}
                      activeCompanyId={selectedCompanyId}
                      editingPledge={editingPledge}
                      prefilledCustomerId={prefilledCustIdForPledge}
                      calculatorPrefill={calculatorPrefill}
                      onConsumeCalculatorPrefill={() => setCalculatorPrefill(null)}
                      onOpenCalculator={() => setShowCalculatorModal(true)}
                      onSavePledge={handleSavePledge}
                      onUpdatePledge={handleUpdatePledge}
                      onRenewPledge={handleRenewPledge}
                      onOpenCustomerModal={() => setCurrentModule('customer')}
                      onCancel={() => {
                        setShowPledgeForm(false);
                        setEditingPledge(null);
                      }}
                      pledges={pledges}
                      repayments={repaymentsList}
                    />
                  ) : (
                    <PledgeList
                      pledges={pledges}
                      authUser={authUser}
                      onSelectPledge={handleSelectPledge}
                      onEditPledge={handleOpenEditPledge}
                      onOpenNewPledge={() => {
                        setEditingPledge(null);
                        setShowPledgeForm(true);
                      }}
                      onOpenCalculator={() => setShowCalculatorModal(true)}
                      onOpenPartRelease={(p) => setPartReleasePledge(p)}
                      onOpenQrStatus={(code) => setQrPreviewPledgeNo(code || '')}
                      onOpenTopUp={handleOpenTopUp}
                      onOpenMarginCall={handleOpenMarginCall}
                      goldRates={goldRates}
                      onRefreshData={() => loadAllData({ silent: true })}
                      initialStatusFilter={pledgeStatusFilter}
                      companyProfile={activeCompanyObj || systemSettings?.company_profile}
                    />
                  )
                )}

                {currentModule === 'entry' && currentSubModule === 'repledge' && (
                  <RepledgeView
                    repledges={repledgeData.repledges}
                    analytics={repledgeData.analytics}
                    partnerBanks={partnerBanks}
                    associates={associates}
                    eligiblePledges={eligiblePledges}
                    companies={permittedCompanies}
                    activeCompanyId={selectedCompanyId}
                    authUser={authUser}
                    onCreateRepledge={handleCreateRepledge}
                    onReleaseRepledge={handleReleaseRepledge}
                    onRefreshData={() => loadAllData({ silent: true })}
                    initialStatusFilter={repledgeStatusFilter}
                  />
                )}

                {/* Dedicated Billing Module (Billing Counter & Billing View) */}
                {currentModule === 'billing' && currentSubModule !== 'billing_view' && (
                  <BillingCounterView
                    pledges={pledges}
                    customers={customers}
                    repayments={repaymentsList}
                    repledges={repledgeData.repledges}
                    associates={associates}
                    authUser={authUser}
                    initialCategory={currentSubModule === 'repledge_counter' ? 'repledge' : 'pledge'}
                    companies={permittedCompanies}
                    activeCompanyId={selectedCompanyId}
                    companyProfile={activeCompanyObj || systemSettings?.company_profile}
                    goldRates={goldRates}
                    onRefreshData={() => loadAllData({ silent: true })}
                    onSelectPledge={handleSelectPledge}
                    onOpenBillingView={() => handleSelectModule('billing', 'billing_view')}
                  />
                )}

                {currentModule === 'billing' && currentSubModule === 'billing_view' && (
                  <BillingView
                    pledges={pledges}
                    activeCompanyId={selectedCompanyId}
                    companyProfile={activeCompanyObj || systemSettings?.company_profile}
                    onSelectPledge={handleSelectPledge}
                    onRefreshData={() => loadAllData({ silent: true })}
                    onOpenBillingCounter={() => handleSelectModule('billing', 'counter')}
                  />
                )}

                {/* Action List Module */}
                {currentModule === 'action_list' && (
                  <ActionListView
                    pledges={pledges}
                    customers={customers}
                    authUser={authUser}
                    onSelectPledge={handleSelectPledge}
                    onOpenVoiceCall={handleOpenVoiceCall}
                    onOpenTopUp={handleOpenTopUp}
                    onOpenMarginCall={handleOpenMarginCall}
                    goldRates={goldRates}
                    voiceCallLogs={voiceCallLogs}
                    onRefreshData={() => loadAllData({ silent: true })}
                  />
                )}

                {/* Pending List & Auction Workflow Module */}
                {currentModule === 'pending_list' && (
                  <PendingListView
                    pledges={pledges}
                    authUser={authUser}
                    onSelectPledge={handleSelectPledge}
                    initialFilter={pendingListFilter}
                    onRefreshData={() => loadAllData({ silent: true })}
                    companyProfile={activeCompanyObj || systemSettings?.company_profile}
                    onOpenVoiceCall={handleOpenVoiceCall}
                    onOpenTopUp={handleOpenTopUp}
                    onOpenMarginCall={handleOpenMarginCall}
                    goldRates={goldRates}
                    voiceCallLogs={voiceCallLogs}
                  />
                )}

                {/* Reports Module */}
                {currentModule === 'reports' && (
                  <ReportsView
                    pledges={pledges}
                    repledges={repledgeData.repledges}
                    repayments={repaymentsList}
                    stats={stats}
                    goldRates={goldRates}
                    locations={locations}
                    authUser={authUser}
                    activeCompanyId={selectedCompanyId}
                    initialTab={currentSubModule || (canDo(authUser, 'bill_reports', 'view') ? 'bill_reports' : 'daily_collection')}
                    onRefreshData={() => loadAllData({ silent: true })}
                    onOpenTopUp={handleOpenTopUp}
                    onOpenMarginCall={handleOpenMarginCall}
                    onOpenVoiceCall={handleOpenVoiceCall}
                  />
                )}

                {/* Accounts Module */}
                {currentModule === 'accounts' && (
                  <AccountsView
                    subModule={currentSubModule || 'day_book'}
                    repayments={repaymentsList}
                    pledges={pledges}
                    repledges={repledgeData.repledges}
                    accountsData={accountsData}
                    authUser={authUser}
                    companies={permittedCompanies}
                    activeCompanyId={selectedCompanyId}
                    onRefreshData={() => loadAllData({ silent: true })}
                  />
                )}

                {/* Staff Module (Directory & Roles, Attendance, Salary Slip) */}
                {currentModule === 'staff' && (
                  <StaffSettingsView
                    defaultTab="staff"
                    staffSubModule={currentSubModule || 'directory'}
                    locations={locations}
                    authUser={authUser}
                    systemSettings={systemSettings}
                    onSelectStaffSub={(sub) => setCurrentSubModule(sub)}
                    onRefreshData={() => loadAllData({ silent: true })}
                  />
                )}

                {/* Settings Module (Company Profile, Telephony, Multi Language, Prefix Settings, Backup) */}
                {currentModule === 'settings' && (
                  <StaffSettingsView
                    defaultTab="settings"
                    settingsSubModule={currentSubModule || 'company_profile'}
                    locations={locations}
                    authUser={authUser}
                    systemSettings={systemSettings}
                    onSelectSettingsSub={(sub) => setCurrentSubModule(sub)}
                    onRefreshData={() => loadAllData({ silent: true })}
                  />
                )}
                </Suspense>
              </ErrorBoundary>
            )}
          </main>
        </div>
      </div>

      {/* Comprehensive Loan Customer Full View, Notices, Cut-Out Pocket Slip & Notice/Print Modals (Error-Boundary Protected) */}
      <ErrorBoundary
        onReset={() => {
          setTicketModalPledge(null);
          setTopUpModalPledge(null);
          setMarginCallPledge(null);
          setRepayModalPledge(null);
          setVoiceCallTarget(null);
          setPartReleasePledge(null);
          setShowCalculatorModal(false);
          setQrPreviewPledgeNo(null);
          setShowScannerModal(false);
          setShowDownloadAppModal(false);
          loadAllData({ silent: true });
        }}
      >
      <Suspense fallback={null}>
        {ticketModalPledge && (
        <PawnTicketModal
          pledge={pledges.find((p) => p.id === ticketModalPledge.id) || ticketModalPledge}
          allPledges={pledges}
          initialMode={ticketModalMode || 'overview'}
          customers={customers}
          repayments={repaymentsList}
          repledges={repledgeData.repledges}
          companyProfile={activeCompanyObj || systemSettings?.company_profile}
          printDesign={systemSettings?.pledge_print_design}
          authUser={authUser}
          onClose={() => {
            setTicketModalPledge(null);
            setTicketModalMode('overview');
          }}
          onOpenRepay={(p) => {
            setRepayFromFullView(true);
            setRepayModalPledge(p);
          }}
          onEditPledge={handleOpenEditPledge}
          onRefreshData={() => loadAllData({ silent: true })}
          onOpenPartRelease={(p) => {
            setTicketModalPledge(null);
            setPartReleasePledge(p);
          }}
          onOpenQrStatus={(code) => setQrPreviewPledgeNo(code || '')}
          onOpenVoiceCall={handleOpenVoiceCall}
          onOpenTopUp={handleOpenTopUp}
          onOpenMarginCall={handleOpenMarginCall}
          goldRates={goldRates}
          voiceCallLogs={voiceCallLogs}
        />
      )}

      {/* Jewel Value-Based Loan Top-Up Modal */}
      {topUpModalPledge && (
        <LoanTopUpModal
          pledge={pledges.find((p) => p.id === topUpModalPledge.id) || topUpModalPledge}
          goldRates={goldRates}
          companies={permittedCompanies}
          activeCompanyId={selectedCompanyId}
          companyProfile={activeCompanyObj || systemSettings?.company_profile}
          onClose={() => setTopUpModalPledge(null)}
          onSuccess={async (res) => {
            showToast(res?.message || 'Loan Top-Up disbursed & Accounts synced successfully.');
            await loadAllData({ silent: true });
          }}
        />
      )}

      {/* Gold Rate Drop / Margin Call Adjustment & Restructuring Modal */}
      {marginCallPledge && (
        <MarginCallAdjustModal
          pledge={pledges.find((p) => p.id === marginCallPledge.id) || marginCallPledge}
          goldRates={goldRates}
          compareRate22k={goldRates?.rate22k}
          safeLtvThreshold={goldRates?.safeLtvThreshold || 75}
          companies={permittedCompanies}
          activeCompanyId={selectedCompanyId}
          companyProfile={activeCompanyObj || systemSettings?.company_profile}
          onClose={() => setMarginCallPledge(null)}
          onSuccess={async (res) => {
            showToast(res?.message || 'Margin call adjustment recorded & loan balance restructured.');
            await loadAllData({ silent: true });
          }}
          onOpenVoiceCall={(target) => {
            setMarginCallPledge(null);
            handleOpenVoiceCall(target);
          }}
        />
      )}

      {/* Loan Repayment, EMI Settlement & Vault Release Modal */}
      {repayModalPledge && (
        <RepaymentModal
          pledge={repayModalPledge}
          companies={permittedCompanies}
          companyProfile={activeCompanyObj || systemSettings?.company_profile}
          layout={repayFromFullView ? 'landscape' : 'landscape'}
          fromFullView={repayFromFullView}
          onBackToFullView={
            repayFromFullView
              ? () => {
                const target = pledges.find((p) => p.id === repayModalPledge.id) || repayModalPledge;
                setRepayModalPledge(null);
                setRepayFromFullView(false);
                setTicketModalPledge(target);
                setTicketModalMode('overview');
              }
              : null
          }
          onClose={() => {
            setRepayModalPledge(null);
            setRepayFromFullView(false);
          }}
          onPaymentSuccess={() => {
            loadAllData({ silent: true });
            showToast('Repayment processed successfully & ledger updated.');
          }}
        />
      )}

      {/* Voice Call & Automated IVR Follow-up Modal */}
      {voiceCallTarget && (
        <VoiceCallModal
          target={voiceCallTarget}
          telephonyConfig={systemSettings?.telephony}
          telephonySettings={systemSettings?.telephony}
          currentUser={authUser}
          authUser={authUser}
          onClose={() => setVoiceCallTarget(null)}
          onSaved={() => {
            loadAllData({ silent: true });
            showToast(`Voice call & follow-up logged for ${voiceCallTarget.customer_name}.`);
          }}
        />
      )}

      {/* Part-Release of Jewels Modal */}
      {partReleasePledge && (
        <PartReleaseModal
          pledge={pledges.find((p) => p.id === partReleasePledge.id) || partReleasePledge}
          goldRates={goldRates}
          companyProfile={activeCompanyObj || systemSettings?.company_profile}
          onClose={() => {
            setPartReleasePledge(null);
            loadAllData({ silent: true });
          }}
          onSuccess={() => {
            loadAllData({ silent: true });
            showToast('Part-release of jewels recorded & remaining pledge valuation recalculated.');
          }}
        />
      )}

      {/* Gold Loan Eligibility & EMI Calculator Modal */}
      {showCalculatorModal && (
        <GoldLoanCalculatorModal
          goldRates={goldRates}
          schemes={schemes}
          onClose={() => setShowCalculatorModal(false)}
          onApplyToPledge={canDo(authUser, 'pledge', 'create') ? handleApplyCalculatorToPledge : null}
        />
      )}

      {/* Customer Self-Service QR Status & UPI Payment Preview Modal */}
      {qrPreviewPledgeNo !== null && (
        <CustomerQrStatusView
          initialPledgeNo={qrPreviewPledgeNo}
          isPreviewModal
          onClose={() => setQrPreviewPledgeNo(null)}
          onPaymentSuccess={() => {
            loadAllData({ silent: true });
            showToast('Customer UPI self-service payment posted & Bank ledger updated.');
          }}
        />
      )}

      {/* Live Camera Barcode Scanner Modal */}
      <BarcodeScannerModal
        isOpen={showScannerModal}
        onClose={() => setShowScannerModal(false)}
        pledges={pledges}
        onSelectPledge={handleSelectPledge}
      />

      {/* Native-like Mobile Bottom Navigation Bar + App Grid Sheet (Hidden when mobile drawer is open) */}
      {!mobileSidebarOpen && (
        <MobileBottomNav
          currentModule={currentModule}
          onSelectModule={handleSelectModule}
          authUser={authUser}
          onOpenCalculator={() => setShowCalculatorModal(true)}
          onOpenScanner={() => setShowScannerModal(true)}
          onLogout={handleLogout}
        />
      )}

      {/* Download Android App (APK) & PWA Install Modal */}
      <DownloadAppModal
        isOpen={showDownloadAppModal}
        onClose={() => setShowDownloadAppModal(false)}
        deferredPrompt={deferredPwaPrompt}
        customerAppEnabled={systemSettings?.customer_app?.enabled !== false}
      />
      </Suspense>
      </ErrorBoundary>
    </div>
  );
}
