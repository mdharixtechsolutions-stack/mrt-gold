import React, { useState, useEffect, useRef } from 'react';
import APP_CONFIG from '../config/appConfig';
import {
  LuPiggyBank as PiggyBank,
  LuShoppingBag as ShoppingBag,
  LuPackage as Package,
  LuLayoutDashboard as LayoutDashboard,
  LuDatabase as Database,
  LuUsers as Users,
  LuFilePen as FileEdit,
  LuZap as Zap,
  LuClock as Clock,
  LuChartBar as BarChart3,
  LuBookOpen as BookOpen,
  LuShieldCheck as ShieldCheck,
  LuSettings as Settings,
  LuChevronDown as ChevronDown,
  LuChevronRight as ChevronRight,
  LuCoins as Coins,
  LuMapPin as MapPin,
  LuLayers as Layers,
  LuBuilding2 as Building2,
  LuGem as Gem,
  LuFilePlus as FilePlus,
  LuBarcode as Barcode,
  LuBookMarked as BookMarked,
  LuReceipt as Receipt,
  LuWallet as Wallet,
  LuLandmark as Landmark,
  LuScale as Scale,
  LuTrendingUp as TrendingUp,
  LuFileSpreadsheet as FileSpreadsheet,
  LuFileText as FileText,
  LuX as X,
  LuGlobe as Globe,
  LuHash as Hash,
  LuHardDriveDownload as HardDriveDownload,
  LuLock as Lock,
  LuFileCheck as FileCheck2,
  LuCalculator as Calculator,
  LuArrowLeftRight as ArrowLeftRight,
  LuQrCode as QrCode,
  LuPhoneCall as PhoneCall,
  LuPrinter as Printer,
  LuSmartphone as Smartphone,
  LuCalendarCheck as CalendarCheck,
  LuHistory as History,
  LuLogOut as LogOut
} from 'react-icons/lu';
import { canDo, canViewModule } from '../utils/permissions.js';

export default function Sidebar({
  currentModule,
  currentSubModule,
  onSelectModule,
  stats,
  onOpenScanner,
  onOpenCalculator,
  onOpenQrStatus,
  authUser,
  resetKey = 0,
  mobileOpen = false,
  onCloseDrawer,
  onOpenDownloadApp,
  customerAppEnabled = true,
  onLogout
}) {
  // Single-open accordion state: opening one dropdown automatically closes any other
  const [openSection, setOpenSection] = useState(null);
  const mastersOpen = openSection === 'masters';
  const entryOpen = openSection === 'entry';
  const billingOpen = openSection === 'billing';
  const multiBranchOpen = openSection === 'multi_branch';
  const reportsOpen = openSection === 'reports';
  const accountsOpen = openSection === 'accounts';
  const staffOpen = openSection === 'staff';
  const settingsOpen = openSection === 'settings';
  const settingsRef = useRef(null);

  useEffect(() => {
    if (settingsOpen && settingsRef.current) {
      setTimeout(() => {
        settingsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 40);
    }
  }, [settingsOpen]);

  const toggleSection = (key) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  // Reset dropdown state cleanly when session/route resets
  useEffect(() => {
    setOpenSection(null);
  }, [resetKey]);

  const isModuleActive = (mod, sub = null) => {
    if (sub) {
      if (mod === 'masters') {
        if (sub === 'branches' || sub === 'locations') {
          return currentModule === 'masters' && (currentSubModule === 'branches' || currentSubModule === 'locations');
        }
        if (sub === 'geo_locations' || sub === 'locations_master') {
          return currentModule === 'masters' && (currentSubModule === 'geo_locations' || currentSubModule === 'locations_master');
        }
      }
      return currentModule === mod && currentSubModule === sub;
    }
    return currentModule === mod;
  };

  const canAccess = (moduleKey) => canViewModule(authUser, moduleKey);
  const canViewScreen = (screenKey) => canDo(authUser, screenKey, 'view');

  const handleNavClick = (mod, sub = null) => {
    onSelectModule(mod, sub);
    if (typeof onCloseDrawer === 'function') {
      onCloseDrawer();
    }
  };

  const topActiveCls =
    'bg-amber-500 text-slate-950 font-bold rounded-xl shadow-md shadow-amber-500/20';
  const topIdleCls =
    'text-slate-200 hover:text-white hover:bg-slate-800/80 rounded-xl font-medium';
  const parentOpenActiveCls =
    'bg-slate-800/90 text-amber-300 font-semibold rounded-xl border border-amber-400/25';
  const childActiveCls =
    'bg-amber-400/15 text-amber-200 border border-amber-400/35 font-semibold rounded-xl';
  const childIdleCls =
    'text-slate-300 hover:text-white hover:bg-slate-800/60 rounded-xl border border-transparent';

  return (
    <>
      {/* Mobile / Tablet Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs lg:hidden"
          onClick={onCloseDrawer}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-[60] w-[82vw] max-w-[300px] lg:w-[256px] lg:z-30 overflow-hidden bg-gradient-to-b from-[#0F172A] via-[#111C33] to-[#0B1220] text-slate-100 border-r border-slate-800 flex flex-col shrink-0 select-none shadow-2xl lg:shadow-none transition-transform duration-200 ease-out lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {/* Brand & Shop Location */}
        <div className="px-4 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 shadow-sm flex items-center justify-center shrink-0">
              <Coins className="w-4.5 h-4.5 text-slate-950" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[16px] font-extrabold tracking-tight text-white font-sans">
                  MRT <span className="text-amber-400">GOLD</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium truncate">
                Gold Finance &amp; Vault CRM
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseDrawer}
            className="lg:hidden p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Branch Badge */}
        <div className="px-4 py-2.5 bg-slate-900/70 border-b border-slate-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 text-slate-200 font-medium truncate">
            <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{authUser?.branch_name || 'T. Nagar Main Branch'}</span>
          </div>
          <span className="text-[10px] font-semibold text-emerald-300 bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 rounded-full">
            Online
          </span>
        </div>

        {/* Navigation Tree - Click-to-open Dropdowns only, pill active highlights */}
        <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-2.5 space-y-1 text-[13.5px] leading-5 [scrollbar-width:thin] [scrollbar-color:#334155_transparent]">
          {/* Dashboard */}
          {canAccess('dashboard') && (
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 transition-all cursor-pointer ${
                isModuleActive('dashboard') ? topActiveCls : topIdleCls
              }`}
            >
              <LayoutDashboard
                className={`w-4 h-4 shrink-0 ${
                  isModuleActive('dashboard') ? 'text-slate-950' : 'text-slate-400'
                }`}
              />
              <span>Dashboard</span>
            </button>
          )}

          {/* Gold Savings (Feature-flagged) */}
          {APP_CONFIG.features?.goldSavings && (
            <>
              <button
                type="button"
                onClick={() => handleNavClick('gold_savings_schemes')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 transition-all cursor-pointer ${
                  isModuleActive('gold_savings_schemes') ? topActiveCls : topIdleCls
                }`}
              >
                <PiggyBank className={`w-4 h-4 shrink-0 ${isModuleActive('gold_savings_schemes') ? 'text-slate-950' : 'text-slate-400'}`} />
                <span>Savings Scheme</span>
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('gold_savings')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 transition-all cursor-pointer ${
                  isModuleActive('gold_savings') ? topActiveCls : topIdleCls
                }`}
              >
                <PiggyBank className={`w-4 h-4 shrink-0 ${isModuleActive('gold_savings') ? 'text-slate-950' : 'text-slate-400'}`} />
                <span>Gold Savings</span>
              </button>
            </>
          )}

          {/* Supplier Master */}
          {APP_CONFIG.features?.newGoldPurchaseSales && (
            <button
              type="button"
              onClick={() => handleNavClick('supplier_master')}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 transition-all cursor-pointer ${
                isModuleActive('supplier_master') ? topActiveCls : topIdleCls
              }`}
            >
              <ShoppingBag className={`w-4 h-4 shrink-0 ${isModuleActive('supplier_master') ? 'text-slate-950' : 'text-slate-400'}`} />
              <span>Supplier Master</span>
            </button>
          )}

          {/* New Gold Purchase (Feature-flagged) */}
          {APP_CONFIG.features?.newGoldPurchaseSales && (
            <button
              type="button"
              onClick={() => handleNavClick('gold_purchase')}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 transition-all cursor-pointer ${
                isModuleActive('gold_purchase') ? topActiveCls : topIdleCls
              }`}
            >
              <ShoppingBag className={`w-4 h-4 shrink-0 ${isModuleActive('gold_purchase') ? 'text-slate-950' : 'text-slate-400'}`} />
              <span>New Gold Purchase</span>
            </button>
          )}

          {/* Gold Inventory (Feature-flagged) */}
          {APP_CONFIG.features?.inventory && (
            <button
              type="button"
              onClick={() => handleNavClick('gold_inventory')}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 transition-all cursor-pointer ${
                isModuleActive('gold_inventory') ? topActiveCls : topIdleCls
              }`}
            >
              <Package className={`w-4 h-4 shrink-0 ${isModuleActive('gold_inventory') ? 'text-slate-950' : 'text-slate-400'}`} />
              <span>Gold Inventory</span>
            </button>
          )}

          {/* New Gold Sales (Feature-flagged) */}
          {APP_CONFIG.features?.newGoldPurchaseSales && (
            <button
              type="button"
              onClick={() => handleNavClick('gold_sales')}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 transition-all cursor-pointer ${
                isModuleActive('gold_sales') ? topActiveCls : topIdleCls
              }`}
            >
              <Receipt className={`w-4 h-4 shrink-0 ${isModuleActive('gold_sales') ? 'text-slate-950' : 'text-slate-400'}`} />
              <span>New Gold Sales</span>
            </button>
          )}

          {/* Masters (Click-to-open Dropdown) */}
          {canAccess('masters') && (
            <div>
              <button
                type="button"
                onClick={() => toggleSection('masters')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 transition-colors cursor-pointer ${
                  currentModule === 'masters' ? parentOpenActiveCls : topIdleCls
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Database className={`w-4 h-4 shrink-0 ${currentModule === 'masters' ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>Masters</span>
                </div>
                {mastersOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {mastersOpen && (
                <div className="pl-4 pr-1 py-1 space-y-0.5 border-l border-slate-700/80 ml-5 my-1">
                  <button
                    type="button"
                    onClick={() => handleNavClick('masters', 'branches')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('masters', 'branches') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Branch Master</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('masters', 'geo_locations')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('masters', 'geo_locations') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Locations Master</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('masters', 'schemes')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('masters', 'schemes') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Scheme Master</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('masters', 'associates')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('masters', 'associates') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span className="truncate">Associate Master (Repledge Tie-up)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('masters', 'jewels')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('masters', 'jewels') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <Gem className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Jewel Master</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Customer (Customer ID driven) */}
          {canAccess('customer') && (
            <button
              type="button"
              onClick={() => handleNavClick('customer')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 transition-all cursor-pointer ${
                isModuleActive('customer') ? topActiveCls : topIdleCls
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Users
                  className={`w-4 h-4 shrink-0 ${
                    isModuleActive('customer') ? 'text-slate-950' : 'text-slate-400'
                  }`}
                />
                <span>Customer</span>
              </div>
              {stats?.totalCustomers > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    isModuleActive('customer')
                      ? 'bg-[#0B1B3B] text-amber-400'
                      : 'bg-[#C49E52] text-white'
                  }`}
                >
                  {stats.totalCustomers}
                </span>
              )}
            </button>
          )}

          {/* Entry (Click-to-open Dropdown) */}
          {canAccess('entry') && (
            <div>
              <button
                type="button"
                onClick={() => toggleSection('entry')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 transition-colors cursor-pointer ${
                  currentModule === 'entry' ? parentOpenActiveCls : topIdleCls
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <FileEdit className={`w-4 h-4 shrink-0 ${currentModule === 'entry' ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>Entry</span>
                </div>
                {entryOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {entryOpen && (
                <div className="pl-4 pr-1 py-1 space-y-0.5 border-l border-slate-700/80 ml-5 my-1">
                  {canViewScreen('pledge') && (
                    <button
                      type="button"
                      onClick={() => handleNavClick('entry', 'pledge')}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                        isModuleActive('entry', 'pledge') ? childActiveCls : childIdleCls
                      }`}
                    >
                      <FilePlus className="w-3.5 h-3.5 shrink-0 opacity-85" />
                      <span>Pledge Entry</span>
                    </button>
                  )}

                  {canViewScreen('repledge') && (
                    <button
                      type="button"
                      onClick={() => handleNavClick('entry', 'repledge')}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                        isModuleActive('entry', 'repledge') ? childActiveCls : childIdleCls
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5 shrink-0 opacity-85" />
                      <span>Repledge Entry</span>
                    </button>
                  )}

                  {canViewScreen('pledge') && typeof onOpenCalculator === 'function' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof onCloseDrawer === 'function') onCloseDrawer();
                        onOpenCalculator();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 rounded-full text-[13px] leading-5 text-amber-400 hover:bg-amber-400/15 font-semibold transition-colors cursor-pointer"
                    >
                      <Calculator className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Gold Loan Calculator</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Dedicated Billing Menu (Billing Counter & Billing View) */}
          {canAccess('billing') && (
            <div>
              <button
                type="button"
                onClick={() => toggleSection('billing')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 transition-colors cursor-pointer ${
                  currentModule === 'billing' ? parentOpenActiveCls : topIdleCls
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Receipt className={`w-4 h-4 shrink-0 ${currentModule === 'billing' ? 'text-amber-400' : 'text-emerald-300'}`} />
                  <span>Billing</span>
                </div>
                {billingOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {billingOpen && (
                <div className="pl-4 pr-1 py-1 space-y-0.5 border-l border-slate-700/80 ml-5 my-1">
                  <button
                    type="button"
                    onClick={() => handleNavClick('billing', 'counter')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('billing', 'counter') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <Barcode className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span>Pledge Billing (Customer)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('billing', 'repledge_counter')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('billing', 'repledge_counter') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span>Repledge Billing (Bank)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('billing', 'billing_view')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('billing', 'billing_view') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span>Billing Register / View</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Multi-Branch & Owner Consolidated Hub */}
          {canAccess('multi_branch') && (
            <div>
              <button
                type="button"
                onClick={() => toggleSection('multi_branch')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 transition-colors cursor-pointer ${
                  currentModule === 'multi_branch' ? parentOpenActiveCls : topIdleCls
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Building2 className={`w-4 h-4 shrink-0 ${currentModule === 'multi_branch' ? 'text-amber-400' : 'text-sky-300'}`} />
                  <span className="truncate">Multi-Branch &amp; Owner</span>
                </div>
                {multiBranchOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {multiBranchOpen && (
                <div className="pl-4 pr-1 py-1 space-y-0.5 border-l border-slate-700/80 ml-5 my-1">
                  <button
                    type="button"
                    onClick={() => handleNavClick('multi_branch', 'owner_dashboard')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('multi_branch', 'owner_dashboard') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <TrendingUp className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span className="truncate">Owner Consolidated View</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('multi_branch', 'inter_branch_transfers')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('multi_branch', 'inter_branch_transfers') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span className="truncate">Inter-Branch Transfers</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Action List */}
          {canAccess('action_list') && (
            <button
              type="button"
              onClick={() => handleNavClick('action_list')}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 transition-all cursor-pointer ${
                isModuleActive('action_list') ? topActiveCls : topIdleCls
              }`}
            >
              <Zap
                className={`w-4 h-4 shrink-0 ${
                  isModuleActive('action_list') ? 'text-slate-950' : 'text-slate-400'
                }`}
              />
              <span>Action List</span>
            </button>
          )}

          {/* Pending List */}
          {canAccess('pending_list') && (
            <button
              type="button"
              onClick={() => handleNavClick('pending_list')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 transition-all cursor-pointer ${
                isModuleActive('pending_list') ? topActiveCls : topIdleCls
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Clock
                  className={`w-4 h-4 shrink-0 ${
                    isModuleActive('pending_list') ? 'text-rose-600' : 'text-slate-400'
                  }`}
                />
                <span>Pending &amp; Auctions</span>
              </div>
              {stats?.overdueCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-rose-500 text-white font-bold">
                  {stats.overdueCount}
                </span>
              )}
            </button>
          )}

          {/* Reports (Click-to-open Dropdown) */}
          {canAccess('reports') && (
            <div>
              <button
                type="button"
                onClick={() => toggleSection('reports')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 transition-colors cursor-pointer ${
                  currentModule === 'reports' ? parentOpenActiveCls : topIdleCls
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <BarChart3 className={`w-4 h-4 shrink-0 ${currentModule === 'reports' ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>Reports</span>
                </div>
                {reportsOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {reportsOpen && (
                <div className="pl-4 pr-1 py-1 space-y-0.5 border-l border-slate-700/80 ml-5 my-1">
                  {canViewScreen('bill_reports') && (
                    <button
                      type="button"
                      onClick={() => handleNavClick('reports', 'bill_reports')}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                        isModuleActive('reports', 'bill_reports') ? childActiveCls : childIdleCls
                      }`}
                    >
                      <FileCheck2 className="w-3.5 h-3.5 shrink-0 opacity-85" />
                      <span className="truncate">Bill Reports</span>
                    </button>
                  )}

                  {canViewScreen('reports') && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleNavClick('reports', 'daily_collection')}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                          isModuleActive('reports', 'daily_collection') ? childActiveCls : childIdleCls
                        }`}
                      >
                        <Receipt className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        <span className="truncate">Daily Collection Report</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleNavClick('reports', 'fees_collection')}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                          isModuleActive('reports', 'fees_collection') ? childActiveCls : childIdleCls
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        <span className="truncate">Fees Collection Report</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleNavClick('reports', 'vault_audit')}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                          isModuleActive('reports', 'vault_audit') ? childActiveCls : childIdleCls
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        <span className="truncate">Vault Locker &amp; Audit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleNavClick('reports', 'repledge_summary')}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                          isModuleActive('reports', 'repledge_summary') ? childActiveCls : childIdleCls
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        <span className="truncate">Repledge Summary</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleNavClick('reports', 'pledges_portfolio')}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                          isModuleActive('reports', 'pledges_portfolio') ? childActiveCls : childIdleCls
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        <span className="truncate">Active &amp; Closed Portfolio</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleNavClick('reports', 'interest_yield')}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                          isModuleActive('reports', 'interest_yield') ? childActiveCls : childIdleCls
                        }`}
                      >
                        <TrendingUp className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        <span className="truncate">Interest Yield &amp; Spread</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleNavClick('reports', 'login_history')}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                          isModuleActive('reports', 'login_history') ? childActiveCls : childIdleCls
                        }`}
                      >
                        <History className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                        <span className="truncate">Login History Report</span>
                      </button>
                    </>
                  )}

                  {canViewScreen('gold_value_over') && (
                    <button
                      type="button"
                      onClick={() => handleNavClick('reports', 'gold_value_over')}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                        isModuleActive('reports', 'gold_value_over') ? childActiveCls : childIdleCls
                      }`}
                    >
                      <Scale className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">Gold Value Over Report</span>
                    </button>
                  )}

                  {canViewScreen('govt_reports') && (
                    <button
                      type="button"
                      onClick={() => handleNavClick('reports', 'govt_audit')}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                        isModuleActive('reports', 'govt_audit') ? childActiveCls : childIdleCls
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">Govt Audit Report (12%)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleNavClick('reports', 'audit_reports')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('reports', 'audit_reports') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">Audit Reports (Purity Check)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Accounts (Click-to-open Dropdown with all submodules) */}
          {canAccess('accounts') && (
            <div>
              <button
                type="button"
                onClick={() => toggleSection('accounts')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 transition-colors cursor-pointer ${
                  currentModule === 'accounts' ? parentOpenActiveCls : topIdleCls
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <BookOpen className={`w-4 h-4 shrink-0 ${currentModule === 'accounts' ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>Accounts</span>
                </div>
                {accountsOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {accountsOpen && (
                <div className="pl-4 pr-1 py-1 space-y-0.5 border-l border-slate-700/80 ml-5 my-1">
                  {[
                    { id: 'ledger_create', label: 'Ledger Create', icon: BookMarked },
                    { id: 'voucher_entry', label: 'Voucher Entry', icon: Receipt },
                    { id: 'day_book', label: 'Day Book', icon: BookOpen },
                    { id: 'cash_book', label: 'Cash Book', icon: Wallet },
                    { id: 'bank_book', label: 'Bank Book', icon: Landmark },
                    { id: 'day_close', label: 'Day-End Closing & Tally', icon: Lock },
                    { id: 'trial_balance', label: 'Trial Balance', icon: Scale },
                    { id: 'profit_loss', label: 'Profit and Loss', icon: TrendingUp },
                    { id: 'balance_sheet', label: 'Balance Sheet', icon: FileSpreadsheet }
                  ].map((item) => {
                    const ItemIcon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavClick('accounts', item.id)}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                          isModuleActive('accounts', item.id) ? childActiveCls : childIdleCls
                        }`}
                      >
                        <ItemIcon className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Staff & Roles (Click-to-open Dropdown: Directory, Attendance, Salary Slip) */}
          {canAccess('staff') && (
            <div>
              <button
                type="button"
                onClick={() => toggleSection('staff')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 transition-colors cursor-pointer ${
                  currentModule === 'staff' ? parentOpenActiveCls : topIdleCls
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className={`w-4 h-4 shrink-0 ${currentModule === 'staff' ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>Staff &amp; HR</span>
                </div>
                {staffOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {staffOpen && (
                <div className="pl-4 pr-1 py-1 space-y-0.5 border-l border-slate-700/80 ml-5 my-1">
                  <button
                    type="button"
                    onClick={() => handleNavClick('staff', 'directory')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('staff', 'directory') || (currentModule === 'staff' && !currentSubModule)
                        ? childActiveCls
                        : childIdleCls
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span className="truncate">Staff &amp; Roles</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('staff', 'attendance')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('staff', 'attendance') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <CalendarCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span className="truncate">Attendance</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('staff', 'salary_slip')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('staff', 'salary_slip') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <Receipt className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">Salary Slip</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Settings (Click-to-open Dropdown: Company Profile, Multi Language, Prefix Settings, Voice API, Backup) */}
          {canAccess('settings') && (
            <div ref={settingsRef}>
              <button
                type="button"
                onClick={() => toggleSection('settings')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 transition-colors cursor-pointer ${
                  currentModule === 'settings' ? parentOpenActiveCls : topIdleCls
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Settings className={`w-4 h-4 shrink-0 ${currentModule === 'settings' ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>Settings</span>
                </div>
                {settingsOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {settingsOpen && (
                <div className="pl-4 pr-1 py-1 space-y-0.5 border-l border-slate-700/80 ml-5 my-1">
                  <button
                    type="button"
                    onClick={() => handleNavClick('settings', 'company_profile')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('settings', 'company_profile') || (currentModule === 'settings' && !currentSubModule)
                        ? childActiveCls
                        : childIdleCls
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span>Company Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('settings', 'telephony')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('settings', 'telephony') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span>Voice &amp; Telephony API</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('settings', 'multi_language')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('settings', 'multi_language') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span>Multi Language</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('settings', 'prefix_settings')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('settings', 'prefix_settings') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <Hash className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span>Prefix Settings</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('settings', 'weighing_scale')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('settings', 'weighing_scale') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <Scale className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span>Weighing Scale</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('settings', 'pledge_print_design')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('settings', 'pledge_print_design') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0 opacity-85 text-amber-400" />
                    <span>Pledge Print Design</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavClick('settings', 'backup')}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-5 transition-colors cursor-pointer ${
                      isModuleActive('settings', 'backup') ? childActiveCls : childIdleCls
                    }`}
                  >
                    <HardDriveDownload className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span>Backup</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Compact Quick Actions & User Session Footer */}
        <div className="shrink-0 p-2.5 border-t border-slate-800 bg-[#0B1120] space-y-1.5">
          {(typeof onOpenDownloadApp === 'function' || customerAppEnabled !== false) && (
            <div className={`grid gap-1.5 ${typeof onOpenDownloadApp === 'function' && customerAppEnabled !== false ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {typeof onOpenDownloadApp === 'function' && (
                <button
                  type="button"
                  onClick={() => {
                    if (typeof onCloseDrawer === 'function') onCloseDrawer();
                    onOpenDownloadApp();
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] rounded-lg shadow-xs transition-all cursor-pointer truncate"
                  title="Download Admin App (APK)"
                >
                  <Smartphone className="w-3.5 h-3.5 text-slate-950 shrink-0" />
                  <span className="truncate">Admin APK</span>
                </button>
              )}

              {customerAppEnabled !== false && (
                <a
                  href="/downloads/MRT Gold-customer.apk"
                  download="MRT Gold-customer.apk"
                  onClick={() => {
                    if (typeof onCloseDrawer === 'function') onCloseDrawer();
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/30 font-bold text-[11px] rounded-lg transition-all cursor-pointer truncate"
                  title="Download Customer App (APK)"
                >
                  <Smartphone className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span className="truncate">Customer APK</span>
                </a>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (typeof onCloseDrawer === 'function') onCloseDrawer();
                onOpenScanner();
              }}
              className="flex items-center justify-center gap-1.5 px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-semibold text-[11px] rounded-lg transition-all cursor-pointer"
            >
              <Barcode className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Scan</span>
            </button>

            {typeof onOpenQrStatus === 'function' && (
              <button
                type="button"
                onClick={() => {
                  if (typeof onCloseDrawer === 'function') onCloseDrawer();
                  onOpenQrStatus('');
                }}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-semibold text-[11px] rounded-lg transition-all cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>QR / UPI</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-800/80 border border-slate-700/80">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-amber-500 text-slate-950 font-bold text-[11px] flex items-center justify-center shrink-0">
                {authUser?.initials || 'RS'}
              </div>
              <div className="min-w-0">
                <span className="font-semibold text-white text-[11.5px] block truncate leading-tight">
                  {authUser?.full_name || 'R. Srinivasan'}
                </span>
                <span className="text-[10px] text-slate-300 font-medium block truncate">
                  {authUser?.role || 'Admin'} &bull; {authUser?.staff_code || 'STF-01'}
                </span>
              </div>
            </div>
            {typeof onLogout === 'function' && (
              <button
                type="button"
                onClick={() => {
                  if (typeof onCloseDrawer === 'function') onCloseDrawer();
                  onLogout();
                }}
                title="Sign Out / Logout"
                aria-label="Sign Out / Logout"
                className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 border border-rose-400/30 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
