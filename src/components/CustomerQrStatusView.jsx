import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Search,
  Calendar,
  Scale,
  IndianRupee,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Smartphone,
  X,
  RefreshCw,
  ArrowLeft,
  Printer,
  Share2
} from 'lucide-react';
import api from '../services/api';
import { QrCodeCanvas } from './QrCodeCanvas';

export default function CustomerQrStatusView({
  initialPledgeNo = '',
  isPreviewModal = false,
  onClose = null,
  onPaymentSuccess = null
}) {
  const [searchCode, setSearchCode] = useState(initialPledgeNo || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusData, setStatusData] = useState(null);

  const [payAmount, setPayAmount] = useState('');
  const [utrRef, setUtrRef] = useState('');
  const [payerName, setPayerName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [paymentReceipt, setPaymentReceipt] = useState(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const fetchPledgeStatus = async (codeToLoad) => {
    const clean = String(codeToLoad || '').trim().toUpperCase();
    if (!clean) {
      setError('Please enter your Pledge / Receipt Number (e.g. PKT-2026-0041).');
      return;
    }
    setLoading(true);
    setError('');
    setPaymentReceipt(null);
    try {
      const data = await api.getPublicPledgeStatus(clean);
      setStatusData(data);
      const suggested = data?.upi_payment?.suggested_amount || data?.dues?.accrued_interest || 0;
      setPayAmount(suggested > 0 ? String(suggested) : '');
      setPayerName(data?.pledge?.customer_name || '');
    } catch (err) {
      setStatusData(null);
      setError(err?.message || 'Unable to locate pledge status for this receipt code.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPledgeNo) {
      setSearchCode(initialPledgeNo);
      fetchPledgeStatus(initialPledgeNo);
    }
  }, [initialPledgeNo]);

  const handleCopyUpi = () => {
    const upiId = statusData?.upi_payment?.upi_id;
    if (!upiId) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(upiId).then(() => {
        setCopiedUpi(true);
        setTimeout(() => setCopiedUpi(false), 2000);
      }).catch(() => {});
    }
  };

  const handleConfirmUpiPay = async (e) => {
    e.preventDefault();
    if (!statusData?.pledge?.pledge_no) return;
    const amt = Math.round(Number(payAmount) || 0);
    if (amt <= 0) {
      setError('Please enter a valid payment amount greater than ₹0.');
      return;
    }
    if (String(utrRef || '').trim().length < 4) {
      setError('Please enter your UPI UTR / Transaction Reference Number (min 4 characters).');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await api.submitPublicUpiPayment(statusData.pledge.pledge_no, {
        amount: amt,
        utr_ref: utrRef.trim(),
        payer_name: payerName.trim()
      });
      setPaymentReceipt(res.receipt);
      setUtrRef('');
      await fetchPledgeStatus(statusData.pledge.pledge_no);
      if (onPaymentSuccess) onPaymentSuccess(res);
    } catch (err) {
      setError(err?.message || 'Could not record UPI payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeUpiUrl = (() => {
    if (!statusData?.upi_payment?.upi_id) return '';
    const amt = Math.max(0, Math.round(Number(payAmount) || statusData.upi_payment.suggested_amount || 0));
    const params = new URLSearchParams({
      pa: statusData.upi_payment.upi_id,
      pn: statusData.company?.name || 'MRT Gold Gold Finance',
      am: String(amt),
      cu: 'INR',
      tn: `Gold Loan ${statusData.pledge?.pledge_no || ''}`
    });
    return `upi://pay?${params.toString()}`;
  })();

  const statusColor = (statusLabel) => {
    if (statusLabel === 'Overdue') return 'text-rose-700 bg-rose-50 border-rose-200';
    if (statusLabel === 'Closed') return 'text-slate-700 bg-slate-100 border-slate-200';
    if (statusLabel === 'Cancelled') return 'text-slate-500 bg-slate-100 border-slate-200';
    return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  };

  const content = (
    <div className="w-full max-w-2xl mx-auto">
      {/* Top Brand Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-amber-50 via-white to-emerald-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center font-extrabold text-base shadow-sm">
              P360
            </div>
            <div>
              <div className="text-base font-bold text-slate-900">
                {statusData?.company?.name || 'MRT Gold Gold Finance'}
              </div>
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Customer Self-Service Loan Status &amp; UPI Payment Portal
              </div>
            </div>
          </div>
          {isPreviewModal && onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100"
              aria-label="Close customer status preview"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <a
              href="/"
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Staff Login
            </a>
          )}
        </div>

        {/* Lookup Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchPledgeStatus(searchCode);
          }}
          className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value.toUpperCase())}
              placeholder="Enter Pledge / Packet Number (e.g. PKT-2026-0041)"
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2"
          >
            {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Check Status
          </button>
        </form>

        <div className="p-5 sm:p-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {paymentReceipt && (
            <div
              id="MRT Gold-print-document"
              data-printable="true"
              className="printable-area rounded-2xl border-2 border-emerald-400 bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-5 shadow-sm space-y-4 print:border-none print:shadow-none print:bg-white"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-200">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-black text-base text-emerald-950">Official Payment Receipt Generated</h3>
                    <p className="text-xs text-emerald-800 font-mono">
                      Receipt No: <strong className="text-emerald-950">{paymentReceipt.receipt_no}</strong> · {paymentReceipt.payment_date}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Receipt</span>
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `*MRT GOLD OFFICIAL RECEIPT*\n` +
                      `Company: ${paymentReceipt.company_name || statusData?.company?.name || 'MRT Gold'}\n` +
                      `Receipt No: ${paymentReceipt.receipt_no}\n` +
                      `Date: ${paymentReceipt.payment_date}\n` +
                      `Pledge No: ${paymentReceipt.pledge_no || statusData?.pledge?.pledge_no}\n` +
                      `Customer: ${paymentReceipt.customer_name || statusData?.pledge?.customer_name}\n` +
                      `Total Paid: ₹${Number(paymentReceipt.total_paid || 0).toLocaleString('en-IN')}\n` +
                      `Principal Paid: ₹${Number(paymentReceipt.principal_paid || 0).toLocaleString('en-IN')}\n` +
                      `Interest Paid: ₹${Number(paymentReceipt.interest_paid || 0).toLocaleString('en-IN')}\n` +
                      `Remaining Principal Balance: ₹${Number(paymentReceipt.remaining_principal || 0).toLocaleString('en-IN')}\n` +
                      `Payment Mode: UPI (UTR: ${paymentReceipt.transaction_ref})\n` +
                      `Status: Payment Confirmed & Synced`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="bg-white rounded-xl p-3 border border-emerald-200">
                  <span className="text-slate-500 block">Total Amount Paid</span>
                  <strong className="font-mono text-base font-black text-emerald-700 block mt-0.5">
                    ₹{Number(paymentReceipt.total_paid || 0).toLocaleString('en-IN')}
                  </strong>
                </div>
                <div className="bg-white rounded-xl p-3 border border-emerald-200">
                  <span className="text-slate-500 block">Interest Paid</span>
                  <strong className="font-mono text-sm font-bold text-amber-900 block mt-0.5">
                    ₹{Number(paymentReceipt.interest_paid || 0).toLocaleString('en-IN')}
                  </strong>
                </div>
                <div className="bg-white rounded-xl p-3 border border-emerald-200">
                  <span className="text-slate-500 block">Principal Paid</span>
                  <strong className="font-mono text-sm font-bold text-slate-900 block mt-0.5">
                    ₹{Number(paymentReceipt.principal_paid || 0).toLocaleString('en-IN')}
                  </strong>
                </div>
                <div className="bg-white rounded-xl p-3 border border-emerald-200">
                  <span className="text-slate-500 block">Remaining Principal</span>
                  <strong className="font-mono text-base font-black text-indigo-900 block mt-0.5">
                    ₹{Number(paymentReceipt.remaining_principal || 0).toLocaleString('en-IN')}
                  </strong>
                </div>
              </div>

              <div className="text-[11px] text-emerald-800 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-emerald-200/60 font-medium">
                <span>Mode: <strong>UPI</strong> · UTR: <strong className="font-mono">{paymentReceipt.transaction_ref}</strong></span>
                <span>Loan: <strong className="font-mono">{paymentReceipt.pledge_no || statusData?.pledge?.pledge_no}</strong> ({statusData?.pledge?.customer_name})</span>
              </div>
            </div>
          )}

          {loading && !statusData && (
            <div className="py-12 text-center text-sm text-slate-500">
              Loading your verified pledge details...
            </div>
          )}

          {statusData?.pledge && (
            <>
              {/* Pledge Header Card */}
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pledge / Packet Number</div>
                  <div className="text-2xl font-extrabold text-slate-900 tracking-tight">{statusData.pledge.pledge_no}</div>
                  <div className="text-sm text-slate-700 font-medium mt-0.5">
                    {statusData.pledge.customer_name} <span className="text-slate-400">({statusData.pledge.customer_code})</span>
                  </div>
                </div>
                <div className={`px-3.5 py-1.5 rounded-lg border text-sm font-bold ${statusColor(statusData.pledge.status)}`}>
                  {statusData.pledge.status}
                  {statusData.pledge.is_overdue && statusData.pledge.overdue_days > 0
                    ? ` (${statusData.pledge.overdue_days}d)`
                    : ''}
                </div>
              </div>

              {/* Key Figures Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Principal Balance</div>
                  <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                    ₹{Number(statusData.dues.principal_balance || 0).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[11px] font-semibold text-amber-800 uppercase">Accrued Interest</div>
                  <div className="text-lg font-extrabold text-amber-900 tabular-nums mt-0.5">
                    ₹{Number(statusData.dues.accrued_interest || 0).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[11px] font-semibold text-blue-800 uppercase">Total Payoff Due</div>
                  <div className="text-lg font-extrabold text-blue-900 tabular-nums mt-0.5">
                    ₹{Number(statusData.dues.total_due || 0).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Due Date
                  </div>
                  <div className="text-base font-bold text-slate-900 tabular-nums mt-1">
                    {statusData.pledge.due_date}
                  </div>
                </div>
              </div>

              {/* Ornament & Custody Summary (Strictly Customer-Safe) */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                    <Scale className="w-4 h-4 text-amber-600" />
                    Pledged Jewels ({statusData.pledge.purity_karat})
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {Number(statusData.pledge.net_weight || 0).toFixed(2)} g Net
                  </span>
                </div>
                <div className="text-slate-700">{statusData.pledge.item_summary}</div>
                <div className="text-xs text-slate-500 pt-1 border-t border-slate-200 flex flex-wrap justify-between gap-2">
                  <span>Custody: <strong className="text-slate-700">{statusData.pledge.custody_status}</strong></span>
                  <span>Repayment Plan: <strong className="text-slate-700">{statusData.pledge.loan_repayment_type === 'emi' ? 'EMI Plan' : 'Interest Plan'}</strong></span>
                </div>
              </div>

              {/* EMI Progress if EMI Loan */}
              {statusData.emi && (
                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-900 uppercase">
                    <span>EMI Repayment Progress</span>
                    <span className="tabular-nums">
                      {statusData.emi.paid_installments} / {statusData.emi.total_installments} Paid
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-emerald-950">
                    <span>Monthly EMI: <strong className="tabular-nums">₹{Number(statusData.emi.emi_amount || 0).toLocaleString('en-IN')}</strong></span>
                    {statusData.emi.next_installment && (
                      <span>
                        Next Due: <strong className="tabular-nums">{statusData.emi.next_installment.due_date}</strong> (EMI #{statusData.emi.next_installment.installment_no})
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* UPI Online Payment Section for Active / Overdue Loans */}
              {statusData.upi_payment?.enabled && (
                <div className="rounded-2xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50/50 via-white to-blue-50/40 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-emerald-600" />
                        Instant UPI Interest / EMI Payment
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Scan the UPI QR or tap Pay via UPI App, then enter your UTR reference for instant receipt.
                      </p>
                    </div>
                  </div>

                  {/* Quick Amount Selectors */}
                  <div className="flex flex-wrap gap-2">
                    {statusData.dues.accrued_interest > 0 && (
                      <button
                        type="button"
                        onClick={() => setPayAmount(String(statusData.dues.accrued_interest))}
                        className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-xs font-bold text-amber-900 hover:bg-amber-100 tabular-nums"
                      >
                        Interest Due: ₹{Number(statusData.dues.accrued_interest).toLocaleString('en-IN')}
                      </button>
                    )}
                    {statusData.emi?.next_installment && (
                      <button
                        type="button"
                        onClick={() => setPayAmount(String(statusData.emi.next_installment.emi_amount))}
                        className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-900 hover:bg-emerald-100 tabular-nums"
                      >
                        Next EMI: ₹{Number(statusData.emi.next_installment.emi_amount).toLocaleString('en-IN')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPayAmount(String(statusData.dues.total_due))}
                      className="px-3 py-1.5 rounded-lg border border-blue-300 bg-blue-50 text-xs font-bold text-blue-900 hover:bg-blue-100 tabular-nums"
                    >
                      Full Payoff: ₹{Number(statusData.dues.total_due).toLocaleString('en-IN')}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                    {/* UPI QR Column */}
                    <div className="sm:col-span-5 flex flex-col items-center p-4 bg-white rounded-xl border border-slate-200">
                      {statusData.upi_payment?.payment_qr_image ? (
                        <div className="flex flex-col items-center">
                          <div className="w-[150px] h-[150px] p-1.5 border-2 border-emerald-400 rounded-xl bg-white shadow-xs flex items-center justify-center overflow-hidden">
                            <img
                              src={statusData.upi_payment.payment_qr_image}
                              alt="Official Company Payment QR Code"
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <span className="mt-2 text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300">
                            Verified Company Payment QR
                          </span>
                        </div>
                      ) : (
                        <QrCodeCanvas value={activeUpiUrl} size={140} alt="UPI Payment QR Code" />
                      )}
                      <div className="mt-2.5 text-center">
                        <div className="text-[11px] text-slate-500">Official Merchant UPI ID</div>
                        <div className="flex items-center justify-center gap-1.5 mt-0.5">
                          <span className="font-mono text-xs font-bold text-slate-900">{statusData.upi_payment.upi_id}</span>
                          <button
                            type="button"
                            onClick={handleCopyUpi}
                            className="p-1 rounded hover:bg-slate-100 text-slate-500"
                            title="Copy UPI ID"
                          >
                            {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      <a
                        href={activeUpiUrl}
                        className="mt-3 w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold text-center transition-colors"
                      >
                        Open UPI App (₹{Number(payAmount || 0).toLocaleString('en-IN')})
                      </a>
                    </div>

                    {/* UTR Confirmation Form */}
                    <form onSubmit={handleConfirmUpiPay} className="sm:col-span-7 space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Payment Amount (₹)
                        </label>
                        <div className="relative">
                          <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="number"
                            min="1"
                            required
                            value={payAmount}
                            onChange={(e) => setPayAmount(e.target.value)}
                            className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          UPI UTR / Transaction Reference No.
                        </label>
                        <input
                          type="text"
                          required
                          value={utrRef}
                          onChange={(e) => setUtrRef(e.target.value)}
                          placeholder="e.g. UTR429811024589"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Payer Name
                        </label>
                        <input
                          type="text"
                          value={payerName}
                          onChange={(e) => setPayerName(e.target.value)}
                          placeholder="Borrower / Payer Name"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-bold transition-colors"
                      >
                        {submitting ? 'Confirming UPI Receipt...' : 'Confirm UPI Payment & Generate Receipt'}
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* Recent Receipts */}
              {Array.isArray(statusData.recent_receipts) && statusData.recent_receipts.length > 0 && (
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                    Recent Payment Receipts
                  </div>
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                    {statusData.recent_receipts.map((rec) => (
                      <div key={rec.receipt_no} className="px-3.5 py-2.5 bg-white flex items-center justify-between text-xs">
                        <div>
                          <span className="font-bold text-slate-900">{rec.receipt_no}</span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-600">{rec.payment_date}</span>
                        </div>
                        <div className="font-bold text-emerald-700 tabular-nums">
                          ₹{Number(rec.total_paid || 0).toLocaleString('en-IN')} ({String(rec.payment_mode || 'UPI').toUpperCase()})
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );

  if (isPreviewModal) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto">{content}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4">
      {content}
    </div>
  );
}
