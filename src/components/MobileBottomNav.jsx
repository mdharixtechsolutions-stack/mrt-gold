import React, { useState } from 'react';
import {
  HiOutlineHome as Home,
  HiOutlineUsers as Users,
  HiOutlinePlusCircle as PlusCircle,
  HiOutlineReceiptPercent as Receipt,
  HiOutlineSquares2X2 as AppsIcon,
  HiOutlineBuildingLibrary as BankIcon,
  HiOutlineChartBar as BarChart3,
  HiOutlineBookOpen as BookOpen,
  HiOutlineBolt as BoltIcon,
  HiOutlineClock as ClockIcon,
  HiOutlineCircleStack as DatabaseIcon,
  HiOutlineBuildingOffice2 as BranchIcon,
  HiOutlineCalculator as CalcIcon,
  HiOutlineQrCode as QrIcon,
  HiOutlineUserGroup as StaffIcon,
  HiOutlineCog6Tooth as SettingsIcon,
  HiOutlineArrowRightOnRectangle as LogoutIcon,
  HiOutlineXMark as CloseIcon
} from 'react-icons/hi2';
import { canViewModule } from '../utils/permissions.js';

export default function MobileBottomNav({
  currentModule,
  onSelectModule,
  authUser,
  onOpenCalculator,
  onOpenScanner,
  onLogout
}) {
  const [appsSheetOpen, setAppsSheetOpen] = useState(false);

  const isModuleActive = (mod) => currentModule === mod;
  const canAccess = (mod) => !authUser || canViewModule(authUser, mod);

  const launchAction = (fn) => {
    setAppsSheetOpen(false);
    if (typeof fn === 'function') fn();
  };

  const appTiles = [
    canAccess('entry') && {
      key: 'repledge',
      label: 'Repledge',
      icon: BankIcon,
      bg: 'bg-blue-50 text-blue-700 border-blue-200',
      onClick: () => onSelectModule('entry', 'repledge')
    },
    canAccess('reports') && {
      key: 'reports',
      label: 'Reports',
      icon: BarChart3,
      bg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      onClick: () => onSelectModule('reports', 'pledge_outstanding')
    },
    canAccess('accounts') && {
      key: 'accounts',
      label: 'Accounts',
      icon: BookOpen,
      bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      onClick: () => onSelectModule('accounts', 'day_book')
    },
    canAccess('action_list') && {
      key: 'actions',
      label: 'Action List',
      icon: BoltIcon,
      bg: 'bg-amber-50 text-amber-700 border-amber-200',
      onClick: () => onSelectModule('action_list')
    },
    canAccess('pending_list') && {
      key: 'pending',
      label: 'Pending',
      icon: ClockIcon,
      bg: 'bg-rose-50 text-rose-700 border-rose-200',
      onClick: () => onSelectModule('pending_list')
    },
    canAccess('masters') && {
      key: 'masters',
      label: 'Masters',
      icon: DatabaseIcon,
      bg: 'bg-purple-50 text-purple-700 border-purple-200',
      onClick: () => onSelectModule('masters', 'branches')
    },
    canAccess('multi_branch') && {
      key: 'multi_branch',
      label: 'Branches',
      icon: BranchIcon,
      bg: 'bg-cyan-50 text-cyan-700 border-cyan-200',
      onClick: () => onSelectModule('multi_branch', 'overview')
    },
    onOpenCalculator && {
      key: 'calculator',
      label: 'Calculator',
      icon: CalcIcon,
      bg: 'bg-amber-50 text-amber-800 border-amber-200',
      onClick: onOpenCalculator
    },
    onOpenScanner && {
      key: 'scanner',
      label: 'Scan QR',
      icon: QrIcon,
      bg: 'bg-slate-100 text-slate-800 border-slate-300',
      onClick: onOpenScanner
    },
    canAccess('staff') && {
      key: 'staff',
      label: 'Staff',
      icon: StaffIcon,
      bg: 'bg-teal-50 text-teal-700 border-teal-200',
      onClick: () => onSelectModule('staff', 'directory')
    },
    canAccess('settings') && {
      key: 'settings',
      label: 'Settings',
      icon: SettingsIcon,
      bg: 'bg-slate-100 text-slate-700 border-slate-200',
      onClick: () => onSelectModule('settings', 'company_profile')
    }
  ].filter(Boolean);

  return (
    <>
      {/* Native App Launcher Bottom Sheet */}
      {appsSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end animate-in fade-in duration-150"
          onClick={() => setAppsSheetOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-3xl shadow-2xl border-t border-slate-200 px-4 pt-3 pb-6 animate-in slide-in-from-bottom duration-200"
            style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag Pill */}
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mb-3" />

            <div className="flex items-center justify-between mb-4 px-1">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">MRT Gold App Menu</h3>
                <p className="text-[11px] text-slate-500">
                  {authUser?.full_name || 'Branch Staff'} • {authUser?.role || 'Staff'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAppsSheetOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                aria-label="Close app menu"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {appTiles.map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    onClick={() => launchAction(tile.onClick)}
                    className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-2xl bg-white border border-slate-200/80 hover:border-slate-300 shadow-2xs active:scale-95 transition-all cursor-pointer"
                  >
                    <Icon className="w-5 h-5 text-slate-900 shrink-0" />
                    <span className="text-[11px] font-semibold text-slate-800 text-center leading-tight truncate w-full">
                      {tile.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={() => launchAction(onLogout)}
                className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
              >
                <LogoutIcon className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Native 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation Bar"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/98 backdrop-blur-xl border-t border-[#ECE7DD] px-2 pt-1.5 shadow-[0_-8px_24px_-6px_rgba(28,25,23,0.08)] select-none"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-center justify-around max-w-lg mx-auto">
          {/* 1. Home / Dashboard */}
          <button
            type="button"
            onClick={() => {
              setAppsSheetOpen(false);
              onSelectModule('dashboard');
            }}
            className={`flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-2xl min-h-[48px] active:scale-95 transition-all cursor-pointer ${
              isModuleActive('dashboard') && !appsSheetOpen
                ? 'text-[#9A742E] font-bold'
                : 'text-[#78716C] hover:text-[#1C1917] font-medium'
            }`}
          >
            <div
              className={`px-3 py-1 rounded-full transition-all ${
                isModuleActive('dashboard') && !appsSheetOpen
                  ? 'bg-[#F6F2EA] text-[#B8934A]'
                  : 'text-[#78716C]'
              }`}
            >
              <Home className="w-5 h-5 shrink-0" />
            </div>
            <span className="text-[10.5px] mt-0.5 tracking-tight truncate">Home</span>
          </button>

          {/* 2. Customers */}
          <button
            type="button"
            onClick={() => {
              setAppsSheetOpen(false);
              onSelectModule('customer');
            }}
            className={`flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-2xl min-h-[48px] active:scale-95 transition-all cursor-pointer ${
              isModuleActive('customer') && !appsSheetOpen
                ? 'text-[#9A742E] font-bold'
                : 'text-[#78716C] hover:text-[#1C1917] font-medium'
            }`}
          >
            <div
              className={`px-3 py-1 rounded-full transition-all ${
                isModuleActive('customer') && !appsSheetOpen
                  ? 'bg-[#F6F2EA] text-[#B8934A]'
                  : 'text-[#78716C]'
              }`}
            >
              <Users className="w-5 h-5 shrink-0" />
            </div>
            <span className="text-[10.5px] mt-0.5 tracking-tight truncate">Clients</span>
          </button>

          {/* 3. Center Primary Action: New Pledge */}
          <button
            type="button"
            onClick={() => {
              setAppsSheetOpen(false);
              onSelectModule('entry', 'pledge');
            }}
            className="flex-1 flex flex-col items-center justify-center py-0.5 px-1 rounded-2xl min-h-[48px] active:scale-95 transition-all cursor-pointer"
          >
            <div
              className={`px-3.5 py-1.5 rounded-full shadow-sm transition-all ${
                isModuleActive('entry') && !appsSheetOpen
                  ? 'bg-[#9E7B34] text-white ring-2 ring-[#E6D7B8]'
                  : 'bg-[#B8934A] text-white'
              }`}
            >
              <PlusCircle className="w-5 h-5 shrink-0" />
            </div>
            <span
              className={`text-[10.5px] mt-0.5 tracking-tight truncate ${
                isModuleActive('entry') && !appsSheetOpen
                  ? 'text-[#9A742E] font-bold'
                  : 'text-[#57534E] font-semibold'
              }`}
            >
              Pledge
            </span>
          </button>

          {/* 4. Billing Counter */}
          <button
            type="button"
            onClick={() => {
              setAppsSheetOpen(false);
              onSelectModule('billing', 'counter');
            }}
            className={`flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-2xl min-h-[48px] active:scale-95 transition-all cursor-pointer ${
              isModuleActive('billing') && !appsSheetOpen
                ? 'text-[#9A742E] font-bold'
                : 'text-[#78716C] hover:text-[#1C1917] font-medium'
            }`}
          >
            <div
              className={`px-3 py-1 rounded-full transition-all ${
                isModuleActive('billing') && !appsSheetOpen
                  ? 'bg-[#F6F2EA] text-[#B8934A]'
                  : 'text-[#78716C]'
              }`}
            >
              <Receipt className="w-5 h-5 shrink-0" />
            </div>
            <span className="text-[10.5px] mt-0.5 tracking-tight truncate">Billing</span>
          </button>

          {/* 5. Apps / More Launcher */}
          <button
            type="button"
            onClick={() => setAppsSheetOpen((prev) => !prev)}
            className={`flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-2xl min-h-[48px] active:scale-95 transition-all cursor-pointer ${
              appsSheetOpen
                ? 'text-[#9A742E] font-bold'
                : 'text-[#78716C] hover:text-[#1C1917] font-medium'
            }`}
          >
            <div
              className={`px-3 py-1 rounded-full transition-all ${
                appsSheetOpen ? 'bg-[#F6F2EA] text-[#B8934A]' : 'text-[#78716C]'
              }`}
            >
              <AppsIcon className="w-5 h-5 shrink-0" />
            </div>
            <span className="text-[10.5px] mt-0.5 tracking-tight truncate">More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
