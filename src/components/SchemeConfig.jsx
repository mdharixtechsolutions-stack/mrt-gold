import React, { useState } from 'react';
import { 
  Layers, 
  Plus, 
  Calculator, 
  CheckCircle2, 
  HelpCircle, 
  Percent, 
  Calendar, 
  Sparkles, 
  Edit3, 
  RefreshCw,
  Clock,
  ArrowRight
} from 'lucide-react';

export default function SchemeConfig({ schemes = [], onCreateScheme, onSimulate }) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [calcType, setCalcType] = useState('monthly');
  const [schemeName, setSchemeName] = useState('');
  const [schemeCode, setSchemeCode] = useState('');
  const [description, setDescription] = useState('');
  const [monthlyRate, setMonthlyRate] = useState('1.5');
  const [minDays, setMinDays] = useState('7');
  const [maxTenure, setMaxTenure] = useState('12');
  const [penaltyRate, setPenaltyRate] = useState('2.0');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Slab tiers builder
  const [slabTiers, setSlabTiers] = useState([
    { from_month: 1, to_month: 3, rate_pa: 12.0, rate_pm: 1.0 },
    { from_month: 4, to_month: 6, rate_pa: 18.0, rate_pm: 1.5 },
    { from_month: 7, to_month: 12, rate_pa: 24.0, rate_pm: 2.0 }
  ]);

  // Simulator State
  const [simPrincipal, setSimPrincipal] = useState(100000);
  const [simDays, setSimDays] = useState(60);
  const [simSelectedScheme, setSimSelectedScheme] = useState(schemes[0]?.id || 1);
  const [simResult, setSimResult] = useState(null);
  const [isSimulating, setIsSimulating] = useState(false);

  const handleAddSlabTier = () => {
    const lastTier = slabTiers[slabTiers.length - 1];
    const newFrom = (lastTier?.to_month || 0) + 1;
    setSlabTiers([
      ...slabTiers,
      { from_month: newFrom, to_month: newFrom + 2, rate_pa: 24.0, rate_pm: 2.0 }
    ]);
  };

  const handleRemoveSlabTier = (idx) => {
    if (slabTiers.length <= 1) return;
    setSlabTiers(slabTiers.filter((_, i) => i !== idx));
  };

  const handleSlabChange = (idx, field, value) => {
    const updated = [...slabTiers];
    updated[idx][field] = Number(value);
    if (field === 'rate_pa') {
      updated[idx].rate_pm = Number((Number(value) / 12).toFixed(2));
    }
    setSlabTiers(updated);
  };

  const handleCreateScheme = async (e) => {
    e.preventDefault();
    if (!schemeName || !monthlyRate) {
      alert('Please fill all mandatory fields.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        scheme_name: schemeName,
        scheme_code: schemeCode || `SCH-${calcType.toUpperCase()}-${Math.round(Number(monthlyRate) * 10)}`,
        description,
        calc_type: calcType,
        interest_rate_monthly: Number(monthlyRate),
        interest_rate_annual: Number((Number(monthlyRate) * 12).toFixed(2)),
        min_days: Number(minDays),
        max_tenure_months: Number(maxTenure),
        overdue_penalty_rate: Number(penaltyRate),
        slab_config: calcType === 'slab' ? slabTiers : null
      };

      await onCreateScheme(payload);
      setShowCreateModal(false);
      setSchemeName('');
      setDescription('');
    } catch (err) {
      alert('Failed to save scheme: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRunSimulation = async () => {
    setIsSimulating(true);
    try {
      const res = await onSimulate({
        principal: Number(simPrincipal),
        daysElapsed: Number(simDays),
        schemeId: Number(simSelectedScheme)
      });
      setSimResult(res);
    } catch (err) {
      alert('Simulation error: ' + err.message);
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
              DYNAMIC LENDING RULES
            </span>
            <span className="text-slate-400 text-xs">Pawn Broker Act Compliant</span>
          </div>
          <h1 className="text-2xl font-black text-slate-100 tracking-tight flex items-center gap-2">
            Dynamic Interest Schemes (வட்டி திட்டங்கள்)
          </h1>
          <p className="text-xs text-slate-400 max-w-2xl mt-1">
            Configure Simple Monthly rates, Daily Pro-Rata interest for short-term pawns, and Slab-based incentive tiers to reward early borrower redemptions.
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs rounded-xl shadow-lg shadow-amber-500/20 transition-all hover:scale-105 active:scale-95 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Configure New Scheme (புதிய திட்டம்)</span>
        </button>
      </div>

      {/* Schemes Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {schemes.map((s) => {
          const isMonthly = s.calc_type === 'monthly';
          const isDaily = s.calc_type === 'daily';
          const isSlab = s.calc_type === 'slab';

          return (
            <div
              key={s.id}
              className={`rounded-2xl p-5 border transition-all flex flex-col justify-between ${
                isSlab 
                  ? 'bg-gradient-to-b from-indigo-950/40 via-slate-900 to-slate-900 border-indigo-500/30 shadow-indigo-500/10'
                  : isDaily
                    ? 'bg-gradient-to-b from-emerald-950/40 via-slate-900 to-slate-900 border-emerald-500/30'
                    : 'bg-gradient-to-b from-amber-950/40 via-slate-900 to-slate-900 border-amber-500/30'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                    isSlab ? 'bg-indigo-500/20 text-indigo-300' : isDaily ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                  }`}>
                    {s.calc_type} Basis
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">{s.scheme_code}</span>
                </div>

                <h3 className="font-bold text-base text-slate-100 mb-1">{s.scheme_name}</h3>
                <p className="text-xs text-slate-400 mb-4">{s.description || 'Flexible gold pawn scheme'}</p>

                <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2 mb-4">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Monthly Interest:</span>
                    <span className="font-bold text-amber-300 font-mono">{s.interest_rate_monthly}% / mo</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Annual Effective:</span>
                    <span className="font-bold text-slate-200 font-mono">{s.interest_rate_annual}% p.a.</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Lock-in Minimum:</span>
                    <span className="text-slate-300 font-mono">{s.min_days} Days</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Overdue Penalty:</span>
                    <span className="text-red-400 font-mono">+{s.overdue_penalty_rate}% p.a.</span>
                  </div>
                </div>

                {/* If Slab: show tiers preview */}
                {isSlab && Array.isArray(s.slab_config) && (
                  <div className="p-2.5 rounded-lg bg-indigo-950/30 border border-indigo-500/20 space-y-1 text-[11px]">
                    <span className="text-indigo-300 font-semibold block">Tier Breakdown:</span>
                    {s.slab_config.map((t, i) => (
                      <div key={i} className="flex justify-between text-slate-300 font-mono">
                        <span>Mos {t.from_month}-{t.to_month}:</span>
                        <span className="font-bold text-indigo-200">{t.rate_pa}% p.a. ({t.rate_pm}%/mo)</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                <span className="text-slate-500">Max Tenure: {s.max_tenure_months} Mos</span>
                <button
                  onClick={() => {
                    setSimSelectedScheme(s.id);
                    handleRunSimulation();
                  }}
                  className="text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1"
                >
                  Test in Simulator <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive Scheme Simulator */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-bold text-slate-100">
              Interactive Interest Rate Calculator (வட்டி கணக்கீடு சிமுலேட்டர்)
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Compare returns and verify customer repayment quotes in real-time
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Pawn Principal Loan (₹)</label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-slate-400 font-mono">₹</span>
              <input
                type="number"
                value={simPrincipal}
                onChange={(e) => setSimPrincipal(Number(e.target.value))}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-7 pr-3 py-2 text-amber-300 font-mono font-bold focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Pawn Duration (Days)</label>
            <input
              type="number"
              value={simDays}
              onChange={(e) => setSimDays(Number(e.target.value))}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono focus:border-amber-500 focus:outline-none"
            />
            <div className="flex gap-1.5 mt-1 text-[10px] text-slate-400">
              <button type="button" onClick={() => setSimDays(15)} className="hover:underline">15d</button>
              <span>•</span>
              <button type="button" onClick={() => setSimDays(30)} className="hover:underline">30d</button>
              <span>•</span>
              <button type="button" onClick={() => setSimDays(60)} className="hover:underline">60d</button>
              <span>•</span>
              <button type="button" onClick={() => setSimDays(90)} className="hover:underline">90d</button>
              <span>•</span>
              <button type="button" onClick={() => setSimDays(180)} className="hover:underline">180d</button>
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Evaluate Scheme</label>
            <select
              value={simSelectedScheme}
              onChange={(e) => setSimSelectedScheme(Number(e.target.value))}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              {schemes.map(s => (
                <option key={s.id} value={s.id}>{s.scheme_name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              onClick={handleRunSimulation}
              disabled={isSimulating}
              className="w-full px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/20"
            >
              {isSimulating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Calculate Interest
            </button>
          </div>
        </div>

        {/* Simulation Output Card */}
        {simResult && (
          <div className="p-4 rounded-xl bg-slate-800/60 border border-amber-500/20 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-700 pb-2">
              <div>
                <span className="font-bold text-slate-200 text-sm">{simResult.schemeName}</span>
                <span className="text-[11px] text-slate-400 block">
                  Principal: ₹{simResult.principal.toLocaleString()} | Days Elapsed: {simResult.days}
                </span>
              </div>
              <div className="text-right font-mono">
                <span className="text-xs text-slate-400">Total Settlement Due: </span>
                <span className="text-base font-extrabold text-emerald-400">
                  ₹{simResult.totalDue?.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-1">
                <span className="text-slate-400 block text-[11px]">Accrued Interest Amount:</span>
                <span className="text-xl font-black text-amber-300 font-mono">
                  ₹{simResult.totalInterest?.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-500 block">
                  Effective Cost: {((simResult.totalInterest / simResult.principal) * 100).toFixed(2)}% of loan
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                <span className="text-slate-400 block text-[11px] mb-1">Formula & Tier Log:</span>
                <div className="space-y-1">
                  {simResult.calculationBreakdown?.map((b, i) => (
                    <div key={i} className="flex justify-between text-slate-300 text-[11px] font-mono">
                      <span>{b.label || b.tier}:</span>
                      <span className="font-bold text-amber-300">₹{b.interest?.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Create Scheme Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl w-full max-w-xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-lg text-slate-100">Configure New Interest Scheme</h3>
              </div>
              <button 
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-200 text-sm font-mono p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateScheme} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Scheme Name *</label>
                <input
                  type="text"
                  value={schemeName}
                  onChange={(e) => setSchemeName(e.target.value)}
                  placeholder="e.g. Festival Special 1.25% Monthly"
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-100 focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Calculation Basis *</label>
                  <select
                    value={calcType}
                    onChange={(e) => setCalcType(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-100 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="monthly">Monthly Calendar Basis</option>
                    <option value="daily">Daily Pro-Rata (Exact Days)</option>
                    <option value="slab">Slab-Based Tiered Rates</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Scheme Code</label>
                  <input
                    type="text"
                    value={schemeCode}
                    onChange={(e) => setSchemeCode(e.target.value)}
                    placeholder="e.g. SCH-FEST-12"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Monthly Rate (%) *</label>
                  <input
                    type="number"
                    step="0.05"
                    value={monthlyRate}
                    onChange={(e) => setMonthlyRate(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-amber-300 font-mono font-bold focus:border-amber-500 focus:outline-none"
                    required
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block font-mono">
                    = {(Number(monthlyRate) * 12).toFixed(1)}% p.a.
                  </span>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Min Lock-in (Days)</label>
                  <input
                    type="number"
                    value={minDays}
                    onChange={(e) => setMinDays(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Overdue Penalty (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={penaltyRate}
                    onChange={(e) => setPenaltyRate(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-red-400 font-mono focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Slab Tier Editor (if calcType is slab) */}
              {calcType === 'slab' && (
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-indigo-500/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-300">Slab Tiers Configuration</span>
                    <button
                      type="button"
                      onClick={handleAddSlabTier}
                      className="text-[11px] text-amber-400 hover:text-amber-300 font-semibold"
                    >
                      + Add Tier
                    </button>
                  </div>

                  <div className="space-y-2">
                    {slabTiers.map((tier, idx) => (
                      <div key={idx} className="flex items-center gap-2 font-mono">
                        <span className="text-slate-400 text-[11px]">Mos:</span>
                        <input
                          type="number"
                          value={tier.from_month}
                          onChange={(e) => handleSlabChange(idx, 'from_month', e.target.value)}
                          className="w-12 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-center text-slate-200"
                        />
                        <span className="text-slate-400">to</span>
                        <input
                          type="number"
                          value={tier.to_month}
                          onChange={(e) => handleSlabChange(idx, 'to_month', e.target.value)}
                          className="w-12 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-center text-slate-200"
                        />
                        <span className="text-slate-400 ml-2">Rate % p.a:</span>
                        <input
                          type="number"
                          step="0.1"
                          value={tier.rate_pa}
                          onChange={(e) => handleSlabChange(idx, 'rate_pa', e.target.value)}
                          className="w-16 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-center text-amber-300 font-bold"
                        />
                        <span className="text-slate-400 text-[10px]">({tier.rate_pm}%/mo)</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSlabTier(idx)}
                          disabled={slabTiers.length <= 1}
                          className="text-slate-500 hover:text-red-400 text-xs ml-auto p-1"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Description / Notes</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-100 focus:border-amber-500 focus:outline-none"
                  placeholder="Terms, customer category, or minimum pawn conditions"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg text-slate-400 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold flex items-center gap-1.5 shadow-lg shadow-amber-500/20"
                >
                  {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Save Scheme
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
