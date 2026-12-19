import React, { useRef } from 'react';
import { Calendar, Download, FileSpreadsheet, FileText, Printer, RotateCcw } from 'lucide-react';

/**
 * Reusable responsive Date Range Filter & Export (CSV + PDF + Print) toolbar
 * Used across Reports, Accounts, Loan/Pledge Entry lists, Repledge, and Billing View.
 */
export default function DateExportToolbar({
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
  onClearDates,
  onQuickToday = null,
  isTodayActive = false,
  onExportCsv = null,
  onExportCSV = null,
  onExportExcel = null,
  onExportPdf = null,
  onExportPDF = null,
  onPrint = null,
  onPrintPdf = null,
  recordCount,
  recordLabel = 'records',
  extraLeft = null
}) {
  const toolbarRef = useRef(null);
  const hasDateFilter = Boolean(fromDate || toDate);
  const handleCsvAction = onExportCsv || onExportCSV;
  const handlePdfAction = onExportPdf || onExportPDF;
  const handlePrintAction = onPrint || onPrintPdf;

  const handleExcelClick = async () => {
    if (onExportExcel) {
      onExportExcel();
      return;
    }
    const scope = toolbarRef.current?.closest('.space-y-6, .space-y-5, .space-y-4, main') || document;
    const tableEl = scope.querySelector('table');
    if (tableEl) {
      const { exportTableElementToExcel } = await import('../utils/exportUtils.js');
      exportTableElementToExcel(tableEl, `MRT Gold_${recordLabel || 'export'}`);
    } else if (handleCsvAction) {
      handleCsvAction();
    }
  };

  return (
    <div ref={toolbarRef} className="print:hidden bg-white border border-slate-200 rounded-xl p-3 sm:p-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      {/* Left: Date Range Filter */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <Calendar className="w-3.5 h-3.5 text-amber-600" />
          <span>Date Filter</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs">
            <span className="text-[10px] font-bold uppercase text-slate-500">From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => onFromDateChange(e.target.value)}
              className="bg-transparent font-mono text-xs text-slate-900 focus:outline-none"
              aria-label="From Date"
            />
          </label>

          <label className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs">
            <span className="text-[10px] font-bold uppercase text-slate-500">To</span>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => onToDateChange(e.target.value)}
              className="bg-transparent font-mono text-xs text-slate-900 focus:outline-none"
              aria-label="To Date"
            />
          </label>

          {onQuickToday && (
            <button
              type="button"
              onClick={onQuickToday}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                isTodayActive
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
              }`}
              title="Filter Today's Records"
            >
              Today
            </button>
          )}

          {hasDateFilter && onClearDates && (
            <button
              type="button"
              onClick={onClearDates}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
              title="Reset Date Filter"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {extraLeft}
      </div>

      {/* Right: Count + CSV, PDF & Print Exports */}
      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2">
        {typeof recordCount === 'number' && (
          <span className="text-[11px] font-mono text-slate-500 px-2 py-1 rounded-md bg-slate-50 border border-slate-200">
            Showing <strong className="text-slate-900">{recordCount}</strong> {recordLabel}
          </span>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {(onExportExcel || handleCsvAction) && (
            <button
              type="button"
              onClick={handleExcelClick}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-600 font-bold text-xs transition-colors shadow-2xs cursor-pointer"
              title="Download Microsoft Excel (.xlsx) workbook"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
          )}

          {handleCsvAction && (
            <button
              type="button"
              onClick={handleCsvAction}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs transition-colors shadow-2xs"
              title="Download Excel-compatible CSV file"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          )}

          {handlePdfAction && (
            <button
              type="button"
              onClick={handlePdfAction}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold text-xs transition-colors shadow-2xs"
              title="Download formatted PDF document"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          )}

          {handlePrintAction && (
            <button
              type="button"
              onClick={handlePrintAction}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs transition-colors shadow-2xs"
              title="Print current view"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
