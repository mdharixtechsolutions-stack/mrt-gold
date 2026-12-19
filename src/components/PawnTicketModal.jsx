import React, { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  X,
  Coins,
  Barcode,
  CheckCircle2,
  ShieldCheck,
  Calendar,
  Building2,
  FileText,
  User,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  AlertTriangle,
  Gavel,
  BellRing,
  Receipt,
  Gem,
  Lock,
  Image as ImageIcon,
  Eye,
  RefreshCw,
  Landmark,
  Globe,
  Scissors,
  QrCode,
  PackageOpen,
  Fingerprint,
  PhoneCall,
  Clock,
  Edit3,
  Ban,
  History,
  UserCheck,
  TrendingUp,
  Scale
} from 'lucide-react';
import AiCustomerReviewPanel from './AiCustomerReviewPanel.jsx';
import { api } from '../services/api.js';
import WhatsAppShareButton from './WhatsAppShareButton.jsx';
import { QrCodeCanvas, PacketBarcodeSvg } from './QrCodeCanvas.jsx';
import BillEditCancelModal from './BillEditCancelModal.jsx';
import { canDo } from '../utils/permissions.js';
import { exportReceiptToPDF } from '../utils/exportUtils.js';
import {
  buildPledgeReceiptMessage,
  buildRenewalReceiptMessage,
  buildRepaymentReceiptMessage,
  buildDueReminderMessage
} from '../utils/whatsappUtils.js';

const PLEDGE_PRINT_TRANSLATIONS = {
  en: {
    langName: 'English',
    ticketTitle: 'PLEDGE TICKET & GOLD APPRAISAL CONTRACT',
    companyCopy: 'COMPANY COPY (OFFICE & VAULT RECORD)',
    customerCopy: 'CUSTOMER COPY (BORROWER RECEIPT)',
    cutLine: 'CUT ALONG DOTTED LINE — DETACH CUSTOMER COPY',
    pledgeNo: 'Pledge / Packet No',
    pledgeDate: 'Pledge Date',
    dueDate: 'Due Date',
    vaultSafe: 'Safe Custody',
    borrower: 'Borrower Details',
    mobile: 'Mobile',
    aadhaar: 'Aadhaar',
    customerPhoto: 'Customer Photo',
    jewelPhoto: 'Jewel Photo',
    itemsTitle: 'Pledged Gold Ornaments',
    sno: 'S.No',
    itemDesc: 'Ornament Description',
    qty: 'Qty',
    grossWt: 'Gross (g)',
    stoneWt: 'Stone (g)',
    netWt: 'Net (g)',
    purity: 'Purity',
    totalWt: 'Total Certified Wt',
    loanPrincipal: 'Sanctioned Loan',
    interestRate: 'Interest Rate',
    charges: 'Doc & Appraisal Fee',
    netDisbursed: 'Net Cash Disbursed',
    scheme: 'Scheme',
    terms: 'Terms: Monthly interest must be paid regularly. Original receipt is mandatory for gold redemption. Unredeemed articles past due date are subject to statutory public auction under the Pawn Brokers Act.',
    borrowerSign: 'Borrower Signature',
    authorizedSign: 'Authorized Signatory — MRT GOLD',
    insuredCustody: 'Branch Insured Strongroom / Safe Custody'
  },
  ta: {
    langName: 'தமிழ் (Tamil)',
    ticketTitle: 'தங்க அடகு ரசீது & மதிப்பீட்டு ஒப்பந்தம்',
    companyCopy: 'நிறுவன நகல் (அலுவலக & பெட்டகப் பதிவு)',
    customerCopy: 'வாடிக்கையாளர் நகல் (அடகு வைப்பவர் ரசீது)',
    cutLine: 'புள்ளி கோட்டின் வழியே வெட்டவும் — வாடிக்கையாளர் நகல்',
    pledgeNo: 'அடகு எண்',
    pledgeDate: 'அடகு நாள்',
    dueDate: 'கெடு நாள்',
    vaultSafe: 'பாதுகாப்பு பெட்டகம்',
    borrower: 'அடகு வைப்பவர் விபரம்',
    mobile: 'கைபேசி',
    aadhaar: 'ஆதார்',
    customerPhoto: 'வாடிக்கையாளர் படம்',
    jewelPhoto: 'நகை படம்',
    itemsTitle: 'அடகு வைக்கப்பட்ட தங்க ஆபரணங்கள்',
    sno: 'எண்',
    itemDesc: 'ஆபரண விபரம்',
    qty: 'எண்ணிக்கை',
    grossWt: 'மொத்த எடை',
    stoneWt: 'கல் எடை',
    netWt: 'நிகர எடை',
    purity: 'தரம்',
    totalWt: 'மொத்த சான்றளிக்கப்பட்ட எடை',
    loanPrincipal: 'அனுமதிக்கப்பட்ட கடன்',
    interestRate: 'மாத வட்டி விகிதம்',
    charges: 'ஆவண & மதிப்பீட்டு கட்டணம்',
    netDisbursed: 'வழங்கப்பட்ட நிகர தொகை',
    scheme: 'திட்டம்',
    terms: 'விதிமுறைகள்: வட்டியை மாதம் தவறாமல் செலுத்த வேண்டும். நகை மீட்க அசல் ரசீது அவசியம். கெடு தேதிக்குள் மீட்காத நகைகள் சட்டப்படி பகிரங்க ஏலம் விடப்படும்.',
    borrowerSign: 'அடகு வைப்பவர் கையொப்பம்',
    authorizedSign: 'அங்கீகரிக்கப்பட்ட கையொப்பம் — MRT GOLD',
    insuredCustody: 'அங்கீகரிக்கப்பட்ட பாதுகாப்பு பெட்டகம் (100% காப்பீடு)'
  },
  hi: {
    langName: 'हिन्दी (Hindi)',
    ticketTitle: 'स्वर्ण गिरवी रसीद एवं मूल्यांकन अनुबंध',
    companyCopy: 'कंपनी प्रति (कार्यालय एवं वॉल्ट रिकॉर्ड)',
    customerCopy: 'ग्राहक प्रति (ऋणकर्ता रसीद)',
    cutLine: 'यहाँ से काटें — ग्राहक प्रति अलग करें',
    pledgeNo: 'गिरवी / पैकेट सं.',
    pledgeDate: 'गिरवी दिनांक',
    dueDate: 'देय दिनांक',
    vaultSafe: 'सुरक्षित तिजोरी',
    borrower: 'ग्राहक विवरण',
    mobile: 'मोबाइल',
    aadhaar: 'आधार',
    customerPhoto: 'ग्राहक फोटो',
    jewelPhoto: 'आभूषण फोटो',
    itemsTitle: 'गिरवी रखे गए स्वर्ण आभूषण',
    sno: 'क्र.',
    itemDesc: 'आभूषण विवरण',
    qty: 'संख्या',
    grossWt: 'कुल वजन',
    stoneWt: 'पत्थर',
    netWt: 'शुद्ध वजन',
    purity: 'शुद्धता',
    totalWt: 'कुल प्रमाणित वजन',
    loanPrincipal: 'स्वीकृत ऋण राशि',
    interestRate: 'ब्याज दर',
    charges: 'दस्तावेज़ एवं मूल्यांकन शुल्क',
    netDisbursed: 'शुद्ध वितरित राशि',
    scheme: 'योजना',
    terms: 'शर्तें: मासिक ब्याज नियमित रूप से जमा करना अनिवार्य है। आभूषण छुड़ाने हेतु मूल रसीद आवश्यक है। नियत तिथि के बाद भुगतान न होने पर कानूनी नीलामी की जाएगी।',
    borrowerSign: 'ग्राहक हस्ताक्षर',
    authorizedSign: 'अधिकृत हस्ताक्षर — MRT GOLD',
    insuredCustody: 'शाखा बीमित स्ट्रांगरूम / सुरक्षित तिजोरी'
  },
  te: {
    langName: 'తెలుగు (Telugu)',
    ticketTitle: 'బంగారు తాకట్టు రసీదు & మదింపు ఒప్పందం',
    companyCopy: 'కంపెనీ కాపీ (ఆఫీస్ & వాల్ట్ రికార్డ్)',
    customerCopy: 'కస్టమర్ కాపీ (రుణగ్రహీత రసీదు)',
    cutLine: 'ఇక్కడ కత్తిరించండి — కస్టమర్ కాపీ',
    pledgeNo: 'తాకట్టు సంఖ్య',
    pledgeDate: 'తేదీ',
    dueDate: 'గడువు తేదీ',
    vaultSafe: 'సురక్షిత లాకర్',
    borrower: 'రుణగ్రహీత వివరాలు',
    mobile: 'మొబైల్',
    aadhaar: 'ఆధార్',
    customerPhoto: 'కస్టమర్ ఫోటో',
    jewelPhoto: 'ఆభరణ ఫోటో',
    itemsTitle: 'తాకట్టు పెట్టిన బంగారు ఆభరణాలు',
    sno: 'సం.',
    itemDesc: 'ఆభరణ వివరాలు',
    qty: 'సంఖ్య',
    grossWt: 'మొత్తం బరువు',
    stoneWt: 'రాయి బరువు',
    netWt: 'నికర బరువు',
    purity: 'స్వచ్ఛత',
    totalWt: 'మొత్తం ధృవీకరించిన బరువు',
    loanPrincipal: 'మంజూరైన రుణం',
    interestRate: 'వడ్డీ రేటు',
    charges: 'డాక్యుమెంట్ రుసుము',
    netDisbursed: 'చెల్లించిన నికర నగదు',
    scheme: 'పథకం',
    terms: 'నిబంధనలు: నెలవారీ వడ్డీ క్రమం తప్పకుండా చెల్లించాలి. ఆభరణాల విడుదలకు అసలు రసీదు తప్పనిసరి. గడువు దాటినట్లయితే చట్టప్రకారం బహిరంగ వేలం వేయబడుతుంది.',
    borrowerSign: 'రుణగ్రహీత సంతకం',
    authorizedSign: 'అధికృత సంతకం — MRT GOLD',
    insuredCustody: 'బ్రాంచ్ బీమా స్ట్రాంగ్‌రూమ్ / సురక్షిత లాకర్'
  },
  kn: {
    langName: 'ಕನ್ನಡ (Kannada)',
    ticketTitle: 'ಚಿನ್ನದ ಅಡಮಾನ ರಸೀದಿ ಮತ್ತು ಮೌಲ್ಯಮಾಪನ ಒಪ್ಪಂದ',
    companyCopy: 'ಕಂಪನಿ ಪ್ರತಿ (ಕಚೇರಿ ಮತ್ತು ವಾಲ್ಟ್ ದಾಖಲೆ)',
    customerCopy: 'ಗ್ರಾಹಕ ಪ್ರತಿ (ಸಾಲಗಾರರ ರಸೀದಿ)',
    cutLine: 'ಇಲ್ಲಿ ಕತ್ತರಿಸಿ — ಗ್ರಾಹಕ ಪ್ರತಿ',
    pledgeNo: 'ಅಡಮಾನ ಸಂಖ್ಯೆ',
    pledgeDate: 'ದಿನಾಂಕ',
    dueDate: 'ಅಂತಿಮ ದಿನಾಂಕ',
    vaultSafe: 'ಸುರಕ್ಷಿತ ಲಾಕರ್',
    borrower: 'ಗ್ರಾಹಕರ ವಿವರಗಳು',
    mobile: 'ಮೊಬೈಲ್',
    aadhaar: 'ಆಧಾರ್',
    customerPhoto: 'ಗ್ರಾಹಕರ ಫೋಟೋ',
    jewelPhoto: 'ಆಭರಣ ಫೋಟೋ',
    itemsTitle: 'ಅಡಮಾನವಿಟ್ಟ ಚಿನ್ನದ ಆಭರಣಗಳು',
    sno: 'ಕ್ರ.',
    itemDesc: 'ಆಭರಣ ವಿವರ',
    qty: 'ಸಂಖ್ಯೆ',
    grossWt: 'ಒಟ್ಟು ತೂಕ',
    stoneWt: 'ಕಲ್ಲು ತೂಕ',
    netWt: 'ನಿವ್ವಳ ತೂಕ',
    purity: 'ಶುದ್ಧತೆ',
    totalWt: 'ಒಟ್ಟು ದೃಢೀಕೃತ ತೂಕ',
    loanPrincipal: 'ಮಂಜೂರಾದ ಸಾಲ',
    interestRate: 'ಬಡ್ಡಿ ದರ',
    charges: 'ದಾಖಲೆ ಶುಲ್ಕ',
    netDisbursed: 'ನಿವ್ವಳ ನಗದು ವಿತರಣೆ',
    scheme: 'ಯೋಜನೆ',
    terms: 'ಷರತ್ತುಗಳು: ಪ್ರತಿ ತಿಂಗಳು ಬಡ್ಡಿಯನ್ನು ನಿಯಮಿತವಾಗಿ ಪಾವತಿಸಬೇಕು. ಚಿನ್ನ ಬಿಡಿಸಿಕೊಳ್ಳಲು ಮೂಲ ರಸೀದಿ ಕಡ್ಡಾಯ. ಅವಧಿ ಮೀರಿದರೆ ಕಾನೂನುಬದ್ಧ ಹರಾಜು ನಡೆಸಲಾಗುವುದು.',
    borrowerSign: 'ಸಾಲಗಾರರ ಸಹಿ',
    authorizedSign: 'ಅಧಿಕೃತ ಸಹಿ — MRT GOLD',
    insuredCustody: 'ಶಾಖೆಯ ವಿಮೆ ಮಾಡಿದ ಸುರಕ್ಷಿತ ಲಾಕರ್'
  },
  ml: {
    langName: 'മലയാളം (Malayalam)',
    ticketTitle: 'സ്വർണ്ണ പണയ രസീത് & മൂല്യനിർണ്ണയ കരാർ',
    companyCopy: 'കമ്പനി കോപ്പി (ഓഫീസ് & വോൾട്ട് റെക്കോർഡ്)',
    customerCopy: 'കസ്റ്റമർ കോപ്പി (ഉപഭോക്തൃ രസീത്)',
    cutLine: 'ഇവിടെ മുറിക്കുക — കസ്റ്റമർ കോപ്പി',
    pledgeNo: 'പണയ നമ്പർ',
    pledgeDate: 'തീയതി',
    dueDate: 'കാലാവധി',
    vaultSafe: 'സുരക്ഷിത ലോക്കർ',
    borrower: 'ഉപഭോക്തൃ വിവരങ്ങൾ',
    mobile: 'മൊബൈൽ',
    aadhaar: 'ആധാർ',
    customerPhoto: 'ഉപഭോക്തൃ ഫോട്ടോ',
    jewelPhoto: 'ആഭരണ ഫോട്ടോ',
    itemsTitle: 'പണയം വെച്ച സ്വർണ്ണാഭരണങ്ങൾ',
    sno: 'ന.',
    itemDesc: 'ആഭരണ വിവരണം',
    qty: 'എണ്ണം',
    grossWt: 'ആകെ തൂക്കം',
    stoneWt: 'കല്ല് തൂക്കം',
    netWt: 'അറ്റ തൂക്കം',
    purity: 'ശുദ്ധത',
    totalWt: 'ആകെ സാക്ഷ്യപ്പെടുത്തിയ തൂക്കം',
    loanPrincipal: 'അനുവദിച്ച വായ്പ',
    interestRate: 'പലിശ നിരക്ക്',
    charges: 'രേഖാ ഫീസ്',
    netDisbursed: 'നൽകിയ ആകെ തുക',
    scheme: 'പദ്ധതി',
    terms: 'വ്യവസ്ഥകൾ: പ്രതിമാസ പലിശ കൃത്യമായി അടയ്ക്കണം. ആഭരണങ്ങൾ തിരികെ ലഭിക്കാൻ അസൽ രസീത് നിർബന്ധമാണ്. കാലാവധി കഴിഞ്ഞാൽ നിയമപ്രകാരം ലേലം നടത്തുന്നതാണ്.',
    borrowerSign: 'ഉപഭോക്താവിന്റെ ഒപ്പ്',
    authorizedSign: 'അംഗീകൃത ഒപ്പ് — MRT GOLD',
    insuredCustody: 'ബ്രാഞ്ച് ഇൻഷുർ ചെയ്ത സുരക്ഷിത സ്ട്രോങ്ങ് റൂം'
  }
};

function formatCurrency(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

function getTodayIso() {
  return new Date().toISOString().split('T')[0];
}

function addDaysIso(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export default function PawnTicketModal({
  pledge,
  allPledges = [],
  initialMode = 'overview',
  customers = [],
  repayments = [],
  repledges = [],
  companyProfile = {},
  authUser = null,
  goldRates = null,
  printDesign = null,
  onClose,
  onOpenRepay,
  onOpenTopUp = null,
  onOpenMarginCall = null,
  onEditPledge = null,
  onRefreshData = null,
  onOpenPartRelease = null,
  onOpenQrStatus = null,
  onOpenVoiceCall = null,
  voiceCallLogs = []
}) {
  const [activeMode, setActiveMode] = useState(initialMode || 'overview'); // 'overview' | 'pledge_print' | 'bill_receipt' | 'interest_notice' | 'auction_notice'
  const [selectedReceiptId, setSelectedReceiptId] = useState(null);
  const [billReceiptPrinterType, setBillReceiptPrinterType] = useState(() => {
    return companyProfile?.receipt_printer_type === 'thermal_80mm' || companyProfile?.receipt_printer_type === 'thermal_3inch'
      ? 'thermal_80mm'
      : 'laser_a4';
  });

  useEffect(() => {
    setActiveMode(initialMode || 'overview');
  }, [initialMode, pledge?.id]);

  // Isolate modal print document from underlying register tables + Escape key to close
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.body.setAttribute('data-modal-print-open', 'true');
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && typeof onClose === 'function') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.removeAttribute('data-modal-print-open');
    };
  }, [onClose]);

  useEffect(() => {
    if (companyProfile?.receipt_printer_type) {
      setBillReceiptPrinterType(
        companyProfile.receipt_printer_type === 'thermal_80mm' || companyProfile.receipt_printer_type === 'thermal_3inch'
          ? 'thermal_80mm'
          : 'laser_a4'
      );
    }
  }, [companyProfile?.receipt_printer_type]);

  const [freshPledge, setFreshPledge] = useState(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [printLang, setPrintLang] = useState('en');
  const [googleTranslateReady, setGoogleTranslateReady] = useState(false);
  const [activeReceiptModal, setActiveReceiptModal] = useState(null); // { bill, mode: 'edit' | 'cancel' | 'audit' }
  const [receiptFeedback, setReceiptFeedback] = useState('');

  const DEFAULT_PRINT_DESIGN = {
    header_title: 'PLEDGE TICKET & GOLD APPRAISAL CONTRACT',
    sub_title: 'Authorized Pawn Brokers & Gold Loan Bankers',
    print_layout: 'dual_copy',
    paper_size: 'a4',
    show_company_logo: true,
    show_branch_details: true,
    show_license_gst: true,
    show_loan_date: true,
    show_due_date: true,
    show_doc_appraisal_fees: true,
    show_interest_method: true,
    show_emi_breakdown: true,
    show_damage_condition: true,
    show_scale_badge: true,
    show_customer_photo: true,
    show_jewel_photo: true,
    show_customer_signature: true,
    show_authorized_signature: true,
    show_qr_code: true,
    show_barcode: true,
    show_terms: true,
    terms_text: '1. The borrower affirms unencumbered legal ownership of all pledged jewellery. 2. Interest and repayment shall be settled according to the selected scheme and terms. 3. Overdue notices will be served after the statutory grace period before any public auction procedure.'
  };

  const [ticketPrintDesign, setTicketPrintDesign] = useState(() => ({
    ...DEFAULT_PRINT_DESIGN,
    ...(companyProfile?.pledge_print_design || {}),
    ...(printDesign || {})
  }));

  useEffect(() => {
    if (printDesign && Object.keys(printDesign).length > 0) {
      setTicketPrintDesign((prev) => ({ ...DEFAULT_PRINT_DESIGN, ...prev, ...printDesign }));
    } else if (companyProfile?.pledge_print_design && Object.keys(companyProfile.pledge_print_design).length > 0) {
      setTicketPrintDesign((prev) => ({ ...DEFAULT_PRINT_DESIGN, ...prev, ...companyProfile.pledge_print_design }));
    } else {
      api.getSettings().then((res) => {
        if (res?.pledge_print_design) {
          setTicketPrintDesign((prev) => ({ ...DEFAULT_PRINT_DESIGN, ...prev, ...res.pledge_print_design }));
        }
      }).catch(() => { });
    }
  }, [printDesign, companyProfile]);

  const canEditLoan = canDo(authUser, 'pledge', 'edit');
  const canEditReceipt = canDo(authUser, ['pledge', 'bill_reports'], 'edit');
  const canCancelReceipt = canDo(authUser, ['pledge', 'bill_reports'], 'delete');

  // Mount live Google Translate Element when Pledge Print tab is active
  useEffect(() => {
    if (activeMode !== 'pledge_print') return;

    const initWidget = () => {
      const container = document.getElementById('MRT Gold-google-translate');
      if (!container) return;
      if (window.google?.translate?.TranslateElement) {
        container.innerHTML = '';
        try {
          new window.google.translate.TranslateElement(
            {
              pageLanguage: 'en',
              includedLanguages: 'en,ta,hi,te,kn,ml,mr,gu,bn',
              layout: window.google.translate.TranslateElement.InlineLayout?.SIMPLE || 0,
              autoDisplay: false
            },
            'MRT Gold-google-translate'
          );
          setGoogleTranslateReady(true);
        } catch {
          // Fallback native translation switcher remains active
        }
      }
    };

    window.MRT GoldGoogleTranslateInit = initWidget;

    if (window.google?.translate?.TranslateElement) {
      initWidget();
    } else {
      const existingScript = document.getElementById('MRT Gold-google-translate-script');
      if (!existingScript) {
        const script = document.createElement('script');
        script.id = 'MRT Gold-google-translate-script';
        script.src = 'https://translate.google.com/translate_a/element.js?cb=MRT GoldGoogleTranslateInit';
        script.async = true;
        script.onerror = () => {
          setGoogleTranslateReady(false);
        };
        document.body.appendChild(script);
      }
    }

    return () => {
      const container = document.getElementById('MRT Gold-google-translate');
      if (container) {
        container.innerHTML = '';
      }
    };
  }, [activeMode]);

  const handleLanguageSwitch = (langCode) => {
    setPrintLang(langCode);
    // Also drive Google Translate combo box when available so dynamic customer/item text translates too
    try {
      const gtSelect = document.querySelector('#MRT Gold-google-translate select.goog-te-combo') ||
        document.querySelector('select.goog-te-combo');
      if (gtSelect) {
        gtSelect.value = langCode;
        gtSelect.dispatchEvent(new Event('change'));
      }
    } catch {
      // Native dictionary translation already applied
    }
  };

  // Editable notice metadata for Interest Notice & Auction Notice
  const [interestNoticeDate, setInterestNoticeDate] = useState(getTodayIso());
  const [interestDeadlineDate, setInterestDeadlineDate] = useState(addDaysIso(7));
  const [interestNoticeRemarks, setInterestNoticeRemarks] = useState(
    'Kindly remit accrued interest immediately to avoid penal charges and keep your gold pledge account in good standing.'
  );

  const [auctionNoticeDate, setAuctionNoticeDate] = useState(getTodayIso());
  const [auctionScheduledDate, setAuctionScheduledDate] = useState(addDaysIso(15));
  const [auctionScheduledTime, setAuctionScheduledTime] = useState('11:00 AM');
  const [auctionVenue, setAuctionVenue] = useState(
    'MRT Gold Head Office Auction Hall, No. 45, Bazaar Road, T. Nagar, Chennai - 600017'
  );
  const [auctionNoticeCharges, setAuctionNoticeCharges] = useState(500);

  // Load fresh backend record when pledge changes (never reset initialMode!)
  useEffect(() => {
    if (!pledge?.id) return;
    setFreshPledge(null);

    let cancelled = false;
    setIsLoadingDetails(true);
    api
      .getPledgeById(pledge.id)
      .then((data) => {
        if (!cancelled && data) {
          setFreshPledge(data);
        }
      })
      .catch(() => {
        // Fallback smoothly to prop data
      })
      .finally(() => {
        if (!cancelled) setIsLoadingDetails(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pledge?.id]);

  // Merge fresh backend pledge with prop pledge + linked customer + repayments + repledge status
  const loan = useMemo(() => {
    if (!pledge) return null;
    const base = freshPledge ? { ...pledge, ...freshPledge } : { ...pledge };

    const matchedCustomer =
      base.customer ||
      customers.find(
        (c) =>
          Number(c.id) === Number(base.customer_id) ||
          (base.customer_code && c.customer_code === base.customer_code) ||
          (base.customer_name && c.full_name === base.customer_name)
      ) ||
      null;

    const customerPhoto =
      base.customer_photo_url ||
      base.customer_photo ||
      matchedCustomer?.photo_url ||
      '';

    const customerThumb =
      base.customer_thumb_url ||
      base.thumb_url ||
      matchedCustomer?.thumb_url ||
      '';

    const jewelPhotos = Array.from(
      new Set(
        [
          ...(Array.isArray(base.jewel_photos) ? base.jewel_photos : []),
          base.jewel_photo_url
        ].filter(Boolean)
      )
    );

    const matchedRepledge =
      base.repledge_info ||
      repledges.find(
        (r) =>
          Number(r.pledge_id) === Number(base.id) ||
          (base.pledge_no && r.pledge_no === base.pledge_no)
      ) ||
      null;

    const globalMatched = repayments.filter(
      (r) =>
        Number(r.pledge_id) === Number(base.id) ||
        (base.pledge_no && r.pledge_no === base.pledge_no)
    );
    const repMap = new Map();
    if (Array.isArray(base.repayments)) {
      base.repayments.forEach((r) => {
        const k = r.id || r.receipt_no;
        if (k) repMap.set(k, r);
      });
    }
    globalMatched.forEach((r) => {
      const k = r.id || r.receipt_no;
      if (k) repMap.set(k, r);
    });
    const matchedRepayments = Array.from(repMap.values());

    const sortedRepayments = [...matchedRepayments].sort((a, b) => {
      const da = new Date(a.payment_date || a.created_at || 0).getTime();
      const db = new Date(b.payment_date || b.created_at || 0).getTime();
      return db - da;
    });

    const principalBalance = Number(
      base.current_principal_balance ?? base.loan_amount ?? 0
    );
    const monthlyRate = Number(base.interest_rate_monthly || 1.5);
    const accruedInterest =
      base.status === 'closed'
        ? 0
        : Number(
          base.accrued_interest ??
          Math.round(principalBalance * (monthlyRate / 100))
        );

    return {
      ...base,
      matchedCustomer,
      customerCode: base.customer_code || matchedCustomer?.customer_code || 'N/A',
      customerName: base.customer_name || matchedCustomer?.full_name || 'Unknown Borrower',
      customerRelative:
        base.customer_relative ||
        (matchedCustomer?.relative_name
          ? `${matchedCustomer.relative_relation || 'S/O'} ${matchedCustomer.relative_name}`
          : ''),
      customerPhone: base.customer_phone || matchedCustomer?.phone || 'N/A',
      customerSecondaryPhone:
        base.customer_secondary_phone || matchedCustomer?.secondary_phone || '',
      customerEmail: base.customer_email || matchedCustomer?.email || '',
      customerAadhaar:
        base.customer_aadhaar || matchedCustomer?.aadhaar_number || 'Verified',
      customerPan: base.customer_pan || matchedCustomer?.pan_number || 'Not Provided',
      customerAddress:
        base.customer_address ||
        matchedCustomer?.address ||
        base.customer_city ||
        'Chennai, Tamil Nadu',
      customerCity: base.customer_city || matchedCustomer?.city || 'Chennai',
      customerState: base.customer_state || matchedCustomer?.state || 'Tamil Nadu',
      customerPincode: base.customer_pincode || matchedCustomer?.pincode || '',
      customerKycStatus:
        base.customer_kyc_status || matchedCustomer?.kyc_status || 'verified',
      customerPhoto,
      customerThumb,
      jewelPhotos,
      repledgeInfo: matchedRepledge,
      repaymentsHistory: sortedRepayments,
      principalBalance,
      accruedInterest,
      totalPayable: principalBalance + accruedInterest
    };
  }, [pledge, freshPledge, customers, repayments, repledges]);

  if (!loan) return null;

  const isClosed = loan.status === 'closed';
  const isRepledged = loan.status === 'repledged';
  const isOverdue = !isClosed && loan.due_date && new Date(loan.due_date) < new Date();

  // Resolve selected Multi-Company details for receipts, notices & cut-out pocket slip
  const effectiveCompany = loan.company_info?.company_name
    ? { ...companyProfile, ...loan.company_info }
    : companyProfile || {};
  const effectiveCompanyName =
    effectiveCompany.company_name || loan.company_name || 'MRT GOLD GOLD FINANCE & BANKERS';
  const effectiveCompanyRegn =
    effectiveCompany.license_no || effectiveCompany.gst_no || 'PB/CHN/2026/891';
  const effectiveCompanyAddress =
    effectiveCompany.address || 'No. 45, Bazaar Road, T. Nagar, Chennai - 600017';
  const effectiveCompanyPhone =
    effectiveCompany.phone || '+91 44 2434 5678';

  const loanVoiceCalls = useMemo(() => {
    const cleanPhone = String(loan.customerPhone || '').replace(/\D/g, '');
    return (Array.isArray(voiceCallLogs) ? voiceCallLogs : []).filter(
      (log) =>
        (log.pledge_id && Number(log.pledge_id) === Number(loan.id)) ||
        (log.pledge_no && loan.pledge_no && log.pledge_no === loan.pledge_no) ||
        (log.customer_id && loan.customer_id && Number(log.customer_id) === Number(loan.customer_id)) ||
        (cleanPhone && String(log.mobile_number || '').replace(/\D/g, '') === cleanPhone)
    );
  }, [voiceCallLogs, loan.id, loan.pledge_no, loan.customer_id, loan.customerPhone]);

  const buildVoiceCallPayload = () => ({
    customer_id: loan.customer_id || loan.matchedCustomer?.id || null,
    customer_code: loan.customerCode,
    customer_name: loan.customerName,
    mobile_number: loan.customerPhone,
    pledge_id: loan.id,
    pledge_no: loan.pledge_no,
    company_id: loan.company_id || effectiveCompany.id || 1,
    company_name: effectiveCompanyName,
    due_amount: loan.totalPayable,
    due_date: loan.due_date,
    defaultReminderType: isOverdue ? 'overdue_alert' : 'interest_due'
  });

  const paymentTotals = loan.repaymentsHistory.reduce(
    (acc, r) => {
      if (r.bill_status === 'cancelled') return acc;
      return {
        principal: acc.principal + Number(r.principal_paid || 0),
        interest: acc.interest + Number(r.interest_paid || 0),
        total: acc.total + Number(r.total_paid || 0)
      };
    },
    { principal: 0, interest: 0, total: 0 }
  );

  const buildRepaymentBillPayload = (rep, idx) => ({
    source_type: 'repayment',
    source_id: rep.id,
    bill_no: rep.receipt_no || `RCP-${rep.id || idx + 1}`,
    pledge_no: loan.pledge_no,
    customer_name: loan.customerName,
    customer_code: loan.customerCode,
    bill_date: rep.payment_date || '',
    bill_type_label: rep.payment_type || 'Payment Receipt',
    principal_amount: Number(rep.principal_paid || 0),
    interest_amount: Number(rep.interest_paid || 0),
    penalty_amount: Number(rep.penalty_paid || 0),
    discount_amount: Number(rep.discount_amount || 0),
    total_amount: Number(rep.total_paid || 0),
    payment_mode: rep.payment_mode || 'cash',
    transaction_ref: rep.transaction_ref || '',
    remarks: rep.remarks || '',
    bill_status: rep.bill_status || 'active',
    audit_trail: Array.isArray(rep.audit_trail) ? rep.audit_trail : (Array.isArray(rep.audit_logs) ? rep.audit_logs : [])
  });

  const handleReceiptActionSuccess = async (message) => {
    setReceiptFeedback(message || 'Payment receipt updated and synced across accounts & reports.');
    try {
      if (pledge?.id) {
        const refreshed = await api.getPledgeById(pledge.id);
        if (refreshed) setFreshPledge(refreshed);
      }
    } catch {
      // ignore fallback refresh error
    }
    if (typeof onRefreshData === 'function') {
      await onRefreshData();
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSwitchAndPrint = (mode) => {
    setActiveMode(mode);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const activeBillReceipt = useMemo(() => {
    if (!loan?.repaymentsHistory || loan.repaymentsHistory.length === 0) return null;
    if (selectedReceiptId) {
      const found = loan.repaymentsHistory.find((r) => String(r.id) === String(selectedReceiptId) || r.receipt_no === selectedReceiptId);
      if (found) return found;
    }
    return loan.repaymentsHistory[0];
  }, [loan?.repaymentsHistory, selectedReceiptId]);

  const auctionTotalPayable = loan.totalPayable + (Number(auctionNoticeCharges) || 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 bg-slate-900/45 backdrop-blur-xs overflow-y-auto animate-in fade-in print:static print:inset-auto print:overflow-visible print:p-0 print:bg-white"
      onClick={(e) => {
        if (e.target === e.currentTarget && typeof onClose === 'function') {
          onClose();
        }
      }}
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden my-2 sm:my-6 flex flex-col max-h-[94vh] print:max-h-none print:h-auto print:overflow-visible print:max-w-none print:w-full print:rounded-none print:shadow-none print:border-none print:my-0">
        {/* Top Modal Header & Action Switcher (Hidden on Print) */}
        <div className="print:hidden bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3.5 space-y-2.5 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center border border-amber-200 shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 truncate">
                    {loan.pledge_no} &mdash; {loan.customerName}
                  </h3>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                    {loan.customerCode}
                  </span>
                  {isClosed ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                      Settled &amp; Closed
                    </span>
                  ) : isRepledged ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                      Bank Repledged
                    </span>
                  ) : isOverdue ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                      Overdue Account
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Active in Vault
                    </span>
                  )}
                  {isLoadingDetails && (
                    <RefreshCw className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                  )}
                </div>
                <p className="text-[11px] text-slate-500 font-mono truncate">
                  Packet Barcode: {loan.packet_barcode || loan.pledge_no} &bull; Disbursed: {loan.disbursement_date} &bull; Due: {loan.due_date}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 hover:border-rose-300 shadow-2xs text-xs font-bold shrink-0 transition-colors cursor-pointer"
              title="Close view (Esc)"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
              {canEditLoan && onEditPledge && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditPledge(loan);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  title="Open Full Loan Edit Screen"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edit Loan</span>
                </button>
              )}

              {onOpenVoiceCall && (
                <button
                  type="button"
                  onClick={() => onOpenVoiceCall(buildVoiceCallPayload())}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  title="Direct Click-to-Call or Automated Voice Reminder"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Voice Call</span>
                </button>
              )}

              {!isClosed && onOpenRepay && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRepay(loan);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Collect Payment</span>
                  <span className="sm:hidden">Pay</span>
                </button>
              )}

              {!isClosed && onOpenTopUp && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenTopUp(loan);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Loan Top-Up</span>
                  <span className="sm:hidden">Top-Up</span>
                </button>
              )}

              {!isClosed && onOpenMarginCall && (loan.is_ltv_breach || ((loan.live_ltv_percent || 0) > (goldRates?.safeLtvThreshold || 75))) && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMarginCall(loan);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Margin Adjust</span>
                  <span className="sm:hidden">Margin</span>
                </button>
              )}

              {activeMode === 'pledge_print' && (
                <button
                  type="button"
                  onClick={handlePrint}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-2xs transition-all cursor-pointer"
                  title="Print Dedicated Pledge Ticket (Pledge Print Only)"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Pledge Ticket</span>
                </button>
              )}

              {(activeMode === 'interest_notice' || activeMode === 'auction_notice') && (
                <button
                  type="button"
                  onClick={handlePrint}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-2xs transition-all cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>
                    {activeMode === 'interest_notice'
                      ? 'Print Interest Notice'
                      : 'Print Auction Notice'}
                  </span>
                </button>
              )}
            </div>

          {/* View Mode / Notice Action Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              { id: 'overview', label: 'Full Loan View', icon: Eye },
              { id: 'pledge_print', label: 'Pledge Print', icon: Printer },
              { id: 'bill_receipt', label: 'Bill Receipt', icon: Receipt },
              { id: 'interest_notice', label: 'Interest Notice', icon: BellRing },
              { id: 'auction_notice', label: 'Auction Notice', icon: Gavel }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveMode(tab.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all border ${isActive
                      ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-amber-400' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="overflow-y-auto flex-1 bg-white print:overflow-visible print:flex-none">
          {/* ================================================================= */}
          {/* MODE 1: COMPREHENSIVE LOAN CUSTOMER FULL VIEW                     */}
          {/* ================================================================= */}
          {activeMode === 'overview' && (
            <div className="p-4 sm:p-6 space-y-6">
              {/* Customer Communication & Instant Actions */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Customer Communication &amp; Instant Actions
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Send official WhatsApp receipts, due/overdue reminders, or open live customer portal QR.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <WhatsAppShareButton
                    phone={loan.customerPhone}
                    label={Number(loan.renewal_count || 0) > 0 ? 'WhatsApp Renewal Receipt' : 'WhatsApp Receipt'}
                    title={`WhatsApp ${Number(loan.renewal_count || 0) > 0 ? 'Renewal' : 'Pledge'} Receipt (${loan.pledge_no})`}
                    message={
                      Number(loan.renewal_count || 0) > 0
                        ? buildRenewalReceiptMessage(loan, effectiveCompany)
                        : buildPledgeReceiptMessage(loan, effectiveCompany)
                    }
                    variant="emerald"
                  />
                  {!isClosed && (
                    <WhatsAppShareButton
                      phone={loan.customerPhone}
                      label={isOverdue ? 'WhatsApp Overdue Reminder' : 'WhatsApp Due Reminder'}
                      title={`WhatsApp Reminder (${loan.pledge_no})`}
                      message={buildDueReminderMessage(loan, effectiveCompany, isOverdue ? 'overdue' : 'due')}
                      variant="outline"
                    />
                  )}
                  {onOpenQrStatus && (
                    <button
                      type="button"
                      onClick={() => onOpenQrStatus(loan.pledge_no)}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Customer QR Status</span>
                    </button>
                  )}
                  {!isClosed && onOpenPartRelease && (Array.isArray(loan.items) ? loan.items.filter((it) => it.status !== 'released').length : 0) >= 2 && (
                    <button
                      type="button"
                      onClick={() => onOpenPartRelease(loan)}
                      className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                    >
                      <PackageOpen className="w-3.5 h-3.5" />
                      <span>Part-Release Jewels</span>
                    </button>
                  )}
                </div>
              </div>

              {/* EMI Schedule Summary Strip (when Loan Repayment Type is EMI) */}
              {loan.loan_repayment_type === 'emi' && Array.isArray(loan.emi_schedule) && loan.emi_schedule.length > 0 && (
                <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-950">
                      EMI Amortization Schedule · {formatCurrency(loan.emi_amount)}/mo ({loan.emi_tenure_months} Months)
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-800">
                      Paid: {loan.emi_schedule.filter((r) => r.status === 'paid').length} / {loan.emi_schedule.length} · Mode: {String(loan.payment_mode || 'cash').toUpperCase()}
                    </span>
                  </div>
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-emerald-200 bg-white">
                    <table className="w-full text-[11px] font-mono">
                      <thead className="bg-emerald-50 text-emerald-900 sticky top-0">
                        <tr>
                          <th className="py-1.5 px-2.5 text-left">EMI #</th>
                          <th className="py-1.5 px-2.5 text-left">Due Date</th>
                          <th className="py-1.5 px-2.5 text-right">EMI</th>
                          <th className="py-1.5 px-2.5 text-right">Principal</th>
                          <th className="py-1.5 px-2.5 text-right">Interest</th>
                          <th className="py-1.5 px-2.5 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {loan.emi_schedule.map((row) => (
                          <tr key={row.installment_no}>
                            <td className="py-1.5 px-2.5 font-bold">#{row.installment_no}</td>
                            <td className="py-1.5 px-2.5">{row.due_date}</td>
                            <td className="py-1.5 px-2.5 text-right font-bold">{formatCurrency(row.emi_amount)}</td>
                            <td className="py-1.5 px-2.5 text-right text-emerald-700">{formatCurrency(row.principal_component)}</td>
                            <td className="py-1.5 px-2.5 text-right text-amber-800">{formatCurrency(row.interest_component)}</td>
                            <td className="py-1.5 px-2.5 text-center">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${row.status === 'paid'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-50 text-amber-800'
                                }`}>
                                {row.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Financial KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Sanctioned Principal
                  </span>
                  <span className="text-lg font-black font-mono text-slate-900 block mt-0.5">
                    {formatCurrency(loan.loan_amount)}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    LTV: {loan.ltv_percent || 75}% &bull; Rate: {loan.interest_rate_monthly}%/mo
                  </span>
                </div>

                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900 block">
                    Current Principal Balance
                  </span>
                  <span className="text-lg font-black font-mono text-amber-950 block mt-0.5">
                    {formatCurrency(loan.principalBalance)}
                  </span>
                  <span className="text-[11px] text-amber-800 font-medium">
                    Net Gold: {Number(loan.net_weight || 0).toFixed(3)}g ({loan.purity_karat || '22K'})
                  </span>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Accrued Interest Due
                  </span>
                  <span className={`text-lg font-black font-mono block mt-0.5 ${loan.accruedInterest > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {formatCurrency(loan.accruedInterest)}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Scheme: {loan.scheme_name || 'Standard Monthly'}
                  </span>
                </div>

                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-900 block">
                    Total Outstanding Today
                  </span>
                  <span className="text-lg font-black font-mono text-emerald-900 block mt-0.5">
                    {formatCurrency(loan.totalPayable)}
                  </span>
                  <span className="text-[11px] text-emerald-700 font-semibold">
                    Collected so far: {formatCurrency(paymentTotals.total)}
                  </span>
                </div>
              </div>

              {/* AI Customer Review Panel (Advisory) */}
              <AiCustomerReviewPanel
                customer={
                  loan.matchedCustomer || {
                    id: loan.customer_id,
                    full_name: loan.customerName,
                    kyc_status: loan.customerKycStatus
                  }
                }
                pledges={allPledges.length > 0 ? allPledges : [loan]}
                repayments={repayments}
                compact
              />

              {/* Complete Customer Details + Loan & Vault Details */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Complete Customer Details Card */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                      <User className="w-4 h-4 text-amber-600" />
                      Customer Details &amp; e-KYC
                    </h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      {loan.customerKycStatus === 'verified' ? 'KYC Verified' : loan.customerKycStatus}
                    </span>
                  </div>

                  {/* Customer Photo + Identity Header */}
                  <div className="flex items-start gap-4">
                    <div className="shrink-0">
                      {loan.customerPhoto ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxImage({
                              url: loan.customerPhoto,
                              caption: `${loan.customerName} (${loan.customerCode}) — Customer Photo`
                            })
                          }
                          className="group relative block w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-amber-300 shadow-xs"
                          title="Click to enlarge customer photo"
                        >
                          <img
                            src={loan.customerPhoto}
                            alt={loan.customerName}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        </button>
                      ) : (
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-amber-100 border-2 border-amber-200 text-amber-900 font-black text-2xl flex items-center justify-center">
                          {loan.customerName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="block text-center text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-1">
                        Customer Photo
                      </span>
                    </div>

                    {/* Customer Thumb KYC Box (Always visible in Full Loan View) */}
                    <div className="shrink-0">
                      {loan.customerThumb ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxImage({
                              url: loan.customerThumb,
                              caption: `${loan.customerName} (${loan.customerCode}) — Customer Thumb`
                            })
                          }
                          className="group relative block w-16 h-20 sm:w-20 sm:h-24 rounded-2xl overflow-hidden border-2 border-slate-300 bg-white shadow-xs p-1 cursor-pointer"
                          title="Click to enlarge customer thumb"
                        >
                          <img
                            src={loan.customerThumb}
                            alt="Customer Thumb"
                            className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                          />
                        </button>
                      ) : (
                        <div className="w-16 h-20 sm:w-20 sm:h-24 rounded-2xl bg-slate-50 border-2 border-dashed border-slate-300 text-slate-400 flex flex-col items-center justify-center p-1 text-center">
                          <Fingerprint className="w-5 h-5 mb-1 text-slate-300" />
                          <span className="text-[9px] font-bold leading-tight">No Thumb</span>
                        </div>
                      )}
                      <span className="block text-center text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-1">
                        Thumb KYC
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <span className="inline-block text-[11px] font-mono font-black text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                        {loan.customerCode}
                      </span>
                      <p className="text-base font-extrabold text-slate-950 leading-tight">
                        {loan.customerName}
                      </p>
                      {loan.customerRelative && (
                        <p className="text-xs text-slate-600 font-medium">
                          {loan.customerRelative}
                        </p>
                      )}
                      <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 font-mono">
                        <span className="flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-amber-600" />
                          {loan.customerPhone}
                        </span>
                        {loan.customerSecondaryPhone && (
                          <span className="text-slate-500">Alt: {loan.customerSecondaryPhone}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Structured KYC Metadata */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Aadhaar Number</span>
                      <span className="font-mono font-bold text-slate-900">{loan.customerAadhaar}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">PAN Card</span>
                      <span className="font-mono font-bold text-slate-900">{loan.customerPan}</span>
                    </div>
                    {loan.customerEmail && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 flex items-center gap-1">
                          <Mail className="w-3 h-3" /> Email
                        </span>
                        <span className="font-medium text-slate-800 truncate">{loan.customerEmail}</span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-slate-200">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1 mb-1">
                        <MapPin className="w-3 h-3 text-amber-600" /> Permanent Address
                      </span>
                      <p className="text-slate-700 leading-relaxed">
                        {loan.customerAddress}
                        {loan.customerCity && !loan.customerAddress.includes(loan.customerCity)
                          ? `, ${loan.customerCity}`
                          : ''}
                        {loan.customerState && !loan.customerAddress.includes(loan.customerState)
                          ? `, ${loan.customerState}`
                          : ''}
                        {loan.customerPincode ? ` - ${loan.customerPincode}` : ''}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Complete Loan & Internal Vault / Repledge Status Card */}
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                      <Coins className="w-4 h-4 text-amber-600" />
                      Loan Terms &amp; Collateral Valuation
                    </h4>
                    <span className="text-[11px] font-mono text-slate-500">
                      Barcode: <strong className="text-slate-800">{loan.packet_barcode || loan.pledge_no}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3 space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Pledge / Packet ID:</span>
                        <span className="font-mono font-bold text-amber-900">{loan.pledge_no}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Loan / Sanction Date:</span>
                        <span className="font-mono font-semibold text-slate-900">{loan.loan_date || loan.disbursement_date}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Maturity / Due Date:</span>
                        <span className={`font-mono font-bold ${isOverdue ? 'text-red-600' : 'text-slate-900'}`}>
                          {loan.due_date}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Interest Method:</span>
                        <span className={`px-2 py-0.5 rounded text-[10.5px] font-bold border ${loan.interest_method === 'pre'
                            ? 'bg-indigo-50 text-indigo-900 border-indigo-200'
                            : 'bg-slate-100 text-slate-800 border-slate-200'
                          }`}>
                          {loan.interest_method === 'pre' ? 'PRE (Upfront Deducted)' : 'POST (Arrears)'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Interest Scheme:</span>
                        <span className="font-semibold text-slate-900 text-right">{loan.scheme_name || 'Standard Monthly'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Interest Rate:</span>
                        <span className="font-mono font-bold text-amber-900">
                          {loan.interest_rate_monthly}%/mo ({loan.scheme_annual_rate || Number(loan.interest_rate_monthly || 1.5) * 12}% p.a.)
                        </span>
                      </div>
                      {(Number(loan.doc_charges || loan.doc_fee || 0) > 0 || Number(loan.appraisal_fee || 0) > 0) && (
                        <div className="flex justify-between text-[11px] text-slate-600 border-t border-slate-200/80 pt-1">
                          <span>Doc &amp; Appraisal Fees:</span>
                          <span className="font-mono text-slate-900 font-semibold">
                            Doc: {formatCurrency(loan.doc_charges || loan.doc_fee || 0)} | Appr: {formatCurrency(loan.appraisal_fee || 0)}
                          </span>
                        </div>
                      )}
                      {loan.repayment_type === 'emi' && (
                        <div className="flex justify-between items-center text-[11px] text-emerald-900 font-bold bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                          <span>EMI Plan ({loan.tenure_months || 6} mos):</span>
                          <span className="font-mono">{formatCurrency(loan.monthly_emi || Math.round(loan.loan_amount / (loan.tenure_months || 6)))}/mo</span>
                        </div>
                      )}
                    </div>

                    <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3 space-y-1.5">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Weight Verification:</span>
                        {loan.weight_capture_mode === 'scale' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <Scale className="w-3 h-3 text-emerald-700" />
                            Scale Verified {loan.scale_model ? `• ${loan.scale_model}` : ''}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-200 text-slate-700">
                            Manual Entry
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Gross / Stone Weight:</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {Number(loan.gross_weight || 0).toFixed(3)}g / {Number(loan.stone_weight || 0).toFixed(3)}g
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Certified Net Gold:</span>
                        <span className="font-mono font-extrabold text-amber-900">
                          {Number(loan.net_weight || 0).toFixed(3)}g ({loan.purity_karat || '22K'})
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Benchmark Gold Rate:</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatCurrency(loan.market_rate_per_gram || 7200)} / g
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Market Valuation:</span>
                        <span className="font-mono font-bold text-slate-900">
                          {formatCurrency(loan.market_valuation)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Net Cash Disbursed:</span>
                        <span className="font-mono font-bold text-emerald-700">
                          {formatCurrency(loan.net_disbursed_amount || loan.loan_amount)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Internal Vault & Bank Repledge Tracking (Staff View Only) */}
                  <div
                    className={`rounded-xl p-3.5 border text-xs ${isRepledged || loan.repledgeInfo
                        ? 'bg-blue-50/70 border-blue-200'
                        : 'bg-emerald-50/60 border-emerald-200'
                      }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        {isRepledged || loan.repledgeInfo ? (
                          <Landmark className="w-4 h-4 text-blue-700" />
                        ) : (
                          <Lock className="w-4 h-4 text-emerald-700" />
                        )}
                        <span>
                          Internal Vault &amp; Repledge Status
                        </span>
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white/90 text-slate-700 border border-slate-200">
                        Internal Staff Only &bull; Hidden on Customer Print
                      </span>
                    </div>

                    {isRepledged || loan.repledgeInfo ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-blue-900/75">Custody Partner Bank:</span>
                          <strong className="text-blue-950">
                            {loan.repledgeInfo?.bank_name || loan.vault_location}
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-blue-900/75">Bank Loan Ref No:</span>
                          <strong className="font-mono text-blue-950">
                            {loan.repledgeInfo?.bank_loan_ref_no || 'Mapped'}
                          </strong>
                        </div>
                        {loan.repledgeInfo?.bank_loan_amount && (
                          <div className="flex justify-between">
                            <span className="text-blue-900/75">Bank Sanctioned Amount:</span>
                            <strong className="font-mono text-blue-950">
                              {formatCurrency(loan.repledgeInfo.bank_loan_amount)}
                            </strong>
                          </div>
                        )}
                        {loan.repledgeInfo?.bank_interest_rate_pa && (
                          <div className="flex justify-between">
                            <span className="text-blue-900/75">Bank Rate / Spread:</span>
                            <strong className="font-mono text-emerald-800">
                              {loan.repledgeInfo.bank_interest_rate_pa}% p.a. (Margin: +{loan.repledgeInfo.profit_margin_pa || 0}%)
                            </strong>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-950">
                        <span>
                          Packet physically secured inside <strong>{loan.vault_location || 'Shop Insured Strongroom'}</strong>
                        </span>
                        <span className="font-bold text-emerald-700">
                          {isClosed ? 'Released to Borrower' : 'In Branch Custody'}
                        </span>
                      </div>
                    )}
                  </div>

                  {loan.notes && (
                    <p className="text-[11px] text-slate-600 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                      <strong className="text-slate-800">Appraiser Remarks:</strong> {loan.notes}
                    </p>
                  )}

                  {/* Document Verification Checklist & Digital Signature Record */}
                  {(loan.customer_signature_url || loan.document_checklist) && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 block">
                          Verification Document Checklist
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { key: 'id_proof', label: 'ID Proof' },
                            { key: 'address_proof', label: 'Address Proof' },
                            { key: 'jewel_photo', label: 'Jewel Photo' },
                            { key: 'signed_receipt', label: 'Signed Receipt' }
                          ].map((chk) => {
                            const verified = Boolean(loan.document_checklist?.[chk.key]);
                            return (
                              <span
                                key={chk.key}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${verified
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-white text-slate-400 border-slate-200'
                                  }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {chk.label}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                      {loan.customer_signature_url && (
                        <div className="shrink-0 text-center">
                          <img
                            src={loan.customer_signature_url}
                            alt="Borrower digital signature"
                            className="h-12 max-w-[160px] object-contain bg-white border border-slate-200 rounded-lg px-2 py-0.5 mx-auto"
                          />
                          <span className="text-[9px] font-bold uppercase text-slate-500 block mt-0.5">
                            Digital Signature
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Appraised Jewels Table + Uploaded Item Images Gallery */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                    <Gem className="w-4 h-4 text-amber-600" />
                    Pledged Gold Ornaments &amp; Uploaded Item Images
                  </h4>
                  <span className="text-[11px] font-mono text-slate-500">
                    {loan.items?.length || 1} Line Item{(loan.items?.length || 1) === 1 ? '' : 's'} &bull; {loan.jewelPhotos.length} Item Image{loan.jewelPhotos.length === 1 ? '' : 's'}
                  </span>
                </div>

                {/* Appraised Items Table */}
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">S.No</th>
                        <th className="p-2.5">Item Type &amp; Description</th>
                        <th className="p-2.5 text-center">Qty</th>
                        <th className="p-2.5 text-right">Gross Wt (g)</th>
                        <th className="p-2.5 text-right">Stone/Lac (g)</th>
                        <th className="p-2.5 text-right">Net Wt (g)</th>
                        <th className="p-2.5 text-center">Purity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loan.items && loan.items.length > 0 ? (
                        loan.items.map((it, idx) => (
                          <tr key={it.id || idx} className="hover:bg-slate-50">
                            <td className="p-2.5 font-mono text-slate-500">{idx + 1}</td>
                            <td className="p-2.5">
                              <span className="font-bold text-slate-900 block">
                                {it.item_type || 'Gold Ornament'}
                              </span>
                              {it.item_description && (
                                <span className="text-[11px] text-slate-500 block">
                                  {it.item_description}
                                </span>
                              )}
                              {it.damage && (
                                <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                                  Condition / Damage: <strong>{it.damage}</strong>
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-center font-mono">{it.quantity || 1}</td>
                            <td className="p-2.5 text-right font-mono">
                              {Number(it.gross_weight || 0).toFixed(3)}g
                              {it.weight_capture_mode === 'scale' && (
                                <span className="block text-[9px] font-sans font-bold text-emerald-700" title="Captured directly from Electronic Weighing Scale">
                                  ⚖ Scale
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-right font-mono text-slate-500">{Number(it.stone_weight || 0).toFixed(3)}g</td>
                            <td className="p-2.5 text-right font-mono font-bold text-amber-900">{Number(it.net_weight || 0).toFixed(3)}g</td>
                            <td className="p-2.5 text-center font-bold">{it.purity || loan.purity_karat || '22K'}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td className="p-2.5 font-mono text-slate-500">1</td>
                          <td className="p-2.5 font-bold text-slate-900">{loan.item_summary || 'Gold Ornaments'}</td>
                          <td className="p-2.5 text-center font-mono">1</td>
                          <td className="p-2.5 text-right font-mono">{Number(loan.gross_weight || 0).toFixed(3)}g</td>
                          <td className="p-2.5 text-right font-mono text-slate-500">{Number(loan.stone_weight || 0).toFixed(3)}g</td>
                          <td className="p-2.5 text-right font-mono font-bold text-amber-900">{Number(loan.net_weight || 0).toFixed(3)}g</td>
                          <td className="p-2.5 text-center font-bold">{loan.purity_karat || '22K'}</td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot className="bg-amber-50/60 border-t border-amber-200 font-mono text-xs font-bold">
                      <tr>
                        <td colSpan="3" className="p-2.5 text-right font-sans text-slate-700">
                          <div className="flex items-center justify-end gap-2">
                            {loan.weight_capture_mode === 'scale' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <Scale className="w-3 h-3" /> Electronic Scale Verified
                              </span>
                            )}
                            <span>Total Certified Gold Weight:</span>
                          </div>
                        </td>
                        <td className="p-2.5 text-right text-slate-900">{Number(loan.gross_weight || 0).toFixed(3)}g</td>
                        <td className="p-2.5 text-right text-slate-600">{Number(loan.stone_weight || 0).toFixed(3)}g</td>
                        <td className="p-2.5 text-right text-amber-950 font-black">{Number(loan.net_weight || 0).toFixed(3)}g</td>
                        <td className="p-2.5 text-center text-amber-900">{loan.purity_karat || '22K'}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Uploaded Jewel / Item Photos Gallery */}
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5 mb-2.5">
                    <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                    Uploaded Jewel / Item Photographs
                  </span>

                  {loan.jewelPhotos.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {loan.jewelPhotos.map((photoUrl, idx) => (
                        <button
                          key={`${photoUrl}-${idx}`}
                          type="button"
                          onClick={() =>
                            setLightboxImage({
                              url: photoUrl,
                              caption: `${loan.pledge_no} — Pledged Item Photo #${idx + 1}`
                            })
                          }
                          className="group relative aspect-4/3 rounded-xl overflow-hidden border border-amber-200 bg-slate-50 shadow-2xs text-left"
                        >
                          <img
                            src={photoUrl}
                            alt={`Pledged Jewel ${idx + 1}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-white/90 text-[10px] font-bold text-slate-800 border border-slate-200">
                            {idx === 0 ? 'Primary Item Photo' : `Item Photo #${idx + 1}`}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-500 flex items-center gap-2.5">
                      <ImageIcon className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>No jewel item photos were uploaded for this pledge packet.</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Collection History Table */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-emerald-600" />
                      Payment Collection History (Audited Edit &amp; Cancel)
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Complete chronological ledger of interest remittances, partial principal reductions, and settlement receipts. Edit &amp; Cancel controls record staff name, role, reason, and timestamp.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                      {loan.repaymentsHistory.length} Receipt{loan.repaymentsHistory.length === 1 ? '' : 's'}
                    </span>
                    {!isClosed && onOpenRepay && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenRepay(loan);
                        }}
                        className="px-3 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-colors"
                      >
                        + Record Collection
                      </button>
                    )}
                  </div>
                </div>

                {receiptFeedback && (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{receiptFeedback}</span>
                    </div>
                    <button type="button" onClick={() => setReceiptFeedback('')} className="text-emerald-700 hover:text-emerald-950">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {loan.repaymentsHistory.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-2">
                    <Receipt className="w-7 h-7 text-slate-300 mx-auto" />
                    <p className="text-xs font-semibold text-slate-600">
                      No payment collections recorded for {loan.pledge_no} yet.
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Interest payments, partial principal collections, and full redemption settlements will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                        <tr>
                          <th className="p-2.5">Receipt No</th>
                          <th className="p-2.5">Date</th>
                          <th className="p-2.5">Type &amp; Mode</th>
                          <th className="p-2.5 text-right">Principal</th>
                          <th className="p-2.5 text-right">Interest</th>
                          <th className="p-2.5 text-right">Total Paid</th>
                          <th className="p-2.5">Status &amp; Audit Trail</th>
                          <th className="p-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {loan.repaymentsHistory.map((rep, idx) => {
                          const isCancelled = rep.bill_status === 'cancelled';
                          const isEdited = rep.bill_status === 'edited';
                          const auditList = Array.isArray(rep.audit_trail) ? rep.audit_trail : (Array.isArray(rep.audit_logs) ? rep.audit_logs : []);
                          const lastAudit = auditList.length > 0 ? auditList[0] : null;
                          const billObj = buildRepaymentBillPayload(rep, idx);

                          return (
                            <tr key={rep.id || idx} className={isCancelled ? 'bg-rose-50/40' : 'hover:bg-slate-50'}>
                              <td className="p-2.5 align-top whitespace-nowrap">
                                <span className={`font-bold block ${isCancelled ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                                  {rep.receipt_no || `RCP-${rep.id || idx + 1}`}
                                </span>
                                {rep.remaining_principal !== undefined && (
                                  <span className="text-[10px] text-slate-500 font-sans">
                                    Bal: {formatCurrency(rep.remaining_principal)}
                                  </span>
                                )}
                              </td>
                              <td className="p-2.5 align-top text-slate-700 whitespace-nowrap">
                                {rep.payment_date || '—'}
                              </td>
                              <td className="p-2.5 align-top font-sans">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap inline-block ${rep.payment_type === 'Full Settlement' || rep.payment_type === 'full_settlement'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : rep.payment_type === 'Part Principal' || rep.payment_type === 'part_principal'
                                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                                        : 'bg-amber-50 text-amber-800 border-amber-200'
                                    }`}
                                >
                                  {rep.payment_type || 'Interest Only'}
                                </span>
                                <span className="block text-[10px] text-slate-600 mt-1 font-semibold">
                                  {rep.payment_mode || 'Cash'}
                                  {rep.transaction_ref ? ` · ${rep.transaction_ref}` : ''}
                                </span>
                              </td>
                              <td className={`p-2.5 align-top text-right ${isCancelled ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                                {formatCurrency(rep.principal_paid)}
                              </td>
                              <td className={`p-2.5 align-top text-right ${isCancelled ? 'line-through text-slate-400' : 'text-amber-900'}`}>
                                {formatCurrency(rep.interest_paid)}
                              </td>
                              <td className={`p-2.5 align-top text-right font-extrabold ${isCancelled ? 'line-through text-rose-500' : 'text-emerald-800'}`}>
                                {formatCurrency(rep.total_paid)}
                              </td>
                              <td className="p-2.5 align-top font-sans min-w-[185px]">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded font-bold uppercase text-[10px] ${isCancelled
                                      ? 'bg-rose-100 text-rose-800'
                                      : isEdited
                                        ? 'bg-amber-100 text-amber-900'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}
                                >
                                  {rep.bill_status || 'active'}
                                </span>
                                {lastAudit && (
                                  <div className="mt-1 text-[11px] text-slate-600 bg-white border border-slate-200 rounded-md p-1.5 space-y-0.5">
                                    <div className="font-bold text-slate-900 flex items-center gap-1">
                                      <UserCheck className="w-3 h-3 text-slate-500 shrink-0" />
                                      <span>
                                        {lastAudit.staff_name} ({lastAudit.staff_role || lastAudit.staff_code})
                                      </span>
                                    </div>
                                    <div className="font-mono text-[10px] text-slate-500">{lastAudit.formatted_time}</div>
                                    <div className="italic text-slate-700">&ldquo;{lastAudit.reason}&rdquo;</div>
                                  </div>
                                )}
                              </td>
                              <td className="p-2.5 align-top text-right font-sans whitespace-nowrap">
                                <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedReceiptId(rep.id || rep.receipt_no);
                                      setActiveMode('bill_receipt');
                                    }}
                                    className="px-2 py-1 rounded-md border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                    title="View & Print Dedicated Payment Bill Receipt"
                                  >
                                    <Receipt className="w-3 h-3 text-emerald-700" />
                                    <span>Bill</span>
                                  </button>
                                  <WhatsAppShareButton
                                    compact
                                    phone={loan.customerPhone}
                                    title={`WhatsApp Payment Receipt (${rep.receipt_no || loan.pledge_no})`}
                                    message={buildRepaymentReceiptMessage(rep, loan, companyProfile)}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setActiveReceiptModal({ bill: billObj, mode: 'audit' })}
                                    className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                    title="View Receipt Audit Trail"
                                  >
                                    <History className="w-3 h-3" />
                                    <span>Audit</span>
                                  </button>
                                  {!isCancelled && canEditReceipt && (
                                    <button
                                      type="button"
                                      onClick={() => setActiveReceiptModal({ bill: billObj, mode: 'edit' })}
                                      className="px-2 py-1 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                      title="Edit Payment Receipt (Audit Logged)"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                      <span>Edit</span>
                                    </button>
                                  )}
                                  {!isCancelled && canCancelReceipt && (
                                    <button
                                      type="button"
                                      onClick={() => setActiveReceiptModal({ bill: billObj, mode: 'cancel' })}
                                      className="px-2 py-1 rounded-md border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                      title="Cancel Payment Receipt & Reverse Ledger (Audit Logged)"
                                    >
                                      <Ban className="w-3 h-3" />
                                      <span>Cancel</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-slate-50 border-t border-slate-200 font-mono text-xs font-extrabold">
                        <tr>
                          <td colSpan="3" className="p-2.5 text-right font-sans text-slate-700">
                            Active Collections Summary:
                          </td>
                          <td className="p-2.5 text-right text-slate-900">
                            {formatCurrency(paymentTotals.principal)}
                          </td>
                          <td className="p-2.5 text-right text-amber-900">
                            {formatCurrency(paymentTotals.interest)}
                          </td>
                          <td className="p-2.5 text-right text-emerald-800">
                            {formatCurrency(paymentTotals.total)}
                          </td>
                          <td colSpan="2" className="p-2.5 text-right font-sans text-[11px] text-slate-500">
                            Current Balance: {formatCurrency(loan.principalBalance)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>

              {/* Voice Call & Follow-up History Section */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                      <PhoneCall className="w-4 h-4 text-indigo-600" />
                      Voice Call &amp; Follow-up History
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Direct Click-to-Call logs, Automated IVR Voice Reminders, staff remarks, and customer promise-to-pay dates.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200">
                      {loanVoiceCalls.length} Call{loanVoiceCalls.length === 1 ? '' : 's'}
                    </span>
                    {onOpenVoiceCall && (
                      <button
                        type="button"
                        onClick={() => onOpenVoiceCall(buildVoiceCallPayload())}
                        className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <PhoneCall className="w-3 h-3" />
                        <span>+ Voice Call</span>
                      </button>
                    )}
                  </div>
                </div>

                {loanVoiceCalls.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center space-y-1.5">
                    <PhoneCall className="w-6 h-6 text-slate-300 mx-auto" />
                    <p className="text-xs font-semibold text-slate-600">
                      No voice calls or follow-ups logged for {loan.pledge_no} yet.
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Use Voice Call to dial the borrower or send an automated Tamil/English voice reminder.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {loanVoiceCalls.map((call) => (
                      <div
                        key={call.id}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${call.call_status === 'Answered'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : call.call_status === 'Callback Requested'
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}>
                              {call.call_status || 'Initiated'}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                              {call.call_type === 'Automated Voice Reminder' ? 'Auto IVR Voice' : 'Direct Click-to-Call'}
                            </span>
                            {call.voice_language && (
                              <span className="text-[10px] font-mono text-slate-500 uppercase">
                                {call.voice_language}
                              </span>
                            )}
                          </div>
                          {call.staff_remarks && (
                            <p className="text-slate-800 font-medium">{call.staff_remarks}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 font-mono">
                            {call.promise_to_pay_date && (
                              <span className="text-emerald-700 font-bold">
                                Promise-to-Pay: {call.promise_to_pay_date}
                              </span>
                            )}
                            {call.next_followup_at && (
                              <span className="text-indigo-700 font-bold flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                Next Follow-up: {call.next_followup_at.replace('T', ' ')}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-left sm:text-right text-[10px] font-mono text-slate-500 shrink-0">
                          <span className="font-sans font-bold text-slate-700 block">
                            {call.staff_name || 'Staff'}
                          </span>
                          <span>
                            {call.created_at ? new Date(call.created_at).toLocaleString('en-IN') : ''}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* MODE 2: PLEDGE PRINT (SINGLE-SHEET A4 DUAL COPY + PHOTOS + GT)    */}
          {/* ================================================================= */}
          {activeMode === 'pledge_print' && (() => {
            const t = PLEDGE_PRINT_TRANSLATIONS[printLang] || PLEDGE_PRINT_TRANSLATIONS.en;

            const renderTicketCopy = (copyType) => {
              const isCompany = copyType === 'company';
              const copyLabel = isCompany ? t.companyCopy : t.customerCopy;
              const safeCustodyText = isCompany
                ? loan.vault_location || t.insuredCustody
                : isRepledged || (loan.vault_location && loan.vault_location.includes('Bank Custody'))
                  ? t.insuredCustody
                  : loan.vault_location || t.insuredCustody;

              return (
                <div
                  className={`MRT Gold-dual-copy-half border-2 rounded-xl p-3 sm:p-4 bg-white print:rounded-none print:p-2 print:py-1.5 ${isCompany ? 'border-slate-800' : 'border-amber-700'
                    }`}
                >
                  {/* Compact Copy Header & Letterhead */}
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-900 pb-2">
                    <div className="min-w-0">
                      {ticketPrintDesign.show_company_logo !== false && (
                        <div className="flex items-center gap-2">
                          <span className="text-sm sm:text-base font-black tracking-tight uppercase text-amber-900 leading-none">
                            {effectiveCompanyName}
                          </span>
                        </div>
                      )}
                      {ticketPrintDesign.sub_title && (
                        <p className="text-[9px] text-slate-600 italic mt-0.5">{ticketPrintDesign.sub_title}</p>
                      )}
                      {(ticketPrintDesign.show_branch_details !== false || ticketPrintDesign.show_license_gst !== false) && (
                        <p className="text-[9.5px] font-semibold text-slate-700 mt-0.5 leading-tight">
                          {ticketPrintDesign.show_license_gst !== false && `Regn/GST: ${effectiveCompanyRegn} • `}
                          {ticketPrintDesign.show_branch_details !== false && `${effectiveCompanyAddress} • Ph: ${effectiveCompanyPhone}`}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded text-[9.5px] font-black uppercase tracking-wide border ${isCompany
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-amber-100 text-amber-950 border-amber-400'
                          }`}
                      >
                        {copyLabel}
                      </span>
                      <span className="block text-[9.5px] font-extrabold text-slate-800 mt-0.5">
                        {ticketPrintDesign.header_title || t.ticketTitle}
                      </span>
                    </div>
                  </div>

                  {/* Row 1: Packet Meta + Borrower Details + Dual Photos (Customer Photo & Jewel Photo) */}
                  <div className="grid grid-cols-12 gap-2.5 py-2 border-b border-slate-300 text-[10px]">
                    {/* Left: Packet & Borrower Info */}
                    <div className="col-span-12 sm:col-span-8 space-y-1.5">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5">
                        <div>
                          <span className="text-[8.5px] uppercase font-bold text-slate-500 block">{t.pledgeNo}</span>
                          <span className="font-mono font-black text-slate-950 text-[11px]">{loan.pledge_no}</span>
                        </div>
                        {ticketPrintDesign.show_loan_date !== false && (
                          <div>
                            <span className="text-[8.5px] uppercase font-bold text-slate-500 block">{t.pledgeDate}</span>
                            <span className="font-mono font-bold text-slate-900">{loan.loan_date || loan.disbursement_date}</span>
                          </div>
                        )}
                        {ticketPrintDesign.show_due_date !== false && (
                          <div>
                            <span className="text-[8.5px] uppercase font-bold text-slate-500 block">{t.dueDate}</span>
                            <span className="font-mono font-bold text-red-700">{loan.due_date}</span>
                          </div>
                        )}
                        <div>
                          <span className="text-[8.5px] uppercase font-bold text-slate-500 block">{t.vaultSafe}</span>
                          <span className="font-semibold text-slate-800 truncate block" title={safeCustodyText}>
                            {safeCustodyText}
                          </span>
                        </div>
                      </div>

                      <div className="px-0.5 space-y-0.5 leading-snug">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-[9px] uppercase font-bold text-slate-500">{t.borrower}:</span>
                          <span className="font-extrabold text-xs text-slate-950">{loan.customerName}</span>
                          <span className="font-mono text-[10px] font-bold text-amber-900">({loan.customerCode})</span>
                          {loan.customerRelative && (
                            <span className="text-slate-600">{loan.customerRelative}</span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-600 truncate">
                          {loan.customerAddress}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 font-mono text-[10px] text-slate-800">
                          <span>
                            {t.mobile}: <strong>{loan.customerPhone}</strong>
                          </span>
                          <span>
                            {t.aadhaar}: <strong>{loan.customerAadhaar}</strong>
                          </span>
                          {ticketPrintDesign.show_barcode !== false && (
                            <span className="text-[9px] text-slate-500">
                              ||| {loan.packet_barcode || loan.pledge_no} |||
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Dual Uploaded Photographs + Verification QR */}
                    <div className="col-span-12 sm:col-span-4 flex items-center justify-start sm:justify-end gap-2">
                      {ticketPrintDesign.show_customer_photo !== false && (
                        <div className="flex flex-col items-center">
                          {loan.customerPhoto ? (
                            <img
                              src={loan.customerPhoto}
                              alt={loan.customerName}
                              className="w-16 h-16 sm:w-[68px] sm:h-[68px] rounded-lg object-cover border-2 border-slate-400 bg-slate-50"
                            />
                          ) : (
                            <div className="w-16 h-16 sm:w-[68px] sm:h-[68px] rounded-lg bg-slate-100 border-2 border-slate-300 flex items-center justify-center font-black text-slate-600 text-sm">
                              {loan.customerName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <span className="text-[8.5px] font-bold uppercase text-slate-600 mt-0.5">
                            {t.customerPhoto}
                          </span>
                        </div>
                      )}

                      {ticketPrintDesign.show_jewel_photo !== false && (
                        <div className="flex flex-col items-center">
                          {loan.jewelPhotos[0] ? (
                            <img
                              src={loan.jewelPhotos[0]}
                              alt="Pledged Jewel"
                              className="w-16 h-16 sm:w-[68px] sm:h-[68px] rounded-lg object-cover border-2 border-amber-400 bg-amber-50"
                            />
                          ) : (
                            <div className="w-16 h-16 sm:w-[68px] sm:h-[68px] rounded-lg bg-amber-50 border-2 border-dashed border-amber-300 flex flex-col items-center justify-center text-amber-700 text-[8.5px] font-bold text-center px-1">
                              <Gem className="w-4 h-4 mb-0.5 text-amber-500" />
                              <span>No Item Photo</span>
                            </div>
                          )}
                          <span className="text-[8.5px] font-bold uppercase text-amber-900 mt-0.5">
                            {t.jewelPhoto}
                          </span>
                        </div>
                      )}

                      {ticketPrintDesign.show_qr_code !== false && (
                        <div className="flex flex-col items-center">
                          <div className="p-1 rounded-lg bg-white border border-slate-300 shadow-2xs">
                            <QrCodeCanvas
                              value={`${typeof window !== 'undefined' ? window.location.origin : ''}/?qr=${encodeURIComponent(loan.pledge_no || '')}`}
                              size={54}
                              alt={`Verify QR for ${loan.pledge_no}`}
                            />
                          </div>
                          <span className="text-[8px] font-bold uppercase text-slate-600 mt-0.5">
                            Verify QR
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Row 2: Compact Gold Ornaments Table + Financial Summary */}
                  <div className="grid grid-cols-12 gap-2.5 py-2 border-b border-slate-300 text-[10px]">
                    {/* Items Table */}
                    <div className="col-span-12 sm:col-span-7 overflow-x-auto">
                      <span className="text-[9px] uppercase font-bold text-slate-500 block mb-1">
                        {t.itemsTitle}
                      </span>
                      <table className="w-full text-left border border-slate-300 text-[9.5px]">
                        <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
                          <tr>
                            <th className="px-1.5 py-1">{t.sno}</th>
                            <th className="px-1.5 py-1">{t.itemDesc}</th>
                            {ticketPrintDesign.show_damage_condition && (
                              <th className="px-1.5 py-1 text-rose-800">Damage / Condition</th>
                            )}
                            <th className="px-1.5 py-1 text-center">{t.qty}</th>
                            <th className="px-1.5 py-1 text-right">{t.grossWt}</th>
                            <th className="px-1.5 py-1 text-right">{t.stoneWt}</th>
                            <th className="px-1.5 py-1 text-right">{t.netWt}</th>
                            <th className="px-1.5 py-1 text-center">{t.purity}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {loan.items && loan.items.length > 0 ? (
                            loan.items.map((it, idx) => (
                              <tr key={it.id || idx}>
                                <td className="px-1.5 py-1 font-mono">{idx + 1}</td>
                                <td className="px-1.5 py-1 font-semibold text-slate-900">
                                  {it.item_description || it.item_type}
                                </td>
                                {ticketPrintDesign.show_damage_condition && (
                                  <td className="px-1.5 py-1 font-sans text-rose-800 font-medium">
                                    {it.damage || it.damage_notes || 'None'}
                                  </td>
                                )}
                                <td className="px-1.5 py-1 text-center font-mono">{it.quantity || 1}</td>
                                <td className="px-1.5 py-1 text-right font-mono">
                                  {Number(it.gross_weight || 0).toFixed(2)}
                                  {it.weight_capture_mode === 'scale' && ticketPrintDesign.show_scale_badge !== false && (
                                    <span className="block text-[7.5px] font-sans font-bold text-emerald-800">SCALE</span>
                                  )}
                                </td>
                                <td className="px-1.5 py-1 text-right font-mono">{Number(it.stone_weight || 0).toFixed(2)}</td>
                                <td className="px-1.5 py-1 text-right font-mono font-bold text-amber-900">
                                  {Number(it.net_weight || 0).toFixed(2)}
                                </td>
                                <td className="px-1.5 py-1 text-center font-bold">{it.purity || loan.purity_karat || '22K'}</td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td className="px-1.5 py-1 font-mono">1</td>
                              <td className="px-1.5 py-1 font-semibold text-slate-900">
                                {loan.item_summary || 'Gold Ornaments'}
                              </td>
                              {ticketPrintDesign.show_damage_condition && (
                                <td className="px-1.5 py-1 font-sans text-rose-800 font-medium">
                                  {loan.damage || 'None'}
                                </td>
                              )}
                              <td className="px-1.5 py-1 text-center font-mono">1</td>
                              <td className="px-1.5 py-1 text-right font-mono">{Number(loan.gross_weight || 0).toFixed(2)}</td>
                              <td className="px-1.5 py-1 text-right font-mono">{Number(loan.stone_weight || 0).toFixed(2)}</td>
                              <td className="px-1.5 py-1 text-right font-mono font-bold text-amber-900">
                                {Number(loan.net_weight || 0).toFixed(2)}
                              </td>
                              <td className="px-1.5 py-1 text-center font-bold">{loan.purity_karat || '22K'}</td>
                            </tr>
                          )}
                        </tbody>
                        <tfoot className="bg-slate-50 font-bold border-t border-slate-300 font-mono">
                          <tr>
                            <td colSpan={ticketPrintDesign.show_damage_condition ? 3 : 2} className="px-1.5 py-1 text-right font-sans">
                              {loan.weight_capture_mode === 'scale' && ticketPrintDesign.show_scale_badge !== false && (
                                <span className="inline-block text-[8px] font-bold text-emerald-800 bg-emerald-100/90 border border-emerald-300 px-1 py-0.2 rounded mr-1">
                                  ⚖ SCALE VERIFIED
                                </span>
                              )}
                              {t.totalWt}:
                            </td>
                            <td className="px-1.5 py-1 text-right">{Number(loan.gross_weight || 0).toFixed(2)}g</td>
                            <td className="px-1.5 py-1 text-right">{Number(loan.stone_weight || 0).toFixed(2)}g</td>
                            <td className="px-1.5 py-1 text-right text-amber-950 font-black">
                              {Number(loan.net_weight || 0).toFixed(2)}g
                            </td>
                            <td className="px-1.5 py-1 text-center">{loan.purity_karat || '22K'}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* Financial Summary Box */}
                    <div className="col-span-12 sm:col-span-5 bg-amber-50/70 border border-amber-200 rounded-lg p-2 space-y-1 font-mono text-[10px]">
                      <div className="flex justify-between font-sans text-slate-700">
                        <span>{t.scheme}:</span>
                        <strong className="text-slate-900 truncate max-w-[140px]">
                          {loan.scheme_name || 'Standard'}
                        </strong>
                      </div>
                      <div className="flex justify-between text-slate-700">
                        <span className="font-sans">{t.interestRate}:</span>
                        <strong className="text-amber-900">{loan.interest_rate_monthly}% / mo</strong>
                      </div>
                      {ticketPrintDesign.show_interest_method && (
                        <div className="flex justify-between text-[9px] font-sans">
                          <span className="text-slate-600">Interest Mode:</span>
                          <span className="font-bold text-indigo-900 px-1 py-0.2 rounded bg-indigo-50 border border-indigo-200 text-[8.5px]">
                            {loan.interest_method === 'pre' ? 'PRE (Upfront Month 1)' : 'POST (Arrears)'}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-slate-800">
                        <span className="font-sans">{t.loanPrincipal}:</span>
                        <strong>{formatCurrency(loan.loan_amount)}</strong>
                      </div>
                      {ticketPrintDesign.show_doc_appraisal_fees && (
                        <div className="flex justify-between text-slate-600 text-[9px] border-t border-amber-200/80 pt-0.5">
                          <span>Doc &amp; Appraisal:</span>
                          <span>
                            Doc: -{formatCurrency(loan.doc_charges || loan.doc_fee || 0)} | Appr: -{formatCurrency(loan.appraisal_fee || 0)}
                          </span>
                        </div>
                      )}
                      {ticketPrintDesign.show_interest_method && loan.interest_method === 'pre' && (
                        <div className="flex justify-between text-amber-900 text-[9px] font-semibold">
                          <span>Advance Interest (Mo 1):</span>
                          <span>-{formatCurrency(loan.advance_interest_deducted || (Number(loan.loan_amount) * Number(loan.interest_rate_monthly || 1.5) / 100))}</span>
                        </div>
                      )}
                      {ticketPrintDesign.show_emi_breakdown && loan.repayment_type === 'emi' && (
                        <div className="flex justify-between text-emerald-900 text-[9px] font-bold bg-emerald-50 px-1 py-0.5 rounded border border-emerald-200">
                          <span>EMI ({loan.tenure_months || 6} mos):</span>
                          <span>{formatCurrency(loan.monthly_emi || Math.round(loan.loan_amount / (loan.tenure_months || 6)))}/mo</span>
                        </div>
                      )}
                      <div className="flex justify-between pt-1 border-t border-amber-300 font-black text-xs text-slate-950">
                        <span className="font-sans">{t.netDisbursed}:</span>
                        <span className="text-amber-950">
                          {formatCurrency(loan.net_disbursed_amount || loan.loan_amount)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Statutory Terms + Digital Signature & Authorized Signatory */}
                  <div className="pt-1.5 space-y-2">
                    {ticketPrintDesign.show_terms !== false && (
                      <p className="text-[8.5px] text-slate-600 leading-snug">
                        {ticketPrintDesign.terms_text || t.terms}
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-6 pt-2 text-center text-[9.5px] items-end">
                      {ticketPrintDesign.show_customer_signature !== false ? (
                        <div className="flex items-end gap-2.5 w-full">
                          <div className="flex-1 flex flex-col items-center min-w-0">
                            {loan.customer_signature_url ? (
                              <img
                                src={loan.customer_signature_url}
                                alt="Borrower Signature"
                                className="h-9 max-w-[140px] object-contain mb-0.5"
                              />
                            ) : (
                              <div className="h-5" />
                            )}
                            <div className="w-full border-t border-slate-700 pt-1 font-bold text-slate-800">
                              {t.borrowerSign}
                            </div>
                          </div>

                          {/* Borrower Biometric Fingerprint / Thumb Box on the right side of Borrower Signature */}
                          <div className="shrink-0 flex flex-col items-center">
                            <div className="w-12 h-14 rounded-md border border-slate-500 bg-white flex items-center justify-center overflow-hidden p-0.5">
                              {loan.customerThumb ? (
                                <img
                                  src={loan.customerThumb}
                                  alt="Borrower Thumb"
                                  className="w-full h-full object-contain contrast-125"
                                />
                              ) : (
                                <div className="flex flex-col items-center justify-center text-slate-400 text-[7px] font-bold text-center leading-tight">
                                  <Fingerprint className="w-3.5 h-3.5 mb-0.5 text-slate-300" />
                                  <span>Thumb</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : <div />}
                      {ticketPrintDesign.show_authorized_signature !== false ? (
                        <div className="flex flex-col items-center">
                          <div className="h-5" />
                          <div className="w-full border-t border-slate-700 pt-1 font-extrabold text-slate-900">
                            {t.authorizedSign}
                          </div>
                        </div>
                      ) : <div />}
                    </div>
                  </div>
                </div>
              );
            };

            return (
              <div className="p-3 sm:p-5 bg-slate-50/60 space-y-3">
                {/* Pledge Print Toolbar: Google Translate Widget + Instant Language Switcher (Hidden on Print) */}
                <div className="print:hidden bg-white border border-slate-200 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-2xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                      <Globe className="w-4 h-4 text-blue-600" />
                      <span>Translate Pledge Ticket:</span>
                    </span>

                    {/* Quick Multi-Language Pills */}
                    <div className="flex flex-wrap items-center gap-1">
                      {Object.entries(PLEDGE_PRINT_TRANSLATIONS).map(([code, cfg]) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => handleLanguageSwitch(code)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${printLang === code
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-900'
                            }`}
                        >
                          {cfg.langName}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live Google Translate Element Container (strictly isolated from React children) */}
                  <div className="flex flex-wrap items-center gap-2.5 notranslate">
                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Google Translate:
                      </span>
                      <div id="MRT Gold-google-translate" className="min-h-[22px] flex items-center" />
                      {!googleTranslateReady && (
                        <span className="text-[10px] text-slate-400 font-medium">
                          Built-in 6-Lang Active
                        </span>
                      )}
                    </div>

                    <WhatsAppShareButton
                      phone={loan.customerPhone}
                      label="Share on WhatsApp"
                      title={`WhatsApp Pledge Receipt (${loan.pledge_no})`}
                      message={
                        Number(loan.renewal_count || 0) > 0
                          ? buildRenewalReceiptMessage(loan, companyProfile)
                          : buildPledgeReceiptMessage(loan, companyProfile)
                      }
                      variant="emerald"
                    />

                    <button
                      type="button"
                      onClick={handlePrint}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs shadow-2xs cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>
                        {ticketPrintDesign.print_layout === 'thermal_80mm' || ticketPrintDesign.paper_size === 'thermal'
                          ? 'Print Thermal Ticket (80mm)'
                          : ticketPrintDesign.print_layout === 'single_copy'
                            ? 'Print Single Copy'
                            : 'Print Dual Copy (1 Sheet)'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Printable Container honoring Settings -> Pledge Print Design */}
                {(() => {
                  const isThermalLayout = ticketPrintDesign.print_layout === 'thermal_80mm' || ticketPrintDesign.paper_size === 'thermal';
                  const isA5Layout = !isThermalLayout && ticketPrintDesign.paper_size === 'a5';
                  const formatPrintCls = isThermalLayout
                    ? 'print-thermal-receipt max-w-[340px] mx-auto border border-dashed border-slate-500 p-3.5 rounded-lg bg-white text-[11px] font-mono'
                    : isA5Layout
                      ? 'print-a5-receipt max-w-2xl mx-auto bg-white text-slate-900 font-sans space-y-2 print:space-y-1.5'
                      : 'print-a4-receipt max-w-4xl mx-auto bg-white text-slate-900 font-sans space-y-2 print:space-y-1.5';

                  if (isThermalLayout) {
                    return (
                      <div
                        id="MRT Gold-print-document"
                        data-printable="true"
                        data-print-format="thermal"
                        className={`printable-area ${formatPrintCls} space-y-2.5`}
                      >
                        <div className="text-center border-b border-dashed border-slate-700 pb-2">
                          {ticketPrintDesign.show_company_logo !== false && (
                            <span className="text-sm font-black uppercase block">{effectiveCompanyName}</span>
                          )}
                          <span className="text-[10px] font-bold block">{ticketPrintDesign.header_title || t.ticketTitle}</span>
                          {ticketPrintDesign.sub_title && (
                            <span className="text-[9px] text-slate-600 block">{ticketPrintDesign.sub_title}</span>
                          )}
                          {ticketPrintDesign.show_license_gst !== false && (
                            <span className="text-[9px] block">Reg/GST: {effectiveCompanyRegn}</span>
                          )}
                          {ticketPrintDesign.show_branch_details !== false && (
                            <span className="text-[9px] block">{effectiveCompanyAddress} | Ph: {effectiveCompanyPhone}</span>
                          )}
                        </div>

                        <div className="border-b border-dashed border-slate-500 pb-1.5 space-y-0.5 text-[10px]">
                          <div className="flex justify-between font-bold">
                            <span>{t.pledgeNo}:</span>
                            <span>{loan.pledge_no}</span>
                          </div>
                          {ticketPrintDesign.show_loan_date !== false && (
                            <div className="flex justify-between">
                              <span>{t.pledgeDate}:</span>
                              <span>{loan.loan_date || loan.disbursement_date}</span>
                            </div>
                          )}
                          {ticketPrintDesign.show_due_date !== false && (
                            <div className="flex justify-between">
                              <span>{t.dueDate}:</span>
                              <span>{loan.due_date}</span>
                            </div>
                          )}
                          <div><strong>{loan.customerName}</strong> ({loan.customerCode})</div>
                          <div>Ph: {loan.customerPhone}</div>
                        </div>

                        <div className="border-b border-dashed border-slate-500 pb-1.5 text-[9.5px] space-y-1">
                          <div className="font-bold uppercase">{t.itemsTitle}:</div>
                          {(loan.items && loan.items.length > 0 ? loan.items : [{ item_description: loan.item_summary || 'Gold Ornaments', quantity: 1, gross_weight: loan.gross_weight, net_weight: loan.net_weight, purity: loan.purity_karat, damage: loan.damage }]).map((it, idx) => (
                            <div key={it.id || idx} className="flex justify-between gap-1">
                              <span className="truncate">
                                {idx + 1}. {it.item_description || it.item_type} (x{it.quantity || 1})
                                {ticketPrintDesign.show_damage_condition && it.damage ? ` [${it.damage}]` : ''}
                              </span>
                              <span className="shrink-0 font-bold">{Number(it.net_weight || 0).toFixed(2)}g</span>
                            </div>
                          ))}
                          <div className="flex justify-between border-t border-slate-300 pt-1 font-bold">
                            <span>{t.totalWt}:</span>
                            <span>{Number(loan.net_weight || 0).toFixed(2)}g ({loan.purity_karat || '22K'})</span>
                          </div>
                        </div>

                        <div className="border-b border-dashed border-slate-500 pb-1.5 text-[10px] space-y-0.5">
                          <div className="flex justify-between">
                            <span>{t.scheme}:</span>
                            <span>{loan.scheme_name || 'Standard'} ({loan.interest_rate_monthly}%/m)</span>
                          </div>
                          {ticketPrintDesign.show_interest_method && (
                            <div className="flex justify-between">
                              <span>Method:</span>
                              <span>{loan.interest_method === 'pre' ? 'PRE (Upfront)' : 'POST (Arrears)'}</span>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <span>{t.loanPrincipal}:</span>
                            <strong>{formatCurrency(loan.loan_amount)}</strong>
                          </div>
                          {ticketPrintDesign.show_doc_appraisal_fees && (
                            <div className="flex justify-between text-[9px]">
                              <span>Doc/Appr Fees:</span>
                              <span>-{formatCurrency((Number(loan.doc_charges || loan.doc_fee || 0) + Number(loan.appraisal_fee || 0)))}</span>
                            </div>
                          )}
                          <div className="flex justify-between font-black text-xs pt-1 border-t border-slate-400">
                            <span>{t.netDisbursed}:</span>
                            <span>{formatCurrency(loan.net_disbursed_amount || loan.loan_amount)}</span>
                          </div>
                        </div>

                        {ticketPrintDesign.show_qr_code !== false && (
                          <div className="flex flex-col items-center py-1">
                            <QrCodeCanvas
                              value={`${typeof window !== 'undefined' ? window.location.origin : ''}/?qr=${encodeURIComponent(loan.pledge_no || '')}`}
                              size={54}
                              alt={`QR ${loan.pledge_no}`}
                            />
                            {ticketPrintDesign.show_barcode !== false && (
                              <span className="text-[8.5px] mt-1">{loan.packet_barcode || loan.pledge_no}</span>
                            )}
                          </div>
                        )}

                        {ticketPrintDesign.show_terms !== false && (
                          <p className="text-[8px] leading-tight text-slate-600">{ticketPrintDesign.terms_text || t.terms}</p>
                        )}

                        <div className="flex justify-between items-end pt-3 text-[9px] font-bold gap-2">
                          {ticketPrintDesign.show_customer_signature !== false && (
                            <div className="flex items-end gap-1.5">
                              <div className="w-9 h-11 rounded border border-slate-500 bg-white flex items-center justify-center overflow-hidden p-0.5 shrink-0">
                                {loan.customerThumb ? (
                                  <img
                                    src={loan.customerThumb}
                                    alt="Borrower Thumb"
                                    className="w-full h-full object-contain contrast-125"
                                  />
                                ) : (
                                  <span className="text-[6.5px] text-slate-400">Thumb</span>
                                )}
                              </div>
                              <span>{t.borrowerSign}</span>
                            </div>
                          )}
                          {ticketPrintDesign.show_authorized_signature !== false && <span>{t.authorizedSign}</span>}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      id="MRT Gold-print-document"
                      data-printable="true"
                      data-print-format={isA5Layout ? 'a5' : 'a4'}
                      className={`printable-area ${formatPrintCls}`}
                    >
                      {ticketPrintDesign.print_layout === 'single_copy' ? (
                        renderTicketCopy('customer')
                      ) : (
                        <>
                          {/* 1. TOP: CUSTOMER COPY */}
                          {renderTicketCopy('customer')}

                          {/* SCISSOR / TEAR CUT DIVIDER */}
                          <div className="flex items-center gap-2 py-0.5 text-slate-500 select-none">
                            <Scissors className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                            <div className="flex-1 border-t-2 border-dashed border-slate-400" />
                            <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-slate-500 whitespace-nowrap">
                              {t.cutLine}
                            </span>
                            <div className="flex-1 border-t-2 border-dashed border-slate-400" />
                          </div>

                          {/* 2. MIDDLE: COMPANY COPY */}
                          {renderTicketCopy('company')}
                        </>
                      )}

                      {/* SCISSOR CUT DIVIDER FOR JEWEL POUCH POCKET SLIP */}
                      <div className="flex items-center gap-2 py-0.5 text-slate-600 select-none">
                        <Scissors className="w-3.5 h-3.5 shrink-0 text-slate-600" />
                        <div className="flex-1 border-t-2 border-dashed border-slate-500" />
                        <span className="text-[8.5px] font-mono font-extrabold uppercase tracking-widest text-slate-700 whitespace-nowrap">
                          CUT ALONG DOTTED LINE — JEWEL POUCH CUT-OUT POCKET SLIP
                        </span>
                        <div className="flex-1 border-t-2 border-dashed border-slate-500" />
                      </div>

                      {/* 3. BOTTOM: CUT-OUT JEWEL POCKET SLIP */}
                      <div className="border-2 border-dashed border-slate-800 rounded-lg p-2.5 bg-white print:p-2 space-y-2">
                        <div className="flex items-center justify-between gap-3 border-b border-slate-300 pb-2">
                          <div className="flex items-center gap-3 shrink-0">
                            {ticketPrintDesign.show_qr_code !== false && (
                              <div className="bg-white p-1 rounded-md border border-slate-300 shadow-2xs shrink-0">
                                <QrCodeCanvas
                                  value={`${typeof window !== 'undefined' ? window.location.origin : ''}/?qr=${encodeURIComponent(loan.pledge_no || '')}`}
                                  size={56}
                                  alt={`QR for ${loan.pledge_no}`}
                                />
                              </div>
                            )}
                            <div>
                              <span className="text-[8px] font-mono font-bold text-slate-500 uppercase block tracking-wider">
                                MRT GOLD STATUS / UPI QR
                              </span>
                              <span className="text-xs font-mono font-black text-slate-950 block">
                                {loan.pledge_no}
                              </span>
                              <span className="text-[9px] font-semibold text-slate-600 font-mono">
                                Date: {loan.disbursement_date}
                              </span>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-900 block truncate max-w-[280px]">
                              {effectiveCompanyName}
                            </span>
                            <span className="text-[8.5px] font-bold uppercase tracking-wider text-amber-800 block">
                              JEWEL POCKET SLIP (VAULT POUCH)
                            </span>
                            {ticketPrintDesign.show_barcode !== false && (
                              <div className="mt-0.5 inline-block">
                                <PacketBarcodeSvg
                                  code={loan.packet_barcode || loan.pledge_no}
                                  width={115}
                                  height={18}
                                />
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] leading-tight">
                          <div>
                            <span className="block text-[8px] uppercase text-slate-500 font-bold">Borrower Name &amp; ID</span>
                            <span className="font-extrabold text-slate-950 block truncate">{loan.customerName}</span>
                            <span className="font-mono text-[9px] text-slate-600 block">{loan.customerCode}</span>
                          </div>
                          <div>
                            <span className="block text-[8px] uppercase text-slate-500 font-bold">Jewel Description</span>
                            <span className="font-semibold text-slate-800 block truncate" title={loan.item_summary}>
                              {loan.item_summary || 'Gold Ornaments'}
                            </span>
                            <span className="text-[8.5px] text-slate-500 block">
                              Qty: {loan.items?.reduce((s, it) => s + Number(it.quantity || 1), 0) || 1}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[8px] uppercase text-slate-500 font-bold">Net Gold Weight</span>
                            <span className="font-mono font-black text-amber-950 text-xs block">
                              {Number(loan.net_weight || 0).toFixed(3)}g ({loan.purity_karat || '22K'})
                            </span>
                            <div className="flex items-center gap-1 text-[8.5px] font-mono text-slate-500">
                              <span>Gross: {Number(loan.gross_weight || 0).toFixed(3)}g</span>
                              {loan.weight_capture_mode === 'scale' && ticketPrintDesign.show_scale_badge !== false && (
                                <span className="text-[7.5px] font-bold text-emerald-800 bg-emerald-100 px-1 rounded">
                                  SCALE
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="block text-[8px] uppercase text-slate-500 font-bold">Loan Sanctioned</span>
                            <span className="font-mono font-black text-slate-950 text-xs block">
                              {formatCurrency(loan.loan_amount)}
                            </span>
                            <span className="text-[8.5px] font-semibold text-emerald-700 block">
                              Rate: {loan.interest_rate_monthly}%/mo
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* ================================================================= */}
          {/* MODE: BILL RECEIPT (DEDICATED PAYMENT BILL PRINT DESIGN & PREVIEW) */}
          {/* ================================================================= */}
          {activeMode === 'bill_receipt' && (() => {
            const bill = activeBillReceipt;
            if (!bill) {
              return (
                <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-xl m-4 space-y-3">
                  <Receipt className="w-10 h-10 text-slate-400 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-800">No Payment Collections Recorded Yet</h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    This loan ({loan.pledge_no}) has no payment receipts logged in history. Collect an interest payment or partial repayment to generate an official Bill Receipt.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (onOpenRepay) onOpenRepay(loan);
                    }}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Collect Payment Now</span>
                  </button>
                </div>
              );
            }

            const isThermal = billReceiptPrinterType === 'thermal_80mm';
            const prinPaid = Number(bill.principal_paid || 0);
            const intPaid = Number(bill.interest_paid || 0);
            const penPaid = Number(bill.penalty_paid || 0);
            const discPaid = Number(bill.discount_amount || 0);
            const totPaid = Number(bill.total_paid || (prinPaid + intPaid + penPaid - discPaid));
            const remPrin = Number(bill.remaining_principal !== undefined ? bill.remaining_principal : loan.principalBalance);
            const isFullSettle = bill.payment_type === 'Full Settlement' || bill.payment_type === 'full_settlement' || Boolean(bill.packet_released_from_vault);
            const isPartPrin = bill.payment_type === 'Part Principal' || bill.payment_type === 'part_principal' || bill.payment_type === 'emi_installment';

            const exportObj = {
              receipt_no: bill.receipt_no || `RCP-${bill.id || loan.pledge_no}`,
              pledge_no: loan.pledge_no,
              customer_name: loan.customerName,
              payment_date: bill.payment_date || new Date().toISOString().slice(0, 10),
              loan_date: loan.disbursement_date,
              total_days: loan.daysElapsed,
              principal_paid: prinPaid,
              interest_paid: intPaid,
              penalty_paid: penPaid,
              discount_amount: discPaid,
              total_paid: totPaid,
              remaining_principal: remPrin,
              packet_released_from_vault: isFullSettle,
              payment_mode: bill.payment_mode || 'cash'
            };

            return (
              <div className="p-3 sm:p-5 bg-slate-50/60 space-y-4">
                {/* Bill Receipt Toolbar (Hidden on print) */}
                <div className="print:hidden bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {loan.repaymentsHistory.length > 1 && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <span>Select Receipt:</span>
                        <select
                          value={bill.id || bill.receipt_no}
                          onChange={(e) => setSelectedReceiptId(e.target.value)}
                          className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900 focus:outline-none"
                        >
                          {loan.repaymentsHistory.map((r, i) => (
                            <option key={r.id || i} value={r.id || r.receipt_no}>
                              {r.receipt_no || `RCP-${i + 1}`} ({r.payment_date}) — ₹{Number(r.total_paid || 0).toLocaleString('en-IN')}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setBillReceiptPrinterType('laser_a4')}
                        className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                          billReceiptPrinterType === 'laser_a4'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        A4 Paper
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillReceiptPrinterType('thermal_80mm')}
                        className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                          billReceiptPrinterType === 'thermal_80mm'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Thermal (80mm)
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <WhatsAppShareButton
                      phone={loan.customerPhone}
                      label="WhatsApp"
                      title={`WhatsApp Payment Receipt (${bill.receipt_no || loan.pledge_no})`}
                      message={buildRepaymentReceiptMessage(bill, loan, effectiveCompany)}
                    />
                    <button
                      type="button"
                      onClick={() => exportReceiptToPDF(exportObj, effectiveCompany, { format: isThermal ? 'thermal' : 'a4' })}
                      className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Bill Receipt</span>
                    </button>
                  </div>
                </div>

                {/* The Printable Bill Receipt Document */}
                <div
                  id="MRT Gold-print-document"
                  data-printable="true"
                  className={`printable-area mx-auto bg-white text-slate-900 font-sans border border-slate-300 rounded-2xl p-5 sm:p-7 shadow-xs print:border-none print:shadow-none print:p-0 ${
                    isThermal ? 'print-thermal-receipt max-w-[360px]' : 'print-a4-receipt max-w-2xl'
                  } space-y-4`}
                >
                  {/* Company Header */}
                  <div className="text-center border-b-2 border-slate-900 pb-3">
                    <span className="text-lg sm:text-xl font-black uppercase tracking-tight text-amber-900 block">
                      {effectiveCompanyName}
                    </span>
                    <p className="text-[11px] font-bold text-slate-700">
                      Licensed Gold Pawnbrokers &bull; Regn / GST: {effectiveCompanyRegn}
                    </p>
                    <p className="text-[10px] text-slate-600">
                      {effectiveCompanyAddress} {effectiveCompanyPhone ? `| Ph: ${effectiveCompanyPhone}` : ''}
                    </p>
                    <div className="inline-block mt-2 px-3 py-0.5 bg-emerald-100 border border-emerald-400 rounded-full text-[11px] font-black uppercase text-emerald-950">
                      OFFICIAL PAYMENT BILL RECEIPT / பற்றுச் சீட்டு
                    </div>
                  </div>

                  {/* Metadata & Borrower Details Grid */}
                  <div className="grid grid-cols-2 gap-2 pb-3 border-b border-slate-200 text-xs">
                    <div className="space-y-1">
                      <div className="text-slate-500">
                        Receipt No: <strong className="font-mono text-slate-900 font-bold">{bill.receipt_no || `RCP-${bill.id || loan.pledge_no}`}</strong>
                      </div>
                      <div className="text-slate-500">
                        Payment Date: <strong className="font-mono text-slate-900">{bill.payment_date || '—'}</strong>
                      </div>
                      <div className="text-slate-500">
                        Payment Mode: <strong className="font-mono uppercase text-slate-900 font-bold">{bill.payment_mode || 'Cash'}</strong> {bill.transaction_ref ? `(${bill.transaction_ref})` : ''}
                      </div>
                    </div>
                    <div className="space-y-1 text-right">
                      <div className="text-slate-500">
                        Loan / Packet: <strong className="font-mono text-indigo-950 font-bold">{loan.pledge_no}</strong>
                      </div>
                      <div className="text-slate-500">
                        Loan Date: <strong className="font-mono text-slate-900">{loan.disbursement_date}</strong>
                      </div>
                      <div className="text-slate-500">
                        Days Elapsed: <strong className="font-mono text-slate-900">{loan.daysElapsed} Days</strong>
                      </div>
                    </div>
                  </div>

                  {/* Borrower Box */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider block">Borrower / Customer</span>
                      <strong className="text-slate-900 font-bold text-sm">{loan.customerName}</strong>
                      {loan.customerCode && <span className="text-slate-500 font-mono text-[11px]"> ({loan.customerCode})</span>}
                      {loan.customerAddress && <div className="text-[11px] text-slate-600">{loan.customerAddress}</div>}
                    </div>
                    <div className="sm:text-right">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider block">Contact Mobile</span>
                      <strong className="font-mono text-slate-800 text-xs">{loan.customerPhone || '-'}</strong>
                    </div>
                  </div>

                  {/* Payment Type Badge */}
                  <div className="p-2.5 rounded-xl border text-center font-bold text-xs uppercase tracking-wide flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-emerald-300 text-emerald-950">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {isFullSettle
                        ? 'FULL SETTLEMENT & LOAN CLOSURE / முழு கடன் தீர்வு'
                        : isPartPrin
                          ? 'PART AMOUNT / PRINCIPAL REDUCTION / அசல் வரவு'
                          : 'INTEREST PAYMENT COLLECTION / வட்டி வசூல்'}
                    </span>
                  </div>

                  {/* Financial Breakdown Table */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden text-xs">
                    <div className="bg-slate-100 font-bold text-slate-700 px-3 py-1.5 uppercase text-[10px] tracking-wider">
                      Payment Breakdown (This Bill)
                    </div>
                    <div className="p-3 space-y-1.5 font-mono">
                      <div className="flex justify-between text-slate-600">
                        <span className="font-sans">Principal Amount Paid:</span>
                        <strong className="text-slate-900">₹{prinPaid.toLocaleString('en-IN')}</strong>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span className="font-sans">Interest Amount Paid:</span>
                        <strong className="text-amber-950">₹{intPaid.toLocaleString('en-IN')}</strong>
                      </div>
                      {penPaid > 0 && (
                        <div className="flex justify-between text-rose-700">
                          <span className="font-sans">Notice / Penalty Charges:</span>
                          <strong>₹{penPaid.toLocaleString('en-IN')}</strong>
                        </div>
                      )}
                      {discPaid > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span className="font-sans">Discount / Waiver:</span>
                          <strong>- ₹{discPaid.toLocaleString('en-IN')}</strong>
                        </div>
                      )}
                      <div className="flex justify-between pt-2 border-t border-slate-300 text-sm font-black text-emerald-800">
                        <span className="font-sans font-bold">TOTAL AMOUNT COLLECTED:</span>
                        <span className="font-mono text-base">₹{totPaid.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>

                  {/* Account Balance Before / After Summary */}
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs space-y-1.5 font-mono">
                    <div className="font-sans font-bold text-blue-950 uppercase text-[10px] tracking-wider mb-1">
                      Updated Account Balances After This Payment
                    </div>
                    <div className="flex justify-between text-blue-900">
                      <span className="font-sans">Updated Remaining Principal:</span>
                      <strong className="font-bold">₹{remPrin.toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="flex justify-between text-blue-900">
                      <span className="font-sans">Updated Accrued Interest:</span>
                      <span>₹{Number(bill.remaining_interest !== undefined ? bill.remaining_interest : (isFullSettle ? 0 : Math.max(0, Number(loan.accruedInterest || 0) - intPaid))).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-blue-200 font-bold text-blue-950">
                      <span className="font-sans">Total Balance Due:</span>
                      <span>₹{(remPrin + Number(bill.remaining_interest !== undefined ? bill.remaining_interest : (isFullSettle ? 0 : Math.max(0, Number(loan.accruedInterest || 0) - intPaid)))).toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  {/* Vault Gold Status */}
                  <div className={`p-2.5 rounded-xl border text-xs font-semibold ${
                    isFullSettle
                      ? 'bg-emerald-100/70 border-emerald-300 text-emerald-950 font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}>
                    {isFullSettle ? (
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>GOLD PACKET RELEASED &amp; DELIVERED FROM VAULT TO BORROWER</span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[11px]">
                        <span>Gold Status: <strong>{loan.totalItemsCount || (loan.items || []).length} Ornament(s)</strong> safely retained in vault.</span>
                        <span className="font-mono text-amber-900 font-bold">{Number(loan.totalNetWeight || loan.net_weight || 0).toFixed(2)}g Net</span>
                      </div>
                    )}
                  </div>

                  {/* Signatures */}
                  <div className="grid grid-cols-2 gap-6 pt-6 border-t border-slate-300 text-xs">
                    <div className="text-center space-y-8">
                      {bill.release_signature_url ? (
                        <img src={bill.release_signature_url} alt="Borrower signature" className="h-10 mx-auto object-contain" />
                      ) : (
                        <div className="h-10"></div>
                      )}
                      <div className="border-t border-dashed border-slate-400 pt-1 font-bold text-slate-700">
                        Borrower / Payer Signature
                      </div>
                    </div>
                    <div className="text-center space-y-8">
                      <div className="h-10"></div>
                      <div className="border-t border-dashed border-slate-400 pt-1 font-bold text-slate-700">
                        Authorized Cashier / Manager Signature
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ================================================================= */}
          {/* MODE 3: INTEREST NOTICE (PRINTABLE DEMAND NOTICE)                 */}
          {/* ================================================================= */}
          {activeMode === 'interest_notice' && (
            <div className="p-4 sm:p-6 space-y-5 bg-white">
              {/* Editable Notice Controls (Hidden on Print) */}
              <div className="print:hidden bg-amber-50/70 border border-amber-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-amber-950 mb-1">Notice Issue Date</label>
                  <input
                    type="date"
                    value={interestNoticeDate}
                    onChange={(e) => setInterestNoticeDate(e.target.value)}
                    className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-amber-950 mb-1">Payment Due Deadline</label>
                  <input
                    type="date"
                    value={interestDeadlineDate}
                    onChange={(e) => setInterestDeadlineDate(e.target.value)}
                    className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-amber-950 mb-1">Additional Notice Note</label>
                  <input
                    type="text"
                    value={interestNoticeRemarks}
                    onChange={(e) => setInterestNoticeRemarks(e.target.value)}
                    className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-slate-900"
                  />
                </div>
              </div>

              {/* Printable Interest Notice */}
              <div id="MRT Gold-print-document" data-printable="true" className="printable-area print-a4-receipt max-w-3xl mx-auto bg-white text-slate-900 font-sans border border-slate-300 rounded-xl p-6 sm:p-8 shadow-2xs print:border-none print:shadow-none print:p-0 space-y-5">
                <div className="text-center border-b-2 border-slate-900 pb-4">
                  <span className="text-xl font-black uppercase tracking-tight text-amber-800 block">
                    {effectiveCompanyName}
                  </span>
                  <p className="text-xs font-bold text-slate-700 mt-0.5">
                    Tamil Nadu Pawn Brokers Regn / GST: {effectiveCompanyRegn}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {effectiveCompanyAddress} | Ph: {effectiveCompanyPhone}
                  </p>
                  <div className="inline-block mt-3 px-4 py-1 bg-amber-100 border border-amber-400 rounded text-xs font-black uppercase text-amber-950">
                    INTEREST DUE DEMAND NOTICE / வட்டி நிலுவை அறிவிப்பு
                  </div>
                </div>

                <div className="flex flex-wrap justify-between gap-2 text-xs font-mono border-b border-slate-200 pb-3">
                  <span>
                    Notice Ref: <strong>INT-NTC-{loan.pledge_no}</strong>
                  </span>
                  <span>
                    Date: <strong>{interestNoticeDate}</strong>
                  </span>
                </div>

                <div className="text-xs space-y-1">
                  <p className="font-bold uppercase text-[10px] text-slate-500">To Borrower:</p>
                  <p className="font-extrabold text-sm text-slate-950">
                    {loan.customerName} ({loan.customerCode})
                  </p>
                  {loan.customerRelative && <p className="text-slate-700">{loan.customerRelative}</p>}
                  <p className="text-slate-700">{loan.customerAddress}</p>
                  <p className="font-mono text-slate-800">Mobile: {loan.customerPhone}</p>
                </div>

                <div className="text-xs space-y-2 leading-relaxed">
                  <p className="font-bold text-slate-900">
                    Sub: Reminder &amp; Demand Notice for Accrued Gold Loan Interest &mdash; Pledge No: {loan.pledge_no}
                  </p>
                  <p className="text-slate-700">
                    Dear Sir / Madam, this is to inform you that interest has accrued on your gold ornament loan account held with us under Pledge Ticket <strong>{loan.pledge_no}</strong> dated <strong>{loan.disbursement_date}</strong>. The statement of dues as on <strong>{interestNoticeDate}</strong> is summarized below:
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border border-slate-300">
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-semibold text-slate-700 w-1/2">Pledge / Packet Number</td>
                        <td className="p-2.5 font-mono font-bold text-slate-950">{loan.pledge_no}</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-semibold text-slate-700">Pledged Gold Ornaments &amp; Net Weight</td>
                        <td className="p-2.5 font-semibold text-slate-900">
                          {loan.item_summary || 'Gold Ornaments'} ({Number(loan.net_weight || 0).toFixed(3)}g, {loan.purity_karat || '22K'})
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-semibold text-slate-700">Loan Maturity / Due Date</td>
                        <td className="p-2.5 font-mono font-bold text-red-700">{loan.due_date}</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-semibold text-slate-700">Applicable Interest Rate</td>
                        <td className="p-2.5 font-mono font-semibold text-slate-900">{loan.interest_rate_monthly}% per month ({loan.scheme_name || 'Standard Monthly'})</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-semibold text-slate-700">Outstanding Principal Balance</td>
                        <td className="p-2.5 font-mono font-bold text-slate-900">{formatCurrency(loan.principalBalance)}</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-amber-50 font-bold text-amber-950">Accrued Interest Payable Immediately</td>
                        <td className="p-2.5 bg-amber-50 font-mono font-black text-amber-950 text-sm">{formatCurrency(loan.accruedInterest)}</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-100 font-extrabold text-slate-950">Total Outstanding (Principal + Interest)</td>
                        <td className="p-2.5 bg-slate-100 font-mono font-black text-slate-950 text-sm">{formatCurrency(loan.totalPayable)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3.5 text-xs text-slate-800 space-y-1.5 leading-relaxed">
                  <p>
                    <strong>Payment Deadline:</strong> You are requested to remit at least the accrued interest of <strong>{formatCurrency(loan.accruedInterest)}</strong> on or before <strong>{interestDeadlineDate}</strong> at our branch counter or via approved UPI/Bank Transfer quoting your Pledge No <strong>{loan.pledge_no}</strong>.
                  </p>
                  <p className="text-slate-700">{interestNoticeRemarks}</p>
                  <p className="text-[11px] text-slate-600 pt-1">
                    குறிப்பு: தங்க அடகு கடன் எண் <strong>{loan.pledge_no}</strong>-க்கான நிலுவை வட்டியை <strong>{interestDeadlineDate}</strong> தேதிக்குள் செலுத்தி அபராத வட்டியை தவிர்க்குமாறு கேட்டுக்கொள்கிறோம்.
                  </p>
                </div>

                <div className="pt-10 flex items-end justify-between text-xs">
                  <div className="text-[11px] text-slate-500">
                    <p>Note: Ignore if payment has already been made.</p>
                    <p>Bring original Pledge Ticket for full redemption.</p>
                  </div>
                  <div className="text-center min-w-[200px]">
                    <div className="border-t border-slate-800 pt-1.5 font-bold text-slate-900">
                      For MRT GOLD GOLD FINANCE
                    </div>
                    <span className="text-[10px] text-slate-500 block">Branch Manager / Authorized Signatory</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* MODE 4: AUCTION NOTICE (PRINTABLE STATUTORY AUCTION WARNING)      */}
          {/* ================================================================= */}
          {activeMode === 'auction_notice' && (
            <div className="p-4 sm:p-6 space-y-5 bg-white">
              {/* Editable Auction Controls (Hidden on Print) */}
              <div className="print:hidden bg-red-50/60 border border-red-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-red-950 mb-1">Notice Date</label>
                  <input
                    type="date"
                    value={auctionNoticeDate}
                    onChange={(e) => setAuctionNoticeDate(e.target.value)}
                    className="w-full bg-white border border-red-200 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-red-950 mb-1">Proposed Auction Date</label>
                  <input
                    type="date"
                    value={auctionScheduledDate}
                    onChange={(e) => setAuctionScheduledDate(e.target.value)}
                    className="w-full bg-white border border-red-200 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-red-950 mb-1">Auction Time</label>
                  <input
                    type="text"
                    value={auctionScheduledTime}
                    onChange={(e) => setAuctionScheduledTime(e.target.value)}
                    className="w-full bg-white border border-red-200 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-red-950 mb-1">Notice &amp; Auction Charges (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={auctionNoticeCharges}
                    onChange={(e) => setAuctionNoticeCharges(Number(e.target.value))}
                    className="w-full bg-white border border-red-200 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="block font-bold text-red-950 mb-1">Public Auction Venue</label>
                  <input
                    type="text"
                    value={auctionVenue}
                    onChange={(e) => setAuctionVenue(e.target.value)}
                    className="w-full bg-white border border-red-200 rounded-lg px-2.5 py-1.5 text-slate-900"
                  />
                </div>
              </div>

              {/* Printable Statutory Auction Notice */}
              <div id="MRT Gold-print-document" data-printable="true" className="printable-area print-a4-receipt max-w-3xl mx-auto bg-white text-slate-900 font-sans border border-slate-300 rounded-xl p-6 sm:p-8 shadow-2xs print:border-none print:shadow-none print:p-0 space-y-5">
                <div className="text-center border-b-2 border-slate-900 pb-4">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-red-700 block mb-1">
                    BY REGISTERED POST WITH ACKNOWLEDGEMENT DUE (RPAD) / STATUTORY NOTICE
                  </span>
                  <span className="text-xl font-black uppercase tracking-tight text-amber-800 block">
                    {effectiveCompanyName}
                  </span>
                  <p className="text-xs font-bold text-slate-700 mt-0.5">
                    Licensed Pawnbrokers &bull; Regn / GST: {effectiveCompanyRegn}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {effectiveCompanyAddress} | Ph: {effectiveCompanyPhone}
                  </p>
                  <div className="inline-block mt-3 px-4 py-1 bg-red-50 border border-red-400 rounded text-xs font-black uppercase text-red-900">
                    FINAL NOTICE BEFORE PUBLIC GOLD AUCTION / இறுதி ஏல அறிவிப்பு
                  </div>
                </div>

                <div className="flex flex-wrap justify-between gap-2 text-xs font-mono border-b border-slate-200 pb-3">
                  <span>
                    Auction Notice Ref: <strong>AUC-NTC-{loan.pledge_no}</strong>
                  </span>
                  <span>
                    Date of Notice: <strong>{auctionNoticeDate}</strong>
                  </span>
                </div>

                <div className="text-xs space-y-1">
                  <p className="font-bold uppercase text-[10px] text-slate-500">To Borrower:</p>
                  <p className="font-extrabold text-sm text-slate-950">
                    {loan.customerName} ({loan.customerCode})
                  </p>
                  {loan.customerRelative && <p className="text-slate-700">{loan.customerRelative}</p>}
                  <p className="text-slate-700">{loan.customerAddress}</p>
                  <p className="font-mono text-slate-800">Mobile: {loan.customerPhone}</p>
                </div>

                <div className="text-xs space-y-2 leading-relaxed">
                  <p className="font-bold text-red-900">
                    Sub: Final Statutory Warning Notice for Public Auction of Pledged Gold Ornaments &mdash; Pledge No: {loan.pledge_no}
                  </p>
                  <p className="text-slate-700">
                    Take notice that you availed a gold loan under Pledge No. <strong>{loan.pledge_no}</strong> on <strong>{loan.disbursement_date}</strong> with a scheduled maturity date of <strong>{loan.due_date}</strong>. Despite previous reminders, the principal and accrued interest remain unpaid.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border border-slate-300">
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-semibold text-slate-700 w-1/2">Pledge / Packet Number</td>
                        <td className="p-2.5 font-mono font-bold text-slate-950">{loan.pledge_no}</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-semibold text-slate-700">Pledged Ornaments &amp; Certified Net Weight</td>
                        <td className="p-2.5 font-semibold text-slate-900">
                          {loan.item_summary || 'Gold Ornaments'} &mdash; Net {Number(loan.net_weight || 0).toFixed(3)}g ({loan.purity_karat || '22K'})
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-semibold text-slate-700">Principal Balance Outstanding</td>
                        <td className="p-2.5 font-mono font-bold text-slate-900">{formatCurrency(loan.principalBalance)}</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-semibold text-slate-700">Accrued Interest Due</td>
                        <td className="p-2.5 font-mono font-bold text-amber-900">{formatCurrency(loan.accruedInterest)}</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-semibold text-slate-700">Statutory Notice &amp; Publication Charges</td>
                        <td className="p-2.5 font-mono font-semibold text-slate-800">{formatCurrency(auctionNoticeCharges)}</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-red-50 font-extrabold text-red-950">Total Redemption Amount Payable</td>
                        <td className="p-2.5 bg-red-50 font-mono font-black text-red-900 text-sm">{formatCurrency(auctionTotalPayable)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Scheduled Auction Details Box */}
                <div className="bg-red-50/70 border border-red-300 rounded-lg p-4 text-xs space-y-1.5">
                  <p className="font-extrabold text-red-950 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-700" />
                    Scheduled Public Auction Details (In Case of Non-Redemption)
                  </p>
                  <p className="text-slate-800">
                    <strong>Auction Date &amp; Time:</strong> <span className="font-mono font-bold">{auctionScheduledDate} at {auctionScheduledTime}</span>
                  </p>
                  <p className="text-slate-800">
                    <strong>Auction Venue:</strong> {auctionVenue}
                  </p>
                  <p className="text-slate-700 pt-1 leading-relaxed">
                    If the full redemption amount of <strong>{formatCurrency(auctionTotalPayable)}</strong> (plus applicable interest up to date of settlement) is not remitted before the scheduled auction date, the pledged gold ornaments shall be sold by public auction under the Pawn Brokers Act without further notice. Any surplus proceeds after adjusting dues and auction expenses shall be refunded; any shortfall remains recoverable.
                  </p>
                  <p className="text-[11px] text-slate-700 pt-1">
                    இறுதி அறிவிப்பு: மேற்குறிப்பிட்ட தொகையை <strong>{auctionScheduledDate}</strong> தேதிக்கு முன்னதாக செலுத்தி நகைகளை மீட்கத் தவறினால், சட்டப்படி பகிரங்க ஏலத்தில் விற்கப்படும் என்பதை இதன் மூலம் தெரிவித்துக் கொள்கிறோம்.
                  </p>
                </div>

                <div className="pt-10 flex items-end justify-between text-xs">
                  <div className="text-[11px] text-slate-500">
                    <p>Mode of Dispatch: Registered Post / Hand Delivery</p>
                    <p>Copy retained in Branch Statutory Auction Register</p>
                  </div>
                  <div className="text-center min-w-[210px]">
                    <div className="border-t border-slate-800 pt-1.5 font-bold text-slate-900">
                      Authorized Auction Officer / MRT GOLD
                    </div>
                    <span className="text-[10px] text-slate-500 block">Branch Manager Signature &amp; Official Seal</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full-Size Image Lightbox */}
      {lightboxImage && (
        <div
          className="print:hidden fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative bg-white rounded-2xl p-3 max-w-2xl w-full shadow-2xl border border-slate-200 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-slate-800">{lightboxImage.caption}</span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                title="Close image preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.caption}
              className="w-full max-h-[75vh] object-contain rounded-xl bg-slate-50 border border-slate-100"
            />
          </div>
        </div>
      )}
      {/* Payment Receipt Edit / Cancel / Audit Modal (Exclusively in Loan Full View) */}
      {activeReceiptModal && (
        <BillEditCancelModal
          bill={activeReceiptModal.bill}
          mode={activeReceiptModal.mode}
          onClose={() => setActiveReceiptModal(null)}
          onSuccess={handleReceiptActionSuccess}
        />
      )}
    </div>
  );
}
