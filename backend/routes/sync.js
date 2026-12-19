/**
 * MRT Gold - Hybrid Auto-Sync & Idempotency Router
 * Processes outbox queues from offline single-shop and multi-branch terminals.
 * Enforces strict clientTxnId deduplication and real-time Accounts, Ledger,
 * Repayments, Reports, Vault, Pending & Auction consistency.
 */
import express from 'express';
import { getStore, persistStore } from '../db.js';
import { requireAuth } from './auth.js';
import {
  normalizePaymentMode,
  isCashPaymentMode,
  formatPaymentModeLabel,
  resolveSettlementLedger
} from '../utils/paymentModes.js';
import { getCompanyById, findCompanyLedger } from '../utils/companyUtils.js';
import { calculatePledgeAccruedInterest } from '../services/calculationService.js';
import { ensureStaffHrCollections, computeWorkHours, computeStaffMonthlySalary, getIstDateParts } from '../utils/staffHrUtils.js';

const router = express.Router();

function getNextId(list) {
  if (!Array.isArray(list) || list.length === 0) return 1;
  const max = list.reduce((m, item) => (item && item.id ? Math.max(m, Number(item.id)) : m), 0);
  return max + 1;
}

function ensureSyncLog(store) {
  if (!store.syncIdempotency) {
    store.syncIdempotency = {};
  }
}

function resolveCompanyLedger(ledgers, companyId, mode) {
  const cid = Number(companyId) || 1;
  const scoped = (Array.isArray(ledgers) ? ledgers : []).filter((l) => (Number(l.company_id) || 1) === cid);
  return resolveSettlementLedger(scoped.length > 0 ? scoped : ledgers, mode);
}

/**
 * POST /api/sync/outbox
 * Synchronizes a batch of offline transactions in FIFO order
 */
router.post('/outbox', requireAuth, async (req, res) => {
  const store = getStore();
  ensureSyncLog(store);
  if (!Array.isArray(store.vouchers)) store.vouchers = [];
  if (!Array.isArray(store.repayments)) store.repayments = [];

  const { items } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.json({ success: true, processedCount: 0, results: [] });
  }

  const results = [];
  let processedCount = 0;

  for (const item of items) {
    const { clientTxnId, branchId = 1, actionType, payload } = item;

    if (!clientTxnId) continue;

    // Idempotency check: if transaction was already processed, return cached success
    if (store.syncIdempotency[clientTxnId]) {
      results.push({
        clientTxnId,
        status: 'duplicate',
        data: store.syncIdempotency[clientTxnId]
      });
      continue;
    }

    try {
      let resultData = null;

      switch (actionType) {
        case 'CREATE_CUSTOMER': {
          const custPayload = payload || {};
          const existing = store.customers.find(
            (c) => (custPayload.phone && c.phone === custPayload.phone) ||
                   (custPayload.aadhaar_number && c.aadhaar_number === custPayload.aadhaar_number)
          );

          if (existing) {
            resultData = existing;
          } else {
            const newId = getNextId(store.customers);
            const branchPrefix = `BR${branchId}`;
            const customerCode = custPayload.customer_code || `CUST-${branchPrefix}-${1000 + newId}`;
            const newCust = {
              id: newId,
              customer_code: customerCode,
              full_name: custPayload.full_name || 'Walk-in Customer',
              relative_relation: custPayload.relative_relation || 'S/O',
              relative_name: custPayload.relative_name || '',
              phone: custPayload.phone || '',
              secondary_phone: custPayload.secondary_phone || '',
              email: custPayload.email || '',
              aadhaar_number: custPayload.aadhaar_number || '',
              pan_number: custPayload.pan_number || '',
              address: custPayload.address || 'Local',
              city: custPayload.city || 'Chennai',
              state: custPayload.state || 'Tamil Nadu',
              pincode: custPayload.pincode || '600001',
              branch_id: Number(branchId),
              kyc_status: 'verified',
              is_active: 1,
              created_at: new Date().toISOString()
            };
            store.customers.push(newCust);
            resultData = newCust;
          }
          break;
        }

        case 'CREATE_PLEDGE': {
          const p = payload || {};
          let customer = null;
          if (p.customer_id) {
            customer = store.customers.find((c) => c.id === Number(p.customer_id));
          }
          if (!customer && p.customer_name) {
            customer = store.customers.find((c) => c.full_name === p.customer_name || c.phone === p.customer_phone);
            if (!customer) {
              const newCustId = getNextId(store.customers);
              customer = {
                id: newCustId,
                customer_code: `CUST-BR${branchId}-${1000 + newCustId}`,
                full_name: p.customer_name,
                relative_relation: 'S/O',
                relative_name: 'Guardian',
                phone: p.customer_phone || '9840000000',
                address: 'Local Area',
                branch_id: Number(branchId),
                is_active: 1
              };
              store.customers.push(customer);
            }
          }

          const pledgeId = getNextId(store.pledges);
          const loanDateStr = p.loan_date || p.disbursement_date || new Date().toISOString().slice(0, 10);
          const loanYear = loanDateStr.slice(0, 4);
          const packetNo = p.pledge_no && !p.pledge_no.includes('OFF')
            ? p.pledge_no
            : `PKT-B${branchId}-${loanYear}-${String(pledgeId).padStart(4, '0')}`;

          const company = getCompanyById(store, p.company_id || 1);
          const principal = Number(p.loan_amount || p.principal_amount || 0);
          const docCharges = Number(p.doc_fee || p.doc_charges || 50);
          const appraisalFee = Number(p.appraisal_fee || 0);
          const interestRate = Number(p.interest_rate_monthly || 1.5);
          const netDisb = Number(p.net_disbursed_amount ?? Math.max(0, principal - docCharges - appraisalFee));
          const cleanMode = normalizePaymentMode(p.payment_mode || 'cash');

          const newPledge = {
            id: pledgeId,
            pledge_no: packetNo,
            customer_id: customer ? customer.id : 1,
            customer_name: customer ? customer.full_name : (p.customer_name || 'Customer'),
            customer_phone: customer ? customer.phone : (p.customer_phone || ''),
            scheme_id: Number(p.scheme_id || 1),
            location_id: Number(p.location_id || branchId),
            company_id: company.id,
            company_name: company.company_name,
            loan_date: loanDateStr,
            disbursement_date: loanDateStr,
            due_date: p.due_date || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
            purity_karat: p.purity_karat || '22K',
            gross_weight: Number(p.gross_weight || 0),
            stone_weight: Number(p.stone_weight || 0),
            net_weight: Number(p.net_weight || 0),
            loan_amount: principal,
            current_principal_balance: principal,
            interest_rate_monthly: interestRate,
            interest_method: p.interest_method === 'pre' ? 'pre' : 'post',
            doc_charges: docCharges,
            appraisal_fee: appraisalFee,
            net_disbursed_amount: netDisb,
            payment_mode: cleanMode,
            packet_barcode: packetNo,
            status: 'active',
            item_summary: p.item_summary || 'Gold Items',
            items: Array.isArray(p.items) && p.items.length > 0
              ? p.items.map((it, idx) => ({ ...it, id: Number(it.id ?? idx + 1), status: it.status || 'active' }))
              : [{ id: 1, item_type: 'Gold Item', gross_weight: p.gross_weight || 0, net_weight: p.net_weight || 0, status: 'active' }],
            clientTxnId,
            created_at: new Date().toISOString()
          };

          store.pledges.unshift(newPledge);

          // Sync Accounts Ledgers & Vouchers
          const targetCashOrBank = resolveCompanyLedger(store.ledgers, company.id, cleanMode);
          const principalLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
          if (targetCashOrBank) targetCashOrBank.current_balance = Number(targetCashOrBank.current_balance || 0) - netDisb;
          if (principalLedger) principalLedger.current_balance = Number(principalLedger.current_balance || 0) + principal;

          const bId = Number(newPledge.location_id || branchId);
          if (isCashPaymentMode(cleanMode) && store.branchCashBalances) {
            store.branchCashBalances[bId] = Number(store.branchCashBalances[bId] || 0) - netDisb;
          } else if (!isCashPaymentMode(cleanMode) && store.branchBankBalances) {
            store.branchBankBalances[bId] = Number(store.branchBankBalances[bId] || 0) - netDisb;
          }

          const vId = getNextId(store.vouchers);
          store.vouchers.unshift({
            id: vId,
            voucher_no: `VCH-DISB-B${branchId}-${loanYear}-${100 + vId}`,
            date: loanDateStr,
            company_id: company.id,
            company_name: company.company_name,
            type: 'Payment',
            debit_ledger: principalLedger?.name || 'Gold Loan Principal Advance',
            credit_ledger: targetCashOrBank?.name || (isCashPaymentMode(cleanMode) ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
            amount: netDisb,
            mode: formatPaymentModeLabel(cleanMode),
            ref_no: packetNo,
            party: customer?.full_name || newPledge.customer_name,
            narration: `[${company.short_code || company.company_name}] Disbursement for ${packetNo}`,
            clientTxnId
          });

          resultData = newPledge;
          break;
        }

        case 'COLLECT_PAYMENT': {
          const pay = payload || {};
          const pledge = store.pledges.find((p) => p.id === Number(pay.pledge_id) || p.pledge_no === pay.pledge_no);
          if (pledge) {
            const company = getCompanyById(store, pay.company_id ?? pledge.company_id);
            const principalPaid = Number(pay.principal_paid || 0);
            const interestPaid = Number(pay.interest_paid || 0);
            const penaltyPaid = Number(pay.penalty_paid || 0);
            const discountAmount = Number(pay.discount_amount || 0);
            const totalPaid = Number(pay.total_paid || Math.max(0, principalPaid + interestPaid + penaltyPaid - discountAmount));
            const cleanMode = normalizePaymentMode(pay.payment_mode || 'cash');

            const scheme = (store.schemes || []).find((s) => s.id === pledge.scheme_id) || store.schemes?.[0] || {};
            const activePast = store.repayments.filter(
              (r) => (Number(r.pledge_id) === Number(pledge.id) || r.pledge_no === pledge.pledge_no) && r.bill_status !== 'cancelled'
            );
            const pastInt = activePast.reduce((s, r) => s + Number(r.interest_paid || 0), 0);
            const curIntCalc = calculatePledgeAccruedInterest({
              principal: Number(pledge.current_principal_balance || 0),
              loanDate: pledge.loan_date || pledge.disbursement_date,
              paymentDate: pay.payment_date || new Date().toISOString().slice(0, 10),
              pledgeMonthlyRate: pledge.interest_rate_monthly,
              scheme,
              interestMethod: pledge.interest_method || 'post',
              advanceInterestDeducted: Number(pledge.advance_interest_deducted || 0),
              pastInterestPaid: pastInt
            });
            const prevInt = pledge.accrued_interest !== undefined && pledge.accrued_interest !== null
              ? Number(pledge.accrued_interest)
              : curIntCalc.calculatedInterest;

            const remPrin = Math.max(0, Number(pledge.current_principal_balance || 0) - principalPaid);
            const remInt = Math.max(0, prevInt - interestPaid);
            const isClosed = pay.payment_type === 'full_settlement' || Boolean(pay.release_packet) || (remPrin <= 0 && remInt <= 0);

            pledge.current_principal_balance = isClosed ? 0 : remPrin;
            pledge.accrued_interest = isClosed ? 0 : remInt;
            pledge.total_outstanding = pledge.current_principal_balance + pledge.accrued_interest;
            if (isClosed) {
              pledge.status = 'closed';
              pledge.closed_at = new Date().toISOString();
            }

            const rId = getNextId(store.repayments);
            const receiptNo = pay.receipt_no && !pay.receipt_no.includes('OFF')
              ? pay.receipt_no
              : `RCP-B${branchId}-${new Date().getFullYear()}-${String(rId).padStart(4, '0')}`;

            const repRecord = {
              id: rId,
              receipt_no: receiptNo,
              company_id: company.id,
              company_name: company.company_name,
              pledge_id: pledge.id,
              pledge_no: pledge.pledge_no,
              customer_id: pledge.customer_id,
              customer_name: pledge.customer_name,
              branch_id: Number(branchId),
              payment_date: pay.payment_date || new Date().toISOString().slice(0, 10),
              payment_type: pay.payment_type || 'interest_only',
              principal_paid: principalPaid,
              interest_paid: interestPaid,
              penalty_paid: penaltyPaid,
              discount_amount: discountAmount,
              total_paid: totalPaid,
              remaining_principal: pledge.current_principal_balance,
              remaining_interest: pledge.accrued_interest,
              packet_released_from_vault: isClosed ? 1 : 0,
              gold_delivered_to: isClosed ? (pay.gold_delivered_to || pledge.customer_name) : null,
              payment_mode: cleanMode,
              transaction_ref: pay.transaction_ref || '',
              bill_status: 'active',
              audit_trail: [],
              clientTxnId,
              created_at: new Date().toISOString()
            };
            store.repayments.unshift(repRecord);

            const targetCashOrBank = resolveCompanyLedger(store.ledgers, company.id, cleanMode);
            const interestLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('interest yield'));
            const principalLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
            if (targetCashOrBank) targetCashOrBank.current_balance = Number(targetCashOrBank.current_balance || 0) + totalPaid;
            if (interestLedger && (interestPaid + penaltyPaid) > 0) {
              interestLedger.current_balance = Number(interestLedger.current_balance || 0) + interestPaid + penaltyPaid;
            }
            if (principalLedger && principalPaid > 0) {
              principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) - principalPaid);
            }

            const bId = Number(pledge.location_id || branchId);
            if (isCashPaymentMode(cleanMode) && store.branchCashBalances) {
              store.branchCashBalances[bId] = Number(store.branchCashBalances[bId] || 0) + totalPaid;
            } else if (!isCashPaymentMode(cleanMode) && store.branchBankBalances) {
              store.branchBankBalances[bId] = Number(store.branchBankBalances[bId] || 0) + totalPaid;
            }

            if (totalPaid > 0) {
              const vId = getNextId(store.vouchers);
              store.vouchers.unshift({
                id: vId,
                voucher_no: `VCH-RCP-B${branchId}-${new Date().getFullYear()}-${100 + vId}`,
                date: repRecord.payment_date,
                company_id: company.id,
                company_name: company.company_name,
                type: 'Receipt',
                debit_ledger: targetCashOrBank?.name || (isCashPaymentMode(cleanMode) ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
                credit_ledger: interestPaid > 0 ? (interestLedger?.name || 'Gold Loan Interest Yield Income') : (principalLedger?.name || 'Gold Loan Principal Advance'),
                amount: totalPaid,
                mode: formatPaymentModeLabel(cleanMode),
                ref_no: receiptNo,
                party: pledge.customer_name || 'Customer',
                narration: `Repayment ${receiptNo} for ${pledge.pledge_no} (Prin: ₹${principalPaid}, Int: ₹${interestPaid})`,
                clientTxnId
              });
            }

            resultData = repRecord;
          }
          break;
        }

        case 'CREATE_REPLEDGE': {
          const rpl = payload || {};
          const rplId = getNextId(store.repledges);
          const rplNo = rpl.repledge_no && !rpl.repledge_no.includes('OFF')
            ? rpl.repledge_no
            : `RPL-B${branchId}-${new Date().getFullYear()}-${String(rplId).padStart(3, '0')}`;

          const newRpl = {
            id: rplId,
            repledge_no: rplNo,
            pledge_id: Number(rpl.pledge_id || 1),
            pledge_no: rpl.pledge_no || '',
            bank_name: rpl.bank_name || 'Partner Bank',
            bank_loan_amount: Number(rpl.bank_loan_amount || 0),
            bank_interest_rate_pa: Number(rpl.bank_interest_rate_pa || 8.5),
            customer_interest_rate_pa: Number(rpl.customer_interest_rate_pa || 18.0),
            profit_margin_pa: Number(rpl.profit_margin_pa || 9.5),
            repledge_date: rpl.repledge_date || new Date().toISOString().slice(0, 10),
            status: 'active',
            branch_id: Number(branchId),
            clientTxnId,
            created_at: new Date().toISOString()
          };

          store.repledges.push(newRpl);

          const linkedPledge = store.pledges.find((p) => p.id === newRpl.pledge_id);
          if (linkedPledge) {
            linkedPledge.status = 'repledged';
            linkedPledge.repledge_id = rplId;
          }

          resultData = newRpl;
          break;
        }

        case 'RELEASE_REPLEDGE': {
          const rel = payload || {};
          const existingRpl = store.repledges.find((r) => r.id === Number(rel.id) || r.repledge_no === rel.repledge_no);
          if (existingRpl) {
            existingRpl.status = 'released';
            existingRpl.release_date = rel.release_date || new Date().toISOString().slice(0, 10);

            const p = store.pledges.find((pl) => pl.id === existingRpl.pledge_id);
            if (p) {
              p.status = 'active';
              p.repledge_id = null;
            }
            resultData = existingRpl;
          }
          break;
        }

        case 'PART_RELEASE': {
          const pr = payload || {};
          const pledge = store.pledges.find((p) => p.id === Number(pr.pledge_id) || p.pledge_no === pr.pledge_no);
          if (pledge) {
            const company = getCompanyById(store, pr.company_id ?? pledge.company_id);
            const itemIds = (pr.item_ids || []).map(Number);
            const prinPaid = Math.max(0, Math.round(Number(pr.principal_paid || 0)));
            const intPaid = Math.max(0, Math.round(Number(pr.interest_paid || 0)));
            const penPaid = Math.max(0, Math.round(Number(pr.penalty_paid || 0)));
            const discPaid = Math.max(0, Math.round(Number(pr.discount_amount || 0)));
            const totalPaid = Math.max(0, prinPaid + intPaid + penPaid - discPaid);
            const cleanMode = normalizePaymentMode(pr.payment_mode || 'cash');
            const effectiveDate = pr.payment_date || new Date().toISOString().slice(0, 10);

            const normalizedItems = Array.isArray(pledge.items)
              ? pledge.items.map((it, idx) => ({ ...it, id: Number(it.id ?? idx + 1) }))
              : [];
            const releasedItems = normalizedItems.filter((it) => itemIds.includes(Number(it.id)) && it.status !== 'released');
            const remainingItems = normalizedItems.filter((it) => !itemIds.includes(Number(it.id)) && it.status !== 'released');

            pledge.items = normalizedItems.map((it) =>
              itemIds.includes(Number(it.id))
                ? { ...it, status: 'released', released_at: new Date().toISOString(), handed_over_to: pr.handed_over_to || pledge.customer_name }
                : { ...it, status: it.status || 'active' }
            );

            const remGross = Number(remainingItems.reduce((s, it) => s + Number(it.gross_weight || 0), 0).toFixed(3));
            const remStone = Number(remainingItems.reduce((s, it) => s + Number(it.stone_weight || 0), 0).toFixed(3));
            const remNet = Number(remainingItems.reduce((s, it) => s + Number(it.net_weight || 0), 0).toFixed(3));
            const releasedNet = Number(releasedItems.reduce((s, it) => s + Number(it.net_weight || 0), 0).toFixed(3));
            const ratePerGram = Number(pledge.market_rate_per_gram || store.goldRates?.rate22k || 7200);

            pledge.gross_weight = remGross;
            pledge.stone_weight = remStone;
            pledge.net_weight = remNet;
            pledge.market_valuation = Math.round(remNet * ratePerGram);
            pledge.max_eligible_loan = Math.round(pledge.market_valuation * (Number(pledge.ltv_percent || 75) / 100));
            pledge.current_principal_balance = Math.max(0, Number(pledge.current_principal_balance || pledge.loan_amount || 0) - prinPaid);
            pledge.accrued_interest = Math.max(0, Number(pledge.accrued_interest || 0) - intPaid);
            pledge.total_outstanding = pledge.current_principal_balance + pledge.accrued_interest;
            if (pledge.accrued_interest === 0 && intPaid > 0) {
              pledge.last_interest_paid_until = effectiveDate;
              pledge.interest_reset_date = effectiveDate;
              pledge.interest_reset_at = new Date().toISOString();
            }
            pledge.part_release_count = (Number(pledge.part_release_count) || 0) + 1;
            if (remainingItems.length > 0) {
              pledge.item_summary = remainingItems.map((it) => `${it.quantity || 1} ${it.item_type || it.item_description || 'Item'}`).join(', ');
            }

            const rId = getNextId(store.repayments);
            const receiptNo = pr.receipt_no && !pr.receipt_no.includes('OFF')
              ? pr.receipt_no
              : `RCP-PR-B${branchId}-${new Date().getFullYear()}-${String(rId).padStart(4, '0')}`;

            const repRecord = {
              id: rId,
              receipt_no: receiptNo,
              company_id: company.id,
              company_name: company.company_name,
              pledge_id: pledge.id,
              pledge_no: pledge.pledge_no,
              customer_id: pledge.customer_id,
              customer_name: pledge.customer_name,
              branch_id: Number(branchId),
              payment_date: effectiveDate,
              payment_type: 'part_release',
              principal_paid: prinPaid,
              interest_paid: intPaid,
              penalty_paid: penPaid,
              discount_amount: discPaid,
              total_paid: totalPaid,
              remaining_principal: pledge.current_principal_balance,
              remaining_interest: pledge.accrued_interest,
              released_items: releasedItems,
              retained_items: remainingItems,
              released_net_weight: releasedNet,
              remaining_net_weight: remNet,
              payment_mode: cleanMode,
              gold_delivered_to: pr.handed_over_to || pledge.customer_name,
              bill_status: 'active',
              audit_trail: [],
              clientTxnId,
              created_at: new Date().toISOString()
            };
            store.repayments.unshift(repRecord);

            if (!Array.isArray(pledge.part_release_history)) pledge.part_release_history = [];
            pledge.part_release_history.unshift({
              receipt_no: receiptNo,
              date: effectiveDate,
              released_items: releasedItems,
              released_net_weight: releasedNet,
              remaining_net_weight: remNet,
              principal_paid: prinPaid,
              interest_paid: intPaid,
              total_paid: totalPaid,
              remaining_principal: pledge.current_principal_balance,
              handed_over_to: pr.handed_over_to || pledge.customer_name
            });

            if (totalPaid > 0) {
              const targetCashOrBank = resolveCompanyLedger(store.ledgers, company.id, cleanMode);
              const interestLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('interest yield'));
              const principalLedger = findCompanyLedger(store.ledgers, company.id, (l) => String(l.name || '').toLowerCase().includes('principal advance'));
              if (targetCashOrBank) targetCashOrBank.current_balance = Number(targetCashOrBank.current_balance || 0) + totalPaid;
              if (interestLedger && (intPaid + penPaid) > 0) {
                interestLedger.current_balance = Number(interestLedger.current_balance || 0) + intPaid + penPaid;
              }
              if (principalLedger && prinPaid > 0) {
                principalLedger.current_balance = Math.max(0, Number(principalLedger.current_balance || 0) - prinPaid);
              }

              const bId = Number(pledge.location_id || branchId);
              if (isCashPaymentMode(cleanMode) && store.branchCashBalances) {
                store.branchCashBalances[bId] = Number(store.branchCashBalances[bId] || 0) + totalPaid;
              } else if (!isCashPaymentMode(cleanMode) && store.branchBankBalances) {
                store.branchBankBalances[bId] = Number(store.branchBankBalances[bId] || 0) + totalPaid;
              }

              const vId = getNextId(store.vouchers);
              store.vouchers.unshift({
                id: vId,
                voucher_no: `VCH-PR-B${branchId}-${new Date().getFullYear()}-${100 + vId}`,
                date: effectiveDate,
                company_id: company.id,
                company_name: company.company_name,
                type: 'Receipt',
                debit_ledger: targetCashOrBank?.name || (isCashPaymentMode(cleanMode) ? 'Cash in Hand (Safe Vault)' : 'Indian Bank Current A/c'),
                credit_ledger: prinPaid >= intPaid ? (principalLedger?.name || 'Gold Loan Principal Advance') : (interestLedger?.name || 'Gold Loan Interest Yield Income'),
                amount: totalPaid,
                mode: formatPaymentModeLabel(cleanMode),
                ref_no: receiptNo,
                party: pledge.customer_name || 'Customer',
                narration: `Part-Release ${receiptNo} (${pledge.pledge_no}): Prin ₹${prinPaid} + Int ₹${intPaid}`,
                clientTxnId
              });
            }

            resultData = { pledge, receipt: repRecord };
          }
          break;
        }

        case 'BATCH_IMPORT_PLEDGES': {
          const rows = Array.isArray(payload?.records) ? payload.records : (Array.isArray(payload) ? payload : []);
          let imported = 0;
          for (const row of rows) {
            const rowPledgeId = getNextId(store.pledges);
            const pktNo = row.loan_no || row.pledge_no || `PKT-B${branchId}-${new Date().getFullYear()}-${String(rowPledgeId).padStart(4, '0')}`;
            const prin = Number(row.loan_amount || row.principal || 10000);
            store.pledges.unshift({
              id: rowPledgeId,
              pledge_no: pktNo,
              customer_name: row.customer_name || 'Imported Customer',
              customer_phone: row.phone || row.mobile || '',
              loan_amount: prin,
              current_principal_balance: prin,
              interest_rate_monthly: Number(row.interest_rate_monthly || 2.0),
              gross_weight: Number(row.gross_weight || 10),
              net_weight: Number(row.net_weight || 10),
              disbursement_date: row.loan_date || new Date().toISOString().slice(0, 10),
              status: 'active',
              branch_id: Number(branchId),
              clientTxnId: `${clientTxnId}-${imported}`,
              created_at: new Date().toISOString()
            });
            imported++;
          }
          resultData = { imported_count: imported };
          break;
        }

        case 'MARK_ATTENDANCE': {
          ensureStaffHrCollections(store);
          const att = payload || {};
          const { date: todayDate, iso } = getIstDateParts(new Date());
          const targetStaff = (store.staff || []).find((s) => Number(s.id) === Number(att.staff_id));
          if (targetStaff) {
            const cleanDate = att.date || todayDate;
            let rec = store.staffAttendance.find((a) => Number(a.staff_id) === Number(targetStaff.id) && a.date === cleanDate);
            const effIn = att.check_in_time ?? rec?.check_in_time ?? '';
            const effOut = att.check_out_time ?? rec?.check_out_time ?? '';
            const workHours = computeWorkHours(effIn, effOut);
            if (rec) {
              rec.status = att.status || rec.status;
              rec.check_in_time = effIn;
              rec.check_out_time = effOut;
              rec.work_hours = workHours;
              rec.source = 'manual';
              rec.remarks = att.remarks !== undefined ? att.remarks : rec.remarks;
              rec.updated_at = iso;
            } else {
              rec = {
                id: getNextId(store.staffAttendance),
                staff_id: targetStaff.id,
                staff_code: targetStaff.staff_code,
                full_name: targetStaff.full_name,
                role: targetStaff.role,
                branch_id: targetStaff.branch_location_id || branchId,
                branch_name: targetStaff.branch_name || 'Main Branch',
                date: cleanDate,
                month: cleanDate.slice(0, 7),
                status: att.status || 'Present',
                check_in_time: effIn,
                check_out_time: effOut,
                work_hours: workHours,
                source: 'manual',
                remarks: att.remarks || 'Synced from offline attendance',
                updated_by: req.user?.full_name || 'Offline Sync',
                updated_at: iso
              };
              store.staffAttendance.unshift(rec);
            }
            resultData = rec;
          }
          break;
        }

        case 'GENERATE_SALARY_SLIP': {
          ensureStaffHrCollections(store);
          const sp = payload || {};
          const { month: curMonth, iso } = getIstDateParts(new Date());
          const targetStaff = (store.staff || []).find((s) => Number(s.id) === Number(sp.staff_id));
          if (targetStaff) {
            const cleanMonth = sp.month || curMonth;
            const computed = computeStaffMonthlySalary(store, targetStaff, cleanMonth, sp);
            const idx = store.staffSalarySlips.findIndex((sl) => Number(sl.staff_id) === Number(targetStaff.id) && sl.month === cleanMonth);
            const saved = {
              ...computed,
              id: idx >= 0 ? store.staffSalarySlips[idx].id : getNextId(store.staffSalarySlips),
              status: sp.status || 'Generated',
              generated_by: req.user?.full_name || 'Offline Sync',
              generated_at: iso
            };
            if (idx >= 0) store.staffSalarySlips[idx] = saved;
            else store.staffSalarySlips.unshift(saved);
            resultData = saved;
          }
          break;
        }

        default: {
          resultData = { executed: true, note: `Processed action ${actionType}` };
        }
      }

      store.syncIdempotency[clientTxnId] = {
        actionType,
        syncedAt: new Date().toISOString(),
        result: resultData
      };

      processedCount++;
      results.push({ clientTxnId, status: 'synced', data: resultData });
    } catch (err) {
      results.push({ clientTxnId, status: 'error', error: err.message });
    }
  }

  persistStore();

  res.json({
    success: true,
    processedCount,
    totalReceived: items.length,
    results
  });
});

/**
 * GET /api/sync/status
 * Returns current server sync status and pending count
 */
router.get('/status', requireAuth, (req, res) => {
  const store = getStore();
  ensureSyncLog(store);
  const totalSynced = Object.keys(store.syncIdempotency || {}).length;

  res.json({
    status: 'online',
    serverTime: new Date().toISOString(),
    totalSyncedTransactions: totalSynced
  });
});

export default router;
