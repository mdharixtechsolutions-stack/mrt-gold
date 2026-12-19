import React, { useEffect } from 'react';
import {
  Printer,
  X,
  CheckCircle2,
  Building2,
  FileText,
  User,
  Calendar,
  CreditCard,
  Lock,
  ArrowRightLeft,
  ShieldCheck,
  Send
} from 'lucide-react';
import WhatsAppShareButton from './WhatsAppShareButton.jsx';

export default function RepledgeReceiptModal({ receipt, company, onClose }) {
  useEffect(() => {
    if (!receipt || typeof document === 'undefined') return undefined;
    document.body.setAttribute('data-modal-print-open', 'true');
    return () => {
      document.body.removeAttribute('data-modal-print-open');
    };
  }, [receipt]);

  if (!receipt) return null;

  const isRelease = receipt.category === 'repledge_release';
  const isPayment = !isRelease;

  const companyName = company?.company_name || 'Sri Murugan Gold Finance';
  const companyAddress = company?.address || '124, South Usman Road, T. Nagar, Chennai - 600017';
  const companyPhone = company?.phone || '+91 98400 01100';
  const companyLicense = company?.license_no || 'PB/CHN/2026/891';

  const formatCurrency = (amt) => {
    return '₹' + Number(amt || 0).toLocaleString('en-IN');
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl flex flex-col font-sans">
        {/* Top Control Bar (Hidden in Print) */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50/90 print:hidden shrink-0">
          <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-lg ${isRelease ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'}`}>
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {isRelease ? 'Repledge Item Release Gatepass' : 'Repledge Payment Receipt'}
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">
                {receipt.receipt_no}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <WhatsAppShareButton
              phone={receipt.customer_phone || ''}
              customerName={receipt.customer_name || 'Associate Bank'}
              pledgeNo={receipt.pledge_no}
              loanAmount={receipt.total_amount || receipt.total_paid}
              dueDate={receipt.date}
              receiptData={{
                receipt_no: receipt.receipt_no,
                amount_paid: receipt.total_amount || receipt.total_paid,
                remaining_principal: receipt.remaining_balance || 0,
                type: receipt.type || 'payment'
              }}
            />

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* PRINTABLE RECEIPT CONTENT */}
        <div
          id="MRT Gold-print-document"
          data-printable="true"
          className="printable-area p-6 sm:p-8 space-y-5 text-slate-900 text-xs"
        >
          {/* Header */}
          <div className="text-center pb-4 border-b border-slate-200">
            <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold uppercase tracking-wider mb-2">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              MRT Gold Refinance &amp; Associate Bank Custody
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              {companyName}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {companyAddress}
            </p>
            <p className="text-[10px] text-slate-400 font-mono mt-0.5">
              Licence: {companyLicense} | Phone: {companyPhone}
            </p>

            <div className="mt-3 inline-block px-4 py-1 rounded-md bg-amber-50 border border-amber-200 font-extrabold text-[12px] text-amber-950 uppercase tracking-widest">
              {isRelease ? 'ASSOCIATE BANK RELEASE & VAULT HANDOVER GATEPASS' : 'ASSOCIATE BANK REPAYMENT RECEIPT'}
            </div>
          </div>

          {/* Receipt Info Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono text-[11px]">
            <div>
              <span className="block text-[9px] uppercase text-slate-500 font-sans font-bold">Receipt / Voucher #</span>
              <strong className="text-slate-950">{receipt.receipt_no}</strong>
            </div>
            <div>
              <span className="block text-[9px] uppercase text-slate-500 font-sans font-bold">Date &amp; Time</span>
              <span className="text-slate-800">{receipt.date || receipt.payment_date || receipt.release_date} {receipt.time}</span>
            </div>
            <div>
              <span className="block text-[9px] uppercase text-slate-500 font-sans font-bold">Repledge Packet</span>
              <strong className="text-blue-900">{receipt.repledge_no}</strong>
            </div>
            <div>
              <span className="block text-[9px] uppercase text-slate-500 font-sans font-bold">Original Pledge #</span>
              <strong className="text-amber-900">{receipt.pledge_no}</strong>
            </div>
          </div>

          {/* Date Timeline & Total Days Elapsed Strip */}
          <div className="grid grid-cols-3 gap-2 bg-blue-50/70 border border-blue-200 rounded-xl p-2.5 font-mono text-[11px]">
            <div>
              <span className="block text-[9px] uppercase text-slate-500 font-sans font-bold">Repledge Date</span>
              <strong className="text-slate-900">{receipt.repledge_date || 'N/A'}</strong>
            </div>
            <div>
              <span className="block text-[9px] uppercase text-slate-500 font-sans font-bold">{isRelease ? 'Release Date' : 'Payment Date'}</span>
              <strong className="text-blue-950">{receipt.payment_date || receipt.release_date || receipt.date}</strong>
            </div>
            <div>
              <span className="block text-[9px] uppercase text-slate-500 font-sans font-bold">Total Days in Bank</span>
              <strong className="text-amber-900 font-black">{receipt.total_days !== undefined ? receipt.total_days : 'N/A'} Days</strong>
            </div>
          </div>

          {/* Associate Bank & Custody Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-blue-600" /> Associate Bank Details
              </span>
              <div className="flex justify-between">
                <span className="text-slate-500">Associate Bank:</span>
                <span className="font-bold text-slate-900">{receipt.bank_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Bank Branch:</span>
                <span className="font-semibold text-slate-800">{receipt.bank_branch || 'Main Branch'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Bank Ref Loan #:</span>
                <span className="font-mono font-bold text-slate-900">{receipt.bank_loan_ref_no}</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-amber-600" /> Borrower &amp; Pledged-In Name
              </span>
              <div className="flex justify-between">
                <span className="text-slate-500">Borrower:</span>
                <span className="font-bold text-slate-900">{receipt.customer_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pledged In Whose Name:</span>
                <span className="font-bold text-indigo-900 bg-indigo-50 px-1.5 py-0.5 rounded">
                  {receipt.pledged_in_name || receipt.customer_name || 'Staff Authorized'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Handled / Retrieved By:</span>
                <span className="font-semibold text-slate-900">{receipt.handled_by || 'Staff'}</span>
              </div>
            </div>
          </div>

          {/* PAYMENT BREAKDOWN (If Payment) */}
          {isPayment && (
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-2">
              <div className="flex justify-between items-center pb-2 border-b border-amber-200">
                <span className="font-bold text-slate-800">Payment Category / Type:</span>
                <span className="font-mono font-extrabold uppercase px-2 py-0.5 rounded bg-amber-200 text-amber-950">
                  {receipt.type === 'interest' ? 'Interest Payment' : receipt.type === 'principal' ? 'Part Principal Payment' : 'Full Settlement'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[11px]">
                <div>
                  <span className="text-[9px] uppercase font-sans text-slate-500 block">Principal Paid</span>
                  <span className="font-bold text-slate-900">{formatCurrency(receipt.principal_paid)}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-sans text-slate-500 block">Interest Paid</span>
                  <span className="font-bold text-amber-900">{formatCurrency(receipt.interest_paid)}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-sans text-slate-500 block">Total Amount Paid</span>
                  <span className="font-extrabold text-emerald-800 text-sm">{formatCurrency(receipt.total_amount)}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-sans text-slate-500 block">Remaining Balance</span>
                  <span className="font-extrabold text-blue-950 text-sm">{formatCurrency(receipt.remaining_balance)}</span>
                </div>
              </div>
              <div className="pt-2 text-[10px] text-slate-600 flex justify-between border-t border-amber-100">
                <span>Payment Mode: <strong>{String(receipt.payment_mode || 'bank').toUpperCase()}</strong></span>
                {receipt.transaction_ref && <span>Ref #: <strong>{receipt.transaction_ref}</strong></span>}
              </div>
            </div>
          )}

          {/* ITEM RELEASE BREAKDOWN (If Release) */}
          {isRelease && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100/90 px-3 py-2 font-bold text-[11px] text-slate-800 flex justify-between items-center">
                <span>Released Jewels / Ornaments Retrieved From Bank</span>
                <span className="font-mono text-indigo-900">
                  Total Items: {receipt.released_items_count || receipt.items?.length || 1}
                </span>
              </div>
              <table className="w-full text-[11px] divide-y divide-slate-200">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="p-2 text-left">#</th>
                    <th className="p-2 text-left">Ornament Description</th>
                    <th className="p-2 text-center">Qty</th>
                    <th className="p-2 text-right">Gross Wt</th>
                    <th className="p-2 text-right">Net Wt</th>
                    <th className="p-2 text-center">Purity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono">
                  {receipt.items && receipt.items.length > 0 ? (
                    receipt.items.map((it, idx) => (
                      <tr key={it.id || idx}>
                        <td className="p-2 text-slate-500">{idx + 1}</td>
                        <td className="p-2 font-sans font-bold text-slate-900">{it.item_description || it.item_type || 'Gold Ornament'}</td>
                        <td className="p-2 text-center">{it.quantity || 1}</td>
                        <td className="p-2 text-right">{Number(it.gross_weight || 0).toFixed(3)}g</td>
                        <td className="p-2 text-right font-bold text-amber-900">{Number(it.net_weight || 0).toFixed(3)}g</td>
                        <td className="p-2 text-center font-bold">{it.purity || '22K'}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="p-2 text-slate-500">1</td>
                      <td className="p-2 font-sans font-bold text-slate-900">Gold Ornaments Released</td>
                      <td className="p-2 text-center">1</td>
                      <td className="p-2 text-right">{Number(receipt.released_gross_weight || 0).toFixed(3)}g</td>
                      <td className="p-2 text-right font-bold text-amber-900">{Number(receipt.released_net_weight || 0).toFixed(3)}g</td>
                      <td className="p-2 text-center font-bold">22K</td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-amber-50/70 border-t border-amber-200 font-mono font-bold text-[11px]">
                  <tr>
                    <td colSpan="3" className="p-2 text-right font-sans text-slate-700">Total Certified Gold Released:</td>
                    <td className="p-2 text-right">{Number(receipt.released_gross_weight || 0).toFixed(3)}g</td>
                    <td className="p-2 text-right text-amber-950 font-black">{Number(receipt.released_net_weight || 0).toFixed(3)}g</td>
                    <td className="p-2 text-center">22K</td>
                  </tr>
                </tfoot>
              </table>

              <div className="p-3 bg-indigo-50/60 border-t border-indigo-100 flex flex-wrap justify-between items-center text-[10px] text-indigo-950 font-mono">
                <span>Returned Vault Custody: <strong>{receipt.return_vault_location}</strong></span>
                <span>Retrieved &amp; Verified By: <strong>{receipt.handled_by}</strong></span>
              </div>
            </div>
          )}

          {/* Dual Signature Blocks */}
          <div className="pt-6 grid grid-cols-2 gap-8 text-center text-[10px] text-slate-600">
            <div className="border-t border-dashed border-slate-300 pt-2">
              <span className="font-bold text-slate-900 block">{receipt.handled_by || 'Authorized Handover Executive'}</span>
              <span className="text-[9px] text-slate-500">Field Executive / Handled By Signature</span>
            </div>
            <div className="border-t border-dashed border-slate-300 pt-2">
              <span className="font-bold text-slate-900 block">For {companyName}</span>
              <span className="text-[9px] text-slate-500">Shop Vault Custodian / Branch Manager</span>
            </div>
          </div>

          {/* Footer Note */}
          <div className="text-center text-[9px] text-slate-400 pt-2 border-t border-slate-100">
            Computer generated document. Synchronized with MRT Gold Gold Finance Engine &amp; Double-Entry Ledgers in real time.
          </div>
        </div>
      </div>
    </div>
  );
}
