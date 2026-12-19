import { Router } from 'express';
import { getStore } from '../db.js';
import { filterListByCompany } from '../utils/companyUtils.js';

const router = Router();

router.get('/', (req, res) => {
  try {
    const store = getStore();

    const scopedCustomers = filterListByCompany(store.customers || [], req, store);
    const totalCustomers = scopedCustomers.length;
    const companyPledges = filterListByCompany(store.pledges || [], req, store);
    const allPledges = companyPledges.filter((p) => p.status !== 'cancelled' && p.bill_status !== 'cancelled');
    const activePledges = allPledges.filter(p => p.status === 'active');
    const repledgedPledges = allPledges.filter(p => p.status === 'repledged');
    const closedPledges = allPledges.filter(p => p.status === 'closed');

    const totalDisbursed = allPledges.reduce((sum, p) => sum + Number(p.loan_amount || 0), 0);
    const activePrincipalOutstanding = [...activePledges, ...repledgedPledges].reduce(
      (sum, p) => sum + Number(p.current_principal_balance || 0), 
      0
    );

    // Total gold weights
    const totalGoldGramsInVault = activePledges.reduce((sum, p) => sum + Number(p.net_weight || 0), 0);
    const totalGoldGramsInBanks = repledgedPledges.reduce((sum, p) => sum + Number(p.net_weight || 0), 0);
    const totalGoldAllGrams = totalGoldGramsInVault + totalGoldGramsInBanks;

    // Repledge metrics (filtered by active Company selection)
    const allRepledges = filterListByCompany(store.repledges || [], req, store);
    const activeRepledges = allRepledges.filter(r => r.status === 'active');
    const closedRepledges = allRepledges.filter(r => r.status !== 'active');
    const totalBankRefinanced = activeRepledges.reduce((sum, r) => sum + Number(r.bank_loan_amount || 0), 0);
    
    // Spread calculation
    let totalMonthlyBankCost = 0;
    let totalMonthlyCustomerRevenue = 0;

    activeRepledges.forEach(r => {
      const pl = allPledges.find(p => p.id === r.pledge_id);
      const bankCost = (Number(r.bank_loan_amount) * (Number(r.bank_interest_rate_pa) / 100)) / 12;
      const custRev = pl 
        ? Number(pl.current_principal_balance) * (Number(pl.interest_rate_monthly) / 100)
        : (Number(r.bank_loan_amount) * (Number(r.customer_interest_rate_pa) / 100)) / 12;
      
      totalMonthlyBankCost += bankCost;
      totalMonthlyCustomerRevenue += custRev;
    });

    const netMonthlyRepledgeSpread = Math.round(totalMonthlyCustomerRevenue - totalMonthlyBankCost);

    // Repayments & Today Collection breakdown (filtered by active Company, exclude cancelled receipts)
    const allRepayments = filterListByCompany(store.repayments || [], req, store).filter((r) => r.bill_status !== 'cancelled');
    const todayStr = new Date().toISOString().split('T')[0];
    const todayRepayments = allRepayments.filter(r => String(r.payment_date || r.created_at || '').slice(0, 10) === todayStr);
    const todayPrincipalCollected = todayRepayments.reduce((sum, r) => sum + Number(r.principal_paid || 0), 0);
    const todayInterestCollected = todayRepayments.reduce((sum, r) => sum + Number(r.interest_paid || 0), 0);
    const todayTotalCollected = todayPrincipalCollected + todayInterestCollected;

    const totalPrincipalCollected = allRepayments.reduce((sum, r) => sum + Number(r.principal_paid || 0), 0);
    const totalInterestCollected = allRepayments.reduce((sum, r) => sum + Number(r.interest_paid || 0), 0);

    // Cash in Hand & Bank Balance (directly synchronized with company-filtered Chart of Accounts ledgers)
    const ledgers = filterListByCompany(store.ledgers || [], req, store, { branchScoped: false });
    const cashLedgers = ledgers.filter((l) =>
      String(l.name || '').toLowerCase().includes('cash') ||
      String(l.group || '').toLowerCase() === 'cash-in-hand'
    );
    const bankLedgers = ledgers.filter((l) =>
      String(l.group || '').toLowerCase().includes('bank') ||
      (String(l.type || '') === 'Asset' && String(l.name || '').toLowerCase().includes('bank'))
    );

    const cashBalance = Math.round(cashLedgers.reduce((sum, l) => sum + Number(l.current_balance || 0), 0));
    const bankBalance = Math.round(bankLedgers.reduce((sum, l) => sum + Number(l.current_balance || 0), 0));

    // Overdue & Auctions list counts
    const today = new Date();
    const overduePledges = allPledges.filter(p => {
      if (p.status === 'closed' || p.status === 'auctioned' || p.status === 'cancelled') return false;
      return new Date(p.due_date) < today;
    });
    const auctionEligiblePledges = overduePledges.filter(p => {
      const daysPast = Math.floor((today - new Date(p.due_date)) / (1000 * 60 * 60 * 24));
      return daysPast > 90;
    });

    // Live Gold Rate Market-Drop & LTV Breach Alerts
    const goldRates = store.goldRates || {};
    const safeLtvThreshold = Number(goldRates.safeLtvThreshold || 75);
    const delta22k = Number(goldRates.rate22k || 7200) - Number(goldRates.previousRate22k || goldRates.rate22k || 7200);
    const prev22 = Number(goldRates.previousRate22k || goldRates.rate22k || 7200);
    const dropPercent22k = prev22 > 0 ? Number(((delta22k / prev22) * 100).toFixed(2)) : 0;
    const isMarketDrop = delta22k < 0;

    const openPledges = [...activePledges, ...repledgedPledges];
    const ltvEvaluations = openPledges.map((p) => {
      const purity = String(p.purity_karat || '22K').toUpperCase();
      const liveRate = purity.includes('24')
        ? Number(goldRates.rate24k || 7850)
        : purity.includes('18')
          ? Number(goldRates.rate18k || 5890)
          : Number(goldRates.rate22k || 7200);
      const liveVal = Math.round(Number(p.net_weight || 0) * liveRate);
      const principal = Number(p.current_principal_balance ?? p.loan_amount ?? 0);
      const liveLtv = liveVal > 0 ? Number(((principal / liveVal) * 100).toFixed(1)) : 0;
      const cust = (store.customers || []).find((c) => c.id === p.customer_id);
      return {
        id: p.id,
        pledge_no: p.pledge_no,
        customer_name: cust?.full_name || 'Unknown',
        customer_phone: cust?.phone || '',
        net_weight: Number(p.net_weight || 0),
        purity_karat: p.purity_karat || '22K',
        principal,
        live_valuation: liveVal,
        live_ltv: liveLtv,
        original_ltv: Number(p.ltv_percent || 75)
      };
    });

    const breachedPledges = ltvEvaluations
      .filter((e) => e.live_ltv > safeLtvThreshold)
      .sort((a, b) => b.live_ltv - a.live_ltv);
    const warningPledges = ltvEvaluations.filter(
      (e) => e.live_ltv >= safeLtvThreshold - 3 && e.live_ltv <= safeLtvThreshold
    );
    const highestLtv = ltvEvaluations.length > 0 ? Math.max(...ltvEvaluations.map((e) => e.live_ltv)) : 0;

    // Day-End Closing Status
    const todayClosing = (store.dayClosings || []).find((c) => c.close_date === todayStr) || null;
    const latestClosing = (store.dayClosings || [])[0] || null;

    // Vault Audit Live Summary
    const auditState = store.vaultAuditState || {};
    const auditMatched = activePledges.filter((p) => auditState[p.id]?.status === 'verified').length;
    const auditMissing = activePledges.filter((p) => auditState[p.id]?.status === 'missing').length;

    // Gold Savings, Inventory, Purchases & Sales Live Summary
    const tradeTodayStr = new Date().toISOString().slice(0, 10);
    const todaySavingsCollection = (store.savings_installments || [])
      .filter((i) => i.payment_date === tradeTodayStr)
      .reduce((sum, i) => sum + Number(i.amount || 0), 0);
    const totalSavingsLiability = (store.savings_enrollments || [])
      .filter((e) => e.status !== 'REDEEMED')
      .reduce((sum, e) => sum + Number(e.paid_amount || 0), 0);
    const inStockItems = (store.gold_inventory || []).filter((i) => i.status === 'IN_STOCK');
    const liveStockCount = inStockItems.length;
    const liveStockWeightGrams = Number(
      inStockItems.reduce((sum, i) => sum + Number(i.net_weight || 0), 0).toFixed(3)
    );
    const todayGoldSales = (store.gold_sales || [])
      .filter((s) => s.sale_date === tradeTodayStr)
      .reduce((sum, s) => sum + Number(s.net_payable || 0), 0);
    const todayGoldPurchases = (store.gold_purchases || [])
      .filter((p) => p.purchase_date === tradeTodayStr)
      .reduce((sum, p) => sum + Number(p.grand_total || 0), 0);

    res.json({
      todaySavingsCollection,
      totalSavingsLiability,
      liveStockCount,
      liveStockWeightGrams,
      todayGoldSales,
      todayGoldPurchases,
      totalCustomers,
      totalPledgesCount: allPledges.length,
      activePledgesCount: activePledges.length,
      repledgedCount: repledgedPledges.length,
      closedPledgesCount: closedPledges.length,
      auctionedPledgesCount: allPledges.filter((p) => p.status === 'auctioned').length,
      activeRepledgesCount: activeRepledges.length,
      closedRepledgesCount: closedRepledges.length,
      overdueCount: overduePledges.length,
      auctionEligibleCount: auctionEligiblePledges.length,
      completedAuctionsCount: (store.auctions || []).length,
      totalDisbursed,
      activePrincipalOutstanding,
      cashBalance,
      bankBalance,
      todayPrincipalCollected,
      todayInterestCollected,
      todayTotalCollected,
      totalPrincipalCollected,
      totalInterestCollected,
      totalGoldGramsInVault: Number(totalGoldGramsInVault.toFixed(3)),
      totalGoldGramsInBanks: Number(totalGoldGramsInBanks.toFixed(3)),
      totalGoldAllGrams: Number(totalGoldAllGrams.toFixed(3)),
      totalBankRefinanced,
      netMonthlyRepledgeSpread,
      goldRates: store.goldRates,
      ltvAlerts: {
        safeLtvThreshold,
        delta22k,
        dropPercent22k,
        isMarketDrop,
        breachedCount: breachedPledges.length,
        warningCount: warningPledges.length,
        highestLtv,
        breachedPledges: breachedPledges.slice(0, 6)
      },
      dayCloseStatus: {
        todayDate: todayStr,
        isTodayLocked: todayClosing?.status === 'locked',
        todayVariance: todayClosing ? todayClosing.variance : null,
        todayVarianceStatus: todayClosing ? todayClosing.variance_status : 'open',
        lastClosedDate: latestClosing?.close_date || null,
        lastClosedBy: latestClosing?.closed_by || null
      },
      vaultAuditSummary: {
        totalVaultPackets: activePledges.length,
        matchedCount: auditMatched,
        missingCount: auditMissing,
        unverifiedCount: Math.max(0, activePledges.length - auditMatched - auditMissing)
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute dashboard stats' });
  }
});

export default router;
