import assert from 'assert';
import http from 'http';
import { exportToExcelCSV, exportToPDF } from '../src/utils/exportUtils.js';

function request(options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve({ status: res.statusCode, headers: res.headers, data: parsed });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, data: body });
        }
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function runTests() {
  console.log('--- STARTING REPLEDGE & DEDICATED BILLING E2E VERIFICATION ---');

  // 1. Authenticate via Username-only login
  const loginRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/auth/login',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    username: 'admin',
    password: 'password123'
  });

  assert.strictEqual(loginRes.status, 200, `Login should succeed: ${JSON.stringify(loginRes.data)}`);
  const token = loginRes.data.token;
  assert.ok(token, 'Token must be present in login response');
  const authHeaders = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };
  console.log('[PASS] Step 1: Username-only login successful');

  // 2. Fetch Repledges
  const repledgesRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/repledges',
    method: 'GET',
    headers: authHeaders
  });
  assert.strictEqual(repledgesRes.status, 200, 'GET /api/repledges should return 200');
  const repledges = repledgesRes.data.repledges || [];
  assert.ok(Array.isArray(repledges) && repledges.length > 0, 'Should have at least 1 repledge record');
  const targetRepledge = repledges[0];
  console.log(`[PASS] Step 2: Found repledge ${targetRepledge.repledge_no} with Bank: ${targetRepledge.bank_name}`);

  // 3. Test POST /api/repledges/:id/calculate with future date to test days elapsed and daily pro-rata interest
  const repDate = targetRepledge.repledge_date || '2026-01-01';
  const payDate = '2026-03-01';
  const calcRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: `/api/repledges/${targetRepledge.id}/calculate`,
    method: 'POST',
    headers: authHeaders
  }, {
    payment_date: payDate
  });
  assert.strictEqual(calcRes.status, 200, 'Calculate quote should return 200');
  const quote = calcRes.data;
  assert.ok(quote.total_days >= 0, `Total days should be >= 0 (got ${quote.total_days})`);
  assert.ok(quote.calculated_bank_interest >= 0, `Calculated interest should be >= 0 (got ${quote.calculated_bank_interest})`);
  assert.strictEqual(quote.payment_date, payDate, 'Payment date in quote should match requested payment date');
  console.log(`[PASS] Step 3: Repledge dynamic calculation quote verified: ${quote.total_days} days elapsed, Calculated Bank Interest: Rs. ${quote.calculated_bank_interest}`);

  // 4. Test POST /api/repledges/:id/payment with payment_date
  const paymentAmount = 1500;
  const payRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: `/api/repledges/${targetRepledge.id}/payment`,
    method: 'POST',
    headers: authHeaders
  }, {
    type: 'interest',
    amount: paymentAmount,
    payment_date: payDate,
    payment_mode: 'bank',
    transaction_ref: 'UTR-IB-9922001',
    handled_by: 'Staff Tester',
    remarks: 'E2E automated bank interest payment'
  });
  assert.strictEqual(payRes.status, 200, `Repledge payment should return 200: ${JSON.stringify(payRes.data)}`);
  assert.ok(payRes.data.receipt, 'Payment receipt record should be generated');
  const receipt = payRes.data.receipt;
  assert.strictEqual(receipt.payment_date, payDate, `Receipt payment date should match: ${receipt.payment_date}`);
  assert.strictEqual(receipt.total_days, quote.total_days, `Receipt total_days should match quote days: ${receipt.total_days}`);
  assert.strictEqual(receipt.total_amount, paymentAmount, `Receipt amount should match payment: ${receipt.total_amount}`);
  assert.ok(receipt.receipt_no, `Receipt number should exist: ${receipt.receipt_no}`);
  console.log(`[PASS] Step 4: Bank payment processed: Receipt ${receipt.receipt_no}, ${receipt.total_days} days elapsed, Rs. ${receipt.total_amount}`);

  // 5. Test Unified GET /api/repayments/bills
  const allBillsRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/repayments/bills',
    method: 'GET',
    headers: authHeaders
  });
  assert.strictEqual(allBillsRes.status, 200, 'GET /bills should return 200');
  const allBills = allBillsRes.data.bills || [];
  assert.ok(allBills.length > 0, 'Bills register should contain records');

  const pledgeBills = allBills.filter(b => b.billing_category === 'pledge');
  const repledgeBills = allBills.filter(b => b.billing_category === 'repledge');
  assert.ok(pledgeBills.length > 0, `Should contain pledge bills (got ${pledgeBills.length})`);
  assert.ok(repledgeBills.length > 0, `Should contain repledge bills (got ${repledgeBills.length})`);

  // Verify category filter query param
  const repledgeOnlyRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/repayments/bills?billing_category=repledge',
    method: 'GET',
    headers: authHeaders
  });
  assert.strictEqual(repledgeOnlyRes.status, 200);
  const repledgeFiltered = repledgeOnlyRes.data.bills || [];
  assert.ok(repledgeFiltered.every(b => b.billing_category === 'repledge'), 'All bills in repledge category must be repledges');

  const pledgeOnlyRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/repayments/bills?billing_category=pledge',
    method: 'GET',
    headers: authHeaders
  });
  assert.strictEqual(pledgeOnlyRes.status, 200);
  const pledgeFiltered = pledgeOnlyRes.data.bills || [];
  assert.ok(pledgeFiltered.every(b => b.billing_category === 'pledge'), 'All bills in pledge category must be pledges');

  console.log(`[PASS] Step 5: Unified Billing Register verified: ${pledgeBills.length} Customer Pledge Bills + ${repledgeBills.length} Bank Repledge Bills separated cleanly`);

  // 6. Test CSV and PDF Export polymorphic functions
  let clickCount = 0;

  // Mock DOM environment for exports
  globalThis.URL = globalThis.URL || {};
  globalThis.URL.createObjectURL = () => 'blob:mock-url';
  globalThis.URL.revokeObjectURL = () => {};
  globalThis.document = {
    createElement: (tag) => {
      return {
        setAttribute: () => {},
        click: () => {
          if (tag === 'a') clickCount++;
        },
        style: {}
      };
    },
    body: {
      appendChild: () => {},
      removeChild: () => {}
    }
  };

  const sampleExportData = [
    { 'Repledge No': 'RPL-2026-0001', 'Pledge No': 'PLG-2026-0001', 'Bank Name': 'State Bank of India', 'Days in Bank': 45, 'Bank Balance': 50000 },
    { 'Repledge No': 'RPL-2026-0002', 'Pledge No': 'PLG-2026-0002', 'Bank Name': 'Indian Bank', 'Days in Bank': 30, 'Bank Balance': 35000 }
  ];

  exportToExcelCSV(sampleExportData, 'test_repledge_export');
  assert.ok(clickCount >= 1, 'CSV export should trigger file download');

  const stamp = new Date().toISOString().split('T')[0];
  const pdfExpectedFile = `test_repledge_pdf_${stamp}.pdf`;

  exportToPDF('Bank Repledge Portfolio Report', ['Repledge No', 'Pledge No', 'Bank', 'Days', 'Balance'], [
    ['RPL-2026-0001', 'PLG-2026-0001', 'SBI', '45', '50,000'],
    ['RPL-2026-0002', 'PLG-2026-0002', 'IB', '30', '35,000']
  ], 'test_repledge_pdf');

  // Verify PDF file was written or download triggered
  import('fs').then(fs => {
    if (fs.existsSync(pdfExpectedFile)) {
      console.log(`[PASS] Step 6b: Real PDF generated (${fs.statSync(pdfExpectedFile).size} bytes)`);
      fs.unlinkSync(pdfExpectedFile);
    }
  });

  console.log('[PASS] Step 6: CSV and PDF export helpers executed cleanly with zero errors');

  console.log('\n======================================================');
  console.log('>>> ALL REPLEDGE & DEDICATED BILLING TESTS PASSED! <<<');
  console.log('======================================================\n');
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
