/**
 * MRT Gold - Calculation & Valuation Service
 * Pure server-side business logic for loan valuation, LTV calculations,
 * top-up eligibility, margin call shortfall, EMI schedules, and scheme interest
 * (Single, Monthly Dynamic, Tiered Slab, Slab Days, and Finish Month After Int %).
 */

function computeSlabRemainderInterest({
  principal,
  monthlyRate,
  remDaysInCycle,
  slabDays,
  withinSlabCalc,
  beyondSlabCalc,
  isDaily = false
}) {
  if (remDaysInCycle <= 0) return { remInterest: 0, slabNote: '' };
  const monthlyInterest = principal * (monthlyRate / 100);

  if (isDaily) {
    return {
      remInterest: monthlyInterest * (remDaysInCycle / 30),
      slabNote: `${remDaysInCycle}d daily pro-rata @ ${monthlyRate}%/mo`
    };
  }

  if (remDaysInCycle <= slabDays) {
    if (withinSlabCalc === 'half_month') {
      return {
        remInterest: monthlyInterest * 0.5,
        slabNote: `within slab (${remDaysInCycle} <= ${slabDays}d, half-month)`
      };
    }
    if (withinSlabCalc === 'full_month') {
      return {
        remInterest: monthlyInterest * 1.0,
        slabNote: `within slab (${remDaysInCycle} <= ${slabDays}d, min 1 month)`
      };
    }
    return {
      remInterest: monthlyInterest * (remDaysInCycle / 30),
      slabNote: `within slab (${remDaysInCycle} <= ${slabDays}d, day-wise)`
    };
  }

  // Beyond slab (> slabDays)
  if (beyondSlabCalc === 'day_wise') {
    return {
      remInterest: monthlyInterest * (remDaysInCycle / 30),
      slabNote: `beyond slab (${remDaysInCycle} > ${slabDays}d, day-wise)`
    };
  }
  return {
    remInterest: monthlyInterest * 1.0,
    slabNote: `beyond slab (${remDaysInCycle} > ${slabDays}d, full month)`
  };
}

function computeBaseSegmentInterest({
  principal,
  segmentDays,
  baseMonthlyRate,
  scheme = {},
  slabDays,
  withinSlabCalc,
  beyondSlabCalc
}) {
  if (segmentDays <= 0 || principal <= 0) {
    return { interest: 0, note: '' };
  }

  const mode = scheme.scheme_mode || (scheme.calc_type === 'Slab Based' || scheme.calc_type === 'slab'
    ? 'slab'
    : scheme.calc_type === 'Monthly Dynamic'
      ? 'monthly'
      : 'single');
  const isDaily = scheme.calc_type === 'daily';

  if (isDaily) {
    const dailyRate = (baseMonthlyRate / 100) / 30;
    return {
      interest: principal * dailyRate * segmentDays,
      note: `${segmentDays}d daily @ ${baseMonthlyRate}%/mo`
    };
  }

  if (mode === 'monthly' && Array.isArray(scheme.monthly_rates) && scheme.monthly_rates.length > 0) {
    const sortedRates = [...scheme.monthly_rates].sort((a, b) => Number(a.month) - Number(b.month));
    const fullMonths = Math.floor(segmentDays / 30);
    const remDays = segmentDays % 30;
    let total = 0;

    for (let m = 1; m <= fullMonths; m += 1) {
      const matched = sortedRates.find((r) => Number(r.month) === m) || sortedRates[sortedRates.length - 1];
      const mRate = Number(matched?.rate_monthly ?? baseMonthlyRate);
      total += principal * (mRate / 100);
    }

    let remNote = '';
    if (remDays > 0) {
      const nextMonthRow =
        sortedRates.find((r) => Number(r.month) === fullMonths + 1) || sortedRates[sortedRates.length - 1];
      const nextRate = Number(nextMonthRow?.rate_monthly ?? baseMonthlyRate);
      const { remInterest, slabNote } = computeSlabRemainderInterest({
        principal,
        monthlyRate: nextRate,
        remDaysInCycle: remDays,
        slabDays,
        withinSlabCalc,
        beyondSlabCalc
      });
      total += remInterest;
      remNote = slabNote;
    }

    return {
      interest: total,
      note: `Monthly dynamic (${fullMonths}m + ${remDays}d${remNote ? `, ${remNote}` : ''})`
    };
  }

  if ((mode === 'slab' || scheme.calc_type === 'slab') && Array.isArray(scheme.slab_config) && scheme.slab_config.length > 0) {
    let remDays = segmentDays;
    let total = 0;
    const sortedTiers = [...scheme.slab_config].sort((a, b) => Number(a.from_month) - Number(b.from_month));
    let lastSlabNote = '';
    for (let idx = 0; idx < sortedTiers.length && remDays > 0; idx += 1) {
      const tier = sortedTiers[idx];
      const isLast = idx === sortedTiers.length - 1;
      const tierDays = isLast
        ? remDays
        : Math.max(0, (Number(tier.to_month) - Number(tier.from_month) + 1) * 30);
      const active = Math.min(remDays, tierDays);
      if (active > 0) {
        const ratePm = Number(tier.rate_pm ?? (Number(tier.rate_pa || 0) / 12) ?? baseMonthlyRate);
        const fullTierM = Math.floor(active / 30);
        const remTierD = active % 30;
        total += fullTierM * (principal * (ratePm / 100));
        if (remTierD > 0) {
          const { remInterest, slabNote } = computeSlabRemainderInterest({
            principal,
            monthlyRate: ratePm,
            remDaysInCycle: remTierD,
            slabDays,
            withinSlabCalc,
            beyondSlabCalc
          });
          total += remInterest;
          if (slabNote) lastSlabNote = slabNote;
        }
        remDays -= active;
      }
    }
    return {
      interest: total,
      note: `Tiered slab across ${segmentDays} days${lastSlabNote ? ` (${lastSlabNote})` : ''}`
    };
  }

  // Standard Single / Slab-days rule
  const fullMonths = Math.floor(segmentDays / 30);
  const remDaysInCycle = segmentDays % 30;
  const monthlyInterest = principal * (baseMonthlyRate / 100);
  const cycleMonthsInterest = fullMonths * monthlyInterest;
  const { remInterest, slabNote } = computeSlabRemainderInterest({
    principal,
    monthlyRate: baseMonthlyRate,
    remDaysInCycle,
    slabDays,
    withinSlabCalc,
    beyondSlabCalc
  });

  return {
    interest: cycleMonthsInterest + remInterest,
    note: `${fullMonths}m + ${remDaysInCycle}d${slabNote ? ` (${slabNote})` : ''} @ ${baseMonthlyRate}%/mo`
  };
}

/**
 * Shared server-side Pledge Interest Calculator.
 * Supports Single, Monthly Dynamic, Tiered Slab, Daily pro-rata,
 * Slab threshold rules, Pre/Post interest, Rounding rules, AND
 * Finish Month After Int % (post-finish rate once finish_month expires).
 */
export function calculatePledgeAccruedInterest({
  principal = 0,
  loanDate,
  paymentDate,
  pledgeMonthlyRate = null,
  scheme = {},
  interestMethod = 'post',
  advanceInterestDeducted = 0,
  pastInterestPaid = 0
}) {
  const p = Math.max(0, Number(principal) || 0);
  const baseRate = Number(pledgeMonthlyRate ?? scheme?.interest_rate_monthly ?? 1.5);
  const afterIntPct = Math.max(
    0,
    Number(scheme?.finish_month_after_int_pct ?? scheme?.after_interest_rate_monthly ?? 0)
  );
  const rawFinishMonth = Number(scheme?.finish_month ?? 0);
  const finishMonth =
    rawFinishMonth > 0
      ? rawFinishMonth
      : afterIntPct > 0
        ? Number(scheme?.tenure_months || scheme?.max_tenure_months || 0)
        : 0;

  if (p <= 0) {
    return {
      totalDays: 0,
      billableDays: 0,
      rawInterest: 0,
      preFinishInterest: 0,
      postFinishInterest: 0,
      postFinishApplied: false,
      finishMonth,
      afterIntPct,
      effectiveMonthlyRate: baseRate,
      roundedInterest: 0,
      calculatedInterest: 0,
      effectiveInterest: 0,
      pastInterestPaid: Number(pastInterestPaid || 0),
      calculationNotes: 'Principal balance is 0'
    };
  }

  const todayIso = new Date().toISOString().split('T')[0];
  const dLoan = new Date(loanDate || todayIso);
  const dPay = new Date(paymentDate || todayIso);
  const utcLoan = Date.UTC(dLoan.getFullYear(), dLoan.getMonth(), dLoan.getDate());
  const utcPay = Date.UTC(dPay.getFullYear(), dPay.getMonth(), dPay.getDate());
  const totalDays = Math.max(0, Math.floor((utcPay - utcLoan) / 86400000));

  const isPre = String(interestMethod || 'post').toLowerCase() === 'pre';
  const rawSlabDays = scheme?.slab_days ?? scheme?.min_days_first_month;
  const slabDays =
    rawSlabDays !== undefined && rawSlabDays !== null && rawSlabDays !== '' && Number(rawSlabDays) > 0
      ? Number(rawSlabDays)
      : 15;
  const withinSlabCalc = scheme?.within_slab_calc || 'day_wise';
  const beyondSlabCalc = scheme?.beyond_slab_calc || 'full_month';
  const roundingRule = scheme?.interest_rounding || 'nearest_1';

  const billableDays = isPre ? Math.max(0, totalDays - 30) : totalDays;
  let rawInterest = 0;
  let preFinishInterest = 0;
  let postFinishInterest = 0;
  let postFinishApplied = false;
  let calculationNotes = '';

  if (isPre && totalDays <= 30) {
    rawInterest = 0;
    calculationNotes = `Pre-Interest loan: Month 1 advance interest (₹${advanceInterestDeducted || 0}) was collected upfront. ₹0 accrued for first 30 days.`;
  } else if (billableDays <= 0) {
    rawInterest = 0;
    calculationNotes = 'Same day settlement. Zero billable days.';
  } else {
    const finishCutoffDays = finishMonth > 0 ? finishMonth * 30 : 0;
    // Check total elapsed calendar months against finish_month threshold
    if (finishMonth > 0 && afterIntPct > 0 && totalDays > finishCutoffDays) {
      postFinishApplied = true;
      // Billable portion within finishMonth window vs post-finish window
      const preFinishCutoffForBillable = isPre ? Math.max(0, finishCutoffDays - 30) : finishCutoffDays;
      const preDays = Math.min(billableDays, preFinishCutoffForBillable);
      const postDays = Math.max(0, billableDays - preDays);

      const preSeg = computeBaseSegmentInterest({
        principal: p,
        segmentDays: preDays,
        baseMonthlyRate: baseRate,
        scheme,
        slabDays,
        withinSlabCalc,
        beyondSlabCalc
      });
      preFinishInterest = preSeg.interest;

      const postFullMonths = Math.floor(postDays / 30);
      const postRemDays = postDays % 30;
      const postMonthAmt = postFullMonths * (p * (afterIntPct / 100));
      const { remInterest: postRemAmt, slabNote: postSlabNote } = computeSlabRemainderInterest({
        principal: p,
        monthlyRate: afterIntPct,
        remDaysInCycle: postRemDays,
        slabDays,
        withinSlabCalc,
        beyondSlabCalc,
        isDaily: scheme?.calc_type === 'daily'
      });
      postFinishInterest = postMonthAmt + postRemAmt;
      rawInterest = preFinishInterest + postFinishInterest;

      const prefix = isPre ? 'Pre-Interest: Month 1 upfront settled. ' : '';
      calculationNotes = `${prefix}Up to M${finishMonth}: ${preSeg.note || 'covered'} | Post Finish Month (>M${finishMonth}, ${postDays}d): ${postFullMonths}m + ${postRemDays}d @ After Int ${afterIntPct}%/mo${postSlabNote ? ` (${postSlabNote})` : ''}`;
    } else {
      const seg = computeBaseSegmentInterest({
        principal: p,
        segmentDays: billableDays,
        baseMonthlyRate: baseRate,
        scheme,
        slabDays,
        withinSlabCalc,
        beyondSlabCalc
      });
      rawInterest = seg.interest;
      preFinishInterest = rawInterest;
      calculationNotes = isPre
        ? `Pre-Interest: Month 1 advance settled. ${billableDays} billable days (${seg.note})`
        : `Slab rule applied: ${billableDays} days elapsed (${seg.note})`;
    }
  }

  let roundedInterest = rawInterest;
  if (roundingRule === 'nearest_1') {
    roundedInterest = Math.round(rawInterest);
  } else if (roundingRule === 'nearest_10') {
    roundedInterest = Math.round(rawInterest / 10) * 10;
  } else if (roundingRule === 'nearest_100') {
    roundedInterest = Math.round(rawInterest / 100) * 100;
  } else {
    roundedInterest = Math.round(rawInterest * 100) / 100;
  }

  const paid = Number(pastInterestPaid || 0);
  const effectiveInterest = Math.max(0, roundedInterest - paid);
  if (paid > 0 && billableDays > 0) {
    calculationNotes = `${calculationNotes} | Gross ₹${roundedInterest.toLocaleString('en-IN')} - Paid ₹${paid.toLocaleString('en-IN')} = ₹${effectiveInterest.toLocaleString('en-IN')}`;
  }

  return {
    totalDays,
    billableDays,
    rawInterest,
    preFinishInterest: Math.round(preFinishInterest),
    postFinishInterest: Math.round(postFinishInterest),
    postFinishApplied,
    finishMonth,
    afterIntPct,
    effectiveMonthlyRate: postFinishApplied ? afterIntPct : baseRate,
    roundedInterest,
    calculatedInterest: effectiveInterest,
    effectiveInterest,
    pastInterestPaid: paid,
    calculationNotes
  };
}

/**
 * Computes current gold valuation and available Top-Up eligibility.
 */
export function computeTopUpEligibility(netWeight, ratePerGram, ltvPercent, currentPrincipal) {
  const weight = Math.max(0, Number(netWeight) || 0);
  const rate = Math.max(0, Number(ratePerGram) || 0);
  const ltv = Math.min(90, Math.max(10, Number(ltvPercent) || 75));
  const principal = Math.max(0, Number(currentPrincipal) || 0);

  const currentValuation = Math.round(weight * rate);
  const maxEligibleLoan = Math.round(currentValuation * (ltv / 100));
  const availableTopUp = Math.max(0, maxEligibleLoan - principal);
  const currentLtv = currentValuation > 0
    ? Number(((principal / currentValuation) * 100).toFixed(1))
    : 0;

  return {
    currentValuation,
    maxEligibleLoan,
    availableTopUp,
    currentLtv,
    isEligible: availableTopUp > 0
  };
}

/**
 * Computes margin call shortfall when gold rates drop.
 */
export function computeMarginCallShortfall(netWeight, currentRate, safeLtvCap, currentPrincipal) {
  const weight = Math.max(0, Number(netWeight) || 0);
  const rate = Math.max(0, Number(currentRate) || 0);
  const cap = Math.min(90, Math.max(10, Number(safeLtvCap) || 75));
  const principal = Math.max(0, Number(currentPrincipal) || 0);

  const valuation = Math.round(weight * rate);
  const maxSafeLoan = Math.floor(valuation * (cap / 100));
  const principalShortfall = Math.max(0, principal - maxSafeLoan);
  const currentLtv = valuation > 0 ? Number(((principal / valuation) * 100).toFixed(1)) : 0;
  const isBreached = currentLtv > cap;

  return {
    valuation,
    maxSafeLoan,
    principalShortfall,
    currentLtv,
    isBreached
  };
}

export default {
  calculatePledgeAccruedInterest,
  computeTopUpEligibility,
  computeMarginCallShortfall
};
