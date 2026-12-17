import nodemailer from 'nodemailer';
import { DEFAULT_EMAIL_CONFIG, EmailConfig } from '@mobileshop/shared';
import { prisma, toNumber } from '../db/prisma';
import { AppError, recordAuditLog } from '../middleware/errorHandler';
import { generateInvoicePdfBuffer } from './pdfService';

export function resolveEmailConfig(raw: unknown): EmailConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<EmailConfig>;
  return {
    ...DEFAULT_EMAIL_CONFIG,
    ...obj,
  };
}

export function sanitizeEmailConfigForClient(raw: unknown): EmailConfig {
  const cfg = resolveEmailConfig(raw);
  return {
    ...cfg,
    hasPassword: Boolean(cfg.smtpPass),
    smtpPass: cfg.smtpPass ? '••••••••' : '',
  };
}

function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? '');
}

async function buildTransporter(cfg: EmailConfig) {
  if (!cfg.smtpHost || !cfg.smtpUser || !cfg.smtpPass) {
    throw new AppError(
      'SMTP email is not configured. Go to Settings → Email & Notifications to configure SMTP.',
      400,
      'EMAIL_NOT_CONFIGURED'
    );
  }

  return nodemailer.createTransport({
    host: cfg.smtpHost,
    port: Number(cfg.smtpPort || 587),
    secure: Boolean(cfg.smtpSecure),
    auth: {
      user: cfg.smtpUser,
      pass: cfg.smtpPass,
    },
  });
}

export async function sendTestEmail(toEmail: string) {
  const settings = await prisma.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });
  const cfg = resolveEmailConfig(settings.emailConfig);
  const transporter = await buildTransporter(cfg);

  const fromAddr = cfg.fromEmail || cfg.smtpUser;
  const from = cfg.fromName ? `"${cfg.fromName}" <${fromAddr}>` : fromAddr;

  await transporter.sendMail({
    from,
    to: toEmail,
    subject: `Test Email — ${settings.shopName}`,
    text: `Hello,\n\nThis is a test email from ${settings.shopName} (MobileShop ERP). Your SMTP settings are working properly!\n`,
  });

  return { sentTo: toEmail };
}

export async function sendInvoiceEmail(params: {
  invoiceId: string;
  toEmail?: string;
  paperSize?: '58mm' | '80mm' | 'A4';
  customSubject?: string;
  customBody?: string;
  userId?: string;
}) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: params.invoiceId },
    include: { customer: true },
  });
  if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND');

  const recipient = (params.toEmail || invoice.customer.email || '').trim();
  if (!recipient) {
    throw new AppError('Recipient email address is required.', 400, 'EMAIL_REQUIRED');
  }

  const settings = await prisma.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });
  const cfg = resolveEmailConfig(settings.emailConfig);
  const transporter = await buildTransporter(cfg);

  const { buffer, fileName } = await generateInvoicePdfBuffer(
    invoice.id,
    params.paperSize || 'A4'
  );

  const vars: Record<string, string> = {
    invoiceNumber: invoice.invoiceNumber,
    customerName: invoice.customer.name,
    shopName: settings.shopName,
    invoiceDate: new Date(invoice.invoiceDate).toLocaleDateString(),
    grandTotal: toNumber(invoice.grandTotal).toFixed(2),
    balanceDue: toNumber(invoice.balanceDue).toFixed(2),
    currency: settings.currencySymbol === '₹' ? 'Rs. ' : settings.currencySymbol || 'Rs. ',
  };

  const subject = params.customSubject || renderTemplate(cfg.subjectTemplate, vars);
  const text = params.customBody || renderTemplate(cfg.bodyTemplate, vars);

  const fromAddr = cfg.fromEmail || cfg.smtpUser;
  const from = cfg.fromName ? `"${cfg.fromName}" <${fromAddr}>` : fromAddr;

  await transporter.sendMail({
    from,
    to: recipient,
    subject,
    text,
    attachments: [
      {
        filename: fileName,
        content: buffer,
        contentType: 'application/pdf',
      },
    ],
  });

  await recordAuditLog({
    userId: params.userId,
    action: 'EMAIL_INVOICE',
    entityType: 'Invoice',
    entityId: invoice.id,
    details: { invoiceNumber: invoice.invoiceNumber, recipient },
  });

  return { sentTo: recipient, invoiceNumber: invoice.invoiceNumber };
}
