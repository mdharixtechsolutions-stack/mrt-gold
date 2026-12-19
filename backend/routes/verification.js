import { Router } from 'express';

const router = Router();

const MOBILE_REGEX = /^\d{10}$/;
const AADHAAR_REGEX = /^\d{12}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

function stripDigits(val = '') {
  return String(val || '').replace(/\D/g, '');
}

function deterministicHash(str = '') {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) % 100000;
  }
  return Math.abs(hash);
}

/**
 * POST /api/verify/aadhaar
 * Server-side Aadhaar e-KYC Verification Proxy.
 * Plug live Surepass / Cashfree / Signzy credentials via server .env:
 *   AADHAAR_KYC_PROVIDER, AADHAAR_KYC_BASE_URL, AADHAAR_KYC_API_KEY
 * Falls back cleanly to deterministic Sandbox verification when live keys are absent.
 */
router.post('/aadhaar', async (req, res) => {
  try {
    const { aadhaar_number = '', full_name = '', phone = '' } = req.body || {};
    const digits = stripDigits(aadhaar_number);

    if (!AADHAAR_REGEX.test(digits)) {
      return res.status(400).json({
        error: 'Invalid Aadhaar number. Please provide exactly 12 numeric digits.'
      });
    }

    const maskedAadhaar = `XXXX XXXX ${digits.slice(-4)}`;
    const apiKey = process.env.AADHAAR_KYC_API_KEY || '';
    const baseUrl = process.env.AADHAAR_KYC_BASE_URL || '';
    const providerName = process.env.AADHAAR_KYC_PROVIDER || 'Surepass / Cashfree e-KYC';

    // Live provider integration path when credentials are configured in .env
    if (apiKey && baseUrl && !apiKey.startsWith('YOUR_')) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const upstream = await fetch(baseUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            'x-api-key': apiKey
          },
          body: JSON.stringify({
            id_number: digits,
            aadhaar_number: digits,
            name: full_name,
            mobile: stripDigits(phone)
          }),
          signal: controller.signal
        });
        clearTimeout(timer);

        const upstreamJson = await upstream.json().catch(() => ({}));
        if (!upstream.ok) {
          return res.status(502).json({
            error: upstreamJson.message || upstreamJson.error || `Aadhaar e-KYC provider returned HTTP ${upstream.status}`
          });
        }

        const data = upstreamJson.data || upstreamJson;
        return res.json({
          verified: true,
          mode: 'live',
          provider: providerName,
          reference_id: data.reference_id || data.client_id || `EKYC-LIVE-${Date.now().toString().slice(-6)}`,
          masked_aadhaar: maskedAadhaar,
          kyc_name: data.full_name || data.name || full_name || 'Verified Holder',
          state: data.state || 'Tamil Nadu',
          age_band: data.age_range || 'Verified',
          mobile_linked: Boolean(data.last_digits || phone),
          verified_at: new Date().toISOString()
        });
      } catch (liveErr) {
        return res.status(502).json({
          error: `Live Aadhaar e-KYC gateway error: ${liveErr.message}`
        });
      }
    }

    // Deterministic Sandbox Mode (when live provider keys are not yet configured in .env)
    const hash = deterministicHash(digits);
    const states = ['Tamil Nadu', 'Karnataka', 'Kerala', 'Andhra Pradesh', 'Telangana'];
    const refId = `EKYC-SBX-${digits.slice(-4)}-${String(1000 + (hash % 8999))}`;

    return res.json({
      verified: true,
      mode: 'sandbox',
      provider: 'UIDAI e-KYC Sandbox Adapter',
      reference_id: refId,
      masked_aadhaar: maskedAadhaar,
      kyc_name: full_name ? String(full_name).trim() : 'Verified Aadhaar Holder',
      state: states[hash % states.length],
      age_band: '25-45',
      mobile_linked: MOBILE_REGEX.test(stripDigits(phone)),
      verified_at: new Date().toISOString(),
      sandbox_notice: 'Running in Sandbox Mode. Configure AADHAAR_KYC_API_KEY & AADHAAR_KYC_BASE_URL in server .env for live UIDAI e-KYC.'
    });
  } catch (err) {
    console.error('Aadhaar verification error:', err);
    return res.status(500).json({ error: 'Unable to complete Aadhaar verification.' });
  }
});

/**
 * POST /api/verify/cibil
 * Server-side CIBIL / Credit Bureau Check Proxy.
 * Plug live TransUnion CIBIL / Surepass / Cashfree Credit credentials via server .env:
 *   CIBIL_API_PROVIDER, CIBIL_API_BASE_URL, CIBIL_API_KEY
 * Falls back cleanly to deterministic Sandbox Credit Bureau report when live keys are absent.
 */
router.post('/cibil', async (req, res) => {
  try {
    const { pan_number = '', full_name = '', phone = '' } = req.body || {};
    const cleanPan = String(pan_number || '').trim().toUpperCase();
    const cleanPhone = stripDigits(phone);

    if (!PAN_REGEX.test(cleanPan)) {
      return res.status(400).json({
        error: 'Invalid PAN number. Standard format required: 5 letters + 4 digits + 1 letter (e.g., ABCDE1234F).'
      });
    }

    if (cleanPhone && !MOBILE_REGEX.test(cleanPhone)) {
      return res.status(400).json({
        error: 'Invalid mobile number. Must be strictly 10 numeric digits.'
      });
    }

    const apiKey = process.env.CIBIL_API_KEY || '';
    const baseUrl = process.env.CIBIL_API_BASE_URL || '';
    const providerName = process.env.CIBIL_API_PROVIDER || 'TransUnion CIBIL / Credit Bureau API';

    // Live provider integration path when configured in .env
    if (apiKey && baseUrl && !apiKey.startsWith('YOUR_')) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const upstream = await fetch(baseUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            'x-api-key': apiKey
          },
          body: JSON.stringify({
            pan: cleanPan,
            name: full_name,
            mobile: cleanPhone
          }),
          signal: controller.signal
        });
        clearTimeout(timer);

        const upstreamJson = await upstream.json().catch(() => ({}));
        if (!upstream.ok) {
          return res.status(502).json({
            error: upstreamJson.message || upstreamJson.error || `CIBIL API returned HTTP ${upstream.status}`
          });
        }

        const data = upstreamJson.data || upstreamJson;
        const score = Number(data.credit_score || data.score || 750);
        const riskBand = score >= 750 ? 'Low Risk (Prime)' : score >= 680 ? 'Moderate Risk' : 'High Risk (Review)';

        return res.json({
          verified: true,
          mode: 'live',
          provider: providerName,
          bureau_ref_id: data.reference_id || data.report_id || `CIBIL-LIVE-${Date.now().toString().slice(-6)}`,
          pan_number: cleanPan,
          borrower_name: data.name || full_name || 'Verified Borrower',
          cibil_score: score,
          risk_band: riskBand,
          active_accounts: Number(data.active_accounts ?? 2),
          overdue_accounts: Number(data.overdue_accounts ?? 0),
          credit_utilization_pct: Number(data.credit_utilization_pct ?? 24),
          recommended_ltv_cap: score >= 750 ? 75 : score >= 680 ? 70 : 60,
          checked_at: new Date().toISOString()
        });
      } catch (liveErr) {
        return res.status(502).json({
          error: `Live CIBIL bureau gateway error: ${liveErr.message}`
        });
      }
    }

    // Deterministic Sandbox CIBIL Bureau Report
    const hash = deterministicHash(cleanPan);
    const score = 685 + (hash % 141); // Deterministic score in range 685..825
    const riskBand =
      score >= 760
        ? 'Low Risk (Prime)'
        : score >= 720
          ? 'Low-Moderate Risk'
          : 'Moderate Risk (Standard LTV)';
    const activeAccounts = 1 + (hash % 4);
    const overdueAccounts = score < 705 ? 1 : 0;
    const utilization = 14 + (hash % 28);
    const recommendedLtv = score >= 750 ? 75 : score >= 710 ? 72 : 68;

    return res.json({
      verified: true,
      mode: 'sandbox',
      provider: 'CIBIL Credit Bureau Sandbox Adapter',
      bureau_ref_id: `CIBIL-SBX-${cleanPan.slice(0, 4)}-${String(1000 + (hash % 8999))}`,
      pan_number: cleanPan,
      borrower_name: full_name ? String(full_name).trim() : 'Verified Applicant',
      cibil_score: score,
      risk_band: riskBand,
      active_accounts: activeAccounts,
      overdue_accounts: overdueAccounts,
      credit_utilization_pct: utilization,
      recommended_ltv_cap: recommendedLtv,
      checked_at: new Date().toISOString(),
      sandbox_notice: 'Running in Sandbox Mode. Configure CIBIL_API_KEY & CIBIL_API_BASE_URL in server .env for live CIBIL bureau pulls.'
    });
  } catch (err) {
    console.error('CIBIL check error:', err);
    return res.status(500).json({ error: 'Unable to complete CIBIL credit check.' });
  }
});

export default router;
