import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3000';

async function testAllNavigation() {
  console.log('--- Testing All Sidebar Routes and Module Endpoints ---');

  // 1. Authenticate as admin
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin', password: 'password123', branch_id: 1 })
  });
  const { token, user } = await loginRes.json();
  if (!token) throw new Error('Login failed');
  console.log(`[PASS] Authenticated as ${user.full_name} (${user.role})`);

  const headers = { Authorization: `Bearer ${token}` };

  const endpoints = [
    { name: 'Dashboard Stats', url: '/api/stats' },
    { name: 'Masters - Branch Master (/branches)', url: '/api/masters/branches' },
    { name: 'Masters - Branch Master (/locations)', url: '/api/masters/locations' },
    { name: 'Masters - Locations Master (/geo-locations)', url: '/api/masters/geo-locations' },
    { name: 'Masters - Scheme Master (/schemes)', url: '/api/masters/schemes' },
    { name: 'Masters - Associate Master (/associates)', url: '/api/masters/associates' },
    { name: 'Masters - Jewel Master (/jewels)', url: '/api/masters/jewels' },
    { name: 'Customer Directory', url: '/api/customers' },
    { name: 'Pledges (Active / Action List / Pending)', url: '/api/pledges' },
    { name: 'Repledge Refinance Directory', url: '/api/repledges' },
    { name: 'Billing / Repayments Bills', url: '/api/repayments/bills' },
    { name: 'Reports - Daily Collection', url: '/api/repayments?company_id=all' },
    { name: 'Accounts - Day Book & Ledgers', url: '/api/accounts?company_id=all' },
    { name: 'Staff Management Directory', url: '/api/staff' },
    { name: 'Settings - Company Profiles', url: '/api/settings/companies' },
    { name: 'Settings - System Settings', url: '/api/settings' },
    { name: 'Gold Rates Live', url: '/api/pledges/gold-rates' }
  ];

  let failures = 0;
  for (const ep of endpoints) {
    try {
      const res = await fetch(`${BASE_URL}${ep.url}`, { headers });
      if (res.ok) {
        const data = await res.json();
        const count = Array.isArray(data) ? data.length : typeof data === 'object' ? Object.keys(data).length : 'OK';
        console.log(`[PASS] ${ep.name}: HTTP ${res.status} (Count/Keys: ${count})`);
      } else {
        console.error(`[FAIL] ${ep.name}: HTTP ${res.status}`);
        failures++;
      }
    } catch (err) {
      console.error(`[FAIL] ${ep.name} error:`, err.message);
      failures++;
    }
  }

  if (failures === 0) {
    console.log('\n>>> ALL 17 SIDEBAR ENDPOINTS AND SCREENS VERIFIED SUCCESSFULLY! <<<');
    process.exit(0);
  } else {
    console.error(`\n>>> FAILED WITH ${failures} ERRORS <<<`);
    process.exit(1);
  }
}

testAllNavigation().catch(err => {
  console.error(err);
  process.exit(1);
});
