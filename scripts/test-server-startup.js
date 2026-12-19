import http from 'http';
import { spawn } from 'child_process';

console.log('Testing server.js startup and probing endpoints...');

const child = spawn('node', ['server.js'], {
  stdio: ['ignore', 'pipe', 'pipe']
});

let serverReady = false;

child.stdout.on('data', (d) => {
  const msg = d.toString();
  process.stdout.write(msg);
  if (msg.includes('Full-Stack application running')) {
    serverReady = true;
    runProbes();
  }
});

child.stderr.on('data', (d) => {
  process.stderr.write(d.toString());
});

child.on('exit', (code) => {
  console.log(`server.js process exited with code ${code}`);
});

function httpGet(url) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const req = http.get(url, { timeout: 4000 }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          durationMs: Date.now() - start,
          bodySnippet: data.slice(0, 150)
        });
      });
    });
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Timeout after ${Date.now() - start}ms`));
    });
    req.on('error', (err) => reject(err));
  });
}

async function runProbes() {
  console.log('\n--- Probing Server Endpoints ---');
  try {
    const health = await httpGet('http://127.0.0.1:3000/api/health');
    console.log('✓ /api/health response:', health.statusCode, `in ${health.durationMs}ms`, health.bodySnippet);

    const root = await httpGet('http://127.0.0.1:3000/');
    console.log('✓ / response:', root.statusCode, `in ${root.durationMs}ms`, root.bodySnippet);

    const localhostRoot = await httpGet('http://localhost:3000/');
    console.log('✓ localhost / response:', localhostRoot.statusCode, `in ${localhostRoot.durationMs}ms`, localhostRoot.bodySnippet);

    console.log('\n--- All Probes Succeeded Cleanly ---');
  } catch (err) {
    console.error('✗ Probe failed:', err);
  } finally {
    child.kill('SIGTERM');
    setTimeout(() => {
      child.kill('SIGKILL');
      process.exit(0);
    }, 500);
  }
}

setTimeout(() => {
  if (!serverReady) {
    console.error('Server failed to report ready within 10s');
    child.kill('SIGKILL');
    process.exit(1);
  }
}, 10000);
