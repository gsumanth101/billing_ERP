import { z } from 'zod';
import { GSTIN_REGEX, USERNAME_REGEX, validatePhone } from './validation.js';

export const REPAIR_STATUSES = [
  'DEVICE_RECEIVED',
  'INITIAL_INSPECTION',
  'DIAGNOSIS',
  'WAITING_CUSTOMER_APPROVAL',
  'WAITING_PARTS',
  'REPAIR_IN_PROGRESS',
  'QUALITY_CHECK',
  'READY_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;

export type RepairStatus = (typeof REPAIR_STATUSES)[number];

export const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  DEVICE_RECEIVED: 'Device Received',
  INITIAL_INSPECTION: 'Initial Inspection',
  DIAGNOSIS: 'Diagnosis',
  WAITING_CUSTOMER_APPROVAL: 'Waiting for Customer Approval',
  WAITING_PARTS: 'Waiting for Parts',
  REPAIR_IN_PROGRESS: 'Repair In Progress',
  QUALITY_CHECK: 'Quality Check',
  READY_FOR_DELIVERY: 'Ready for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const PAYMENT_METHODS = ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const INVOICE_TYPES = ['SALE', 'SERVICE', 'RETURN', 'CREDIT_NOTE'] as const;
export type InvoiceType = (typeof INVOICE_TYPES)[number];

export const DEVICE_STATUSES = ['IN_STOCK', 'SOLD', 'RETURNED', 'DEFECTIVE', 'IN_REPAIR'] as const;
export type DeviceStatus = (typeof DEVICE_STATUSES)[number];

export const STOCK_MOVEMENT_TYPES = [
  'OPENING_STOCK',
  'PURCHASE_IN',
  'SALE_OUT',
  'SALE_RETURN',
  'PURCHASE_RETURN',
  'ADJUSTMENT_IN',
  'ADJUSTMENT_OUT',
  'DAMAGE_OUT',
  'REPAIR_PART_OUT',
  'TRANSFER_IN',
  'TRANSFER_OUT',
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;

export const loginSchema = z.object({
  username: z.string().trim().min(2, 'Username is required.'),
  password: z.string().min(4, 'Password must be at least 4 characters.'),
});

export const customerSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required').max(120),
  mobile: z
    .string()
    .trim()
    .refine((v) => validatePhone(v, true) === '', { message: 'Enter a valid 7-15 digit mobile number.' }),
  altMobile: z
    .string()
    .trim()
    .refine((v) => !v || validatePhone(v, false) === '', { message: 'Enter a valid 7-15 digit alternate phone number.' })
    .optional()
    .nullable(),
  email: z.string().trim().email('Enter a valid email address.').optional().or(z.literal('')).nullable(),
  address: z.string().trim().optional().nullable(),
  state: z.string().trim().optional().nullable(),
  gstin: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => !v || GSTIN_REGEX.test(v), { message: 'GSTIN must be 15 characters (e.g. 29ABCDE1234F1Z5).' })
    .optional()
    .nullable(),
  customerType: z.enum(['RETAIL', 'WHOLESALE', 'CORPORATE', 'WALK_IN']).default('RETAIL'),
  discountPercent: z.number().min(0, 'Discount cannot be negative.').max(100, 'Discount cannot exceed 100%.').default(0),
  notes: z.string().trim().optional().nullable(),
});

export const setupAccountFields = {
  usernameRegex: USERNAME_REGEX,
};

export interface InvoiceTemplateConfig {
  accentColor: string;
  headerStyle: 'classic' | 'modern' | 'minimal';
  showLogo: boolean;
  showGstin: boolean;
  showHsn: boolean;
  showImei: boolean;
  showDiscount: boolean;
  showCustomerAddress: boolean;
  showTerms: boolean;
  showSignature: boolean;
  headerNote: string;
  footerNote: string;
  fontScale: 'compact' | 'normal' | 'large';
}

export const DEFAULT_INVOICE_TEMPLATE_CONFIG: InvoiceTemplateConfig = {
  accentColor: '#0F172A',
  headerStyle: 'modern',
  showLogo: true,
  showGstin: true,
  showHsn: true,
  showImei: true,
  showDiscount: true,
  showCustomerAddress: true,
  showTerms: true,
  showSignature: true,
  headerNote: '',
  footerNote: 'Thank you for your business!',
  fontScale: 'normal',
};

export interface EmailConfig {
  enabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass?: string;
  hasPassword?: boolean;
  fromName: string;
  fromEmail: string;
  subjectTemplate: string;
  bodyTemplate: string;
}

export const DEFAULT_EMAIL_CONFIG: EmailConfig = {
  enabled: false,
  smtpHost: '',
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: '',
  smtpPass: '',
  fromName: 'MobileShop ERP',
  fromEmail: '',
  subjectTemplate: 'Invoice {{invoiceNumber}} from {{shopName}}',
  bodyTemplate:
    'Dear {{customerName}},\n\nThank you for shopping with {{shopName}}.\nPlease find attached your invoice {{invoiceNumber}} dated {{invoiceDate}} for {{currency}}{{grandTotal}}.\nBalance Due: {{currency}}{{balanceDue}}.\n\nWarm regards,\n{{shopName}}',
};
