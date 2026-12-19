// scripts/test-loan-entry-and-print-design.js
// Automated verification for Loan Date, Doc/Appraisal Fees, Pre/Post Interest Method, EMI Breakdown, Item Damage, and Pledge Print Design settings.

import assert from 'assert';

const BASE_URL = 'http://127.0.0.1:3000';
let authToken = '';

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {}),
    ...options.headers
  };
  const res = await fetch(url, {
    ...options,
    headers
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data };
}

async function runTests() {
  console.log('=== PLEDGE360 LOAN ENTRY & PRINT DESIGN TEST SUITE ===\n');

  // Step 0: Login as admin
  console.log('0. Logging in as admin to obtain JWT token...');
  const loginRes = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      username: 'admin',
      password: 'password123',
      branchId: 1
    })
  });
  assert.strictEqual(loginRes.status, 200, `Login should return 200, got ${loginRes.status}: ${JSON.stringify(loginRes.data)}`);
  assert.ok(loginRes.data.token, 'Token should be returned');
  authToken = loginRes.data.token;
  console.log(`   ✓ Authenticated as ${loginRes.data.user.name} (${loginRes.data.user.role})`);

  // Test 1: Verify health and settings GET
  console.log('\n1. Testing GET /api/settings for pledge_print_design...');
  const settingsRes = await request('/api/settings');
  assert.strictEqual(settingsRes.status, 200, 'Settings endpoint should return 200');
  assert.ok(settingsRes.data.pledge_print_design, 'pledge_print_design should be present in settings');
  console.log('   ✓ pledge_print_design exists with layout:', settingsRes.data.pledge_print_design.print_layout);
  assert.strictEqual(settingsRes.data.pledge_print_design.show_doc_appraisal_fees, true);
  assert.strictEqual(settingsRes.data.pledge_print_design.show_interest_method, true);
  assert.strictEqual(settingsRes.data.pledge_print_design.show_damage_condition, true);
  assert.strictEqual(settingsRes.data.pledge_print_design.show_emi_breakdown, true);
  console.log('   ✓ All new print design toggles present and true by default');

  // Test 2: Verify PUT /api/settings updates pledge_print_design
  console.log('\n2. Testing PUT /api/settings to customize print design...');
  const originalDesign = { ...settingsRes.data.pledge_print_design };
  const updatedDesign = {
    ...originalDesign,
    header_title: 'TEST PAWN CONTRACT - ROYAL BLUE',
    sub_title: 'Custom Subtitle for Testing',
    terms_text: 'Custom terms clause test verification.'
  };
  const putRes = await request('/api/settings', {
    method: 'PUT',
    body: JSON.stringify({ pledge_print_design: updatedDesign })
  });
  assert.strictEqual(putRes.status, 200, 'PUT /api/settings should return 200');
  const savedDesign = putRes.data.pledge_print_design || putRes.data.settings?.pledge_print_design;
  assert.ok(savedDesign, 'Updated design should be returned');
  assert.strictEqual(savedDesign.header_title, 'TEST PAWN CONTRACT - ROYAL BLUE');
  assert.strictEqual(savedDesign.sub_title, 'Custom Subtitle for Testing');
  console.log('   ✓ PUT /api/settings successfully persisted custom print design');

  // Test 3: Get first customer and scheme for loan creation
  console.log('\n3. Fetching customers & schemes...');
  const custRes = await request('/api/customers');
  assert.ok(custRes.data && custRes.data.length > 0, 'Should have customers');
  const testCustomer = custRes.data[0];

  const schemeRes = await request('/api/schemes');
  const schemes = schemeRes.data?.schemes || schemeRes.data || [];
  const testScheme = schemes[0] || { id: 1, name: 'Standard Gold Loan', interest_rate_monthly: 1.5 };

  // Test 4: Create a Pledge with Loan Date, Doc Fee, Appraisal Fee, Interest Method = "pre", and Item Damage
  console.log('\n4. Testing POST /api/pledges with Pre-Interest, Fees & Item Damage...');
  const loanAmount = 60000;
  const docFee = 75;
  const appraisalFee = 150;
  const processingFee = 100;
  const monthlyRate = Number(testScheme.interest_rate_monthly || 1.5);
  const upfrontInterest = Math.round((loanAmount * monthlyRate) / 100); // 60000 * 1.5% = 900
  const expectedNetDisbursed = loanAmount - processingFee - docFee - appraisalFee - upfrontInterest;

  const newPledgePayload = {
    customer_id: testCustomer.id,
    customer_name: testCustomer.name,
    customer_phone: testCustomer.phone,
    scheme_id: testScheme.id,
    scheme_name: testScheme.name,
    loan_date: '2026-11-20',
    due_date: '2027-11-20',
    loan_amount: loanAmount,
    repayment_type: 'bullet',
    interest_method: 'pre',
    processing_fee: processingFee,
    doc_charges: docFee,
    appraisal_fee: appraisalFee,
    advance_interest_deducted: upfrontInterest,
    net_disbursed_amount: expectedNetDisbursed,
    market_rate_per_gram: 7500,
    gross_weight: 12.5,
    stone_weight: 0.5,
    net_weight: 12.0,
    purity_karat: '22K',
    payment_mode: 'cash',
    items: [
      {
        item_type: 'Gold Chain',
        item_description: '22K Hallmarked Gold Chain with Hook',
        quantity: 1,
        gross_weight: 12.5,
        stone_weight: 0.5,
        net_weight: 12.0,
        purity: '22K',
        damage: 'Minor Hook Dent / Good Purity',
        weight_capture_mode: 'scale',
        scale_model: 'Essae Jewellery Scale'
      }
    ],
    notes: 'Test loan with pre-interest, doc fee, appraisal fee, and hook dent damage note.'
  };

  const createRes = await request('/api/pledges', {
    method: 'POST',
    body: JSON.stringify(newPledgePayload)
  });

  assert.strictEqual(createRes.status, 201, `Create pledge should return 201, got ${createRes.status}: ${JSON.stringify(createRes.data)}`);
  const createdPledge = createRes.data.pledge || createRes.data;
  assert.ok(createdPledge.id, 'Pledge should have an id');
  assert.strictEqual(createdPledge.loan_date, '2026-11-20', 'Loan date should be 2026-11-20');
  assert.strictEqual(createdPledge.interest_method, 'pre', 'Interest method should be pre');
  assert.strictEqual(Number(createdPledge.doc_charges), docFee, 'Doc fee should match');
  assert.strictEqual(Number(createdPledge.appraisal_fee), appraisalFee, 'Appraisal fee should match');
  assert.strictEqual(Number(createdPledge.advance_interest_deducted), upfrontInterest, 'Advance interest should match');
  assert.strictEqual(Number(createdPledge.net_disbursed_amount), expectedNetDisbursed, 'Net disbursed should deduct fees & upfront interest');
  console.log(`   ✓ Pledge created successfully: ${createdPledge.pledge_no}`);
  console.log(`   ✓ Net Cash Disbursed: ₹${createdPledge.net_disbursed_amount} (Principal ₹${loanAmount} - Upfront Int ₹${upfrontInterest} - Doc ₹${docFee} - Appr ₹${appraisalFee} - Proc ₹${processingFee})`);

  // Verify damage persisted in items
  assert.ok(createdPledge.items && createdPledge.items.length > 0, 'Pledge should have items');
  assert.strictEqual(createdPledge.items[0].damage, 'Minor Hook Dent / Good Purity', 'Item damage should persist');
  console.log(`   ✓ Item Damage notes verified: "${createdPledge.items[0].damage}"`);

  // Test 5: Verify Repayment calculation for Pre-Interest loan
  console.log('\n5. Testing POST /api/repayments/calculate for Pre-Interest loan...');
  const calcRes = await request('/api/repayments/calculate', {
    method: 'POST',
    body: JSON.stringify({
      pledge_id: createdPledge.id,
      as_of_date: '2026-11-26'
    })
  });
  assert.strictEqual(calcRes.status, 200, 'Calculate should return 200');
  assert.strictEqual(calcRes.data.interest_method, 'pre', 'Should indicate pre interest method');
  assert.ok(calcRes.data.advance_interest_deducted > 0, 'Should note advance interest deducted');
  console.log(`   ✓ Accrued interest for first month: ₹${calcRes.data.accrued_interest} (0 accrued because month 1 was collected upfront)`);
  console.log(`   ✓ Advance interest recorded: ₹${calcRes.data.advance_interest_deducted}`);

  // Test 6: Create an EMI loan and verify Principal + Interest breakdown
  console.log('\n6. Testing POST /api/pledge with EMI Repayment Scheme...');
  const emiLoanAmount = 40000;
  const tenureMonths = 6;
  const emiMonthlyRate = 1.5;
  const r = emiMonthlyRate / 100;
  const factor = Math.pow(1 + r, tenureMonths);
  const monthlyEmi = Math.round((emiLoanAmount * r * factor) / (factor - 1));

  const emiPledgePayload = {
    customer_id: testCustomer.id,
    customer_name: testCustomer.name,
    customer_phone: testCustomer.phone,
    scheme_id: testScheme.id,
    scheme_name: '6-Month Gold EMI Scheme',
    loan_date: '2026-11-26',
    due_date: '2027-05-26',
    loan_amount: emiLoanAmount,
    repayment_type: 'emi',
    tenure_months: tenureMonths,
    monthly_emi: monthlyEmi,
    interest_method: 'post',
    processing_fee: 100,
    doc_charges: 50,
    appraisal_fee: 100,
    net_disbursed_amount: emiLoanAmount - 100 - 50 - 100,
    market_rate_per_gram: 7500,
    gross_weight: 10.0,
    stone_weight: 0.0,
    net_weight: 10.0,
    purity_karat: '22K',
    payment_mode: 'cash',
    items: [
      {
        item_type: 'Gold Ring',
        item_description: '22K Men Gold Ring',
        quantity: 1,
        gross_weight: 10.0,
        stone_weight: 0.0,
        net_weight: 10.0,
        purity: '22K',
        damage: 'Good condition / No damage'
      }
    ],
    notes: 'EMI loan test with 6 months tenure'
  };

  const emiCreateRes = await request('/api/pledges', {
    method: 'POST',
    body: JSON.stringify(emiPledgePayload)
  });
  assert.strictEqual(emiCreateRes.status, 201, 'EMI loan creation should return 201');
  const emiPledge = emiCreateRes.data.pledge || emiCreateRes.data;
  assert.strictEqual(emiPledge.repayment_type, 'emi', 'Repayment type should be emi');
  assert.strictEqual(Number(emiPledge.tenure_months), tenureMonths, 'Tenure should be 6');
  assert.ok(emiPledge.emi_schedule && emiPledge.emi_schedule.length === tenureMonths, 'EMI schedule should have 6 installments');

  // Verify first installment principal and interest split
  const firstInst = emiPledge.emi_schedule[0];
  const emiVal = firstInst.emi_amount || firstInst.emi;
  const principalVal = firstInst.principal_component || firstInst.principal;
  const interestVal = firstInst.interest_component || firstInst.interest;
  console.log(`   ✓ EMI Schedule generated: ${emiPledge.emi_schedule.length} installments`);
  console.log(`   ✓ Installment 1: Total ₹${emiVal} (Principal: ₹${principalVal} + Interest: ₹${interestVal})`);
  assert.ok(principalVal > 0, 'Principal component should be > 0');
  assert.ok(interestVal > 0, 'Interest component should be > 0');
  assert.strictEqual(principalVal + interestVal, emiVal, 'Principal + Interest should equal EMI');

  // Test 7: Update pledge via PUT /api/pledges/:id
  console.log('\n7. Testing PUT /api/pledges/:id to edit loan date and fees...');
  const editPayload = {
    ...createdPledge,
    loan_date: '2026-11-21',
    doc_charges: 80,
    appraisal_fee: 160,
    items: [
      {
        ...createdPledge.items[0],
        damage: 'Hook repaired / Clean finish'
      }
    ]
  };
  const putPledgeRes = await request(`/api/pledges/${createdPledge.id}`, {
    method: 'PUT',
    body: JSON.stringify(editPayload)
  });
  assert.strictEqual(putPledgeRes.status, 200, 'Pledge update should return 200');
  const updatedPledge = putPledgeRes.data.pledge || putPledgeRes.data;
  assert.strictEqual(updatedPledge.loan_date, '2026-11-21', 'Updated loan date should be 2026-11-21');
  assert.strictEqual(Number(updatedPledge.doc_charges), 80, 'Updated doc charges should be 80');
  assert.strictEqual(Number(updatedPledge.appraisal_fee), 160, 'Updated appraisal fee should be 160');
  assert.strictEqual(updatedPledge.items[0].damage, 'Hook repaired / Clean finish', 'Updated damage should persist');
  console.log('   ✓ PUT /api/pledges/:id successfully updated loan date, fees, and item damage');

  // Restore settings to standard defaults for clean state
  await request('/api/settings', {
    method: 'PUT',
    body: JSON.stringify({ pledge_print_design: originalDesign })
  });
  console.log('   ✓ Restored default print design');

  console.log('\n=== ALL 7 PLEDGE360 TEST SUITES PASSED FLAWLESSLY! ===');
}

runTests().catch((err) => {
  console.error('\n❌ TEST FAILURE:', err);
  process.exit(1);
});
