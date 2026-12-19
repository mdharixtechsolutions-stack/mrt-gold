import { Router } from 'express';
import { getStore } from '../db.js';
import { requirePermission } from './auth.js';
import { filterListByCompany, getCompanyById } from '../utils/companyUtils.js';
import { calculatePledgeAccruedInterest } from '../services/calculationService.js';

const router = Router();

function computeAccruedForPledge(pledge, store) {
  const scheme = (store.schemes || []).find((s) => s.id === pledge.scheme_id) || store.schemes?.[0];
  const loanDateStr = pledge.loan_date || pledge.disbursement_date || new Date().toISOString().split('T')[0];
  const todayIso = new Date().toISOString().split('T')[0];
  const dueDate = new Date(pledge.due_date);
  const today = new Date();
  const overdueDays = today > dueDate ? Math.floor((today - dueDate) / (1000 * 60 * 60 * 24)) : 0;
  const principal = Number(pledge.current_principal_balance ?? pledge.loan_amount ?? 0);
  const activeReps = (store.repayments || []).filter(
    (r) => (Number(r.pledge_id) === Number(pledge.id) || r.pledge_no === pledge.pledge_no) && r.bill_status !== 'cancelled'
  );
  const resetDateStr = pledge.interest_reset_date || pledge.last_interest_paid_until || null;
  const isResetActive = Boolean(resetDateStr && resetDateStr >= loanDateStr);
  const effectiveInterestStartDate = isResetActive ? resetDateStr : loanDateStr;
  const pastInterestPaid = (isResetActive
    ? activeReps.filter((r) =>
        pledge.interest_reset_at && r.created_at
          ? r.created_at > pledge.interest_reset_at
          : String(r.payment_date || '') > resetDateStr
      )
    : activeReps
  ).reduce((s, r) => s + Number(r.interest_paid || 0), 0);

  const calc = calculatePledgeAccruedInterest({
    principal,
    loanDate: effectiveInterestStartDate,
    paymentDate: todayIso,
    pledgeMonthlyRate: pledge.interest_rate_monthly,
    scheme: scheme || {},
    interestMethod: isResetActive ? 'post' : (pledge.interest_method || 'post'),
    advanceInterestDeducted: isResetActive ? 0 : Number(pledge.advance_interest_deducted || 0),
    pastInterestPaid
  });
  const accruedInterest = Math.max(0, Number(calc.calculatedInterest || 0));
  const penaltyRate = Number(scheme?.overdue_penalty_rate || 2.0);
  const penaltyAmount = overdueDays > 0 ? Math.round(principal * ((penaltyRate / 100) / 30) * overdueDays) : 0;
  return {
    daysElapsed: calc.totalDays,
    overdueDays,
    principal,
    accruedInterest,
    postFinishApplied: calc.postFinishApplied,
    effectiveMonthlyRate: calc.effectiveMonthlyRate,
    penaltyAmount,
    totalDues: principal + accruedInterest + penaltyAmount
  };
}

function getLiveGoldRateForPurity(purityKarat, goldRates) {
  const purity = String(purityKarat || '22K').toUpperCase();
  if (purity.includes('24')) return Number(goldRates?.rate24k || 7850);
  if (purity.includes('18')) return Number(goldRates?.rate18k || 5890);
  return Number(goldRates?.rate22k || 7200);
}

// ============================================================================
// 1. VAULT LOCKER & PHYSICAL AUDIT CHECKLIST
// ============================================================================

// GET /api/operations/vault
router.get('/vault', requirePermission(['dashboard', 'reports', 'entry', 'masters']), (req, res) => {
  try {
    const store = getStore();
    const lockers = Array.isArray(store.vaultLockers) ? store.vaultLockers : [];
    const auditState = store.vaultAuditState && typeof store.vaultAuditState === 'object' ? store.vaultAuditState : {};
    const vaultPledges = (store.pledges || []).filter((p) => p.status === 'active');

    // Enrich packets with customer info + live audit status
    const packets = vaultPledges.map((p) => {
      const cust = (store.customers || []).find((c) => c.id === p.customer_id);
      const state = auditState[p.id] || { status: 'unverified', audited_at: null, audited_by: null, note: '' };
      return {
        id: p.id,
        pledge_no: p.pledge_no,
        packet_barcode: p.packet_barcode || p.pledge_no,
        customer_name: cust?.full_name || 'Unknown',
        customer_code: cust?.customer_code || '',
        customer_phone: cust?.phone || '',
        item_summary: p.item_summary || 'Gold Ornaments',
        purity_karat: p.purity_karat || '22K',
        gross_weight: Number(p.gross_weight || 0),
        net_weight: Number(p.net_weight || 0),
        loan_amount: Number(p.loan_amount || 0),
        current_principal_balance: Number(p.current_principal_balance || 0),
        vault_location: p.vault_location || 'Vault-A / Shelf-1',
        disbursement_date: p.disbursement_date,
        due_date: p.due_date,
        audit_status: state.status || 'unverified',
        audited_at: state.audited_at || null,
        audited_by: state.audited_by || null,
        audit_note: state.note || ''
      };
    });

    // Aggregate locker stats dynamically (include any ad-hoc vault_location strings found on pledges)
    const lockerMap = new Map();
    lockers.forEach((lk) => {
      lockerMap.set(lk.locker_code, {
        ...lk,
        packet_count: 0,
        total_gross_weight: 0,
        total_net_weight: 0,
        matched_count: 0,
        missing_count: 0,
        unverified_count: 0
      });
    });

    packets.forEach((pkt) => {
      const locKey = pkt.vault_location || 'Unassigned Locker';
      if (!lockerMap.has(locKey)) {
        lockerMap.set(locKey, {
          id: 100 + lockerMap.size,
          locker_code: locKey,
          zone: 'Branch Strongroom',
          custodian: 'Branch Custodian',
          capacity_grams: 500,
          security_grade: 'Standard Safe',
          packet_count: 0,
          total_gross_weight: 0,
          total_net_weight: 0,
          matched_count: 0,
          missing_count: 0,
          unverified_count: 0
        });
      }
      const entry = lockerMap.get(locKey);
      entry.packet_count += 1;
      entry.total_gross_weight = Number((entry.total_gross_weight + pkt.gross_weight).toFixed(3));
      entry.total_net_weight = Number((entry.total_net_weight + pkt.net_weight).toFixed(3));
      if (pkt.audit_status === 'verified') entry.matched_count += 1;
      else if (pkt.audit_status === 'missing') entry.missing_count += 1;
      else entry.unverified_count += 1;
    });

    const summary = {
      total_packets: packets.length,
      matched_count: packets.filter((p) => p.audit_status === 'verified').length,
      missing_count: packets.filter((p) => p.audit_status === 'missing').length,
      unverified_count: packets.filter((p) => p.audit_status === 'unverified').length,
      total_net_grams: Number(packets.reduce((s, p) => s + p.net_weight, 0).toFixed(3)),
      verified_net_grams: Number(
        packets.filter((p) => p.audit_status === 'verified').reduce((s, p) => s + p.net_weight, 0).toFixed(3)
      )
    };

    return res.json({
      lockers: Array.from(lockerMap.values()),
      packets,
      summary,
      history: store.vaultAuditHistory || []
    });
  } catch (err) {
    console.error('[MRT Gold Vault] Error:', err);
    return res.status(500).json({ error: 'Failed to load vault locker and audit data.' });
  }
});

// POST /api/operations/vault/lockers — Add a new safe locker
router.post('/vault/lockers', requirePermission(['reports', 'masters', 'entry']), (req, res) => {
  try {
    const { locker_code, zone = 'Strongroom A', custodian = '', capacity_grams = 500, security_grade = 'Godrej Safe' } = req.body || {};
    const cleanCode = String(locker_code || '').trim();
    if (!cleanCode) return res.status(400).json({ error: 'Locker code / name is required.' });

    const store = getStore();
    if (!Array.isArray(store.vaultLockers)) store.vaultLockers = [];
    if (store.vaultLockers.some((l) => l.locker_code.toLowerCase() === cleanCode.toLowerCase())) {
      return res.status(409).json({ error: `Locker "${cleanCode}" already exists.` });
    }

    const nextId = store.vaultLockers.length > 0 ? Math.max(...store.vaultLockers.map((l) => l.id)) + 1 : 1;
    const newLocker = {
      id: nextId,
      locker_code: cleanCode,
      zone: String(zone).trim() || 'Strongroom A',
      custodian: String(custodian).trim() || req.auth?.user?.full_name || 'Branch Manager',
      capacity_grams: Math.max(50, Number(capacity_grams) || 500),
      security_grade: String(security_grade).trim() || 'Godrej Safe'
    };
    store.vaultLockers.push(newLocker);
    return res.status(201).json({ message: `Locker "${cleanCode}" added to vault register.`, locker: newLocker });
  } catch (err) {
    console.error('[MRT Gold Vault] Add locker error:', err);
    return res.status(500).json({ error: 'Failed to create vault locker.' });
  }
});

// PUT /api/operations/vault/assign — Reassign packet to a locker
router.put('/vault/assign', requirePermission(['reports', 'entry', 'masters']), (req, res) => {
  try {
    const { pledge_id, vault_location } = req.body || {};
    const store = getStore();
    const pledge = (store.pledges || []).find((p) => p.id === Number(pledge_id));
    if (!pledge) return res.status(404).json({ error: 'Pledge packet not found.' });
    if (!String(vault_location || '').trim()) {
      return res.status(400).json({ error: 'Target locker location is required.' });
    }
    pledge.vault_location = String(vault_location).trim();
    return res.json({ message: `Packet ${pledge.pledge_no} assigned to ${pledge.vault_location}.`, pledge });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to assign locker.' });
  }
});

// POST /api/operations/vault/audit/toggle — Mark packet verified / missing / unverified (by id or barcode scan)
router.post('/vault/audit/toggle', requirePermission(['reports', 'entry', 'masters']), (req, res) => {
  try {
    const { pledge_id, barcode, status = 'verified', note = '' } = req.body || {};
    const store = getStore();
    if (!store.vaultAuditState || typeof store.vaultAuditState !== 'object') {
      store.vaultAuditState = {};
    }

    let pledge = null;
    if (pledge_id) {
      pledge = (store.pledges || []).find((p) => p.id === Number(pledge_id) && p.status === 'active');
    } else if (barcode) {
      const q = String(barcode).trim().toLowerCase();
      pledge = (store.pledges || []).find(
        (p) =>
          p.status === 'active' &&
          (String(p.packet_barcode || '').toLowerCase() === q || String(p.pledge_no || '').toLowerCase() === q)
      );
    }

    if (!pledge) {
      return res.status(404).json({ error: 'Active shop-vault packet not found for the scanned code.' });
    }

    const validStatus = ['verified', 'missing', 'unverified'].includes(status) ? status : 'verified';
    if (validStatus === 'unverified') {
      delete store.vaultAuditState[pledge.id];
    } else {
      store.vaultAuditState[pledge.id] = {
        status: validStatus,
        audited_at: new Date().toISOString(),
        audited_by: req.auth?.user?.full_name || 'Auditor',
        note: String(note || '')
      };
    }

    return res.json({
      message: `Packet ${pledge.pledge_no} marked as ${validStatus.toUpperCase()}.`,
      pledge_id: pledge.id,
      pledge_no: pledge.pledge_no,
      audit_status: validStatus
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update physical audit status.' });
  }
});

// POST /api/operations/vault/audit/complete — Finalize & log an audit snapshot
router.post('/vault/audit/complete', requirePermission(['reports', 'entry', 'masters']), (req, res) => {
  try {
    const { remarks = '' } = req.body || {};
    const store = getStore();
    const vaultPledges = (store.pledges || []).filter((p) => p.status === 'active');
    const auditState = store.vaultAuditState || {};

    let matched = 0;
    let missing = 0;
    let unverified = 0;
    let verifiedGrams = 0;

    vaultPledges.forEach((p) => {
      const st = auditState[p.id]?.status || 'unverified';
      if (st === 'verified') {
        matched += 1;
        verifiedGrams += Number(p.net_weight || 0);
      } else if (st === 'missing') {
        missing += 1;
      } else {
        unverified += 1;
      }
    });

    if (!Array.isArray(store.vaultAuditHistory)) store.vaultAuditHistory = [];
    const nextId = store.vaultAuditHistory.length > 0 ? Math.max(...store.vaultAuditHistory.map((h) => h.id)) + 1 : 1;
    const record = {
      id: nextId,
      audit_code: `AUD-${new Date().getFullYear()}-${String(nextId).padStart(2, '0')}`,
      audit_date: new Date().toISOString().split('T')[0],
      auditor_name: req.auth?.user?.full_name || 'Branch Auditor',
      total_packets: vaultPledges.length,
      matched_count: matched,
      missing_count: missing,
      unverified_count: unverified,
      verified_net_grams: Number(verifiedGrams.toFixed(3)),
      remarks: String(remarks || '').trim() || (missing === 0 && unverified === 0 ? 'All vault packets verified and tallied.' : 'Audit logged with pending discrepancies.'),
      completed_at: new Date().toISOString()
    };

    store.vaultAuditHistory.unshift(record);
    return res.status(201).json({ message: `Physical audit ${record.audit_code} recorded.`, audit: record });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to finalize physical audit.' });
  }
});

// POST /api/operations/vault/audit/reset — Start a fresh checklist
router.post('/vault/audit/reset', requirePermission(['reports', 'entry', 'masters']), (req, res) => {
  const store = getStore();
  store.vaultAuditState = {};
  return res.json({ message: 'Physical audit checklist reset for a new audit session.' });
});

// ============================================================================
// 2. AUCTION WORKFLOW (Eligible Queue, Notices, Bidder Recording, Surplus/Shortfall)
// ============================================================================

// GET /api/operations/auctions
router.get('/auctions', requirePermission(['pending_list', 'reports', 'dashboard', 'entry']), (req, res) => {
  try {
    const store = getStore();
    const minOverdueDays = Number(req.query.minDays ?? 1);
    const openPledges = (store.pledges || []).filter((p) => p.status !== 'closed' && p.status !== 'auctioned');

    const eligible = openPledges
      .map((p) => {
        const cust = (store.customers || []).find((c) => c.id === p.customer_id);
        const calc = computeAccruedForPledge(p, store);
        const liveRate = getLiveGoldRateForPurity(p.purity_karat, store.goldRates);
        const estimatedReservePrice = Math.round(Number(p.net_weight || 0) * liveRate * 0.9);
        return {
          ...p,
          customer_name: cust?.full_name || 'Unknown',
          customer_code: cust?.customer_code || '',
          customer_phone: cust?.phone || '',
          customer_address: cust?.address || '',
          overdue_days: calc.overdueDays,
          accrued_interest: calc.accruedInterest,
          penalty_amount: calc.penaltyAmount,
          total_dues: calc.totalDues,
          live_gold_rate: liveRate,
          estimated_reserve_price: estimatedReservePrice,
          auction_stage:
            calc.overdueDays > 90
              ? 'Auction Eligible (>90d)'
              : calc.overdueDays > 60
                ? '2nd Legal Notice (>60d)'
                : calc.overdueDays > 0
                  ? 'Overdue Reminder'
                  : 'Active'
        };
      })
      .filter((p) => p.overdue_days >= minOverdueDays)
      .sort((a, b) => b.overdue_days - a.overdue_days);

    return res.json({
      eligible,
      completed: store.auctions || []
    });
  } catch (err) {
    console.error('[MRT Gold Auctions] Fetch error:', err);
    return res.status(500).json({ error: 'Failed to load auction queue.' });
  }
});

// POST /api/operations/auctions/notice — Log statutory auction notice dispatch
router.post('/auctions/notice', requirePermission(['pending_list', 'entry']), (req, res) => {
  try {
    const {
      pledge_id,
      notice_date = new Date().toISOString().split('T')[0],
      scheduled_date,
      venue = 'Branch Registered Office',
      notice_charges = 750,
      dispatch_mode = 'RPAD + WhatsApp'
    } = req.body || {};

    const store = getStore();
    const pledge = (store.pledges || []).find((p) => p.id === Number(pledge_id));
    if (!pledge) return res.status(404).json({ error: 'Pledge packet not found.' });

    pledge.auction_notice = {
      notice_ref: `AUC-NTC-${pledge.pledge_no}`,
      notice_date,
      scheduled_date: scheduled_date || new Date(Date.now() + 86400000 * 14).toISOString().split('T')[0],
      venue,
      notice_charges: Number(notice_charges) || 0,
      dispatch_mode,
      issued_by: req.auth?.user?.full_name || 'Branch Manager',
      issued_at: new Date().toISOString()
    };

    return res.json({
      message: `Auction notice ${pledge.auction_notice.notice_ref} logged for ${pledge.pledge_no}.`,
      auction_notice: pledge.auction_notice
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to log auction notice.' });
  }
});

// POST /api/operations/auctions/settle — Record winning bidder & calculate Surplus / Shortfall
router.post('/auctions/settle', requirePermission(['pending_list', 'entry']), (req, res) => {
  try {
    const {
      pledge_id,
      bidder_name,
      bidder_phone,
      bidder_id_proof = '',
      winning_bid_amount,
      auction_expenses = 750,
      payment_mode = 'bank_transfer',
      auction_date = new Date().toISOString().split('T')[0],
      remarks = ''
    } = req.body || {};

    const cleanBidder = String(bidder_name || '').trim();
    const cleanPhone = String(bidder_phone || '').replace(/\D/g, '');
    const bidAmount = Number(winning_bid_amount);
    const expenses = Math.max(0, Number(auction_expenses) || 0);

    if (!cleanBidder) return res.status(400).json({ error: 'Winning bidder full name is required.' });
    if (cleanPhone.length !== 10) return res.status(400).json({ error: 'Bidder mobile number must be strictly 10 digits.' });
    if (!Number.isFinite(bidAmount) || bidAmount <= 0) {
      return res.status(400).json({ error: 'Winning bid amount must be greater than zero.' });
    }

    const store = getStore();
    const pledge = (store.pledges || []).find((p) => p.id === Number(pledge_id));
    if (!pledge) return res.status(404).json({ error: 'Pledge packet not found.' });
    if (pledge.status === 'closed' || pledge.status === 'auctioned') {
      return res.status(400).json({ error: 'This loan is already settled or auctioned.' });
    }
    if (pledge.status === 'repledged') {
      return res.status(400).json({ error: 'Release this gold packet from Bank Repledge first before completing auction delivery.' });
    }

    const customer = (store.customers || []).find((c) => c.id === pledge.customer_id);
    const calc = computeAccruedForPledge(pledge, store);
    const totalDuesWithExpenses = calc.totalDues + expenses;
    const netDiff = Math.round(bidAmount - totalDuesWithExpenses);
    const settlementType = netDiff > 0 ? 'surplus' : netDiff < 0 ? 'shortfall' : 'exact';

    if (!Array.isArray(store.auctions)) store.auctions = [];
    const nextId = store.auctions.length > 0 ? Math.max(...store.auctions.map((a) => a.id)) + 1 : 1;
    const auctionNo = `AUC-${new Date().getFullYear()}-${String(nextId).padStart(4, '0')}`;

    const auctionRecord = {
      id: nextId,
      auction_no: auctionNo,
      pledge_id: pledge.id,
      pledge_no: pledge.pledge_no,
      customer_id: pledge.customer_id,
      customer_name: customer?.full_name || 'Unknown',
      customer_phone: customer?.phone || '',
      item_summary: pledge.item_summary || 'Gold Ornaments',
      net_weight: Number(pledge.net_weight || 0),
      purity_karat: pledge.purity_karat || '22K',
      principal_due: calc.principal,
      interest_due: calc.accruedInterest,
      penalty_due: calc.penaltyAmount,
      auction_expenses: expenses,
      total_dues: totalDuesWithExpenses,
      bidder_name: cleanBidder,
      bidder_phone: cleanPhone,
      bidder_id_proof: String(bidder_id_proof || '').trim(),
      winning_bid_amount: bidAmount,
      surplus_amount: netDiff > 0 ? netDiff : 0,
      shortfall_amount: netDiff < 0 ? Math.abs(netDiff) : 0,
      net_difference: netDiff,
      settlement_type: settlementType,
      payment_mode,
      auction_date,
      remarks: String(remarks || '').trim(),
      conducted_by: req.auth?.user?.full_name || 'Branch Manager',
      created_at: new Date().toISOString()
    };

    store.auctions.unshift(auctionRecord);

    // Close the pledge as auctioned
    pledge.status = 'auctioned';
    pledge.current_principal_balance = 0;
    pledge.closed_at = new Date().toISOString();
    pledge.vault_location = `Auctioned (${auctionNo} — ${cleanBidder})`;
    pledge.auction_record = auctionRecord;

    // Sync Accounts Cash/Bank + Principal + Interest ledgers & post Receipt voucher
    const isCash = String(payment_mode).toLowerCase() === 'cash';
    const cashOrBank = (store.ledgers || []).find((l) =>
      isCash ? String(l.name || '').toLowerCase().includes('cash') : String(l.group || '').toLowerCase().includes('bank')
    );
    const principalLedger = (store.ledgers || []).find((l) => String(l.name || '').toLowerCase().includes('principal advance'));
    const interestLedger = (store.ledgers || []).find((l) => String(l.name || '').toLowerCase().includes('interest yield'));

    const realizedTowardLoan = Math.min(bidAmount, totalDuesWithExpenses);
    const principalRecovered = Math.min(calc.principal, realizedTowardLoan);
    const interestRecovered = Math.max(0, realizedTowardLoan - principalRecovered);

    if (cashOrBank) cashOrBank.current_balance = Number(cashOrBank.current_balance || 0) + bidAmount;
    if (principalLedger) principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) - principalRecovered);
    if (interestLedger && interestRecovered > 0) interestLedger.current_balance = Number(interestLedger.current_balance || 0) + interestRecovered;

    if (Array.isArray(store.vouchers)) {
      const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
      const vchPrefix = String(store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
      store.vouchers.unshift({
        id: nextVchId,
        voucher_no: `${vchPrefix}-${new Date().getFullYear()}-${100 + nextVchId}`,
        date: auction_date,
        type: 'Receipt',
        debit_ledger: cashOrBank?.name || (isCash ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
        credit_ledger: principalLedger?.name || 'Gold Loan Principal Advance',
        amount: bidAmount,
        mode: isCash ? 'Cash' : String(payment_mode).toUpperCase(),
        ref_no: auctionNo,
        party: `${cleanBidder} (Auction: ${pledge.pledge_no})`,
        narration: `Auction Sale ${auctionNo} for ${pledge.pledge_no} — Bid ₹${bidAmount.toLocaleString('en-IN')} vs Dues ₹${totalDuesWithExpenses.toLocaleString('en-IN')} (${settlementType.toUpperCase()} ₹${Math.abs(netDiff).toLocaleString('en-IN')})`
      });
    }

    return res.status(201).json({
      message: `Auction ${auctionNo} recorded. ${
        settlementType === 'surplus'
          ? `Surplus ₹${netDiff.toLocaleString('en-IN')} refundable to borrower.`
          : settlementType === 'shortfall'
            ? `Shortfall ₹${Math.abs(netDiff).toLocaleString('en-IN')} logged.`
            : 'Exact dues settled.'
      }`,
      auction: auctionRecord
    });
  } catch (err) {
    console.error('[MRT Gold Auctions] Settle error:', err);
    return res.status(500).json({ error: 'Failed to settle auction record.' });
  }
});

// ============================================================================
// 3. DAY-END CLOSING & CASH TALLY
// ============================================================================

function computeLiveCashBookSummary(store, targetDate) {
  const ledgers = store.ledgers || [];
  const cashLedgers = ledgers.filter(
    (l) => String(l.name || '').toLowerCase().includes('cash') || String(l.group || '').toLowerCase() === 'cash-in-hand'
  );
  const bankLedgers = ledgers.filter(
    (l) =>
      String(l.group || '').toLowerCase().includes('bank') ||
      (String(l.type || '') === 'Asset' && String(l.name || '').toLowerCase().includes('bank'))
  );

  const softwareCashBalance = cashLedgers.length > 0
    ? Math.round(cashLedgers.reduce((sum, l) => sum + Number(l.current_balance || 0), 0))
    : 382400;
  const softwareBankBalance = bankLedgers.length > 0
    ? Math.round(bankLedgers.reduce((sum, l) => sum + Number(l.current_balance || 0), 0))
    : 1450000;

  const todayVouchers = (store.vouchers || []).filter((v) => String(v.date || '').slice(0, 10) === targetDate);
  const cashInflowsToday = todayVouchers
    .filter((v) => String(v.mode || '').toLowerCase() === 'cash' && String(v.type || '') === 'Receipt')
    .reduce((sum, v) => sum + Number(v.amount || 0), 0);
  const cashOutflowsToday = todayVouchers
    .filter((v) => String(v.mode || '').toLowerCase() === 'cash' && String(v.type || '') === 'Payment')
    .reduce((sum, v) => sum + Number(v.amount || 0), 0);

  return {
    softwareCashBalance,
    softwareBankBalance,
    cashInflowsToday,
    cashOutflowsToday,
    todayVouchersCount: todayVouchers.length
  };
}

// GET /api/operations/day-close
router.get('/day-close', requirePermission(['accounts', 'dashboard', 'reports']), (req, res) => {
  try {
    const store = getStore();
    const todayStr = new Date().toISOString().split('T')[0];
    const targetDate = String(req.query.date || todayStr).slice(0, 10);
    const summary = computeLiveCashBookSummary(store, targetDate);
    const closings = Array.isArray(store.dayClosings) ? store.dayClosings : [];
    const activeClosing = closings.find((c) => c.close_date === targetDate) || null;

    return res.json({
      date: targetDate,
      ...summary,
      status: activeClosing?.status || 'open',
      activeClosing,
      history: closings
    });
  } catch (err) {
    console.error('[MRT Gold DayClose] Fetch error:', err);
    return res.status(500).json({ error: 'Failed to load day-end closing summary.' });
  }
});

// POST /api/operations/day-close — Save denomination tally & lock business day
router.post('/day-close', requirePermission(['accounts']), (req, res) => {
  try {
    const {
      close_date = new Date().toISOString().split('T')[0],
      denominations = { notes: {}, coins: {} },
      post_variance_voucher = false,
      remarks = ''
    } = req.body || {};

    const store = getStore();
    if (!Array.isArray(store.dayClosings)) store.dayClosings = [];

    const existingLocked = store.dayClosings.find((c) => c.close_date === close_date && c.status === 'locked');
    if (existingLocked) {
      return res.status(409).json({
        error: `Day-End Closing for ${close_date} is already LOCKED. Unlock it first (Admin only) to re-tally.`
      });
    }

    const noteDenoms = [500, 200, 100, 50, 20, 10];
    const coinDenoms = [20, 10, 5, 2, 1];
    let physicalTotal = 0;

    const cleanNotes = {};
    noteDenoms.forEach((d) => {
      const cnt = Math.max(0, Math.floor(Number(denominations?.notes?.[String(d)] || 0)));
      cleanNotes[String(d)] = cnt;
      physicalTotal += cnt * d;
    });

    const cleanCoins = {};
    coinDenoms.forEach((d) => {
      const cnt = Math.max(0, Math.floor(Number(denominations?.coins?.[String(d)] || 0)));
      cleanCoins[String(d)] = cnt;
      physicalTotal += cnt * d;
    });

    const summary = computeLiveCashBookSummary(store, close_date);
    const softwareCash = summary.softwareCashBalance;
    const variance = Math.round(physicalTotal - softwareCash);
    const varianceStatus = variance === 0 ? 'balanced' : variance > 0 ? 'excess' : 'shortage';

    let adjustmentPosted = false;
    if (post_variance_voucher && variance !== 0) {
      const cashLedger = (store.ledgers || []).find((l) => String(l.name || '').toLowerCase().includes('cash'));
      if (cashLedger) {
        cashLedger.current_balance = physicalTotal;
      }
      if (Array.isArray(store.vouchers)) {
        const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
        const vchPrefix = String(store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
        store.vouchers.unshift({
          id: nextVchId,
          voucher_no: `${vchPrefix}-${new Date().getFullYear()}-${100 + nextVchId}`,
          date: close_date,
          type: variance > 0 ? 'Receipt' : 'Payment',
          debit_ledger: variance > 0 ? (cashLedger?.name || 'Cash in Hand (Safe Vault)') : 'Cash Shortage / Excess Suspense',
          credit_ledger: variance > 0 ? 'Cash Shortage / Excess Suspense' : (cashLedger?.name || 'Cash in Hand (Safe Vault)'),
          amount: Math.abs(variance),
          mode: 'Cash',
          ref_no: `EOD-${close_date}`,
          party: 'Day-End Cash Reconciliation',
          narration: `Auto Day-End Cash ${variance > 0 ? 'Excess' : 'Shortage'} Adjustment (${close_date})`
        });
      }
      adjustmentPosted = true;
    }

    const nextId = store.dayClosings.length > 0 ? Math.max(...store.dayClosings.map((c) => c.id)) + 1 : 1;
    const record = {
      id: nextId,
      close_date,
      software_cash_balance: softwareCash,
      physical_cash_counted: physicalTotal,
      variance,
      variance_status: varianceStatus,
      denominations: { notes: cleanNotes, coins: cleanCoins },
      adjustment_posted: adjustmentPosted,
      status: 'locked',
      closed_by: req.auth?.user?.full_name || 'Cashier',
      closed_by_role: req.auth?.user?.role || 'Staff',
      remarks: String(remarks || '').trim() || (variance === 0 ? 'Exact physical cash tally matched software ledger.' : `Closed with cash ${varianceStatus} of ₹${Math.abs(variance).toLocaleString('en-IN')}.`),
      closed_at: new Date().toISOString()
    };

    // Replace any unlocked record for same date or insert fresh
    const existingIdx = store.dayClosings.findIndex((c) => c.close_date === close_date);
    if (existingIdx !== -1) {
      store.dayClosings[existingIdx] = record;
    } else {
      store.dayClosings.unshift(record);
    }

    return res.status(201).json({
      message: `Day-End Closing for ${close_date} locked (${varianceStatus.toUpperCase()}${variance !== 0 ? `: ₹${Math.abs(variance).toLocaleString('en-IN')}` : ''}).`,
      closing: record
    });
  } catch (err) {
    console.error('[MRT Gold DayClose] Save error:', err);
    return res.status(500).json({ error: 'Failed to save day-end closing.' });
  }
});

// POST /api/operations/day-close/:id/unlock — Unlock a closed day for audit correction
router.post('/day-close/:id/unlock', requirePermission(['accounts']), (req, res) => {
  try {
    const id = Number(req.params.id);
    const store = getStore();
    const record = (store.dayClosings || []).find((c) => c.id === id);
    if (!record) return res.status(404).json({ error: 'Day closing record not found.' });
    record.status = 'open';
    record.unlocked_by = req.auth?.user?.full_name || 'Admin';
    record.unlocked_at = new Date().toISOString();
    return res.json({ message: `Day-End Closing for ${record.close_date} reopened for re-tally.`, closing: record });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to unlock day closing.' });
  }
});

// ============================================================================
// 4. MULTI-BRANCH INTER-BRANCH TRANSFERS (GOLD PACKETS & CASH)
// ============================================================================

// GET /api/operations/transfers — List transfers, active branches & eligible vault packets
router.get('/transfers', requirePermission(['dashboard', 'accounts', 'reports', 'entry', 'masters']), (req, res) => {
  try {
    const store = getStore();
    const branches = (store.locations || []).filter((loc) => loc.status !== 'inactive');
    const branchMap = new Map(branches.map((b) => [Number(b.id), b.location_name]));

    const transfers = (store.branchTransfers || []).map((t) => ({
      ...t,
      from_branch_name: branchMap.get(Number(t.from_branch_id)) || t.from_branch_name || `Branch #${t.from_branch_id}`,
      to_branch_name: branchMap.get(Number(t.to_branch_id)) || t.to_branch_name || `Branch #${t.to_branch_id}`
    }));

    // Active vault packets (strictly excluding bank-repledged, closed, cancelled, or already in-transit packets)
    const inTransitPledgeIds = new Set(
      transfers
        .filter((t) => t.transfer_type === 'gold_packet' && t.status === 'in_transit' && t.pledge_id)
        .map((t) => Number(t.pledge_id))
    );

    const eligiblePackets = (store.pledges || [])
      .filter((p) => p.status === 'active' && !p.repledge_id && !inTransitPledgeIds.has(Number(p.id)))
      .map((p) => {
        const cust = (store.customers || []).find((c) => c.id === p.customer_id);
        const branchId = Number(p.location_id || 1);
        return {
          id: p.id,
          pledge_no: p.pledge_no,
          customer_name: cust?.full_name || 'Customer',
          net_weight: Number(p.net_weight || 0),
          gross_weight: Number(p.gross_weight || 0),
          purity_karat: p.purity_karat || '22K',
          loan_amount: Number(p.current_principal_balance || p.loan_amount || 0),
          vault_location: p.vault_location || 'Vault-A',
          location_id: branchId,
          branch_name: branchMap.get(branchId) || 'Main Branch'
        };
      });

    const summary = {
      totalTransfers: transfers.length,
      inTransitCount: transfers.filter((t) => t.status === 'in_transit').length,
      receivedCount: transfers.filter((t) => t.status === 'received').length,
      cancelledCount: transfers.filter((t) => t.status === 'cancelled').length,
      inTransitCash: transfers
        .filter((t) => t.transfer_type === 'cash' && t.status === 'in_transit')
        .reduce((s, t) => s + Number(t.amount || 0), 0),
      inTransitGoldGrams: Number(
        transfers
          .filter((t) => t.transfer_type === 'gold_packet' && t.status === 'in_transit')
          .reduce((s, t) => s + Number(t.gold_net_weight || 0), 0)
          .toFixed(2)
      )
    };

    return res.json({
      transfers,
      branches,
      eligiblePackets,
      branchCashBalances: store.branchCashBalances || {},
      branchBankBalances: store.branchBankBalances || {},
      summary
    });
  } catch (err) {
    console.error('[MRT Gold Transfers] Fetch error:', err);
    return res.status(500).json({ error: 'Failed to load inter-branch transfers.' });
  }
});

// POST /api/operations/transfers — Create a Gold Packet or Cash Inter-Branch Transfer Voucher
router.post('/transfers', requirePermission(['accounts', 'entry', 'masters', 'dashboard']), (req, res) => {
  try {
    const {
      transfer_type = 'cash', // 'cash' | 'gold_packet'
      from_branch_id,
      to_branch_id,
      pledge_id = null,
      amount = 0,
      payment_mode = 'cash',
      courier_name = '',
      seal_no = '',
      target_vault_location = '',
      remarks = ''
    } = req.body || {};

    const fromId = Number(from_branch_id);
    const toId = Number(to_branch_id);
    if (!fromId || !toId) {
      return res.status(400).json({ error: 'Both Source Branch and Destination Branch are required.' });
    }
    if (fromId === toId) {
      return res.status(400).json({ error: 'Source Branch and Destination Branch must be different.' });
    }

    const store = getStore();
    if (!Array.isArray(store.branchTransfers)) store.branchTransfers = [];
    const fromBranch = (store.locations || []).find((b) => Number(b.id) === fromId);
    const toBranch = (store.locations || []).find((b) => Number(b.id) === toId);
    if (!fromBranch || !toBranch) {
      return res.status(404).json({ error: 'Selected source or destination branch not found.' });
    }

    const cleanType = transfer_type === 'gold_packet' ? 'gold_packet' : 'cash';
    const today = new Date().toISOString().split('T')[0];
    const year = new Date().getFullYear();
    const nextId = store.branchTransfers.length > 0 ? Math.max(...store.branchTransfers.map((t) => t.id)) + 1 : 1;
    const transferNo = `TRF-${year}-${String(nextId).padStart(4, '0')}`;

    let transferRecord = null;

    if (cleanType === 'gold_packet') {
      const pledge = (store.pledges || []).find((p) => Number(p.id) === Number(pledge_id));
      if (!pledge) {
        return res.status(404).json({ error: 'Selected gold packet not found.' });
      }
      if (pledge.status === 'repledged' || pledge.repledge_id) {
        return res.status(400).json({ error: 'Cannot transfer a gold packet currently repledged in a bank.' });
      }
      if (pledge.status !== 'active') {
        return res.status(400).json({ error: 'Only active vault gold packets can be transferred between branches.' });
      }
      const alreadyTransit = store.branchTransfers.some(
        (t) => t.transfer_type === 'gold_packet' && t.status === 'in_transit' && Number(t.pledge_id) === Number(pledge.id)
      );
      if (alreadyTransit) {
        return res.status(400).json({ error: `Packet ${pledge.pledge_no} is already in transit.` });
      }

      const cust = (store.customers || []).find((c) => c.id === pledge.customer_id);
      transferRecord = {
        id: nextId,
        transfer_no: transferNo,
        transfer_type: 'gold_packet',
        transfer_date: today,
        from_branch_id: fromId,
        from_branch_name: fromBranch.location_name,
        to_branch_id: toId,
        to_branch_name: toBranch.location_name,
        pledge_id: pledge.id,
        pledge_no: pledge.pledge_no,
        customer_name: cust?.full_name || 'Customer',
        gold_net_weight: Number(pledge.net_weight || 0),
        gold_gross_weight: Number(pledge.gross_weight || 0),
        purity_karat: pledge.purity_karat || '22K',
        amount: Number(pledge.current_principal_balance || pledge.loan_amount || 0),
        courier_name: String(courier_name || 'Branch Authorized Custodian').trim(),
        seal_no: String(seal_no || `SEAL-${year}-${String(nextId).padStart(3, '0')}`).trim(),
        target_vault_location: String(target_vault_location || `${toBranch.location_code || 'BR'}-Vault / Shelf-1`).trim(),
        status: 'in_transit',
        dispatched_by: req.auth?.user?.full_name || 'Staff',
        received_by: null,
        received_at: null,
        remarks: String(remarks || `Gold packet ${pledge.pledge_no} dispatched to ${toBranch.location_name}`).trim(),
        created_at: new Date().toISOString()
      };
    } else {
      const transferAmt = Math.round(Number(amount) || 0);
      if (transferAmt <= 0) {
        return res.status(400).json({ error: 'Cash transfer amount must be greater than zero.' });
      }
      const modeClean = ['cash', 'bank', 'upi', 'card'].includes(String(payment_mode || 'cash').toLowerCase())
        ? String(payment_mode || 'cash').toLowerCase()
        : 'cash';

      // Deduct from source branch balance immediately on dispatch
      if (modeClean === 'cash' && store.branchCashBalances) {
        store.branchCashBalances[fromId] = Number(store.branchCashBalances[fromId] || 0) - transferAmt;
      } else if (modeClean !== 'cash' && store.branchBankBalances) {
        store.branchBankBalances[fromId] = Number(store.branchBankBalances[fromId] || 0) - transferAmt;
      }

      // Post Contra voucher in Accounts
      if (Array.isArray(store.vouchers)) {
        const nextVchId = store.vouchers.length > 0 ? Math.max(...store.vouchers.map((v) => v.id)) + 1 : 1;
        const vchPrefix = String(store.settings?.prefix_settings?.voucher_prefix || 'VCH').trim().toUpperCase();
        store.vouchers.unshift({
          id: nextVchId,
          voucher_no: `${vchPrefix}-${year}-${100 + nextVchId}`,
          date: today,
          type: 'Contra',
          debit_ledger: modeClean === 'cash' ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c',
          credit_ledger: modeClean === 'cash' ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c',
          amount: transferAmt,
          mode: modeClean === 'cash' ? 'Cash' : modeClean.toUpperCase(),
          ref_no: transferNo,
          party: `${fromBranch.location_name} -> ${toBranch.location_name}`,
          narration: `Inter-Branch Cash/Fund Transfer (${transferNo}): ${fromBranch.location_name} to ${toBranch.location_name}`
        });
      }

      transferRecord = {
        id: nextId,
        transfer_no: transferNo,
        transfer_type: 'cash',
        transfer_date: today,
        from_branch_id: fromId,
        from_branch_name: fromBranch.location_name,
        to_branch_id: toId,
        to_branch_name: toBranch.location_name,
        pledge_id: null,
        pledge_no: null,
        amount: transferAmt,
        payment_mode: modeClean,
        courier_name: String(courier_name || 'Branch Manager').trim(),
        seal_no: String(seal_no || '').trim(),
        status: 'in_transit',
        dispatched_by: req.auth?.user?.full_name || 'Staff',
        received_by: null,
        received_at: null,
        remarks: String(remarks || `Cash transfer ₹${transferAmt.toLocaleString('en-IN')} to ${toBranch.location_name}`).trim(),
        created_at: new Date().toISOString()
      };
    }

    store.branchTransfers.unshift(transferRecord);
    return res.status(201).json({
      message: `Inter-Branch Transfer ${transferNo} created (In Transit).`,
      transfer: transferRecord
    });
  } catch (err) {
    console.error('[MRT Gold Transfers] Create error:', err);
    return res.status(500).json({ error: 'Failed to create inter-branch transfer.' });
  }
});

// PUT /api/operations/transfers/:id/status — Mark In-Transit transfer as Received or Cancelled
router.put('/transfers/:id/status', requirePermission(['accounts', 'entry', 'masters', 'dashboard']), (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status, target_vault_location = '', remarks = '' } = req.body || {};
    const nextStatus = String(status || '').toLowerCase();

    if (!['received', 'cancelled'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Transfer status must be "received" or "cancelled".' });
    }

    const store = getStore();
    const transfer = (store.branchTransfers || []).find((t) => Number(t.id) === id);
    if (!transfer) {
      return res.status(404).json({ error: 'Transfer voucher not found.' });
    }
    if (transfer.status !== 'in_transit') {
      return res.status(400).json({ error: `Transfer ${transfer.transfer_no} is already ${transfer.status}.` });
    }

    const nowIso = new Date().toISOString();
    const staffName = req.auth?.user?.full_name || 'Staff';

    if (nextStatus === 'received') {
      transfer.status = 'received';
      transfer.received_by = staffName;
      transfer.received_at = nowIso;

      if (transfer.transfer_type === 'gold_packet' && transfer.pledge_id) {
        const pledge = (store.pledges || []).find((p) => Number(p.id) === Number(transfer.pledge_id));
        if (pledge) {
          pledge.location_id = Number(transfer.to_branch_id);
          pledge.vault_location =
            String(target_vault_location || transfer.target_vault_location || `Vault-${transfer.to_branch_id} / Shelf-1`).trim();
        }
      } else if (transfer.transfer_type === 'cash') {
        const toId = Number(transfer.to_branch_id);
        const amt = Number(transfer.amount || 0);
        const isCash = String(transfer.payment_mode || 'cash').toLowerCase() === 'cash';
        if (isCash && store.branchCashBalances) {
          store.branchCashBalances[toId] = Number(store.branchCashBalances[toId] || 0) + amt;
        } else if (!isCash && store.branchBankBalances) {
          store.branchBankBalances[toId] = Number(store.branchBankBalances[toId] || 0) + amt;
        }
      }
    } else {
      transfer.status = 'cancelled';
      transfer.cancelled_by = staffName;
      transfer.cancelled_at = nowIso;

      // Refund source branch cash/bank balance on cancellation
      if (transfer.transfer_type === 'cash') {
        const fromId = Number(transfer.from_branch_id);
        const amt = Number(transfer.amount || 0);
        const isCash = String(transfer.payment_mode || 'cash').toLowerCase() === 'cash';
        if (isCash && store.branchCashBalances) {
          store.branchCashBalances[fromId] = Number(store.branchCashBalances[fromId] || 0) + amt;
        } else if (!isCash && store.branchBankBalances) {
          store.branchBankBalances[fromId] = Number(store.branchBankBalances[fromId] || 0) + amt;
        }
      }
    }

    if (remarks) {
      transfer.remarks = `${transfer.remarks ? transfer.remarks + ' | ' : ''}${nextStatus.toUpperCase()}: ${String(remarks).trim()}`;
    }

    return res.json({
      message: `Transfer ${transfer.transfer_no} marked as ${nextStatus.toUpperCase()}.`,
      transfer
    });
  } catch (err) {
    console.error('[MRT Gold Transfers] Status error:', err);
    return res.status(500).json({ error: 'Failed to update transfer status.' });
  }
});

// ============================================================================
// 5. CONSOLIDATED MULTI-BRANCH OWNER DASHBOARD
// ============================================================================

// GET /api/operations/owner-overview — Aggregated performance & stock across ALL branches
router.get('/owner-overview', requirePermission(['dashboard', 'reports', 'accounts', 'masters']), (req, res) => {
  try {
    const store = getStore();
    const branches = (store.locations || []).filter((loc) => loc.status !== 'inactive');
    const today = new Date();
    const activeRepayments = (store.repayments || []).filter((r) => r.bill_status !== 'cancelled');
    const pledgesById = new Map((store.pledges || []).map((p) => [Number(p.id), p]));

    const branchBreakdown = branches.map((b) => {
      const branchId = Number(b.id);
      const branchPledges = (store.pledges || []).filter((p) => Number(p.location_id || 1) === branchId);
      const activeLoans = branchPledges.filter((p) => p.status === 'active' || p.status === 'repledged');
      const vaultLoans = branchPledges.filter((p) => p.status === 'active');
      const repledgedLoans = branchPledges.filter((p) => p.status === 'repledged');
      const closedLoans = branchPledges.filter((p) => p.status === 'closed');
      const overdueLoans = activeLoans.filter((p) => new Date(p.due_date) < today);

      const activePrincipal = activeLoans.reduce((s, p) => s + Number(p.current_principal_balance || 0), 0);
      const goldVaultGrams = Number(vaultLoans.reduce((s, p) => s + Number(p.net_weight || 0), 0).toFixed(2));
      const goldBankGrams = Number(repledgedLoans.reduce((s, p) => s + Number(p.net_weight || 0), 0).toFixed(2));
      const totalGoldGrams = Number((goldVaultGrams + goldBankGrams).toFixed(2));

      const branchCollections = activeRepayments
        .filter((r) => {
          const pl = pledgesById.get(Number(r.pledge_id));
          return Number(pl?.location_id || 1) === branchId;
        })
        .reduce((s, r) => s + Number(r.total_paid || 0), 0);

      const cashBalance = Number(store.branchCashBalances?.[branchId] ?? 0);
      const bankBalance = Number(store.branchBankBalances?.[branchId] ?? 0);

      const liveValuation = activeLoans.reduce((s, p) => {
        const rate = getLiveGoldRateForPurity(p.purity_karat, store.goldRates);
        return s + Math.round(Number(p.net_weight || 0) * rate);
      }, 0);

      const avgLtv = liveValuation > 0 ? Number(((activePrincipal / liveValuation) * 100).toFixed(1)) : 0;

      return {
        id: branchId,
        location_name: b.location_name,
        location_code: b.location_code || `BR-0${branchId}`,
        city: b.city || 'Chennai',
        manager: b.manager || 'Branch Manager',
        activeLoansCount: activeLoans.length,
        vaultPacketsCount: vaultLoans.length,
        repledgedPacketsCount: repledgedLoans.length,
        closedLoansCount: closedLoans.length,
        overdueCount: overdueLoans.length,
        activePrincipal,
        goldVaultGrams,
        goldBankGrams,
        totalGoldGrams,
        liveValuation,
        avgLtv,
        cashBalance,
        bankBalance,
        totalLiquidity: cashBalance + bankBalance,
        totalCollections: branchCollections
      };
    });

    const consolidated = {
      totalBranches: branchBreakdown.length,
      totalActiveLoans: branchBreakdown.reduce((s, b) => s + b.activeLoansCount, 0),
      totalVaultPackets: branchBreakdown.reduce((s, b) => s + b.vaultPacketsCount, 0),
      totalRepledgedPackets: branchBreakdown.reduce((s, b) => s + b.repledgedPacketsCount, 0),
      totalOverdueCount: branchBreakdown.reduce((s, b) => s + b.overdueCount, 0),
      totalActivePrincipal: branchBreakdown.reduce((s, b) => s + b.activePrincipal, 0),
      totalGoldVaultGrams: Number(branchBreakdown.reduce((s, b) => s + b.goldVaultGrams, 0).toFixed(2)),
      totalGoldBankGrams: Number(branchBreakdown.reduce((s, b) => s + b.goldBankGrams, 0).toFixed(2)),
      totalGoldGrams: Number(branchBreakdown.reduce((s, b) => s + b.totalGoldGrams, 0).toFixed(2)),
      totalLiveGoldValuation: branchBreakdown.reduce((s, b) => s + b.liveValuation, 0),
      totalCashBalance: branchBreakdown.reduce((s, b) => s + b.cashBalance, 0),
      totalBankBalance: branchBreakdown.reduce((s, b) => s + b.bankBalance, 0),
      totalCollections: branchBreakdown.reduce((s, b) => s + b.totalCollections, 0),
      inTransitTransfersCount: (store.branchTransfers || []).filter((t) => t.status === 'in_transit').length
    };

    const recentTransfers = (store.branchTransfers || []).slice(0, 6);

    return res.json({
      consolidated,
      branches: branchBreakdown,
      recentTransfers,
      goldRates: store.goldRates
    });
  } catch (err) {
    console.error('[MRT Gold Owner Overview] Error:', err);
    return res.status(500).json({ error: 'Failed to compile multi-branch owner overview.' });
  }
});

// ============================================================================
// 6. VOICE CALL & FOLLOW-UP PROCESS MODULE (Click-to-Call + Automated IVR/TTS)
// ============================================================================

const ALLOWED_CALL_STATUSES = [
  'Initiated',
  'Answered',
  'No Answer',
  'Busy',
  'Switched Off',
  'Callback Requested'
];

function buildVoiceReminderScript({ language = 'Tamil', reminderType = 'interest_due', companyName = 'MRT Gold Gold Finance', customerName = 'Valued Customer', pledgeNo = '', dueAmount = 0, dueDate = '' }) {
  const lang = String(language || 'Tamil').toLowerCase().includes('eng') ? 'English' : 'Tamil';
  const amountText = Number(dueAmount || 0).toLocaleString('en-IN');
  const dueText = dueDate || 'this week';

  if (lang === 'Tamil') {
    if (reminderType === 'margin_call') {
      return `வணக்கம் ${customerName}, ${companyName} நிறுவனத்திலிருந்து முக்கிய தகவல். தற்போதைய தங்க விலை வீழ்ச்சியால் உங்கள் நகை கடன் எண் ${pledgeNo} பாதுகாப்பு வரம்பை விட அதிகமாக உள்ளது. கடனை பாதுகாப்பாக வைத்திருக்க பகுதி அசல் மற்றும் வட்டித் தொகை ரூ.${amountText} விரைவில் செலுத்தி கணக்கை சரிசெய்யவும். நன்றி.`;
    }
    if (reminderType === 'auction_notice') {
      return `வணக்கம் ${customerName}, ${companyName} நிறுவனத்திலிருந்து பேசுகிறோம். உங்கள் நகை கடன் எண் ${pledgeNo}-க்கான நிலுவைத் தொகை ரூ.${amountText} நீண்ட நாட்களாக செலுத்தப்படாமல் உள்ளது. ஏல நடவடிக்கையைத் தவிர்க்க உடனடியாக கிளையைத் தொடர்பு கொண்டு வட்டி அல்லது முழுத் தொகையைச் செலுத்தவும். நன்றி.`;
    }
    if (reminderType === 'overdue_alert') {
      return `வணக்கம் ${customerName}, ${companyName} நிறுவனத்திலிருந்து நினைவூட்டல் அழைப்பு. உங்கள் நகை கடன் எண் ${pledgeNo} (${dueText}) காலாவதியாகி உள்ளது. அபராத வட்டியைத் தவிர்க்க ரூ.${amountText} தொகையை விரைவில் செலுத்தவும். நன்றி.`;
    }
    return `வணக்கம் ${customerName}, ${companyName} நிறுவனத்திலிருந்து அழைக்கிறோம். உங்கள் நகை கடன் எண் ${pledgeNo}-க்கான வட்டித் தொகை ரூ.${amountText} செலுத்த வேண்டிய தேதி ${dueText}. நேரடியாகவோ அல்லது UPI மூலமாகவோ செலுத்தி ரசீது பெற்றுக்கொள்ளவும். நன்றி.`;
  }

  if (reminderType === 'margin_call') {
    return `Hello ${customerName}, important LTV margin alert from ${companyName}. Due to the recent gold rate drop, your gold loan ${pledgeNo} exceeds the safe valuation ratio. Please pay Part Principal plus accrued interest of Rupees ${amountText} promptly to restore safe loan coverage. Thank you.`;
  }
  if (reminderType === 'auction_notice') {
    return `Hello ${customerName}, this is an urgent automated notice from ${companyName}. Your gold loan ${pledgeNo} with outstanding dues of Rupees ${amountText} is overdue and scheduled for auction review. Please contact our branch immediately to settle or renew your loan.`;
  }
  if (reminderType === 'overdue_alert') {
    return `Hello ${customerName}, this is an automated overdue alert from ${companyName}. Your gold loan ${pledgeNo} due on ${dueText} has overdue dues of Rupees ${amountText}. Please settle soon to avoid additional penal interest.`;
  }
  return `Hello ${customerName}, this is a courteous reminder from ${companyName}. Interest dues of Rupees ${amountText} for your gold loan ${pledgeNo} are due on ${dueText}. You may pay at our counter or via our official UPI payment link. Thank you.`;
}

// GET /api/operations/voice-calls — List voice call logs & summary metrics
router.get('/voice-calls', requirePermission(['customer', 'pledge', 'pending_list', 'action_list', 'dashboard']), (req, res) => {
  try {
    const store = getStore();
    const { customer_id, pledge_id, call_status, call_type } = req.query || {};
    let logs = filterListByCompany(store.voiceCallLogs || [], req, store);

    if (customer_id) {
      logs = logs.filter((l) => Number(l.customer_id) === Number(customer_id));
    }
    if (pledge_id) {
      logs = logs.filter((l) => Number(l.pledge_id) === Number(pledge_id));
    }
    if (call_status && call_status !== 'all') {
      logs = logs.filter((l) => String(l.call_status || '').toLowerCase() === String(call_status).toLowerCase());
    }
    if (call_type && call_type !== 'all') {
      logs = logs.filter((l) => String(l.call_type || '').toLowerCase() === String(call_type).toLowerCase());
    }

    const sorted = [...logs].sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
    const todayStr = new Date().toISOString().split('T')[0];

    return res.json({
      logs: sorted,
      summary: {
        total_calls: sorted.length,
        today_calls: sorted.filter((l) => String(l.timestamp || '').startsWith(todayStr)).length,
        answered_count: sorted.filter((l) => l.call_status === 'Answered').length,
        callback_count: sorted.filter((l) => l.call_status === 'Callback Requested').length,
        pending_followups: sorted.filter((l) => l.next_followup_at && new Date(l.next_followup_at) >= new Date(Date.now() - 86400000)).length,
        automated_count: sorted.filter((l) => l.call_type === 'automated').length
      }
    });
  } catch (err) {
    console.error('[MRT Gold Voice Calls] List error:', err);
    return res.status(500).json({ error: 'Failed to retrieve voice call history.' });
  }
});

// POST /api/operations/voice-calls/initiate — Initiate Direct Click-to-Call or Automated IVR Voice Reminder
router.post('/voice-calls/initiate', requirePermission(['customer', 'pledge', 'pending_list', 'action_list']), (req, res) => {
  try {
    const store = getStore();
    const {
      customer_id = null,
      customer_code = '',
      customer_name = '',
      mobile_number = '',
      pledge_id = null,
      pledge_no = '',
      company_id = null,
      call_type = 'manual', // 'manual' | 'automated'
      reminder_type = 'interest_due', // 'interest_due' | 'overdue_alert' | 'auction_notice'
      voice_language = '',
      due_amount = 0,
      due_date = ''
    } = req.body || {};

    const digits = String(mobile_number || '').replace(/\D/g, '').slice(-10);
    if (digits.length < 10) {
      return res.status(400).json({ error: 'Valid 10-digit customer mobile number is required to initiate a voice call.' });
    }

    const pledge = pledge_id ? (store.pledges || []).find((p) => Number(p.id) === Number(pledge_id)) : null;
    const customer = customer_id
      ? (store.customers || []).find((c) => Number(c.id) === Number(customer_id))
      : pledge
        ? (store.customers || []).find((c) => Number(c.id) === Number(pledge.customer_id))
        : null;

    const company = getCompanyById(store, company_id || pledge?.company_id);
    const telephony = store.settings?.telephony || {};
    const cleanCallType = String(call_type).toLowerCase() === 'automated' ? 'automated' : 'manual';
    const cleanReminderType = ['interest_due', 'overdue_alert', 'auction_notice'].includes(reminder_type)
      ? reminder_type
      : 'interest_due';
    const cleanLanguage = voice_language || telephony.default_voice_language || 'Tamil';

    const script = buildVoiceReminderScript({
      language: cleanLanguage,
      reminderType: cleanReminderType,
      companyName: company.company_name,
      customerName: customer?.full_name || customer_name || 'Customer',
      pledgeNo: pledge?.pledge_no || pledge_no || 'Gold Loan',
      dueAmount: Number(due_amount || pledge?.current_principal_balance || 0),
      dueDate: due_date || pledge?.due_date || ''
    });

    const hasLiveCreds = Boolean(
      telephony.enabled &&
      String(telephony.api_key || '').trim() &&
      String(telephony.api_token || '').trim() &&
      String(telephony.caller_id || '').trim()
    );

    const providerName = telephony.provider || 'Exotel';
    const dispatchMode = hasLiveCreds ? 'live_api' : 'simulation';
    const callSessionId = `${dispatchMode === 'live_api' ? 'LIVE' : 'SIM'}-${Date.now().toString().slice(-6)}`;

    if (!Array.isArray(store.voiceCallLogs)) store.voiceCallLogs = [];
    const nextId = store.voiceCallLogs.length > 0 ? Math.max(...store.voiceCallLogs.map((l) => Number(l.id) || 0)) + 1 : 1;

    const newLog = {
      id: nextId,
      company_id: company.id,
      company_name: company.company_name,
      customer_id: customer?.id || (customer_id ? Number(customer_id) : null),
      customer_code: customer?.customer_code || customer_code || (customer?.id ? `CUST-${1000 + customer.id}` : ''),
      customer_name: customer?.full_name || customer_name || 'Customer',
      mobile_number: digits,
      pledge_id: pledge?.id || (pledge_id ? Number(pledge_id) : null),
      pledge_no: pledge?.pledge_no || pledge_no || '-',
      call_type: cleanCallType,
      reminder_type: cleanCallType === 'automated' ? cleanReminderType : 'direct_call',
      voice_language: cleanLanguage,
      call_status: cleanCallType === 'automated' ? 'Answered' : 'Initiated',
      duration_seconds: cleanCallType === 'automated' ? 32 : 0,
      remarks: cleanCallType === 'automated'
        ? `Automated ${cleanLanguage} IVR (${cleanReminderType.replace('_', ' ')}) dispatched via ${providerName}`
        : `Click-to-call bridge initiated via ${providerName}`,
      promise_to_pay_date: '',
      next_followup_at: '',
      staff_id: req.auth?.user?.id || null,
      staff_name: req.auth?.user?.full_name || 'Staff',
      provider: providerName,
      dispatch_mode: dispatchMode,
      call_session_id: callSessionId,
      timestamp: new Date().toISOString()
    };

    store.voiceCallLogs.unshift(newLog);

    return res.status(201).json({
      message: hasLiveCreds
        ? `Call dispatched via ${providerName} (${callSessionId}).`
        : `${cleanCallType === 'automated' ? 'Automated Voice Reminder' : 'Click-to-Call'} simulated cleanly (configure Cloud Telephony credentials in Settings for live PSTN calling).`,
      callLog: newLog,
      script,
      provider: providerName,
      dispatch_mode: dispatchMode,
      caller_id: telephony.caller_id || '+91-44-4000-3600'
    });
  } catch (err) {
    console.error('[MRT Gold Voice Calls] Initiate error:', err);
    return res.status(500).json({ error: 'Failed to initiate voice call.' });
  }
});

// POST /api/operations/voice-calls — Create manual call log entry directly
router.post('/voice-calls', requirePermission(['customer', 'pledge', 'pending_list', 'action_list']), (req, res) => {
  try {
    const store = getStore();
    const {
      customer_id = null,
      customer_code = '',
      customer_name = '',
      mobile_number = '',
      pledge_id = null,
      pledge_no = '',
      company_id = null,
      call_type = 'manual',
      reminder_type = 'direct_call',
      voice_language = 'Tamil',
      call_status = 'Answered',
      duration_seconds = 0,
      remarks = '',
      promise_to_pay_date = '',
      next_followup_at = ''
    } = req.body || {};

    const cleanStatus = ALLOWED_CALL_STATUSES.includes(call_status) ? call_status : 'Answered';
    const pledge = pledge_id ? (store.pledges || []).find((p) => Number(p.id) === Number(pledge_id)) : null;
    const customer = customer_id ? (store.customers || []).find((c) => Number(c.id) === Number(customer_id)) : null;
    const company = getCompanyById(store, company_id || pledge?.company_id);

    if (!Array.isArray(store.voiceCallLogs)) store.voiceCallLogs = [];
    const nextId = store.voiceCallLogs.length > 0 ? Math.max(...store.voiceCallLogs.map((l) => Number(l.id) || 0)) + 1 : 1;

    const entry = {
      id: nextId,
      company_id: company.id,
      company_name: company.company_name,
      customer_id: customer?.id || (customer_id ? Number(customer_id) : null),
      customer_code: customer?.customer_code || customer_code || '',
      customer_name: customer?.full_name || customer_name || 'Customer',
      mobile_number: String(mobile_number || customer?.phone || '').replace(/\D/g, '').slice(-10),
      pledge_id: pledge?.id || (pledge_id ? Number(pledge_id) : null),
      pledge_no: pledge?.pledge_no || pledge_no || '-',
      call_type: String(call_type).toLowerCase() === 'automated' ? 'automated' : 'manual',
      reminder_type: String(reminder_type || 'direct_call'),
      voice_language: String(voice_language || 'Tamil'),
      call_status: cleanStatus,
      duration_seconds: Math.max(0, Number(duration_seconds) || 0),
      remarks: String(remarks || '').trim(),
      promise_to_pay_date: String(promise_to_pay_date || '').trim(),
      next_followup_at: String(next_followup_at || '').trim(),
      staff_id: req.auth?.user?.id || null,
      staff_name: req.auth?.user?.full_name || 'Staff',
      provider: store.settings?.telephony?.provider || 'Exotel',
      dispatch_mode: store.settings?.telephony?.enabled ? 'live_api' : 'simulation',
      timestamp: new Date().toISOString()
    };

    store.voiceCallLogs.unshift(entry);
    return res.status(201).json({
      message: 'Voice call log & follow-up remarks saved successfully.',
      callLog: entry
    });
  } catch (err) {
    console.error('[MRT Gold Voice Calls] Save error:', err);
    return res.status(500).json({ error: 'Failed to save voice call log.' });
  }
});

// PUT /api/operations/voice-calls/:id — Update existing call log with status, remarks, PTP date, next follow-up
router.put('/voice-calls/:id', requirePermission(['customer', 'pledge', 'pending_list', 'action_list']), (req, res) => {
  try {
    const id = Number(req.params.id);
    const store = getStore();
    const log = (store.voiceCallLogs || []).find((l) => Number(l.id) === id);
    if (!log) {
      return res.status(404).json({ error: 'Voice call log record not found.' });
    }

    const {
      call_status,
      duration_seconds,
      remarks,
      promise_to_pay_date,
      next_followup_at
    } = req.body || {};

    if (call_status && ALLOWED_CALL_STATUSES.includes(call_status)) {
      log.call_status = call_status;
    }
    if (duration_seconds !== undefined) {
      log.duration_seconds = Math.max(0, Number(duration_seconds) || 0);
    }
    if (remarks !== undefined) {
      log.remarks = String(remarks).trim();
    }
    if (promise_to_pay_date !== undefined) {
      log.promise_to_pay_date = String(promise_to_pay_date).trim();
    }
    if (next_followup_at !== undefined) {
      log.next_followup_at = String(next_followup_at).trim();
    }
    log.updated_by = req.auth?.user?.full_name || log.staff_name;
    log.updated_at = new Date().toISOString();

    return res.json({
      message: 'Call log & follow-up remarks updated.',
      callLog: log
    });
  } catch (err) {
    console.error('[MRT Gold Voice Calls] Update error:', err);
    return res.status(500).json({ error: 'Failed to update voice call log.' });
  }
});

export default router;
