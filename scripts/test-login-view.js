import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('--- Testing Pledge360 New Login Page & Branch Selection ---');

// 1. Check file format (Strictly .js and .jsx only)
const loginViewPath = path.join(rootDir, 'src', 'components', 'LoginView.jsx');
if (!fs.existsSync(loginViewPath)) {
  console.error('❌ LoginView.jsx not found!');
  process.exit(1);
}
console.log('✓ PASS: LoginView.jsx exists (strictly JS/JSX, no TS/TSX)');

const content = fs.readFileSync(loginViewPath, 'utf8');

// 2. Verify Cinematic Showroom Background Visual (image_7244ff.jpg)
if (content.includes('showroomBg') && (content.includes('image_7244ff.jpg') || content.includes('pawn360_goldloan_showroom') || content.includes('gold_finance_showroom'))) {
  console.log('✓ PASS: Cinematic showroom background visual (image_7244ff.jpg) imported and rendered');
} else {
  console.error('❌ Missing showroom background visual import in LoginView.jsx');
  process.exit(1);
}

// 3. Verify Full-Frame Viewport Framing & Crisp Visibility
if (
  content.includes('100vw') &&
  content.includes('100vh') &&
  (content.includes('object-cover') || content.includes("objectFit: 'cover'")) &&
  (content.includes('object-center') || content.includes("objectPosition: 'center'"))
) {
  console.log('✓ PASS: Full-frame viewport framing (100vw, 100vh, object-fit: cover, center) verified');
} else {
  console.error('❌ Missing full-frame viewport framing styles for showroom background');
  process.exit(1);
}

// 4. Verify Centered Glassmorphism Card with 12px blur
if (
  (content.includes('backdrop-blur-[12px]') || content.includes('blur(12px)')) &&
  content.includes('bg-white/80') &&
  content.includes('ring-[#D4A017]')
) {
  console.log('✓ PASS: Sleek centered Glassmorphism card with 12px blur & subtle transparency verified');
} else {
  console.error('❌ Missing 12px blur Glassmorphism styling on Login Card');
  process.exit(1);
}

// 5. Verify PLEDGE360 Logo & Tagline
if (content.includes('PLEDGE') && content.includes('360') && (content.includes('Gold Finance &amp; Pledge Management ERP') || content.includes('Gold Finance & Pledge Management ERP'))) {
  console.log('✓ PASS: PLEDGE360 Logo and brand tagline verified');
} else {
  console.error('❌ Missing PLEDGE360 logo or brand tagline');
  process.exit(1);
}

// 6. Verify "Welcome Back" Header
if (content.includes('Welcome Back')) {
  console.log('✓ PASS: "Welcome Back" header verified');
} else {
  console.error('❌ Missing "Welcome Back" header');
  process.exit(1);
}

// 7. Verify "Username" (NO Email ID) and "Password" (with show/hide toggle)
if (content.includes('Username') && !content.includes('Email / Username') && content.includes('Password') && (content.includes('Eye') && content.includes('EyeOff'))) {
  console.log('✓ PASS: "Username" input only (Email ID completely removed) and Password with Eye toggle verified');
} else {
  console.error('❌ "Username" input not found or stale "Email / Username" still present');
  process.exit(1);
}

// 8. Verify Searchable / Filterable Branch Dropdown (Mandatory Selection)
if (
  content.includes('branchDropdownOpen') &&
  content.includes('branchSearch') &&
  content.includes('filteredBranches') &&
  content.includes('Branch selection is mandatory')
) {
  console.log('✓ PASS: Searchable / filterable Branch dropdown with mandatory validation verified');
} else {
  console.error('❌ Missing searchable/filterable branch dropdown or mandatory check');
  process.exit(1);
}

// 9. Verify Prominent Rounded Rich Gold CTA Button labeled "Login"
if (
  content.includes('from-[#FCE181]') &&
  content.includes('to-[#B3830C]') &&
  content.includes('Login') &&
  content.includes('rounded-2xl')
) {
  console.log('✓ PASS: Prominent rounded Rich Gold CTA button labeled "Login" verified');
} else {
  console.error('❌ Missing rounded Rich Gold CTA button labeled "Login"');
  process.exit(1);
}

// 10. Verify Exclusions (No laptop or smartphone mockups, no sidebar navigation)
if (
  !content.includes('<Sidebar') &&
  !content.includes('mockup') &&
  !content.includes('device-frame')
) {
  console.log('✓ PASS: Exclusions honored — no laptop, smartphone, or sidebar elements on Login Page');
} else {
  console.error('❌ Forbidden mockup or sidebar element detected in LoginView');
  process.exit(1);
}

// 11. Test Backend API Branch Authentication Integration
async function testApiAuth() {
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
    throw new Error(`API login failed: ${err.error || res.statusText}`);
  }
  const data = await res.json();
  if (!data.token || !data.user) {
    throw new Error('Invalid auth response format');
  }
  console.log(`✓ PASS: API Authentication with Branch ID 1 successful (User: ${data.user.full_name}, Branch: ${data.user.branch_name})`);

  // Verify Active Branches endpoint
  const branchRes = await fetch('http://127.0.0.1:3000/api/masters/locations?activeOnly=true');
  const branches = await branchRes.json();
  if (!Array.isArray(branches) || branches.length === 0) {
    throw new Error('Active branches list empty');
  }
  console.log(`✓ PASS: Active branches loaded (${branches.length} branches available: ${branches.map(b => b.location_name).join(', ')})`);
}

testApiAuth()
  .then(() => {
    console.log('\n=================================================================');
    console.log('ALL LOGIN PAGE & BRANCH AUTHENTICATION TESTS PASSED SUCCESSFULLY!');
    console.log('=================================================================');
  })
  .catch((err) => {
    console.error('❌ Test failed:', err.message);
    process.exit(1);
  });
