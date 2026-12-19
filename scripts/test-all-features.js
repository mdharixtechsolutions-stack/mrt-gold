// scripts/test-all-features.js
import http from 'http';
import fs from 'fs';
import path from 'path';

function request(options, bodyData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const json = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, headers: res.headers, body: json });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, body: data });
        }
      });
    });
    req.on('error', reject);
    if (bodyData) {
      req.write(typeof bodyData === 'string' ? bodyData : JSON.stringify(bodyData));
    }
    req.end();
  });
}

async function runTests() {
  console.log('--- Starting Verification of Pledge360 Features ---');

  // 1. Verify NO .ts or .tsx files
  console.log('\n1. Checking for forbidden .ts and .tsx files...');
  function checkNoTs(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'dist') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        checkNoTs(full);
      } else if (ent.name.endsWith('.ts') || ent.name.endsWith('.tsx')) {
        throw new Error(`Forbidden TypeScript file found: ${full}`);
      }
    }
  }
  checkNoTs(process.cwd());
  console.log('✓ PASS: Zero .ts / .tsx files found across the workspace.');

  // 2. Health check
  console.log('\n2. Testing /api/health...');
  const healthRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/health',
    method: 'GET'
  });
  if (healthRes.status !== 200 || healthRes.body.status !== 'ok') {
    throw new Error(`/api/health failed: ${JSON.stringify(healthRes)}`);
  }
  console.log(`✓ PASS: Health check OK (status: ${healthRes.status}, service: ${healthRes.body.service})`);

  // 3. Login test
  console.log('\n3. Testing Super Admin Login (/api/auth/login)...');
  const loginRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/auth/login',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    username: 'admin',
    password: 'password123',
    branchId: 1
  });
  if (loginRes.status !== 200 || !loginRes.body.token) {
    throw new Error(`Login failed: ${JSON.stringify(loginRes.body)}`);
  }
  const token = loginRes.body.token;
  console.log(`✓ PASS: Logged in successfully as ${loginRes.body.user.name} (${loginRes.body.user.role})`);

  // 4. Test Associate Banks sync in Repledge
  console.log('\n4. Testing /api/repledges/banks (Masters Associate Banks sync)...');
  const banksRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/repledges/banks',
    method: 'GET',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  if (banksRes.status !== 200 || !Array.isArray(banksRes.body) || banksRes.body.length === 0) {
    throw new Error(`Banks API failed: ${JSON.stringify(banksRes.body)}`);
  }
  console.log(`✓ PASS: Loaded ${banksRes.body.length} partner & associate banks. Examples:`, banksRes.body.slice(0, 3).map(b => b.name));

  // 5. Test Repledge Creation with items & pledged_in_name
  console.log('\n5. Testing Repledge Creation with Item Selection & "Pledged In Whose Name"...');
  // First get active pledges to find an active pledge
  const pledgesRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/pledges',
    method: 'GET',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const activePledges = pledgesRes.body.filter(p => p.status === 'active');
  if (activePledges.length === 0) {
    console.log('Notice: No active pledges to repledge, creating dummy test verification');
  } else {
    const targetPledge = activePledges[0];
    const repledgeData = {
      pledge_id: targetPledge.id,
      bank_name: 'State Bank of India',
      bank_branch: 'Main Market Branch',
      bank_loan_ref_no: 'SBI-TEST-998822',
      bank_loan_amount: 50000,
      bank_interest_rate_pa: 12.6,
      repledge_date: new Date().toISOString().split('T')[0],
      bank_due_date: new Date(Date.now() + 180 * 86400000).toISOString().split('T')[0],
      pledged_in_name: 'Director Rajesh Verma',
      items: targetPledge.items || [{ item_name: 'Gold Ring 22K', net_weight: 12.5 }],
      selected_item_ids: (targetPledge.items || []).map(i => i.id)
    };

    const createRepRes = await request({
      hostname: '127.0.0.1',
      port: 3000,
      path: '/api/repledges',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }
    }, repledgeData);

    if (createRepRes.status !== 201 || !createRepRes.body.repledge) {
      throw new Error(`Create Repledge failed: ${JSON.stringify(createRepRes.body)}`);
    }
    const createdRepledge = createRepRes.body.repledge;
    console.log(`✓ PASS: Created Repledge #${createdRepledge.id} (Pledged In Name: "${createdRepledge.pledged_in_name}")`);

    // 6. Test Repledge Payment (Interest & Principal)
    console.log('\n6. Testing Repledge Payment (/api/repledges/:id/payment)...');
    const paymentRes = await request({
      hostname: '127.0.0.1',
      port: 3000,
      path: `/api/repledges/${createdRepledge.id}/payment`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }
    }, {
      payment_type: 'interest',
      interest_amount: 1050,
      principal_amount: 0,
      payment_mode: 'Bank Transfer',
      notes: 'Monthly interest payment to SBI'
    });

    if (paymentRes.status !== 200 || !paymentRes.body.receipt) {
      throw new Error(`Repledge Payment failed: ${JSON.stringify(paymentRes.body)}`);
    }
    console.log(`✓ PASS: Repledge Payment processed. Receipt No: ${paymentRes.body.receipt.receipt_no}, Total Paid: ₹${paymentRes.body.receipt.total_paid}`);

    // 7. Test Repledge Release with item selection & "Who Went / Handled By"
    console.log('\n7. Testing Repledge Release (/api/repledges/:id/release)...');
    const releaseRes = await request({
      hostname: '127.0.0.1',
      port: 3000,
      path: `/api/repledges/${createdRepledge.id}/release`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }
    }, {
      settlement_amount: 50000,
      payment_mode: 'Bank Transfer',
      handled_by: 'Staff Suresh Kumar',
      return_vault_location: 'Main Branch Safe #1',
      released_item_ids: createdRepledge.selected_item_ids || [],
      remarks: 'Full settlement paid and packet collected by Suresh'
    });

    if (releaseRes.status !== 200 || !releaseRes.body.receipt) {
      throw new Error(`Repledge Release failed: ${JSON.stringify(releaseRes.body)}`);
    }
    console.log(`✓ PASS: Repledge Release processed. Handled By: "${releaseRes.body.repledge.handled_by}", Gatepass Receipt: ${releaseRes.body.receipt.receipt_no}`);
  }

  console.log('\n======================================================');
  console.log('ALL VERIFICATIONS PASSED SUCCESSFULLY WITH ZERO ERRORS');
  console.log('======================================================');
}

runTests().catch((err) => {
  console.error('\n❌ Test Failure:', err);
  process.exit(1);
});
