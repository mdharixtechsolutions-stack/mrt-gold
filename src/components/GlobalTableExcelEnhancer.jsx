import { useEffect } from 'react';

const EXCEL_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h2"/><path d="M14 13h2"/><path d="M8 17h2"/><path d="M14 17h2"/></svg>';

const CALENDAR_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;color:#d97706"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg>';

/**
 * Extract all YYYY-MM-DD dates found inside a table row's text.
 */
function extractRowDatesIso(tr) {
  const text = (tr.innerText || tr.textContent || '').replace(/\s+/g, ' ');
  const dates = [];

  // 1. YYYY-MM-DD
  const isoMatches = text.match(/\b(19|20)\d{2}-\d{2}-\d{2}\b/g);
  if (isoMatches) dates.push(...isoMatches);

  // 2. DD/MM/YYYY or DD-MM-YYYY
  const dmyRegex = /\b(\d{2})[/-](\d{2})[/-]((?:19|20)\d{2})\b/g;
  let m;
  while ((m = dmyRegex.exec(text)) !== null) {
    dates.push(`${m[3]}-${m[2]}-${m[1]}`);
  }

  // 3. DD Mon YYYY (e.g. 03 Dec 2026)
  const textDateRegex = /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+((?:19|20)\d{2})\b/gi;
  const monthMap = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
  };
  while ((m = textDateRegex.exec(text)) !== null) {
    const day = m[1].padStart(2, '0');
    const mon = monthMap[m[2].slice(0, 3).toLowerCase()];
    if (mon) dates.push(`${m[3]}-${mon}-${day}`);
  }

  return dates;
}

function applyDateFilterToTable(table, fromDate, toDate, countEl, clearBtn) {
  const rows = Array.from(table.querySelectorAll('tbody tr'));
  const hasFilter = Boolean(fromDate || toDate);
  let visibleCount = 0;
  let dataRowCount = 0;

  // Check whether this table contains any date-bearing rows
  const rowDatesList = rows.map((tr) => {
    const cells = Array.from(tr.children).filter((el) => el.tagName === 'TD' || el.tagName === 'TH');
    const isEmptyColspan = cells.length === 1 && Number(cells[0].getAttribute('colspan') || 1) > 1;
    if (isEmptyColspan) return { tr, isEmptyColspan: true, dates: [] };
    dataRowCount += 1;
    return { tr, isEmptyColspan: false, dates: extractRowDatesIso(tr) };
  });

  const tableHasAnyDates = rowDatesList.some((item) => item.dates.length > 0);

  rowDatesList.forEach(({ tr, isEmptyColspan, dates }) => {
    if (isEmptyColspan) return;
    if (!hasFilter || !tableHasAnyDates) {
      delete tr.dataset.dateFilteredOut;
      tr.style.display = '';
      visibleCount += 1;
      return;
    }

    const matches =
      dates.length > 0 &&
      dates.some((d) => (!fromDate || d >= fromDate) && (!toDate || d <= toDate));

    if (matches) {
      delete tr.dataset.dateFilteredOut;
      tr.style.display = '';
      visibleCount += 1;
    } else {
      tr.dataset.dateFilteredOut = '1';
      tr.style.display = 'none';
    }
  });

  if (countEl) {
    countEl.textContent = hasFilter
      ? `${visibleCount} / ${dataRowCount} rows`
      : `${dataRowCount} rows`;
  }
  if (clearBtn) {
    clearBtn.style.display = hasFilter ? 'inline-flex' : 'none';
  }
}

/**
 * Automatically adds a compact Date-Wise Filter (From / To / Clear) + "Excel (.xlsx)" download
 * toolbar to every data table across all CRM views that doesn't already have DateExportToolbar,
 * and sets lazy/async decoding on images for fast rendering.
 */
export default function GlobalTableExcelEnhancer() {
  useEffect(() => {
    const mainEl = document.querySelector('main');
    if (!mainEl) return undefined;

    let rafId = null;

    const enhanceDom = () => {
      // 1. Optimize all rendered images for fast non-blocking display
      const imgs = mainEl.querySelectorAll('img:not([data-img-opt])');
      imgs.forEach((img) => {
        img.setAttribute('data-img-opt', '1');
        if (!img.getAttribute('loading')) img.setAttribute('loading', 'lazy');
        if (!img.getAttribute('decoding')) img.setAttribute('decoding', 'async');
      });

      // 2. Attach Sticky Actions + Date-Wise Filter + Excel (.xlsx) download bar to every data table
      const tables = mainEl.querySelectorAll('table');
      tables.forEach((table) => {
        if (!table.dataset.stickyChecked) {
          table.dataset.stickyChecked = '1';
          const lastTh = table.querySelector('thead tr:first-child th:last-child');
          const lastLabel = (lastTh?.innerText || lastTh?.textContent || '').trim();
          if (/^(actions?|verify|action)$/i.test(lastLabel)) {
            table.dataset.stickyActions = '1';
          }
        }

        if (table.dataset.excelEnhanced === '1') return;
        if (!table.querySelector('thead th')) return;
        if (
          table.closest(
            '.print-a4-receipt, .print-a5-receipt, .print-thermal-receipt, [data-print-format], [data-no-excel]'
          )
        ) {
          table.dataset.excelEnhanced = '1';
          return;
        }

        // If a DateExportToolbar with an Excel button already governs this single-table section, skip duplicate
        const section = table.closest('.space-y-6, .space-y-5, .space-y-4');
        if (section) {
          const hasToolbarExcel = section.querySelector(
            'button[title="Download Microsoft Excel (.xlsx) workbook"]'
          );
          const sectionTables = section.querySelectorAll('table');
          if (hasToolbarExcel && sectionTables.length === 1) {
            table.dataset.excelEnhanced = '1';
            return;
          }
        }

        const scrollWrapper = table.closest('.overflow-x-auto') || table.parentElement;
        if (!scrollWrapper || !scrollWrapper.parentElement) return;

        if (scrollWrapper.previousElementSibling?.dataset?.excelBar === '1') {
          table.dataset.excelEnhanced = '1';
          return;
        }

        const card = table.closest('.bg-white, .rounded-2xl, .rounded-xl') || scrollWrapper.parentElement;
        const headingEl = card?.querySelector('h1, h2, h3, h4');
        const tableTitle = (headingEl?.innerText || headingEl?.textContent || 'MRT Gold_table')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 48);

        const bar = document.createElement('div');
        bar.dataset.excelBar = '1';
        bar.className =
          'print:hidden flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 px-3 py-2 bg-slate-50/80 border-b border-slate-100';

        // Left: Date-Wise Filter (From / To / Clear)
        const leftGroup = document.createElement('div');
        leftGroup.className = 'flex flex-wrap items-center gap-1.5 min-w-0';

        const filterLabel = document.createElement('span');
        filterLabel.className = 'inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-0.5';
        filterLabel.innerHTML = `${CALENDAR_ICON_SVG}<span>Date</span>`;

        const makeDateInput = (labelText) => {
          const wrap = document.createElement('label');
          wrap.className =
            'inline-flex items-center gap-1 bg-white border border-slate-200 rounded-md px-2 py-1 text-[11px]';
          const lbl = document.createElement('span');
          lbl.className = 'text-[10px] font-bold uppercase text-slate-400';
          lbl.textContent = labelText;
          const input = document.createElement('input');
          input.type = 'date';
          input.className = 'bg-transparent font-mono text-[11px] text-slate-800 focus:outline-none';
          input.setAttribute('aria-label', `${labelText} Date`);
          wrap.appendChild(lbl);
          wrap.appendChild(input);
          return { wrap, input };
        };

        const { wrap: fromWrap, input: fromInput } = makeDateInput('From');
        const { wrap: toWrap, input: toInput } = makeDateInput('To');

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.textContent = 'Clear';
        clearBtn.style.display = 'none';
        clearBtn.className =
          'px-2 py-1 rounded-md bg-slate-200/80 hover:bg-slate-300 text-slate-700 text-[10px] font-bold transition-colors cursor-pointer';

        leftGroup.appendChild(filterLabel);
        leftGroup.appendChild(fromWrap);
        leftGroup.appendChild(toWrap);
        leftGroup.appendChild(clearBtn);

        // Right: Row count + Excel (.xlsx) button
        const rightGroup = document.createElement('div');
        rightGroup.className = 'flex items-center gap-2 ml-auto';

        const countEl = document.createElement('span');
        countEl.className =
          'text-[10px] font-mono text-slate-500 px-2 py-0.5 rounded bg-white border border-slate-200';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-2xs transition-colors cursor-pointer';
        btn.title = `Download ${tableTitle} as Excel (.xlsx)`;
        btn.innerHTML = `${EXCEL_ICON_SVG}<span>Excel (.xlsx)</span>`;

        const syncFilter = () => {
          toInput.min = fromInput.value || '';
          applyDateFilterToTable(table, fromInput.value, toInput.value, countEl, clearBtn);
        };

        fromInput.addEventListener('change', syncFilter);
        toInput.addEventListener('change', syncFilter);
        clearBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          fromInput.value = '';
          toInput.value = '';
          syncFilter();
        });

        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const suffix =
            fromInput.value || toInput.value
              ? `_${fromInput.value || 'start'}_to_${toInput.value || 'end'}`
              : '';
          const { exportTableElementToExcel } = await import('../utils/exportUtils.js');
          exportTableElementToExcel(table, `${tableTitle || 'MRT Gold_table'}${suffix}`);
        });

        rightGroup.appendChild(countEl);
        rightGroup.appendChild(btn);

        bar.appendChild(leftGroup);
        bar.appendChild(rightGroup);
        scrollWrapper.parentElement.insertBefore(bar, scrollWrapper);
        table.dataset.excelEnhanced = '1';
        syncFilter();
      });
    };

    const scheduleEnhance = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(enhanceDom);
    };

    enhanceDom();

    const observer = new MutationObserver(scheduleEnhance);
    observer.observe(mainEl, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return null;
}
