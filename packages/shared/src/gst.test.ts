import { describe, expect, it } from 'vitest';
import {
  calculateInvoiceTotals,
  calculateLineItem,
  DEFAULT_ROLE_PERMISSIONS,
  hasPermission,
  PERMISSIONS,
} from './index';

describe('Indian GST & Invoice Calculation Engine', () => {
  it('calculates intra-state tax-exclusive CGST + SGST accurately', () => {
    const res = calculateInvoiceTotals({
      items: [{ quantity: 2, unitPrice: 1000, gstPercent: 18, taxMode: 'EXCLUSIVE' }],
      supplyType: 'INTRA_STATE',
      roundToNearestRupee: false,
    });

    expect(res.subtotal).toBe(2000);
    expect(res.taxableTotal).toBe(2000);
    expect(res.cgstTotal).toBe(180);
    expect(res.sgstTotal).toBe(180);
    expect(res.igstTotal).toBe(0);
    expect(res.taxTotal).toBe(360);
    expect(res.grandTotal).toBe(2360);
  });

  it('calculates tax-inclusive pricing splitting GST backwards accurately', () => {
    const res = calculateInvoiceTotals({
      items: [{ quantity: 1, unitPrice: 11800, gstPercent: 18, taxMode: 'INCLUSIVE' }],
      supplyType: 'INTRA_STATE',
      roundToNearestRupee: false,
    });

    expect(res.taxableTotal).toBe(10000);
    expect(res.cgstTotal).toBe(900);
    expect(res.sgstTotal).toBe(900);
    expect(res.grandTotal).toBe(11800);
  });

  it('calculates inter-state IGST and handles item + invoice discounts', () => {
    const res = calculateInvoiceTotals({
      items: [
        { quantity: 1, unitPrice: 10000, discountAmount: 1000, gstPercent: 18, taxMode: 'EXCLUSIVE' },
      ],
      supplyType: 'INTER_STATE',
      invoiceDiscountAmount: 1000,
      roundToNearestRupee: true,
    });

    expect(res.subtotal).toBe(10000);
    expect(res.totalDiscount).toBe(2000);
    expect(res.taxableTotal).toBe(8000);
    expect(res.igstTotal).toBe(1440);
    expect(res.cgstTotal).toBe(0);
    expect(res.sgstTotal).toBe(0);
    expect(res.grandTotal).toBe(9440);
  });

  it('applies zero tax for NON_GST receipts', () => {
    const line = calculateLineItem(
      { quantity: 3, unitPrice: 500, gstPercent: 18, taxMode: 'EXCLUSIVE' },
      'NON_GST'
    );
    expect(line.taxAmount).toBe(0);
    expect(line.lineTotal).toBe(1500);
  });

  it('handles 0.01 rounding consistency between CGST and SGST', () => {
    const line = calculateLineItem(
      { quantity: 1, unitPrice: 99, gstPercent: 5, taxMode: 'EXCLUSIVE' },
      'INTRA_STATE'
    );
    expect(line.cgstAmount + line.sgstAmount).toBeCloseTo(line.taxAmount, 2);
  });
});

describe('RBAC Permission Helpers', () => {
  it('verifies role permission boundaries', () => {
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.ADMIN, PERMISSIONS.DATABASE_RESTORE)).toBe(true);
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.CASHIER, PERMISSIONS.POS_ACCESS)).toBe(true);
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.CASHIER, PERMISSIONS.INVOICES_CANCEL)).toBe(false);
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.TECHNICIAN, PERMISSIONS.REPAIRS_UPDATE_STATUS)).toBe(true);
  });
});
