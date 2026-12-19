/**
 * Shared Interest, Slab & Finish Month After Int % Calculator for MRT Gold
 * Computes Total Days and dynamic Interest cleanly across online & offline modes.
 */

function computeSlabRemainder({
  principal,
  monthlyRate,
  remDaysInCycle,
  slabDays,
  withinSlabCalc,
  beyondSlabCalc,
  isDaily = false
}) {
  if (remDaysInCycle <= 0) return { remInterest: 0, note: '' };
  const monthlyInterest = principal * (monthlyRate / 100);

  if (isDaily) {
    return {
      remInterest: monthlyInterest * (remDaysInCycle / 30),
      note: `${remDaysInCycle}d daily pro-rata`
    };
  }

  if (remDaysInCycle <= slabDays) {
    if (withinSlabCalc === 'half_month') {
      return {
        remInterest: monthlyInterest * 0.5,
        note: `Within slab (${remDaysInCycle} <= ${slabDays} days): Half-month fixed rate applied.`
      };
    }
    if (withinSlabCalc === 'full_month') {
      return {
        remInterest: monthlyInterest * 1.0,
        note: `Within slab (${remDaysInCycle} <= ${slabDays} days): Minimum 1 month interest applied.`
      };
    }
    return {
      remInterest: monthlyInterest * (remDaysInCycle / 30),
      note: `Within slab (${remDaysInCycle} <= ${slabDays} days): Day-wise calculation applied.`
    };
  }

  if (beyondSlabCalc === 'day_wise') {
    return {
      remInterest: monthlyInterest * (remDaysInCycle / 30),
      note: `Beyond slab (${remDaysInCycle} > ${slabDays} days): Day-wise rate applied.`
    };
  }
  return {
    remInterest: monthlyInterest * 1.0,
    note:
      beyondSlabCalc === 'next_slab'
        ? `Beyond slab (${remDaysInCycle} > ${slabDays} days): Next full month block applied.`
        : `Beyond slab (${remDaysInCycle} > ${slabDays} days): Full month interest charged for cycle.`
  };
}

function computeSegment({
  principal,
  segmentDays,
  monthlyRate,
  scheme = {},
  slabDays,
  withinSlabCalc,
  beyondSlabCalc
}) {
  if (segmentDays <= 0 || principal <= 0) return { interest: 0, note: '' };

  const mode =
    scheme.scheme_mode ||
    (scheme.calc_type === 'Slab Based' || scheme.calc_type === 'slab'
      ? 'slab'
      : scheme.calc_type === 'Monthly Dynamic'
        ? 'monthly'
        : 'single');
  const isDaily = scheme.calc_type === 'daily';

  if (isDaily) {
    return {
      interest: principal * ((monthlyRate / 100) / 30) * segmentDays,
      note: `Daily pro-rata across ${segmentDays} days`
    };
  }

  if (mode === 'monthly' && Array.isArray(scheme.monthly_rates) && scheme.monthly_rates.length > 0) {
    const sorted = [...scheme.monthly_rates].sort((a, b) => Number(a.month) - Number(b.month));
    const fullMonths = Math.floor(segmentDays / 30);
    const remDays = segmentDays % 30;
    let total = 0;

    for (let m = 1; m <= fullMonths; m += 1) {
      const matched = sorted.find((r) => Number(r.month) === m) || sorted[sorted.length - 1];
      total += principal * (Number(matched?.rate_monthly ?? monthlyRate) / 100);
    }

    let remNote = '';
    if (remDays > 0) {
      const nextRow = sorted.find((r) => Number(r.month) === fullMonths + 1) || sorted[sorted.length - 1];
      const nextRate = Number(nextRow?.rate_monthly ?? monthlyRate);
      const res = computeSlabRemainder({
        principal,
        monthlyRate: nextRate,
        remDaysInCycle: remDays,
        slabDays,
        withinSlabCalc,
        beyondSlabCalc
      });
      total += res.remInterest;
      remNote = res.note;
    }

    return {
      interest: total,
      note: `Monthly schedule (${fullMonths} mos + ${remDays}d). ${remNote}`.trim()
    };
  }

  if ((mode === 'slab' || scheme.calc_type === 'slab') && Array.isArray(scheme.slab_config) && scheme.slab_config.length > 0) {
    let remDays = segmentDays;
    let total = 0;
    const sorted = [...scheme.slab_config].sort((a, b) => Number(a.from_month) - Number(b.from_month));
    let lastSlabNote = '';
    for (let idx = 0; idx < sorted.length && remDays > 0; idx += 1) {
      const tier = sorted[idx];
      const isLast = idx === sorted.length - 1;
      const tierDays = isLast
        ? remDays
        : Math.max(0, (Number(tier.to_month) - Number(tier.from_month) + 1) * 30);
      const active = Math.min(remDays, tierDays);
      if (active > 0) {
        const ratePm = Number(tier.rate_pm ?? (Number(tier.rate_pa || 0) / 12) ?? monthlyRate);
        const fullTierM = Math.floor(active / 30);
        const remTierD = active % 30;
        total += fullTierM * (principal * (ratePm / 100));
        if (remTierD > 0) {
          const res = computeSlabRemainder({
            principal,
            monthlyRate: ratePm,
            remDaysInCycle: remTierD,
            slabDays,
            withinSlabCalc,
            beyondSlabCalc
          });
          total += res.remInterest;
          if (res.note) lastSlabNote = res.note;
        }
        remDays -= active;
      }
    }
    return {
      interest: total,
      note: `Tiered monthly slabs across ${segmentDays} days${lastSlabNote ? ` (${lastSlabNote})` : ''}`
    };
  }

  const fullMonths = Math.floor(segmentDays / 30);
  const remDaysInCycle = segmentDays % 30;
  const cycleMonthsInterest = fullMonths * (principal * (monthlyRate / 100));
  const rem = computeSlabRemainder({
    principal,
    monthlyRate,
    remDaysInCycle,
    slabDays,
    withinSlabCalc,
    beyondSlabCalc
  });

  return {
    interest: cycleMonthsInterest + rem.remInterest,
    note: fullMonths > 0 ? `${fullMonths} completed month(s) + ${remDaysInCycle} day(s). ${rem.note}` : rem.note
  };
}

export function calculatePledgeInterest({
  principal = 0,
  loanDate,
  paymentDate,
  scheme = {},
  pledgeMonthlyRate = null,
  interestMethod = 'post',
  advanceInterestDeducted = 0,
  pastInterestPaid = 0
}) {
  const p = Number(principal) || 0;
  const monthlyRate = Number(pledgeMonthlyRate ?? scheme?.interest_rate_monthly ?? 1.5);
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
      rawInterest: 0,
      preFinishInterest: 0,
      postFinishInterest: 0,
      postFinishApplied: false,
      finishMonth,
      afterIntPct,
      effectiveMonthlyRate: monthlyRate,
      roundedInterest: 0,
      calculatedInterest: 0,
      effectiveInterest: 0,
      pastInterestPaid: 0,
      notes: 'Principal is 0'
    };
  }

  const dLoan = new Date(loanDate || new Date());
  const dPay = new Date(paymentDate || new Date());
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

  let rawInterest = 0;
  let preFinishInterest = 0;
  let postFinishInterest = 0;
  let postFinishApplied = false;
  let notes = '';

  if (isPre && totalDays <= 30) {
    rawInterest = 0;
    notes = `Pre-Interest loan: Month 1 advance interest (₹${advanceInterestDeducted || 0}) was collected at disbursement. ₹0 accrued for first 30 days.`;
  } else {
    const billableDays = isPre ? Math.max(0, totalDays - 30) : totalDays;
    if (billableDays <= 0) {
      rawInterest = 0;
      notes = 'Same day settlement. Zero billable days.';
    } else {
      const finishCutoffDays = finishMonth > 0 ? finishMonth * 30 : 0;
      if (finishMonth > 0 && afterIntPct > 0 && totalDays > finishCutoffDays) {
        postFinishApplied = true;
        const preCutoffBillable = isPre ? Math.max(0, finishCutoffDays - 30) : finishCutoffDays;
        const preDays = Math.min(billableDays, preCutoffBillable);
        const postDays = Math.max(0, billableDays - preDays);

        const preSeg = computeSegment({
          principal: p,
          segmentDays: preDays,
          monthlyRate,
          scheme,
          slabDays,
          withinSlabCalc,
          beyondSlabCalc
        });
        preFinishInterest = preSeg.interest;

        const postFullMonths = Math.floor(postDays / 30);
        const postRemDays = postDays % 30;
        const postMonthAmt = postFullMonths * (p * (afterIntPct / 100));
        const postRem = computeSlabRemainder({
          principal: p,
          monthlyRate: afterIntPct,
          remDaysInCycle: postRemDays,
          slabDays,
          withinSlabCalc,
          beyondSlabCalc,
          isDaily: scheme?.calc_type === 'daily'
        });
        postFinishInterest = postMonthAmt + postRem.remInterest;
        rawInterest = preFinishInterest + postFinishInterest;
        notes = `Finish Month (M${finishMonth}) passed: ${postDays}d post-finish @ After Int ${afterIntPct}%/mo. ${postRem.note}`;
      } else {
        const seg = computeSegment({
          principal: p,
          segmentDays: billableDays,
          monthlyRate,
          scheme,
          slabDays,
          withinSlabCalc,
          beyondSlabCalc
        });
        rawInterest = seg.interest;
        preFinishInterest = rawInterest;
        notes = seg.note;
      }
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
  if (paid > 0 && roundedInterest > 0) {
    notes = `${notes} | Gross ₹${roundedInterest.toLocaleString('en-IN')} - Paid ₹${paid.toLocaleString('en-IN')} = ₹${effectiveInterest.toLocaleString('en-IN')}`.trim();
  }

  return {
    totalDays,
    rawInterest,
    preFinishInterest: Math.round(preFinishInterest),
    postFinishInterest: Math.round(postFinishInterest),
    postFinishApplied,
    finishMonth,
    afterIntPct,
    effectiveMonthlyRate: postFinishApplied ? afterIntPct : monthlyRate,
    roundedInterest,
    calculatedInterest: effectiveInterest,
    effectiveInterest,
    pastInterestPaid: Number(pastInterestPaid || 0),
    notes
  };
}
