/**
 * MRT Gold - Permission Keys & Module Access Registry
 */

export const PERMISSION_MODULES = [
  { key: 'dashboard', label: 'Dashboard Overview', desc: 'KPI cards, live gold ticker, analytics' },
  { key: 'masters', label: 'Masters Management', desc: 'Locations, bank associates, gold rates, jewels' },
  { key: 'customer', label: 'Customer Management', desc: 'e-KYC, customer registration, documents' },
  { key: 'entry', label: 'Pledge & Repledge Entry', desc: 'New loans, pawn ticketing, bank repledge' },
  { key: 'action_list', label: 'Action List Counter', desc: 'Fast OTC desk operations, top-up, repayments' },
  { key: 'pending_list', label: 'Pending & Auctions', desc: 'Overdue loans, legal notices, auction sales' },
  { key: 'reports', label: 'Financial & Audit Reports', desc: '12% Govt Audit, Gold Value Over, day book' },
  { key: 'accounts', label: 'Double-Entry Accounts', desc: 'Ledgers, cash/bank book, vouchers' },
  { key: 'staff', label: 'Staff & Security', desc: 'Staff roles, login hours, branch assignments' },
  { key: 'settings', label: 'System & Company Settings', desc: 'Company profile, print templates, telephony' }
];

export const PERMISSION_ACTIONS = ['view', 'create', 'edit', 'delete'];

export default {
  PERMISSION_MODULES,
  PERMISSION_ACTIONS
};
