import jsPDFRaw from 'jspdf';
import autoTableRaw from 'jspdf-autotable';
import * as XLSX from 'xlsx';

const jsPDF = jsPDFRaw?.jsPDF || jsPDFRaw?.default || jsPDFRaw;
const autoTable = autoTableRaw?.default || autoTableRaw?.autoTable || autoTableRaw;

/**
 * MRT Gold Shared Date Range Filter & Export Utilities (Excel CSV + Real PDF + Print Helpers)
 * Pure JS
 */

/**
 * Normalize a date string (YYYY-MM-DD or ISO timestamp) to YYYY-MM-DD for safe lexicographical comparison
 */
export function normalizeDateIso(value) {
  if (!value) return '';
  const str = String(value).trim();
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().split('T')[0];
}

/**
 * Check whether a record date falls within an optional inclusive [fromDate, toDate] range
 */
export function isWithinDateRange(dateStr, fromDate, toDate) {
  if (!fromDate && !toDate) return true;
  const normalized = normalizeDateIso(dateStr);
  if (!normalized) return true;
  if (fromDate && normalized < fromDate) return false;
  if (toDate && normalized > toDate) return false;
  return true;
}

/**
 * Format human-readable date range label for reports & print headers
 */
export function formatDateRangeLabel(fromDate, toDate) {
  if (fromDate && toDate) return `${fromDate} to ${toDate}`;
  if (fromDate) return `From ${fromDate}`;
  if (toDate) return `Up to ${toDate}`;
  return 'All Dates';
}

/**
 * Escape a single CSV cell per RFC-4180
 */
function escapeCsvCell(value) {
  if (value === null || value === undefined) return '""';
  const str = String(value).replace(/\r?\n/g, ' ');
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Sanitize cell text for standard Helvetica PDF font (replace ₹ with Rs. so PDFs never show garbled glyphs)
 */
function sanitizePdfText(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/₹/g, 'Rs. ')
    .replace(/—|–/g, '-')
    .replace(/•/g, '|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

/**
 * Export tabular data as an Excel-compatible UTF-8 BOM CSV file (supports ₹ and Tamil/Unicode cleanly)
 * Supports both standard signatures:
 * 1. exportToExcelCSV(filenameBase, headers, rows)
 * 2. exportToExcelCSV(arrayOfObjects, filenameBase)
 */
export function exportToExcelCSV(arg1, arg2 = [], arg3 = []) {
  let filenameBase = 'MRT Gold_export';
  let headers = [];
  let rows = [];

  if (Array.isArray(arg1) && arg1.length > 0 && typeof arg1[0] === 'object' && !Array.isArray(arg1[0])) {
    // Polymorphic support: called as exportToExcelCSV(arrayOfObjects, filename)
    headers = Object.keys(arg1[0]);
    rows = arg1.map((obj) => headers.map((k) => (obj[k] !== undefined && obj[k] !== null ? obj[k] : '')));
    filenameBase = typeof arg2 === 'string' && arg2.trim() ? arg2.trim() : 'MRT Gold_export';
  } else if (typeof arg1 === 'string') {
    // Standard signature: exportToExcelCSV(filename, headers, rows)
    filenameBase = arg1.trim();
    headers = Array.isArray(arg2) ? arg2 : [];
    rows = Array.isArray(arg3) ? arg3 : [];
  } else if (Array.isArray(arg1) && arg1.length === 0) {
    filenameBase = typeof arg2 === 'string' && arg2.trim() ? arg2.trim() : 'MRT Gold_export';
    headers = ['No Records'];
    rows = [];
  }

  const safeBase = String(filenameBase || 'MRT Gold_export')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const stamp = new Date().toISOString().split('T')[0];
  const filename = `${safeBase}_${stamp}.csv`;

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(','))
  ];

  // UTF-8 BOM ensures Excel automatically detects UTF-8 (₹ and Tamil characters)
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

/**
 * Resolve polymorphic (filenameBase, headers, rows) OR (arrayOfObjects, filenameBase)
 */
function normalizeExportInput(arg1, arg2 = [], arg3 = []) {
  let filenameBase = 'MRT Gold_export';
  let headers = [];
  let rows = [];

  if (Array.isArray(arg1) && arg1.length > 0 && typeof arg1[0] === 'object' && !Array.isArray(arg1[0])) {
    headers = Object.keys(arg1[0]);
    rows = arg1.map((obj) => headers.map((k) => (obj[k] !== undefined && obj[k] !== null ? obj[k] : '')));
    filenameBase = typeof arg2 === 'string' && arg2.trim() ? arg2.trim() : 'MRT Gold_export';
  } else if (typeof arg1 === 'string') {
    filenameBase = arg1.trim() || 'MRT Gold_export';
    headers = Array.isArray(arg2) ? arg2 : [];
    rows = Array.isArray(arg3) ? arg3 : [];
  } else if (Array.isArray(arg1) && arg1.length === 0) {
    filenameBase = typeof arg2 === 'string' && arg2.trim() ? arg2.trim() : 'MRT Gold_export';
    headers = ['No Records'];
    rows = [];
  }

  const safeBase = String(filenameBase || 'MRT Gold_export')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'MRT Gold_export';
  const stamp = new Date().toISOString().split('T')[0];

  return { safeBase, stamp, headers, rows };
}

/**
 * Export tabular data as a real Microsoft Excel (.xlsx) workbook with auto-fitted columns.
 * Supports both signatures:
 * 1. exportToExcel(filenameBase, headers, rows)
 * 2. exportToExcel(arrayOfObjects, filenameBase)
 */
export function exportToExcel(arg1, arg2 = [], arg3 = []) {
  const { safeBase, stamp, headers, rows } = normalizeExportInput(arg1, arg2, arg3);
  const cleanCell = (val) => {
    if (val === null || val === undefined) return '';
    if (typeof val === 'number') return val;
    return String(val).replace(/\s+/g, ' ').trim();
  };

  const sheetData = [
    headers.map(cleanCell),
    ...rows.map((r) => (Array.isArray(r) ? r.map(cleanCell) : [cleanCell(r)]))
  ];

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  const colWidths = headers.map((h, colIdx) => {
    let maxLen = String(h || '').length;
    for (let r = 0; r < rows.length; r += 1) {
      const cell = rows[r]?.[colIdx];
      const len = String(cell ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 48) };
  });
  ws['!cols'] = colWidths;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  XLSX.writeFile(wb, `${safeBase}_${stamp}.xlsx`);
}

/**
 * Extract headers & visible rows directly from any HTML <table> element and download as .xlsx
 * Automatically skips "Actions" / empty button-only columns.
 */
export function exportTableElementToExcel(tableEl, filenameBase = 'MRT Gold_table') {
  if (!tableEl) return;
  const headerCells = Array.from(tableEl.querySelectorAll('thead tr:first-child th'));
  if (headerCells.length === 0) return;

  const skipIndices = new Set();
  const headers = [];
  headerCells.forEach((th, idx) => {
    const label = (th.innerText || th.textContent || '').replace(/\s+/g, ' ').trim();
    if (!label || /^(actions?|action)$/i.test(label)) {
      skipIndices.add(idx);
    } else {
      headers.push(label);
    }
  });

  if (headers.length === 0) return;

  const bodyRows = Array.from(tableEl.querySelectorAll('tbody tr'));
  const rows = [];
  bodyRows.forEach((tr) => {
    if (tr.dataset?.dateFilteredOut === '1' || tr.style.display === 'none') {
      return;
    }
    const cells = Array.from(tr.children).filter((el) => el.tagName === 'TD' || el.tagName === 'TH');
    if (cells.length === 1 && Number(cells[0].getAttribute('colspan') || 1) > 1) {
      return; // skip empty-state colspan rows
    }
    const rowValues = [];
    cells.forEach((cell, idx) => {
      if (skipIndices.has(idx)) return;
      const text = (cell.innerText || cell.textContent || '')
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .join(' | ');
      rowValues.push(text);
    });
    if (rowValues.some(Boolean)) {
      rows.push(rowValues);
    }
  });

  exportToExcel(filenameBase, headers, rows);
}

/**
 * Export structured tabular data to a formatted downloadable PDF document using jsPDF + autoTable
 * Supports both signatures:
 * 1. exportToPDF({ title, filenameBase, headers, rows, subtitle, ... })
 * 2. exportToPDF(title, headers, rows, filenameBase)
 */
export function exportToPDF(arg1 = {}, arg2 = [], arg3 = [], arg4 = '') {
  let opts = {};
  if (typeof arg1 === 'string') {
    // Positional signature: exportToPDF(title, headers, rows, filenameBase)
    opts = {
      title: arg1,
      headers: Array.isArray(arg2) ? arg2 : [],
      rows: Array.isArray(arg3) ? arg3 : [],
      filenameBase: typeof arg4 === 'string' && arg4.trim() ? arg4.trim() : 'MRT Gold_report',
      subtitle: '',
      dateRangeLabel: 'All Dates'
    };
  } else if (typeof arg1 === 'object' && arg1 !== null) {
    opts = arg1;
  }

  const {
    filenameBase = 'MRT Gold_report',
    title = 'MRT Gold Report',
    subtitle = '',
    companyName = 'MRT Gold Gold Loan Software',
    dateRangeLabel = 'All Dates',
    headers = [],
    rows = [],
    orientation = null,
    summaryItems = []
  } = opts;
  const safeBase = String(filenameBase || 'MRT Gold_report')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const stamp = new Date().toISOString().split('T')[0];
  const filename = `${safeBase}_${stamp}.pdf`;

  const autoOrientation = orientation || (headers.length > 6 ? 'landscape' : 'portrait');
  const doc = new jsPDF({
    orientation: autoOrientation,
    unit: 'pt',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 32;

  // Deep Royal Navy header banner
  doc.setFillColor(11, 30, 61);
  doc.rect(0, 0, pageWidth, 64, 'F');

  // Gold accent bar
  doc.setFillColor(212, 160, 23);
  doc.rect(0, 64, pageWidth, 3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(sanitizePdfText(companyName || 'MRT Gold Gold Loan Software'), marginX, 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(226, 232, 240);
  doc.text(sanitizePdfText(title), marginX, 46);

  // Right metadata in banner
  doc.setFontSize(8.5);
  doc.setTextColor(253, 224, 71);
  doc.text(`Period: ${sanitizePdfText(dateRangeLabel)}`, pageWidth - marginX, 26, { align: 'right' });
  doc.setTextColor(203, 213, 225);
  doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, pageWidth - marginX, 44, { align: 'right' });

  let startY = 82;
  if (subtitle) {
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(sanitizePdfText(subtitle), marginX, startY);
    startY += 16;
  }

  if (Array.isArray(summaryItems) && summaryItems.length > 0) {
    const summaryText = summaryItems
      .map((item) => `${sanitizePdfText(item.label)}: ${sanitizePdfText(item.value)}`)
      .join('   |   ');
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, startY - 10, pageWidth - marginX * 2, 22, 4, 4, 'FD');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(summaryText, marginX + 10, startY + 4);
    startY += 24;
  }

  const cleanHeaders = headers.map(sanitizePdfText);
  const cleanRows = rows.length > 0
    ? rows.map((row) => row.map(sanitizePdfText))
    : [cleanHeaders.map((_, idx) => (idx === 0 ? 'No matching records found for selected period.' : ''))];

  autoTable(doc, {
    startY,
    head: [cleanHeaders],
    body: cleanRows,
    margin: { left: marginX, right: marginX, bottom: 36 },
    styles: {
      font: 'helvetica',
      fontSize: headers.length > 8 ? 7.5 : 8.5,
      cellPadding: 4.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.4,
      overflow: 'linebreak'
    },
    headStyles: {
      fillColor: [15, 39, 82],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: headers.length > 8 ? 7.5 : 8.5
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    didDrawPage: (data) => {
      const pageCount = doc.internal.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `MRT Gold Enterprise Gold Loan ERP  |  Page ${data.pageNumber} of ${pageCount}`,
        pageWidth / 2,
        pageHeight - 16,
        { align: 'center' }
      );
    }
  });

  doc.save(filename);
}

/**
 * Calculate Statutory Government Audit Interest strictly at 12% per annum (1.0% / month simple pro-rata)
 * regardless of the customer's actual scheme interest rate.
 */
export function calculateStatutoryGovtAudit(pledge, asOfDateStr = '') {
  const principal = Number(pledge?.current_principal_balance ?? pledge?.loan_amount ?? 0);
  const startDateStr = normalizeDateIso(pledge?.disbursement_date);
  const endDate = asOfDateStr ? new Date(`${asOfDateStr}T00:00:00`) : new Date();
  const startDate = startDateStr ? new Date(`${startDateStr}T00:00:00`) : endDate;

  const rawDiffDays = Math.floor((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const daysElapsed = Math.max(1, Number.isFinite(rawDiffDays) ? rawDiffDays : Number(pledge?.days_elapsed || 30));

  // Statutory norm: strictly 12.00% per annum simple pro-rata (1% per month)
  const statutoryAnnualRate = 12.0;
  const statutoryMonthlyRate = 1.0;
  const statutoryInterest =
    pledge?.status === 'closed'
      ? Math.round(principal * (statutoryAnnualRate / 100) * (Math.min(daysElapsed, 365) / 365))
      : Math.round(principal * (statutoryAnnualRate / 100) * (daysElapsed / 365));

  return {
    principal,
    daysElapsed,
    statutoryAnnualRate,
    statutoryMonthlyRate,
    statutoryInterest,
    statutoryTotal: principal + statutoryInterest
  };
}

/**
 * Export standalone printable Receipt Voucher to PDF (for Interest, Part Amount, Full Settlement & Part Release)
 */
export function exportReceiptToPDF(receiptData = {}, companyProfile = {}, options = {}) {
  const isThermal = options.format === 'thermal' || companyProfile?.receipt_printer_type === 'thermal_3inch';
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: isThermal ? [226, 450] : 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = isThermal ? 14 : 36;
  let y = isThermal ? 20 : 36;

  const compName = sanitizePdfText(companyProfile.company_name || 'MRT Gold Gold Finance');
  const license = sanitizePdfText(companyProfile.license_no ? `Lic No: ${companyProfile.license_no}` : '');
  const phone = sanitizePdfText(companyProfile.phone ? `Ph: ${companyProfile.phone}` : '');
  const addr = sanitizePdfText(companyProfile.address || '');

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isThermal ? 11 : 16);
  doc.text(compName, pageWidth / 2, y, { align: 'center' });
  y += isThermal ? 12 : 18;

  if (license || phone) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isThermal ? 7.5 : 9);
    doc.text([license, phone].filter(Boolean).join(' | '), pageWidth / 2, y, { align: 'center' });
    y += isThermal ? 10 : 14;
  }
  if (addr) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isThermal ? 7 : 8.5);
    doc.text(addr.slice(0, 50), pageWidth / 2, y, { align: 'center' });
    y += isThermal ? 12 : 16;
  }

  // Divider
  doc.setDrawColor(180, 180, 180);
  doc.setLineWidth(0.5);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += isThermal ? 12 : 18;

  // Receipt Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isThermal ? 9.5 : 12);
  const title = receiptData.packet_released_from_vault
    ? 'LOAN SETTLEMENT & GOLD RELEASE RECEIPT'
    : receiptData.isPartRelease
      ? 'PART JEWEL RELEASE VOUCHER'
      : 'LOAN PAYMENT RECEIPT';
  doc.text(title, pageWidth / 2, y, { align: 'center' });
  y += isThermal ? 14 : 20;

  // Voucher details
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isThermal ? 8 : 10);

  const leftItems = [
    `Receipt No: ${sanitizePdfText(receiptData.receipt_no || 'RCP-001')}`,
    `Pledge No: ${sanitizePdfText(receiptData.pledge_no || '')}`,
    `Customer: ${sanitizePdfText(receiptData.customer_name || 'Borrower')}`
  ];
  const rightItems = [
    `Date: ${sanitizePdfText(receiptData.payment_date || new Date().toISOString().slice(0, 10))}`,
    `Loan Date: ${sanitizePdfText(receiptData.loan_date || '')}`,
    `Days: ${sanitizePdfText(String(receiptData.total_days || receiptData.days_elapsed || '0'))}`
  ];

  for (let i = 0; i < leftItems.length; i++) {
    doc.text(leftItems[i], marginX, y);
    doc.text(rightItems[i], pageWidth - marginX, y, { align: 'right' });
    y += isThermal ? 11 : 15;
  }

  // Divider
  y += 4;
  doc.line(marginX, y, pageWidth - marginX, y);
  y += isThermal ? 12 : 16;

  // Payment Breakdown
  const breakdown = [
    ['Principal Repaid', `Rs. ${Number(receiptData.principal_paid || 0).toLocaleString('en-IN')}`],
    ['Interest Paid', `Rs. ${Number(receiptData.interest_paid || 0).toLocaleString('en-IN')}`],
    ['Overdue Penalty', `Rs. ${Number(receiptData.penalty_paid || 0).toLocaleString('en-IN')}`],
    ['Discount', `Rs. ${Number(receiptData.discount_amount || 0).toLocaleString('en-IN')}`],
    ['Total Amount Paid', `Rs. ${Number(receiptData.total_paid || 0).toLocaleString('en-IN')}`],
    ['Remaining Principal', `Rs. ${Number(receiptData.remaining_principal || 0).toLocaleString('en-IN')}`]
  ];

  for (const [lbl, val] of breakdown) {
    if (lbl === 'Discount' && Number(receiptData.discount_amount || 0) <= 0) continue;
    if (lbl === 'Overdue Penalty' && Number(receiptData.penalty_paid || 0) <= 0) continue;

    if (lbl === 'Total Amount Paid') {
      doc.setFont('helvetica', 'bold');
      doc.text(lbl, marginX, y);
      doc.text(val, pageWidth - marginX, y, { align: 'right' });
      doc.setFont('helvetica', 'normal');
    } else {
      doc.text(lbl, marginX, y);
      doc.text(val, pageWidth - marginX, y, { align: 'right' });
    }
    y += isThermal ? 11 : 15;
  }

  // Released / Retained Items (if part release or jewel list)
  if (Array.isArray(receiptData.releasedItems) && receiptData.releasedItems.length > 0) {
    y += isThermal ? 8 : 12;
    doc.setFont('helvetica', 'bold');
    doc.text('Released Ornaments:', marginX, y);
    y += isThermal ? 10 : 14;
    doc.setFont('helvetica', 'normal');
    for (const item of receiptData.releasedItems) {
      doc.text(`- ${item.item_type || 'Ornament'} (${item.net_weight}g)`, marginX + 6, y);
      y += isThermal ? 10 : 13;
    }
  }

  y += isThermal ? 14 : 24;
  doc.setFontSize(isThermal ? 7.5 : 9);
  doc.text('Authorized Signature / Seal', pageWidth - marginX, y, { align: 'right' });

  const safeFilename = `receipt_${String(receiptData.receipt_no || 'voucher').toLowerCase().replace(/[^a-z0-9_-]+/g, '_')}.pdf`;
  doc.save(safeFilename);
}
