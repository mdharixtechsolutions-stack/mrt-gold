import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  X,
  Coins,
  Printer,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Building2,
  FileCheck,
  ArrowLeft,
  Calendar,
  FileText,
  Receipt,
  Clock,
  Scissors,
  Scale,
  PackageOpen
} from 'lucide-react';
import { api } from '../services/api.js';
import SignaturePad from './SignaturePad.jsx';
import WhatsAppShareButton from './WhatsAppShareButton.jsx';
import { buildRepaymentReceiptMessage } from '../utils/whatsappUtils.js';
import { exportReceiptToPDF } from '../utils/exportUtils.js';

export default function RepaymentModal({
  pledge,
  companyProfile = {},
  companies = [],
  layout = 'landscape',
  fromFullView = false,
  onBackToFullView = null,
  onClose,
  onPaymentSuccess
}) {
  const todayIso = new Date().toISOString().split('T')[0];
  const [selectedCompanyId, setSelectedCompanyId] = useState(
    Number(pledge?.company_id) || companies[0]?.id || 1
  );
  const [paymentDate, setPaymentDate] = useState(todayIso);
  const [paymentType, setPaymentType] = useState('full_settlement'); // 'full_settlement' | 'interest_only' | 'part_principal' | 'part_release' | 'emi_installment'
  const [calcQuote, setCalcQuote] = useState(null);
  const [loadingQuote, setLoadingQuote] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Form fields
  const [principalPaid, setPrincipalPaid] = useState(pledge?.current_principal_balance || 0);
  const [interestPaid, setInterestPaid] = useState(0);
  const [penaltyPaid, setPenaltyPaid] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paymentMode, setPaymentMode] = useState('cash');
  const [transactionRef, setTransactionRef] = useState('');
  const [releasePacket, setReleasePacket] = useState(true);
  const [goldDeliveredTo, setGoldDeliveredTo] = useState(pledge?.customer_name || pledge?.customer?.full_name || '');
  const [remarks, setRemarks] = useState('');
  const [selectedReleaseIds, setSelectedReleaseIds] = useState([]);
  const [completedReceipt, setCompletedReceipt] = useState(null);
  const [receiptPrintFormat, setReceiptPrintFormat] = useState(() =>
    companyProfile?.receipt_printer_type === 'thermal_80mm' || companyProfile?.receipt_printer_type === 'thermal_3inch'
      ? 'thermal'
      : 'a4'
  );
  const [releaseSignature, setReleaseSignature] = useState('');
  const [releaseChecklist, setReleaseChecklist] = useState({
    original_ticket_surrendered: true,
    borrower_id_verified: true,
    ornaments_weight_matched: true,
    signed_release_receipt: false
  });

  // Isolate modal print output from background register tables
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.body.setAttribute('data-modal-print-open', 'true');
    return () => {
      document.body.removeAttribute('data-modal-print-open');
    };
  }, []);

  const loanDateDisplay = pledge?.loan_date || pledge?.disbursement_date || todayIso;

  // Fetch accrued quote from server/offline parity engine whenever pledge or payment date changes
  useEffect(() => {
    if (!pledge?.id) return;
    let cancelled = false;
    async function fetchQuote() {
      setLoadingQuote(true);
      try {
        const quote = await api.calculateRepaymentQuote({ pledge_id: pledge.id, as_of_date: paymentDate });
        if (cancelled) return;
        setCalcQuote(quote);
        if (paymentType === 'interest_only' || paymentType === 'part_release' || paymentType === 'part_principal') {
          setInterestPaid(quote.accrued_interest);
        } else if (paymentType === 'full_settlement') {
          setPrincipalPaid(quote.current_principal);
          setInterestPaid(quote.accrued_interest);
        }
        setPenaltyPaid(quote.penalty_amount || 0);
      } catch {
        // Fall back gracefully to local pledge values
      } finally {
        if (!cancelled) setLoadingQuote(false);
      }
    }
    fetchQuote();
    return () => {
      cancelled = true;
    };
  }, [pledge?.id, paymentDate]);

  const activeItems = useMemo(() => {
    const raw = Array.isArray(pledge?.items) ? pledge.items : [];
    return raw
      .map((it, idx) => ({ ...it, _itemId: Number(it.id ?? idx + 1) }))
      .filter((it) => it.status !== 'released');
  }, [pledge?.items]);

  const partReleasePreview = useMemo(() => {
    const released = activeItems.filter((it) => selectedReleaseIds.includes(it._itemId));
    const retained = activeItems.filter((it) => !selectedReleaseIds.includes(it._itemId));
    const releasedNet = Number(released.reduce((s, it) => s + Number(it.net_weight || 0), 0).toFixed(3));
    const remainingNet = Number(retained.reduce((s, it) => s + Number(it.net_weight || 0), 0).toFixed(3));
    const rate = Number(pledge?.live_rate_per_gram || pledge?.market_rate_per_gram || 7200);
    const remainingValuation = Math.round(remainingNet * rate);
    const safeCap = Number(pledge?.safe_ltv_threshold || pledge?.ltv_percent || 75);
    const maxSafeLoanRemaining = Math.round(remainingValuation * (safeCap / 100));
    const curPrin = Number(calcQuote?.current_principal ?? pledge?.current_principal_balance ?? 0);
    const recommendedPrincipalReduction = Math.max(0, curPrin - maxSafeLoanRemaining);
    const projectedPrin = Math.max(0, curPrin - (Number(principalPaid) || 0));
    const projectedLtv = remainingValuation > 0 ? Number(((projectedPrin / remainingValuation) * 100).toFixed(1)) : 0;

    return {
      released,
      retained,
      releasedCount: released.length,
      remainingCount: retained.length,
      releasedNet,
      remainingNet,
      remainingValuation,
      recommendedPrincipalReduction,
      projectedLtv,
      isLtvRisk: retained.length > 0 && projectedLtv > safeCap
    };
  }, [activeItems, selectedReleaseIds, pledge, calcQuote, principalPaid]);

  if (!pledge) return null;

  const isEmiLoan = pledge?.loan_repayment_type === 'emi' || calcQuote?.loan_repayment_type === 'emi';
  const nextPendingEmi = calcQuote?.next_pending_emi ||
    (Array.isArray(pledge?.emi_schedule) ? pledge.emi_schedule.find((r) => r.status !== 'paid') : null);
  const canPartRelease = activeItems.length >= 2;
  const isBankRepledged = pledge.status === 'repledged';

  const selectedCompanyObj =
    companies.find((c) => Number(c.id) === Number(selectedCompanyId)) || companyProfile || {};
  const effectiveCompanyName =
    selectedCompanyObj?.company_name || pledge?.company_name || 'MRT Gold Gold Finance';

  // Adjust defaults when settlement mode switches
  const handlePaymentTypeChange = (type) => {
    setErrorMessage('');
    setPaymentType(type);
    const livePrin = Number(calcQuote?.current_principal ?? pledge.current_principal_balance ?? 0);
    const liveInt = Number(calcQuote?.accrued_interest ?? pledge.accrued_interest ?? 0);

    if (type === 'emi_installment' && nextPendingEmi) {
      setPrincipalPaid(Number(nextPendingEmi.principal_component || 0));
      setInterestPaid(Number(nextPendingEmi.interest_component || 0));
      setReleasePacket(Number(nextPendingEmi.closing_balance || 0) <= 0);
    } else if (type === 'interest_only') {
      setPrincipalPaid(0);
      setInterestPaid(liveInt);
      setReleasePacket(false);
    } else if (type === 'full_settlement') {
      setPrincipalPaid(livePrin);
      setInterestPaid(liveInt);
      setReleasePacket(true);
    } else if (type === 'part_principal') {
      setPrincipalPaid(Math.round(livePrin * 0.5));
      setInterestPaid(liveInt);
      setReleasePacket(false);
    } else if (type === 'part_release') {
      setReleasePacket(false);
      setInterestPaid(liveInt);
      if (selectedReleaseIds.length === 0 && activeItems.length >= 2) {
        const firstId = activeItems[0]._itemId;
        setSelectedReleaseIds([firstId]);
        const remNet = activeItems
          .filter((it) => it._itemId !== firstId)
          .reduce((s, it) => s + Number(it.net_weight || 0), 0);
        const rate = Number(pledge?.live_rate_per_gram || pledge?.market_rate_per_gram || 7200);
        const safeCap = Number(pledge?.safe_ltv_threshold || pledge?.ltv_percent || 75);
        const recReduction = Math.max(0, livePrin - Math.round(remNet * rate * (safeCap / 100)));
        setPrincipalPaid(recReduction);
      } else {
        setPrincipalPaid(partReleasePreview.recommendedPrincipalReduction || 0);
      }
    }
  };

  const togglePartReleaseItem = (itemId) => {
    setErrorMessage('');
    setSelectedReleaseIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const currentPrincipalVal = Number(calcQuote?.current_principal ?? pledge.current_principal_balance ?? 0);
  const currentAccruedIntVal = Number(calcQuote?.accrued_interest ?? pledge.accrued_interest ?? 0);
  const totalCalculated = Math.max(
    0,
    (Number(principalPaid) || 0) + (Number(interestPaid) || 0) + (Number(penaltyPaid) || 0) - (Number(discountAmount) || 0)
  );
  const remainingPrincipalAfterPayment = Math.max(0, currentPrincipalVal - (Number(principalPaid) || 0));
  const remainingInterestAfterPayment = Math.max(0, currentAccruedIntVal - (Number(interestPaid) || 0));

  const paymentTypeBadgeText =
    paymentType === 'full_settlement'
      ? 'FULL SETTLEMENT & RELEASE / முழு தீர்வு'
      : paymentType === 'part_release'
        ? 'PART JEWEL RELEASE / பகுதி நகை விடுவிப்பு'
        : paymentType === 'part_principal' || paymentType === 'emi_installment'
          ? 'PART AMOUNT / EMI / பகுதி அசல்'
          : 'INTEREST COLLECTION / வட்டி வசூல்';

  const handleProcessPayment = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (isBankRepledged && (paymentType === 'full_settlement' || paymentType === 'part_release' || releasePacket)) {
      setErrorMessage(
        'This packet is currently repledged in a bank. Please release it from the bank under the Repledge module first before handing over gold ornaments.'
      );
      return;
    }

    if (paymentType === 'part_release') {
      if (partReleasePreview.releasedCount === 0) {
        setErrorMessage('Please select at least one jewel item to release.');
        return;
      }
      if (partReleasePreview.remainingCount < 1) {
        setErrorMessage('At least one jewel ornament must remain pledged in the vault. Use Full Settlement to close all ornaments.');
        return;
      }
      if ((Number(principalPaid) || 0) > currentPrincipalVal) {
        setErrorMessage(`Principal payment (₹${Number(principalPaid).toLocaleString('en-IN')}) cannot exceed current principal (₹${currentPrincipalVal.toLocaleString('en-IN')}).`);
        return;
      }

      setIsSubmitting(true);
      try {
        const res = await api.partReleasePledge(pledge.id, {
          item_ids: selectedReleaseIds,
          company_id: Number(selectedCompanyId) || Number(pledge.company_id) || 1,
          payment_date: paymentDate,
          principal_paid: Number(principalPaid) || 0,
          interest_paid: Number(interestPaid) || 0,
          penalty_paid: Number(penaltyPaid) || 0,
          discount_amount: Number(discountAmount) || 0,
          payment_mode: paymentMode,
          transaction_ref: transactionRef,
          handed_over_to: goldDeliveredTo || pledge.customer_name || 'Borrower',
          release_signature_url: releaseSignature,
          remarks
        });
        const rawReceipt = res.receipt || res;
        setCompletedReceipt({
          ...rawReceipt,
          receipt_no: rawReceipt.receipt_no || `RCP-PR-${pledge.pledge_no}-${Date.now().toString().slice(-4)}`,
          pledge_no: rawReceipt.pledge_no || pledge.pledge_no,
          customer_name: rawReceipt.customer_name || pledge.customer_name,
          payment_date: rawReceipt.payment_date || paymentDate,
          loan_date: loanDateDisplay,
          total_days: calcQuote?.days_elapsed ?? pledge.days_elapsed ?? 0,
          payment_type: 'part_release',
          payment_mode: rawReceipt.payment_mode || paymentMode,
          principal_paid: Number(rawReceipt.principal_paid ?? principalPaid),
          interest_paid: Number(rawReceipt.interest_paid ?? interestPaid),
          penalty_paid: Number(rawReceipt.penalty_paid ?? penaltyPaid),
          discount_amount: Number(rawReceipt.discount_amount ?? discountAmount),
          total_paid: Number(rawReceipt.total_paid ?? totalCalculated),
          previous_principal: currentPrincipalVal,
          remaining_principal: Number(res.pledge?.current_principal_balance ?? rawReceipt.remaining_principal ?? remainingPrincipalAfterPayment),
          remaining_interest: Number(res.pledge?.accrued_interest ?? rawReceipt.remaining_interest ?? remainingInterestAfterPayment),
          packet_released_from_vault: false,
          isPartRelease: true,
          releasedItems: partReleasePreview.released,
          retainedItems: partReleasePreview.retained,
          released_net_weight: partReleasePreview.releasedNet,
          remaining_net_weight: partReleasePreview.remainingNet,
          gold_delivered_to: goldDeliveredTo || pledge.customer_name || 'Borrower',
          release_signature_url: releaseSignature
        });
        if (onPaymentSuccess) onPaymentSuccess(res.pledge || pledge);
      } catch (err) {
        setErrorMessage('Part-release failed: ' + err.message);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (releasePacket) {
      if (
        !releaseChecklist.original_ticket_surrendered ||
        !releaseChecklist.borrower_id_verified ||
        !releaseChecklist.ornaments_weight_matched
      ) {
        setErrorMessage(
          'Please verify Original Pawn Ticket, Borrower ID Proof, and Ornaments Weight Match before releasing gold from the vault.'
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const payload = {
        pledge_id: pledge.id,
        company_id: Number(selectedCompanyId) || Number(pledge.company_id) || 1,
        payment_date: paymentDate,
        payment_type: paymentType,
        principal_paid: Number(principalPaid) || 0,
        interest_paid: Number(interestPaid) || 0,
        penalty_paid: Number(penaltyPaid) || 0,
        discount_amount: Number(discountAmount) || 0,
        payment_mode: paymentMode,
        transaction_ref: transactionRef,
        release_packet: releasePacket,
        gold_delivered_to: goldDeliveredTo,
        remarks,
        release_signature_url: releasePacket ? releaseSignature : '',
        release_checklist: releasePacket
          ? {
              ...releaseChecklist,
              signed_release_receipt: Boolean(releaseSignature || releaseChecklist.signed_release_receipt)
            }
          : null
      };

      const res = await api.createRepayment(payload);
      const rawReceipt = res.receipt || res.repayment || res;
      const normalizedReceipt = {
        ...rawReceipt,
        receipt_no: rawReceipt.receipt_no || `RCP-${pledge.pledge_no}-${Date.now().toString().slice(-4)}`,
        pledge_no: rawReceipt.pledge_no || pledge.pledge_no,
        customer_name: rawReceipt.customer_name || pledge.customer_name,
        payment_date: rawReceipt.payment_date || paymentDate,
        loan_date: loanDateDisplay,
        total_days: calcQuote?.days_elapsed ?? pledge.days_elapsed ?? 0,
        payment_type: rawReceipt.payment_type || paymentType,
        payment_mode: rawReceipt.payment_mode || paymentMode,
        principal_paid: Number(rawReceipt.principal_paid ?? principalPaid),
        interest_paid: Number(rawReceipt.interest_paid ?? interestPaid),
        penalty_paid: Number(rawReceipt.penalty_paid ?? penaltyPaid),
        discount_amount: Number(rawReceipt.discount_amount ?? discountAmount),
        total_paid: Number(
          rawReceipt.total_paid ??
            (Number(principalPaid) + Number(interestPaid) + Number(penaltyPaid) - Number(discountAmount))
        ),
        previous_principal: currentPrincipalVal,
        remaining_principal: Number(
          rawReceipt.remaining_principal ??
            (releasePacket ? 0 : Math.max(0, currentPrincipalVal - Number(principalPaid)))
        ),
        remaining_interest: Number(
          rawReceipt.remaining_interest ??
            (releasePacket ? 0 : Math.max(0, currentAccruedIntVal - Number(interestPaid)))
        ),
        packet_released_from_vault: Boolean(rawReceipt.packet_released_from_vault ?? releasePacket),
        release_signature_url: rawReceipt.release_signature_url || releaseSignature
      };
      setCompletedReceipt(normalizedReceipt);
      if (onPaymentSuccess) onPaymentSuccess(res.pledge || pledge);
    } catch (err) {
      setErrorMessage('Payment processing failed: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLandscape = layout === 'landscape' || fromFullView;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto animate-in fade-in print:static print:inset-auto print:overflow-visible print:p-0 print:bg-white">
      <div
        className={`bg-white border border-slate-200 rounded-2xl w-full ${
          isLandscape ? 'max-w-6xl' : 'max-w-3xl'
        } shadow-2xl overflow-hidden flex flex-col max-h-[94vh] print:max-h-none print:h-auto print:overflow-visible print:max-w-none print:w-full print:rounded-none print:shadow-none print:border-none`}
      >
        {/* Top Landscape Header (Hidden on Print) */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#0B1B3B] text-white border-b border-blue-900 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {onBackToFullView && (
              <button
                type="button"
                onClick={onBackToFullView}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-300 border border-white/15 text-xs font-bold transition-colors cursor-pointer shrink-0"
                title="Return to Loan Full View"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Loan Full View</span>
              </button>
            )}
            <span className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center border border-emerald-400/30 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base text-white truncate">
                Collect Payment &amp; Vault Release (வட்டி வசூல் / அடகு மீட்பு)
              </h3>
              <p className="text-[11px] text-amber-300 font-mono truncate">
                Packet: {pledge.pledge_no} &bull; {pledge.customer_name || pledge.customer?.full_name} &bull; Net Gold: {Number(pledge.net_weight || 0).toFixed(2)}g ({pledge.purity_karat || '22K'})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold text-slate-200 uppercase tracking-wider">
              Landscape Workspace
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Close Collect Payment"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* If payment completed: Landscape 2-Column Official Bill Receipt View */}
        {completedReceipt ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50/70 print:overflow-visible print:p-0 print:bg-white">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Payment Confirmation & Controls (Hidden on Print) */}
              <div className="lg:col-span-5 space-y-4 print:hidden">
                <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3 text-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto border border-emerald-300">
                    <FileCheck className="w-6 h-6" />
                  </div>
                  <h4 className="text-base font-black text-slate-900">
                    {completedReceipt.isPartRelease ? 'Part Jewel Release Completed!' : 'Payment Collected & Voucher Issued!'}
                  </h4>
                  <p className="text-xs text-slate-600 font-mono">
                    Receipt No: <strong className="text-slate-950">{completedReceipt.receipt_no}</strong>
                  </p>
                  {completedReceipt.packet_released_from_vault ? (
                    <div className="p-2 bg-emerald-100 rounded-lg text-emerald-900 font-bold text-[11px] inline-flex items-center gap-1.5 border border-emerald-300">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>LOAN SETTLED &amp; ALL GOLD RELEASED</span>
                    </div>
                  ) : completedReceipt.isPartRelease ? (
                    <div className="p-2 bg-indigo-100 rounded-lg text-indigo-950 font-bold text-[11px] inline-flex items-center gap-1.5 border border-indigo-300">
                      <PackageOpen className="w-4 h-4 shrink-0" />
                      <span>SELECTED ITEM(S) RELEASED · {Number(completedReceipt.remaining_net_weight || 0).toFixed(2)}g RETAINED</span>
                    </div>
                  ) : (
                    <div className="p-2 bg-amber-100 rounded-lg text-amber-900 font-bold text-[11px] inline-flex items-center gap-1.5 border border-amber-300">
                      <Coins className="w-4 h-4 shrink-0" />
                      <span>PARTIAL / INTEREST RECORDED (GOLD IN VAULT)</span>
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">Receipt Print Size</span>
                    <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setReceiptPrintFormat('a4')}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          receiptPrintFormat === 'a4' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        A4 Paper
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceiptPrintFormat('thermal')}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          receiptPrintFormat === 'thermal' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        Thermal 80mm
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="w-full px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Print Bill Receipt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportReceiptToPDF(completedReceipt, selectedCompanyObj, { format: receiptPrintFormat })
                      }
                      className="w-full px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <FileText className="w-4 h-4" />
                      <span>Download PDF</span>
                    </button>
                  </div>

                  <WhatsAppShareButton
                    phone={pledge.customer_phone || pledge.customer?.phone || ''}
                    label="Send WhatsApp Receipt"
                    title={`WhatsApp Payment Receipt (${completedReceipt.receipt_no})`}
                    message={buildRepaymentReceiptMessage(completedReceipt, pledge, selectedCompanyObj)}
                    variant="emerald"
                  />

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    {onBackToFullView && (
                      <button
                        type="button"
                        onClick={onBackToFullView}
                        className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back to Full View</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="flex-1 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Official Printable Bill Receipt */}
              <div className="lg:col-span-7">
                <div
                  id="MRT Gold-print-document"
                  data-printable="true"
                  data-print-format={receiptPrintFormat}
                  className={`printable-area mx-auto bg-white text-slate-900 font-sans border border-slate-300 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 ${
                    receiptPrintFormat === 'thermal' ? 'print-thermal-receipt max-w-[360px]' : 'print-a4-receipt max-w-2xl'
                  }`}
                >
                  <div className="text-center border-b-2 border-slate-900 pb-3">
                    <span className="text-lg font-black uppercase tracking-tight text-amber-900 block">
                      {effectiveCompanyName}
                    </span>
                    <p className="text-[10.5px] font-semibold text-slate-600">
                      {selectedCompanyObj?.address || ''} {selectedCompanyObj?.phone ? `• Ph: ${selectedCompanyObj.phone}` : ''}
                    </p>
                    <div className="inline-block mt-1.5 px-3 py-0.5 bg-emerald-100 border border-emerald-400 rounded-full text-[10.5px] font-black uppercase text-emerald-950">
                      {completedReceipt.isPartRelease
                        ? 'PART JEWEL RELEASE & PAYMENT RECEIPT / பகுதி நகை விடுவிப்பு ரசீது'
                        : 'OFFICIAL PAYMENT BILL RECEIPT / பற்றுச் சீட்டு'}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pb-2.5 border-b border-slate-200 text-xs">
                    <div className="space-y-0.5">
                      <div>Receipt No: <strong className="font-mono">{completedReceipt.receipt_no}</strong></div>
                      <div>Payment Date: <strong className="font-mono">{completedReceipt.payment_date}</strong></div>
                      <div>Mode: <strong className="font-mono uppercase">{completedReceipt.payment_mode}</strong></div>
                    </div>
                    <div className="space-y-0.5 text-right">
                      <div>Packet No: <strong className="font-mono text-indigo-950">{completedReceipt.pledge_no}</strong></div>
                      <div>Loan Date: <strong className="font-mono">{completedReceipt.loan_date || loanDateDisplay}</strong></div>
                      <div>Total Days: <strong className="font-mono">{completedReceipt.total_days || 0} Days</strong></div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex justify-between items-center">
                    <div>
                      <span className="text-[10px] uppercase text-slate-500 font-bold block">Borrower / Customer</span>
                      <strong className="text-sm font-bold text-slate-900">{completedReceipt.customer_name}</strong>
                      {completedReceipt.isPartRelease && completedReceipt.gold_delivered_to && (
                        <span className="block text-[10.5px] text-slate-600">Handed Over To: <strong>{completedReceipt.gold_delivered_to}</strong></span>
                      )}
                    </div>
                    <div className="text-right font-mono text-[11px] text-slate-700">
                      {pledge.customer_phone || pledge.customer?.phone || ''}
                    </div>
                  </div>

                  {/* Released vs Retained Ornaments for Part Jewel Release */}
                  {completedReceipt.isPartRelease && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                      <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1">
                        <div className="font-extrabold text-indigo-950 flex items-center justify-between">
                          <span>Released Ornaments ({completedReceipt.releasedItems?.length || 0})</span>
                          <span className="font-mono">{Number(completedReceipt.released_net_weight || 0).toFixed(2)}g</span>
                        </div>
                        {(completedReceipt.releasedItems || []).map((it, i) => (
                          <div key={it.id || i} className="flex justify-between text-slate-700">
                            <span>{it.quantity || 1}× {it.item_type}</span>
                            <span className="font-mono font-bold">{Number(it.net_weight || 0).toFixed(2)}g</span>
                          </div>
                        ))}
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                        <div className="font-extrabold text-emerald-950 flex items-center justify-between">
                          <span>Retained in Vault ({completedReceipt.retainedItems?.length || 0})</span>
                          <span className="font-mono">{Number(completedReceipt.remaining_net_weight || 0).toFixed(2)}g</span>
                        </div>
                        {(completedReceipt.retainedItems || []).map((it, i) => (
                          <div key={it.id || i} className="flex justify-between text-slate-700">
                            <span>{it.quantity || 1}× {it.item_type}</span>
                            <span className="font-mono font-bold">{Number(it.net_weight || 0).toFixed(2)}g</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-300 text-center text-[11px] font-black uppercase text-emerald-950">
                    {completedReceipt.packet_released_from_vault
                      ? 'FULL SETTLEMENT & GOLD RELEASE / முழு கடன் தீர்வு'
                      : completedReceipt.isPartRelease
                        ? 'PART JEWEL RELEASE (REMAINING ITEMS ACTIVE IN VAULT)'
                        : Number(completedReceipt.principal_paid || 0) > 0
                          ? 'PART PRINCIPAL REDUCTION / அசல் வரவு'
                          : 'INTEREST COLLECTION / வட்டி வசூல்'}
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3 space-y-1.5 text-xs font-mono">
                    <div className="flex justify-between text-slate-600">
                      <span className="font-sans">Principal Repaid:</span>
                      <strong className="text-slate-900">₹{Number(completedReceipt.principal_paid || 0).toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span className="font-sans">Interest Paid:</span>
                      <strong className="text-amber-900">₹{Number(completedReceipt.interest_paid || 0).toLocaleString('en-IN')}</strong>
                    </div>
                    {Number(completedReceipt.penalty_paid || 0) > 0 && (
                      <div className="flex justify-between text-red-600 font-medium">
                        <span className="font-sans">Overdue Penalty:</span>
                        <span>₹{Number(completedReceipt.penalty_paid).toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {Number(completedReceipt.discount_amount || 0) > 0 && (
                      <div className="flex justify-between text-emerald-700 font-medium">
                        <span className="font-sans">Discount / Rebate:</span>
                        <span>-₹{Number(completedReceipt.discount_amount).toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-slate-300 text-sm font-black text-emerald-800">
                      <span className="font-sans">Total Collected:</span>
                      <span>₹{Number(completedReceipt.total_paid || 0).toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 text-xs font-mono space-y-1">
                    <div className="flex justify-between text-blue-900">
                      <span className="font-sans">Previous Principal Balance:</span>
                      <span>₹{Number(completedReceipt.previous_principal ?? currentPrincipalVal).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-blue-950 font-bold">
                      <span className="font-sans">Remaining Principal Balance:</span>
                      <span>₹{Number(completedReceipt.remaining_principal || 0).toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6 pt-5 border-t border-slate-300 text-[11px] text-center">
                    <div>
                      {completedReceipt.release_signature_url ? (
                        <img
                          src={completedReceipt.release_signature_url}
                          alt="Borrower signature"
                          className="h-9 mx-auto object-contain mb-1"
                        />
                      ) : (
                        <div className="h-9" />
                      )}
                      <div className="border-t border-dashed border-slate-400 pt-1 font-bold text-slate-700">
                        Borrower Signature
                      </div>
                    </div>
                    <div>
                      <div className="h-9" />
                      <div className="border-t border-dashed border-slate-400 pt-1 font-bold text-slate-700">
                        Authorized Cashier Sign
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Balanced Two-Column Landscape Payment Calculation, Part Jewel Release & Collection Form */
          <form onSubmit={handleProcessPayment} className="flex-1 flex flex-col overflow-hidden text-xs">
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {errorMessage && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-start justify-between gap-2.5 font-semibold">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{errorMessage}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setErrorMessage('')}
                    className="text-red-500 hover:text-red-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* LEFT COLUMN: Loan Summary, Active Dates, Interest Quote & Vault / Part Release */}
                <div className="lg:col-span-5 space-y-4">
                  {/* Loan Summary Card */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-800">
                        Loan Summary
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 font-mono font-bold text-[10px]">
                        {pledge.interest_rate_monthly || 1.5}%/mo
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                      <div className="bg-white p-2 rounded-lg border border-slate-200">
                        <span className="font-sans text-[10px] text-slate-500 block">Principal Balance</span>
                        <strong className="text-slate-950 text-sm">₹{currentPrincipalVal.toLocaleString('en-IN')}</strong>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-slate-200">
                        <span className="font-sans text-[10px] text-slate-500 block">Accrued Interest</span>
                        <strong className="text-amber-900 text-sm">₹{currentAccruedIntVal.toLocaleString('en-IN')}</strong>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-600 pt-1">
                      <span>Scheme: <strong className="text-slate-900">{calcQuote?.scheme_name || pledge.scheme_name || 'Standard'}</strong></span>
                      <span>Active Jewels: <strong className="font-mono text-slate-900">{activeItems.length}</strong> ({Number(pledge.net_weight || 0).toFixed(2)}g)</span>
                    </div>
                    {calcQuote?.post_finish_applied && (
                      <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-[10.5px] font-bold flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>
                          Finish Month (M{calcQuote.finish_month}) Passed — After Int {calcQuote.after_int_pct}%/mo Applied
                        </span>
                      </div>
                    )}
                  </div>

                  {isBankRepledged && (
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 flex items-start gap-2">
                      <Building2 className="w-4 h-4 mt-0.5 shrink-0 text-blue-700" />
                      <div>
                        <span className="font-bold block text-blue-950">Gold Packet is in Bank Custody!</span>
                        <p className="text-[11px] text-blue-800 leading-snug">
                          Interest payments are permitted, but full release or part jewel release requires bank redemption first.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Active Date Controls & Dynamic Scheme Interest Box */}
                  <div className="p-3.5 rounded-xl bg-gradient-to-br from-blue-50 via-indigo-50/80 to-amber-50/70 border border-blue-200 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-blue-100 pb-2">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-blue-950">
                        <Calendar className="w-4 h-4 text-blue-700" />
                        <span>Dates &amp; Scheme Interest</span>
                      </div>
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                        Today: {todayIso}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="bg-white/90 p-2 rounded-lg border border-slate-200">
                        <span className="text-[9.5px] uppercase font-bold text-slate-500 block">Loan Date</span>
                        <span className="font-mono font-bold text-slate-900 text-[11px] block mt-0.5">
                          {loanDateDisplay}
                        </span>
                      </div>

                      <div className="bg-white p-2 rounded-lg border-2 border-blue-500 shadow-2xs">
                        <label className="text-[9.5px] uppercase font-bold text-blue-900 block">
                          Payment Date
                        </label>
                        <input
                          type="date"
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                          className="w-full mt-0.5 bg-blue-50/60 border border-blue-300 rounded px-1.5 py-0.5 text-[11px] font-mono font-bold text-slate-900 focus:outline-none cursor-pointer"
                        />
                      </div>

                      <div className="bg-white/90 p-2 rounded-lg border border-slate-200">
                        <span className="text-[9.5px] uppercase font-bold text-slate-500 block">Total Days</span>
                        <span className="font-mono font-black text-amber-800 text-sm tabular-nums block mt-0.5">
                          {loadingQuote ? '...' : `${calcQuote?.days_elapsed ?? 0}d`}
                        </span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-amber-100/80 border border-amber-300 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-[11px] font-bold text-amber-950">Calculated Interest:</span>
                          <span className="font-mono font-black text-amber-900 text-sm tabular-nums">
                            ₹{currentAccruedIntVal.toLocaleString('en-IN')}
                          </span>
                        </div>
                        {calcQuote?.calculation_notes && (
                          <p className="text-[10px] text-amber-900/90 mt-0.5 leading-relaxed">{calcQuote.calculation_notes}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setInterestPaid(currentAccruedIntVal);
                          if (paymentType === 'full_settlement') {
                            setPrincipalPaid(currentPrincipalVal);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10.5px] font-extrabold shadow-2xs whitespace-nowrap cursor-pointer shrink-0"
                      >
                        Apply Interest
                      </button>
                    </div>
                  </div>

                  {/* Part Jewel Release Selector OR Full Packet Vault Release Verification */}
                  {paymentType === 'part_release' ? (
                    <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-indigo-950 flex items-center gap-1.5 text-xs">
                          <Scissors className="w-4 h-4 text-indigo-700" />
                          <span>Select Item(s) to Release ({activeItems.length} Active)</span>
                        </span>
                        <span className="text-[10px] font-semibold text-indigo-800">Keep ≥1 in vault</span>
                      </div>

                      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                        {activeItems.map((item) => {
                          const checked = selectedReleaseIds.includes(item._itemId);
                          return (
                            <label
                              key={item._itemId}
                              className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer transition-all ${
                                checked
                                  ? 'bg-white border-indigo-500 shadow-2xs ring-1 ring-indigo-500/20'
                                  : 'bg-white/70 border-slate-200 hover:bg-white'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  disabled={isBankRepledged}
                                  checked={checked}
                                  onChange={() => togglePartReleaseItem(item._itemId)}
                                  className="w-4 h-4 accent-indigo-600 rounded shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate">
                                    {item.quantity || 1}× {item.item_type || 'Gold Item'}
                                  </div>
                                  <div className="text-[10px] text-slate-500 truncate">
                                    {item.item_description || 'Verified'} · {item.purity || pledge.purity_karat || '22K'}
                                  </div>
                                </div>
                              </div>
                              <strong className="font-mono text-amber-900 shrink-0">
                                {Number(item.net_weight || 0).toFixed(2)}g
                              </strong>
                            </label>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1 text-[10.5px] font-mono">
                        <div className="bg-white p-2 rounded-lg border border-indigo-200">
                          <span className="font-sans text-[9.5px] text-slate-500 block">Released Wt</span>
                          <strong className="text-indigo-900">{partReleasePreview.releasedNet.toFixed(2)}g</strong>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-indigo-200">
                          <span className="font-sans text-[9.5px] text-slate-500 block">Retained Wt</span>
                          <strong className="text-emerald-800">{partReleasePreview.remainingNet.toFixed(2)}g</strong>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-indigo-200">
                          <span className="font-sans text-[9.5px] text-slate-500 block">New LTV</span>
                          <strong className={partReleasePreview.isLtvRisk ? 'text-rose-600' : 'text-emerald-700'}>
                            {partReleasePreview.projectedLtv}%
                          </strong>
                        </div>
                      </div>

                      {partReleasePreview.recommendedPrincipalReduction > 0 && (
                        <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10.5px] text-amber-950 flex items-center justify-between gap-2">
                          <span>Safe LTV suggests reducing ≥<strong>₹{partReleasePreview.recommendedPrincipalReduction.toLocaleString('en-IN')}</strong></span>
                          <button
                            type="button"
                            onClick={() => setPrincipalPaid(partReleasePreview.recommendedPrincipalReduction)}
                            className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px] shrink-0 cursor-pointer"
                          >
                            Apply
                          </button>
                        </div>
                      )}

                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-700 mb-1">
                          Released Ornaments Handed Over To *
                        </label>
                        <input
                          type="text"
                          value={goldDeliveredTo}
                          onChange={(e) => setGoldDeliveredTo(e.target.value)}
                          placeholder="Borrower receiving released gold"
                          className="w-full bg-white border border-indigo-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                          required
                        />
                      </div>

                      <div className="p-2 rounded-lg bg-white border border-indigo-200">
                        <SignaturePad
                          value={releaseSignature}
                          onChange={setReleaseSignature}
                          label="Part-Release Handover Signature"
                          height={80}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={releasePacket}
                          onChange={(e) => setReleasePacket(e.target.checked)}
                          disabled={isBankRepledged}
                          className="w-4 h-4 rounded accent-emerald-600"
                        />
                        <span className="font-bold text-slate-800">
                          Release Entire Gold Packet from Vault (நகை ஒப்படைப்பு)
                        </span>
                      </label>

                      {releasePacket && (
                        <div className="space-y-2.5 pt-1">
                          <div>
                            <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                              Handed Over To (Name) *
                            </label>
                            <input
                              type="text"
                              value={goldDeliveredTo}
                              onChange={(e) => setGoldDeliveredTo(e.target.value)}
                              placeholder="Borrower receiving gold"
                              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                              required={releasePacket}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 p-2.5 rounded-lg bg-white border border-slate-200">
                            {[
                              { key: 'original_ticket_surrendered', label: 'Original Ticket Surrendered' },
                              { key: 'borrower_id_verified', label: 'Borrower ID Verified' },
                              { key: 'ornaments_weight_matched', label: 'Weight & Count Matched' },
                              { key: 'signed_release_receipt', label: 'Signed Release Ack.' }
                            ].map((item) => (
                              <label key={item.key} className="flex items-center gap-1.5 text-[10.5px] text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(releaseChecklist[item.key])}
                                  onChange={(e) =>
                                    setReleaseChecklist((prev) => ({ ...prev, [item.key]: e.target.checked }))
                                  }
                                  className="w-3.5 h-3.5 accent-emerald-600 rounded shrink-0"
                                />
                                <span className="leading-tight">{item.label}</span>
                              </label>
                            ))}
                          </div>

                          <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                            <SignaturePad
                              value={releaseSignature}
                              onChange={(sig) => {
                                setReleaseSignature(sig);
                                if (sig) {
                                  setReleaseChecklist((prev) => ({ ...prev, signed_release_receipt: true }));
                                }
                              }}
                              label="Borrower Release Signature"
                              helperText="Sign to acknowledge gold ornament receipt"
                              height={85}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* RIGHT COLUMN: Settlement Mode, Inputs, Payment Method & Live Bill Preview */}
                <div className="lg:col-span-7 space-y-4">
                  {/* Company / Account Selector */}
                  {companies.length > 0 && (
                    <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-extrabold text-indigo-950 block">Company / Account Ledger</span>
                        <span className="text-[10.5px] text-indigo-700">Routes receipt voucher &amp; Cash/Bank posting</span>
                      </div>
                      <select
                        value={selectedCompanyId}
                        onChange={(e) => setSelectedCompanyId(Number(e.target.value))}
                        className="sm:min-w-[230px] bg-white border border-indigo-300 rounded-lg px-3 py-1.5 text-slate-900 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {companies.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.company_name} ({c.receipt_prefix || c.short_code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Settlement Mode Selector Cards (including Part Jewel Release!) */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Settlement Mode (பணம் செலுத்தும் வகை)
                    </label>
                    <div className={`grid ${isEmiLoan && canPartRelease ? 'grid-cols-2 sm:grid-cols-5' : isEmiLoan || canPartRelease ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-2`}>
                      {[
                        ...(isEmiLoan && nextPendingEmi
                          ? [{
                              id: 'emi_installment',
                              label: `EMI #${nextPendingEmi.installment_no}`,
                              desc: `₹${Number(nextPendingEmi.emi_amount || 0).toLocaleString('en-IN')}`
                            }]
                          : []),
                        { id: 'full_settlement', label: 'Full Settlement', desc: 'Close & release all' },
                        { id: 'interest_only', label: 'Interest Only', desc: 'Roll-over principal' },
                        { id: 'part_principal', label: 'Part Principal', desc: 'Reduce principal' },
                        ...(canPartRelease
                          ? [{ id: 'part_release', label: 'Part Jewel Release', desc: 'Release selected items' }]
                          : [])
                      ].map((type) => (
                        <button
                          key={type.id}
                          type="button"
                          onClick={() => handlePaymentTypeChange(type.id)}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            paymentType === type.id
                              ? type.id === 'part_release'
                                ? 'bg-indigo-50 border-indigo-500 text-indigo-950 shadow-xs ring-1 ring-indigo-500/20'
                                : 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-xs ring-1 ring-emerald-500/20'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span className="font-bold text-xs block">{type.label}</span>
                          <span className="text-[10px] text-slate-500 block">{type.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Amount Inputs Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Principal (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={principalPaid}
                        onChange={(e) => setPrincipalPaid(Number(e.target.value))}
                        disabled={paymentType === 'interest_only'}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 font-mono font-bold focus:border-emerald-500 focus:outline-none disabled:bg-slate-100 disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Interest (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={interestPaid}
                        onChange={(e) => setInterestPaid(Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-amber-800 font-mono font-bold focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Penalty (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={penaltyPaid}
                        onChange={(e) => setPenaltyPaid(Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-rose-700 font-mono font-bold focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Discount (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={discountAmount}
                        onChange={(e) => setDiscountAmount(Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-emerald-700 font-mono font-bold focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Payment Mode & Reference */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Payment Mode (Accounts Sync)</label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[
                          { id: 'cash', label: 'Cash' },
                          { id: 'bank', label: 'Bank' },
                          { id: 'upi', label: 'UPI' },
                          { id: 'card', label: 'Card' }
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setPaymentMode(m.id)}
                            className={`py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                              paymentMode === m.id
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {paymentMode === 'cash' ? 'Cash Memo / Remarks' : `${paymentMode.toUpperCase()} UTR / Ref No`}
                      </label>
                      <input
                        type="text"
                        value={transactionRef}
                        onChange={(e) => setTransactionRef(e.target.value)}
                        placeholder={paymentMode === 'cash' ? 'Optional Cash Memo' : 'UPI UTR / NEFT / Card Ref'}
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none font-mono"
                      />
                    </div>
                  </div>

                  {/* Live Bill Receipt Preview Panel (Real-time preview alongside payment inputs) */}
                  <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
                        <Receipt className="w-4 h-4 text-emerald-700" />
                        <span>Live Bill Receipt Preview</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-black uppercase">
                        {paymentTypeBadgeText}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                      <div className="bg-white p-2 rounded-lg border border-slate-200">
                        <span className="font-sans text-[9.5px] text-slate-500 block">Company</span>
                        <strong className="font-sans text-slate-900 truncate block">{effectiveCompanyName}</strong>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-slate-200">
                        <span className="font-sans text-[9.5px] text-slate-500 block">Previous Prin.</span>
                        <strong className="text-slate-900">₹{currentPrincipalVal.toLocaleString('en-IN')}</strong>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-slate-200">
                        <span className="font-sans text-[9.5px] text-slate-500 block">Remaining Prin.</span>
                        <strong className="text-amber-900">
                          ₹{(releasePacket && paymentType !== 'part_release' ? 0 : remainingPrincipalAfterPayment).toLocaleString('en-IN')}
                        </strong>
                      </div>
                      <div className="bg-emerald-600 text-white p-2 rounded-lg shadow-2xs">
                        <span className="font-sans text-[9.5px] text-emerald-100 block">Cash to Collect</span>
                        <strong className="text-sm font-black">₹{totalCalculated.toLocaleString('en-IN')}</strong>
                      </div>
                    </div>

                    {paymentType === 'part_release' && (
                      <div className="grid grid-cols-2 gap-2 text-[10.5px] bg-white p-2 rounded-lg border border-indigo-200">
                        <div>
                          <span className="text-indigo-900 font-bold">Releasing ({partReleasePreview.releasedCount}): </span>
                          <span className="font-mono font-bold">{partReleasePreview.releasedNet.toFixed(2)}g</span>
                        </div>
                        <div className="text-right">
                          <span className="text-emerald-800 font-bold">Retaining ({partReleasePreview.remainingCount}): </span>
                          <span className="font-mono font-bold">{partReleasePreview.remainingNet.toFixed(2)}g</span>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-600 pt-1 border-t border-slate-200">
                      <span>
                        Payment: <strong className="uppercase text-slate-900">{paymentMode}</strong> &bull; Date: <strong className="font-mono text-slate-900">{paymentDate}</strong> ({calcQuote?.days_elapsed ?? 0}d)
                      </span>
                      <span className={releasePacket || paymentType === 'part_release' ? 'text-emerald-700 font-bold' : 'text-amber-800 font-semibold'}>
                        {paymentType === 'part_release'
                          ? `${partReleasePreview.releasedCount} Released · ${partReleasePreview.remainingCount} Retained in Vault`
                          : releasePacket
                            ? 'Vault Status: Gold Released to Borrower'
                            : `Remaining Interest Due: ₹${remainingInterestAfterPayment.toLocaleString('en-IN')}`}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky Bottom Landscape Action Bar */}
            <div className="print:hidden px-4 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="font-mono text-xs text-slate-700">
                Total Collect Now: <strong className="text-emerald-700 text-base font-black">₹{totalCalculated.toLocaleString('en-IN')}</strong>
                <span className="text-slate-400 mx-2">&bull;</span>
                Balance After: <strong className="text-amber-900 font-bold">₹{(releasePacket && paymentType !== 'part_release' ? 0 : remainingPrincipalAfterPayment).toLocaleString('en-IN')}</strong>
              </div>
              <div className="flex items-center gap-2.5">
                {onBackToFullView && (
                  <button
                    type="button"
                    onClick={onBackToFullView}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                  >
                    Back to Full View
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-200/70 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || loadingQuote || (paymentType === 'part_release' && (partReleasePreview.releasedCount === 0 || partReleasePreview.remainingCount < 1))}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-2 shadow-sm disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>
                    {paymentType === 'part_release'
                      ? 'Confirm Part Jewel Release & Issue Voucher'
                      : 'Confirm Payment & Issue Voucher (ரசீது வழங்கு)'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
