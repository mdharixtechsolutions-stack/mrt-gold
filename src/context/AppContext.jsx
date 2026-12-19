import React, { createContext, useContext, useMemo } from 'react';

/**
 * MRT Gold Application Context
 * Exposes core session state, company book, and real-time refresh hooks
 */
const AppStateContext = createContext(null);

export function AppProvider({
  children,
  authUser,
  goldRates,
  selectedCompanyId,
  companies,
  onRefreshData,
  showToast
}) {
  const activeCompany = useMemo(() => {
    if (!companies || companies.length === 0) return null;
    if (selectedCompanyId === 'all') return null;
    return companies.find((c) => String(c.id) === String(selectedCompanyId)) || null;
  }, [companies, selectedCompanyId]);

  const value = useMemo(() => ({
    authUser,
    goldRates,
    selectedCompanyId,
    companies: companies || [],
    activeCompany,
    onRefreshData: onRefreshData || (() => {}),
    showToast: showToast || (() => {})
  }), [authUser, goldRates, selectedCompanyId, companies, activeCompany, onRefreshData, showToast]);

  return (
    <AppStateContext.Provider value={value}>
      {children}
    </AppStateContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    return {
      authUser: null,
      goldRates: null,
      selectedCompanyId: 'all',
      companies: [],
      activeCompany: null,
      onRefreshData: () => {},
      showToast: () => {}
    };
  }
  return ctx;
}
