export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;
export const HSN_REGEX = /^\d{4,8}$/;
export const PHONE_CHARS_REGEX = /^[+\d\s()-]+$/;

export function collapseWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function formatPhoneInput(value: string): string {
  return value.replace(/[^\d+\s()-]/g, '').slice(0, 20);
}

export function formatGstinInput(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
}

export function formatUsernameInput(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
}

export function formatSkuInput(value: string): string {
  return value.toUpperCase().replace(/\s+/g, '-').replace(/[^A-Z0-9._/-]/g, '').slice(0, 48);
}

export function formatHsnInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 8);
}

export function formatImeiInput(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24);
}

export function validatePhone(value: string | null | undefined, required = false): string {
  const clean = (value || '').trim();
  if (!clean) return required ? 'Phone / mobile number is required.' : '';
  if (!PHONE_CHARS_REGEX.test(clean)) return 'Use only numbers, spaces, +, -, or parentheses.';
  const digits = clean.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return 'Phone number must contain 7 to 15 digits.';
  }
  return '';
}

export function validateEmail(value: string | null | undefined, required = false): string {
  const clean = (value || '').trim();
  if (!clean) return required ? 'Email address is required.' : '';
  if (!EMAIL_REGEX.test(clean)) return 'Enter a valid email address (e.g. name@shop.com).';
  return '';
}

export function validateGstin(value: string | null | undefined, required = false): string {
  const clean = formatGstinInput(value || '');
  if (!clean) return required ? 'GSTIN is required.' : '';
  if (!GSTIN_REGEX.test(clean)) {
    return 'GSTIN must be 15 characters (e.g. 29ABCDE1234F1Z5).';
  }
  return '';
}

export function validateUsername(value: string | null | undefined): string {
  const clean = (value || '').trim();
  if (!clean) return 'Username is required.';
  if (!USERNAME_REGEX.test(clean)) {
    return 'Username must be 3-32 characters (letters, numbers, ., _, -).';
  }
  return '';
}

export function validatePassword(value: string | null | undefined, minLength = 6): string {
  if (!value) return 'Password is required.';
  if (value.length < minLength) return `Password must be at least ${minLength} characters.`;
  return '';
}

export function validateHsn(value: string | null | undefined): string {
  const clean = (value || '').trim();
  if (!clean) return '';
  if (!HSN_REGEX.test(clean)) return 'HSN code must be 4 to 8 digits.';
  return '';
}
