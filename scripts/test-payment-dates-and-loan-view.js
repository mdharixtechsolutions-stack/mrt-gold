import assert from 'node:assert';
import fs from 'node:fs';

const BASE_URL = 'http://localhost:3000/api';

async function runTests() {
  console.log('=== PLEDGE360 PAYMENT DATES & LOAN VIEW TEST SUITE ===\n');

  // 1. Authenticate as super admin
  console.log('1. Authenticating as admin...');
  const loginRes = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'password123' })
  });
  assert.strictEqual(loginRes.status, 200, `Login failed with ${loginRes.status}`);
  const { token } = await loginRes.json();
  const authHeaders = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };
  console.log('   ✓ Admin authenticated successfully.');

  // 2. Fetch existing pledges
  console.log('\n2. Fetching pledges for calculation tests...');
  const pledgesRes = await fetch(`${BASE_URL}/pledges`, { headers: authHeaders });
  const pledges = await pledgesRes.json();
  assert.ok(Array.isArray(pledges) && pledges.length > 0, 'At least one pledge should exist');
  const targetPledge = pledges.find(p => p.status === 'active') || pledges[0];
  console.log(`   ✓ Selected Pledge #${targetPledge.id}: ${targetPledge.pledge_no} (Loan Date: ${targetPledge.loan_date || targetPledge.disbursement_date})`);

  // 3. Test dynamic calculate quote with custom payment_date (as_of_date)
  console.log('\n3. Testing dynamic interest & total days calculation as payment_date changes...');
  const loanDate = targetPledge.loan_date || targetPledge.disbursement_date;
  const dLoan = new Date(loanDate);

  // Date A: Same day as loan date
  const dateA = loanDate;
  const quoteARes = await fetch(`${BASE_URL}/repayments/calculate`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ pledge_id: targetPledge.id, payment_date: dateA })
  });
  assert.strictEqual(quoteARes.status, 200);
  const quoteA = await quoteARes.json();
  console.log(`   ✓ Quote for Date A (${dateA}): Total Days = ${quoteA.total_days}, Calculated Interest = ₹${quoteA.calculated_interest}`);
  assert.strictEqual(quoteA.total_days, 0, 'Same day should have 0 days elapsed');
  assert.ok(quoteA.loan_date, 'Quote should include loan_date');
  assert.ok(quoteA.current_date, 'Quote should include current_date');
  assert.strictEqual(quoteA.payment_date, dateA, 'Quote should echo payment_date');

  // Date B: 90 days after loan date
  const d90 = new Date(dLoan);
  d90.setDate(d90.getDate() + 90);
  const dateB = d90.toISOString().split('T')[0];
  const quoteBRes = await fetch(`${BASE_URL}/repayments/calculate`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ pledge_id: targetPledge.id, payment_date: dateB })
  });
  assert.strictEqual(quoteBRes.status, 200);
  const quoteB = await quoteBRes.json();
  console.log(`   ✓ Quote for Date B (${dateB}): Total Days = ${quoteB.total_days}, Calculated Interest = ₹${quoteB.calculated_interest}`);
  assert.strictEqual(quoteB.total_days, 90, 'Should accurately calculate 90 days');
  assert.ok(Number(quoteB.calculated_interest) > 0, 'Interest should be accrued for 90 days (beyond past payments)');

  // 4. Test payment collection with custom payment_date
  console.log('\n4. Testing payment collection with custom payment_date...');
  const paymentPayload = {
    pledge_id: targetPledge.id,
    payment_date: dateB,
    payment_type: 'interest_only',
    interest_paid: Number(quoteB.calculated_interest),
    principal_paid: 0,
    payment_mode: 'cash',
    remarks: 'Test interest collection with explicit payment date'
  };
  const repayRes = await fetch(`${BASE_URL}/repayments`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify(paymentPayload)
  });
  assert.ok(repayRes.status === 200 || repayRes.status === 201, `Repayment failed: ${repayRes.status}`);
  const repayData = await repayRes.json();
  assert.ok(repayData.receipt, 'Receipt object returned');
  assert.strictEqual(repayData.receipt.payment_date, dateB, `Receipt should record payment_date ${dateB}`);
  console.log(`   ✓ Payment recorded successfully! Receipt: ${repayData.receipt.receipt_no}, Payment Date: ${repayData.receipt.payment_date}`);

  // 5. Verify voucher entry has the exact payment_date
  console.log('\n5. Verifying accounts voucher ledger reflects the payment_date...');
  const accountsRes = await fetch(`${BASE_URL}/accounts`, { headers: authHeaders });
  if (accountsRes.status === 200) {
    const accountsData = await accountsRes.json();
    const vouchers = accountsData.vouchers || [];
    const matchedVch = vouchers.find(v => v.ref_no && v.ref_no.includes(targetPledge.pledge_no));
    if (matchedVch) {
      assert.strictEqual(matchedVch.date, dateB, `Voucher date should match ${dateB}`);
      console.log(`   ✓ Accounts voucher date verified: ${matchedVch.voucher_no} on ${matchedVch.date}`);
    }
  }

  // 6. Verify Loan Entry completion does NOT directly open Full Loan View
  console.log('\n6. Verifying App.jsx handleSavePledge redirects to List View...');
  const appCode = fs.readFileSync('src/App.jsx', 'utf8');
  assert.ok(!appCode.includes('setTicketModalPledge(res.pledge);'), 'handleSavePledge must NOT directly set ticketModalPledge');
  assert.ok(appCode.includes('setTicketModalPledge(null);'), 'handleSavePledge should explicitly ensure ticket modal is null');
  console.log('   ✓ handleSavePledge does not open Full Loan View directly; sets ticketModalPledge to null.');

  // 7. Verify RowActionsMenu in PledgeList has "Full View"
  console.log('\n7. Verifying PledgeList.jsx RowActionsMenu has Full View label...');
  const listCode = fs.readFileSync('src/components/PledgeList.jsx', 'utf8');
  assert.ok(listCode.includes('viewLabel="Full View"'), 'PledgeList should pass viewLabel="Full View" to RowActionsMenu');
  console.log('   ✓ PledgeList.jsx has explicit viewLabel="Full View" on row action menu.');

  // 8. Verify removal of duplicate action buttons in PawnTicketModal.jsx
  console.log('\n8. Verifying removal of duplicate buttons in PawnTicketModal.jsx...');
  const ticketCode = fs.readFileSync('src/components/PawnTicketModal.jsx', 'utf8');
  assert.ok(!ticketCode.includes("handleSwitchAndPrint('pledge_print')"), 'Duplicate Pledge Print button should be removed from overview');
  assert.ok(!ticketCode.includes("handleSwitchAndPrint('interest_notice')"), 'Duplicate Interest Notice button should be removed from overview');
  assert.ok(!ticketCode.includes("handleSwitchAndPrint('auction_notice')"), 'Duplicate Auction Notice button should be removed from overview');
  assert.ok(!ticketCode.includes('Voice Call & Reminder'), 'Duplicate Voice Call & Reminder button should be removed from overview');
  console.log('   ✓ Duplicate buttons (Pledge Print, Interest Notice, Auction Notice, Voice Call) cleanly removed.');

  console.log('\n=== ALL TESTS PASSED SUCCESSFULLY! ===');
}

runTests().catch(err => {
  console.error('\n❌ TEST FAILURE:', err);
  process.exit(1);
});
