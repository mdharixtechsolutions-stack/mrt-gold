import { execSync } from 'child_process';

console.log('[Pledge360] Checking and cleaning port 3000...');

try {
  if (process.platform === 'win32') {
    const cmd = `powershell -NoProfile -Command "$conns = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue; if ($conns) { $conns | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue; Write-Output ('Terminated process ' + $_.OwningProcess) } } else { Write-Output 'Port 3000 is clean and available.' }"`;
    const out = execSync(cmd, { encoding: 'utf8' });
    console.log(out.trim());
  } else {
    execSync('fuser -k 3000/tcp || true');
    console.log('Port 3000 freed on POSIX.');
  }
} catch (err) {
  console.log('[Pledge360] Port check notice:', err.message);
}
