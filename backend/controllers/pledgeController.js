/**
 * MRT Gold - Pledge & Loan Controller
 * Encapsulates request validation and business operations for pledges, top-up, and margin calls.
 */
import { getStore } from '../db.js';
import { computeTopUpEligibility, computeMarginCallShortfall } from '../services/calculationService.js';

/**
 * Controller to validate and compute Top-Up preview
 */
export function getTopUpPreview(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const pledge = (store.pledges || []).find((p) => p.id === id);
    if (!pledge) {
      return res.status(404).json({ error: 'Pledge packet not found.' });
    }

    const { rate_per_gram, ltv_percent } = req.query;
    const rate = Number(rate_per_gram) || Number(store.goldRates?.rate22k || 7500);
    const ltv = Number(ltv_percent) || Number(pledge.ltv_percent || 75);
    const netWeight = Number(pledge.net_weight || 0);
    const currentPrincipal = Number(pledge.current_principal_balance ?? pledge.loan_amount ?? 0);

    const metrics = computeTopUpEligibility(netWeight, rate, ltv, currentPrincipal);
    return res.json({
      pledge_id: pledge.id,
      pledge_no: pledge.pledge_no,
      ...metrics
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to compute top-up preview.' });
  }
}

/**
 * Controller to validate and compute Margin Call preview
 */
export function getMarginCallPreview(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    const store = getStore();
    const pledge = (store.pledges || []).find((p) => p.id === id);
    if (!pledge) {
      return res.status(404).json({ error: 'Pledge packet not found.' });
    }

    const { current_rate_per_gram, safe_ltv_cap } = req.query;
    const rate = Number(current_rate_per_gram) || Number(store.goldRates?.rate22k || 7500);
    const cap = Number(safe_ltv_cap) || Number(store.goldRates?.safeLtvThreshold || 75);
    const netWeight = Number(pledge.net_weight || 0);
    const currentPrincipal = Number(pledge.current_principal_balance ?? pledge.loan_amount ?? 0);

    const metrics = computeMarginCallShortfall(netWeight, rate, cap, currentPrincipal);
    return res.json({
      pledge_id: pledge.id,
      pledge_no: pledge.pledge_no,
      accrued_interest: Number(pledge.accrued_interest || 0),
      ...metrics
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to compute margin call preview.' });
  }
}

export default {
  getTopUpPreview,
  getMarginCallPreview
};
