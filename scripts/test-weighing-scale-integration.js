/**
 * Self-contained Automated Verification Script: Electronic Jewellery Weighing Scale Integration
 * 
 * Tests:
 * 1. Admin login & token acquisition (/api/auth/login)
 * 2. Scale router endpoints (/api/scale/live, /api/scale/simulate, /api/scale/tare)
 * 3. Settings persistence for weighing_scale config (/api/settings)
 * 4. Pledge creation with scale capture mode & audit metadata (/api/pledges)
 * 5. Loan retrieval and verification of scale audit details (/api/pledges/:id)
 * 6. Codebase audit for strictly .js and .jsx files (zero .ts / .tsx)
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { app } from '../backend/server.js';
import { initDb } from '../backend/db.js';

let server;
let serverPort;
let adminAuthToken = null;

function makeRequest(method, pathUrl, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const authToken = token !== null ? token : adminAuthToken;
    const options = {
      hostname: '127.0.0.1',
      port: serverPort,
      path: pathUrl,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', (err) => reject(err));

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function startTestServer() {
  await initDb();
  return new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      serverPort = server.address().port;
      resolve(serverPort);
    });
  });
}

async function runTests() {
  console.log('--- Starting Weighing Scale Integration Test Suite ---');
  let failures = 0;

  try {
    const port = await startTestServer();
    console.log(`[Test Server] In-process server listening on port ${port}`);
  } catch (err) {
    console.error('Failed to start test server:', err);
    process.exit(1);
  }

  // 1. Admin Login to acquire real JWT token
  try {
    const loginRes = await makeRequest('POST', '/api/auth/login', {
      username: 'admin@pledge360.com',
      password: 'password123'
    }, '');
    if (loginRes.status === 200 && loginRes.data && loginRes.data.token) {
      adminAuthToken = loginRes.data.token;
      console.log('✓ PASS: Admin authenticated successfully, JWT token acquired');
    } else {
      console.error('✗ FAIL: Admin authentication failed', loginRes);
      failures++;
    }
  } catch (err) {
    console.error('✗ FAIL: Login error', err.message);
    failures++;
  }

  // 2. Test Scale Live Endpoint
  try {
    const resLive = await makeRequest('GET', '/api/scale/live');
    if (resLive.status === 200 && resLive.data && resLive.data.status === 'ok') {
      console.log('✓ PASS: GET /api/scale/live returned live scale status:', {
        weight: resLive.data.weight,
        unit: resLive.data.unit,
        is_stable: resLive.data.is_stable,
        scale_model: resLive.data.scale_model
      });
    } else {
      console.error('✗ FAIL: GET /api/scale/live', resLive);
      failures++;
    }
  } catch (err) {
    console.error('✗ FAIL: GET /api/scale/live connection error', err.message);
    failures++;
  }

  // 3. Test Scale Simulation Endpoint
  try {
    const simPayload = {
      weight: 24.500,
      isStable: true,
      scaleModel: 'Citizen CT-3000 Precision Jewellery Scale'
    };
    const resSim = await makeRequest('POST', '/api/scale/simulate', simPayload);
    if (resSim.status === 200 && resSim.data?.reading?.weight === 24.500) {
      console.log('✓ PASS: POST /api/scale/simulate updated reading to 24.500g');
    } else {
      console.error('✗ FAIL: POST /api/scale/simulate', resSim);
      failures++;
    }

    // Verify GET /api/scale/live matches simulation
    const resVerify = await makeRequest('GET', '/api/scale/live');
    if (resVerify.data.weight === 24.500 && resVerify.data.is_stable === true) {
      console.log('✓ PASS: GET /api/scale/live reflects simulated weight (24.500g) & stability');
    } else {
      console.error('✗ FAIL: GET /api/scale/live mismatch after simulation', resVerify.data);
      failures++;
    }
  } catch (err) {
    console.error('✗ FAIL: Scale simulation error', err.message);
    failures++;
  }

  // 4. Test Scale Tare Endpoint
  try {
    const resTare = await makeRequest('POST', '/api/scale/tare', { tareOffset: 0.150 });
    if (resTare.status === 200 && resTare.data?.reading?.weight === 0) {
      console.log('✓ PASS: POST /api/scale/tare zeroed the net reading successfully');
    } else {
      console.error('✗ FAIL: POST /api/scale/tare', resTare);
      failures++;
    }
  } catch (err) {
    console.error('✗ FAIL: Scale tare error', err.message);
    failures++;
  }

  // 5. Test Settings Persistence for Weighing Scale
  try {
    const settingsUpdate = {
      weighing_scale: {
        enabled: true,
        connection_type: 'serial',
        baud_rate: 9600,
        data_bits: 8,
        stop_bits: 1,
        parity: 'none',
        bridge_url: 'http://127.0.0.1:8989/scale',
        model_name: 'Citizen CT-3000 Precision Scale',
        tare_deduction_grams: 0,
        auto_capture_stability_ms: 600,
        allow_manual_override: true
      }
    };
    const resSettingsPut = await makeRequest('PUT', '/api/settings', settingsUpdate);
    if (resSettingsPut.status === 200 && resSettingsPut.data) {
      console.log('✓ PASS: PUT /api/settings saved weighing_scale configuration');
    } else {
      console.error('✗ FAIL: PUT /api/settings failed', resSettingsPut);
      failures++;
    }

    const resSettingsGet = await makeRequest('GET', '/api/settings');
    const scaleSettings = resSettingsGet.data?.weighing_scale;
    if (scaleSettings && scaleSettings.model_name === 'Citizen CT-3000 Precision Scale' && scaleSettings.enabled === true) {
      console.log('✓ PASS: GET /api/settings returned persisted scale configuration:', {
        model: scaleSettings.model_name,
        enabled: scaleSettings.enabled,
        connection: scaleSettings.connection_type,
        baud: scaleSettings.baud_rate
      });
    } else {
      console.error('✗ FAIL: GET /api/settings missing weighing_scale configuration', scaleSettings);
      failures++;
    }
  } catch (err) {
    console.error('✗ FAIL: Settings test error', err.message);
    failures++;
  }

  // 6. Test Pledge Creation with Scale Capture Mode
  try {
    const testPledgePayload = {
      customer_id: 1,
      scheme_id: 1,
      gross_weight: 18.520,
      stone_weight: 0.520,
      net_weight: 18.000,
      market_rate_per_gram: 7200,
      market_valuation: 129600,
      ltv_percent: 75,
      loan_amount: 90000,
      purity_karat: '22K',
      weight_capture_mode: 'scale',
      scale_model: 'Citizen CT-3000 Precision Scale',
      scale_reading_at: new Date().toISOString(),
      items: [
        {
          item_type: 'Gold Chain',
          item_description: '22K Solid Gold Rope Chain',
          quantity: 1,
          gross_weight: 18.520,
          stone_weight: 0.520,
          net_weight: 18.000,
          purity: '22K',
          weight_capture_mode: 'scale',
          scale_model: 'Citizen CT-3000 Precision Scale'
        }
      ]
    };

    const resPledge = await makeRequest('POST', '/api/pledges', testPledgePayload);
    if ((resPledge.status === 201 || resPledge.status === 200) && resPledge.data) {
      const createdLoan = resPledge.data.pledge || resPledge.data.loan || resPledge.data;
      console.log('✓ PASS: POST /api/pledges created loan with scale metadata:', {
        loan_id: createdLoan.id,
        pledge_no: createdLoan.pledge_no,
        weight_capture_mode: createdLoan.weight_capture_mode,
        scale_model: createdLoan.scale_model,
        gross_weight: createdLoan.gross_weight,
        net_weight: createdLoan.net_weight
      });

      if (createdLoan.weight_capture_mode !== 'scale') {
        console.error('✗ FAIL: Loan weight_capture_mode was not preserved as scale');
        failures++;
      }

      // Verify GET /api/pledges/:id
      const loanId = createdLoan.id || createdLoan.pledge_no;
      const resGetLoan = await makeRequest('GET', `/api/pledges/${loanId}`);
      if (resGetLoan.status === 200 && resGetLoan.data) {
        const fetchedLoan = resGetLoan.data.pledge || resGetLoan.data.loan || resGetLoan.data;
        if (fetchedLoan.weight_capture_mode === 'scale' && fetchedLoan.scale_model) {
          console.log('✓ PASS: GET /api/pledges/:id verified scale audit details preserved cleanly:', {
            loan_id: fetchedLoan.id,
            weight_capture_mode: fetchedLoan.weight_capture_mode,
            scale_model: fetchedLoan.scale_model,
            scale_reading_at: fetchedLoan.scale_reading_at
          });
        } else {
          console.error('✗ FAIL: GET /api/pledges/:id did not return scale details', fetchedLoan);
          failures++;
        }
      } else {
        console.error('✗ FAIL: GET /api/pledges/:id failed', resGetLoan);
        failures++;
      }
    } else {
      console.error('✗ FAIL: POST /api/pledges failed', resPledge);
      failures++;
    }
  } catch (err) {
    console.error('✗ FAIL: Pledge creation test error', err.message);
    failures++;
  }

  // 7. Check for zero .ts / .tsx files across repo
  function checkNoTypeScript(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        checkNoTypeScript(fullPath);
      } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        console.error(`✗ FAIL: Found TypeScript file: ${fullPath}`);
        failures++;
      }
    }
  }

  try {
    checkNoTypeScript(process.cwd());
    console.log('✓ PASS: Verified zero .ts / .tsx files across entire repository');
  } catch (err) {
    console.error('✗ FAIL: Error checking TypeScript files', err.message);
    failures++;
  }

  if (server) {
    server.close();
  }

  console.log('-------------------------------------------------------------');
  if (failures === 0) {
    console.log('🎉 ALL WEIGHING SCALE INTEGRATION TESTS PASSED CLEANLY (0 errors)');
    process.exit(0);
  } else {
    console.error(`💥 TEST SUITE FINISHED WITH ${failures} FAILURE(S)`);
    process.exit(1);
  }
}

runTests();
