/**
 * MRT Gold - Frontend Application Constants & Configuration
 * Standardized constants for branding, routes, LTV safety limits, and API settings.
 */

export const APP_CONFIG = {
  name: 'MRT Gold',
  clientName: 'M.R Thangamaiyl',
  brandTitle: 'MRT Gold - M.R Thangamaiyl Gold & Finance ERP',
  brandTagline: 'Authorized Gold Loan, Savings, New Gold Purchase & Sales ERP',
  version: '2.1.0',
  defaultTheme: 'light',
  apiBaseUrl: '/api',
  requestTimeoutMs: 15000,
  features: {
    goldSavings: true,
    newGoldPurchaseSales: true,
    inventory: true,
    oldGoldBuying: false, // Strictly NEW GOLD only
  },
  storageKeys: {
    authToken: 'MRT Gold_auth_token',
    rememberPrefs: 'MRT Gold_remember_pref',
    activeTheme: 'MRT Gold_theme_preference'
  },
  goldLoan: {
    statutorySafeLtvPercent: 75,
    maxPermissibleLtvPercent: 90,
    minPermissibleLtvPercent: 50,
    govtAuditInterestCapAnnual: 12.00,
    defaultMonthlyInterestRate: 1.50,
    defaultTenureMonths: 12
  },
  routes: {
    dashboard: 'dashboard',
    customer: 'customer',
    entry: 'entry',
    actionList: 'action_list',
    pendingList: 'pending_list',
    reports: 'reports',
    accounts: 'accounts',
    masters: 'masters',
    staff: 'staff',
    settings: 'settings',
    billing: 'billing',
    billingCounter: 'billing_counter',
    goldSavings: 'gold_savings',
    goldPurchase: 'gold_purchase',
    goldInventory: 'gold_inventory',
    goldSales: 'gold_sales'
  }
};

export default APP_CONFIG;
