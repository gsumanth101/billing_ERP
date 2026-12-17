import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, REPAIR_STATUSES } from '@mobileshop/shared';
import { prisma } from '../db/prisma';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import {
  addRepairSparePart,
  createRepairJob,
  generateRepairInvoice,
  updateRepairStatus,
} from '../services/repairService';
import { generateRepairReceiptPdfBuffer } from '../services/pdfService';

const router = Router();
router.use(authenticate);

router.get('/repairs', requirePermission(PERMISSIONS.REPAIRS_VIEW), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const status = req.query.status ? String(req.query.status) : undefined;
    const technicianId = req.query.technicianId ? String(req.query.technicianId) : undefined;

    const jobs = await prisma.repairJob.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(status ? { status: status as (typeof REPAIR_STATUSES)[number] } : {}),
        ...(technicianId ? { technicianId } : {}),
        ...(q
          ? {
              OR: [
                { jobNumber: { contains: q, mode: 'insensitive' } },
                { imei: { contains: q, mode: 'insensitive' } },
                { deviceModel: { contains: q, mode: 'insensitive' } },
                { customer: { name: { contains: q, mode: 'insensitive' } } },
                { customer: { mobile: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        customer: { select: { id: true, name: true, mobile: true } },
        technician: { select: { id: true, fullName: true } },
        invoice: { select: { id: true, invoiceNumber: true, paymentStatus: true, grandTotal: true, balanceDue: true } },
      },
      orderBy: { receivedAt: 'desc' },
    });

    res.json({ success: true, data: jobs });
  } catch (err) {
    next(err);
  }
});

router.get('/repairs/:id', requirePermission(PERMISSIONS.REPAIRS_VIEW), async (req, res, next) => {
  try {
    const job = await prisma.repairJob.findUnique({
      where: { id: String(req.params.id) },
      include: {
        customer: true,
        technician: { select: { id: true, fullName: true } },
        createdBy: { select: { id: true, fullName: true } },
        parts: { include: { product: { select: { id: true, name: true, sku: true, hsnCode: true } } } },
        statusHistory: {
          orderBy: { createdAt: 'asc' },
          include: { changedBy: { select: { id: true, fullName: true } } },
        },
        payments: true,
        invoice: { include: { items: true, payments: true } },
      },
    });
    if (!job) throw new AppError('Repair job not found.', 404, 'REPAIR_JOB_NOT_FOUND');
    res.json({ success: true, data: job });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/repairs',
  requirePermission(PERMISSIONS.REPAIRS_CREATE),
  validateBody(
    z.object({
      customerId: z.string().min(1),
      deviceBrand: z.string().trim().min(1),
      deviceModel: z.string().trim().min(1),
      imei: z.string().optional().nullable(),
      serialNumber: z.string().optional().nullable(),
      reportedProblem: z.string().trim().min(2),
      physicalCondition: z.string().optional().nullable(),
      accessoriesReceived: z.string().optional().nullable(),
      technicianId: z.string().optional().nullable(),
      estimatedCost: z.number().min(0).optional(),
      advancePaid: z.number().min(0).optional(),
      advancePaymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']).optional(),
      expectedDeliveryDate: z.string().optional().nullable(),
      serviceNotes: z.string().optional().nullable(),
    })
  ),
  async (req, res, next) => {
    try {
      const job = await createRepairJob(req.body, req.user!);
      res.status(201).json({ success: true, data: job });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/repairs/:id/status',
  requirePermission(PERMISSIONS.REPAIRS_UPDATE_STATUS),
  validateBody(
    z.object({
      status: z.enum(REPAIR_STATUSES),
      notes: z.string().optional().nullable(),
      technicianId: z.string().optional().nullable(),
    })
  ),
  async (req, res, next) => {
    try {
      const job = await updateRepairStatus(String(req.params.id), req.body, req.user!);
      res.json({ success: true, data: job });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/repairs/:id/parts',
  requirePermission(PERMISSIONS.REPAIRS_UPDATE_STATUS),
  validateBody(
    z.object({
      productId: z.string().min(1),
      quantity: z.number().int().positive(),
      unitPrice: z.number().min(0).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const part = await addRepairSparePart(String(req.params.id), req.body, req.user!);
      res.status(201).json({ success: true, data: part });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/repairs/:id/invoice',
  requirePermission(PERMISSIONS.REPAIRS_BILL),
  validateBody(
    z.object({
      labourCharge: z.number().min(0).default(0),
      serviceCharge: z.number().min(0).default(0),
      discountAmount: z.number().min(0).optional(),
      gstPercent: z.number().min(0).max(28).optional(),
      isGst: z.boolean().optional(),
      paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']).optional(),
      amountPaidNow: z.number().min(0).optional(),
      markDelivered: z.boolean().optional(),
      notes: z.string().optional().nullable(),
    })
  ),
  async (req, res, next) => {
    try {
      const invoice = await generateRepairInvoice(String(req.params.id), req.body, req.user!);
      res.status(201).json({ success: true, data: invoice });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/repairs/:id/receipt-pdf', requirePermission(PERMISSIONS.REPAIRS_VIEW), async (req, res, next) => {
  try {
    const { buffer, fileName } = await generateRepairReceiptPdfBuffer(String(req.params.id));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

export default router;
