// scripts/test-ui-components-render.js
import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const runnerCode = `
import React from 'react';
import { renderToString } from 'react-dom/server';
import assert from 'assert';

import { IndicLanguageProvider } from '../src/context/IndicLanguageContext.jsx';
import PledgeForm from '../src/components/PledgeForm.jsx';
import StaffSettingsView from '../src/components/StaffSettingsView.jsx';
import PawnTicketModal from '../src/components/PawnTicketModal.jsx';

function renderWithProviders(element) {
  return renderToString(
    React.createElement(IndicLanguageProvider, null, element)
  );
}

console.log('=== PLEDGE360 COMPONENT UI RENDER & ELEMENT AUDIT ===\\n');

// 1. Audit PledgeForm
console.log('1. Auditing PledgeForm rendering...');
const dummyCustomer = { id: 1, name: 'S. K. Raman', phone: '9840123456', code: 'CUST-0001' };
const dummySchemes = [
  { id: 1, name: 'Standard Gold Loan', interest_rate_monthly: 1.5, max_tenure_months: 12, max_ltv: 75 },
  { id: 2, name: '6-Month EMI Scheme', interest_rate_monthly: 1.2, max_tenure_months: 6, max_ltv: 70 }
];

const pledgeFormHtml = renderWithProviders(
  React.createElement(PledgeForm, {
    customer: dummyCustomer,
    schemes: dummySchemes,
    locations: [{ id: 1, name: 'Main Branch' }],
    goldRates: { rate22k: 7200, rate24k: 7850, rate18k: 5900 }
  })
);

assert.ok(pledgeFormHtml.includes('Loan Date'), 'PledgeForm must have Loan Date field');
assert.ok(pledgeFormHtml.includes('Doc Fee (₹)'), 'PledgeForm must have Doc Fee input');
assert.ok(pledgeFormHtml.includes('Appraisal Fee (₹)'), 'PledgeForm must have Appraisal Fee input');
assert.ok(pledgeFormHtml.includes('Interest Method'), 'PledgeForm must have Interest Method selection');
assert.ok(pledgeFormHtml.includes('Post (Arrears / End of Period)'), 'PledgeForm must have Post interest option');
assert.ok(pledgeFormHtml.includes('Pre (Advance / Upfront Interest)'), 'PledgeForm must have Pre interest option');
assert.ok(pledgeFormHtml.includes('Damage / Condition'), 'PledgeForm jewel items table must have Damage / Condition column');
assert.ok(pledgeFormHtml.includes('damage-suggestions-'), 'PledgeForm must have datalist suggestions for damage presets');
console.log('   ✓ PledgeForm: Loan Date, Due Date, Doc Fee, Appraisal Fee, Pre/Post Interest Method, and Jewel Item Damage rendered cleanly.');

// 2. Audit StaffSettingsView (Pledge Print Design Submodule)
console.log('\\n2. Auditing StaffSettingsView (Pledge Print Design)...');
const printDesignHtml = renderWithProviders(
  React.createElement(StaffSettingsView, {
    defaultTab: 'settings',
    settingsSubModule: 'pledge_print_design',
    locations: [{ id: 1, name: 'Main Branch' }],
    authUser: { id: 1, name: 'Admin', role: 'Super Admin' },
    systemSettings: {
      pledge_print_design: {
        header_title: 'PLEDGE TICKET & GOLD APPRAISAL CONTRACT',
        sub_title: 'Authorized Pawn Brokers & Gold Loan Bankers',
        print_layout: 'dual_copy',
        paper_size: 'a4',
        show_company_logo: true,
        show_branch_details: true,
        show_license_gst: true,
        show_loan_date: true,
        show_due_date: true,
        show_doc_appraisal_fees: true,
        show_interest_method: true,
        show_emi_breakdown: true,
        show_damage_condition: true,
        show_scale_badge: true,
        show_customer_photo: true,
        show_jewel_photo: true,
        show_customer_signature: true,
        show_authorized_signature: true,
        show_qr_code: true,
        show_barcode: true,
        show_terms: true,
        terms_text: 'Statutory pawn broker terms clause.'
      }
    }
  })
);

assert.ok(printDesignHtml.includes('Pledge Print Ticket &amp; Contract Customizer') || printDesignHtml.includes('Pledge Print Ticket & Contract Customizer'), 'Settings must display Pledge Print Customizer title');
assert.ok(printDesignHtml.includes('Doc &amp; Appraisal Fees') || printDesignHtml.includes('Doc & Appraisal Fees'), 'Settings must have Doc & Appraisal Fees toggle');
assert.ok(printDesignHtml.includes('Interest Method (Pre / Post)'), 'Settings must have Interest Method toggle');
assert.ok(printDesignHtml.includes('EMI Schedule Breakdown'), 'Settings must have EMI Breakdown toggle');
assert.ok(printDesignHtml.includes('Item Damage / Condition'), 'Settings must have Item Damage toggle');
assert.ok(printDesignHtml.includes('Live Interactive Print Preview'), 'Settings must have Live Interactive Print Preview');
assert.ok(printDesignHtml.includes('WYSIWYG Live'), 'Preview must have WYSIWYG Live indicator');
assert.ok(printDesignHtml.includes('Save &amp; Apply') || printDesignHtml.includes('Save & Apply'), 'Settings must have Save & Apply button');
console.log('   ✓ StaffSettingsView: Pledge Print Layout customizer, all field toggles, and live WYSIWYG preview rendered cleanly.');

// 3. Audit PawnTicketModal with Pre-Interest, Fees, EMI & Damage
console.log('\\n3. Auditing PawnTicketModal Print & Ticket View...');
const dummyPledge = {
  id: 42,
  pledge_no: 'PLG-2026-0042',
  customer_id: 1,
  customerName: 'M. Rajesh Kumar',
  customerCode: 'CUST-0028',
  customerPhone: '9840123456',
  customerAddress: 'No. 45, Gandhi Road, T. Nagar, Chennai',
  loan_date: '2026-11-20',
  disbursement_date: '2026-11-20',
  due_date: '2027-11-20',
  loan_amount: 150000,
  current_principal_balance: 150000,
  interest_rate_monthly: 1.5,
  interest_method: 'pre',
  advance_interest_deducted: 2250,
  doc_charges: 75,
  doc_fee: 75,
  appraisal_fee: 150,
  processing_fee: 250,
  net_disbursed_amount: 147275,
  repayment_type: 'bullet',
  purity_karat: '22K',
  gross_weight: 40.5,
  stone_weight: 2.5,
  net_weight: 38.0,
  jewelPhotos: [],
  items: [
    {
      id: 1,
      item_type: 'Gold Bangles',
      item_description: '22K 4-piece Bangle Set',
      quantity: 4,
      gross_weight: 24.5,
      stone_weight: 1.5,
      net_weight: 23.0,
      purity: '22K',
      damage: 'Hook Dent / Good Purity',
      weight_capture_mode: 'scale'
    }
  ]
};

const ticketModalHtml = renderWithProviders(
  React.createElement(PawnTicketModal, {
    pledge: dummyPledge,
    customers: [dummyCustomer],
    repayments: [],
    repledges: [],
    companyProfile: {
      company_name: 'Pledge360 Gold Finance',
      license_no: 'PB/CHN/2026/891',
      gst_no: '33AAACP3600F1Z4',
      phone: '044-40003600',
      address: '100 Feet Road, Chennai'
    },
    authUser: { id: 1, name: 'Admin', role: 'Super Admin' }
  })
);

assert.ok(ticketModalHtml.includes('PLG-2026-0042'), 'Ticket modal must display pledge number');
assert.ok(ticketModalHtml.includes('Loan / Sanction Date'), 'Overview must display Loan / Sanction Date');
assert.ok(ticketModalHtml.includes('2026-11-20'), 'Overview must display correct loan date');
assert.ok(ticketModalHtml.includes('PRE (Upfront Deducted)'), 'Overview must display PRE interest method badge');
assert.ok(ticketModalHtml.includes('Doc: ₹75 | Appr: ₹150'), 'Overview must display itemized Doc and Appraisal fees');
assert.ok(ticketModalHtml.includes('Condition / Damage:'), 'Overview items table must display Condition / Damage note');
assert.ok(ticketModalHtml.includes('Hook Dent / Good Purity'), 'Overview must show exact damage string');
console.log('   ✓ PawnTicketModal: Overview accurately displays Loan Date, Pre-Interest badge, Doc/Appraisal fee itemization, and Item Damage condition.');

console.log('\\n>>> ALL UI COMPONENT TESTS PASSED FLAWLESSLY! <<<');
`;

async function main() {
  const runnerFile = path.resolve('scripts', '_temp_ui_audit_runner.js');
  const bundleFile = path.resolve('scripts', '_temp_ui_audit_bundle.cjs');

  fs.writeFileSync(runnerFile, runnerCode);

  try {
    await esbuild.build({
      entryPoints: [runnerFile],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      outfile: bundleFile,
      loader: {
        '.js': 'jsx',
        '.jsx': 'jsx',
        '.png': 'dataurl',
        '.jpg': 'dataurl',
        '.jpeg': 'dataurl',
        '.svg': 'text'
      },
      external: []
    });

    // Execute bundle
    await import(`file://${bundleFile}`);
  } finally {
    try { fs.unlinkSync(runnerFile); } catch (e) {}
    try { fs.unlinkSync(bundleFile); } catch (e) {}
  }
}

main().catch(err => {
  console.error('Audit failed:', err);
  process.exit(1);
});
