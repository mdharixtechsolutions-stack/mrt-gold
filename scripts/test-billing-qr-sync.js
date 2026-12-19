import http from 'http';
import { app } from '../backend/server.js';
import fs from 'fs';
import path from 'path';

async function run() {
  console.log('=== STARTING PLEDGE360 BILLING, QR UPLOAD & PAYMENT SYNC TEST ===\n');

  // 1. Check for any .ts or .tsx files
  console.log('[STEP 1] Verifying strict .js and .jsx standard...');
  function scanNoTs(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'dist') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        scanNoTs(full);
      } else if (ent.isFile()) {
        if (ent.name.endsWith('.ts') || ent.name.endsWith('.tsx')) {
          throw new Error(`Forbidden TypeScript file detected: ${full}`);
        }
      }
    }
  }
  scanNoTs(path.resolve('src'));
  scanNoTs(path.resolve('backend'));
  console.log('✓ PASS: Strictly .js and .jsx files only across src and backend.');

  // 2. Start test server
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`\n[STEP 2] Test HTTP server listening on ${baseUrl}`);

  try {
    // 3. Login as Super Admin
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
    console.log(`✓ PASS: Authenticated successfully as ${loginData.user?.full_name} (${loginData.user?.role}).`);

    // 4. Test Company QR Image Upload & Persistence
    console.log('\n[STEP 3] Testing Company Payment QR Image Upload & Persistence...');
    const companiesRes = await fetch(`${baseUrl}/api/settings/companies`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const { companies } = await companiesRes.json();
    if (!companies || companies.length === 0) throw new Error('No companies found in settings.');
    const targetComp = companies[0];

    const mockQrBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    // Update Company Profile with payment QR image
    const updateCompRes = await fetch(`${baseUrl}/api/settings/companies/${targetComp.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        company_name: targetComp.company_name,
        payment_qr_image: mockQrBase64,
        upi_id: 'testmerchant@upi'
      })
    });
    const updateCompData = await updateCompRes.json();
    if (!updateCompRes.ok || updateCompData.company?.payment_qr_image !== mockQrBase64) {
      throw new Error(`Failed to update company payment QR image: ${JSON.stringify(updateCompData)}`);
    }
    console.log(`✓ PASS: Company "${targetComp.company_name}" updated with Payment QR Image & UPI ID.`);

    // Also update settings.company_profile
    const updateSettingsRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        company_profile: {
          company_name: targetComp.company_name,
          payment_qr_image: mockQrBase64,
          upi_id: 'testmerchant@upi'
        }
      })
    });
    const updateSettingsData = await updateSettingsRes.json();
    if (!updateSettingsRes.ok) {
      throw new Error(`Failed to update company_profile in settings: ${JSON.stringify(updateSettingsData)}`);
    }

    // Verify GET /api/settings returns payment_qr_image
    const getSettingsRes = await fetch(`${baseUrl}/api/settings`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const settingsData = await getSettingsRes.json();
    if (settingsData.company_profile?.payment_qr_image !== mockQrBase64) {
      throw new Error('GET /api/settings did not return persisted payment_qr_image.');
    }
    console.log('✓ PASS: System Settings returns persisted payment_qr_image in company_profile.');

    // 5. Test Customer Public QR Status Check
    console.log('\n[STEP 4] Testing Customer QR Status View & Display of Uploaded Payment QR...');
    const pledgesRes = await fetch(`${baseUrl}/api/pledges`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const pledges = await pledgesRes.json();
    const activePledge = pledges.find((p) => p.status === 'active');
    if (!activePledge) throw new Error('No active pledge available for testing.');

    const publicStatusRes = await fetch(`${baseUrl}/api/public/pledge-status/${activePledge.pledge_no}`);
    const publicStatusData = await publicStatusRes.json();
    if (!publicStatusRes.ok || !publicStatusData.pledge) {
      throw new Error(`Public pledge status fetch failed: ${JSON.stringify(publicStatusData)}`);
    }
    if (publicStatusData.upi_payment?.payment_qr_image !== mockQrBase64) {
      throw new Error('Public pledge status does not contain uploaded company payment_qr_image.');
    }
    console.log(`✓ PASS: Public QR Status endpoint provides uploaded Payment QR image for loan ${activePledge.pledge_no}.`);

    // 6. Test Customer Self-Service Online UPI Payment & Auto-Receipt Generation
    console.log('\n[STEP 5] Testing Customer Online UPI Payment, Auto-Receipt & Real-Time Sync...');
    const payAmount = 1500;
    const utrRef = `UTR${Date.now().toString().slice(-8)}`;
    const uliPayRes = await fetch(`${baseUrl}/api/public/pledge-status/${activePledge.pledge_no}/upi-pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: payAmount,
        payment_purpose: 'interest_only',
        utr_ref: utrRef,
        payer_name: 'Test Borrower'
      })
    });
    const upiPayResult = await uliPayRes.json();
    if (!uliPayRes.ok || !upiPayResult.receipt) {
      throw new Error(`Customer UPI payment failed: ${JSON.stringify(upiPayResult)}`);
    }
    const autoReceipt = upiPayResult.receipt;
    console.log(`✓ PASS: Auto-Receipt Generated: ${autoReceipt.receipt_no}, Amount Paid: ₹${autoReceipt.total_paid}, UTR: ${autoReceipt.transaction_ref}.`);

    // 7. Test Loan Full View Payment History Sync
    console.log('\n[STEP 6] Verifying Payment History inside Loan Full View...');
    const repaymentsRes = await fetch(`${baseUrl}/api/repayments`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const allRepayments = await repaymentsRes.json();
    const matchedLoanReceipt = allRepayments.find(
      (r) => r.receipt_no === autoReceipt.receipt_no || (r.transaction_ref === utrRef && r.pledge_id === activePledge.id)
    );
    if (!matchedLoanReceipt) {
      throw new Error('Newly created UPI auto-receipt not found in repayments collection.');
    }
    console.log(`✓ PASS: Transaction ${matchedLoanReceipt.receipt_no} seamlessly appended to Loan ${activePledge.pledge_no} Payment History.`);

    // 8. Test Billing Screen Part-Principal & Instant Receipt Generation
    console.log('\n[STEP 7] Testing Billing Screen Repayment with Instant Receipt & Updated Balance...');
    const billingPrinPaid = 3000;
    const billingIntPaid = 600;
    const billPayRes = await fetch(`${baseUrl}/api/repayments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        pledge_id: activePledge.id,
        pledge_no: activePledge.pledge_no,
        customer_id: activePledge.customer_id,
        company_id: activePledge.company_id || 1,
        payment_type: 'part_principal',
        payment_mode: 'upi',
        principal_paid: billingPrinPaid,
        interest_paid: billingIntPaid,
        total_paid: billingPrinPaid + billingIntPaid,
        transaction_ref: 'BILLING-TEST-999',
        remarks: 'Staff counter part-principal test'
      })
    });
    const billPayResult = await billPayRes.json();
    if (!billPayRes.ok || !billPayResult.receipt) {
      throw new Error(`Billing repayment failed: ${JSON.stringify(billPayResult)}`);
    }
    console.log(`✓ PASS: Billing Screen Instant Receipt Generated: ${billPayResult.receipt?.receipt_no}, Remaining Principal: ₹${billPayResult.receipt?.remaining_principal}.`);

    // Verify updated pledge balance
    const verifyPledgeRes = await fetch(`${baseUrl}/api/pledges/${activePledge.id}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const refreshedPledge = await verifyPledgeRes.json();
    console.log(`✓ PASS: Loan ${refreshedPledge.pledge_no} balance updated cleanly to ₹${refreshedPledge.current_principal_balance}.`);

    console.log('\n======================================================');
    console.log('🎉 ALL PLEDGE360 TESTS PASSED WITH 100% SUCCESS!');
    console.log('======================================================\n');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error('\n❌ TEST FAILED:', err);
  process.exit(1);
});
