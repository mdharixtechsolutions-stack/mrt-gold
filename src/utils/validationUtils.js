/**
 * MRT Gold Strict Identity & Format Validation Utilities (Pure JS)
 * Enforces Mobile (10 digits), Aadhaar (12 digits), and Indian PAN (ABCDE1234F).
 */

export const MOBILE_REGEX = /^\d{10}$/;
export const AADHAAR_REGEX = /^\d{12}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

/**
 * Strip non-digits and cap at 10 digits for Mobile Number
 */
export function sanitizeMobile(value = '') {
  return String(value || '').replace(/\D/g, '').slice(0, 10);
}

/**
 * Validate strictly 10-digit numeric mobile number
 */
export function isValidMobile(value = '') {
  return MOBILE_REGEX.test(sanitizeMobile(value));
}

/**
 * Strip non-digits and cap at 12 digits for Aadhaar
 */
export function stripAadhaar(value = '') {
  return String(value || '').replace(/\D/g, '').slice(0, 12);
}

/**
 * Format up to 12 Aadhaar digits as XXXX XXXX XXXX
 */
export function formatAadhaar(value = '') {
  const digits = stripAadhaar(value);
  if (!digits) return '';
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/**
 * Validate strictly 12-digit numeric Aadhaar number
 */
export function isValidAadhaar(value = '') {
  return AADHAAR_REGEX.test(stripAadhaar(value));
}

/**
 * Sanitize PAN to uppercase alphanumeric, max 10 chars
 */
export function sanitizePan(value = '') {
  return String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
}

/**
 * Validate standard Indian PAN format: 5 letters + 4 digits + 1 letter (e.g. ABCDE1234F)
 */
export function isValidPan(value = '') {
  return PAN_REGEX.test(sanitizePan(value));
}

/**
 * Mask Aadhaar for display/logs: XXXX XXXX 1234
 */
export function maskAadhaar(value = '') {
  const digits = stripAadhaar(value);
  if (digits.length !== 12) return formatAadhaar(value);
  return `XXXX XXXX ${digits.slice(-4)}`;
}

/**
 * Validate customer KYC fields and return field-level inline error messages
 */
export function validateCustomerIdentity({
  phone = '',
  aadhaar_number = '',
  pan_number = '',
  aadhaarRequired = true,
  panRequired = false
} = {}) {
  const errors = {};

  const cleanMobile = sanitizeMobile(phone);
  if (!cleanMobile) {
    errors.phone = 'Mobile number is required (10 digits).';
  } else if (!MOBILE_REGEX.test(cleanMobile)) {
    errors.phone = 'Mobile number must be exactly 10 numeric digits.';
  }

  const cleanAadhaar = stripAadhaar(aadhaar_number);
  if (aadhaarRequired && !cleanAadhaar) {
    errors.aadhaar_number = 'Aadhaar number is required (12 digits).';
  } else if (cleanAadhaar && !AADHAAR_REGEX.test(cleanAadhaar)) {
    errors.aadhaar_number = 'Aadhaar number must be exactly 12 numeric digits (XXXX XXXX XXXX).';
  }

  const cleanPan = sanitizePan(pan_number);
  if (panRequired && !cleanPan) {
    errors.pan_number = 'PAN number is required (e.g., ABCDE1234F).';
  } else if (cleanPan && !PAN_REGEX.test(cleanPan)) {
    errors.pan_number = 'Invalid PAN format. Must match 5 letters, 4 digits, 1 letter (e.g., ABCDE1234F).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized: {
      phone: cleanMobile,
      aadhaar_number: cleanAadhaar ? formatAadhaar(cleanAadhaar) : '',
      pan_number: cleanPan
    }
  };
}
