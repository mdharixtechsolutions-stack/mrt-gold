/**
 * Automated Verification: Production Hardening, Single-Port Server Mode & Deployment Readiness
 */
import http from 'http';
import fs from 'fs';
import path from 'path';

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
  console.log('=== PLEDGE360 PRODUCTION DEPLOYMENT & SINGLE-PORT AUDIT ===\n');
  let failures = 0;

  // 1. Check /api/health
  try {
    const healthRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/health',
      method: 'GET'
    });
    if (healthRes.statusCode === 200 && healthRes.body?.status === 'ok') {
      console.log(`✓ 1. /api/health is live (200 OK, Service: "${healthRes.body.service}")`);
    } else {
      console.error('✗ 1. /api/health failed:', healthRes.raw);
      failures++;
    }
  } catch (err) {
    console.error('✗ 1. /api/health connection error:', err.message);
    failures++;
  }

  // 2. Check Single-Port SPA Dist Serving
  try {
    const spaRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/',
      method: 'GET'
    });
    if (spaRes.statusCode === 200 && spaRes.raw.includes('id="root"')) {
      console.log(`✓ 2. Single-Port SPA Mode: Compiled dist/index.html served cleanly (${spaRes.raw.length} bytes, contains #root)`);
    } else {
      console.error('✗ 2. Single-Port SPA serving failed:', spaRes.statusCode);
      failures++;
    }
  } catch (err) {
    console.error('✗ 2. SPA connection error:', err.message);
    failures++;
  }

  // 3. Check /downloads/Pledge360-Admin.apk delivery
  try {
    const apkRes = await request({
      hostname: 'localhost',
      port: 3000,
      path: '/downloads/Pledge360-Admin.apk',
      method: 'GET'
    });
    const cType = apkRes.headers['content-type'] || '';
    const cDisp = apkRes.headers['content-disposition'] || '';
    if (apkRes.statusCode === 200 && cType.includes('android.package-archive')) {
      console.log(`✓ 3. Android APK Download served cleanly (Content-Type: ${cType}, Content-Disposition: ${cDisp})`);
    } else {
      console.error(`✗ 3. APK download header mismatch: status ${apkRes.statusCode}, type: ${cType}`);
      failures++;
    }
  } catch (err) {
    console.error('✗ 3. APK download error:', err.message);
    failures++;
  }

  // 4. Verify Local Persistent Database snapshot
  const storeFilePath = path.join(process.cwd(), 'data', 'pledge360_store.json');
  if (fs.existsSync(storeFilePath)) {
    const stats = fs.statSync(storeFilePath);
    console.log(`✓ 4. Database snapshot persisted to disk (${storeFilePath}, Size: ${(stats.size / 1024).toFixed(1)} KB)`);
  } else {
    console.error('✗ 4. Database snapshot file not found on disk at', storeFilePath);
    failures++;
  }

  // 5. Test Admin Login and API execution under production mode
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
      console.log(`✓ 5. Authenticated successfully in production mode as ${loginRes.body.user.full_name} (${loginRes.body.user.role})`);
    } else {
      console.error('✗ 5. Admin login failed:', loginRes.raw);
      failures++;
    }
  } catch (err) {
    console.error('✗ 5. Admin login error:', err.message);
    failures++;
  }

  // 6. Test Core API endpoints (Dashboard stats, Schemes, Pledges, Accounts)
  if (token) {
    try {
      const statsRes = await request({
        hostname: 'localhost',
        port: 3000,
        path: '/api/stats',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (statsRes.statusCode === 200 && (statsRes.body?.totalPledgesCount !== undefined || statsRes.body?.totalPledges !== undefined)) {
        console.log(`✓ 6. Core API /api/stats verified: Total Pledges: ${statsRes.body.totalPledgesCount || statsRes.body.totalPledges}, Active Outstanding: ₹${(statsRes.body.activePrincipalOutstanding || 0).toLocaleString()}`);
      } else {
        console.error('✗ 6. /api/stats failed:', statsRes.raw);
        failures++;
      }
    } catch (err) {
      console.error('✗ 6. /api/stats error:', err.message);
      failures++;
    }
  }

  // 7. Verify .env file exists and contains essential production vars
  const envPath = path.join(process.cwd(), '.env');
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    const hasPort = envContent.includes('PORT=3000');
    const hasDb = envContent.includes('DB_HOST=') || envContent.includes('MYSQL_HOST=');
    if (hasPort && hasDb) {
      console.log(`✓ 7. Production .env configuration verified with PORT and DB variables`);
    } else {
      console.error('✗ 7. .env is missing PORT or DB config');
      failures++;
    }
  } else {
    console.error('✗ 7. .env file does not exist');
    failures++;
  }

  console.log('\n======================================================');
  if (failures === 0) {
    console.log('>>> PRODUCTION DEPLOYMENT AUDIT: 100% PASSED (0 FAILURES) <<<');
  } else {
    console.error(`>>> PRODUCTION DEPLOYMENT AUDIT: ${failures} FAILURE(S) <<<`);
    process.exit(1);
  }
  console.log('======================================================\n');
}

run();
