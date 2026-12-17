import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { DEFAULT_INVOICE_TEMPLATE_CONFIG, InvoiceTemplateConfig } from '@mobileshop/shared';
import { config } from '../config/env';
import { prisma, toNumber } from '../db/prisma';
import { AppError } from '../middleware/errorHandler';

function formatMoney(currency: string, val: number): string {
  const safeCurrency = currency === '₹' ? 'Rs.' : currency;
  return `${safeCurrency} ${val.toFixed(2)}`;
}

function resolveLogoDiskPath(logoUrl?: string | null): string | null {
  if (!logoUrl) return null;
  if (logoUrl.startsWith('/uploads/')) {
    const rel = logoUrl.slice('/uploads/'.length);
    const full = path.join(config.uploadDir, rel);
    if (fs.existsSync(full)) return full;
  }
  if (fs.existsSync(logoUrl)) return logoUrl;
  return null;
}

export function resolveInvoiceTemplate(raw: unknown): InvoiceTemplateConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<InvoiceTemplateConfig>;
  return { ...DEFAULT_INVOICE_TEMPLATE_CONFIG, ...obj };
}

export async function generateInvoicePdfBuffer(
  invoiceId: string,
  paperSize: '58mm' | '80mm' | 'A4' = 'A4'
): Promise<{ buffer: Buffer; fileName: string }> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      customer: true,
      items: true,
      payments: true,
      user: { select: { fullName: true } },
    },
  });
  if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND');

  const settings = await prisma.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });
  const tpl = resolveInvoiceTemplate(settings.invoiceTemplateConfig);
  const currency = settings.currencySymbol || 'Rs.';
  const logoPath = tpl.showLogo ? resolveLogoDiskPath(settings.logoUrl) : null;
  const accent = tpl.accentColor || '#0F172A';
  const fontMult = tpl.fontScale === 'compact' ? 0.9 : tpl.fontScale === 'large' ? 1.1 : 1;

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const isThermal = paperSize === '58mm' || paperSize === '80mm';
    const widthPt = paperSize === '58mm' ? 164 : paperSize === '80mm' ? 226 : 595.28;
    const heightPt = isThermal ? 720 : 841.89;
    const margin = isThermal ? 10 : 40;

    const doc = new PDFDocument({
      size: [widthPt, heightPt],
      margin,
    });

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => {
      resolve({
        buffer: Buffer.concat(chunks),
        fileName: `${invoice.invoiceNumber}-${paperSize}.pdf`,
      });
    });
    doc.on('error', reject);

    const contentWidth = widthPt - margin * 2;

    if (isThermal) {
      if (logoPath) {
        try {
          const logoW = paperSize === '58mm' ? 36 : 44;
          doc.image(logoPath, (widthPt - logoW) / 2, doc.y, { width: logoW });
          doc.moveDown(2.6);
        } catch {
          // ignore unsupported image
        }
      }

      doc.fontSize((paperSize === '58mm' ? 10 : 12) * fontMult).font('Helvetica-Bold').fillColor(accent).text(settings.shopName, { align: 'center' });
      doc.fillColor('#0F172A').fontSize(7 * fontMult).font('Helvetica');
      if (settings.address) doc.text(settings.address, { align: 'center' });
      if (settings.phone) doc.text(`Ph: ${settings.phone}`, { align: 'center' });
      if (tpl.showGstin && settings.gstin && invoice.isGst) doc.text(`GSTIN: ${settings.gstin}`, { align: 'center' });
      if (tpl.headerNote) doc.text(tpl.headerNote, { align: 'center' });
      doc.moveDown(0.35);
      doc.text('-'.repeat(paperSize === '58mm' ? 32 : 44), { align: 'center' });

      doc.fontSize(8 * fontMult).font('Helvetica-Bold').text(invoice.isGst ? 'TAX INVOICE' : 'RETAIL RECEIPT', { align: 'center' });
      doc.fontSize(7 * fontMult).font('Helvetica');
      doc.text(`No: ${invoice.invoiceNumber}`);
      doc.text(`Date: ${new Date(invoice.invoiceDate).toLocaleString()}`);
      doc.text(`Customer: ${invoice.customer.name}`);
      if (invoice.customer.mobile && invoice.customer.mobile !== '0000000000') doc.text(`Mobile: ${invoice.customer.mobile}`);
      doc.text('-'.repeat(paperSize === '58mm' ? 32 : 44));

      for (const item of invoice.items) {
        doc.font('Helvetica-Bold').fontSize(7 * fontMult).text(item.itemName);
        if (tpl.showImei && item.imeiSnapshot) {
          doc.font('Helvetica').fontSize(6.5 * fontMult).text(`IMEI/SN: ${item.imeiSnapshot}`);
        }
        doc.font('Helvetica').fontSize(7 * fontMult);
        const discText = tpl.showDiscount && toNumber(item.discountAmount) > 0 ? ` (-${toNumber(item.discountAmount).toFixed(0)})` : '';
        doc.text(`${item.quantity} x ${toNumber(item.unitPrice).toFixed(2)}${discText} = ${toNumber(item.lineTotal).toFixed(2)}`, { align: 'right' });
      }

      doc.text('-'.repeat(paperSize === '58mm' ? 32 : 44));
      doc.text(`Subtotal: ${formatMoney(currency, toNumber(invoice.subtotal))}`, { align: 'right' });
      if (tpl.showDiscount && toNumber(invoice.totalDiscount) > 0) {
        doc.text(`Discount: -${formatMoney(currency, toNumber(invoice.totalDiscount))}`, { align: 'right' });
      }
      if (invoice.isGst && toNumber(invoice.taxTotal) > 0) {
        if (toNumber(invoice.cgstTotal) > 0) {
          doc.text(`CGST: ${formatMoney(currency, toNumber(invoice.cgstTotal))}`, { align: 'right' });
          doc.text(`SGST: ${formatMoney(currency, toNumber(invoice.sgstTotal))}`, { align: 'right' });
        }
        if (toNumber(invoice.igstTotal) > 0) {
          doc.text(`IGST: ${formatMoney(currency, toNumber(invoice.igstTotal))}`, { align: 'right' });
        }
      }
      doc.font('Helvetica-Bold').fontSize(9 * fontMult).fillColor(accent).text(`TOTAL: ${formatMoney(currency, toNumber(invoice.grandTotal))}`, { align: 'right' });
      doc.fillColor('#0F172A').font('Helvetica').fontSize(7 * fontMult);
      doc.text(`Paid: ${formatMoney(currency, toNumber(invoice.paidAmount))}`, { align: 'right' });
      if (toNumber(invoice.balanceDue) > 0) {
        doc.text(`Balance Due: ${formatMoney(currency, toNumber(invoice.balanceDue))}`, { align: 'right' });
      }
      doc.moveDown(0.5);
      doc.text(tpl.footerNote || settings.invoiceFooter, { align: 'center' });
      if (invoice.isGst) {
        doc.fontSize(6).text(settings.gstDisclaimer, { align: 'center' });
      }
    } else {
      // A4 Invoice Layout supporting Modern / Classic / Minimal & Logo
      const startY = margin;
      if (tpl.headerStyle === 'modern') {
        doc.rect(margin, startY, contentWidth, 4).fill(accent);
      }

      const headerTop = tpl.headerStyle === 'modern' ? startY + 12 : startY;
      let textLeft = margin;
      if (logoPath) {
        try {
          doc.image(logoPath, margin, headerTop, { fit: [56, 56] });
          textLeft = margin + 68;
        } catch {
          // ignore
        }
      }

      doc.fillColor(accent).font('Helvetica-Bold').fontSize(18 * fontMult).text(settings.shopName, textLeft, headerTop);
      doc.fillColor('#334155').font('Helvetica').fontSize(9 * fontMult);
      if (settings.address) doc.text(settings.address, textLeft);
      doc.text(`State: ${settings.state}${settings.phone ? ` | Phone: ${settings.phone}` : ''}`, textLeft);
      if (tpl.showGstin && settings.gstin && invoice.isGst) doc.text(`GSTIN: ${settings.gstin}`, textLeft);
      if (tpl.headerNote) doc.text(tpl.headerNote, textLeft);

      doc.fillColor(accent).font('Helvetica-Bold').fontSize(14 * fontMult).text(invoice.isGst ? 'TAX INVOICE' : 'INVOICE', margin, headerTop, {
        align: 'right',
        width: contentWidth,
      });
      doc.fillColor('#0F172A').font('Helvetica').fontSize(9 * fontMult);
      doc.text(`Invoice #: ${invoice.invoiceNumber}`, margin, headerTop + 22, { align: 'right', width: contentWidth });
      doc.text(`Date: ${new Date(invoice.invoiceDate).toLocaleString()}`, margin, headerTop + 35, { align: 'right', width: contentWidth });
      doc.text(`Status: ${invoice.paymentStatus}`, margin, headerTop + 48, { align: 'right', width: contentWidth });

      doc.y = Math.max(doc.y, headerTop + 68) + 12;
      const yBill = doc.y;
      doc.rect(margin, yBill, contentWidth, 62).stroke('#CBD5E1');
      doc.font('Helvetica-Bold').fontSize(9 * fontMult).fillColor(accent).text('Bill To:', margin + 10, yBill + 8);
      doc.font('Helvetica').fontSize(9 * fontMult).fillColor('#0F172A');
      doc.text(invoice.customer.name, margin + 10, yBill + 22);
      doc.text(
        `Mobile: ${invoice.customer.mobile}${tpl.showGstin && invoice.customer.gstin ? ` | GSTIN: ${invoice.customer.gstin}` : ''}`,
        margin + 10,
        yBill + 35
      );
      if (tpl.showCustomerAddress && invoice.customer.address) {
        doc.text(invoice.customer.address, margin + 10, yBill + 47);
      }

      doc.y = yBill + 76;

      // Table Header
      const colX = {
        idx: margin,
        item: margin + 24,
        hsn: margin + 215,
        qty: margin + 275,
        rate: margin + 315,
        gst: margin + 385,
        total: margin + 445,
      };
      const headerY = doc.y;
      doc.rect(margin, headerY, contentWidth, 22).fill(accent);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5 * fontMult);
      doc.text('#', colX.idx + 4, headerY + 7);
      doc.text(tpl.showImei ? 'Item & IMEI/Serial' : 'Item', colX.item, headerY + 7);
      if (tpl.showHsn) doc.text('HSN/SAC', colX.hsn, headerY + 7);
      doc.text('Qty', colX.qty, headerY + 7);
      doc.text('Rate', colX.rate, headerY + 7);
      doc.text('GST', colX.gst, headerY + 7);
      doc.text('Total', colX.total, headerY + 7, { width: 65, align: 'right' });

      doc.fillColor('#0F172A').font('Helvetica').fontSize(8.5 * fontMult);
      let rowY = headerY + 28;

      invoice.items.forEach((item, index) => {
        doc.font('Helvetica-Bold').text(String(index + 1), colX.idx + 4, rowY);
        doc.text(item.itemName, colX.item, rowY, { width: 185 });
        const itemBottom = doc.y;
        if (tpl.showImei && item.imeiSnapshot) {
          doc.font('Helvetica').fontSize(7.5 * fontMult).fillColor('#475569').text(`IMEI/SN: ${item.imeiSnapshot}`, colX.item, itemBottom);
        }
        doc.fillColor('#0F172A').font('Helvetica').fontSize(8.5 * fontMult);
        if (tpl.showHsn) doc.text(item.hsnSacCode || '-', colX.hsn, rowY);
        doc.text(String(item.quantity), colX.qty, rowY);
        doc.text(toNumber(item.unitPrice).toFixed(2), colX.rate, rowY);
        doc.text(`${toNumber(item.gstPercent).toFixed(0)}%`, colX.gst, rowY);
        doc.text(toNumber(item.lineTotal).toFixed(2), colX.total, rowY, { width: 65, align: 'right' });

        rowY = Math.max(doc.y, rowY + 18) + 6;
        doc.moveTo(margin, rowY - 3).lineTo(margin + contentWidth, rowY - 3).stroke('#E2E8F0');
      });

      doc.y = rowY + 10;
      const summaryX = margin + 310;
      const summaryW = contentWidth - 310;

      const addSummaryRow = (label: string, val: string, bold = false) => {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize((bold ? 10 : 9) * fontMult).fillColor(bold ? accent : '#0F172A');
        const y = doc.y;
        doc.text(label, summaryX, y, { width: 110 });
        doc.text(val, summaryX + 110, y, { width: summaryW - 110, align: 'right' });
        doc.moveDown(0.35);
      };

      addSummaryRow('Subtotal', formatMoney(currency, toNumber(invoice.subtotal)));
      if (tpl.showDiscount && toNumber(invoice.totalDiscount) > 0) {
        addSummaryRow('Discount', `-${formatMoney(currency, toNumber(invoice.totalDiscount))}`);
      }
      addSummaryRow('Taxable Value', formatMoney(currency, toNumber(invoice.taxableTotal)));
      if (invoice.isGst) {
        if (toNumber(invoice.cgstTotal) > 0) {
          addSummaryRow('CGST', formatMoney(currency, toNumber(invoice.cgstTotal)));
          addSummaryRow('SGST', formatMoney(currency, toNumber(invoice.sgstTotal)));
        }
        if (toNumber(invoice.igstTotal) > 0) {
          addSummaryRow('IGST', formatMoney(currency, toNumber(invoice.igstTotal)));
        }
      }
      if (toNumber(invoice.roundOff) !== 0) {
        addSummaryRow('Round Off', formatMoney(currency, toNumber(invoice.roundOff)));
      }
      addSummaryRow('Grand Total', formatMoney(currency, toNumber(invoice.grandTotal)), true);
      addSummaryRow('Amount Paid', formatMoney(currency, toNumber(invoice.paidAmount)));
      addSummaryRow('Balance Due', formatMoney(currency, toNumber(invoice.balanceDue)), true);

      doc.fillColor('#0F172A').moveDown(1.5);
      if (tpl.showTerms && invoice.terms) {
        doc.font('Helvetica-Bold').fontSize(8).text('Terms & Conditions:', margin);
        doc.font('Helvetica').fontSize(7.5).text(invoice.terms, margin, doc.y, { width: contentWidth - 150 });
      }
      if (tpl.showSignature) {
        const sigY = doc.y - 10;
        doc.font('Helvetica').fontSize(8).text('Authorised Signatory', margin + contentWidth - 130, sigY + 24, {
          width: 130,
          align: 'center',
        });
        doc.moveTo(margin + contentWidth - 130, sigY + 20).lineTo(margin + contentWidth, sigY + 20).stroke('#94A3B8');
      }
      doc.moveDown(1.2);
      doc.font('Helvetica-Oblique').fontSize(8.5).text(tpl.footerNote || settings.invoiceFooter, margin, doc.y, {
        align: 'center',
        width: contentWidth,
      });
      if (invoice.isGst) {
        doc.font('Helvetica').fontSize(7).fillColor('#64748B').text(settings.gstDisclaimer, margin, doc.y + 4, {
          align: 'center',
          width: contentWidth,
        });
      }
    }

    doc.end();
  });
}

export async function generateRepairReceiptPdfBuffer(jobId: string): Promise<{ buffer: Buffer; fileName: string }> {
  const job = await prisma.repairJob.findUnique({
    where: { id: jobId },
    include: { customer: true, technician: { select: { fullName: true } } },
  });
  if (!job) throw new AppError('Repair job not found.', 404, 'REPAIR_JOB_NOT_FOUND');
  const settings = await prisma.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });
  const logoPath = resolveLogoDiskPath(settings.logoUrl);

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve({ buffer: Buffer.concat(chunks), fileName: `${job.jobNumber}-intake.pdf` }));
    doc.on('error', reject);

    let textX = 40;
    if (logoPath) {
      try {
        doc.image(logoPath, 40, 40, { fit: [48, 48] });
        textX = 98;
      } catch {
        // ignore
      }
    }

    doc.font('Helvetica-Bold').fontSize(18).text(settings.shopName, textX, 40);
    doc.font('Helvetica').fontSize(9);
    if (settings.address) doc.text(settings.address, textX);
    if (settings.phone) doc.text(`Phone: ${settings.phone}`, textX);
    doc.moveDown(1.2);

    doc.font('Helvetica-Bold').fontSize(14).text(`MOBILE REPAIR INTAKE RECEIPT — ${job.jobNumber}`, 40);
    doc.font('Helvetica').fontSize(9).text(`Received Date: ${new Date(job.receivedAt).toLocaleString()}`);
    doc.text(`Status: ${job.status}`);
    doc.moveDown(0.8);

    doc.font('Helvetica-Bold').fontSize(10).text('Customer Details');
    doc.font('Helvetica').fontSize(9);
    doc.text(`Name: ${job.customer.name} | Mobile: ${job.customer.mobile}`);
    doc.moveDown(0.6);

    doc.font('Helvetica-Bold').fontSize(10).text('Device & Issue Details');
    doc.font('Helvetica').fontSize(9);
    doc.text(`Device: ${job.deviceBrand} ${job.deviceModel}`);
    if (job.imei) doc.text(`IMEI: ${job.imei}`);
    if (job.serialNumber) doc.text(`Serial No: ${job.serialNumber}`);
    doc.text(`Reported Problem: ${job.reportedProblem}`);
    if (job.physicalCondition) doc.text(`Physical Condition: ${job.physicalCondition}`);
    if (job.accessoriesReceived) doc.text(`Accessories Received: ${job.accessoriesReceived}`);
    if (job.technician) doc.text(`Assigned Technician: ${job.technician.fullName}`);
    if (job.expectedDeliveryDate) {
      doc.text(`Expected Delivery: ${new Date(job.expectedDeliveryDate).toLocaleDateString()}`);
    }
    doc.moveDown(0.6);

    doc.font('Helvetica-Bold').fontSize(10).text('Estimate & Advance');
    doc.font('Helvetica').fontSize(9);
    doc.text(`Estimated Cost: Rs. ${toNumber(job.estimatedCost).toFixed(2)}`);
    doc.text(`Advance Paid: Rs. ${toNumber(job.advancePaid).toFixed(2)}`);
    doc.moveDown(1.5);
    doc.fontSize(8).text('Please bring this receipt when collecting your repaired device. Data backup is customer responsibility.');

    doc.end();
  });
}

export async function generateReportPdfBuffer(
  title: string,
  columns: string[],
  rows: Array<Array<string | number>>
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32 });
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.font('Helvetica-Bold').fontSize(15).text(title);
    doc.font('Helvetica').fontSize(8).text(`Generated: ${new Date().toLocaleString()}`);
    doc.moveDown(0.8);

    const usableWidth = 777;
    const colWidth = usableWidth / Math.max(1, columns.length);

    let y = doc.y;
    doc.rect(32, y, usableWidth, 20).fill('#0F172A');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
    columns.forEach((col, i) => {
      doc.text(col, 36 + i * colWidth, y + 6, { width: colWidth - 6, ellipsis: true });
    });

    y += 24;
    doc.fillColor('#0F172A').font('Helvetica').fontSize(8);

    for (const row of rows) {
      if (y > 540) {
        doc.addPage();
        y = 32;
      }
      row.forEach((cell, i) => {
        doc.text(String(cell ?? ''), 36 + i * colWidth, y, { width: colWidth - 6, ellipsis: true });
      });
      y += 16;
      doc.moveTo(32, y - 3).lineTo(32 + usableWidth, y - 3).stroke('#E2E8F0');
    }

    doc.end();
  });
}
