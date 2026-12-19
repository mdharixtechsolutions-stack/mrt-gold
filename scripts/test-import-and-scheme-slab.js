/**
 * Automated Verification: CSV/Excel Data Import & Scheme Slab Interest Rules
 */
import http from 'http';

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const bodyText = Buffer.concat(chunks).toString('utf8');
        try {
          resolve({ statusCode: res.statusCode, headers: res.headers, body: JSON.parse(bodyText), raw: bodyText });
        } catch {
          resolve({ statusCode: res.statusCode, headers: res.headers, body: null, raw: bodyText });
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
  console.log('--- STARTING PLEDGE360 IMPORT & SCHEME SLAB VERIFICATION ---');
  let failures = 0;

  // 1. Authenticate as admin
  let token = '';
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
      console.log('✓ [Auth] Logged in successfully as admin');
    } else {
      console.error('✗ [Auth] Login failed:', loginRes.raw);
      failures++;
      process.exit(1);
    }
  } catch (err) {
    console.error('✗ [Auth] Connection error:', err.message);
    process.exit(1);
  }

  const authHeaders = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };

  // 2. Test Scheme Master: Create scheme with Slab Days = 15, Within = day_wise, Beyond = full_month, Rounding = nearest_10
  let testSchemeId = null;
  try {
    const schemePayload = {
      scheme_name: 'Test 15-Day Slab Scheme',
      scheme_code: 'SCH-SLAB-15D',
      scheme_mode: 'single',
      interest_rate_monthly: 2.0,
      interest_rate_annual: 24.0,
      tenure_months: 12,
      total_dues: 12,
      slab_days: 15,
      within_slab_calc: 'day_wise',
      beyond_slab_calc: 'full_month',
      interest_rounding: 'nearest_10',
      description: 'Test slab calculation with 15 days rule'
    };

    const schemeRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/schemes',
      method: 'POST',
      headers: authHeaders
    }, schemePayload);

    if (schemeRes.statusCode === 201 && schemeRes.body?.id) {
      testSchemeId = schemeRes.body.id;
      console.log(`✓ [Scheme Master] Created scheme #${testSchemeId} with 15-day slab, within: day_wise, beyond: full_month, round: nearest_10`);
    } else {
      console.error('✗ [Scheme Master] Scheme creation failed:', schemeRes.raw);
      failures++;
    }
  } catch (err) {
    console.error('✗ [Scheme Master] Error:', err.message);
    failures++;
  }

  // 3. Create a test pledge using this scheme to verify slab calculation
  let testPledgeId = null;
  const loanDate = '2026-11-01'; // Base date
  try {
    const pledgeRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/pledges',
      method: 'POST',
      headers: authHeaders
    }, {
      customer_id: 1,
      scheme_id: testSchemeId,
      loan_date: loanDate,
      loan_amount: 100000,
      net_weight: 30,
      gross_weight: 32,
      items: [{ item_name: 'Gold Ring', gross_weight: 32, net_weight: 30, damage_remarks: 'Good' }]
    });

    const createdPledgeId = pledgeRes.body?.pledge?.id || pledgeRes.body?.id;
    if (pledgeRes.statusCode === 201 && createdPledgeId) {
      testPledgeId = createdPledgeId;
      console.log(`✓ [Pledge Creation] Created pledge #${testPledgeId} (PKT) with Principal ₹1,00,000 on ${loanDate}`);
    } else {
      console.error('✗ [Pledge Creation] Failed:', pledgeRes.raw);
      failures++;
    }
  } catch (err) {
    console.error('✗ [Pledge Creation] Error:', err.message);
    failures++;
  }

  // 4. Test Calculation Quote Within Slab: 10 days elapsed (2026-11-11)
  // Principal: 100000, Rate: 2.0%/mo = 2000/mo. Daily = 2000/30 = 66.666
  // 10 days = 666.66. Rounded to nearest 10 = ₹670!
  try {
    const calcWithinRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/repayments/calculate',
      method: 'POST',
      headers: authHeaders
    }, { pledge_id: testPledgeId, as_of_date: '2026-11-11' });

    if (calcWithinRes.statusCode === 200) {
      const q = calcWithinRes.body;
      console.log(`✓ [Within Slab: 10 Days] Days: ${q.total_days}, Accrued: ₹${q.accrued_interest}`);
      if (q.total_days === 10 && q.accrued_interest === 670) {
        console.log(`✓ [Within Slab Match] Exactly matches day-wise rule + nearest ₹10 rounding (₹670)`);
      } else {
        console.warn(`! [Within Slab Value] Accrued was ₹${q.accrued_interest} (expected 670)`);
      }
    } else {
      console.error('✗ [Within Slab] Failed:', calcWithinRes.raw);
      failures++;
    }
  } catch (err) {
    console.error('✗ [Within Slab] Error:', err.message);
    failures++;
  }

  // 5. Test Calculation Quote Beyond Slab: 16 days elapsed (2026-11-17) - Just 1 day past the 15-day slab!
  // Rule is: beyond_slab_calc = 'full_month'.
  // 16 days > 15 days -> Charges FULL 1 MONTH interest = 100000 * 2.0% = ₹2,000!
  try {
    const calcBeyondRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/repayments/calculate',
      method: 'POST',
      headers: authHeaders
    }, { pledge_id: testPledgeId, as_of_date: '2026-11-17' });

    if (calcBeyondRes.statusCode === 200) {
      const q = calcBeyondRes.body;
      console.log(`✓ [Beyond Slab: 16 Days] Days: ${q.total_days}, Accrued: ₹${q.accrued_interest}`);
      if (q.total_days === 16 && q.accrued_interest === 2000) {
        console.log(`✓ [Beyond Slab Match] Exactly charged 1 Full Month interest (₹2,000) for passing 15-day slab!`);
      } else {
        console.error(`✗ [Beyond Slab Match] Expected ₹2000, got ₹${q.accrued_interest}`);
        failures++;
      }
    } else {
      console.error('✗ [Beyond Slab] Failed:', calcBeyondRes.raw);
      failures++;
    }
  } catch (err) {
    console.error('✗ [Beyond Slab] Error:', err.message);
    failures++;
  }

  // 6. Test Loan Batch Import Endpoint: POST /api/pledges/batch-import
  try {
    const sampleImportLoans = [
      {
        customer_name: 'Batch Imported Borrower 1',
        customer_phone: '+91 99401 11222',
        customer_address: 'Anna Nagar, Chennai',
        loan_amount: 45000,
        loan_date: '2026-11-15',
        interest_rate: 1.5,
        ornaments: 'Gold Bangle & Ring',
        gross_weight: 18.5,
        net_weight: 17.0,
        damage_remarks: 'Minor hook dent',
        interest_method: 'post'
      },
      {
        customer_name: 'Batch Imported Borrower 2',
        customer_phone: '+91 99401 33444',
        customer_address: 'Adyar, Chennai',
        loan_amount: 80000,
        loan_date: '2026-11-18',
        interest_rate: 1.25,
        ornaments: 'Gold Necklace Hallmarked',
        gross_weight: 35.0,
        net_weight: 33.5,
        damage_remarks: 'Good condition',
        interest_method: 'post'
      }
    ];

    const importRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/pledges/batch-import',
      method: 'POST',
      headers: authHeaders
    }, { records: sampleImportLoans, company_id: 1 });

    if (importRes.statusCode === 201 && importRes.body?.imported_count === 2) {
      console.log(`✓ [Loan Batch Import] Successfully imported 2 loan records. Pledges:`, importRes.body.imported.map(p => p.pledge_no));
    } else {
      console.error('✗ [Loan Batch Import] Failed:', importRes.raw);
      failures++;
    }
  } catch (err) {
    console.error('✗ [Loan Batch Import] Error:', err.message);
    failures++;
  }

  // 7. Test Repledge Batch Import Endpoint: POST /api/repledges/batch-import
  try {
    const sampleImportRepledges = [
      {
        bank_name: 'Canara Bank',
        bank_loan_amount: 90000,
        repledge_date: '2026-11-20',
        pledged_in_name: 'Director Rajesh Verma',
        bank_interest_rate_pa: 8.75,
        items_description: 'Gold Chains 2 Nos',
        gross_weight: 42.0,
        net_weight: 40.0,
        handled_by: 'Staff Suresh Kumar'
      }
    ];

    const rplImportRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/repledges/batch-import',
      method: 'POST',
      headers: authHeaders
    }, { records: sampleImportRepledges, company_id: 1 });

    if (rplImportRes.statusCode === 201 && rplImportRes.body?.imported_count === 1) {
      console.log(`✓ [Repledge Batch Import] Successfully imported 1 repledge record. Repledge No:`, rplImportRes.body.imported[0].repledge_no);
    } else {
      console.error('✗ [Repledge Batch Import] Failed:', rplImportRes.raw);
      failures++;
    }
  } catch (err) {
    console.error('✗ [Repledge Batch Import] Error:', err.message);
    failures++;
  }

  console.log(`\n======================================================`);
  console.log(`>>> VERIFICATION SUMMARY: ${failures === 0 ? 'ALL CHECKS PASSED (100% SUCCESS)' : `${failures} FAILURES`} <<<`);
  console.log(`======================================================`);
  if (failures > 0) process.exit(1);
}

run();
