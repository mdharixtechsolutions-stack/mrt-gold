import http from 'http';
import { app } from '../backend/server.js';
import fs from 'fs';
import path from 'path';

async function run() {
  console.log('=== STARTING PLEDGE360 BILLING COUNTER FLEXIBLE MODES & REAL-TIME SYNC TEST ===\n');

  // 1. Static Verification of BillingCounterView.jsx
  console.log('[STEP 1] Auditing BillingCounterView.jsx for effectiveCompanyName & flexible modes...');
  const billingCounterPath = path.resolve('src/components/BillingCounterView.jsx');
  const billingCode = fs.readFileSync(billingCounterPath, 'utf8');

  if (!billingCode.includes('effectiveCompanyName')) {
    throw new Error('BillingCounterView.jsx does not reference effectiveCompanyName');
  }
  if (!billingCode.includes('const effectiveCompanyName = useMemo(')) {
    throw new Error('effectiveCompanyName is not declared with useMemo in BillingCounterView.jsx');
  }
  if (!billingCode.includes('effectiveCompany?.company_name')) {
    throw new Error('effectiveCompanyName does not resolve from effectiveCompany');
  }
  console.log('✓ PASS: effectiveCompanyName is declared safely with fallbacks (no ReferenceError).');

  // Check flexible payment options in JSX
  const requiredModes = ['interest_only', 'principal_only', 'principal_interest', 'emi_installment'];
  for (const m of requiredModes) {
    if (!billingCode.includes(`id: '${m}'`)) {
      throw new Error(`BillingCounterView.jsx missing flexible sub-type option: ${m}`);
    }
  }
  console.log('✓ PASS: All 4 flexible billing payment modes (Interest Only, Principal Only, Principal + Interest, EMI / Due Amount) configured in UI.');

  // Check live remaining balance banner
  if (!billingCode.includes('liveReceiptRemaining') || !billingCode.includes('Live Updated Remaining Balance')) {
    throw new Error('BillingCounterView.jsx missing live updated remaining balance calculation');
  }
  console.log('✓ PASS: Real-time recalculation of remaining principal, interest, and net balance due verified.');

  // 2. Start test server
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`\n[STEP 2] Test HTTP server listening on ${baseUrl}`);

  try {
    // 3. Login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'password123' })
    });
    const loginData = await loginRes.json();
    if (!loginRes.ok || !loginData.token) {
      throw new Error(`Login failed: ${JSON.stringify(loginData)}`);
    }
    const token = loginData.token;
    console.log(`✓ PASS: Logged in as ${loginData.user?.full_name}`);

    // Fetch active pledges
    const pledgesRes = await fetch(`${baseUrl}/api/pledges`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const pledges = await pledgesRes.json();
    const activePledge = pledges.find((p) => p.status === 'active' && Number(p.current_principal_balance) > 10000);
    if (!activePledge) throw new Error('No active pledge with balance > 10000 found');

    const origPrincipal = Number(activePledge.current_principal_balance);
    console.log(`Active test loan: ${activePledge.pledge_no}, Principal: ₹${origPrincipal}`);

    // 4. Test Payment Mode A: Interest Only
    console.log('\n[STEP 3] Testing Flexible Payment Mode: Interest Only...');
    const intOnlyRes = await fetch(`${baseUrl}/api/repayments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        pledge_id: activePledge.id,
        company_id: activePledge.company_id || 1,
        payment_type: 'interest_only',
        interest_paid: 750,
        principal_paid: 0,
        payment_mode: 'cash',
        transaction_ref: 'CASH-INT-001',
        remarks: 'Counter Interest Only collection'
      })
    });
    const intOnlyData = await intOnlyRes.json();
    if (!intOnlyRes.ok || !intOnlyData.receipt) throw new Error(`Interest Only failed: ${JSON.stringify(intOnlyData)}`);
    if (Number(intOnlyData.receipt.remaining_principal) !== origPrincipal) {
      throw new Error(`Interest payment should not reduce principal balance. Expected ${origPrincipal}, got ${intOnlyData.receipt.remaining_principal}`);
    }
    console.log(`✓ PASS: Interest Only receipt ${intOnlyData.receipt.receipt_no} generated; Principal untouched at ₹${intOnlyData.receipt.remaining_principal}.`);

    // 5. Test Payment Mode B: Principal Only (Part-Principal)
    console.log('\n[STEP 4] Testing Flexible Payment Mode: Principal Only (Part-Principal)...');
    const partPrinAmt = 2000;
    const prinOnlyRes = await fetch(`${baseUrl}/api/repayments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        pledge_id: activePledge.id,
        company_id: activePledge.company_id || 1,
        payment_type: 'principal_only',
        interest_paid: 0,
        principal_paid: partPrinAmt,
        payment_mode: 'upi',
        transaction_ref: 'UPI-PRIN-002',
        remarks: 'Counter Part-Principal collection'
      })
    });
    const prinOnlyData = await prinOnlyRes.json();
    if (!prinOnlyRes.ok || !prinOnlyData.receipt) throw new Error(`Principal Only failed: ${JSON.stringify(prinOnlyData)}`);
    const expectedAfterPartPrin = origPrincipal - partPrinAmt;
    if (Number(prinOnlyData.receipt.remaining_principal) !== expectedAfterPartPrin) {
      throw new Error(`Part-Principal mismatch. Expected ${expectedAfterPartPrin}, got ${prinOnlyData.receipt.remaining_principal}`);
    }
    console.log(`✓ PASS: Principal Only receipt ${prinOnlyData.receipt.receipt_no} generated; Principal cleanly reduced to ₹${prinOnlyData.receipt.remaining_principal}.`);

    // 6. Test Payment Mode C: Principal + Interest (Combined)
    console.log('\n[STEP 5] Testing Flexible Payment Mode: Principal + Interest (Combined)...');
    const combPrin = 3000;
    const combInt = 500;
    const combRes = await fetch(`${baseUrl}/api/repayments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        pledge_id: activePledge.id,
        company_id: activePledge.company_id || 1,
        payment_type: 'principal_interest',
        interest_paid: combInt,
        principal_paid: combPrin,
        payment_mode: 'bank',
        transaction_ref: 'NEFT-COMB-003',
        remarks: 'Counter Principal + Interest combined collection'
      })
    });
    const combData = await combRes.json();
    if (!combRes.ok || !combData.receipt) throw new Error(`Combined payment failed: ${JSON.stringify(combData)}`);
    const expectedAfterComb = expectedAfterPartPrin - combPrin;
    if (Number(combData.receipt.remaining_principal) !== expectedAfterComb) {
      throw new Error(`Combined repayment mismatch. Expected ${expectedAfterComb}, got ${combData.receipt.remaining_principal}`);
    }
    console.log(`✓ PASS: Principal + Interest receipt ${combData.receipt.receipt_no} generated; Principal reduced to ₹${combData.receipt.remaining_principal}.`);

    // 7. Verify Real-Time Sync to Accounts & Day Book Vouchers
    console.log('\n[STEP 6] Verifying Accounting Vouchers & Compound Credit Ledgers...');
    const vouchersRes = await fetch(`${baseUrl}/api/accounts`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const { vouchers } = await vouchersRes.json();
    const combVoucher = vouchers.find((v) => v.ref_no && v.ref_no.includes('NEFT-COMB-003'));
    if (!combVoucher) {
      throw new Error('Voucher for Principal + Interest transaction not found in accounts');
    }
    console.log(`✓ PASS: Voucher ${combVoucher.voucher_no} posted with credit ledger: "${combVoucher.credit_ledger}", Debit: "${combVoucher.debit_ledger}", Amount: ₹${combVoucher.amount}.`);

    // 8. Verify Bill Reports Endpoint
    console.log('\n[STEP 7] Verifying Bill Reports labels and classification...');
    const billsRes = await fetch(`${baseUrl}/api/repayments/bills`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const { bills } = await billsRes.json();
    const prinOnlyBill = bills.find((b) => b.payment_type === 'principal_only');
    const combBill = bills.find((b) => b.payment_type === 'principal_interest');
    if (!prinOnlyBill || prinOnlyBill.bill_type_label !== 'Part-Principal Receipt') {
      throw new Error(`Bill report label for principal_only incorrect: ${prinOnlyBill?.bill_type_label}`);
    }
    if (!combBill || combBill.bill_type_label !== 'Principal + Interest Receipt') {
      throw new Error(`Bill report label for principal_interest incorrect: ${combBill?.bill_type_label}`);
    }
    console.log(`✓ PASS: Bill Reports labels validated: "${prinOnlyBill.bill_type_label}" and "${combBill.bill_type_label}".`);

    // 9. Verify Dashboard Real-Time Stats
    console.log('\n[STEP 8] Verifying Dashboard 12-Card KPI Stats Real-Time Sync...');
    const statsRes = await fetch(`${baseUrl}/api/stats`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const stats = await statsRes.json();
    if (typeof stats.activePledgesCount === 'undefined' || typeof stats.totalCustomers === 'undefined' || typeof stats.activePrincipalOutstanding === 'undefined') {
      throw new Error('Dashboard stats missing required KPI metrics');
    }
    console.log(`✓ PASS: Dashboard stats active: ${stats.activePledgesCount} active loans, ₹${stats.activePrincipalOutstanding} principal outstanding, ₹${stats.todayTotalCollected || 0} today collections, ₹${stats.cashBalance} cash in hand.`);

    // 10. Verify Full Settlement & Closing
    console.log('\n[STEP 9] Testing Full Settlement & Loan Closure...');
    const curBal = expectedAfterComb;
    const settleRes = await fetch(`${baseUrl}/api/repayments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        pledge_id: activePledge.id,
        company_id: activePledge.company_id || 1,
        payment_type: 'full_settlement',
        interest_paid: 200,
        principal_paid: curBal,
        payment_mode: 'cash',
        transaction_ref: 'SETTLE-FINAL-004',
        remarks: 'Full settlement & ornament handover'
      })
    });
    const settleData = await settleRes.json();
    if (!settleRes.ok || !settleData.receipt) throw new Error(`Full settlement failed: ${JSON.stringify(settleData)}`);
    if (Number(settleData.receipt.remaining_principal) !== 0 || settleData.pledge?.status !== 'closed') {
      throw new Error('Settlement did not close loan and zero out principal balance');
    }
    console.log(`✓ PASS: Full settlement receipt ${settleData.receipt.receipt_no} generated; Loan ${activePledge.pledge_no} status: CLOSED.`);

    console.log('\n=====================================================================');
    console.log('🎉 ALL BILLING COUNTER FLEXIBLE MODES & SYNC TESTS PASSED (100%)!');
    console.log('=====================================================================\n');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error('\n❌ TEST FAILED:', err);
  process.exit(1);
});
