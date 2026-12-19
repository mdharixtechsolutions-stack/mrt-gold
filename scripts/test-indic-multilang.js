// scripts/test-indic-multilang.js
import http from 'http';
import fs from 'fs';
import path from 'path';
import {
  SUPPORTED_LANGUAGES,
  transliterateWordOffline,
  getTransliterationSuggestions,
  transliterateTextOffline
} from '../src/utils/indicTransliteration.js';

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
  console.log('--- Testing Pledge360 Multi-Language Typing Support ---');

  // 1. Strict File Check (.js and .jsx only, ZERO .ts or .tsx)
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
  console.log('✓ PASS: Zero .ts / .tsx files found across workspace.');

  // 2. Test Supported Languages Configuration
  console.log('\n2. Verifying Supported Languages...');
  const codes = SUPPORTED_LANGUAGES.map(l => l.code);
  const expected = ['en', 'ta', 'te', 'ml', 'kn', 'hi'];
  for (const exp of expected) {
    if (!codes.includes(exp)) {
      throw new Error(`Missing expected language code: ${exp}`);
    }
  }
  console.log('✓ PASS: All 6 languages supported:', SUPPORTED_LANGUAGES.map(l => `${l.native} (${l.code})`).join(', '));

  // 3. Test Offline Phonetic Transliteration Engine Across All 5 Indic Languages
  console.log('\n3. Testing Phonetic Transliteration Engine Across Scripts...');

  // Tamil (ta)
  const taTests = [
    { input: 'thangam', expected: 'தங்கம்' },
    { input: 'selvam', expected: 'செல்வம்' },
    { input: 'valaiyal', expected: 'வளையல்' },
    { input: 'vaddi', expected: 'வட்டி' }
  ];
  for (const t of taTests) {
    const res = transliterateWordOffline(t.input, 'ta');
    if (res !== t.expected) {
      throw new Error(`Tamil transliteration failed for "${t.input}": got "${res}", expected "${t.expected}"`);
    }
  }
  console.log('✓ PASS: Tamil (ta) phonetic transliterations verified.');

  // Telugu (te)
  const teTests = [
    { input: 'bangaram', expected: 'బంగారం' },
    { input: 'raju', expected: 'రాజు' },
    { input: 'gajulu', expected: 'గాజులు' }
  ];
  for (const t of teTests) {
    const res = transliterateWordOffline(t.input, 'te');
    if (res !== t.expected) {
      throw new Error(`Telugu transliteration failed for "${t.input}": got "${res}", expected "${t.expected}"`);
    }
  }
  console.log('✓ PASS: Telugu (te) phonetic transliterations verified.');

  // Malayalam (ml)
  const mlTests = [
    { input: 'swarnam', expected: 'സ്വർണ്ണം' },
    { input: 'mala', expected: 'മാല' },
    { input: 'kumar', expected: 'കുമാർ' }
  ];
  for (const t of mlTests) {
    const res = transliterateWordOffline(t.input, 'ml');
    if (res !== t.expected) {
      throw new Error(`Malayalam transliteration failed for "${t.input}": got "${res}", expected "${t.expected}"`);
    }
  }
  console.log('✓ PASS: Malayalam (ml) phonetic transliterations verified.');

  // Kannada (kn)
  const knTests = [
    { input: 'chinna', expected: 'ಚಿನ್ನ' },
    { input: 'bale', expected: 'ಬಳೆ' },
    { input: 'baddi', expected: 'ಬಡ್ಡಿ' }
  ];
  for (const t of knTests) {
    const res = transliterateWordOffline(t.input, 'kn');
    if (res !== t.expected) {
      throw new Error(`Kannada transliteration failed for "${t.input}": got "${res}", expected "${t.expected}"`);
    }
  }
  console.log('✓ PASS: Kannada (kn) phonetic transliterations verified.');

  // Hindi (hi)
  const hiTests = [
    { input: 'sona', expected: 'सोना' },
    { input: 'kangan', expected: 'कंगन' },
    { input: 'ramesh', expected: 'रमेश' },
    { input: 'byaaj', expected: 'ब्याज' }
  ];
  for (const t of hiTests) {
    const res = transliterateWordOffline(t.input, 'hi');
    if (res !== t.expected) {
      throw new Error(`Hindi transliteration failed for "${t.input}": got "${res}", expected "${t.expected}"`);
    }
  }
  console.log('✓ PASS: Hindi (hi) phonetic transliterations verified.');

  // 4. Test Candidate Suggestions
  console.log('\n4. Testing Candidate Suggestions Engine...');
  const sug = await getTransliterationSuggestions('thangam', 'ta');
  if (!sug.includes('தங்கம்')) {
    throw new Error(`Suggestions missing expected word: ${JSON.stringify(sug)}`);
  }
  console.log('✓ PASS: Suggestions returned successfully:', sug);

  // 5. Test Full Sentence / Phrase Transliteration
  console.log('\n5. Testing Full Phrase Transliteration...');
  const phrase = transliterateTextOffline('thangam valaiyal 22K', 'ta');
  console.log(`Transliterated phrase: "${phrase}"`);
  if (!phrase.includes('தங்கம்') || !phrase.includes('வளையல்')) {
    throw new Error(`Phrase transliteration failed: ${phrase}`);
  }
  console.log('✓ PASS: Sentence-level multi-word transliteration verified.');

  // 6. Test Backend UTF-8 Persistence
  console.log('\n6. Testing Backend UTF-8 Multi-Language Customer & Pledge Persistence...');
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
  const token = loginRes.body.token;

  // Create customer with Tamil Name & Address
  const tamilCustomer = {
    full_name: 'எஸ். முருகன் (S. Murugan)',
    relative_relation: 'S/O',
    relative_name: 'சுப்பிரமணியன் (Subramanian)',
    phone: '9840998877',
    aadhaar_number: '9876 5432 1098',
    pan_number: 'ABCDE9876F',
    address: 'எண் 45, பாரதி நகர், 2வது தெரு',
    city: 'சென்னை',
    notes: 'விவசாய அடகு வாடிக்கையாளர்'
  };

  const createCustRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/customers',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }
  }, tamilCustomer);

  if (createCustRes.status !== 201 || !createCustRes.body.id) {
    throw new Error(`Customer creation failed: ${JSON.stringify(createCustRes.body)}`);
  }
  const createdCust = createCustRes.body;
  if (!createdCust.full_name.includes('முருகன்') || !createdCust.city.includes('சென்னை')) {
    throw new Error(`UTF-8 corrupted in customer: ${JSON.stringify(createdCust)}`);
  }
  console.log(`✓ PASS: Created Customer #${createdCust.id} with UTF-8 Tamil name: "${createdCust.full_name}"`);

  // Search customer using Tamil characters
  const searchCustRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: `/api/customers?search=${encodeURIComponent('முருகன்')}`,
    method: 'GET',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  if (searchCustRes.status !== 200 || !searchCustRes.body.some(c => c.id === createdCust.id)) {
    throw new Error(`Customer search by Tamil characters failed`);
  }
  console.log('✓ PASS: Search customer by Tamil Unicode query succeeded.');

  // Create pledge with Indic jewel description
  const pledgeData = {
    customer_id: createdCust.id,
    scheme_id: 1,
    location_id: 1,
    company_id: 1,
    loan_amount: 35000,
    gross_weight: 16.5,
    net_weight: 16.0,
    purity_karat: '22K (916)',
    items: [
      {
        item_type: 'Bangle',
        item_description: '22K பாரம்பரிய தங்க வளையல் (22K Traditional Gold Bangle)',
        quantity: 2,
        gross_weight: 16.5,
        stone_weight: 0.5,
        net_weight: 16.0,
        purity: '22K (916)'
      }
    ],
    notes: 'வாடிக்கையாளர் அவசர கடன் தேவை'
  };

  const createPledgeRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/pledges',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }
  }, pledgeData);

  if (createPledgeRes.status !== 201 || !createPledgeRes.body.pledge) {
    throw new Error(`Pledge creation failed: ${JSON.stringify(createPledgeRes.body)}`);
  }
  const createdPledge = createPledgeRes.body.pledge;
  const savedItemDesc = createdPledge.items?.[0]?.item_description || '';
  if (!savedItemDesc.includes('தங்க வளையல்')) {
    throw new Error(`Item description UTF-8 failed: ${savedItemDesc}`);
  }
  console.log(`✓ PASS: Pledged Loan #${createdPledge.pledge_no} with Indic Item Description: "${savedItemDesc}"`);

  console.log('\n=============================================================');
  console.log('ALL MULTI-LANGUAGE TYPING & PERSISTENCE VERIFICATIONS PASSED!');
  console.log('=============================================================');
}

runTests().catch((err) => {
  console.error('\n❌ Verification Failed:', err);
  process.exit(1);
});
