import { describe, expect, it } from 'vitest';
import {
  collapseWhitespace,
  formatGstinInput,
  formatHsnInput,
  formatPhoneInput,
  formatSkuInput,
  formatUsernameInput,
  validateEmail,
  validateGstin,
  validateHsn,
  validatePhone,
  validateUsername,
} from './validation';

describe('Text formatting & input validation helpers', () => {
  it('formats phone, GSTIN, SKU, HSN, and username consistently', () => {
    expect(collapseWhitespace('  Apex   Mobiles  ')).toBe('Apex Mobiles');
    expect(formatPhoneInput('+91 98765-abc43210')).toBe('+91 98765-43210');
    expect(formatGstinInput('29abcde-1234f1z5')).toBe('29ABCDE1234F1Z5');
    expect(formatUsernameInput('  Admin User! ')).toBe('adminuser');
    expect(formatSkuInput('iphone 16 pro')).toBe('IPHONE-16-PRO');
    expect(formatHsnInput('8517-1300abc')).toBe('85171300');
  });

  it('validates GSTIN, phone, email, username, and HSN accurately', () => {
    expect(validateGstin('29ABCDE1234F1Z5')).toBe('');
    expect(validateGstin('12345')).toContain('15 characters');

    expect(validatePhone('9876543210', true)).toBe('');
    expect(validatePhone('123', true)).toContain('7 to 15 digits');

    expect(validateEmail('owner@mobileshop.in')).toBe('');
    expect(validateEmail('bad-email')).toContain('valid email');

    expect(validateUsername('admin_01')).toBe('');
    expect(validateUsername('ab')).toContain('3-32 characters');

    expect(validateHsn('85171300')).toBe('');
    expect(validateHsn('12')).toContain('4 to 8 digits');
  });
});
