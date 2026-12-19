import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  X,
  ChevronRight,
  ArrowLeft,
  Settings,
  Bookmark,
  Trash2,
  Save,
  RefreshCw,
  Layers,
  Database,
  Building2,
  Coins,
  HardDriveDownload,
  Check
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { api } from '../services/api.js';

// Target fields definition for Loan Entry Data Import
const LOAN_TARGET_FIELDS = [
  { key: 'customer_name', label: 'Customer Name', mandatory: true, aliases: ['customer name', 'customer', 'borrower', 'borrower name', 'client', 'name', 'full name'] },
  { key: 'customer_phone', label: 'Mobile / Phone', mandatory: true, aliases: ['mobile', 'phone', 'contact', 'customer phone', 'mobile number', 'phone no', 'cell'] },
  { key: 'loan_amount', label: 'Principal / Loan Amount', mandatory: true, aliases: ['principal', 'loan amount', 'principal amount', 'amount', 'sanction amount', 'advance'] },
  { key: 'pledge_no', label: 'Loan / Pledge No', mandatory: false, aliases: ['loan no', 'pledge no', 'packet no', 'ticket no', 'pawn no', 'loan number', 'account no'] },
  { key: 'loan_date', label: 'Loan Date', mandatory: false, aliases: ['loan date', 'date', 'disbursement date', 'issue date', 'pledge date', 'start date'] },
  { key: 'interest_rate', label: 'Interest Rate (%/mo)', mandatory: false, aliases: ['interest rate', 'rate', 'rate pm', 'interest %', 'monthly rate', 'roi'] },
  { key: 'tenure_months', label: 'Tenure (Months)', mandatory: false, aliases: ['tenure', 'months', 'period', 'duration', 'tenure months'] },
  { key: 'loan_repayment_type', label: 'Repayment Type (Interest/EMI)', mandatory: false, aliases: ['repayment type', 'loan type', 'type', 'scheme type', 'mode'] },
  { key: 'scheme_name', label: 'Scheme Name / Code', mandatory: false, aliases: ['scheme', 'scheme name', 'scheme code', 'plan'] },
  { key: 'interest_method', label: 'Interest Method (Post/Pre)', mandatory: false, aliases: ['interest method', 'method', 'post/pre', 'pre interest', 'advance interest'] },
  { key: 'doc_fee', label: 'Doc Fee (Document Charges)', mandatory: false, aliases: ['doc fee', 'doc charges', 'document fee', 'documentation'] },
  { key: 'appraisal_fee', label: 'Appraisal Fee', mandatory: false, aliases: ['appraisal fee', 'valuation fee', 'appraiser charges', 'appraisal'] },
  { key: 'ornaments', label: 'Jewel Items / Description', mandatory: false, aliases: ['jewel items', 'items', 'ornaments', 'description', 'jewellery', 'gold items'] },
  { key: 'gross_weight', label: 'Gross Weight (Grams)', mandatory: false, aliases: ['gross weight', 'gross wt', 'gross', 'gwt', 'total weight'] },
  { key: 'net_weight', label: 'Net Weight (Grams)', mandatory: false, aliases: ['net weight', 'net wt', 'net', 'nwt', 'gold weight'] },
  { key: 'purity', label: 'Purity (e.g. 22K)', mandatory: false, aliases: ['purity', 'karat', 'carat', 'gold purity', 'touch'] },
  { key: 'damage_remarks', label: 'Damage / Item Remarks', mandatory: false, aliases: ['damage', 'damage remarks', 'condition', 'remarks', 'item remarks', 'notes'] },
  { key: 'due_date', label: 'Due Date', mandatory: false, aliases: ['due date', 'expiry date', 'maturity date', 'end date'] },
  { key: 'customer_code', label: 'Customer Code / ID', mandatory: false, aliases: ['customer code', 'cust code', 'customer id', 'client id', 'cid'] },
  { key: 'customer_address', label: 'Customer Address', mandatory: false, aliases: ['address', 'customer address', 'street', 'city', 'location'] },
  { key: 'customer_aadhaar', label: 'Aadhaar / ID Proof', mandatory: false, aliases: ['aadhaar', 'aadhar', 'id proof', 'uid', 'identity'] },
  { key: 'current_principal_balance', label: 'Pending Principal Balance', mandatory: false, aliases: ['pending principal', 'principal balance', 'current balance', 'balance principal'] },
  { key: 'current_interest_balance', label: 'Pending Interest Balance', mandatory: false, aliases: ['pending interest', 'accrued interest', 'due interest', 'interest balance'] }
];

// Target fields definition for Repledge Data Import
const REPLEDGE_TARGET_FIELDS = [
  { key: 'bank_name', label: 'Associate Bank / NBFC Name', mandatory: true, aliases: ['bank name', 'bank', 'associate bank', 'institution', 'lender', 'nbfc'] },
  { key: 'bank_loan_amount', label: 'Bank Principal / Sanction Amount', mandatory: true, aliases: ['bank loan amount', 'sanction amount', 'bank principal', 'refinance amount', 'loan amount', 'principal'] },
  { key: 'repledge_no', label: 'Repledge No / Bank Ref No', mandatory: false, aliases: ['repledge no', 'bank ref', 'bank loan ref no', 'account no', 'ref no', 'refinance no'] },
  { key: 'repledge_date', label: 'Repledge Date', mandatory: false, aliases: ['repledge date', 'date', 'sanction date', 'start date'] },
  { key: 'pledged_in_name', label: 'Pledged In Whose Name', mandatory: false, aliases: ['pledged in name', 'pledger name', 'borrower name', 'handler', 'holder'] },
  { key: 'bank_interest_rate_pa', label: 'Bank Interest Rate (% p.a.)', mandatory: false, aliases: ['bank rate', 'bank interest rate', 'rate pa', 'interest rate pa', 'annual rate'] },
  { key: 'linked_pledge_no', label: 'Linked Pawn / Packet No', mandatory: false, aliases: ['linked pledge no', 'pledge no', 'packet no', 'pawn no', 'customer pledge no'] },
  { key: 'items_description', label: 'Jewel Ornaments Summary', mandatory: false, aliases: ['items description', 'items', 'ornaments', 'jewel summary', 'description'] },
  { key: 'gross_weight', label: 'Gross Weight (Grams)', mandatory: false, aliases: ['gross weight', 'gross wt', 'gwt', 'gross'] },
  { key: 'net_weight', label: 'Net Weight (Grams)', mandatory: false, aliases: ['net weight', 'net wt', 'nwt', 'gold weight'] },
  { key: 'bank_due_date', label: 'Bank Due Date', mandatory: false, aliases: ['bank due date', 'due date', 'expiry date', 'maturity date'] },
  { key: 'handled_by', label: 'Handled By (Staff Name)', mandatory: false, aliases: ['handled by', 'staff', 'in charge', 'employee'] },
  { key: 'bank_branch', label: 'Bank Branch Name', mandatory: false, aliases: ['bank branch', 'branch', 'bank location'] }
];

export default function DataImportModal({
  isOpen,
  onClose,
  type = 'loan', // 'loan' | 'repledge'
  companyId = null,
  onImportSuccess
}) {
  const targetFields = type === 'repledge' ? REPLEDGE_TARGET_FIELDS : LOAN_TARGET_FIELDS;
  const storagePresetKey = `MRT Gold_mapping_presets_${type}`;

  const [step, setStep] = useState(1); // 1: Upload, 2: Map Headers, 3: Preview, 4: Complete
  const [fileName, setFileName] = useState('');
  const [fileHeaders, setFileHeaders] = useState([]);
  const [rawRows, setRawRows] = useState([]);
  const [headerMapping, setHeaderMapping] = useState({});
  const [customHeaderInputs, setCustomHeaderInputs] = useState({}); // fieldKey -> custom string

  // Presets
  const [presets, setPresets] = useState({});
  const [selectedPresetName, setSelectedPresetName] = useState('');
  const [newPresetName, setNewPresetName] = useState('');
  const [showSavePresetInput, setShowSavePresetInput] = useState(false);

  // Preview & Validation
  const [skipInvalidRows, setSkipInvalidRows] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');

  const fileInputRef = useRef(null);

  // Load Presets from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(storagePresetKey);
      if (stored) {
        setPresets(JSON.parse(stored));
      }
    } catch {
      // ignore
    }
  }, [storagePresetKey]);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setFileName('');
      setFileHeaders([]);
      setRawRows([]);
      setHeaderMapping({});
      setCustomHeaderInputs({});
      setImportResult(null);
      setImportError('');
      setImportProgress(0);
    }
  }, [isOpen, type]);

  // Download Sample Template (both CSV and Excel supported)
  const handleDownloadSample = (format = 'xlsx') => {
    let headers = [];
    let sampleData = [];

    if (type === 'loan') {
      headers = [
        'Customer Name', 'Mobile Number', 'Principal Amount', 'Loan No', 'Loan Date',
        'Interest Rate %/mo', 'Tenure Months', 'Repayment Type', 'Scheme Name', 'Interest Method',
        'Doc Fee', 'Appraisal Fee', 'Jewel Items', 'Gross Weight', 'Net Weight',
        'Purity', 'Damage Remarks', 'Due Date', 'Customer Address', 'Customer Aadhaar'
      ];
      sampleData = [
        [
          'K. Rajesh Kumar', '+91 98401 23456', 50000, 'PKT-2026-0101', '2026-11-20',
          1.5, 12, 'interest', 'Standard Gold Scheme', 'post',
          50, 100, 'Gold Necklace & 2 Bangles', 24.5, 22.0,
          '22K (916)', 'Good Condition / Standard Hallmarked', '2027-11-20', 'T. Nagar, Chennai', '4589 1234 5678'
        ],
        [
          'M. Anitha Sundaram', '+91 98765 43210', 75000, 'PKT-2026-0102', '2026-11-22',
          1.25, 6, 'emi', 'Flexible Step-Up', 'post',
          50, 150, 'Gold Ring & Chain', 32.0, 30.5,
          '22K (916)', 'Minor Hook Dent / Good Purity', '2027-05-22', 'Mylapore, Chennai', '8912 3456 7890'
        ]
      ];
    } else {
      headers = [
        'Bank Name', 'Bank Principal', 'Repledge No', 'Repledge Date', 'Pledged In Name',
        'Bank Rate PA', 'Linked Pawn No', 'Jewel Items', 'Gross Weight', 'Net Weight',
        'Bank Due Date', 'Handled By', 'Bank Branch'
      ];
      sampleData = [
        [
          'State Bank of India', 120000, 'RPL-SBI-2026-001', '2026-11-20', 'Director Rajesh Verma',
          8.5, 'PKT-2026-0001', 'Gold Necklaces 2 Nos', 55.0, 52.5,
          '2027-11-20', 'Staff Suresh Kumar', 'T. Nagar Branch'
        ],
        [
          'Indian Bank', 85000, 'RPL-IND-2026-002', '2026-11-22', 'Staff Authorized',
          8.75, 'PKT-2026-0002', 'Gold Bangles 4 Nos', 38.0, 36.0,
          '2027-05-22', 'Staff Ramesh Babu', 'Mount Road Branch'
        ]
      ];
    }

    const titlePrefix = type === 'loan' ? 'MRT Gold_Loan_Import_Template' : 'MRT Gold_Repledge_Import_Template';

    if (format === 'csv') {
      const csvRows = [headers.join(','), ...sampleData.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))];
      const blob = new Blob([csvRows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${titlePrefix}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      // Excel .xlsx
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleData]);
      XLSX.utils.book_append_sheet(wb, ws, 'Sample_Import');
      XLSX.writeFile(wb, `${titlePrefix}.xlsx`);
    }
  };

  // Handle file selection and parsing
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setImportError('');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];

        // Parse rows as raw objects
        const rawJson = XLSX.utils.sheet_to_json(sheet, { defval: '' });
        if (rawJson.length === 0) {
          setImportError('The selected spreadsheet contains no data rows.');
          return;
        }

        // Extract detected header names
        const detectedHeaders = Object.keys(rawJson[0]);
        setFileHeaders(detectedHeaders);
        setRawRows(rawJson);

        // Smart auto-detection by fuzzy matching
        const initialMapping = {};
        targetFields.forEach((tf) => {
          const matchedHeader = detectedHeaders.find((h) => {
            const hClean = h.trim().toLowerCase();
            return (
              hClean === tf.label.toLowerCase() ||
              hClean === tf.key.toLowerCase() ||
              tf.aliases.some((alias) => hClean === alias || hClean.includes(alias))
            );
          });
          if (matchedHeader) {
            initialMapping[tf.key] = matchedHeader;
          }
        });

        setHeaderMapping(initialMapping);
        setStep(2);
      } catch (err) {
        console.error('File parse error:', err);
        setImportError('Failed to parse file: ' + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Save Mapping Preset
  const handleSavePreset = () => {
    const name = newPresetName.trim();
    if (!name) return;
    const updated = {
      ...presets,
      [name]: {
        mapping: headerMapping,
        customHeaders: customHeaderInputs,
        timestamp: new Date().toISOString()
      }
    };
    setPresets(updated);
    try {
      localStorage.setItem(storagePresetKey, JSON.stringify(updated));
    } catch {
      // ignore
    }
    setSelectedPresetName(name);
    setNewPresetName('');
    setShowSavePresetInput(false);
  };

  // Load Mapping Preset
  const handleLoadPreset = (name) => {
    setSelectedPresetName(name);
    if (!name || !presets[name]) return;
    const preset = presets[name];
    setHeaderMapping(preset.mapping || {});
    setCustomHeaderInputs(preset.customHeaders || {});
  };

  // Delete Mapping Preset
  const handleDeletePreset = (name) => {
    const updated = { ...presets };
    delete updated[name];
    setPresets(updated);
    try {
      localStorage.setItem(storagePresetKey, JSON.stringify(updated));
    } catch {
      // ignore
    }
    if (selectedPresetName === name) {
      setSelectedPresetName('');
    }
  };

  // Build validated preview data
  const previewData = useMemo(() => {
    if (rawRows.length === 0) return { rows: [], validCount: 0, errorCount: 0, warningCount: 0 };

    let validCount = 0;
    let errorCount = 0;
    let warningCount = 0;

    const rows = rawRows.map((rawRow, idx) => {
      const mapped = {};
      const rowErrors = [];
      const rowWarnings = [];

      targetFields.forEach((tf) => {
        const sourceHeader = headerMapping[tf.key] || customHeaderInputs[tf.key];
        const val = sourceHeader ? rawRow[sourceHeader] : '';
        mapped[tf.key] = val !== undefined && val !== null ? String(val).trim() : '';
      });

      // Validation Rules
      if (type === 'loan') {
        if (!mapped.customer_name) rowErrors.push('Missing Customer Name');
        const amt = Number(mapped.loan_amount);
        if (!mapped.loan_amount || Number.isNaN(amt) || amt <= 0) {
          rowErrors.push('Invalid Principal Amount');
        }
        if (!mapped.customer_phone) rowWarnings.push('Phone number empty (will use default)');
        if (!mapped.scheme_name) rowWarnings.push('Scheme empty (will use default scheme)');
      } else {
        if (!mapped.bank_name) rowErrors.push('Missing Bank Name');
        const amt = Number(mapped.bank_loan_amount);
        if (!mapped.bank_loan_amount || Number.isNaN(amt) || amt <= 0) {
          rowErrors.push('Invalid Bank Loan Amount');
        }
        if (!mapped.repledge_no) rowWarnings.push('Repledge No empty (auto-generated)');
      }

      const isValid = rowErrors.length === 0;
      if (isValid) {
        validCount++;
        if (rowWarnings.length > 0) warningCount++;
      } else {
        errorCount++;
      }

      return {
        _rowIndex: idx + 1,
        _isValid: isValid,
        _errors: rowErrors,
        _warnings: rowWarnings,
        ...mapped
      };
    });

    return { rows, validCount, errorCount, warningCount };
  }, [rawRows, headerMapping, customHeaderInputs, targetFields, type]);

  // Execute Import
  const handleExecuteImport = async () => {
    const importableRows = skipInvalidRows
      ? previewData.rows.filter((r) => r._isValid)
      : previewData.rows;

    if (importableRows.length === 0) {
      setImportError('No valid rows found to import.');
      return;
    }

    setIsImporting(true);
    setImportError('');
    setImportProgress(25);

    try {
      // Check offline status
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        // Save to offline queue
        const existingQueue = JSON.parse(localStorage.getItem('MRT Gold_offline_import_queue') || '[]');
        const queueEntry = {
          type,
          companyId,
          timestamp: new Date().toISOString(),
          records: importableRows
        };
        existingQueue.push(queueEntry);
        localStorage.setItem('MRT Gold_offline_import_queue', JSON.stringify(existingQueue));

        setImportResult({
          success: true,
          offlineQueued: true,
          imported_count: importableRows.length,
          message: `${importableRows.length} records safely queued offline in local storage. Will automatically sync to server when connection resumes.`
        });
        setStep(4);
        if (onImportSuccess) onImportSuccess();
        return;
      }

      setImportProgress(60);

      let res;
      if (type === 'loan') {
        res = await api.batchImportPledges(importableRows, companyId);
      } else {
        res = await api.batchImportRepledges(importableRows, companyId);
      }

      setImportProgress(100);
      setImportResult(res);
      setStep(4);

      if (onImportSuccess) onImportSuccess();
    } catch (err) {
      console.error('Import execution error:', err);
      setImportError(err.message || 'Failed to complete data import.');
    } finally {
      setIsImporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#050E23]/80 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl bg-white rounded-3xl shadow-[0_25px_70px_-15px_rgba(4,13,30,0.65)] border border-amber-300/40 overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Ribbon */}
        <div className="bg-gradient-to-r from-[#071738] via-[#0D2456] to-[#0A1A3E] px-6 py-5 text-white flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-300 p-0.5 shadow-md shadow-amber-500/30 shrink-0">
              <div className="w-full h-full bg-[#071738] rounded-[14px] flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5 text-amber-400" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="import-modal-title" className="text-lg font-black tracking-tight text-white">
                  {type === 'loan' ? 'Import Loan & Pledge Data' : 'Import Bank Repledge Data'}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950">
                  CSV / Excel (.xlsx)
                </span>
              </div>
              <p className="text-xs text-slate-300/90 font-medium">
                Upload spreadsheets with custom column mapping, real-time ledger accounting, and dashboard sync
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close import dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between text-xs font-bold shrink-0">
          {[
            { num: 1, label: 'Upload File' },
            { num: 2, label: 'Custom Header Mapping' },
            { num: 3, label: 'Preview & Validate' },
            { num: 4, label: 'Sync Complete' }
          ].map((s, idx, arr) => (
            <React.Fragment key={s.num}>
              <div
                className={`flex items-center gap-2 ${
                  step === s.num
                    ? 'text-[#071738]'
                    : step > s.num
                      ? 'text-emerald-700'
                      : 'text-slate-400'
                }`}
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${
                    step === s.num
                      ? 'bg-[#071738] text-amber-300 ring-2 ring-amber-400/40'
                      : step > s.num
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {step > s.num ? <Check className="w-3.5 h-3.5" /> : s.num}
                </div>
                <span className="hidden sm:inline">{s.label}</span>
              </div>
              {idx < arr.length - 1 && (
                <div className={`flex-1 h-0.5 mx-2 ${step > s.num ? 'bg-emerald-500' : 'bg-slate-200'}`} />
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {importError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-red-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{importError}</span>
            </div>
          )}

          {/* STEP 1: UPLOAD & TEMPLATE DOWNLOAD */}
          {step === 1 && (
            <div className="space-y-6">
              {/* Sample Template Download Card */}
              <div className="p-5 rounded-2xl bg-amber-50/60 border border-amber-300/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-[#071738] flex items-center gap-1.5">
                    <Download className="w-4 h-4 text-amber-600" />
                    Download Standard Sample Template
                  </h3>
                  <p className="text-xs text-slate-600">
                    Use our verified template with pre-labeled headers and sample values, or import your existing system&apos;s custom file.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadSample('xlsx')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-amber-100 text-slate-900 border border-amber-300 text-xs font-bold transition-all shadow-xs cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Download Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSample('csv')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-amber-100 text-slate-900 border border-amber-300 text-xs font-bold transition-all shadow-xs cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-blue-600" />
                    <span>Download CSV</span>
                  </button>
                </div>
              </div>

              {/* Drag & Drop File Picker */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-amber-500 rounded-3xl p-10 text-center space-y-3 bg-slate-50/60 hover:bg-amber-50/20 transition-all cursor-pointer group"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv, .xlsx, .xls"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center mx-auto text-amber-600 group-hover:scale-105 transition-transform">
                  <Upload className="w-7 h-7" />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-[#071738]">
                    Click to select or drag and drop your spreadsheet
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports Microsoft Excel (.xlsx, .xls) and CSV files up to 25 MB
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-600 text-[11px] font-bold">
                  <span>Custom column headers are supported and mapped in Step 2</span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: CUSTOM HEADER MAPPING & PRESETS */}
          {step === 2 && (
            <div className="space-y-6">
              {/* Top Preset Management Bar */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-amber-600" />
                  <span className="font-extrabold text-[#071738]">Mapping Presets:</span>
                  <select
                    value={selectedPresetName}
                    onChange={(e) => handleLoadPreset(e.target.value)}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="">-- Select Saved Preset --</option>
                    {Object.keys(presets).map((pName) => (
                      <option key={pName} value={pName}>
                        {pName}
                      </option>
                    ))}
                  </select>
                  {selectedPresetName && (
                    <button
                      type="button"
                      onClick={() => handleDeletePreset(selectedPresetName)}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      title="Delete Preset"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {showSavePresetInput ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Preset Name (e.g. Tally Export)"
                        value={newPresetName}
                        onChange={(e) => setNewPresetName(e.target.value)}
                        className="bg-white border border-amber-400 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleSavePreset}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowSavePresetInput(false)}
                        className="text-slate-400 hover:text-slate-600 p-1"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowSavePresetInput(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold transition-colors cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-amber-600" />
                      <span>Save as New Preset</span>
                    </button>
                  )}
                </div>
              </div>

              {/* File Info Pill */}
              <div className="flex items-center justify-between text-xs text-slate-600 px-1">
                <span>
                  Source File: <strong className="text-slate-900">{fileName}</strong> ({rawRows.length} rows detected)
                </span>
                <span>
                  {Object.keys(headerMapping).filter((k) => headerMapping[k]).length} of {targetFields.length} fields mapped
                </span>
              </div>

              {/* Mapping Matrix Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                      <th className="p-3">Target Field (MRT Gold)</th>
                      <th className="p-3">Source Column in File</th>
                      <th className="p-3">Or Custom Header Name Entry</th>
                      <th className="p-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {targetFields.map((tf) => {
                      const selectedCol = headerMapping[tf.key] || '';
                      const customVal = customHeaderInputs[tf.key] || '';
                      const isMapped = Boolean(selectedCol || customVal);

                      return (
                        <tr key={tf.key} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-extrabold text-slate-900">{tf.label}</span>
                              {tf.mandatory && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase bg-red-100 text-red-700">
                                  Required
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] font-mono text-slate-400 block mt-0.5">
                              {tf.key}
                            </span>
                          </td>

                          <td className="p-3">
                            <select
                              value={selectedCol}
                              onChange={(e) => {
                                const val = e.target.value;
                                setHeaderMapping((prev) => ({ ...prev, [tf.key]: val }));
                              }}
                              className={`w-full max-w-xs bg-white border rounded-lg px-2.5 py-1.5 text-xs font-semibold focus:outline-none ${
                                selectedCol
                                  ? 'border-emerald-300 text-slate-900 font-bold'
                                  : 'border-slate-300 text-slate-500'
                              }`}
                            >
                              <option value="">-- Select Source Column --</option>
                              {fileHeaders.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="p-3">
                            <input
                              type="text"
                              placeholder="Or enter custom column name..."
                              value={customVal}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCustomHeaderInputs((prev) => ({ ...prev, [tf.key]: val }));
                              }}
                              className="w-full max-w-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                            />
                          </td>

                          <td className="p-3 text-center">
                            {isMapped ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                                <Check className="w-3 h-3 text-emerald-600" /> Mapped
                              </span>
                            ) : tf.mandatory ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-bold border border-red-200">
                                Unmapped
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">Optional</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STEP 3: PREVIEW & ROW VALIDATION */}
          {step === 3 && (
            <div className="space-y-4">
              {/* Preview Stats Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-600 font-semibold">Total Rows:</span>
                    <strong className="text-slate-900 font-mono text-sm">{previewData.rows.length}</strong>
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-800 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>{previewData.validCount} Valid</span>
                  </div>
                  {previewData.warningCount > 0 && (
                    <div className="flex items-center gap-1.5 text-amber-800 font-bold">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span>{previewData.warningCount} Warnings</span>
                    </div>
                  )}
                  {previewData.errorCount > 0 && (
                    <div className="flex items-center gap-1.5 text-red-700 font-bold">
                      <AlertCircle className="w-4 h-4 text-red-600" />
                      <span>{previewData.errorCount} Errors</span>
                    </div>
                  )}
                </div>

                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipInvalidRows}
                    onChange={(e) => setSkipInvalidRows(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span>Skip invalid rows during import ({previewData.errorCount} rows)</span>
                </label>
              </div>

              {/* Data Table Preview */}
              <div className="border border-slate-200 rounded-2xl overflow-x-auto max-h-72">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 z-10 border-b border-slate-200">
                    <tr className="text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                      <th className="p-2.5">Row</th>
                      <th className="p-2.5">Status</th>
                      {type === 'loan' ? (
                        <>
                          <th className="p-2.5">Customer Name</th>
                          <th className="p-2.5">Mobile</th>
                          <th className="p-2.5 text-right">Principal (₹)</th>
                          <th className="p-2.5">Loan Date</th>
                          <th className="p-2.5">Rate / Scheme</th>
                          <th className="p-2.5">Jewel Items</th>
                          <th className="p-2.5 text-right">Weight (g)</th>
                        </>
                      ) : (
                        <>
                          <th className="p-2.5">Bank Name</th>
                          <th className="p-2.5 text-right">Sanction (₹)</th>
                          <th className="p-2.5">Repledge No</th>
                          <th className="p-2.5">Date</th>
                          <th className="p-2.5">Rate % p.a.</th>
                          <th className="p-2.5">Pledged In Name</th>
                          <th className="p-2.5">Jewels</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-sans">
                    {previewData.rows.map((r) => (
                      <tr
                        key={r._rowIndex}
                        className={`hover:bg-slate-50 transition-colors ${
                          !r._isValid ? 'bg-red-50/50' : r._warnings.length > 0 ? 'bg-amber-50/30' : ''
                        }`}
                      >
                        <td className="p-2.5 font-mono text-slate-500 font-bold">#{r._rowIndex}</td>
                        <td className="p-2.5">
                          {r._isValid ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              <Check className="w-3 h-3 text-emerald-600" /> Ready
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-800"
                              title={r._errors.join(', ')}
                            >
                              <AlertCircle className="w-3 h-3 text-red-600" /> Error
                            </span>
                          )}
                        </td>

                        {type === 'loan' ? (
                          <>
                            <td className="p-2.5 font-bold text-slate-900">{r.customer_name || '-'}</td>
                            <td className="p-2.5 font-mono text-slate-600">{r.customer_phone || '-'}</td>
                            <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                              ₹{Number(r.loan_amount || 0).toLocaleString()}
                            </td>
                            <td className="p-2.5 font-mono text-slate-600">{r.loan_date || '-'}</td>
                            <td className="p-2.5 text-slate-700">
                              {r.interest_rate ? `${r.interest_rate}%` : 'Default'} &bull; {r.scheme_name || 'Standard'}
                            </td>
                            <td className="p-2.5 text-slate-700 max-w-xs truncate">{r.ornaments || 'Gold Ornaments'}</td>
                            <td className="p-2.5 text-right font-mono font-semibold text-slate-900">
                              {Number(r.net_weight || r.gross_weight || 0).toFixed(2)}g
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="p-2.5 font-bold text-slate-900">{r.bank_name || '-'}</td>
                            <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                              ₹{Number(r.bank_loan_amount || 0).toLocaleString()}
                            </td>
                            <td className="p-2.5 font-mono text-blue-900">{r.repledge_no || '(Auto)'}</td>
                            <td className="p-2.5 font-mono text-slate-600">{r.repledge_date || '-'}</td>
                            <td className="p-2.5 font-mono text-slate-700">{r.bank_interest_rate_pa || '8.5'}%</td>
                            <td className="p-2.5 text-slate-800">{r.pledged_in_name || 'Staff'}</td>
                            <td className="p-2.5 text-slate-700 max-w-xs truncate">{r.items_description || 'Gold Ornaments'}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STEP 4: IMPORT COMPLETE & SYNC CONFIRMATION */}
          {step === 4 && (
            <div className="py-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-md">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-black text-slate-900">
                  {importResult?.offlineQueued ? 'Data Saved to Offline Queue' : 'Data Import Successful!'}
                </h3>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  {importResult?.message ||
                    `Successfully processed and synced ${importResult?.imported_count || 0} records across Customer Registry, Loans, Pending Details, Reports, Accounts, and Dashboard.`}
                </p>
              </div>

              {/* Module Sync Matrix Badges */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-xs">
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                  ✓ Customer Profiles Synchronized
                </span>
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                  ✓ Loan Details &amp; Barcodes Registered
                </span>
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                  ✓ Accounting Day Book &amp; Ledgers Posted
                </span>
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                  ✓ Dashboard Analytics Updated
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="px-6 py-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            {step > 1 && step < 4 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
            >
              {step === 4 ? 'Done' : 'Cancel'}
            </button>

            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs shadow-md transition-all cursor-pointer"
              >
                <span>Review &amp; Validate ({rawRows.length} Rows)</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {step === 3 && (
              <button
                type="button"
                onClick={handleExecuteImport}
                disabled={isImporting || (skipInvalidRows ? previewData.validCount === 0 : previewData.rows.length === 0)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-black text-xs shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isImporting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>Importing &amp; Syncing Ledgers ({importProgress}%)...</span>
                  </>
                ) : (
                  <>
                    <Database className="w-4 h-4 text-white" />
                    <span>Import {skipInvalidRows ? previewData.validCount : previewData.rows.length} Records Now</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
