/**
 * MRT Gold - Formatting Utilities
 * Defensive helpers for currency, dates, grams, and phone numbers.
 */

/**
 * Formats a number to Indian Rupee notation (₹X,XX,XXX).
 * Returns '₹0' if input is null or undefined.
 */
export function formatINR(val) {
  const num = Math.round(Number(val) || 0);
  return `₹${num.toLocaleString('en-IN')}`;
}

/**
 * Formats gold weight with 3 decimal precision (e.g. '12.450g').
 */
export function formatGrams(val) {
  const num = Number(val) || 0;
  return `${num.toFixed(3)}g`;
}

/**
 * Formats an ISO date string to Indian standard DD/MM/YYYY.
 */
export function formatDate(isoStr) {
  if (!isoStr || typeof isoStr !== 'string') return '-';
  const clean = isoStr.split('T')[0].trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) return clean;
  const parts = clean.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return clean;
}

/**
 * Parses either DD/MM/YYYY or YYYY-MM-DD into YYYY-MM-DD ISO date string (or '' if invalid).
 */
export function parseDateToIso(input) {
  if (!input || typeof input !== 'string') return '';
  const clean = input.split('T')[0].trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const d = new Date(`${clean}T00:00:00`);
    return Number.isNaN(d.getTime()) ? '' : clean;
  }
  const dmy = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmy) {
    const [, dd, mm, yyyy] = dmy;
    const iso = `${yyyy}-${mm}-${dd}`;
    const d = new Date(`${iso}T00:00:00`);
    if (
      !Number.isNaN(d.getTime()) &&
      d.getFullYear() === Number(yyyy) &&
      d.getMonth() + 1 === Number(mm) &&
      d.getDate() === Number(dd)
    ) {
      return iso;
    }
  }
  return '';
}

/**
 * Formats 10-digit mobile number with +91 prefix.
 */
export function formatPhone(phone) {
  const clean = String(phone || '').replace(/\D/g, '');
  if (clean.length === 10) {
    return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
  }
  return phone || '-';
}

/**
 * Formats signed variance currency (+₹1,200 or -₹800).
 */
export function formatSignedCurrency(val) {
  const num = Math.round(Number(val) || 0);
  if (num > 0) return `+₹${num.toLocaleString('en-IN')}`;
  if (num < 0) return `-₹${Math.abs(num).toLocaleString('en-IN')}`;
  return '₹0';
}
