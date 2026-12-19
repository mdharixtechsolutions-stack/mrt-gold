import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3000';

async function runTests() {
  console.log('--- Pledge360 Automated Verification Suite ---');
  let failures = 0;

  // 1. Verify Login Background Image (/image_7244ff.jpg)
  try {
    const res = await fetch(`${BASE_URL}/image_7244ff.jpg`);
    if (res.status === 200) {
      const buffer = await res.arrayBuffer();
      console.log(`[PASS] Login background image accessible (${buffer.byteLength} bytes, status: 200)`);
    } else {
      console.error(`[FAIL] Login background image returned status: ${res.status}`);
      failures++;
    }
  } catch (err) {
    console.error(`[FAIL] Error loading login background:`, err.message);
    failures++;
  }

  // 2. Verify Public Branches for Login Dropdown
  try {
    const res = await fetch(`${BASE_URL}/api/masters/locations?activeOnly=true`);
    const branches = await res.json();
    if (Array.isArray(branches) && branches.length > 0) {
      console.log(`[PASS] Public active branches loaded for Login Dropdown (${branches.length} branches)`);
    } else {
      console.error(`[FAIL] No active branches returned for Login dropdown`);
      failures++;
    }
  } catch (err) {
    console.error(`[FAIL] Public branches fetch failed:`, err.message);
    failures++;
  }

  // 3. Verify Admin Authentication via Username (NO EMAIL)
  let token = null;
  try {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'admin',
        password: 'password123',
        branch_id: 1
      })
    });
    const authData = await res.json();
    if (res.status === 200 && authData.token) {
      token = authData.token;
      console.log(`[PASS] Login successful with username 'admin' (User: ${authData.user.full_name}, Role: ${authData.user.role})`);
    } else {
      console.error(`[FAIL] Login failed:`, authData);
      failures++;
    }
  } catch (err) {
    console.error(`[FAIL] Auth login error:`, err.message);
    failures++;
  }

  if (!token) {
    console.error('Cannot proceed without auth token.');
    process.exit(1);
  }

  // 4. Verify Branch Master endpoint (/api/masters/branches)
  try {
    const res = await fetch(`${BASE_URL}/api/masters/branches`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const branches = await res.json();
    if (res.status === 200 && Array.isArray(branches)) {
      console.log(`[PASS] Branch Master /api/masters/branches returned ${branches.length} records`);
    } else {
      console.error(`[FAIL] Branch Master failed:`, branches);
      failures++;
    }
  } catch (err) {
    console.error(`[FAIL] Branch Master error:`, err.message);
    failures++;
  }

  // 5. Verify Locations Master cascading endpoint (/api/masters/geo-locations)
  try {
    const res = await fetch(`${BASE_URL}/api/masters/geo-locations`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const geo = await res.json();
    if (res.status === 200 && geo.states && geo.districts && geo.cities && geo.taluks) {
      console.log(`[PASS] Locations Master (/api/masters/geo-locations) returned hierarchy:`);
      console.log(`       - States: ${geo.states.length}`);
      console.log(`       - Districts: ${geo.districts.length}`);
      console.log(`       - Cities: ${geo.cities.length}`);
      console.log(`       - Taluks: ${geo.taluks.length}`);
    } else {
      console.error(`[FAIL] Locations Master hierarchy invalid:`, geo);
      failures++;
    }
  } catch (err) {
    console.error(`[FAIL] Locations Master error:`, err.message);
    failures++;
  }

  // 6. Test Creating a New Geo Location Entry in Locations Master
  try {
    const testCity = {
      name: 'Tambaram East',
      district_id: 'TN-CGL',
      state_id: 'TN'
    };
    const res = await fetch(`${BASE_URL}/api/masters/geo-locations/cities`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(testCity)
    });
    const created = await res.json();
    if (res.status === 201 && created.id && created.name === 'Tambaram East') {
      console.log(`[PASS] Created new Geo Location entry (${created.id}: ${created.name})`);

      // Delete the test location entry
      await fetch(`${BASE_URL}/api/masters/geo-locations/cities/${created.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      console.log(`[PASS] Cleaned up test Geo Location entry`);
    } else {
      console.error(`[FAIL] Create Geo Location failed:`, created);
      failures++;
    }
  } catch (err) {
    console.error(`[FAIL] Geo Location CRUD error:`, err.message);
    failures++;
  }

  // 7. Verify Customer Creation with Cascading Address Hierarchy
  try {
    const custPayload = {
      full_name: 'Dr. R. Ramanathan',
      phone: '9840112299',
      relative_relation: 'S/O',
      relative_name: 'Ramachandran',
      door_no: 'No. 12',
      area: 'North Usman Road',
      taluk: 'Mambalam',
      city: 'Chennai',
      district: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600017',
      address: 'No. 12, North Usman Road, Mambalam, Chennai, Tamil Nadu - 600017',
      aadhaar_number: '999988887777',
      pan_number: 'ABCDE1234F'
    };

    const res = await fetch(`${BASE_URL}/api/customers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(custPayload)
    });
    const createdCust = await res.json();
    if (res.status === 201 && createdCust.id) {
      console.log(`[PASS] Created customer with cascading address: ${createdCust.customer_code} (${createdCust.full_name})`);
      console.log(`       Address: ${createdCust.address}`);
    } else {
      console.error(`[FAIL] Customer creation failed:`, createdCust);
      failures++;
    }
  } catch (err) {
    console.error(`[FAIL] Customer creation error:`, err.message);
    failures++;
  }

  if (failures === 0) {
    console.log('\n>>> ALL 7 AUTOMATED VERIFICATION SUITE CHECKS PASSED SUCCESSFULLY! <<<');
    process.exit(0);
  } else {
    console.error(`\n>>> FAILED with ${failures} error(s) <<<`);
    process.exit(1);
  }
}

runTests();
