import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

// Audit script that bundles and executes a screen-rendering test
const testCode = `
import React from 'react';
import { renderToString } from 'react-dom/server';

// Components to audit
import MastersView from '../src/components/MastersView.jsx';
import CustomerManager from '../src/components/CustomerManager.jsx';
import PledgeList from '../src/components/PledgeList.jsx';
import StaffSettingsView from '../src/components/StaffSettingsView.jsx';
import RepledgeView from '../src/components/RepledgeView.jsx';
import CascadingLocationSelector from '../src/components/CascadingLocationSelector.jsx';
import RowActionsMenu from '../src/components/RowActionsMenu.jsx';
import Sidebar from '../src/components/Sidebar.jsx';
import Dashboard from '../src/components/Dashboard.jsx';
import ReportsView from '../src/components/ReportsView.jsx';
import AccountsView from '../src/components/AccountsView.jsx';
import MultiBranchHubView from '../src/components/MultiBranchHubView.jsx';
import BillingCounterView from '../src/components/BillingCounterView.jsx';
import BillingView from '../src/components/BillingView.jsx';
import LoginView from '../src/components/LoginView.jsx';

const mockUser = {
  id: 1,
  username: 'admin',
  full_name: 'System Super Administrator',
  role: 'Super Admin',
  permissions: ['dashboard', 'masters', 'customer', 'entry', 'action_list', 'pending_list', 'reports', 'accounts', 'staff', 'settings', 'billing', 'multi_branch']
};

const mockLocations = [
  { id: 1, location_code: 'LOC-CHE-01', location_name: 'T. Nagar Main Branch', location_type: 'branch', address: '12 Usman Rd', city: 'Chennai', phone: '9840001100', in_charge: 'S. Raman' },
  { id: 2, location_code: 'LOC-CHE-02', location_name: 'Anna Nagar Hub', location_type: 'branch', address: '45 2nd Ave', city: 'Chennai', phone: '9840001101', in_charge: 'K. Priya' }
];

const mockSchemes = [
  { id: 1, scheme_code: 'SCH-01', scheme_name: 'Standard 12M', scheme_mode: 'single', tenure_months: 12, interest_rate_monthly: 1.5, interest_rate_annual: 18, overdue_penalty_rate: 2.0 }
];

const mockAssociates = [
  { id: 1, associate_code: 'ASSOC-HDFC-01', name: 'HDFC Bank', branch: 'T. Nagar', ifsc_code: 'HDFC0001234', contact_person: 'R. Rajesh', phone: '9840112233', base_interest_rate_pa: 8.5, max_credit_limit: 10000000 }
];

const mockJewels = [
  { id: 1, item_name: 'Gold Ring', category: 'Gold', standard_purity: '22K (916)', deduction_rule: 'Actual Stone Deduction' }
];

const mockCustomers = [
  { id: 1, customer_code: 'CUST-1001', full_name: 'R. Raman', phone: '9840011223', address: 'No. 12 North Usman Rd', city: 'Chennai', state: 'Tamil Nadu', district: 'Chennai', taluk: 'Mambalam', pincode: '600017' }
];

const mockPledges = [
  { id: 1, pledge_no: 'PLG-2026-0001', customer_id: 1, customer_name: 'R. Raman', customer_phone: '9840011223', loan_amount: 50000, current_principal_balance: 50000, accrued_interest: 750, status: 'active', disbursement_date: '2026-01-01', due_date: '2027-01-01', items: [{ id: 1, item_name: 'Chain', gross_weight: 12, net_weight: 11.5 }] }
];

const screens = [
  { name: 'RowActionsMenu', fn: () => renderToString(React.createElement(RowActionsMenu, { onView: () => {}, onEdit: () => {}, onDelete: () => {} })) },
  { name: 'CascadingLocationSelector', fn: () => renderToString(React.createElement(CascadingLocationSelector, { state: 'Tamil Nadu', district: 'Chennai', city: 'Chennai', taluk: 'Mambalam', area: 'Main Rd' })) },
  { name: 'MastersView (branches)', fn: () => renderToString(React.createElement(MastersView, { subModule: 'branches', locations: mockLocations, schemes: mockSchemes, associates: mockAssociates, jewels: mockJewels, authUser: mockUser })) },
  { name: 'MastersView (geo_locations)', fn: () => renderToString(React.createElement(MastersView, { subModule: 'geo_locations', locations: mockLocations, schemes: mockSchemes, associates: mockAssociates, jewels: mockJewels, authUser: mockUser })) },
  { name: 'MastersView (schemes)', fn: () => renderToString(React.createElement(MastersView, { subModule: 'schemes', locations: mockLocations, schemes: mockSchemes, associates: mockAssociates, jewels: mockJewels, authUser: mockUser })) },
  { name: 'MastersView (associates)', fn: () => renderToString(React.createElement(MastersView, { subModule: 'associates', locations: mockLocations, schemes: mockSchemes, associates: mockAssociates, jewels: mockJewels, authUser: mockUser })) },
  { name: 'MastersView (jewels)', fn: () => renderToString(React.createElement(MastersView, { subModule: 'jewels', locations: mockLocations, schemes: mockSchemes, associates: mockAssociates, jewels: mockJewels, authUser: mockUser })) },
  { name: 'CustomerManager', fn: () => renderToString(React.createElement(CustomerManager, { customers: mockCustomers, pledges: mockPledges, repayments: [], authUser: mockUser })) },
  { name: 'PledgeList (active)', fn: () => renderToString(React.createElement(PledgeList, { pledges: mockPledges, authUser: mockUser, filter: 'all' })) },
  { name: 'PledgeList (pending_list)', fn: () => renderToString(React.createElement(PledgeList, { pledges: mockPledges, authUser: mockUser, filter: 'pending' })) },
  { name: 'PledgeList (action_list)', fn: () => renderToString(React.createElement(PledgeList, { pledges: mockPledges, authUser: mockUser, filter: 'action_list' })) },
  { name: 'StaffSettingsView (staff)', fn: () => renderToString(React.createElement(StaffSettingsView, { defaultTab: 'staff', locations: mockLocations, authUser: mockUser })) },
  { name: 'StaffSettingsView (settings)', fn: () => renderToString(React.createElement(StaffSettingsView, { defaultTab: 'settings', locations: mockLocations, authUser: mockUser })) },
  { name: 'RepledgeView', fn: () => renderToString(React.createElement(RepledgeView, { repledges: [], pledges: mockPledges, partnerBanks: mockAssociates, authUser: mockUser })) },
  { name: 'Sidebar', fn: () => renderToString(React.createElement(Sidebar, { currentModule: 'dashboard', authUser: mockUser, onSelectModule: () => {} })) },
  { name: 'Dashboard', fn: () => renderToString(React.createElement(Dashboard, { stats: { total_loans: 10, total_principal: 500000 }, pledges: mockPledges, authUser: mockUser })) },
  { name: 'ReportsView', fn: () => renderToString(React.createElement(ReportsView, { pledges: mockPledges, repayments: [], authUser: mockUser })) },
  { name: 'AccountsView', fn: () => renderToString(React.createElement(AccountsView, { repayments: [], pledges: mockPledges, authUser: mockUser })) },
  { name: 'MultiBranchHubView', fn: () => renderToString(React.createElement(MultiBranchHubView, { locations: mockLocations, authUser: mockUser })) },
  { name: 'BillingCounterView (pledge)', fn: () => renderToString(React.createElement(BillingCounterView, { initialCategory: 'pledge', pledges: mockPledges, authUser: mockUser })) },
  { name: 'BillingCounterView (repledge)', fn: () => renderToString(React.createElement(BillingCounterView, { initialCategory: 'repledge', repledges: [{ id: 1, repledge_no: 'RPL-2026-0001', pledge_no: 'PLG-2026-0001', bank_name: 'State Bank of India', bank_branch: 'Main Branch', bank_loan_ref_no: 'SBI-101', bank_loan_amount: 40000, current_bank_loan_balance: 40000, bank_interest_rate_pa: 8.5, repledge_date: '2026-01-01', bank_due_date: '2027-01-01', pledged_in_name: 'Staff Authorized' }], pledges: mockPledges, authUser: mockUser })) },
  { name: 'BillingView', fn: () => renderToString(React.createElement(BillingView, { pledges: mockPledges, authUser: mockUser })) },
  { name: 'LoginView', fn: () => renderToString(React.createElement(LoginView, { onLoginSuccess: () => {} })) }
];

let failed = 0;
console.log('--- Screen Rendering & Variable Audit ---');
for (const screen of screens) {
  try {
    const html = screen.fn();
    if (typeof html === 'string' && html.length > 0) {
      console.log('[PASS] ' + screen.name + ' rendered successfully (' + html.length + ' chars)');
    } else {
      console.error('[FAIL] ' + screen.name + ' rendered empty output');
      failed++;
    }
  } catch (err) {
    console.error('[FAIL] ' + screen.name + ' error:', err.message);
    if (err.stack) {
      console.error(err.stack.split('\\n').slice(0, 3).join('\\n'));
    }
    failed++;
  }
}

if (failed === 0) {
  console.log('\\n>>> ALL ' + screens.length + ' SCREENS PASSED AUDIT WITH ZERO ERRORS! <<<');
  process.exit(0);
} else {
  console.error('\\n>>> AUDIT FAILED WITH ' + failed + ' ERROR(S) <<<');
  process.exit(1);
}
`;

async function main() {
  const scratchDir = path.resolve('scratch');
  if (!fs.existsSync(scratchDir)) fs.mkdirSync(scratchDir, { recursive: true });
  const entryFile = path.join(scratchDir, 'runner-entry.jsx');
  const bundleFile = path.join(scratchDir, 'runner-bundle.js');
  fs.writeFileSync(entryFile, testCode);

  try {
    await esbuild.build({
      entryPoints: [entryFile],
      bundle: true,
      platform: 'node',
      format: 'esm',
      packages: 'external',
      outfile: bundleFile,
      loader: {
        '.jpg': 'dataurl',
        '.png': 'dataurl',
        '.svg': 'dataurl'
      },
      define: {
        'import.meta.env': JSON.stringify({ MODE: 'test' })
      }
    });

    console.log('Compiled audit runner. Executing now...');
    const runner = await import('file:///' + bundleFile.replace(/\\\\/g, '/'));
  } catch (err) {
    console.error('Audit build or execution error:', err.message);
    process.exit(1);
  }
}

main();
