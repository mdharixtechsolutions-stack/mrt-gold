import React, { useState } from 'react';
import { 
  Coins, 
  Users, 
  FileText, 
  Building2, 
  Layers, 
  CheckCircle2, 
  TrendingUp, 
  Edit3, 
  PlusCircle, 
  RefreshCw,
  Sparkles,
  ShieldAlert,
  ArrowRight,
  Barcode
} from 'lucide-react';

export default function Navbar({ 
  currentTab, 
  setCurrentTab, 
  goldRates, 
  onUpdateRates,
  stats,
  onOpenNewPledge,
  onOpenScanner
}) {
  const [showRateModal, setShowRateModal] = useState(false);
  const [rateForm, setRateForm] = useState({
    rate24k: goldRates?.rate24k || 7850,
    rate22k: goldRates?.rate22k || 7200,
    rate18k: goldRates?.rate18k || 5890
  });
  const [savingRate, setSavingRate] = useState(false);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', tamil: 'டாஷ்போர்டு', icon: TrendingUp },
    { id: 'pledges', label: 'Pledges (அடகு)', tamil: 'அடகு பட்டியல்கள்', icon: FileText, badge: stats?.activePledgesCount },
    { id: 'repledge', label: 'Bank Repledge (மறு அடகு)', tamil: 'வங்கி மறு அடகு', icon: Building2, badge: stats?.repledgedCount },
    { id: 'customers', label: 'Customers & e-KYC', tamil: 'வாடிக்கையாளர்', icon: Users, badge: stats?.totalCustomers },
    { id: 'schemes', label: 'Interest Schemes', tamil: 'வட்டி திட்டங்கள்', icon: Layers },
    { id: 'repayments', label: 'Repayment & Closure', tamil: 'வட்டி & மீட்பு', icon: CheckCircle2 }
  ];

  const handleRateSubmit = async (e) => {
    e.preventDefault();
    setSavingRate(true);
    try {
      await onUpdateRates(rateForm);
      setShowRateModal(false);
    } catch (err) {
      alert('Failed to update rates: ' + err.message);
    } finally {
      setSavingRate(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-amber-500/20 shadow-xl">
        {/* Top Gold Rate Bar & Utility Bar */}
        <div className="bg-gradient-to-r from-amber-950/80 via-slate-900 to-amber-950/80 px-4 py-2 border-b border-amber-500/10 text-xs">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            {/* Live Gold Ticker */}
            <div className="flex items-center gap-3 overflow-x-auto scrollbar-none py-0.5">
              <span className="flex items-center gap-1.5 font-semibold text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20 whitespace-nowrap">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                </span>
                LIVE GOLD RATE (தங்க விலை)
              </span>

              <div className="flex items-center gap-4 text-slate-300 font-mono text-xs whitespace-nowrap">
                <div className="flex items-center gap-1">
                  <span className="text-slate-400">22K (916):</span>
                  <span className="font-bold text-amber-300">₹{goldRates?.rate22k?.toLocaleString() || '7,200'}</span>
                  <span className="text-[10px] text-slate-500">/g</span>
                </div>
                <span className="text-slate-700">|</span>
                <div className="flex items-center gap-1">
                  <span className="text-slate-400">24K (999):</span>
                  <span className="font-bold text-amber-400">₹{goldRates?.rate24k?.toLocaleString() || '7,850'}</span>
                  <span className="text-[10px] text-slate-500">/g</span>
                </div>
                <span className="text-slate-700">|</span>
                <div className="flex items-center gap-1">
                  <span className="text-slate-400">18K (750):</span>
                  <span className="font-bold text-amber-200">₹{goldRates?.rate18k?.toLocaleString() || '5,890'}</span>
                  <span className="text-[10px] text-slate-500">/g</span>
                </div>
              </div>

              <button
                onClick={() => {
                  setRateForm({
                    rate24k: goldRates?.rate24k || 7850,
                    rate22k: goldRates?.rate22k || 7200,
                    rate18k: goldRates?.rate18k || 5890
                  });
                  setShowRateModal(true);
                }}
                className="inline-flex items-center gap-1 text-[11px] text-amber-400/90 hover:text-amber-300 hover:underline ml-1"
                title="Update daily benchmark rates"
              >
                <Edit3 className="w-3 h-3" />
                Change Rate
              </button>
            </div>

            {/* Quick Vault & Spread Indicator */}
            <div className="hidden sm:flex items-center gap-4 text-xs font-mono">
              <span className="text-slate-400">
                Vault Gold: <strong className="text-amber-300">{stats?.totalGoldGramsInVault || '71.1'}g</strong>
              </span>
              <span className="text-slate-600">•</span>
              <span className="text-slate-400">
                Bank Repledged: <strong className="text-blue-400">{stats?.totalGoldGramsInBanks || '74.3'}g</strong>
              </span>
              <span className="text-slate-600">•</span>
              <span className="text-emerald-400 font-semibold flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Spread: +₹{stats?.netMonthlyRepledgeSpread?.toLocaleString() || '2,467'}/mo
              </span>
            </div>
          </div>
        </div>

        {/* Main Navbar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3">
          <div className="flex items-center justify-between gap-4">
            {/* Logo */}
            <div 
              className="flex items-center gap-3 cursor-pointer group"
              onClick={() => setCurrentTab('dashboard')}
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-600 via-amber-500 to-yellow-300 p-0.5 shadow-lg shadow-amber-500/20 group-hover:scale-105 transition-transform">
                <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
                  <Coins className="w-5 h-5 text-amber-400 group-hover:rotate-12 transition-transform" />
                </div>
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-500 bg-clip-text text-transparent font-sans">
                    MRT GOLD
                  </span>
                  <span className="text-[10px] uppercase font-bold tracking-widest px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    GOLD ERP
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 font-medium">தங்க அடகு & வங்கி மறு அடகு நிதி மேலாண்மை</p>
              </div>
            </div>

            {/* Quick Actions: Barcode Scanner & New Pledge CTA */}
            <div className="flex items-center gap-2">
              <button
                onClick={onOpenScanner}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-semibold text-xs rounded-lg shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98]"
                title="Scan gold packet barcode using camera"
              >
                <Barcode className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">Scan Packet (பார்கோடு)</span>
              </button>

              <button
                onClick={onOpenNewPledge}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs rounded-lg shadow-lg shadow-amber-500/25 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <PlusCircle className="w-4 h-4 text-slate-950" />
                <span>New Pledge</span>
              </button>
            </div>
          </div>

          {/* Nav Tabs */}
          <div className="flex items-center gap-1 mt-3 overflow-x-auto scrollbar-none border-t border-slate-800/80 pt-2">
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const isActive = currentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setCurrentTab(tab.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      isActive ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-800 text-slate-300'
                    }`}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Gold Rate Edit Modal */}
      {showRateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Coins className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-lg text-slate-100">Update Daily Gold Rate</h3>
              </div>
              <button 
                onClick={() => setShowRateModal(false)}
                className="text-slate-400 hover:text-slate-200 text-sm font-mono p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  22 Karat (916 Hallmark) per Gram (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-sm">₹</span>
                  <input
                    type="number"
                    value={rateForm.rate22k}
                    onChange={(e) => setRateForm({ ...rateForm, rate22k: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-8 pr-4 py-2 text-amber-300 font-mono font-bold focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Standard benchmark for jewel pledge appraisals.</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  24 Karat (999 Pure) per Gram (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-sm">₹</span>
                  <input
                    type="number"
                    value={rateForm.rate24k}
                    onChange={(e) => setRateForm({ ...rateForm, rate24k: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-8 pr-4 py-2 text-amber-300 font-mono font-bold focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  18 Karat (750 Purity) per Gram (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-sm">₹</span>
                  <input
                    type="number"
                    value={rateForm.rate18k}
                    onChange={(e) => setRateForm({ ...rateForm, rate18k: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-8 pr-4 py-2 text-amber-300 font-mono font-bold focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowRateModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRate}
                  className="px-5 py-2 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center gap-1.5 shadow-lg shadow-amber-500/20"
                >
                  {savingRate ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Save Benchmark Rates
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
