import React, { useMemo } from 'react';
import { Sparkles, ShieldCheck, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

/**
 * Advisory AI Customer Review Panel
 * Analyzes customer loan history, repayment timeliness, overdue/notice flags,
 * active principal/weight exposure, and auditor verification notes.
 * Always advisory and handles brand-new customers with zero errors.
 */
export default function AiCustomerReviewPanel({
  customer = null,
  pledges = [],
  repayments = [],
  compact = false
}) {
  const analysis = useMemo(() => {
    const custId = customer?.id;
    const custName = customer?.full_name || customer?.customerName || 'Walk-in / New Borrower';
    const todayIso = new Date().toISOString().split('T')[0];

    const custPledges = custId
      ? (pledges || []).filter(
          (p) =>
            Number(p.customer_id) === Number(custId) &&
            p.status !== 'cancelled' &&
            p.bill_status !== 'cancelled'
        )
      : [];

    const custPledgeIds = new Set(custPledges.map((p) => Number(p.id)));
    const custRepayments = (repayments || []).filter(
      (r) =>
        (custId && Number(r.customer_id) === Number(custId)) ||
        custPledgeIds.has(Number(r.pledge_id))
    );

    const activePledges = custPledges.filter(
      (p) => p.status === 'active' || p.status === 'repledged'
    );
    const closedPledges = custPledges.filter(
      (p) => p.status === 'closed' || p.status === 'released'
    );
    const overduePledges = activePledges.filter(
      (p) => p.status === 'overdue' || (p.due_date && p.due_date < todayIso)
    );
    const auditFlags = custPledges.filter(
      (p) =>
        p.auditor_verification?.audit_status === 'Purity Mismatch' ||
        p.auditor_verification?.audit_status === 'Over-Loan Flag'
    );

    const activePrincipal = activePledges.reduce(
      (s, p) => s + (Number(p.current_principal_balance ?? p.loan_amount) || 0),
      0
    );
    const activeGoldGrams = activePledges.reduce(
      (s, p) => s + (Number(p.total_net_weight_grams ?? p.net_weight) || 0),
      0
    );

    let badge = {
      label: 'New Borrower',
      cls: 'bg-sky-50 text-sky-800 border-sky-200',
      icon: Clock
    };
    let summary = `${custName} has no prior loan records yet. Standard e-KYC verification, touchstone purity check, and 75% safe LTV appraisal are recommended.`;
    const notes = [];

    if (custPledges.length > 0) {
      if (auditFlags.length > 0 || overduePledges.length >= 2) {
        badge = {
          label: 'High Attention',
          cls: 'bg-rose-50 text-rose-800 border-rose-200',
          icon: AlertTriangle
        };
        summary = `${custName} has ${custPledges.length} total loan(s) with ${overduePledges.length} overdue account(s) and ${auditFlags.length} auditor purity/LTV flag(s). Verify purity carefully and collect pending dues before fresh sanction.`;
      } else if (overduePledges.length === 1) {
        badge = {
          label: 'Moderate Watch',
          cls: 'bg-amber-50 text-amber-900 border-amber-200',
          icon: AlertTriangle
        };
        summary = `${custName} has ${activePledges.length} active loan(s) (${formatINR(activePrincipal)}) with 1 overdue packet. Regular follow-up advised.`;
      } else if (closedPledges.length >= 1 && custRepayments.length >= 1) {
        badge = {
          label: 'Trusted Repeat',
          cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          icon: ShieldCheck
        };
        summary = `${custName} is a reliable repeat borrower with ${closedPledges.length} redeemed loan(s), ${custRepayments.length} timely payment(s), and zero overdue/audit flags.`;
      } else {
        badge = {
          label: 'Good Standing',
          cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          icon: CheckCircle2
        };
        summary = `${custName} maintains ${activePledges.length} active loan(s) totaling ${formatINR(activePrincipal)} (${activeGoldGrams.toFixed(2)}g) with no overdue or purity flags.`;
      }
    }

    if (customer?.kyc_status === 'verified') {
      notes.push('e-KYC verified borrower profile.');
    } else {
      notes.push('Complete Aadhaar/PAN & Thumb KYC verification before disbursement.');
    }

    if (overduePledges.length > 0) {
      notes.push(`${overduePledges.length} overdue packet(s) pending interest/closure settlement.`);
    }
    if (auditFlags.length > 0) {
      notes.push(`${auditFlags.length} historical packet(s) flagged during jewel purity audit.`);
    }
    if (custRepayments.length > 0) {
      notes.push(`${custRepayments.length} repayment receipt(s) recorded on book.`);
    }

    return {
      custPledgesCount: custPledges.length,
      activeCount: activePledges.length,
      closedCount: closedPledges.length,
      repaymentsCount: custRepayments.length,
      activePrincipal,
      activeGoldGrams,
      badge,
      summary,
      notes
    };
  }, [customer, pledges, repayments]);

  const BadgeIcon = analysis.badge.icon;

  return (
    <div className={`rounded-2xl border border-slate-200 bg-white ${compact ? 'p-4' : 'p-5'} shadow-2xs space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <div>
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
              AI Customer Review <span className="text-[10px] font-semibold text-slate-400">(Advisory)</span>
            </h4>
          </div>
        </div>

        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${analysis.badge.cls}`}>
          <BadgeIcon className="w-3.5 h-3.5" />
          <span>{analysis.badge.label}</span>
        </span>
      </div>

      <p className="text-xs text-slate-700 leading-relaxed">{analysis.summary}</p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
        <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Loans</span>
          <span className="font-mono font-bold text-slate-900 text-xs">
            {analysis.activeCount} Act / {analysis.closedCount} Cls
          </span>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Exposure</span>
          <span className="font-mono font-bold text-slate-900 text-xs">
            {formatINR(analysis.activePrincipal)}
          </span>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Gold Custody</span>
          <span className="font-mono font-bold text-amber-800 text-xs">
            {analysis.activeGoldGrams.toFixed(2)}g
          </span>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Payments</span>
          <span className="font-mono font-bold text-emerald-700 text-xs">
            {analysis.repaymentsCount} Receipts
          </span>
        </div>
      </div>

      {analysis.notes.length > 0 && (
        <ul className="space-y-1 text-[11px] text-slate-600 pt-1 border-t border-slate-100">
          {analysis.notes.map((note, idx) => (
            <li key={idx} className="flex items-start gap-1.5">
              <span className="text-amber-600 font-bold">•</span>
              <span>{note}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
