import { Router } from 'express';
import { getStore, persistStore } from '../db.js';
import { requirePermission } from './auth.js';
import { calculatePledgeAccruedInterest } from '../services/calculationService.js';

const router = Router();

function normalizeSchemePayload(body = {}, existing = null) {
  const mode = ['single', 'monthly', 'slab'].includes(body.scheme_mode)
    ? body.scheme_mode
    : existing?.scheme_mode ||
      (body.calc_type === 'Slab Based' || body.calc_type === 'slab'
        ? 'slab'
        : body.calc_type === 'Monthly Dynamic'
          ? 'monthly'
          : 'single');

  const rawMonthlyRates = Array.isArray(body.monthly_rates)
    ? body.monthly_rates
    : typeof body.monthly_rates === 'string' && body.monthly_rates.trim()
      ? JSON.parse(body.monthly_rates)
      : existing?.monthly_rates || [];

  const monthlyRates =
    mode === 'monthly'
      ? rawMonthlyRates
          .map((row, idx) => {
            const rateMonthly = Number(row.rate_monthly ?? row.rate_pm ?? 0);
            const rateAnnual = Number(row.rate_annual ?? row.rate_pa ?? Number((rateMonthly * 12).toFixed(2)));
            return {
              month: Number(row.month || idx + 1),
              rate_monthly: Number.isFinite(rateMonthly) ? rateMonthly : 0,
              rate_annual: Number.isFinite(rateAnnual) ? rateAnnual : 0
            };
          })
          .sort((a, b) => a.month - b.month)
      : [];

  const rawSlabConfig = Array.isArray(body.slab_config)
    ? body.slab_config
    : typeof body.slab_config === 'string' && body.slab_config.trim()
      ? JSON.parse(body.slab_config)
      : existing?.slab_config || [];

  const slabConfig =
    mode === 'slab'
      ? rawSlabConfig.map((tier, idx) => {
          const ratePm = Number(tier.rate_pm ?? tier.rate_monthly ?? 0);
          const ratePa = Number(tier.rate_pa ?? tier.rate_annual ?? Number((ratePm * 12).toFixed(2)));
          return {
            from_month: Number(tier.from_month || idx + 1),
            to_month: Number(tier.to_month || idx + 1),
            rate_pm: Number.isFinite(ratePm) ? ratePm : 0,
            rate_pa: Number.isFinite(ratePa) ? ratePa : 0
          };
        })
      : null;

  let derivedMonthlyRate = Number(body.interest_rate_monthly ?? existing?.interest_rate_monthly ?? 0);
  if (mode === 'monthly' && monthlyRates.length > 0 && (!body.interest_rate_monthly || Number(body.interest_rate_monthly) <= 0)) {
    derivedMonthlyRate = monthlyRates[0].rate_monthly;
  } else if (mode === 'slab' && Array.isArray(slabConfig) && slabConfig.length > 0 && (!body.interest_rate_monthly || Number(body.interest_rate_monthly) <= 0)) {
    derivedMonthlyRate = slabConfig[0].rate_pm;
  }

  const derivedAnnualRate = Number(
    body.interest_rate_annual || Number((derivedMonthlyRate * 12).toFixed(2))
  );

  const tenureMonths = Number(
    body.tenure_months ??
      body.max_tenure_months ??
      (mode === 'monthly' && monthlyRates.length > 0
        ? monthlyRates.length
        : mode === 'slab' && Array.isArray(slabConfig) && slabConfig.length > 0
          ? Math.max(...slabConfig.map((s) => s.to_month))
          : existing?.tenure_months || 12)
  );

  const totalDues = Number(body.total_dues ?? existing?.total_dues ?? tenureMonths);

  const calcTypeLabel =
    body.calc_type ||
    (mode === 'monthly'
      ? 'Monthly Dynamic'
      : mode === 'slab'
        ? 'Slab Based'
        : 'Simple Interest');

  return {
    scheme_mode: mode,
    calc_type: calcTypeLabel,
    tenure_months: tenureMonths,
    total_dues: totalDues,
    max_tenure_months: tenureMonths,
    interest_rate_monthly: derivedMonthlyRate,
    interest_rate_annual: derivedAnnualRate,
    min_days: Number(body.min_days ?? existing?.min_days ?? 7),
    overdue_penalty_rate: Number(body.overdue_penalty_rate ?? existing?.overdue_penalty_rate ?? 2.0),
    slab_days: Number(body.slab_days !== undefined ? body.slab_days : (existing?.slab_days ?? 15)),
    within_slab_calc: ['day_wise', 'half_month', 'full_month'].includes(body.within_slab_calc)
      ? body.within_slab_calc
      : (existing?.within_slab_calc || 'day_wise'),
    beyond_slab_calc: ['full_month', 'day_wise', 'next_slab'].includes(body.beyond_slab_calc)
      ? body.beyond_slab_calc
      : (existing?.beyond_slab_calc || 'full_month'),
    interest_rounding: ['none', 'nearest_1', 'nearest_10', 'nearest_100'].includes(body.interest_rounding)
      ? body.interest_rounding
      : (existing?.interest_rounding || 'nearest_1'),
    finish_month: (() => {
      const raw = body.finish_month !== undefined ? body.finish_month : existing?.finish_month;
      const num = Number(raw);
      return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
    })(),
    finish_month_after_int_pct: (() => {
      const raw =
        body.finish_month_after_int_pct !== undefined
          ? body.finish_month_after_int_pct
          : body.after_interest_rate_monthly !== undefined
            ? body.after_interest_rate_monthly
            : existing?.finish_month_after_int_pct;
      const num = Number(raw);
      return Number.isFinite(num) && num > 0 ? Number(num.toFixed(2)) : 0;
    })(),
    monthly_rates: monthlyRates,
    slab_config: slabConfig
  };
}

// GET all schemes
router.get('/', async (req, res) => {
  try {
    const store = getStore();
    res.json(store.schemes || []);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve schemes' });
  }
});

// POST create new scheme (supports Single, Monthly Dynamic, and Slab modes)
router.post('/', requirePermission('masters'), async (req, res) => {
  try {
    const { scheme_code, scheme_name, description = '' } = req.body;
    const normalized = normalizeSchemePayload(req.body);

    if (!scheme_name || !String(scheme_name).trim()) {
      return res.status(400).json({ error: 'Scheme name is required' });
    }

    if (normalized.scheme_mode === 'single' && (!normalized.interest_rate_monthly || normalized.interest_rate_monthly <= 0)) {
      return res.status(400).json({ error: 'Monthly interest rate is required for Single Scheme' });
    }
    if (normalized.scheme_mode === 'monthly' && normalized.monthly_rates.length === 0) {
      return res.status(400).json({ error: 'Please add at least one month rate row for Monthly Scheme' });
    }
    if (normalized.scheme_mode === 'slab' && (!Array.isArray(normalized.slab_config) || normalized.slab_config.length === 0)) {
      return res.status(400).json({ error: 'Please add at least one slab tier for Slab Scheme' });
    }

    const store = getStore();
    const nextId = store.schemes.length > 0 ? Math.max(...store.schemes.map((s) => s.id)) + 1 : 1;
    const modePrefix = normalized.scheme_mode === 'monthly' ? 'MON' : normalized.scheme_mode === 'slab' ? 'SLB' : 'SGL';
    const finalCode =
      (scheme_code && String(scheme_code).trim()) ||
      `SCH-${modePrefix}-${String(nextId).padStart(2, '0')}`;

    const newScheme = {
      id: nextId,
      scheme_code: finalCode,
      scheme_name: String(scheme_name).trim(),
      description: String(description || '').trim(),
      ...normalized,
      is_active: 1
    };

    store.schemes.push(newScheme);
    persistStore();
    res.status(201).json(newScheme);
  } catch (err) {
    console.error('Scheme creation error:', err);
    res.status(500).json({ error: 'Failed to save scheme' });
  }
});

// PUT update existing scheme
router.put('/:id', requirePermission('masters'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const index = store.schemes.findIndex((s) => s.id === id);

    if (index === -1) {
      return res.status(404).json({ error: 'Scheme not found' });
    }

    const existing = store.schemes[index];
    const normalized = normalizeSchemePayload(req.body, existing);

    store.schemes[index] = {
      ...existing,
      scheme_name: req.body.scheme_name !== undefined ? String(req.body.scheme_name).trim() : existing.scheme_name,
      scheme_code: req.body.scheme_code !== undefined && String(req.body.scheme_code).trim()
        ? String(req.body.scheme_code).trim()
        : existing.scheme_code,
      description: req.body.description !== undefined ? String(req.body.description).trim() : existing.description,
      ...normalized,
      id
    };

    persistStore();
    res.json(store.schemes[index]);
  } catch (err) {
    console.error('Scheme update error:', err);
    res.status(500).json({ error: 'Failed to update scheme' });
  }
});

// DELETE scheme
router.delete('/:id', requirePermission('masters'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const index = store.schemes.findIndex((s) => s.id === id);

    if (index === -1) {
      return res.status(404).json({ error: 'Scheme not found' });
    }

    store.schemes.splice(index, 1);
    persistStore();
    res.json({ success: true, message: 'Scheme deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete scheme' });
  }
});

// POST simulate interest calculation across all 3 modes
router.post('/simulate', (req, res) => {
  try {
    const { principal, daysElapsed, schemeId } = req.body;
    const store = getStore();
    const scheme = store.schemes.find((s) => s.id === Number(schemeId)) || store.schemes[0];

    const P = Number(principal) || 100000;
    const days = Number(daysElapsed) || 30;
    const todayDate = new Date();
    const loanDate = new Date(todayDate.getTime() - days * 86400000).toISOString().split('T')[0];
    const payDate = todayDate.toISOString().split('T')[0];

    const calc = calculatePledgeAccruedInterest({
      principal: P,
      loanDate,
      paymentDate: payDate,
      scheme,
      interestMethod: 'post'
    });

    const calculationBreakdown = [
      {
        label: calc.calculationNotes,
        days,
        interest: calc.calculatedInterest
      }
    ];
    if (calc.postFinishApplied) {
      calculationBreakdown.push({
        tier: `After Finish Month (> Month ${calc.finishMonth}) @ ${calc.afterIntPct}%/mo`,
        preFinishInterest: calc.preFinishInterest,
        postFinishInterest: calc.postFinishInterest,
        interest: calc.postFinishInterest
      });
    }

    res.json({
      principal: P,
      days,
      schemeName: scheme.scheme_name,
      schemeMode: scheme.scheme_mode || 'single',
      calcType: scheme.calc_type,
      postFinishApplied: calc.postFinishApplied,
      finishMonth: calc.finishMonth,
      afterIntPct: calc.afterIntPct,
      totalInterest: calc.calculatedInterest,
      totalDue: P + calc.calculatedInterest,
      calculationBreakdown
    });
  } catch (err) {
    res.status(500).json({ error: 'Simulation failed' });
  }
});

export default router;
