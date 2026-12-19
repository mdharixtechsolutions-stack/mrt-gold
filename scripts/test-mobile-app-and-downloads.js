/**
 * Automated Verification: Pledge360 Mobile Admin & Android APK Download
 */
import http from 'http';
import fs from 'fs';
import path from 'path';

function get(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          bodyBuffer: Buffer.concat(chunks),
          bodyText: Buffer.concat(chunks).toString('utf8')
        });
      });
    }).on('error', reject);
  });
}

async function runTests() {
  console.log('--- Pledge360 Mobile Admin & APK Download Verification ---');
  let failures = 0;

  // 1. Health check
  try {
    const health = await get('http://localhost:3000/api/health');
    if (health.statusCode === 200) {
      console.log('✓ [API Health] Server responded with 200 OK');
    } else {
      console.error('✗ [API Health] Failed with status', health.statusCode);
      failures++;
    }
  } catch (err) {
    console.error('✗ [API Health] Connection failed:', err.message);
    failures++;
  }

  // 2. APK Download Endpoint & Headers
  try {
    const apkRes = await get('http://localhost:3000/downloads/Pledge360-Admin.apk');
    if (apkRes.statusCode === 200) {
      console.log('✓ [/downloads/Pledge360-Admin.apk] HTTP 200 OK');
      const contentType = apkRes.headers['content-type'];
      const contentDisposition = apkRes.headers['content-disposition'];
      const magicBytes = apkRes.bodyBuffer.slice(0, 4).toString('hex');

      if (contentType === 'application/vnd.android.package-archive') {
        console.log(`✓ [Content-Type] Correct: ${contentType}`);
      } else {
        console.error(`✗ [Content-Type] Unexpected: ${contentType}`);
        failures++;
      }

      if (contentDisposition && contentDisposition.includes('Pledge360-Admin.apk')) {
        console.log(`✓ [Content-Disposition] Correct: ${contentDisposition}`);
      } else {
        console.error(`✗ [Content-Disposition] Missing or unexpected: ${contentDisposition}`);
        failures++;
      }

      if (magicBytes === '504b0304') {
        console.log(`✓ [APK Binary Format] Valid ZIP/APK magic signature: 0x504b0304`);
      } else {
        console.error(`✗ [APK Binary Format] Invalid magic bytes: ${magicBytes}`);
        failures++;
      }

      const sizeMb = (apkRes.bodyBuffer.length / (1024 * 1024)).toFixed(2);
      console.log(`✓ [APK Size] ${sizeMb} MB (${apkRes.bodyBuffer.length} bytes)`);
    } else {
      console.error('✗ [/downloads/Pledge360-Admin.apk] Failed with status', apkRes.statusCode);
      failures++;
    }
  } catch (err) {
    console.error('✗ [/downloads/Pledge360-Admin.apk] Download error:', err.message);
    failures++;
  }

  // 3. Version metadata endpoint
  try {
    const versionRes = await get('http://localhost:3000/downloads/version.json');
    if (versionRes.statusCode === 200) {
      const data = JSON.parse(versionRes.bodyText);
      if (data.version === '2.4.0' && data.filename === 'Pledge360-Admin.apk') {
        console.log(`✓ [/downloads/version.json] Version metadata valid: v${data.version} (${data.filesizeFormatted})`);
      } else {
        console.error('✗ [/downloads/version.json] Unexpected content:', data);
        failures++;
      }
    } else {
      console.error('✗ [/downloads/version.json] Failed with status', versionRes.statusCode);
      failures++;
    }
  } catch (err) {
    console.error('✗ [/downloads/version.json] Error:', err.message);
    failures++;
  }

  // 4. Manifest.json PWA Endpoint
  try {
    const manifestRes = await get('http://localhost:3000/manifest.json');
    if (manifestRes.statusCode === 200) {
      const manifest = JSON.parse(manifestRes.bodyText);
      if (manifest.short_name === 'Pledge360 Admin' && manifest.display === 'standalone') {
        console.log(`✓ [PWA Manifest] Valid manifest: "${manifest.name}", display: ${manifest.display}`);
      } else {
        console.error('✗ [PWA Manifest] Invalid properties:', manifest);
        failures++;
      }
    } else {
      console.error('✗ [PWA Manifest] Failed with status', manifestRes.statusCode);
      failures++;
    }
  } catch (err) {
    console.error('✗ [PWA Manifest] Error:', err.message);
    failures++;
  }

  // 5. Index HTML mobile tags
  try {
    const htmlRes = await get('http://localhost:3000/');
    if (htmlRes.statusCode === 200) {
      const text = htmlRes.bodyText;
      const hasViewportCover = text.includes('viewport-fit=cover');
      const hasThemeColor = text.includes('name="theme-color" content="#0B1B3B"');
      const hasManifestLink = text.includes('rel="manifest" href="/manifest.json"');

      if (hasViewportCover) console.log('✓ [HTML Head] viewport-fit=cover present');
      else { console.error('✗ [HTML Head] Missing viewport-fit=cover'); failures++; }

      if (hasThemeColor) console.log('✓ [HTML Head] Theme color #0B1B3B present');
      else { console.error('✗ [HTML Head] Missing theme-color'); failures++; }

      if (hasManifestLink) console.log('✓ [HTML Head] Manifest link present');
      else { console.error('✗ [HTML Head] Missing manifest link'); failures++; }
    } else {
      console.error('✗ [Index HTML] Status', htmlRes.statusCode);
      failures++;
    }
  } catch (err) {
    console.error('✗ [Index HTML] Error:', err.message);
    failures++;
  }

  // 6. Capacitor config check
  const capConfigPath = path.join(process.cwd(), 'capacitor.config.json');
  if (fs.existsSync(capConfigPath)) {
    const cap = JSON.parse(fs.readFileSync(capConfigPath, 'utf8'));
    if (cap.appId === 'com.pledge360.admin' && cap.appName === 'Pledge360 Admin') {
      console.log(`✓ [Capacitor Config] Valid config: ${cap.appId} ("${cap.appName}")`);
    } else {
      console.error('✗ [Capacitor Config] Invalid properties:', cap);
      failures++;
    }
  } else {
    console.error('✗ [Capacitor Config] Missing capacitor.config.json');
    failures++;
  }

  console.log(`\nVerification finished: ${failures === 0 ? 'ALL CHECKS PASSED (100% SUCCESS)' : `${failures} failures`}`);
  if (failures > 0) process.exit(1);
}

runTests();
