/**
 * Automated Verification: Zero-Click Hybrid Offline + Online Sync & Multi-Branch Engine
 */
import http from 'http';

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        try {
          resolve({ statusCode: res.statusCode, headers: res.headers, body: JSON.parse(raw), raw });
        } catch {
          resolve({ statusCode: res.statusCode, headers: res.headers, body: null, raw });
        }
      });
    });
    req.on('error', reject);
    if (data) {
      req.write(typeof data === 'string' ? data : JSON.stringify(data));
    }
    req.end();
  });
}

async function run() {
  console.log('=== PLEDGE360 HYBRID OFFLINE + ONLINE AUTO-SYNC & MULTI-BRANCH VERIFICATION ===\n');
  let failures = 0;

  // 1. Authenticate as Super Admin
  let token = null;
  try {
    const loginRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { username: 'admin', password: 'password123', branchId: 1 });

    if (loginRes.statusCode === 200 && loginRes.body?.token) {
      token = loginRes.body.token;
      console.log('✓ 1. Super Admin authentication successful');
    } else {
      console.error('✗ 1. Authentication failed:', loginRes.raw);
      failures++;
      process.exit(1);
    }
  } catch (err) {
    console.error('✗ 1. Connection error:', err.message);
    process.exit(1);
  }

  const authHeaders = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };

  // 2. Test Multi-Branch Simultaneous Offline Mutations
  // Simulating Branch 1 (T. Nagar) and Branch 2 (Anna Nagar) operating offline at the exact same time
  const txnB1Pledge = `txn-b1-${Date.now()}-loan1`;
  const txnB2Pledge = `txn-b2-${Date.now()}-loan2`;
  const txnB1Pay = `txn-b1-${Date.now()}-pay1`;

  const outboxBatch = [
    {
      clientTxnId: txnB1Pledge,
      branchId: 1,
      actionType: 'CREATE_PLEDGE',
      payload: {
        customer_name: 'Branch 1 Customer Murugan',
        customer_phone: '9840112299',
        loan_amount: 75000,
        gross_weight: 18.5,
        net_weight: 18.0,
        interest_rate_monthly: 2.0,
        doc_fee: 50,
        location_id: 1,
        company_id: 1,
        loan_date: '2026-11-28',
        item_summary: '2 Gold Bangles (22K)'
      }
    },
    {
      clientTxnId: txnB2Pledge,
      branchId: 2,
      actionType: 'CREATE_PLEDGE',
      payload: {
        customer_name: 'Branch 2 Customer Senthil',
        customer_phone: '9840223388',
        loan_amount: 120000,
        gross_weight: 28.5,
        net_weight: 28.0,
        interest_rate_monthly: 1.75,
        doc_fee: 50,
        location_id: 2,
        company_id: 1,
        loan_date: '2026-11-28',
        item_summary: '1 Gold Chain with Pendant (22K)'
      }
    },
    {
      clientTxnId: txnB1Pay,
      branchId: 1,
      actionType: 'COLLECT_PAYMENT',
      payload: {
        pledge_id: 1,
        pledge_no: 'PKT-2026-0041',
        payment_type: 'interest_only',
        payment_date: '2026-11-28',
        principal_paid: 0,
        interest_paid: 4400,
        total_paid: 4400,
        payment_mode: 'cash'
      }
    }
  ];

  let b1CreatedPacket = null;
  let b2CreatedPacket = null;

  try {
    const syncRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/sync/outbox',
      method: 'POST',
      headers: authHeaders
    }, { items: outboxBatch });

    if (syncRes.statusCode === 200 && syncRes.body?.success) {
      console.log(`✓ 2. Multi-Branch Auto-Sync Flush processed ${syncRes.body.processedCount} offline transactions`);
      const results = syncRes.body.results || [];
      const resB1 = results.find(r => r.clientTxnId === txnB1Pledge);
      const resB2 = results.find(r => r.clientTxnId === txnB2Pledge);
      const resPay = results.find(r => r.clientTxnId === txnB1Pay);

      if (resB1 && resB1.status === 'synced' && resB2 && resB2.status === 'synced') {
        b1CreatedPacket = resB1.data.pledge_no;
        b2CreatedPacket = resB2.data.pledge_no;
        console.log(`   - Branch 1 Packet: ${b1CreatedPacket} (Branch ID: ${resB1.data.location_id})`);
        console.log(`   - Branch 2 Packet: ${b2CreatedPacket} (Branch ID: ${resB2.data.location_id})`);
        console.log(`   - Repayment Synced: ${resPay?.data?.receipt_no} (Paid: ₹${resPay?.data?.total_paid})`);
      } else {
        console.error('✗ 2. One or more transactions failed to sync cleanly:', results);
        failures++;
      }
    } else {
      console.error('✗ 2. /api/sync/outbox failed:', syncRes.raw);
      failures++;
    }
  } catch (err) {
    console.error('✗ 2. Error during sync execution:', err.message);
    failures++;
  }

  // 3. Test Idempotency / Deduplication (Simulating duplicate outbox flush)
  try {
    const reSyncRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/sync/outbox',
      method: 'POST',
      headers: authHeaders
    }, { items: outboxBatch });

    if (reSyncRes.statusCode === 200 && reSyncRes.body?.success) {
      const results = reSyncRes.body.results || [];
      const duplicates = results.filter(r => r.status === 'duplicate');
      if (duplicates.length === outboxBatch.length) {
        console.log(`✓ 3. Server Idempotency verified: 100% of duplicate clientTxnIds recognized and deduplicated (${duplicates.length}/${outboxBatch.length})`);
      } else {
        console.error('✗ 3. Expected all duplicates to be detected, got:', results);
        failures++;
      }
    } else {
      console.error('✗ 3. Idempotency test failed:', reSyncRes.raw);
      failures++;
    }
  } catch (err) {
    console.error('✗ 3. Idempotency error:', err.message);
    failures++;
  }

  // 4. Verify Consolidated vs Single Branch Queries
  try {
    const allPledgesRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/pledges',
      method: 'GET',
      headers: authHeaders
    });

    if (allPledgesRes.statusCode === 200 && Array.isArray(allPledgesRes.body)) {
      const list = allPledgesRes.body;
      const hasB1 = list.some(p => p.pledge_no === b1CreatedPacket);
      const hasB2 = list.some(p => p.pledge_no === b2CreatedPacket);
      if (hasB1 && hasB2) {
        console.log(`✓ 4. Consolidated View: Owner/Admin sees both Branch 1 (${b1CreatedPacket}) and Branch 2 (${b2CreatedPacket}) without collisions`);
      } else {
        console.error('✗ 4. Missing synced packets in consolidated pledges list');
        failures++;
      }
    }
  } catch (err) {
    console.error('✗ 4. Consolidated query error:', err.message);
    failures++;
  }

  // 5. Verify /api/sync/status
  try {
    const statusRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/sync/status',
      method: 'GET',
      headers: authHeaders
    });

    if (statusRes.statusCode === 200 && statusRes.body?.status === 'online') {
      console.log(`✓ 5. /api/sync/status verified: Status: ${statusRes.body.status}, Total Synced Txns: ${statusRes.body.totalSyncedTransactions}`);
    } else {
      console.error('✗ 5. /api/sync/status failed:', statusRes.raw);
      failures++;
    }
  } catch (err) {
    console.error('✗ 5. Status API error:', err.message);
    failures++;
  }

  console.log('\n======================================================');
  if (failures === 0) {
    console.log('>>> HYBRID OFFLINE + ONLINE SYNC AUDIT: 100% PASSED (0 FAILURES) <<<');
  } else {
    console.error(`>>> HYBRID OFFLINE + ONLINE SYNC AUDIT: ${failures} FAILURE(S) <<<`);
    process.exit(1);
  }
  console.log('======================================================\n');
}

run();
