/**
 * MRT Gold WhatsApp Receipt & Due Reminder Utilities
 * Formats structured WhatsApp messages and builds safe wa.me links
 * using verified 10-digit customer mobile numbers (no window.open needed).
 */

export function normalizeWhatsAppPhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length > 10) return `91${digits.slice(-10)}`;
  return digits;
}

export function formatINRPlain(val) {
  return `Rs. ${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

export function buildWhatsAppLink(rawPhone, message) {
  const phone = normalizeWhatsAppPhone(rawPhone);
  const encodedText = encodeURIComponent(String(message || '').trim());
  if (!phone) {
    return `https://wa.me/?text=${encodedText}`;
  }
  return `https://wa.me/${phone}?text=${encodedText}`;
}

export function buildPledgeReceiptMessage(pledge, company = {}) {
  const companyName = company?.company_name || 'MRT Gold Gold Finance & Bankers';
  const companyPhone = company?.phone || '+91 44 2434 5678';
  const pledgeNo = pledge?.pledge_no || 'N/A';
  const customerName = pledge?.customer_name || pledge?.customerName || 'Valued Customer';
  const netWt = Number(pledge?.net_weight || 0).toFixed(3);
  const purity = pledge?.purity_karat || '22K';
  const loanAmt = formatINRPlain(pledge?.loan_amount || pledge?.current_principal_balance || 0);
  const netDisb = formatINRPlain(pledge?.net_disbursed_amount || pledge?.loan_amount || 0);
  const rate = pledge?.interest_rate_monthly || 1.5;
  const dueDate = pledge?.due_date || 'N/A';
  const itemsSummary = pledge?.item_summary || 'Gold Ornaments';
  const receiptUrl = typeof window !== 'undefined' ? `${window.location.origin}/?ticket=${encodeURIComponent(pledgeNo)}` : '';

  return [
    `*${companyName}*`,
    `GOLD PLEDGE RECEIPT`,
    `------------------------------`,
    `Customer: ${customerName}`,
    `Pledge / Loan No: *${pledgeNo}*`,
    `Date: ${pledge?.disbursement_date || new Date().toISOString().split('T')[0]}`,
    `Ornaments: ${itemsSummary}`,
    `Certified Net Wt: *${netWt}g (${purity})*`,
    `Sanctioned Principal: *${loanAmt}*`,
    `Net Cash Disbursed: ${netDisb}`,
    `Interest Rate: ${rate}% / month`,
    `Maturity / Due Date: *${dueDate}*`,
    `------------------------------`,
    `Please keep your original pawn ticket safe for redemption. Pay monthly interest regularly to avoid overdue charges.`,
    receiptUrl ? `Ref Link: ${receiptUrl}` : '',
    `Branch Helpdesk: ${companyPhone}`
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildRenewalReceiptMessage(pledge, company = {}) {
  const companyName = company?.company_name || 'MRT Gold Gold Finance & Bankers';
  const companyPhone = company?.phone || '+91 44 2434 5678';
  const pledgeNo = pledge?.pledge_no || 'N/A';
  const customerName = pledge?.customer_name || pledge?.customerName || 'Valued Customer';
  const latestRenewal = Array.isArray(pledge?.renewal_history) ? pledge.renewal_history[0] : null;
  const cycleNo = latestRenewal?.renewal_no || pledge?.renewal_count || 1;
  const settledInt = formatINRPlain(latestRenewal?.settled_interest || 0);
  const newLoan = formatINRPlain(latestRenewal?.new_loan_amount || pledge?.loan_amount || 0);

  return [
    `*${companyName}*`,
    `LOAN RENEWAL & RE-VALUATION RECEIPT`,
    `------------------------------`,
    `Customer: ${customerName}`,
    `Same Loan No: *${pledgeNo}* (Cycle #${cycleNo})`,
    `Renewal Date: ${latestRenewal?.date || pledge?.disbursement_date || new Date().toISOString().split('T')[0]}`,
    `Interest Settled: ${settledInt}`,
    `Re-Valued Principal: *${newLoan}*`,
    `New Maturity Date: *${pledge?.due_date || 'N/A'}*`,
    `Net Gold Wt: ${Number(pledge?.net_weight || 0).toFixed(3)}g (${pledge?.purity_karat || '22K'})`,
    `------------------------------`,
    `Thank you for renewing your gold loan with ${companyName}.`,
    `Branch Helpdesk: ${companyPhone}`
  ].join('\n');
}

export function buildRepaymentReceiptMessage(receipt, pledge = {}, company = {}) {
  const companyName = company?.company_name || 'MRT Gold Gold Finance & Bankers';
  const companyPhone = company?.phone || '+91 44 2434 5678';
  const receiptNo = receipt?.receipt_no || 'RCP';
  const pledgeNo = receipt?.pledge_no || pledge?.pledge_no || 'N/A';
  const customerName = receipt?.customer_name || pledge?.customer_name || 'Valued Customer';
  const isClosed = Boolean(receipt?.packet_released_from_vault || Number(receipt?.remaining_principal) === 0);

  return [
    `*${companyName}*`,
    `${isClosed ? 'LOAN SETTLEMENT & GOLD RELEASE RECEIPT' : 'INTEREST / PRINCIPAL PAYMENT RECEIPT'}`,
    `------------------------------`,
    `Receipt No: *${receiptNo}*`,
    `Loan / Pledge No: *${pledgeNo}*`,
    `Customer: ${customerName}`,
    `Payment Date: ${receipt?.payment_date || new Date().toISOString().split('T')[0]}`,
    `Principal Paid: ${formatINRPlain(receipt?.principal_paid || 0)}`,
    `Interest Paid: ${formatINRPlain(receipt?.interest_paid || 0)}`,
    Number(receipt?.penalty_paid || 0) > 0 ? `Overdue Penalty: ${formatINRPlain(receipt.penalty_paid)}` : '',
    `Total Amount Paid: *${formatINRPlain(receipt?.total_paid || 0)}*`,
    `Mode: ${String(receipt?.payment_mode || 'CASH').toUpperCase()}`,
    `Remaining Principal: *${formatINRPlain(receipt?.remaining_principal ?? 0)}*`,
    receipt?.remaining_interest !== undefined && !isClosed ? `Remaining Interest: *${formatINRPlain(receipt.remaining_interest)}*` : '',
    receipt?.total_remaining_balance !== undefined && !isClosed ? `Total Remaining Due: *${formatINRPlain(receipt.total_remaining_balance)}*` : '',
    `Status: ${isClosed ? 'LOAN CLOSED — GOLD PACKET RELEASED' : 'ACTIVE — GOLD SECURED IN VAULT'}`,
    `------------------------------`,
    `Thank you for your payment!`,
    `Branch Helpdesk: ${companyPhone}`
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildDueReminderMessage(pledge, company = {}, mode = 'due') {
  const companyName = company?.company_name || 'MRT Gold Gold Finance & Bankers';
  const companyPhone = company?.phone || '+91 44 2434 5678';
  const pledgeNo = pledge?.pledge_no || 'N/A';
  const customerName = pledge?.customer_name || pledge?.customerName || 'Valued Customer';
  const principal = formatINRPlain(pledge?.current_principal_balance ?? pledge?.loan_amount ?? 0);
  const interest = formatINRPlain(pledge?.accrued_interest ?? pledge?.accruedInterest ?? 0);
  const totalPayable = formatINRPlain(
    Number(pledge?.current_principal_balance ?? pledge?.loan_amount ?? 0) +
      Number(pledge?.accrued_interest ?? pledge?.accruedInterest ?? 0)
  );
  const overdueDays = Number(pledge?.overdueDays ?? pledge?.overdue_days ?? 0);

  const heading =
    mode === 'auction'
      ? 'FINAL STATUTORY AUCTION NOTICE'
      : overdueDays > 0 || mode === 'overdue'
        ? 'OVERDUE PAYMENT REMINDER'
        : 'FRIENDLY DUE-DATE & INTEREST REMINDER';

  return [
    `*${companyName}*`,
    `*${heading}*`,
    `------------------------------`,
    `Dear ${customerName},`,
    `Pledge / Loan No: *${pledgeNo}*`,
    `Gold Ornaments: ${pledge?.item_summary || 'Gold Ornaments'} (${Number(pledge?.net_weight || 0).toFixed(3)}g)`,
    `Maturity / Due Date: *${pledge?.due_date || 'N/A'}*`,
    overdueDays > 0 ? `Overdue Duration: *${overdueDays} Days Past Due*` : '',
    `Principal Balance: ${principal}`,
    `Accrued Interest Due: *${interest}*`,
    `Total Payoff Estimate: *${totalPayable}*`,
    `------------------------------`,
    mode === 'auction'
      ? `URGENT: Please settle or renew within 7 days to prevent public auction of pledged ornaments under the Pawn Brokers Act.`
      : `Please remit your due interest or renew your loan at the branch counter or via UPI quoting Pledge No ${pledgeNo} to avoid penalty charges.`,
    `Branch Helpdesk: ${companyPhone}`
  ]
    .filter(Boolean)
    .join('\n');
}
