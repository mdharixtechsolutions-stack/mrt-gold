/**
 * MRT Gold Single-Shop Multi-Company & Secret Masking Helpers
 */

export function getAllCompanies(store) {
  const list = Array.isArray(store?.companies) ? store.companies : [];
  if (list.length > 0) return list;
  const s = store?.settings || {};
  return [
    {
      id: 1,
      company_name: s.company_name || 'MRT Gold Gold Finance & Bankers',
      short_code: 'P360',
      tagline: s.tagline || 'Authorized Pawn Brokers & Refinance Bankers',
      address: s.address || 'No. 45, Bazaar Road, T. Nagar, Chennai - 600017',
      phone: s.phone || '+91 44 2434 5678',
      email: s.email || 'operations@MRT Gold.in',
      upi_id: s.upi_id || 'MRT Goldgold@upi',
      license_no: s.license_no || 'PB/CHN/2026/891',
      gst_no: s.gstin || '33AAACP3601K1Z5',
      logo_url: '',
      pledge_prefix: s.prefix_settings?.pledge_prefix || 'PKT',
      repledge_prefix: s.prefix_settings?.repledge_prefix || 'RPL',
      receipt_prefix: s.prefix_settings?.receipt_prefix || 'RCP',
      voucher_prefix: s.prefix_settings?.voucher_prefix || 'VCH',
      is_default: true,
      is_active: true
    }
  ];
}

export function getDefaultCompany(store) {
  const companies = getAllCompanies(store);
  return companies.find((c) => c.is_default && c.is_active !== false) || companies.find((c) => c.is_active !== false) || companies[0];
}

export function getCompanyById(store, companyId) {
  const numId = Number(companyId);
  if (!numId) return getDefaultCompany(store);
  const companies = getAllCompanies(store);
  return companies.find((c) => c.id === numId) || getDefaultCompany(store);
}

export function getAllowedCompanyIdsForUser(user, store) {
  const companies = getAllCompanies(store);
  const allIds = companies.map((c) => c.id);
  if (!user) return allIds;
  if (user.role === 'Super Admin') return allIds;

  if (Array.isArray(user.allowed_company_ids) && user.allowed_company_ids.length > 0) {
    const valid = user.allowed_company_ids
      .map((id) => Number(id))
      .filter((id) => allIds.includes(id));
    if (valid.length > 0) return valid;
  }

  if (user.role === 'Admin') return allIds;
  return [getDefaultCompany(store).id];
}

export function userCanAccessCompany(user, companyId, store) {
  const allowed = getAllowedCompanyIdsForUser(user, store);
  return allowed.includes(Number(companyId));
}

export function resolveEntryCompany(req, store, explicitCompanyId = null) {
  const user = req?.auth?.user || null;
  const allowedIds = getAllowedCompanyIdsForUser(user, store);
  const requestedId = explicitCompanyId !== null && explicitCompanyId !== undefined && explicitCompanyId !== ''
    ? Number(explicitCompanyId)
    : allowedIds[0] || getDefaultCompany(store).id;

  const company = getAllCompanies(store).find((c) => c.id === requestedId);
  if (!company) {
    return { error: 'Selected Company Account does not exist.', status: 400 };
  }
  if (!allowedIds.includes(company.id)) {
    return {
      error: `Access denied: Your staff account is not permitted to post entries under "${company.company_name}".`,
      status: 403
    };
  }
  return { company };
}

export function getEffectiveCompanyFilterIds(req, store) {
  const user = req?.auth?.user || null;
  const allowedIds = getAllowedCompanyIdsForUser(user, store);
  const rawQuery = String(req?.query?.company_id || '').trim().toLowerCase();

  if (!rawQuery || rawQuery === 'all') {
    return allowedIds;
  }

  const parsedId = Number(rawQuery);
  if (!Number.isFinite(parsedId) || parsedId <= 0) {
    return allowedIds;
  }

  if (!allowedIds.includes(parsedId)) {
    return [];
  }
  return [parsedId];
}

export function getEffectiveBranchFilterId(req) {
  const user = req?.auth?.user || null;
  if (!user) return null;

  const isAllBranches = user.role === 'Super Admin' || Boolean(user.all_branches);
  const assignedBranchId = Number(user.active_branch_id || user.branch_location_id || 1);

  // Branch-restricted staff can NEVER escape their assigned branch via query params
  if (!isAllBranches) {
    return assignedBranchId;
  }

  const rawBranch = String(req?.query?.branch_id || '').trim().toLowerCase();
  if (!rawBranch) return null; // Super Admin / all_branches without filter sees all branches
  if (rawBranch === 'all') return null;

  const parsed = Number(rawBranch);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function assertBranchAccess(record, req) {
  const user = req?.auth?.user || null;
  if (!user) return true;
  if (user.role === 'Super Admin' || Boolean(user.all_branches)) return true;
  const userBranchId = Number(user.active_branch_id || user.branch_location_id || 1);
  const recordBranchId = Number(record?.branch_location_id || record?.branch_id || 1);
  return userBranchId === recordBranchId;
}

export function filterListByCompany(list, req, store, options = { branchScoped: true }) {
  const allowedIds = getEffectiveCompanyFilterIds(req, store);
  const defaultId = getDefaultCompany(store).id;
  if (allowedIds.length === 0) return [];

  const targetBranchId = options?.branchScoped !== false ? getEffectiveBranchFilterId(req) : null;

  return (Array.isArray(list) ? list : []).filter((item) => {
    const cid = Number(item?.company_id) || defaultId;
    if (!allowedIds.includes(cid)) return false;

    if (targetBranchId !== null) {
      const itemBranchId = Number(item?.branch_location_id || item?.branch_id || 1);
      if (itemBranchId !== targetBranchId) return false;
    }
    return true;
  });
}

export function findCompanyLedger(ledgers, companyId, matcherFn) {
  const list = Array.isArray(ledgers) ? ledgers : [];
  const cid = Number(companyId) || 1;
  const exact = list.find((l) => (Number(l.company_id) || 1) === cid && matcherFn(l));
  if (exact) return exact;
  return list.find((l) => matcherFn(l)) || null;
}

export function maskSecret(value) {
  const str = String(value || '').trim();
  if (!str) return '';
  if (str.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(10, str.length - 4))}${str.slice(-4)}`;
}
