import React, { useState, useEffect, useRef, useMemo } from 'react';
import { compressImageFile } from '../utils/imageCompress.js';
import ThumbCaptureField from './ThumbCaptureField.jsx';
import AiCustomerReviewPanel from './AiCustomerReviewPanel.jsx';
import {
  Coins,
  Plus,
  Trash2,
  Calculator,
  AlertCircle,
  CheckCircle2,
  Barcode,
  ShieldCheck,
  Users,
  Layers,
  ArrowRight,
  ArrowLeft,
  FileCheck,
  RefreshCw,
  Upload,
  Camera,
  Image as ImageIcon,
  MapPin,
  Gem,
  X,
  Search,
  UserCheck,
  UserPlus,
  QrCode,
  History,
  User,
  Maximize2,
  RotateCcw,
  BadgeCheck,
  Gauge,
  Fingerprint,
  IndianRupee,
  Scale
} from 'lucide-react';
import { api } from '../services/api.js';
import CameraCaptureModal from './CameraCaptureModal.jsx';
import SignaturePad from './SignaturePad.jsx';
import IndicInput from './IndicInput.jsx';
import IndicTextarea from './IndicTextarea.jsx';
import LanguageSelectorBar from './LanguageSelectorBar.jsx';
import CascadingLocationSelector from './CascadingLocationSelector.jsx';
import useWeighingScale from '../hooks/useWeighingScale.js';
import {
  sanitizeMobile,
  formatAadhaar,
  stripAadhaar,
  sanitizePan,
  isValidAadhaar,
  isValidPan,
  validateCustomerIdentity
} from '../utils/validationUtils.js';
import { formatDate, parseDateToIso } from '../utils/formatUtils.js';

export default function PledgeForm({
  customers = [],
  schemes = [],
  locations = [],
  jewels = [],
  goldRates,
  onSavePledge,
  onUpdatePledge = null,
  onRenewPledge,
  onCancel,
  editingPledge = null,
  prefilledCustomerId = null,
  calculatorPrefill = null,
  onConsumeCalculatorPrefill = null,
  onOpenCalculator = null,
  pledges = [],
  repayments = [],
  companies = [],
  activeCompanyId = 'all',
  scaleConfig = null
}) {
  const scale = useWeighingScale(scaleConfig || {});
  const [activeScaleItemIndex, setActiveScaleItemIndex] = useState(0);
  const [isScaleUsed, setIsScaleUsed] = useState(false);
  const [showScalePresets, setShowScalePresets] = useState(false);

  const isEditMode = Boolean(editingPledge && editingPledge.id);
  const editHydratedIdRef = useRef(null);
  const [loanDate, setLoanDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [loanDateText, setLoanDateText] = useState(() => formatDate(new Date().toISOString().split('T')[0]));
  const [editDueDate, setEditDueDate] = useState(editingPledge?.due_date || '');
  const [editReason, setEditReason] = useState('');

  // Customer Type Selection State: 'existing' or 'new'
  const [customerType, setCustomerType] = useState('existing');

  // Existing Customer Selection / Autocomplete
  const [selectedCustomerId, setSelectedCustomerId] = useState(prefilledCustomerId || customers[0]?.id || '');
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [barcodeSearchInput, setBarcodeSearchInput] = useState('');
  const [showBarcodeScannerField, setShowBarcodeScannerField] = useState(false);

  // Same-Loan Renewal & Re-Valuation State
  const [renewingPledge, setRenewingPledge] = useState(null);
  const [renewalSettledInterest, setRenewalSettledInterest] = useState(0);
  const [renewalSettledPrincipal, setRenewalSettledPrincipal] = useState(0);
  const [renewalPaymentMode, setRenewalPaymentMode] = useState('cash');

  // New Customer Quick Inline Registration Form + Inline Validation Errors
  const [newCustForm, setNewCustForm] = useState({
    full_name: '',
    relative_relation: 'S/O',
    relative_name: '',
    phone: '',
    aadhaar_number: '',
    pan_number: '',
    door_no: '',
    area: '',
    taluk: 'Mambalam',
    city: 'Chennai',
    district: 'Chennai',
    state: 'Tamil Nadu',
    pincode: '600001',
    address: '',
    photo_url: '',
    thumb_url: '',
    kyc_status: 'verified'
  });
  const [customerThumbUrl, setCustomerThumbUrl] = useState('');
  const [custFieldErrors, setCustFieldErrors] = useState({});
  const [isRegisteringCust, setIsRegisteringCust] = useState(false);

  // Aadhaar e-KYC & CIBIL Verification Panel State
  const [verifyAadhaarInput, setVerifyAadhaarInput] = useState('');
  const [verifyPanInput, setVerifyPanInput] = useState('');
  const [aadhaarVerifying, setAadhaarVerifying] = useState(false);
  const [aadhaarResult, setAadhaarResult] = useState(null);
  const [aadhaarError, setAadhaarError] = useState('');
  const [cibilChecking, setCibilChecking] = useState(false);
  const [cibilResult, setCibilResult] = useState(null);
  const [cibilError, setCibilError] = useState('');

  // Scheme, Branch, Company, and Vault assignments
  const defaultCompanyId =
    activeCompanyId && activeCompanyId !== 'all'
      ? Number(activeCompanyId)
      : (companies.find((c) => c.is_default)?.id || companies[0]?.id || 1);
  const [selectedCompanyId, setSelectedCompanyId] = useState(defaultCompanyId);
  const [selectedSchemeId, setSelectedSchemeId] = useState(schemes[0]?.id || '');
  const [selectedLocationId, setSelectedLocationId] = useState(locations[0]?.id || 1);

  useEffect(() => {
    if (isEditMode) return;
    if (activeCompanyId && activeCompanyId !== 'all') {
      setSelectedCompanyId(Number(activeCompanyId));
    } else if (companies.length > 0 && !companies.some((c) => Number(c.id) === Number(selectedCompanyId))) {
      setSelectedCompanyId(companies[0].id);
    }
  }, [activeCompanyId, companies, isEditMode]);

  const activeEntryCompany = companies.find((c) => Number(c.id) === Number(selectedCompanyId)) || companies[0] || null;
  const [purityKarat, setPurityKarat] = useState('22K (916)');
  const [vaultLocation, setVaultLocation] = useState('Vault-A / Shelf-2 / Locker-08');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Customer Photo (Customer Image) Upload & Camera Capture State
  const [customerPhotoUrl, setCustomerPhotoUrl] = useState('');
  const [customerPhotoPreview, setCustomerPhotoPreview] = useState('');
  const [uploadingCustomerPhoto, setUploadingCustomerPhoto] = useState(false);
  const customerFileInputRef = useRef(null);

  // Jewel / Item Photo(s) (Items Image) Multi-Upload & Camera Capture State
  const [jewelPhotos, setJewelPhotos] = useState([]);
  const [uploadingJewelPhoto, setUploadingJewelPhoto] = useState(false);
  const jewelFileInputRef = useRef(null);

  // Live Camera Modal ('customer' | 'jewel' | null) & Lightbox Preview
  const [cameraModalTarget, setCameraModalTarget] = useState(null);
  const [previewLightboxUrl, setPreviewLightboxUrl] = useState('');

  // Multi-item appraisal table
  const [items, setItems] = useState([
    {
      id: 1,
      jewel_master_id: jewels[0]?.id || 1,
      item_type: jewels[0]?.item_name || 'Traditional Bangles (வளையல்)',
      item_description: '22K Hallmarked Pair Bangles',
      quantity: 2,
      gross_weight: 24.500,
      stone_weight: 0.500,
      net_weight: 24.000,
      purity: '22K (916)',
      damage: 'None / Good Condition',
      weight_capture_mode: 'manual',
      scale_reading_at: null
    }
  ]);

  // Digital Signature & Pre-Disbursement Document Checklist State
  const [customerSignature, setCustomerSignature] = useState('');
  const [docChecklist, setDocChecklist] = useState({
    id_proof: true,
    address_proof: true,
    jewel_photo: false,
    signed_receipt: false
  });

  // Auto-sync checklist ticks when jewel photos or digital signature are added
  useEffect(() => {
    setDocChecklist((prev) => ({
      ...prev,
      jewel_photo: jewelPhotos.length > 0 ? true : prev.jewel_photo
    }));
  }, [jewelPhotos.length]);

  useEffect(() => {
    setDocChecklist((prev) => ({
      ...prev,
      signed_receipt: Boolean(customerSignature)
    }));
  }, [customerSignature]);

  // Loan, Repayment Type (Interest / EMI), Payment Mode (Cash/Bank/UPI/Card), Fees and LTV parameters
  const [ltvPercent, setLtvPercent] = useState(75);
  const [sanctionedLoan, setSanctionedLoan] = useState(125000);
  const [processingFeePercent, setProcessingFeePercent] = useState(0);
  const [docCharges, setDocCharges] = useState(50);
  const [appraisalFee, setAppraisalFee] = useState(0);
  const [interestMethod, setInterestMethod] = useState('post'); // 'post' | 'pre'
  const [disbursementPaymentMode, setDisbursementPaymentMode] = useState('cash');
  const [disbursementRef, setDisbursementRef] = useState('');
  const [loanRepaymentType, setLoanRepaymentType] = useState('interest'); // 'interest' | 'emi'
  const [emiTenureMonths, setEmiTenureMonths] = useState(12);
  const [showEmiScheduleModal, setShowEmiScheduleModal] = useState(false);

  // Rate determination (auto-synced with live 24K, 22K, 18K gold and silver rates)
  const is24K = purityKarat.includes('24K');
  const is18K = purityKarat.includes('18K');
  const isSilver = purityKarat.toLowerCase().includes('silver');
  const currentGoldRate = isSilver
    ? Math.round((Number(goldRates?.silverRate10g || 960)) / 10)
    : is24K
      ? (goldRates?.rate24k || 7850)
      : is18K
        ? (goldRates?.rate18k || 5890)
        : (goldRates?.rate22k || 7200);

  // Weights summation
  const totalGrossWeight = items.reduce((sum, it) => sum + (Number(it.gross_weight) || 0), 0);
  const totalStoneWeight = items.reduce((sum, it) => sum + (Number(it.stone_weight) || 0), 0);
  const totalNetWeight = Math.max(0, totalGrossWeight - totalStoneWeight);

  // Valuation & Live Safe LTV Check
  const marketValuation = Math.round(totalNetWeight * currentGoldRate);
  const maxEligibleLoan = Math.round(marketValuation * (ltvPercent / 100));
  const safeLtvThreshold = Number(goldRates?.safeLtvThreshold || 75);
  const effectiveLtv = marketValuation > 0
    ? Number(((Number(sanctionedLoan || 0) / marketValuation) * 100).toFixed(1))
    : 0;
  const isLtvOverThreshold = effectiveLtv > safeLtvThreshold;
  const isMarketDropToday = Number(goldRates?.rate22k || 7200) < Number(goldRates?.previousRate22k || goldRates?.rate22k || 7200);

  // Hydrate ALL fields when editing an existing loan/pledge
  useEffect(() => {
    if (!editingPledge?.id) {
      editHydratedIdRef.current = null;
      return;
    }
    if (editHydratedIdRef.current === editingPledge.id) return;
    editHydratedIdRef.current = editingPledge.id;

    setCustomerType('existing');
    if (editingPledge.customer_id) setSelectedCustomerId(editingPledge.customer_id);
    if (editingPledge.company_id) setSelectedCompanyId(Number(editingPledge.company_id));
    if (editingPledge.scheme_id) setSelectedSchemeId(Number(editingPledge.scheme_id));
    if (editingPledge.location_id) setSelectedLocationId(Number(editingPledge.location_id));

    const rawPurity = String(editingPledge.purity_karat || '22K');
    const normalizedPurity = rawPurity.includes('24K')
      ? '24K (99.9%)'
      : rawPurity.includes('18K')
        ? '18K (750)'
        : rawPurity.toLowerCase().includes('silver')
          ? 'Silver'
          : '22K (916)';
    setPurityKarat(normalizedPurity);
    setVaultLocation(editingPledge.vault_location || 'Vault-A / Shelf-1');
    setNotes(editingPledge.notes || '');
    setEditDueDate(editingPledge.due_date || '');
    setEditReason('');

    const custPhoto = editingPledge.customer_photo_url || editingPledge.customer_photo || '';
    setCustomerPhotoUrl(custPhoto);
    setCustomerPhotoPreview(custPhoto);
    setCustomerThumbUrl(editingPledge.customer_thumb_url || '');

    const savedPhotos = Array.from(
      new Set([
        ...(Array.isArray(editingPledge.jewel_photos) ? editingPledge.jewel_photos : []),
        editingPledge.jewel_photo_url
      ].filter(Boolean))
    );
    setJewelPhotos(
      savedPhotos.map((url, i) => ({
        id: `saved-${i}-${Date.now()}`,
        url,
        preview: url,
        name: `Jewel Photo #${i + 1}`
      }))
    );

    if (editingPledge.weight_capture_mode === 'scale') {
      setIsScaleUsed(true);
    }

    if (Array.isArray(editingPledge.items) && editingPledge.items.length > 0) {
      setItems(
        editingPledge.items.map((it, idx) => ({
          id: it.id || idx + 1,
          jewel_master_id: it.jewel_master_id || jewels[0]?.id || 1,
          item_type: it.item_type || 'Gold Ornament',
          item_description: it.item_description || `${it.purity || normalizedPurity} Gold Ornament`,
          quantity: Number(it.quantity) || 1,
          gross_weight: Number(it.gross_weight) || 0,
          stone_weight: Number(it.stone_weight) || 0,
          net_weight: Number(it.net_weight) || Math.max(0, (Number(it.gross_weight) || 0) - (Number(it.stone_weight) || 0)),
          purity: it.purity || normalizedPurity,
          damage: it.damage || it.damage_condition || it.item_condition || 'None / Good Condition',
          weight_capture_mode: it.weight_capture_mode || editingPledge.weight_capture_mode || 'manual',
          scale_reading_at: it.scale_reading_at || editingPledge.scale_reading_at || null,
          status: it.status || 'active'
        }))
      );
    } else {
      setItems([
        {
          id: 1,
          jewel_master_id: jewels[0]?.id || 1,
          item_type: editingPledge.item_summary || 'Gold Ornament',
          item_description: editingPledge.item_summary || `${normalizedPurity} Gold Ornament`,
          quantity: 1,
          gross_weight: Number(editingPledge.gross_weight) || 0,
          stone_weight: Number(editingPledge.stone_weight) || 0,
          net_weight: Number(editingPledge.net_weight) || 0,
          purity: normalizedPurity,
          damage: 'None / Good Condition',
          weight_capture_mode: editingPledge.weight_capture_mode || 'manual',
          scale_reading_at: editingPledge.scale_reading_at || null,
          status: 'active'
        }
      ]);
    }

    setCustomerSignature(editingPledge.customer_signature_url || '');
    if (editingPledge.document_checklist && typeof editingPledge.document_checklist === 'object') {
      setDocChecklist({
        id_proof: Boolean(editingPledge.document_checklist.id_proof ?? true),
        address_proof: Boolean(editingPledge.document_checklist.address_proof ?? true),
        jewel_photo: Boolean(editingPledge.document_checklist.jewel_photo ?? savedPhotos.length > 0),
        signed_receipt: Boolean(editingPledge.document_checklist.signed_receipt ?? Boolean(editingPledge.customer_signature_url))
      });
    }

    const savedLoan = Number(editingPledge.loan_amount || 0);
    setLtvPercent(Number(editingPledge.ltv_percent || 75));
    setSanctionedLoan(savedLoan);
    if (savedLoan > 0 && editingPledge.processing_fee !== undefined) {
      const pct = Number(((Number(editingPledge.processing_fee) / savedLoan) * 100).toFixed(2));
      setProcessingFeePercent(Number.isFinite(pct) ? pct : 0.5);
    }
    if (editingPledge.loan_date || editingPledge.disbursement_date) {
      const iso = (editingPledge.loan_date || editingPledge.disbursement_date).split('T')[0];
      setLoanDate(iso);
      setLoanDateText(formatDate(iso));
    }
    setDocCharges(Number(editingPledge.doc_charges ?? editingPledge.doc_fee ?? 50));
    setAppraisalFee(Number(editingPledge.appraisal_fee ?? 0));
    setInterestMethod(editingPledge.interest_method === 'pre' ? 'pre' : 'post');
    setDisbursementPaymentMode(String(editingPledge.payment_mode || 'cash').toLowerCase());
    setDisbursementRef(editingPledge.transaction_ref || '');
    setLoanRepaymentType(String(editingPledge.loan_repayment_type || 'interest').toLowerCase() === 'emi' ? 'emi' : 'interest');
    setEmiTenureMonths(Number(editingPledge.emi_tenure_months) || 12);
    setFeedback(null);
  }, [editingPledge, jewels]);

  // Sync loan calculation (skip auto-clamp while editing an existing saved loan)
  useEffect(() => {
    if (isEditMode) return;
    if (maxEligibleLoan > 0 && (!sanctionedLoan || sanctionedLoan > maxEligibleLoan)) {
      setSanctionedLoan(Math.min(maxEligibleLoan, 50000 * Math.ceil(maxEligibleLoan / 60000)));
    }
  }, [maxEligibleLoan, isEditMode]);

  useEffect(() => {
    if (prefilledCustomerId && !isEditMode) {
      setSelectedCustomerId(prefilledCustomerId);
      setCustomerType('existing');
    }
  }, [prefilledCustomerId, isEditMode]);

  // Apply Gold Loan Calculator prefill into Pledge Entry form
  useEffect(() => {
    if (!calculatorPrefill) return;
    const purityLabel =
      calculatorPrefill.purity_karat === '24K'
        ? '24K (99.9%)'
        : calculatorPrefill.purity_karat === '18K'
          ? '18K (750)'
          : calculatorPrefill.purity_karat === 'Silver'
            ? 'Silver'
            : '22K (916)';
    setPurityKarat(purityLabel);
    if (calculatorPrefill.gross_weight > 0) {
      setItems((prev) => {
        const first = prev[0] || {
          id: 1,
          jewel_master_id: jewels[0]?.id || 1,
          item_type: jewels[0]?.item_name || 'Gold Ornament',
          item_description: `${purityLabel} Hallmarked Ornament`,
          quantity: 1
        };
        return [
          {
            ...first,
            gross_weight: Number(calculatorPrefill.gross_weight),
            stone_weight: Number(calculatorPrefill.stone_weight || 0),
            net_weight: Number(calculatorPrefill.net_weight || calculatorPrefill.gross_weight),
            purity: purityLabel
          }
        ];
      });
    }
    if (calculatorPrefill.ltv_percent) setLtvPercent(Number(calculatorPrefill.ltv_percent));
    if (calculatorPrefill.loan_amount) setSanctionedLoan(Number(calculatorPrefill.loan_amount));
    if (calculatorPrefill.scheme_id) setSelectedSchemeId(calculatorPrefill.scheme_id);
    if (calculatorPrefill.loan_repayment_type) setLoanRepaymentType(calculatorPrefill.loan_repayment_type);
    if (calculatorPrefill.emi_tenure_months) setEmiTenureMonths(Number(calculatorPrefill.emi_tenure_months));
    setFeedback({
      type: 'success',
      message: `Applied Gold Loan Calculator estimate (${calculatorPrefill.net_weight}g ${calculatorPrefill.purity_karat}, Loan ₹${Number(calculatorPrefill.loan_amount || 0).toLocaleString('en-IN')}, ${calculatorPrefill.loan_repayment_type === 'emi' ? `EMI ${calculatorPrefill.emi_tenure_months}m` : 'Interest Plan'}).`
    });
    if (onConsumeCalculatorPrefill) onConsumeCalculatorPrefill();
  }, [calculatorPrefill]);

  const selectedCustomer = customers.find(c => c.id === Number(selectedCustomerId));
  const selectedScheme = schemes.find(s => s.id === Number(selectedSchemeId)) || schemes[0];

  // Dynamic Due Date calculation from Loan Date + Scheme Tenure or EMI Tenure
  const computedDueDate = useMemo(() => {
    if (!loanDate) return '';
    const base = new Date(`${loanDate}T00:00:00`);
    if (Number.isNaN(base.getTime())) return '';
    const tenure = loanRepaymentType === 'emi' ? Number(emiTenureMonths) || 12 : Number(selectedScheme?.max_tenure_months) || 12;
    base.setMonth(base.getMonth() + tenure);
    return !Number.isNaN(base.getTime()) ? base.toISOString().split('T')[0] : '';
  }, [loanDate, loanRepaymentType, emiTenureMonths, selectedScheme?.max_tenure_months]);

  // Dynamic Reducing-balance EMI calculation and month-by-month Principal + Interest breakdown
  const emiPlan = useMemo(() => {
    const P = Math.max(0, Number(sanctionedLoan) || 0);
    const r = Math.max(0, Number(selectedScheme?.interest_rate_monthly || 1.5)) / 100;
    const n = Math.max(1, Math.min(60, Number(emiTenureMonths) || 12));
    if (P <= 0) {
      return { emi_amount: 0, tenure_months: n, total_principal: 0, total_interest: 0, total_payable: 0, schedule: [] };
    }

    let emi = 0;
    if (r <= 0) {
      emi = Math.round(P / n);
    } else {
      const factor = Math.pow(1 + r, n);
      emi = Math.round((P * r * factor) / (factor - 1));
    }

    const baseDate = new Date(`${loanDate || new Date().toISOString().split('T')[0]}T00:00:00`);
    let balance = P;
    const schedule = [];

    for (let i = 1; i <= n; i++) {
      const dueObj = new Date(baseDate);
      dueObj.setMonth(dueObj.getMonth() + i);
      const dueDateStr = !Number.isNaN(dueObj.getTime()) ? dueObj.toISOString().split('T')[0] : '';

      const interestPart = Math.round(balance * r);
      let principalPart = i === n ? Math.round(balance) : Math.max(0, emi - interestPart);
      if (principalPart > balance) principalPart = Math.round(balance);
      const installmentTotal = i === n ? principalPart + interestPart : emi;
      balance = Math.max(0, Math.round(balance - principalPart));

      schedule.push({
        installment_no: i,
        due_date: dueDateStr,
        emi_amount: installmentTotal,
        principal_component: principalPart,
        interest_component: interestPart,
        closing_balance: balance
      });
    }

    const totalInterest = schedule.reduce((s, row) => s + row.interest_component, 0);
    const totalPayable = schedule.reduce((s, row) => s + row.emi_amount, 0);

    return {
      emi_amount: emi,
      tenure_months: n,
      total_principal: P,
      total_interest: totalInterest,
      total_payable: totalPayable,
      schedule
    };
  }, [sanctionedLoan, selectedScheme?.interest_rate_monthly, emiTenureMonths, loanDate]);

  const estimatedMonthlyEmi = emiPlan.emi_amount;
  const firstInstallmentSplit = emiPlan.schedule[0] || { principal_component: 0, interest_component: 0 };
  const monthlyInterestEstimate = Math.round((Number(sanctionedLoan) || 0) * ((selectedScheme?.interest_rate_monthly || 1.5) / 100));

  // Sync customer photo & KYC verification inputs when switching existing customer
  useEffect(() => {
    setAadhaarResult(null);
    setAadhaarError('');
    setCibilResult(null);
    setCibilError('');

    if (customerType === 'existing' && selectedCustomer) {
      const existingUrl = selectedCustomer.photo_url || '';
      setCustomerPhotoUrl(existingUrl);
      setCustomerPhotoPreview(existingUrl);
      setCustomerThumbUrl(selectedCustomer.thumb_url || '');
      const rawAadhaarDigits = stripAadhaar(selectedCustomer.aadhaar_number || '');
      setVerifyAadhaarInput(rawAadhaarDigits.length === 12 ? formatAadhaar(rawAadhaarDigits) : '');
      setVerifyPanInput(sanitizePan(selectedCustomer.pan_number || ''));
    } else if (customerType === 'new') {
      setCustomerPhotoUrl(newCustForm.photo_url || '');
      setCustomerPhotoPreview(newCustForm.photo_url || '');
      setCustomerThumbUrl(newCustForm.thumb_url || '');
      setRenewingPledge(null);
    }
  }, [selectedCustomerId, customerType]);

  // Keep verification inputs synced when typing into New Customer form
  useEffect(() => {
    if (customerType === 'new') {
      setVerifyAadhaarInput(newCustForm.aadhaar_number || '');
      setVerifyPanInput(newCustForm.pan_number || '');
    }
  }, [customerType, newCustForm.aadhaar_number, newCustForm.pan_number]);

  const processingFee = Math.round((Number(sanctionedLoan) || 0) * (processingFeePercent / 100));
  const advanceInterest = interestMethod === 'pre'
    ? (loanRepaymentType === 'emi' ? (firstInstallmentSplit.interest_component || monthlyInterestEstimate) : monthlyInterestEstimate)
    : 0;
  const netDisbursed = Math.max(0, (Number(sanctionedLoan) || 0) - processingFee - (Number(docCharges) || 0) - (Number(appraisalFee) || 0) - advanceInterest);

  // Renewal Cash Settlement Calculations
  const renewalPrevPrincipal = renewingPledge
    ? Number(renewingPledge.current_principal_balance || renewingPledge.loan_amount || 0)
    : 0;
  const renewalCarryPrincipal = Math.max(0, renewalPrevPrincipal - (Number(renewalSettledPrincipal) || 0));
  // Positive = net cash top-up paid to borrower; Negative = net cash collected from borrower
  const renewalNetCashToBorrower = renewingPledge
    ? (Number(sanctionedLoan) || 0) - renewalCarryPrincipal - (Number(renewalSettledInterest) || 0) - processingFee - (Number(docCharges) || 0) - (Number(appraisalFee) || 0) - advanceInterest
    : netDisbursed;

  // Autocomplete filtered list for existing customer
  const filteredCustomers = customers.filter(c => {
    const q = customerSearchQuery.toLowerCase();
    return (
      c.customer_code?.toLowerCase().includes(q) ||
      c.full_name?.toLowerCase().includes(q) ||
      c.phone?.includes(q) ||
      c.aadhaar_number?.includes(q)
    );
  });

  // Activate Same-Loan Renewal & Re-Valuation Mode for a selected existing pledge
  const handleStartRenewal = (pledge) => {
    setFeedback(null);
    setRenewingPledge(pledge);
    setRenewalSettledInterest(Math.max(0, Math.round(Number(pledge.accrued_interest || 0))));
    setRenewalSettledPrincipal(0);
    setRenewalPaymentMode('cash');

    if (pledge.scheme_id) setSelectedSchemeId(pledge.scheme_id);
    if (pledge.purity_karat) setPurityKarat(pledge.purity_karat);
    if (pledge.vault_location) setVaultLocation(pledge.vault_location);
    if (pledge.ltv_percent) setLtvPercent(Number(pledge.ltv_percent));
    setNotes(`Renewed & Re-Valued on same Loan No ${pledge.pledge_no}`);

    // Pre-populate ornaments from existing pledge for re-valuation
    if (Array.isArray(pledge.items) && pledge.items.length > 0) {
      setItems(
        pledge.items.map((it, idx) => ({
          id: it.id || idx + 1,
          jewel_master_id: jewels.find((j) => j.item_name === it.item_type)?.id || jewels[0]?.id || 1,
          item_type: it.item_type || 'Gold Ornament',
          item_description: it.item_description || `${pledge.purity_karat || '22K'} Gold Ornament`,
          quantity: Number(it.quantity) || 1,
          gross_weight: Number(it.gross_weight) || 0,
          stone_weight: Number(it.stone_weight) || 0,
          net_weight: Number(it.net_weight) || 0,
          purity: it.purity || pledge.purity_karat || '22K (916)'
        }))
      );
    } else if (Number(pledge.net_weight) > 0) {
      setItems([
        {
          id: 1,
          jewel_master_id: jewels[0]?.id || 1,
          item_type: pledge.item_summary || 'Pledged Gold Ornaments',
          item_description: `${pledge.purity_karat || '22K'} Gold Ornament`,
          quantity: 1,
          gross_weight: Number(pledge.gross_weight || pledge.net_weight),
          stone_weight: Number(pledge.stone_weight || 0),
          net_weight: Number(pledge.net_weight),
          purity: pledge.purity_karat || '22K (916)'
        }
      ]);
    }

    // Pre-load existing jewel photos
    const existingJewelUrls = Array.isArray(pledge.jewel_photos) && pledge.jewel_photos.length > 0
      ? pledge.jewel_photos
      : pledge.jewel_photo_url
        ? [pledge.jewel_photo_url]
        : [];
    setJewelPhotos(
      existingJewelUrls.map((url, idx) => ({
        id: `existing-jewel-${idx}`,
        url,
        preview: url,
        uploading: false,
        name: `Ornament ${idx + 1}`
      }))
    );

    setSanctionedLoan(Number(pledge.current_principal_balance || pledge.loan_amount || 0));
    setFeedback({
      type: 'info',
      message: `Renewal & Re-Valuation Mode active for ${pledge.pledge_no}. Same Loan No will be preserved; settle pending interest/principal and set the new re-valued principal below.`
    });
  };

  const handleExitRenewalMode = () => {
    setRenewingPledge(null);
    setRenewalSettledInterest(0);
    setRenewalSettledPrincipal(0);
    setNotes('');
    setFeedback(null);
  };

  // Trigger Aadhaar e-KYC Verification API
  const handleVerifyAadhaar = async () => {
    setAadhaarError('');
    setAadhaarResult(null);
    const targetAadhaar = customerType === 'new' ? newCustForm.aadhaar_number : verifyAadhaarInput;
    if (!isValidAadhaar(targetAadhaar)) {
      setAadhaarError('Enter a valid 12-digit numeric Aadhaar number (XXXX XXXX XXXX) to run e-KYC verification.');
      return;
    }
    setAadhaarVerifying(true);
    try {
      const res = await api.verifyAadhaarKyc({
        aadhaar_number: stripAadhaar(targetAadhaar),
        full_name: customerType === 'new' ? newCustForm.full_name : (selectedCustomer?.full_name || ''),
        phone: customerType === 'new' ? newCustForm.phone : (selectedCustomer?.phone || '')
      });
      setAadhaarResult(res);
    } catch (err) {
      setAadhaarError(err.message || 'Aadhaar verification failed.');
    } finally {
      setAadhaarVerifying(false);
    }
  };

  // Trigger CIBIL / Credit Bureau Check API
  const handleCheckCibil = async () => {
    setCibilError('');
    setCibilResult(null);
    const targetPan = sanitizePan(customerType === 'new' ? newCustForm.pan_number : verifyPanInput);
    if (!isValidPan(targetPan)) {
      setCibilError('Enter a valid Indian PAN number (e.g., ABCDE1234F — 5 letters, 4 digits, 1 letter) for CIBIL credit check.');
      return;
    }
    setCibilChecking(true);
    try {
      const res = await api.checkCibilScore({
        pan_number: targetPan,
        full_name: customerType === 'new' ? newCustForm.full_name : (selectedCustomer?.full_name || ''),
        phone: customerType === 'new' ? newCustForm.phone : (selectedCustomer?.phone || '')
      });
      setCibilResult(res);
    } catch (err) {
      setCibilError(err.message || 'CIBIL check failed.');
    } finally {
      setCibilChecking(false);
    }
  };

  // Handle Quick Inline Registration for New Customer (with strict format validation)
  const handleQuickRegisterCustomer = async (e) => {
    e?.preventDefault();
    setFeedback(null);

    const nextErrors = {};
    if (!newCustForm.full_name.trim()) nextErrors.full_name = 'Borrower full name is required.';
    if (!newCustForm.relative_name.trim()) nextErrors.relative_name = 'Relative name is required.';
    if (!newCustForm.address.trim()) nextErrors.address = 'Permanent residential address is required.';

    const idCheck = validateCustomerIdentity({
      phone: newCustForm.phone,
      aadhaar_number: newCustForm.aadhaar_number,
      pan_number: newCustForm.pan_number,
      aadhaarRequired: true,
      panRequired: false
    });

    const combined = { ...nextErrors, ...idCheck.errors };
    if (Object.keys(combined).length > 0) {
      setCustFieldErrors(combined);
      setFeedback({ type: 'error', message: 'Please fix the highlighted Mobile, Aadhaar, or PAN format errors before saving.' });
      return;
    }

    setCustFieldErrors({});
    setIsRegisteringCust(true);
    try {
      const payload = {
        ...newCustForm,
        phone: idCheck.normalized.phone,
        aadhaar_number: idCheck.normalized.aadhaar_number,
        pan_number: idCheck.normalized.pan_number,
        photo_url: customerPhotoUrl || newCustForm.photo_url || ''
      };
      const created = await api.createCustomer(payload);
      customers.unshift(created);
      setSelectedCustomerId(created.id);
      setCustomerType('existing');
      if (created.photo_url) {
        setCustomerPhotoUrl(created.photo_url);
        setCustomerPhotoPreview(created.photo_url);
      }
      setFeedback({ type: 'success', message: `Customer registered successfully! Assigned Customer ID: ${created.customer_code}` });
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to register customer: ' + err.message });
    } finally {
      setIsRegisteringCust(false);
    }
  };

  // Upload Customer Photo to Backend
  const uploadCustomerPhotoFile = async (file, presetPreview = '') => {
    if (!file) return;
    setFeedback(null);

    const { file: compressedFile, dataUrl, error } = await compressImageFile(file);
    if (error) {
      setFeedback({ type: 'error', message: error });
      return;
    }
    const localDataUrl = presetPreview || dataUrl;
    if (localDataUrl) setCustomerPhotoPreview(localDataUrl);

    setUploadingCustomerPhoto(true);
    try {
      const formData = new FormData();
      formData.append('customer_photo', compressedFile);
      const res = await api.uploadCustomerPhoto(formData);
      const persistedUrl = res.photo_url || localDataUrl;
      setCustomerPhotoUrl(persistedUrl);
      setCustomerPhotoPreview(persistedUrl);
      if (customerType === 'new') {
        setNewCustForm((prev) => ({ ...prev, photo_url: persistedUrl }));
      }
      setFeedback({ type: 'success', message: 'Customer photo uploaded and ready to link with this loan.' });
    } catch (err) {
      setFeedback({ type: 'error', message: `Customer photo upload failed: ${err.message}` });
      if (localDataUrl) {
        setCustomerPhotoUrl(localDataUrl);
      }
    } finally {
      setUploadingCustomerPhoto(false);
    }
  };

  const handleCustomerPhotoFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await uploadCustomerPhotoFile(file);
    }
    e.target.value = '';
  };

  // Upload One or Multiple Jewel / Item Photos to Backend
  const uploadJewelPhotoFiles = async (fileList, presetPreview = '') => {
    const rawFiles = Array.from(fileList || []);
    if (rawFiles.length === 0) return;
    setFeedback(null);

    const compressedList = await Promise.all(
      rawFiles.map(async (f) => {
        const result = await compressImageFile(f);
        if (result.error) {
          setFeedback({ type: 'error', message: result.error });
        }
        return result;
      })
    );
    const failed = compressedList.some((item) => item.error);
    if (failed) {
      setUploadingJewelPhoto(false);
      return;
    }
    const files = compressedList.map((item) => item.file);

    const pendingItems = compressedList.map(({ file, dataUrl }, idx) => ({
      id: `jewel-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      preview: (presetPreview && rawFiles.length === 1 ? presetPreview : '') || dataUrl || '',
      url: '',
      uploading: true,
      name: file.name
    }));

    setJewelPhotos((prev) => [...prev, ...pendingItems]);
    setUploadingJewelPhoto(true);

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append('jewel_photo', file));
      const res = await api.uploadJewelPhoto(formData);
      const uploadedUrls =
        Array.isArray(res.photo_urls) && res.photo_urls.length > 0
          ? res.photo_urls
          : res.photo_url
            ? [res.photo_url]
            : [];

      setJewelPhotos((prev) =>
        prev.map((item) => {
          const matchIdx = pendingItems.findIndex((p) => p.id === item.id);
          if (matchIdx === -1) return item;
          const serverUrl = uploadedUrls[matchIdx] || item.preview;
          return { ...item, url: serverUrl, preview: serverUrl, uploading: false };
        })
      );

      setFeedback({
        type: 'success',
        message: `${files.length} jewel/item photo${files.length > 1 ? 's' : ''} uploaded and attached to this pledge.`
      });
    } catch (err) {
      setJewelPhotos((prev) =>
        prev.map((item) => {
          const matchIdx = pendingItems.findIndex((p) => p.id === item.id);
          if (matchIdx === -1) return item;
          return { ...item, url: item.preview, uploading: false };
        })
      );
      setFeedback({ type: 'error', message: `Jewel photo upload warning: ${err.message}` });
    } finally {
      setUploadingJewelPhoto(false);
    }
  };

  const handleJewelPhotosFileChange = async (e) => {
    if (e.target.files && e.target.files.length > 0) {
      await uploadJewelPhotoFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleRemoveJewelPhoto = (photoId) => {
    setJewelPhotos((prev) => prev.filter((item) => item.id !== photoId));
  };

  const handleCameraCapturedFile = async (file, previewDataUrl) => {
    if (cameraModalTarget === 'customer') {
      await uploadCustomerPhotoFile(file, previewDataUrl);
    } else if (cameraModalTarget === 'jewel') {
      await uploadJewelPhotoFiles([file], previewDataUrl);
    }
  };

  const handleItemChange = (index, field, value) => {
    const updated = [...items];
    updated[index][field] = value;

    if (field === 'jewel_master_id') {
      const jm = jewels.find(j => j.id === Number(value));
      if (jm) {
        updated[index].item_type = jm.item_name;
        updated[index].purity = jm.standard_purity;
      }
    }

    if (field === 'gross_weight' || field === 'stone_weight') {
      const g = Number(field === 'gross_weight' ? value : updated[index].gross_weight) || 0;
      const s = Number(field === 'stone_weight' ? value : updated[index].stone_weight) || 0;
      updated[index].net_weight = Math.max(0, Number((g - s).toFixed(3)));
      if (field === 'gross_weight') {
        updated[index].weight_capture_mode = 'manual';
      }
    }
    setItems(updated);
  };

  const addItemRow = () => {
    const defaultJewel = jewels[1] || jewels[0];
    setItems([
      ...items,
      {
        id: Date.now(),
        jewel_master_id: defaultJewel?.id || 2,
        item_type: defaultJewel?.item_name || 'Gold Chain (தங்க சங்கிலி)',
        item_description: '22K Hallmarked Chain',
        quantity: 1,
        gross_weight: 12.000,
        stone_weight: 0.000,
        net_weight: 12.000,
        purity: purityKarat,
        damage: 'None / Good Condition',
        weight_capture_mode: 'manual',
        scale_reading_at: null
      }
    ]);
  };

  const handleCaptureScaleToItem = (targetIdx = null, customReading = null) => {
    const rawVal = customReading !== null ? customReading : Number(scale.liveWeight || 0);
    const reading = Number(Number(rawVal).toFixed(3));
    if (reading <= 0) {
      setFeedback({
        type: 'error',
        message: 'Scale reading is 0.000g. Place jewel ornament on the scale pan or use the test simulator.'
      });
      return;
    }
    const idx = targetIdx !== null ? targetIdx : activeScaleItemIndex;
    if (idx < 0 || idx >= items.length) return;

    const updated = [...items];
    const deduction = Number(updated[idx].stone_weight || 0);
    updated[idx].gross_weight = reading;
    updated[idx].net_weight = Math.max(0, Number((reading - deduction).toFixed(3)));
    updated[idx].weight_capture_mode = 'scale';
    updated[idx].scale_reading_at = new Date().toISOString();
    setItems(updated);
    setIsScaleUsed(true);

    // Live Valuation & Eligible Loan Sync
    const nextTotalGross = updated.reduce((s, it) => s + (Number(it.gross_weight) || 0), 0);
    const nextTotalStone = updated.reduce((s, it) => s + (Number(it.stone_weight) || 0), 0);
    const nextTotalNet = Math.max(0, nextTotalGross - nextTotalStone);
    const nextValuation = Math.round(nextTotalNet * currentGoldRate);
    const nextMaxLoan = Math.round(nextValuation * (ltvPercent / 100));

    if (!sanctionedLoan || Number(sanctionedLoan) === Number(maxEligibleLoan) || Number(sanctionedLoan) === 0) {
      setSanctionedLoan(nextMaxLoan);
    }

    setFeedback({
      type: 'success',
      message: `Scale reading captured: ${reading.toFixed(3)}g for Item #${idx + 1}. Net Gold: ${updated[idx].net_weight.toFixed(3)}g. Max eligible loan: ₹${nextMaxLoan.toLocaleString('en-IN')}.`
    });
  };

  const removeItemRow = (idx) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (uploadingCustomerPhoto || uploadingJewelPhoto) {
      setFeedback({ type: 'info', message: 'Please wait until image uploads finish before saving the pledge.' });
      return;
    }

    let targetCustomerId = selectedCustomerId;
    const finalCustomerPhoto = customerPhotoUrl || customerPhotoPreview || '';

    // If on "New Customer" mode, validate strict formats & register them first
    if (customerType === 'new') {
      const nextErrors = {};
      if (!newCustForm.full_name.trim()) nextErrors.full_name = 'Borrower full name is required.';
      if (!newCustForm.relative_name.trim()) nextErrors.relative_name = 'Relative name is required.';
      if (!newCustForm.address.trim()) nextErrors.address = 'Permanent residential address is required.';

      const idCheck = validateCustomerIdentity({
        phone: newCustForm.phone,
        aadhaar_number: newCustForm.aadhaar_number,
        pan_number: newCustForm.pan_number,
        aadhaarRequired: false,
        panRequired: false
      });

      const combined = { ...nextErrors, ...idCheck.errors };
      if (Object.keys(combined).length > 0) {
        setCustFieldErrors(combined);
        setFeedback({ type: 'error', message: 'Please correct the Mobile (10 digits), Aadhaar (12 digits), or PAN (ABCDE1234F) validation errors before saving.' });
        return;
      }

      setCustFieldErrors({});
      setIsSubmitting(true);
      try {
        const created = await api.createCustomer({
          ...newCustForm,
          phone: idCheck.normalized.phone,
          aadhaar_number: idCheck.normalized.aadhaar_number,
          pan_number: idCheck.normalized.pan_number,
          photo_url: finalCustomerPhoto || newCustForm.photo_url || ''
        });
        targetCustomerId = created.id;
        customers.unshift(created);
      } catch (err) {
        setFeedback({ type: 'error', message: 'Failed to register new customer: ' + err.message });
        setIsSubmitting(false);
        return;
      }
    }

    if (!targetCustomerId) {
      setIsSubmitting(false);
      setFeedback({ type: 'error', message: 'Please select or lookup a customer by Customer ID first.' });
      return;
    }
    if (totalNetWeight < 0 || totalGrossWeight < 0) {
      setIsSubmitting(false);
      setFeedback({ type: 'error', message: 'Gold weight cannot be negative.' });
      return;
    }
    if (!sanctionedLoan || sanctionedLoan <= 0) {
      setIsSubmitting(false);
      setFeedback({ type: 'error', message: 'Please specify a valid loan amount.' });
      return;
    }
    if (!docChecklist.id_proof || !docChecklist.address_proof) {
      setIsSubmitting(false);
      setFeedback({
        type: 'error',
        message: 'Please verify both ID Proof and Address Proof in the Document Verification Checklist before completing the pledge.'
      });
      return;
    }

    const persistedJewelUrls = jewelPhotos
      .map((item) => item.url || item.preview)
      .filter(Boolean);

    const finalChecklist = {
      ...docChecklist,
      jewel_photo: docChecklist.jewel_photo || persistedJewelUrls.length > 0,
      signed_receipt: Boolean(customerSignature || docChecklist.signed_receipt)
    };

    setIsSubmitting(true);
    try {
      // RENEWAL & RE-VALUATION SUBMIT PATH (Same Loan No preserved)
      if (renewingPledge && typeof onRenewPledge === 'function') {
        const renewPayload = {
          settled_interest: Number(renewalSettledInterest) || 0,
          settled_principal: Number(renewalSettledPrincipal) || 0,
          payment_mode: renewalPaymentMode,
          new_loan_amount: Number(sanctionedLoan),
          scheme_id: Number(selectedSchemeId) || schemes[0]?.id || 1,
          purity_karat: purityKarat,
          gross_weight: Number(totalGrossWeight.toFixed(3)),
          stone_weight: Number(totalStoneWeight.toFixed(3)),
          net_weight: Number(totalNetWeight.toFixed(3)),
          market_rate_per_gram: currentGoldRate,
          market_valuation: marketValuation,
          ltv_percent: Number(ltvPercent),
          processing_fee: processingFee,
          doc_charges: Number(docCharges) || 0,
          doc_fee: Number(docCharges) || 0,
          appraisal_fee: Number(appraisalFee) || 0,
          interest_method: interestMethod,
          advance_interest_deducted: advanceInterest,
          loan_date: loanDate,
          disbursement_date: loanDate,
          due_date: computedDueDate,
          customer_photo_url: finalCustomerPhoto,
          customer_thumb_url: customerThumbUrl || selectedCustomer?.thumb_url || newCustForm.thumb_url || '',
          jewel_photos: persistedJewelUrls,
          customer_signature_url: customerSignature,
          document_checklist: finalChecklist,
          vault_location: vaultLocation,
          notes,
          items
        };
        await onRenewPledge(renewingPledge.id, renewPayload);
        return;
      }

      // FULL LOAN EDIT SUBMIT PATH (Matches Loan Entry + Real-Time Sync)
      if (isEditMode && typeof onUpdatePledge === 'function') {
        const updatePayload = {
          customer_id: Number(targetCustomerId),
          company_id: Number(selectedCompanyId) || companies[0]?.id || 1,
          location_id: Number(selectedLocationId) || 1,
          scheme_id: Number(selectedSchemeId) || schemes[0]?.id || 1,
          purity_karat: purityKarat,
          gross_weight: Number(totalGrossWeight.toFixed(3)),
          stone_weight: Number(totalStoneWeight.toFixed(3)),
          net_weight: Number(totalNetWeight.toFixed(3)),
          market_rate_per_gram: currentGoldRate,
          market_valuation: marketValuation,
          ltv_percent: Number(ltvPercent),
          loan_amount: Number(sanctionedLoan),
          processing_fee: processingFee,
          doc_charges: Number(docCharges) || 0,
          doc_fee: Number(docCharges) || 0,
          appraisal_fee: Number(appraisalFee) || 0,
          interest_method: interestMethod,
          advance_interest_deducted: advanceInterest,
          payment_mode: disbursementPaymentMode,
          transaction_ref: disbursementRef,
          loan_repayment_type: loanRepaymentType,
          emi_tenure_months: loanRepaymentType === 'emi' ? Number(emiTenureMonths) : 0,
          customer_photo_url: finalCustomerPhoto,
          customer_thumb_url: customerThumbUrl || selectedCustomer?.thumb_url || newCustForm.thumb_url || '',
          jewel_photo_url: persistedJewelUrls[0] || '',
          jewel_photos: persistedJewelUrls,
          customer_signature_url: customerSignature,
          document_checklist: finalChecklist,
          vault_location: vaultLocation,
          loan_date: loanDate,
          disbursement_date: loanDate,
          due_date: editDueDate || computedDueDate,
          notes,
          edit_reason: editReason.trim() || `Updated loan ${editingPledge.pledge_no} via Loan Edit screen`,
          weight_capture_mode: items.some(it => it.weight_capture_mode === 'scale') ? 'scale' : 'manual',
          scale_model: items.some(it => it.weight_capture_mode === 'scale') ? (scale.scaleModel || 'Jewellery Precision Scale') : '',
          scale_reading_at: items.some(it => it.weight_capture_mode === 'scale') ? new Date().toISOString() : null,
          items
        };

        await onUpdatePledge(editingPledge.id, updatePayload);
        return;
      }

      // FRESH NEW LOAN SUBMIT PATH
      const payload = {
        customer_id: Number(targetCustomerId),
        company_id: Number(selectedCompanyId) || companies[0]?.id || 1,
        location_id: Number(selectedLocationId) || 1,
        scheme_id: Number(selectedSchemeId) || schemes[0]?.id || 1,
        purity_karat: purityKarat,
        gross_weight: Number(totalGrossWeight.toFixed(3)),
        stone_weight: Number(totalStoneWeight.toFixed(3)),
        net_weight: Number(totalNetWeight.toFixed(3)),
        market_rate_per_gram: currentGoldRate,
        market_valuation: marketValuation,
        ltv_percent: Number(ltvPercent),
        loan_amount: Number(sanctionedLoan),
        processing_fee: processingFee,
        doc_charges: Number(docCharges) || 0,
        doc_fee: Number(docCharges) || 0,
        appraisal_fee: Number(appraisalFee) || 0,
        interest_method: interestMethod,
        advance_interest_deducted: advanceInterest,
        net_disbursed_amount: netDisbursed,
        payment_mode: disbursementPaymentMode,
        transaction_ref: disbursementRef,
        loan_repayment_type: loanRepaymentType,
        emi_tenure_months: loanRepaymentType === 'emi' ? Number(emiTenureMonths) : 0,
        customer_photo_url: finalCustomerPhoto,
        customer_thumb_url: customerThumbUrl || selectedCustomer?.thumb_url || newCustForm.thumb_url || '',
        jewel_photo_url: persistedJewelUrls[0] || '',
        jewel_photos: persistedJewelUrls,
        customer_signature_url: customerSignature,
        document_checklist: finalChecklist,
        vault_location: vaultLocation,
        loan_date: loanDate,
        disbursement_date: loanDate,
        due_date: computedDueDate,
        notes,
        weight_capture_mode: items.some(it => it.weight_capture_mode === 'scale') ? 'scale' : 'manual',
        scale_model: items.some(it => it.weight_capture_mode === 'scale') ? (scale.scaleModel || 'Jewellery Precision Scale') : '',
        scale_reading_at: items.some(it => it.weight_capture_mode === 'scale') ? new Date().toISOString() : null,
        items
      };

      await onSavePledge(payload);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: (isEditMode ? 'Loan update failed: ' : renewingPledge ? 'Loan renewal failed: ' : 'Pledge creation failed: ') + err.message
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Customer loan history calculations (with Interest Paid & Principal Paid per loan)
  const customerPledges = selectedCustomer
    ? pledges
      .filter((p) => p.customer_id === selectedCustomer.id || p.customer_name === selectedCustomer.full_name)
      .map((p) => {
        const matchingReps = repayments.filter((r) => r.pledge_id === p.id || r.pledge_no === p.pledge_no);
        const interestPaid =
          p.total_interest_paid !== undefined
            ? Number(p.total_interest_paid)
            : matchingReps.reduce((sum, r) => sum + Number(r.interest_paid || 0), 0);
        const principalPaid =
          p.total_principal_paid !== undefined
            ? Number(p.total_principal_paid)
            : matchingReps.reduce((sum, r) => sum + Number(r.principal_paid || 0), 0);
        const isTenureFinished = p.status !== 'closed' && new Date(p.due_date) <= new Date();
        return {
          ...p,
          computedInterestPaid: interestPaid,
          computedPrincipalPaid: principalPaid,
          isTenureFinished
        };
      })
    : [];
  const customerActivePledges = customerPledges.filter(p => p.status === 'active' || p.status === 'repledged');
  const customerClosedPledges = customerPledges.filter(p => p.status === 'closed');
  const customerActivePrincipal = customerActivePledges.reduce((sum, p) => sum + Number(p.current_principal_balance || p.loan_amount || 0), 0);
  const customerGoldInCustody = customerActivePledges.reduce((sum, p) => sum + Number(p.net_weight || 0), 0);
  const customerTotalInterestPaid = customerPledges.reduce((sum, p) => sum + Number(p.computedInterestPaid || 0), 0);
  const customerTotalPrincipalPaid = customerPledges.reduce((sum, p) => sum + Number(p.computedPrincipalPaid || 0), 0);

  // Handle Barcode or QR lookup of previous packet
  const handleScanBarcodeLookup = (code) => {
    const queryStr = code.trim().toLowerCase();
    if (!queryStr) return;
    setFeedback(null);
    const matchedPledge = pledges.find(p =>
      p.packet_barcode?.toLowerCase().includes(queryStr) ||
      p.pledge_no?.toLowerCase().includes(queryStr)
    );
    if (matchedPledge) {
      const matchedCustomer = customers.find(c => c.id === matchedPledge.customer_id || c.full_name === matchedPledge.customer_name);
      if (matchedCustomer) {
        setSelectedCustomerId(matchedCustomer.id);
        setCustomerType('existing');
        setFeedback({ type: 'success', message: `Auto-fetched borrower ${matchedCustomer.full_name} (${matchedCustomer.customer_code}) from packet ${matchedPledge.pledge_no}.` });
        return;
      }
    }
    const matchedCustomer = customers.find(c =>
      c.customer_code?.toLowerCase().includes(queryStr) ||
      c.phone?.includes(queryStr)
    );
    if (matchedCustomer) {
      setSelectedCustomerId(matchedCustomer.id);
      setCustomerType('existing');
      setFeedback({ type: 'success', message: `Found borrower ${matchedCustomer.full_name} (${matchedCustomer.customer_code}).` });
      return;
    }
    setFeedback({ type: 'error', message: `No pledge packet or customer found matching "${code}".` });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs space-y-6">
      {/* Top Title Banner with Functional Back Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors border border-slate-300 shadow-2xs shrink-0"
              title="Return to Pledge List View"
            >
              <ArrowLeft className="w-4 h-4 text-slate-700" />
              <span>Back to List</span>
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                <Coins className="w-4 h-4 text-amber-700" />
              </span>
              <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                {isEditMode ? `Loan Edit & Appraisal — ${editingPledge.pledge_no}` : 'Pledge Entry & Appraisal'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEditMode
                ? 'Modify appraisal items, customer/item photos, scheme/EMI settings, payment mode, and company — updates sync in real time across lists, full view, reports, and accounts.'
                : 'Customer ID driven appraisal, Jewel Master classification, jewel photo capture, LTV sanction, and barcode packet generation.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <LanguageSelectorBar compact variant="light" />
          {onOpenCalculator && (
            <button
              type="button"
              onClick={onOpenCalculator}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold transition-colors cursor-pointer"
            >
              <Calculator className="w-4 h-4 text-indigo-600" />
              <span>Gold Loan Calculator</span>
            </button>
          )}
          <div className="px-3.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-right">
            <span className="text-[10px] text-amber-800 font-bold uppercase tracking-wider block">Benchmark Rate ({purityKarat})</span>
            <span className="text-sm font-black text-amber-900 font-mono">₹{currentGoldRate.toLocaleString()} / g</span>
          </div>
        </div>
      </div>

      {/* Single-Shop Multi-Company Account Selector */}
      {companies.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0B1B3B] text-amber-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-900 block">
                Company / Account Name (Prints on Receipt &amp; Pocket Slip)
              </span>
              <span className="text-xs text-indigo-700 font-medium">
                {activeEntryCompany
                  ? `Prefix: ${activeEntryCompany.pledge_prefix || 'PKT'}-YYYY-NNNN · License: ${activeEntryCompany.license_no || '—'}`
                  : 'Select shop company account for numbering & accounting'}
              </span>
            </div>
          </div>
          <select
            value={selectedCompanyId}
            onChange={(e) => setSelectedCompanyId(Number(e.target.value))}
            disabled={Boolean(renewingPledge)}
            aria-label="Company / Account Name"
            className="sm:min-w-[270px] px-3.5 py-2.5 rounded-xl border border-indigo-300 bg-white text-slate-900 text-xs font-extrabold shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company_name} ({c.pledge_prefix || c.short_code})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${feedback.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-60 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ACTIVE LOAN EDIT BANNER */}
      {isEditMode && (
        <div className="rounded-xl bg-blue-50 border border-blue-300 p-4 space-y-3 text-blue-950">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs">
              <p className="font-extrabold flex flex-wrap items-center gap-2">
                <span>Full Loan Edit Mode Active</span>
                <span className="font-mono bg-white px-2 py-0.5 rounded border border-blue-200 text-blue-900">
                  {editingPledge.pledge_no}
                </span>
                <span className="font-mono text-[11px] text-blue-700">
                  Barcode: {editingPledge.packet_barcode || editingPledge.pledge_no}
                </span>
              </p>
              <p className="text-[11px] text-blue-800 mt-0.5">
                All original appraisal details, photos, scheme/EMI settings, payment mode, and company are pre-filled below. Saving updates the loan and syncs Accounts &amp; Reports immediately.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-blue-900 mb-1">
                Maturity / Due Date
              </label>
              <input
                type="date"
                value={editDueDate}
                onChange={(e) => setEditDueDate(e.target.value)}
                className="w-full bg-white border border-blue-300 rounded-lg px-3 py-1.5 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-blue-900 mb-1">
                Edit Audit Remark (Logged with Staff Name &amp; Timestamp)
              </label>
              <IndicInput
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="e.g. Updated ornament weight, EMI plan, or company allocation"
                className="w-full bg-white border border-blue-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE SAME-LOAN RENEWAL / RE-VALUATION BANNER */}
      {renewingPledge && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-indigo-50 border border-indigo-300 text-indigo-950">
          <div className="flex items-start gap-2.5">
            <RotateCcw className="w-4 h-4 text-indigo-700 mt-0.5 shrink-0" />
            <div className="text-xs">
              <p className="font-extrabold">
                Same-Loan Tenure Renewal &amp; Re-Valuation Active — Loan No:{' '}
                <span className="font-mono bg-white px-2 py-0.5 rounded border border-indigo-200 text-indigo-900">
                  {renewingPledge.pledge_no}
                </span>
              </p>
              <p className="text-[11px] text-indigo-800 mt-0.5">
                Existing Loan No &amp; Barcode will be preserved. Settle pending interest/principal below and disburse the updated/re-valued loan in the same cycle.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExitRenewalMode}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-indigo-100 text-indigo-900 border border-indigo-300 text-xs font-bold shrink-0"
          >
            Switch to New Loan
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* SECTION 1: Customer Type Selection Toggle (New Customer vs Existing Customer) */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200">
            <label className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-600" />
              Customer Type Selection
            </label>

            {/* Clear Toggle Options */}
            <div className="inline-flex rounded-lg bg-slate-200/80 p-1 border border-slate-300">
              <button
                type="button"
                onClick={() => setCustomerType('existing')}
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-bold transition-all ${customerType === 'existing'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <UserCheck className="w-3.5 h-3.5 text-amber-600" />
                <span>Existing Customer</span>
              </button>
              <button
                type="button"
                onClick={() => setCustomerType('new')}
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-bold transition-all ${customerType === 'new'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>New Customer</span>
              </button>
            </div>
          </div>

          {/* IF EXISTING CUSTOMER: Autocomplete / ID Lookup & Profile Card & Previous History */}
          {customerType === 'existing' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700">
                      Lookup & Select by Customer ID, Name, or Mobile *
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowBarcodeScannerField(!showBarcodeScannerField)}
                      className="text-[11px] font-bold text-amber-800 hover:text-amber-900 flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded border border-amber-300"
                    >
                      <Barcode className="w-3.5 h-3.5 text-amber-700" />
                      <span>{showBarcodeScannerField ? 'Hide Scanner' : 'Scan Packet / Barcode'}</span>
                    </button>
                  </div>

                  {/* Optional Barcode Scanner Quick Input */}
                  {showBarcodeScannerField && (
                    <div className="p-2.5 bg-amber-50/70 border border-amber-300 rounded-lg flex items-center gap-2 text-xs">
                      <Barcode className="w-4 h-4 text-amber-700 shrink-0" />
                      <input
                        type="text"
                        value={barcodeSearchInput}
                        onChange={(e) => setBarcodeSearchInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleScanBarcodeLookup(barcodeSearchInput);
                          }
                        }}
                        placeholder="Scan or type barcode / packet no (e.g. PKT-2026-0041) & press Enter..."
                        className="flex-1 bg-white border border-amber-300 rounded px-2.5 py-1 text-xs text-slate-900 font-mono focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleScanBarcodeLookup(barcodeSearchInput)}
                        className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded text-xs"
                      >
                        Lookup
                      </button>
                    </div>
                  )}

                  {/* Search / Autocomplete input */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={customerSearchQuery}
                      onChange={(e) => setCustomerSearchQuery(e.target.value)}
                      onFocus={() => setIsSearchFocused(true)}
                      placeholder="Type Customer ID (e.g. CUST-1001), Mobile, or Name..."
                      className="w-full bg-white border border-slate-300 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-900 font-medium focus:border-amber-500 focus:outline-none shadow-xs"
                    />
                  </div>

                  {/* Dropdown Selector */}
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-none font-medium shadow-xs"
                    required
                  >
                    <option value="">-- Choose Borrower by Customer ID --</option>
                    {(customerSearchQuery ? filteredCustomers : customers).map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.customer_code}] {c.full_name} | Mobile: {c.phone} | {c.city}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Profile Snapshot Card */}
                {selectedCustomer ? (
                  <div className="bg-white rounded-xl p-3.5 border border-amber-200/80 flex flex-col justify-between text-xs shadow-xs">
                    <div className="flex items-center gap-3">
                      {customerPhotoPreview || customerPhotoUrl || selectedCustomer.photo_url ? (
                        <img
                          src={customerPhotoPreview || customerPhotoUrl || selectedCustomer.photo_url}
                          alt="Borrower"
                          className="w-14 h-14 rounded-full object-cover border-2 border-amber-300 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-full bg-amber-100 border-2 border-amber-300 text-amber-900 font-black text-base flex items-center justify-center shrink-0">
                          {(selectedCustomer.full_name || 'C').slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="truncate">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono font-black text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded">
                            {selectedCustomer.customer_code}
                          </span>
                          <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1 rounded">
                            KYC Verified
                          </span>
                        </div>
                        <span className="font-extrabold text-slate-900 block truncate text-xs mt-0.5">
                          {selectedCustomer.full_name}
                        </span>
                        <span className="text-[11px] text-slate-600 block">
                          {selectedCustomer.relative_relation} {selectedCustomer.relative_name} &bull; Ph: {selectedCustomer.phone}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono block">
                          Aadhaar: {selectedCustomer.aadhaar_number}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white rounded-xl p-3.5 border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
                    Select a customer to view verified KYC profile
                  </div>
                )}
              </div>

              {/* AI CUSTOMER REVIEW (ADVISORY) */}
              <AiCustomerReviewPanel
                customer={customerType === 'existing' ? selectedCustomer : { full_name: newCustForm.full_name || 'New Borrower', kyc_status: 'pending' }}
                pledges={pledges}
                repayments={repayments}
                compact
              />

              {/* CUSTOMER LOAN HISTORY TRACK RECORD + INTEREST/PRINCIPAL PAID + RENEW SAME LOAN */}
              {selectedCustomer && (
                <div className="bg-white rounded-xl p-3.5 border border-slate-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <History className="w-3.5 h-3.5 text-amber-600" />
                      <span>Existing Pledges, Repayment Track Record &amp; Same-Loan Renewal ({selectedCustomer.customer_code})</span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
                      <span>Total: <strong>{customerPledges.length}</strong></span>
                      <span className="text-emerald-700 font-bold">Active: {customerActivePledges.length}</span>
                      <span className="text-slate-500">Closed: {customerClosedPledges.length}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      <span className="text-[10px] text-slate-500 block uppercase font-bold">Active Principal</span>
                      <strong className="text-slate-900 font-mono tabular-nums text-sm">₹{customerActivePrincipal.toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="bg-emerald-50/70 p-2.5 rounded-lg border border-emerald-200">
                      <span className="text-[10px] text-emerald-800 block uppercase font-bold">Total Interest Paid</span>
                      <strong className="text-emerald-900 font-mono tabular-nums text-sm">₹{customerTotalInterestPaid.toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="bg-blue-50/70 p-2.5 rounded-lg border border-blue-200">
                      <span className="text-[10px] text-blue-800 block uppercase font-bold">Total Principal Paid</span>
                      <strong className="text-blue-900 font-mono tabular-nums text-sm">₹{customerTotalPrincipalPaid.toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="bg-amber-50/70 p-2.5 rounded-lg border border-amber-200">
                      <span className="text-[10px] text-amber-900 block uppercase font-bold">Gold in Custody</span>
                      <strong className="text-amber-950 font-mono tabular-nums text-sm">{customerGoldInCustody.toFixed(3)}g</strong>
                    </div>
                  </div>

                  {customerPledges.length > 0 ? (
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-left text-[11px]">
                        <thead>
                          <tr className="text-slate-600 border-b border-slate-200 font-bold bg-slate-50 uppercase tracking-wider text-[10px]">
                            <th className="py-2 px-2.5">Loan / Packet No</th>
                            <th className="py-2 px-2.5">Jewels &amp; Net Wt</th>
                            <th className="py-2 px-2.5">Tenure / Due Date</th>
                            <th className="py-2 px-2.5 text-right">Principal Bal.</th>
                            <th className="py-2 px-2.5 text-right text-emerald-800">Interest Paid</th>
                            <th className="py-2 px-2.5 text-right text-blue-800">Principal Paid</th>
                            <th className="py-2 px-2.5 text-right text-amber-800">Pending Int.</th>
                            <th className="py-2 px-2.5 text-center">Renewal / Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {customerPledges.map((cp) => {
                            const isSelectedForRenew = renewingPledge?.id === cp.id;
                            return (
                              <tr
                                key={cp.id}
                                className={isSelectedForRenew ? 'bg-indigo-50/80' : 'hover:bg-slate-50'}
                              >
                                <td className="py-2 px-2.5 font-bold text-amber-900 whitespace-nowrap">
                                  <div>{cp.pledge_no}</div>
                                  {cp.renewal_count > 0 && (
                                    <span className="text-[9px] font-sans font-bold text-indigo-700">
                                      Renewed ×{cp.renewal_count}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-2.5 font-sans">
                                  <span className="font-semibold text-slate-800 block truncate max-w-[160px]">{cp.item_summary}</span>
                                  <span className="font-mono text-[10px] text-slate-500">{Number(cp.net_weight).toFixed(3)}g ({cp.purity_karat})</span>
                                </td>
                                <td className="py-2 px-2.5 whitespace-nowrap">
                                  <span className={`block font-bold ${cp.isTenureFinished ? 'text-red-700' : 'text-slate-700'}`}>
                                    Due: {cp.due_date}
                                  </span>
                                  <span className="text-[10px] font-sans">
                                    {cp.status === 'closed' ? (
                                      <span className="text-slate-500 font-semibold">Redeemed / Closed</span>
                                    ) : cp.isTenureFinished ? (
                                      <span className="text-red-600 font-bold">Tenure Finished / Matured</span>
                                    ) : cp.status === 'repledged' ? (
                                      <span className="text-blue-700 font-semibold">Bank Repledged</span>
                                    ) : (
                                      <span className="text-emerald-700 font-semibold">Active in Vault</span>
                                    )}
                                  </span>
                                </td>
                                <td className="py-2 px-2.5 text-right font-bold text-slate-900">
                                  ₹{Number(cp.current_principal_balance || cp.loan_amount).toLocaleString('en-IN')}
                                </td>
                                <td className="py-2 px-2.5 text-right font-bold text-emerald-700">
                                  ₹{Number(cp.computedInterestPaid || 0).toLocaleString('en-IN')}
                                </td>
                                <td className="py-2 px-2.5 text-right font-bold text-blue-700">
                                  ₹{Number(cp.computedPrincipalPaid || 0).toLocaleString('en-IN')}
                                </td>
                                <td className="py-2 px-2.5 text-right font-bold text-amber-800">
                                  {cp.status === 'closed' ? '₹0' : `₹${Number(cp.accrued_interest || 0).toLocaleString('en-IN')}`}
                                </td>
                                <td className="py-2 px-2.5 text-center font-sans whitespace-nowrap">
                                  {cp.status !== 'closed' ? (
                                    <button
                                      type="button"
                                      onClick={() => handleStartRenewal(cp)}
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${isSelectedForRenew
                                          ? 'bg-indigo-700 text-white'
                                          : 'bg-indigo-50 hover:bg-indigo-600 text-indigo-800 hover:text-white border border-indigo-200'
                                        }`}
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>{isSelectedForRenew ? 'Renewing This Loan' : 'Renew / Re-Value Same Loan'}</span>
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-slate-400 font-semibold">Closed</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                      No previous pawn loans found for this borrower. Proceed below to disburse a fresh pledge.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* IF NEW CUSTOMER: Quick Inline e-KYC Form with Strict Mobile/Aadhaar/PAN Validation */}
          {customerType === 'new' && (
            <div className="bg-white rounded-xl p-4 border border-amber-200 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-900">
                    Quick New Customer Registration with Strict e-KYC Format Validation
                  </span>
                </div>
                <span className="text-[11px] font-mono font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  Auto ID: CUST-{1000 + (customers.length + 1)}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Borrower Full Name *</label>
                  <IndicInput
                    value={newCustForm.full_name}
                    onChange={(e) => {
                      setNewCustForm({ ...newCustForm, full_name: e.target.value });
                      if (custFieldErrors.full_name) setCustFieldErrors((p) => ({ ...p, full_name: '' }));
                    }}
                    placeholder="e.g. K. Vasanth / கே. வசந்த்"
                    className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:outline-none ${custFieldErrors.full_name ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-amber-500'
                      }`}
                    required
                  />
                  {custFieldErrors.full_name && <p className="text-[11px] text-red-600 font-semibold mt-1">{custFieldErrors.full_name}</p>}
                </div>

                <div className="flex gap-2">
                  <div className="w-24">
                    <label className="block font-bold text-slate-700 mb-1">Relation</label>
                    <select
                      value={newCustForm.relative_relation}
                      onChange={(e) => setNewCustForm({ ...newCustForm, relative_relation: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                    >
                      <option value="S/O">S/O</option>
                      <option value="D/O">D/O</option>
                      <option value="W/O">W/O</option>
                      <option value="C/O">C/O</option>
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="block font-bold text-slate-700 mb-1">Relative Name *</label>
                    <IndicInput
                      value={newCustForm.relative_name}
                      onChange={(e) => {
                        setNewCustForm({ ...newCustForm, relative_name: e.target.value });
                        if (custFieldErrors.relative_name) setCustFieldErrors((p) => ({ ...p, relative_name: '' }));
                      }}
                      placeholder="Father / Spouse"
                      className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:outline-none ${custFieldErrors.relative_name ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-amber-500'
                        }`}
                      required
                    />
                    {custFieldErrors.relative_name && <p className="text-[11px] text-red-600 font-semibold mt-1">{custFieldErrors.relative_name}</p>}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mobile Number (10 Digits) *</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={newCustForm.phone}
                    onChange={(e) => {
                      const val = sanitizeMobile(e.target.value);
                      setNewCustForm({ ...newCustForm, phone: val });
                      if (custFieldErrors.phone) setCustFieldErrors((p) => ({ ...p, phone: '' }));
                    }}
                    placeholder="9840112233"
                    className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:outline-none ${custFieldErrors.phone ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-amber-500'
                      }`}
                    required
                  />
                  {custFieldErrors.phone ? (
                    <p className="text-[11px] text-red-600 font-semibold mt-1">{custFieldErrors.phone}</p>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-0.5 font-mono">{newCustForm.phone.length}/10 numeric digits</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Aadhaar Card No (12 Digits)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={newCustForm.aadhaar_number}
                    onChange={(e) => {
                      const val = formatAadhaar(e.target.value);
                      setNewCustForm({ ...newCustForm, aadhaar_number: val });
                      if (custFieldErrors.aadhaar_number) setCustFieldErrors((p) => ({ ...p, aadhaar_number: '' }));
                    }}
                    placeholder="1234 5678 9012"
                    className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:outline-none ${custFieldErrors.aadhaar_number ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-amber-500'
                      }`}
                    required
                  />
                  {custFieldErrors.aadhaar_number ? (
                    <p className="text-[11px] text-red-600 font-semibold mt-1">{custFieldErrors.aadhaar_number}</p>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-0.5 font-mono">{stripAadhaar(newCustForm.aadhaar_number).length}/12 digits (XXXX XXXX XXXX)</p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">PAN Card No (ABCDE1234F)</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={newCustForm.pan_number}
                    onChange={(e) => {
                      const val = sanitizePan(e.target.value);
                      setNewCustForm({ ...newCustForm, pan_number: val });
                      if (custFieldErrors.pan_number) setCustFieldErrors((p) => ({ ...p, pan_number: '' }));
                    }}
                    placeholder="ABCDE1234F"
                    className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-900 font-mono uppercase focus:bg-white focus:outline-none ${custFieldErrors.pan_number ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-amber-500'
                      }`}
                  />
                  {custFieldErrors.pan_number ? (
                    <p className="text-[11px] text-red-600 font-semibold mt-1">{custFieldErrors.pan_number}</p>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-0.5 font-mono">Format: 5 Letters + 4 Digits + 1 Letter</p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">City / Town *</label>
                  <IndicInput
                    value={newCustForm.city}
                    onChange={(e) => setNewCustForm({ ...newCustForm, city: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="text-xs space-y-1">
                <CascadingLocationSelector
                  state={newCustForm.state || 'Tamil Nadu'}
                  district={newCustForm.district || 'Chennai'}
                  city={newCustForm.city || 'Chennai'}
                  taluk={newCustForm.taluk || 'Mambalam'}
                  area={newCustForm.area || ''}
                  doorNo={newCustForm.door_no || ''}
                  pincode={newCustForm.pincode || '600001'}
                  onChange={(loc) => {
                    setNewCustForm((prev) => ({
                      ...prev,
                      state: loc.state,
                      district: loc.district,
                      city: loc.city,
                      taluk: loc.taluk,
                      area: loc.area,
                      door_no: loc.doorNo,
                      pincode: loc.pincode || prev.pincode,
                      address: loc.full_address || loc.area || prev.address
                    }));
                    if (custFieldErrors.address) setCustFieldErrors((p) => ({ ...p, address: '' }));
                  }}
                />
                {custFieldErrors.address && <p className="text-[11px] text-red-600 font-semibold mt-1">{custFieldErrors.address}</p>}
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-slate-500">
                  New Customer profile will be validated &amp; assigned an automated Customer ID.
                </span>
                <button
                  type="button"
                  onClick={handleQuickRegisterCustomer}
                  disabled={isRegisteringCust}
                  className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5"
                >
                  {isRegisteringCust ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Save Profile &amp; Link ID</span>
                </button>
              </div>
            </div>
          )}

          {/* AADHAAR e-KYC & CIBIL CREDIT CHECK API INTEGRATION PANEL */}
          <div className="mt-4 bg-white rounded-xl p-4 border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <BadgeCheck className="w-4 h-4 text-blue-600" />
                <span>Aadhaar e-KYC Verification &amp; CIBIL Credit Bureau Check</span>
              </div>
              <span className="text-[10px] font-semibold text-slate-500">
                Server-side proxy API ready (Surepass / Cashfree / TransUnion CIBIL)
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              {/* Aadhaar e-KYC Card */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Fingerprint className="w-3.5 h-3.5 text-emerald-700" />
                    Aadhaar e-KYC API
                  </span>
                  {aadhaarResult?.verified && (
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                      Verified ({aadhaarResult.mode === 'live' ? 'Live' : 'Sandbox'})
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={customerType === 'new' ? newCustForm.aadhaar_number : verifyAadhaarInput}
                    onChange={(e) => {
                      const formatted = formatAadhaar(e.target.value);
                      if (customerType === 'new') {
                        setNewCustForm((prev) => ({ ...prev, aadhaar_number: formatted }));
                      } else {
                        setVerifyAadhaarInput(formatted);
                      }
                      setAadhaarError('');
                    }}
                    placeholder="12-digit Aadhaar (XXXX XXXX XXXX)"
                    className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyAadhaar}
                    disabled={aadhaarVerifying}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs flex items-center gap-1.5 shrink-0"
                  >
                    {aadhaarVerifying ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                    <span>Verify Aadhaar</span>
                  </button>
                </div>

                {aadhaarError && (
                  <p className="text-[11px] text-red-600 font-semibold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{aadhaarError}</span>
                  </p>
                )}

                {aadhaarResult && (
                  <div className="p-2.5 rounded-lg bg-emerald-50/80 border border-emerald-200 text-[11px] space-y-1">
                    <div className="flex justify-between">
                      <span className="text-emerald-800">Masked UID:</span>
                      <strong className="font-mono text-emerald-950">{aadhaarResult.masked_aadhaar}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-emerald-800">Ref ID:</span>
                      <strong className="font-mono text-emerald-950">{aadhaarResult.reference_id}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-emerald-800">State / Status:</span>
                      <strong className="text-emerald-950">{aadhaarResult.state} &bull; Active UID</strong>
                    </div>
                  </div>
                )}
              </div>

              {/* CIBIL Credit Check Card */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5 text-blue-700" />
                    CIBIL Credit Check API
                  </span>
                  {cibilResult?.verified && (
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200 text-[10px] font-bold">
                      Score {cibilResult.cibil_score} ({cibilResult.mode === 'live' ? 'Live' : 'Sandbox'})
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={10}
                    value={customerType === 'new' ? newCustForm.pan_number : verifyPanInput}
                    onChange={(e) => {
                      const clean = sanitizePan(e.target.value);
                      if (customerType === 'new') {
                        setNewCustForm((prev) => ({ ...prev, pan_number: clean }));
                      } else {
                        setVerifyPanInput(clean);
                      }
                      setCibilError('');
                    }}
                    placeholder="PAN Number (e.g. ABCDE1234F)"
                    className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono uppercase text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCheckCibil}
                    disabled={cibilChecking}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-xs flex items-center gap-1.5 shrink-0"
                  >
                    {cibilChecking ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Gauge className="w-3.5 h-3.5" />}
                    <span>Check CIBIL</span>
                  </button>
                </div>

                {cibilError && (
                  <p className="text-[11px] text-red-600 font-semibold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{cibilError}</span>
                  </p>
                )}

                {cibilResult && (
                  <div className="p-2.5 rounded-lg bg-blue-50/80 border border-blue-200 text-[11px] space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="text-blue-800">CIBIL Credit Score:</span>
                      <strong className="font-mono text-sm font-black text-blue-950">
                        {cibilResult.cibil_score} / 900 ({cibilResult.risk_band})
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-blue-800">Tradelines / Overdue:</span>
                      <strong className="font-mono text-blue-950">
                        {cibilResult.active_accounts} Active &bull; {cibilResult.overdue_accounts} Overdue
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-blue-800">Bureau Ref / LTV Cap:</span>
                      <strong className="font-mono text-blue-950">
                        {cibilResult.bureau_ref_id} &bull; Max {cibilResult.recommended_ltv_cap}% LTV
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 2: Branch & Master Purity Selection */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Shop Branch / Vault Location (Locations Master) *
            </label>
            <select
              value={selectedLocationId}
              onChange={(e) => setSelectedLocationId(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
            >
              {locations.map(loc => (
                <option key={loc.id} value={loc.id}>
                  {loc.location_name} ({loc.location_code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Standard Purity Karat (Jewel Master Standard) *
            </label>
            <select
              value={purityKarat}
              onChange={(e) => setPurityKarat(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-none font-bold"
            >
              <option value="22K (916)">22 Karat (916 Hallmark)</option>
              <option value="24K (999)">24 Karat (999 Pure Bullion)</option>
              <option value="18K (750)">18 Karat (750 Studded)</option>
              <option value="925 Silver">925 Fine Silver</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Locker Safe Box Assignment
            </label>
            <input
              type="text"
              value={vaultLocation}
              onChange={(e) => setVaultLocation(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 font-mono focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        {/* SECTION 3: Itemized Jewelry Table from Jewel Master */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Gem className="w-4 h-4 text-amber-600" />
              Jewel Master Appraisal Breakdown &amp; Weight Calculation
            </label>
            <span className="text-[11px] text-slate-500">
              Weights certified up to 3 decimals (0.001g)
            </span>
          </div>

          {/* WEIGHING SCALE APPRAISAL INTEGRATION BAR */}
          <div className="mb-4 rounded-xl border border-indigo-200/80 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-3.5 text-white shadow-md">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Left: Scale Status & Model */}
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0 shadow-inner">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-xs tracking-tight text-white uppercase">
                      Electronic Precision Weighing Scale
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase flex items-center gap-1 ${scale.status === 'connected'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : scale.status === 'connecting'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40 animate-pulse'
                          : 'bg-slate-700/60 text-slate-300 border border-slate-600'
                      }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${scale.status === 'connected' ? 'bg-emerald-400' : scale.status === 'connecting' ? 'bg-amber-400' : 'bg-slate-400'}`} />
                      {scale.status === 'connected'
                        ? (scale.connectionType === 'web_serial' ? 'Web Serial Online' : scale.connectionType === 'bridge' ? 'Bridge Connected' : 'Scale Simulator')
                        : scale.status === 'connecting'
                          ? 'Connecting...'
                          : 'Manual Mode'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5 flex items-center gap-1.5 font-mono">
                    <span>{scale.scaleModel || 'Jewellery Precision Scale (0.001g)'}</span>
                    {scale.status === 'connected' && (
                      <span className="text-emerald-400 font-bold">• {scale.isStable ? 'STABLE READING' : 'SETTLING...'}</span>
                    )}
                  </p>
                </div>
              </div>

              {/* Center: Live Digital LCD Weight Readout */}
              <div className="flex items-center gap-3 bg-black/60 px-4 py-2 rounded-xl border border-white/10 shadow-inner">
                <div>
                  <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold block">Live Scale Reading</span>
                  <div className="font-mono text-2xl font-black text-emerald-400 tracking-tight leading-none mt-0.5 flex items-baseline gap-1">
                    <span>{Number(scale.liveWeight || 0).toFixed(3)}</span>
                    <span className="text-xs font-sans font-bold text-emerald-200">g</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleCaptureScaleToItem(activeScaleItemIndex)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-black text-xs flex items-center gap-1.5 transition-all shadow-md cursor-pointer ml-2"
                  title="Capture live scale reading into selected ornament row"
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>Capture to Row #{activeScaleItemIndex + 1}</span>
                </button>
              </div>

              {/* Right: Scale Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {scale.isWebSerialSupported && (
                  <button
                    type="button"
                    onClick={() => scale.connectSerial()}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer"
                  >
                    <span>Connect USB</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => scale.fetchBridgeReading()}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Fetch Bridge</span>
                </button>

                <button
                  type="button"
                  onClick={() => scale.tare()}
                  className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-bold text-[11px] cursor-pointer"
                  title="Zero the scale"
                >
                  Tare
                </button>

                {/* Test Simulator helper */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowScalePresets((prev) => !prev)}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600/60 hover:bg-indigo-600 text-indigo-100 border border-indigo-400/40 font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer"
                  >
                    <span>Simulate</span>
                  </button>

                  {showScalePresets && (
                    <div className="absolute right-0 top-full mt-1.5 z-30 w-52 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-2 space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1">
                        Preset Test Weights
                      </div>
                      {scale.presetWeights.map((preset) => (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() => {
                            scale.simulateWeight(preset.value);
                            handleCaptureScaleToItem(activeScaleItemIndex, preset.value);
                            setShowScalePresets(false);
                          }}
                          className="w-full text-left px-2 py-1.5 text-xs text-slate-200 hover:bg-indigo-600 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                        >
                          <span>{preset.label}</span>
                          <span className="font-mono font-bold text-amber-300">{preset.value.toFixed(3)}g</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {scale.status !== 'manual' && (
                  <button
                    type="button"
                    onClick={() => scale.setManualMode()}
                    className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 text-[11px] cursor-pointer"
                    title="Switch to manual weight typing mode"
                  >
                    Manual Mode
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto bg-white rounded-lg border border-slate-200 shadow-xs">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                  <th className="p-2.5">Jewel Master Item</th>
                  <th className="p-2.5">Description / Hallmark</th>
                  <th className="p-2.5 text-center w-14">Qty</th>
                  <th className="p-2.5 text-right w-36">Gross Wt (g) &amp; Scale</th>
                  <th className="p-2.5 text-right w-20">Deduction (g)</th>
                  <th className="p-2.5 text-right w-20">Net Wt (g)</th>
                  <th className="p-2.5 w-44">Damage / Condition</th>
                  <th className="p-2.5 text-center w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it, idx) => (
                  <tr key={it.id} className={`hover:bg-amber-50/30 ${activeScaleItemIndex === idx ? 'bg-indigo-50/40' : ''}`}>
                    <td className="p-2">
                      <select
                        value={it.jewel_master_id}
                        onChange={(e) => handleItemChange(idx, 'jewel_master_id', e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1.5 text-xs text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none"
                      >
                        {jewels.map(j => (
                          <option key={j.id} value={j.id}>
                            {j.item_name} [{j.standard_purity}]
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="p-2">
                      <IndicInput
                        value={it.item_description}
                        onChange={(e) => handleItemChange(idx, 'item_description', e.target.value)}
                        placeholder="Hallmark / Stone details / ஆபரண விபரம்"
                        className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1.5 text-xs text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none"
                      />
                    </td>

                    <td className="p-2">
                      <input
                        type="number"
                        min="1"
                        value={it.quantity}
                        onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1.5 text-xs text-center text-slate-800 font-mono"
                      />
                    </td>

                    <td className="p-2">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={it.gross_weight}
                          onFocus={() => setActiveScaleItemIndex(idx)}
                          onChange={(e) => handleItemChange(idx, 'gross_weight', e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1.5 text-xs text-right text-slate-900 font-mono font-bold focus:bg-white focus:border-amber-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setActiveScaleItemIndex(idx);
                            handleCaptureScaleToItem(idx);
                          }}
                          title="Capture active scale weight into this ornament row"
                          className="p-1.5 bg-amber-100 hover:bg-amber-200 active:scale-95 text-amber-900 rounded border border-amber-300 cursor-pointer shrink-0 transition-colors shadow-2xs"
                        >
                          <Scale className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="mt-0.5 flex justify-end">
                        {it.weight_capture_mode === 'scale' ? (
                          <span className="text-[9px] font-bold text-emerald-800 bg-emerald-100 px-1 py-0.5 rounded border border-emerald-300 inline-flex items-center gap-0.5">
                            <Scale className="w-2.5 h-2.5 text-emerald-700" /> Scale Verified
                          </span>
                        ) : (
                          <span className="text-[9px] text-slate-400 font-medium">Manual</span>
                        )}
                      </div>
                    </td>

                    <td className="p-2">
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        value={it.stone_weight}
                        onChange={(e) => handleItemChange(idx, 'stone_weight', e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1.5 text-xs text-right text-slate-600 font-mono"
                      />
                    </td>

                    <td className="p-2 text-right font-mono font-extrabold text-amber-900">
                      {Number(it.net_weight || 0).toFixed(3)}g
                    </td>

                    <td className="p-2">
                      <IndicInput
                        list={`damage-suggestions-${idx}`}
                        value={it.damage ?? 'None / Good Condition'}
                        onChange={(e) => handleItemChange(idx, 'damage', e.target.value)}
                        placeholder="None / Damage notes"
                        showLanguageBadge={false}
                        className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1.5 text-xs text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none"
                      />
                      <datalist id={`damage-suggestions-${idx}`}>
                        <option value="None / Good Condition" />
                        <option value="Minor Dent / Bent" />
                        <option value="Broken Hook / Clasp" />
                        <option value="Missing Stone / Enamel Loss" />
                        <option value="Soldering Joint Defect" />
                        <option value="Heavy Scratches / Wear" />
                        <option value="Minor Polish Faded" />
                        <option value="Repair Required" />
                      </datalist>
                    </td>

                    <td className="p-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        disabled={items.length <= 1}
                        className="text-slate-400 hover:text-red-600 disabled:opacity-20 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-3 pt-2">
            <button
              type="button"
              onClick={addItemRow}
              className="text-xs text-amber-800 hover:text-amber-900 font-bold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Another Jewel Row
            </button>

            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-slate-500">Gross: <strong className="text-slate-800">{totalGrossWeight.toFixed(3)}g</strong></span>
              <span className="text-slate-300">•</span>
              <span className="text-slate-500">Stone: <strong className="text-slate-600">{totalStoneWeight.toFixed(3)}g</strong></span>
              <span className="text-slate-300">•</span>
              <span className="text-amber-900 font-black bg-amber-100 px-2.5 py-1 rounded-md border border-amber-300">
                Net Gold: {totalNetWeight.toFixed(3)}g
              </span>
              {items.some((it) => it.weight_capture_mode === 'scale') && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300 shadow-2xs">
                    <Scale className="w-3 h-3 text-emerald-700" /> Electronic Scale Certified
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* SECTION 4: DUAL IMAGE UPLOAD — CUSTOMER PHOTO & JEWEL / ITEM PHOTO(S) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* 4A: Customer Photo (Customer Image) */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <User className="w-4 h-4 text-amber-700" />
                Customer Photo (Customer Image)
              </label>
              {customerPhotoUrl && (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  Attached
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600">
              Upload or capture live borrower photograph for e-KYC verification, customer directory, and pawn receipt printing.
            </p>

            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
              {/* Customer Photo Preview */}
              <div className="w-28 h-28 rounded-xl bg-white border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0 shadow-xs relative group">
                {customerPhotoPreview || customerPhotoUrl ? (
                  <>
                    <img
                      src={customerPhotoPreview || customerPhotoUrl}
                      alt="Customer Preview"
                      className="w-full h-full object-cover cursor-pointer"
                      onClick={() => setPreviewLightboxUrl(customerPhotoPreview || customerPhotoUrl)}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerPhotoPreview('');
                        setCustomerPhotoUrl('');
                        if (customerType === 'new') {
                          setNewCustForm((prev) => ({ ...prev, photo_url: '' }));
                        }
                      }}
                      className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 shadow-md hover:bg-red-700"
                      title="Remove customer photo"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </>
                ) : (
                  <div className="text-center p-2 text-slate-400">
                    <User className="w-7 h-7 mx-auto mb-1 text-slate-300" />
                    <span className="text-[10px] block leading-tight font-medium">No Customer Photo</span>
                  </div>
                )}
              </div>

              {/* Customer Photo Controls */}
              <div className="space-y-2.5 flex-1 w-full">
                <input
                  type="file"
                  ref={customerFileInputRef}
                  onChange={handleCustomerPhotoFileChange}
                  accept="image/*"
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => customerFileInputRef.current?.click()}
                    disabled={uploadingCustomerPhoto}
                    className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all"
                  >
                    <Upload className="w-3.5 h-3.5 text-amber-600" />
                    <span>Upload Photo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCameraModalTarget('customer')}
                    disabled={uploadingCustomerPhoto}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-2xs transition-all"
                  >
                    <Camera className="w-3.5 h-3.5 text-amber-400" />
                    <span>Live Camera</span>
                  </button>
                </div>

                {uploadingCustomerPhoto && (
                  <div className="text-xs text-amber-800 flex items-center gap-1.5 font-semibold">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Uploading customer photo...
                  </div>
                )}

                <p className="text-[10px] text-slate-500 leading-relaxed">
                  Stored permanently with the borrower&apos;s Customer ID and displayed inside the Full Loan View and Pledge Print.
                </p>
              </div>
            </div>

            <ThumbCaptureField
              value={customerThumbUrl}
              onChange={(val) => {
                setCustomerThumbUrl(val);
                if (customerType === 'new') {
                  setNewCustForm((prev) => ({ ...prev, thumb_url: val }));
                }
              }}
              title="Customer Thumb Impression (Upload / Live Camera / Biometric Scanner)"
              compact
            />
          </div>

          {/* 4B: Jewel / Item Photo(s) (Items Image) */}
          <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-amber-950 uppercase tracking-wider flex items-center gap-2">
                <Gem className="w-4 h-4 text-amber-700" />
                Jewel / Item Photo(s) (Items Image)
              </label>
              <span className="text-[10px] font-mono font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                {jewelPhotos.length} Photo{jewelPhotos.length === 1 ? '' : 's'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600">
              Upload one or multiple clear photographs of the pledged gold ornaments for vault custody audit and full loan inspection.
            </p>

            {/* Upload & Live Camera Action Row */}
            <div className="space-y-2.5">
              <input
                type="file"
                ref={jewelFileInputRef}
                onChange={handleJewelPhotosFileChange}
                accept="image/*"
                multiple
                className="hidden"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => jewelFileInputRef.current?.click()}
                  disabled={uploadingJewelPhoto}
                  className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-amber-300 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all"
                >
                  <Upload className="w-3.5 h-3.5 text-amber-600" />
                  <span>Upload Item Photo(s)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCameraModalTarget('jewel')}
                  disabled={uploadingJewelPhoto}
                  className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-2xs transition-all"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Capture Item Photo</span>
                </button>
              </div>

              {uploadingJewelPhoto && (
                <div className="text-xs text-amber-800 flex items-center gap-1.5 font-semibold">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Uploading and storing ornament image(s)...
                </div>
              )}

              {/* Live Item Photos Preview Strip */}
              {jewelPhotos.length > 0 ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-1">
                  {jewelPhotos.map((item, idx) => (
                    <div
                      key={item.id}
                      className="relative aspect-square rounded-xl bg-white border border-amber-300 overflow-hidden shadow-2xs group"
                    >
                      <img
                        src={item.preview || item.url}
                        alt={`Jewel Item ${idx + 1}`}
                        className="w-full h-full object-cover cursor-pointer"
                        onClick={() => setPreviewLightboxUrl(item.preview || item.url)}
                      />
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-white/90 text-[9px] font-bold text-amber-950 border border-amber-200">
                        {idx === 0 ? 'Primary' : `#${idx + 1}`}
                      </span>
                      {item.uploading && (
                        <div className="absolute inset-0 bg-white/75 flex items-center justify-center">
                          <RefreshCw className="w-4 h-4 text-amber-700 animate-spin" />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveJewelPhoto(item.id)}
                        className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 shadow-md hover:bg-red-700"
                        title="Remove item photo"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl bg-white/80 border-2 border-dashed border-amber-300/80 p-4 text-center text-slate-400 flex items-center justify-center gap-3">
                  <ImageIcon className="w-6 h-6 text-amber-400 shrink-0" />
                  <span className="text-[11px] font-medium text-slate-500 text-left">
                    No item photos added yet. Upload multiple ornament photos or capture directly from camera.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SECTION 5: Valuation, Sanction, and Schemes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 border border-slate-200 rounded-xl p-4">
          {/* Left Column: Valuation & LTV */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Calculator className="w-4 h-4 text-amber-600" />
              Appraisal & Sanction Valuation
            </h3>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Certified Net Gold Weight:</span>
                <span className="font-mono font-bold text-slate-900">{totalNetWeight.toFixed(3)}g</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Gold Rate Applied:</span>
                <span className="font-mono font-bold text-amber-900">₹{currentGoldRate.toLocaleString()} / g</span>
              </div>
              <div className="flex justify-between text-slate-600 pt-1 border-t border-slate-100">
                <span>Market Valuation:</span>
                <span className="font-mono font-black text-slate-900 text-sm">₹{marketValuation.toLocaleString()}</span>
              </div>

              {/* LTV Slider */}
              <div className="pt-2">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600 font-medium">LTV Ratio:</span>
                  <span className="font-mono font-bold text-amber-900">{ltvPercent}%</span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="85"
                  step="1"
                  value={ltvPercent}
                  onChange={(e) => setLtvPercent(Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-500 mt-1 font-mono">
                  <span>50%</span>
                  <span className="text-emerald-700 font-bold">75% (RBI Norm)</span>
                  <span>85%</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 font-bold">
                <span className="text-slate-700">Max Eligible Loan:</span>
                <div className="flex items-center gap-2">
                  <span className="font-black text-emerald-700 font-mono text-sm">₹{maxEligibleLoan.toLocaleString()}</span>
                  <button
                    type="button"
                    onClick={() => setSanctionedLoan(maxEligibleLoan)}
                    className="text-[10px] text-indigo-700 hover:text-indigo-900 underline font-bold cursor-pointer"
                  >
                    Apply Max Permissible
                  </button>
                </div>
              </div>
            </div>

            {/* Sanctioned Amount */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-800">
                  Disbursed Loan Principal (₹) *
                </label>
                <span
                  className={`text-[11px] font-mono font-extrabold px-2 py-0.5 rounded ${isLtvOverThreshold
                      ? 'bg-red-100 text-red-700 border border-red-200'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                >
                  Effective LTV: {effectiveLtv}% (Safe ≤ {safeLtvThreshold}%)
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-sm">₹</span>
                <input
                  type="number"
                  value={sanctionedLoan}
                  onChange={(e) => setSanctionedLoan(Number(e.target.value))}
                  className={`w-full bg-white border rounded-lg pl-8 pr-4 py-2 font-mono font-black text-base focus:outline-none ${isLtvOverThreshold
                      ? 'border-red-400 text-red-900 focus:border-red-600'
                      : 'border-slate-300 text-amber-950 focus:border-amber-500'
                    }`}
                  required
                />
              </div>

              {(isLtvOverThreshold || isMarketDropToday) && (
                <div className="mt-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-[11px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    {isLtvOverThreshold && (
                      <p className="font-bold">
                        LTV Alert: Sanctioned loan ({effectiveLtv}% LTV) exceeds safe threshold of {safeLtvThreshold}%.
                      </p>
                    )}
                    {isMarketDropToday && (
                      <p className="text-red-700">
                        Market Drop Advisory: Benchmark 22K rate dropped today — verify collateral margin before disbursing.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Scheme Selection & Cash Handover */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-600" />
              Scheme Terms & Net Cash Handover
            </h3>

            {/* Loan Date & Calculated Due Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Loan Date (DD/MM/YYYY) *
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="DD/MM/YYYY"
                    value={loanDateText}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setLoanDateText(raw);
                      const parsed = parseDateToIso(raw);
                      if (parsed) setLoanDate(parsed);
                    }}
                    onBlur={() => setLoanDateText(formatDate(loanDate))}
                    className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
                    required
                  />
                  <input
                    type="date"
                    aria-label="Pick Loan Date"
                    value={loanDate}
                    onChange={(e) => {
                      const nextIso = e.target.value;
                      if (nextIso) {
                        setLoanDate(nextIso);
                        setLoanDateText(formatDate(nextIso));
                      }
                    }}
                    className="w-9 bg-white border border-slate-300 rounded-lg px-1.5 py-1.5 text-xs text-slate-700 focus:border-amber-500 focus:outline-none cursor-pointer"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Calculated Due Date
                  </label>
                  <span className="text-[10px] text-slate-500">
                    {loanRepaymentType === 'emi' ? `${emiTenureMonths} Mo EMI` : `${selectedScheme?.max_tenure_months || 12} Mo Scheme`}
                  </span>
                </div>
                {isEditMode ? (
                  <input
                    type="date"
                    value={editDueDate || computedDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                    className="w-full bg-amber-50/50 border border-amber-300 rounded-lg px-3 py-2 text-xs font-mono font-bold text-amber-950 focus:border-amber-500 focus:outline-none"
                  />
                ) : (
                  <div className="w-full bg-slate-100 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-extrabold text-slate-800 flex items-center justify-between">
                    <span>{computedDueDate ? formatDate(computedDueDate) : '—'}</span>
                    <span className="text-[10px] font-sans font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">Auto Synced</span>
                  </div>
                )}
              </div>
            </div>

            {/* Scheme Selection */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Scheme (Scheme Master) *
              </label>
              <select
                value={selectedSchemeId}
                onChange={(e) => setSelectedSchemeId(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
              >
                {schemes.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.scheme_name} [{s.scheme_mode === 'monthly' ? 'Monthly Dynamic' : s.scheme_mode === 'slab' ? 'Slab' : 'Single'}] - {s.interest_rate_monthly}%/mo
                  </option>
                ))}
              </select>
              {selectedScheme && selectedScheme.scheme_mode === 'monthly' && Array.isArray(selectedScheme.monthly_rates) && selectedScheme.monthly_rates.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {selectedScheme.monthly_rates.map((mr) => (
                    <span
                      key={mr.month}
                      className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200 font-mono text-[10px] font-bold"
                    >
                      M{mr.month}: {mr.rate_monthly}%
                    </span>
                  ))}
                </div>
              )}
              {selectedScheme && selectedScheme.scheme_mode === 'slab' && Array.isArray(selectedScheme.slab_config) && selectedScheme.slab_config.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {selectedScheme.slab_config.map((sl, idx) => (
                    <span
                      key={idx}
                      className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-900 border border-purple-200 font-mono text-[10px] font-bold"
                    >
                      M{sl.from_month}-{sl.to_month}: {sl.rate_pm}%/mo
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Interest Method & Fee Inputs (Doc Fee & Appraisal Fee) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Interest Method *
                </label>
                <select
                  value={interestMethod}
                  onChange={(e) => setInterestMethod(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
                >
                  <option value="post">Post (Arrears / End of Period)</option>
                  <option value="pre">Pre (Advance / Upfront Interest)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Doc Fee (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-2 text-slate-400 font-mono text-xs">₹</span>
                  <input
                    type="number"
                    min="0"
                    value={docCharges}
                    onChange={(e) => setDocCharges(Number(e.target.value))}
                    placeholder="50"
                    className="w-full bg-white border border-slate-300 rounded-lg pl-6 pr-3 py-1.5 text-xs font-mono font-bold text-slate-900 tabular-nums focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Appraisal Fee (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-2 text-slate-400 font-mono text-xs">₹</span>
                  <input
                    type="number"
                    min="0"
                    value={appraisalFee}
                    onChange={(e) => setAppraisalFee(Number(e.target.value))}
                    placeholder="0"
                    className="w-full bg-white border border-slate-300 rounded-lg pl-6 pr-3 py-1.5 text-xs font-mono font-bold text-slate-900 tabular-nums focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Interest Method Explanation Badge */}
            <div className={`p-2 rounded-lg text-[11px] flex items-center gap-2 border ${
              interestMethod === 'pre'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}>
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                {interestMethod === 'pre'
                  ? `Pre-Interest Active: 1st month interest (-₹${advanceInterest.toLocaleString('en-IN')}) will be deducted upfront at disbursement.`
                  : 'Post-Interest Active: Standard Arrears method. Full net loan disbursed now; interest accrues for the elapsed cycle.'}
              </span>
            </div>

            {/* RENEWAL SETTLEMENT PANEL (Only visible when renewing an existing loan under same Loan No) */}
            {renewingPledge && (
              <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3.5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-indigo-950 flex items-center gap-1.5">
                    <IndianRupee className="w-3.5 h-3.5 text-indigo-700" />
                    Renewal Settlement &amp; Fresh Cycle Calculator ({renewingPledge.pledge_no})
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-indigo-900 mb-1">
                      Pending Interest Settled (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={renewalSettledInterest}
                      onChange={(e) => setRenewalSettledInterest(Number(e.target.value))}
                      className="w-full bg-white border border-indigo-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-indigo-900 mb-1">
                      Principal Paid / Settled (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max={renewalPrevPrincipal}
                      value={renewalSettledPrincipal}
                      onChange={(e) => setRenewalSettledPrincipal(Number(e.target.value))}
                      className="w-full bg-white border border-indigo-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-indigo-900 mb-1">
                      Settlement Mode
                    </label>
                    <select
                      value={renewalPaymentMode}
                      onChange={(e) => setRenewalPaymentMode(e.target.value)}
                      className="w-full bg-white border border-indigo-300 rounded-lg px-2.5 py-1.5 font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="cash">Cash</option>
                      <option value="bank">Bank (NEFT/IMPS)</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                    </select>
                  </div>
                </div>

                <div className="bg-white rounded-lg p-2.5 border border-indigo-200 font-mono tabular-nums space-y-1 text-[11px]">
                  <div className="flex justify-between text-slate-600">
                    <span>Previous Principal Balance:</span>
                    <span className="font-bold text-slate-900">₹{renewalPrevPrincipal.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Carry-Over Principal (After Settlement):</span>
                    <span className="font-bold text-slate-900">₹{renewalCarryPrincipal.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>New Re-Valued Loan Principal:</span>
                    <span className="font-bold text-indigo-900">₹{(Number(sanctionedLoan) || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-indigo-100 font-extrabold text-xs">
                    <span>
                      {renewalNetCashToBorrower >= 0
                        ? 'Net Top-Up Cash Paid to Borrower:'
                        : 'Net Cash Collected from Borrower:'}
                    </span>
                    <span className={renewalNetCashToBorrower >= 0 ? 'text-emerald-700' : 'text-indigo-800'}>
                      ₹{Math.abs(renewalNetCashToBorrower).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Loan Repayment Type Selector (Interest Type vs EMI Type) & Disbursement Payment Mode */}
            {!renewingPledge && (
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Loan Repayment Type
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setLoanRepaymentType('interest')}
                      className={`p-2 rounded-lg border text-left transition-all ${loanRepaymentType === 'interest'
                          ? 'bg-blue-50 border-blue-500 text-blue-950 shadow-2xs'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      <span className="block text-xs font-extrabold">Interest Type</span>
                      <span className="block text-[10px] text-slate-500">Periodic interest; principal at closure</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoanRepaymentType('emi')}
                      className={`p-2 rounded-lg border text-left transition-all ${loanRepaymentType === 'emi'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-2xs'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      <span className="block text-xs font-extrabold">EMI Type</span>
                      <span className="block text-[10px] text-slate-500">Scheduled monthly principal + interest</span>
                    </button>
                  </div>
                </div>

                {loanRepaymentType === 'emi' && (
                  <div className="p-3 rounded-xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-300 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                        <Calculator className="w-4 h-4 text-emerald-700" />
                        EMI Scheme Breakdown ({selectedScheme?.interest_rate_monthly}%/mo · {emiTenureMonths}m)
                      </span>
                      <div className="flex items-center gap-2">
                        <select
                          value={emiTenureMonths}
                          onChange={(e) => setEmiTenureMonths(Number(e.target.value))}
                          className="bg-white border border-emerald-300 rounded-md px-2 py-0.5 text-xs font-bold text-slate-900"
                        >
                          {[3, 6, 9, 12, 18, 24, 36].map((m) => (
                            <option key={m} value={m}>{m} Months</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setShowEmiScheduleModal(true)}
                          className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition-colors cursor-pointer"
                        >
                          View Schedule
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                      <div className="bg-white/90 p-2 rounded-lg border border-emerald-200">
                        <span className="block text-[10px] text-slate-500 font-semibold">Monthly EMI</span>
                        <strong className="text-sm font-mono font-black text-emerald-900">₹{estimatedMonthlyEmi.toLocaleString('en-IN')}</strong>
                      </div>
                      <div className="bg-white/90 p-2 rounded-lg border border-emerald-200">
                        <span className="block text-[10px] text-slate-500 font-semibold">Principal Split</span>
                        <strong className="text-xs font-mono font-extrabold text-slate-800">₹{(Number(sanctionedLoan) || 0).toLocaleString('en-IN')}</strong>
                      </div>
                      <div className="bg-white/90 p-2 rounded-lg border border-emerald-200">
                        <span className="block text-[10px] text-slate-500 font-semibold">Interest Split</span>
                        <strong className="text-xs font-mono font-extrabold text-amber-900">₹{emiPlan.total_interest.toLocaleString('en-IN')}</strong>
                      </div>
                      <div className="bg-white/90 p-2 rounded-lg border border-emerald-200">
                        <span className="block text-[10px] text-slate-500 font-semibold">Total Payable</span>
                        <strong className="text-xs font-mono font-black text-slate-900">₹{emiPlan.total_payable.toLocaleString('en-IN')}</strong>
                      </div>
                    </div>

                    <div className="bg-white/70 p-2 rounded-lg border border-emerald-100 flex items-center justify-between text-[11px] text-slate-700">
                      <span>1st Installment Component Split:</span>
                      <span className="font-mono font-bold text-slate-900">
                        Principal: <span className="text-emerald-800 font-extrabold">₹{firstInstallmentSplit.principal_component.toLocaleString('en-IN')}</span> + Interest: <span className="text-amber-800 font-extrabold">₹{firstInstallmentSplit.interest_component.toLocaleString('en-IN')}</span>
                      </span>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Disbursement Payment Mode (Synced to Accounts)
                  </label>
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
                        onClick={() => setDisbursementPaymentMode(m.id)}
                        className={`py-2 rounded-lg border text-xs font-bold transition-all ${disbursementPaymentMode === m.id
                            ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  {disbursementPaymentMode !== 'cash' && (
                    <input
                      type="text"
                      value={disbursementRef}
                      onChange={(e) => setDisbursementRef(e.target.value)}
                      placeholder={`Enter ${disbursementPaymentMode.toUpperCase()} UTR / Transaction Ref No`}
                      className="mt-2 w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                    />
                  )}
                </div>
              </div>
            )}

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-1.5 text-xs font-mono">
              <div className="flex justify-between text-slate-600">
                <span>{loanRepaymentType === 'emi' ? `Estimated Monthly EMI (${emiTenureMonths}m):` : 'Monthly Interest Accrual:'}</span>
                <span className="font-bold text-amber-900">
                  ₹{(loanRepaymentType === 'emi' ? estimatedMonthlyEmi : monthlyInterestEstimate).toLocaleString('en-IN')} / mo
                </span>
              </div>
              {processingFee > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Processing Fee ({processingFeePercent}%):</span>
                  <span>-₹{processingFee}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Doc Fee (Packet Seal &amp; Charges):</span>
                <span>-₹{Number(docCharges) || 0}</span>
              </div>
              {Number(appraisalFee) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Appraisal Fee:</span>
                  <span>-₹{Number(appraisalFee) || 0}</span>
                </div>
              )}
              {interestMethod === 'pre' && (
                <div className="flex justify-between text-amber-800 font-bold bg-amber-50/60 px-1.5 py-0.5 rounded">
                  <span>Advance Interest (Month 1):</span>
                  <span>-₹{advanceInterest}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 text-slate-950 font-extrabold text-sm">
                <span>
                  {renewingPledge
                    ? 'New Cycle Sanctioned Principal:'
                    : `Net Disbursed (${disbursementPaymentMode.toUpperCase()}):`}
                </span>
                <span className="text-emerald-700 font-black">
                  ₹{(renewingPledge ? (Number(sanctionedLoan) || 0) : netDisbursed).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pawn Remarks / Notes</label>
              <IndicInput
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Borrower purpose or remarks / குறிப்பு"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* SECTION 6: DIGITAL SIGNATURE & PRE-DISBURSEMENT DOCUMENT CHECKLIST */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
          {/* Verification Document Checklist */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Verification Document Checklist
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                {Object.values(docChecklist).filter(Boolean).length} / 4 Verified
              </span>
            </div>

            <p className="text-[11px] text-slate-500">
              Confirm mandatory borrower KYC documents, ornament photograph, and signed receipt acknowledgement before disbursement.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { key: 'id_proof', label: 'ID Proof Verified (Aadhaar / PAN)', required: true },
                { key: 'address_proof', label: 'Address Proof Checked', required: true },
                { key: 'jewel_photo', label: 'Jewel / Item Photo Attached', required: false },
                { key: 'signed_receipt', label: 'Signed Pledge Receipt Captured', required: false }
              ].map((item) => (
                <label
                  key={item.key}
                  className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${docChecklist[item.key]
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(docChecklist[item.key])}
                    onChange={(e) =>
                      setDocChecklist((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked
                      }))
                    }
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  <span>
                    {item.label}
                    {item.required && <span className="text-red-500 ml-0.5">*</span>}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Interactive Mouse/Touch Digital Signature Pad */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <SignaturePad
              value={customerSignature}
              onChange={(sigDataUrl) => setCustomerSignature(sigDataUrl)}
              label="Borrower Digital Signature (Pledge Contract)"
              helperText="Sign using mouse, stylus, or touch — prints directly on Company & Customer copies"
              height={132}
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onCancel}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 sm:border-transparent"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || uploadingCustomerPhoto || uploadingJewelPhoto}
            className={`w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 disabled:opacity-60 font-black text-xs rounded-xl shadow-md transition-all hover:scale-[1.01] active:scale-98 ${isEditMode
                ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20'
                : renewingPledge
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-500/20'
                  : 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 shadow-amber-500/20'
              }`}
          >
            {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : renewingPledge ? <RotateCcw className="w-4 h-4" /> : <FileCheck className="w-4 h-4" />}
            <span>
              {isEditMode
                ? `Update Loan & Sync Accounts (${editingPledge.pledge_no})`
                : renewingPledge
                  ? `Complete Renewal & Re-Valuation (${renewingPledge.pledge_no})`
                  : 'Disburse Loan & Generate Barcode Packet'}
            </span>
          </button>
        </div>
      </form>

      {/* Live Camera Capture Modal */}
      {cameraModalTarget && (
        <CameraCaptureModal
          title={cameraModalTarget === 'customer' ? 'Capture Customer Photo' : 'Capture Jewel / Item Photo'}
          subtitle={
            cameraModalTarget === 'customer'
              ? 'Ensure borrower face is clearly lit for KYC record.'
              : 'Capture clear close-up of pledged ornaments and hallmark.'
          }
          initialFacingMode={cameraModalTarget === 'customer' ? 'user' : 'environment'}
          onCaptureFile={handleCameraCapturedFile}
          onClose={() => setCameraModalTarget(null)}
        />
      )}

      {/* Lightbox Image Preview */}
      {previewLightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={() => setPreviewLightboxUrl('')}
        >
          <div
            className="relative bg-white rounded-2xl p-2 max-w-2xl w-full shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewLightboxUrl('')}
              className="absolute top-3 right-3 bg-white/95 hover:bg-slate-100 text-slate-700 rounded-full p-1.5 shadow-md border border-slate-200"
              title="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewLightboxUrl}
              alt="Full preview"
              className="w-full max-h-[75vh] object-contain rounded-xl bg-slate-50"
            />
          </div>
        </div>
      )}

      {/* EMI Schedule & Amortization Breakdown Modal */}
      {showEmiScheduleModal && emiPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
          onClick={() => setShowEmiScheduleModal(false)}
        >
          <div
            className="relative bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-emerald-300 overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-gradient-to-r from-emerald-800 to-teal-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-700/60 rounded-lg">
                  <Calculator className="w-5 h-5 text-emerald-200" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold tracking-wide">
                    EMI Repayment Amortization Schedule
                  </h3>
                  <p className="text-[11px] text-emerald-200">
                    Scheme: {selectedScheme?.scheme_name} · Principal: ₹{(Number(sanctionedLoan) || 0).toLocaleString('en-IN')} · Rate: {selectedScheme?.interest_rate_monthly}%/mo · Tenure: {emiTenureMonths} Months
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEmiScheduleModal(false)}
                className="p-1 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-700/50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-emerald-50/70 border-b border-emerald-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs">
              <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                <span className="block text-[10px] text-slate-500 font-semibold uppercase">Monthly EMI</span>
                <span className="text-base font-black font-mono text-emerald-900">₹{estimatedMonthlyEmi.toLocaleString('en-IN')}</span>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                <span className="block text-[10px] text-slate-500 font-semibold uppercase">Principal Component</span>
                <span className="text-sm font-extrabold font-mono text-slate-800">₹{(Number(sanctionedLoan) || 0).toLocaleString('en-IN')}</span>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                <span className="block text-[10px] text-slate-500 font-semibold uppercase">Total Interest</span>
                <span className="text-sm font-extrabold font-mono text-amber-900">₹{emiPlan.total_interest.toLocaleString('en-IN')}</span>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                <span className="block text-[10px] text-slate-500 font-semibold uppercase">Total Repayable</span>
                <span className="text-sm font-black font-mono text-slate-900">₹{emiPlan.total_payable.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider text-[11px] sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="p-2 text-center w-12">#</th>
                    <th className="p-2">Due Date</th>
                    <th className="p-2 text-right">EMI Amount</th>
                    <th className="p-2 text-right">Principal Split</th>
                    <th className="p-2 text-right">Interest Split</th>
                    <th className="p-2 text-right">Closing Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {emiPlan.schedule.map((row) => (
                    <tr key={row.installment_no} className="hover:bg-emerald-50/40">
                      <td className="p-2 text-center font-bold text-slate-500">{row.installment_no}</td>
                      <td className="p-2 font-semibold text-slate-800 font-sans">{row.due_date}</td>
                      <td className="p-2 text-right font-extrabold text-emerald-900">₹{row.emi_amount.toLocaleString('en-IN')}</td>
                      <td className="p-2 text-right font-bold text-slate-700">₹{row.principal_component.toLocaleString('en-IN')}</td>
                      <td className="p-2 text-right font-bold text-amber-900">₹{row.interest_component.toLocaleString('en-IN')}</td>
                      <td className="p-2 text-right font-semibold text-slate-600">₹{row.closing_balance.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowEmiScheduleModal(false)}
                className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Close Schedule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
