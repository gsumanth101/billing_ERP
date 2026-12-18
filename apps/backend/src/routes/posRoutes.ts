import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@mobileshop/shared';
import { prisma } from '../db/prisma';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import {
  addInvoicePayment,
  cancelInvoice,
  createSaleInvoice,
  deleteInvoices,
  processSalesReturn,
  updateInvoice,
} from '../services/invoiceService';
import { generateInvoicePdfBuffer } from '../services/pdfService';
import { sendInvoiceEmail } from '../services/emailService';
import { exportReportToCsv, exportReportToExcel } from '../services/reportService';
import { toNumber } from '../db/prisma';

const router = Router();
router.use(authenticate);

const invoiceLineItemSchema = z.object({
  productId: z.string().optional().nullable(),
  itemName: z.string().optional(),
  hsnSacCode: z.string().optional().nullable(),
  quantity: z.number().int().positive(),
  unitPrice: z.number().min(0).optional(),
  discountPercent: z.number().min(0).max(100).optional(),
  discountAmount: z.number().min(0).optional(),
  gstPercent: z.number().min(0).max(28).optional(),
  serializedDeviceId: z.string().optional().nullable(),
});

const createInvoiceSchema = z.object({
  idempotencyKey: z.string().optional(),
  customerId: z.string().optional(),
  customerInline: z
    .object({
      name: z.string().optional(),
      mobile: z.string().optional(),
      email: z.string().optional(),
      state: z.string().optional(),
      gstin: z.string().optional(),
    })
    .optional(),
  isGst: z.boolean().optional(),
  supplyType: z.enum(['INTRA_STATE', 'INTER_STATE', 'NON_GST']).optional(),
  taxMode: z.enum(['EXCLUSIVE', 'INCLUSIVE']).optional(),
  invoiceDiscountAmount: z.number().min(0).optional(),
  invoiceDiscountPercent: z.number().min(0).max(100).optional(),
  items: z.array(invoiceLineItemSchema).min(1),
  payments: z
    .array(
      z.object({
        paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']),
        amount: z.number().min(0),
        referenceNo: z.string().optional().nullable(),
        notes: z.string().optional().nullable(),
      })
    )
    .optional(),
  notes: z.string().optional().nullable(),
  terms: z.string().optional().nullable(),
});

const updateInvoiceSchema = z.object({
  customerId: z.string().optional(),
  isGst: z.boolean().optional(),
  supplyType: z.enum(['INTRA_STATE', 'INTER_STATE', 'NON_GST']).optional(),
  taxMode: z.enum(['EXCLUSIVE', 'INCLUSIVE']).optional(),
  invoiceDiscountAmount: z.number().min(0).optional(),
  invoiceDiscountPercent: z.number().min(0).max(100).optional(),
  items: z.array(invoiceLineItemSchema).min(1),
  notes: z.string().optional().nullable(),
  terms: z.string().optional().nullable(),
  editNotes: z.string().trim().min(3, 'Edit notes must be at least 3 characters.'),
});

router.get('/invoices', requirePermission([PERMISSIONS.INVOICES_VIEW, PERMISSIONS.SALES_VIEW]), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const paymentStatus = req.query.paymentStatus ? String(req.query.paymentStatus) : undefined;
    const invoiceType = req.query.invoiceType ? String(req.query.invoiceType) : undefined;
    const customerId = req.query.customerId ? String(req.query.customerId) : undefined;
    const startDate = req.query.startDate ? new Date(String(req.query.startDate)) : undefined;
    const endDate = req.query.endDate
      ? new Date(new Date(String(req.query.endDate)).setHours(23, 59, 59, 999))
      : undefined;

    const invoices = await prisma.invoice.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(paymentStatus ? { paymentStatus: paymentStatus as 'PAID' | 'PARTIAL' | 'DUE' | 'REFUNDED' | 'CANCELLED' } : {}),
        ...(invoiceType ? { invoiceType: invoiceType as 'SALE' | 'SERVICE' | 'RETURN' | 'CREDIT_NOTE' } : {}),
        ...(customerId ? { customerId } : {}),
        ...(startDate || endDate
          ? {
              invoiceDate: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {}),
        ...(q
          ? {
              OR: [
                { invoiceNumber: { contains: q, mode: 'insensitive' } },
                { customer: { name: { contains: q, mode: 'insensitive' } } },
                { customer: { mobile: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        customer: { select: { id: true, name: true, mobile: true, gstin: true } },
        user: { select: { id: true, fullName: true } },
        items: true,
        payments: true,
        revisions: {
          include: { editedBy: { select: { id: true, fullName: true, username: true } } },
          orderBy: { revisionNumber: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 250,
    });

    res.json({ success: true, data: invoices });
  } catch (err) {
    next(err);
  }
});

router.get('/invoices/export', requirePermission([PERMISSIONS.INVOICES_VIEW, PERMISSIONS.SALES_VIEW]), async (req, res, next) => {
  try {
    const format = String(req.query.format || 'xlsx').toLowerCase();
    const startDate = req.query.startDate ? new Date(String(req.query.startDate)) : undefined;
    const endDate = req.query.endDate
      ? new Date(new Date(String(req.query.endDate)).setHours(23, 59, 59, 999))
      : undefined;

    const invoices = await prisma.invoice.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(startDate || endDate
          ? {
              invoiceDate: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {}),
      },
      include: { customer: { select: { name: true, mobile: true } } },
      orderBy: { invoiceDate: 'desc' },
    });

    const columns = ['Invoice #', 'Date', 'Type', 'Customer', 'Mobile', 'Taxable', 'GST', 'Discount', 'Grand Total', 'Paid', 'Balance Due', 'Status'];
    const rows = invoices.map((i) => [
      i.invoiceNumber,
      new Date(i.invoiceDate).toLocaleString(),
      i.invoiceType,
      i.customer?.name || '-',
      i.customer?.mobile || '-',
      toNumber(i.taxableTotal),
      toNumber(i.taxTotal),
      toNumber(i.totalDiscount),
      toNumber(i.grandTotal),
      toNumber(i.paidAmount),
      toNumber(i.balanceDue),
      i.paymentStatus,
    ]);

    if (format === 'csv') {
      const csv = exportReportToCsv(columns, rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="mobileshop-sales.csv"');
      res.send(csv);
      return;
    }

    const buf = await exportReportToExcel('Sales & Invoices Export', columns, rows);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="mobileshop-sales.xlsx"');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

router.get('/invoices/:id', requirePermission([PERMISSIONS.INVOICES_VIEW, PERMISSIONS.SALES_VIEW]), async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: String(req.params.id) },
      include: {
        customer: true,
        items: { include: { product: true, serializedDevice: true } },
        payments: { orderBy: { paymentDate: 'asc' } },
        user: { select: { id: true, fullName: true, username: true } },
        revisions: {
          include: { editedBy: { select: { id: true, fullName: true, username: true } } },
          orderBy: { revisionNumber: 'desc' },
        },
        repairJob: true,
      },
    });
    if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND');
    res.json({ success: true, data: invoice });
  } catch (err) {
    next(err);
  }
});

router.get('/invoices/:id/revisions', requirePermission([PERMISSIONS.INVOICES_VIEW, PERMISSIONS.SALES_VIEW]), async (req, res, next) => {
  try {
    const revisions = await prisma.invoiceRevision.findMany({
      where: { invoiceId: String(req.params.id) },
      include: { editedBy: { select: { id: true, fullName: true, username: true } } },
      orderBy: { revisionNumber: 'desc' },
    });
    res.json({ success: true, data: revisions });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/invoices/:id',
  requirePermission([PERMISSIONS.INVOICES_CANCEL, PERMISSIONS.SALES_RETURN]),
  validateBody(updateInvoiceSchema),
  async (req, res, next) => {
    try {
      const updated = await updateInvoice(String(req.params.id), req.body, req.user!);
      res.json({ success: true, data: updated, message: 'Invoice updated and revision saved.' });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/invoices',
  requirePermission([PERMISSIONS.POS_ACCESS, PERMISSIONS.INVOICES_CREATE]),
  validateBody(createInvoiceSchema),
  async (req, res, next) => {
    try {
      const result = await createSaleInvoice(req.body, req.user!);
      res.status(result.deduplicated ? 200 : 201).json({
        success: true,
        data: result.invoice,
        deduplicated: result.deduplicated,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/invoices/:id/payments',
  requirePermission(PERMISSIONS.PAYMENTS_CREATE),
  validateBody(
    z.object({
      paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']),
      amount: z.number().positive(),
      referenceNo: z.string().optional().nullable(),
      notes: z.string().optional().nullable(),
    })
  ),
  async (req, res, next) => {
    try {
      const result = await addInvoicePayment(String(req.params.id), req.body, req.user!);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/invoices/:id/cancel',
  requirePermission(PERMISSIONS.INVOICES_CANCEL),
  validateBody(z.object({ reason: z.string().trim().min(3) })),
  async (req, res, next) => {
    try {
      const invoice = await cancelInvoice(String(req.params.id), req.body.reason, req.user!);
      res.json({ success: true, data: invoice });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/invoices/:id',
  requirePermission(PERMISSIONS.INVOICES_CANCEL),
  async (req, res, next) => {
    try {
      const result = await deleteInvoices({ ids: [String(req.params.id)] }, req.user!);
      if (result.deletedCount === 0) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND');
      res.json({ success: true, data: result, message: 'Invoice removed successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/invoices/bulk-delete',
  requirePermission(PERMISSIONS.INVOICES_CANCEL),
  validateBody(
    z.object({
      ids: z.array(z.string()).optional(),
      deleteAll: z.boolean().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      if (!req.body.deleteAll && (!req.body.ids || req.body.ids.length === 0)) {
        throw new AppError('Select at least one invoice to remove.', 400, 'NO_SELECTION');
      }
      const result = await deleteInvoices(req.body, req.user!);
      res.json({
        success: true,
        data: result,
        message: `Removed ${result.deletedCount} invoice(s).`,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/invoices/:id/return',
  requirePermission(PERMISSIONS.SALES_RETURN),
  validateBody(
    z.object({
      items: z.array(z.object({ invoiceItemId: z.string(), quantity: z.number().int().positive() })).min(1),
      refundMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']).optional(),
      refundAmount: z.number().min(0).optional(),
      reason: z.string().trim().min(2),
    })
  ),
  async (req, res, next) => {
    try {
      const creditNote = await processSalesReturn(String(req.params.id), req.body, req.user!);
      res.status(201).json({ success: true, data: creditNote });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/invoices/:id/pdf', requirePermission([PERMISSIONS.INVOICES_VIEW, PERMISSIONS.INVOICES_PRINT]), async (req, res, next) => {
  try {
    const paper = (String(req.query.paper || 'A4') as '58mm' | '80mm' | 'A4');
    const validPaper = ['58mm', '80mm', 'A4'].includes(paper) ? paper : 'A4';
    const { buffer, fileName } = await generateInvoicePdfBuffer(String(req.params.id), validPaper);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/invoices/:id/email',
  requirePermission([PERMISSIONS.INVOICES_VIEW, PERMISSIONS.INVOICES_PRINT]),
  validateBody(
    z.object({
      toEmail: z.string().email().optional(),
      paperSize: z.enum(['58mm', '80mm', 'A4']).optional(),
      subject: z.string().optional(),
      body: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const result = await sendInvoiceEmail({
        invoiceId: String(req.params.id),
        toEmail: req.body.toEmail,
        paperSize: req.body.paperSize,
        customSubject: req.body.subject,
        customBody: req.body.body,
        userId: req.user!.id,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

// Held Bills
router.get('/held-bills', requirePermission(PERMISSIONS.POS_HOLD_BILL), async (req, res, next) => {
  try {
    const bills = await prisma.heldBill.findMany({
      where: { branchId: req.user!.branchId },
      include: { customer: { select: { id: true, name: true, mobile: true } }, user: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: bills });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/held-bills',
  requirePermission(PERMISSIONS.POS_HOLD_BILL),
  validateBody(
    z.object({
      customerId: z.string().optional().nullable(),
      cartData: z.any(),
      notes: z.string().optional().nullable(),
    })
  ),
  async (req, res, next) => {
    try {
      const count = await prisma.heldBill.count({ where: { branchId: req.user!.branchId } });
      const billNumber = `HOLD-${String(count + 1).padStart(3, '0')}`;
      const bill = await prisma.heldBill.create({
        data: {
          billNumber,
          customerId: req.body.customerId || null,
          branchId: req.user!.branchId,
          userId: req.user!.id,
          cartData: req.body.cartData,
          notes: req.body.notes || null,
        },
        include: { customer: true },
      });
      res.status(201).json({ success: true, data: bill });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/held-bills/:id', requirePermission(PERMISSIONS.POS_HOLD_BILL), async (req, res, next) => {
  try {
    await prisma.heldBill.delete({ where: { id: String(req.params.id) } });
    res.json({ success: true, message: 'Held bill removed.' });
  } catch (err) {
    next(err);
  }
});

router.get('/pos/highlights', requirePermission(PERMISSIONS.POS_ACCESS), async (req, res, next) => {
  try {
    const branchId = req.user!.branchId;
    const recentItems = await prisma.invoiceItem.findMany({
      where: {
        productId: { not: null },
        invoice: { branchId, status: 'FINALIZED', invoiceType: { in: ['SALE', 'SERVICE'] } },
      },
      orderBy: { invoice: { invoiceDate: 'desc' } },
      take: 80,
      select: { productId: true, quantity: true },
    });

    const recentIds: string[] = [];
    const freqMap = new Map<string, number>();
    for (const item of recentItems) {
      if (!item.productId) continue;
      if (!recentIds.includes(item.productId) && recentIds.length < 8) {
        recentIds.push(item.productId);
      }
      freqMap.set(item.productId, (freqMap.get(item.productId) || 0) + item.quantity);
    }

    const freqIds = Array.from(freqMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([id]) => id);

    res.json({
      success: true,
      data: {
        recentlySoldIds: recentIds,
        frequentlySoldIds: freqIds,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
