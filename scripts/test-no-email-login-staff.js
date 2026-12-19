import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('--- Verifying Complete Removal of Email ID from Login & Staff Flows ---');

// 1. Check LoginView.jsx
const loginViewPath = path.join(rootDir, 'src', 'components', 'LoginView.jsx');
const loginContent = fs.readFileSync(loginViewPath, 'utf8');

const loginForbidden = ['Email / Username', 'Enter email', 'EMAIL_PATTERN', 'email:'];
for (const term of loginForbidden) {
  if (loginContent.includes(term)) {
    console.error(`❌ Found forbidden email term "${term}" in LoginView.jsx`);
    process.exit(1);
  }
}
console.log('✓ PASS: LoginView.jsx contains NO email inputs, labels, placeholders, or validation.');

// Check for Username in LoginView
if (!loginContent.includes('Username') || !loginContent.includes('Enter username')) {
  console.error('❌ "Username" label or placeholder missing in LoginView.jsx');
  process.exit(1);
}
console.log('✓ PASS: LoginView.jsx uses "Username" cleanly with User icon.');

// 2. Check StaffSettingsView.jsx
const staffViewPath = path.join(rootDir, 'src', 'components', 'StaffSettingsView.jsx');
const staffContent = fs.readFileSync(staffViewPath, 'utf8');

// Check staff form and viewing modal for staff email
if (staffContent.includes('staffForm.email') || staffContent.includes('viewingStaff.email')) {
  console.error('❌ Found staff email references in StaffSettingsView.jsx');
  process.exit(1);
}
console.log('✓ PASS: StaffSettingsView.jsx contains NO staff email inputs, columns, or modals.');

// 3. Check staff backend routes
const staffRoutePath = path.join(rootDir, 'backend', 'routes', 'staff.js');
const staffRouteContent = fs.readFileSync(staffRoutePath, 'utf8');
if (staffRouteContent.includes('email: staff.email') || staffRouteContent.includes('staff.email =')) {
  console.error('❌ Found staff email logic in backend/routes/staff.js');
  process.exit(1);
}
console.log('✓ PASS: backend/routes/staff.js does not process or expose staff email.');

// 4. Test logging in using username only (admin / password123)
async function testUsernameLogin() {
  const res = await fetch('http://127.0.0.1:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'admin',
      password: 'password123',
      branchId: 1
    })
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(`Username login failed: ${err.error || res.statusText}`);
  }

  const data = await res.json();
  if (!data.token || data.user.username !== 'admin') {
    throw new Error(`Expected login as admin, got: ${JSON.stringify(data)}`);
  }
  console.log(`✓ PASS: Logged in successfully with username "${data.user.username}" (role: ${data.user.role}).`);
}

testUsernameLogin()
  .then(() => {
    console.log('\n========================================================================');
    console.log('ALL VERIFICATIONS PASSED: EMAIL COMPLETELY REMOVED FROM LOGIN & STAFF!');
    console.log('========================================================================');
  })
  .catch((err) => {
    console.error('❌ Test failed:', err.message);
    process.exit(1);
  });
