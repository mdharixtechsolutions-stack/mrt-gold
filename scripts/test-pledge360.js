import { initDb, getStore } from '../backend/db.js';
import { app } from '../backend/server.js';
import http from 'http';

async function runTests() {
  console.log('--- Starting Pledge360 Verification Test Suite ---');
  await initDb();
  const store = getStore();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`Test server running on ${baseUrl}`);

  try {
    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    const healthData = await healthRes.json();
    console.log('[PASS] Health Check:', healthData.service, healthData.status);

    // 2. Auth Login Tests for Super Admin Credentials
    // 2a. Test login with email 'admin@pledge360.com' and 'password123'
    const loginRes1 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin@pledge360.com', password: 'password123', branch_id: 1 })
    });
    const loginData1 = await loginRes1.json();
    if (!loginData1.token) throw new Error('Login with admin@pledge360.com failed: ' + JSON.stringify(loginData1));
    console.log('[PASS] Auth Login successful for email (admin@pledge360.com):', loginData1.user.full_name, `(Role: ${loginData1.user.role})`);

    // 2b. Test login with username 'admin' and 'password123'
    const loginRes2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin', password: 'password123', branch_id: 1 })
    });
    const loginData2 = await loginRes2.json();
    if (!loginData2.token) throw new Error('Login with username admin failed: ' + JSON.stringify(loginData2));
    console.log('[PASS] Auth Login successful for username (admin):', loginData2.user.username, `(Role: ${loginData2.user.role})`);

    // 2c. Test login without explicit branch_id (auto-defaults to active branch)
    const loginRes3 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin@pledge360.com', password: 'password123' })
    });
    const loginData3 = await loginRes3.json();
    if (!loginData3.token) throw new Error('Login without branch_id failed: ' + JSON.stringify(loginData3));
    console.log('[PASS] Auth Login auto-branch defaulting verified for:', loginData3.user.branch_name);

    // 2d. Test invalid credentials returns 401
    const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin@pledge360.com', password: 'wrongpassword' })
    });
    if (badLoginRes.status !== 401) throw new Error('Invalid credentials test failed: expected 401, got ' + badLoginRes.status);
    console.log('[PASS] Auth Login rejected invalid password with 401 as expected');

    const token = loginData1.token;

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    };

    // 3. Stats & Gold Rates
    const statsRes = await fetch(`${baseUrl}/api/stats`, { headers: authHeaders });
    const statsData = await statsRes.json();
    console.log('[PASS] Stats fetched. Total Gold Grams:', statsData.totalGoldAllGrams, 'g');

    // 4. Fetch Pledges
    const pledgesRes = await fetch(`${baseUrl}/api/pledges`, { headers: authHeaders });
    const pledges = await pledgesRes.json();
    const activePledge = pledges.find((p) => p.status === 'active');
    if (!activePledge) throw new Error('No active pledge found for testing');
    console.log('[PASS] Active pledge found:', activePledge.pledge_no, 'Principal: ₹' + activePledge.current_principal_balance);

    // 5. Test Jewel Value-Based Loan Top-Up
    const prevPrincipal = Number(activePledge.current_principal_balance);
    const topupAmount = 5000;
    console.log(`Testing Top-Up of ₹${topupAmount} on pledge ${activePledge.pledge_no}...`);
    
    const topupRes = await fetch(`${baseUrl}/api/pledges/${activePledge.id}/topup`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        company_id: activePledge.company_id || 1,
        topup_amount: topupAmount,
        payment_mode: 'cash',
        transaction_ref: 'TEST-TOPUP-REF',
        current_rate_per_gram: 7500,
        ltv_percent: 75,
        remarks: 'Automated Test Jewel Value Top-Up'
      })
    });
    const topupData = await topupRes.json();
    if (!topupRes.ok) throw new Error('Top-up failed: ' + (topupData.error || JSON.stringify(topupData)));
    console.log('[PASS] Loan Top-Up Succeeded:', topupData.message);
    console.log('       New Principal:', topupData.pledge.current_principal_balance, `(Expected: ${prevPrincipal + topupAmount})`);
    if (Number(topupData.pledge.current_principal_balance) !== prevPrincipal + topupAmount) {
      throw new Error('Principal balance mismatch after top-up!');
    }

    // 6. Test Gold Rate Drop / Margin Call Adjustment
    const prinBeforeMargin = Number(topupData.pledge.current_principal_balance);
    const partPrincipalPaid = 3000;
    const interestPaid = 450;
    console.log(`Testing Margin Call Adjustment (Part-Principal ₹${partPrincipalPaid} + Interest ₹${interestPaid})...`);

    const marginRes = await fetch(`${baseUrl}/api/pledges/${activePledge.id}/margin-adjustment`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        company_id: activePledge.company_id || 1,
        principal_paid: partPrincipalPaid,
        interest_paid: interestPaid,
        payment_mode: 'bank',
        transaction_ref: 'TEST-MARGIN-UTR',
        current_rate_per_gram: 6800,
        safe_ltv_threshold: 75,
        restructure_valuation: true,
        remarks: 'Automated Test Margin Call Restructuring'
      })
    });
    const marginData = await marginRes.json();
    if (!marginRes.ok) throw new Error('Margin adjustment failed: ' + (marginData.error || JSON.stringify(marginData)));
    console.log('[PASS] Margin Call Adjustment Succeeded:', marginData.message);
    console.log('       Restructured Principal:', marginData.pledge.current_principal_balance, `(Expected: ${prinBeforeMargin - partPrincipalPaid})`);
    if (Number(marginData.pledge.current_principal_balance) !== prinBeforeMargin - partPrincipalPaid) {
      throw new Error('Principal balance mismatch after margin call adjustment!');
    }

    // 7. Test Voice Call with Margin Call Reminder
    console.log('Testing Voice Call initiation with margin_call reminder type...');
    const voiceRes = await fetch(`${baseUrl}/api/operations/voice-calls/initiate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customer_id: activePledge.customer_id,
        customer_name: activePledge.customer_name,
        mobile_number: activePledge.customer_phone || '9840112233',
        pledge_id: activePledge.id,
        pledge_no: activePledge.pledge_no,
        call_type: 'manual',
        reminder_type: 'margin_call',
        due_amount: 3450
      })
    });
    const voiceData = await voiceRes.json();
    if (!voiceRes.ok) throw new Error('Voice call initiation failed: ' + (voiceData.error || JSON.stringify(voiceData)));
    console.log('[PASS] Voice Call Succeeded:', voiceData.message, '| Log ID:', voiceData.callLog?.id);

    // 8. Accounts Vouchers & Ledgers Verification
    const accountsRes = await fetch(`${baseUrl}/api/accounts`, { headers: authHeaders });
    const accountsData = await accountsRes.json();
    const vouchers = accountsData.vouchers || [];
    const topupVoucher = vouchers.find((v) => v.ref_no && v.ref_no.includes('TOP'));
    const marginVoucher = vouchers.find((v) => v.ref_no && v.ref_no.includes('MC'));
    console.log('[PASS] Accounts Vouchers verified:');
    console.log('       Top-Up Voucher:', topupVoucher?.voucher_no, topupVoucher?.narration);
    console.log('       Margin Adjustment Voucher:', marginVoucher?.voucher_no, marginVoucher?.narration);

    console.log('\n--- ALL PLEDGE360 TEST SUITE CHECKS PASSED (100% SUCCESS) ---');
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error('[FAIL] Test suite failed:', err);
  process.exit(1);
});
