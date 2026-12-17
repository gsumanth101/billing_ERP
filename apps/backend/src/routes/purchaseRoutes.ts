import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@mobileshop/shared';
import { prisma } from '../db/prisma';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { generateNextNumber } from '../services/sequenceService';
import { addSupplierPayment, createPurchaseInvoice, processPurchaseReturn } from '../services/purchaseService';

const router = Router();
router.use(authenticate);

// Purchase Orders
router.get('/purchases/orders', requirePermission(PERMISSIONS.PURCHASES_VIEW), async (req, res, next) => {
  try {
    const orders = await prisma.purchaseOrder.findMany({
      where: { branchId: req.user!.branchId },
      include: {
        supplier: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/purchases/orders',
  requirePermission(PERMISSIONS.PURCHASES_CREATE),
  validateBody(
    z.object({
      supplierId: z.string().min(1),
      expectedDate: z.string().optional().nullable(),
      notes: z.string().optional().nullable(),
      items: z
        .array(
          z.object({
            productId: z.string().min(1),
            quantity: z.number().int().positive(),
            unitCost: z.number().min(0),
            gstPercent: z.number().min(0).max(28).default(18),
          })
        )
        .min(1),
    })
  ),
  async (req, res, next) => {
    try {
      const order = await prisma.$transaction(async (tx) => {
        const poNumber = await generateNextNumber(tx, 'purchaseOrder', 'PO');
        const totalAmount = req.body.items.reduce(
          (s: number, i: { quantity: number; unitCost: number; gstPercent: number }) =>
            s + i.quantity * i.unitCost * (1 + i.gstPercent / 100),
          0
        );
        return tx.purchaseOrder.create({
          data: {
            poNumber,
            supplierId: req.body.supplierId,
            branchId: req.user!.branchId,
            userId: req.user!.id,
            expectedDate: req.body.expectedDate ? new Date(req.body.expectedDate) : null,
            totalAmount,
            notes: req.body.notes || null,
            items: {
              create: req.body.items.map((i: { productId: string; quantity: number; unitCost: number; gstPercent: number }) => ({
                productId: i.productId,
                quantity: i.quantity,
                unitCost: i.unitCost,
                gstPercent: i.gstPercent,
                totalCost: i.quantity * i.unitCost * (1 + i.gstPercent / 100),
              })),
            },
          },
          include: { items: true, supplier: true },
        });
      });
      res.status(201).json({ success: true, data: order });
    } catch (err) {
      next(err);
    }
  }
);

// Purchase Invoices
router.get('/purchases', requirePermission(PERMISSIONS.PURCHASES_VIEW), async (req, res, next) => {
  try {
    const purchases = await prisma.purchaseInvoice.findMany({
      where: { branchId: req.user!.branchId },
      include: {
        supplier: { select: { id: true, name: true, mobile: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
        payments: true,
      },
      orderBy: { purchaseDate: 'desc' },
    });
    res.json({ success: true, data: purchases });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/purchases',
  requirePermission([PERMISSIONS.PURCHASES_CREATE, PERMISSIONS.PURCHASES_RECEIVE]),
  validateBody(
    z.object({
      supplierId: z.string().min(1),
      supplierBillNo: z.string().optional().nullable(),
      purchaseOrderId: z.string().optional().nullable(),
      discountAmount: z.number().min(0).optional(),
      paidAmount: z.number().min(0).optional(),
      paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']).optional(),
      notes: z.string().optional().nullable(),
      items: z
        .array(
          z.object({
            productId: z.string().min(1),
            quantity: z.number().int().positive(),
            unitCost: z.number().min(0),
            gstPercent: z.number().min(0).max(28).optional(),
            imeis: z.array(z.string()).optional(),
          })
        )
        .min(1),
    })
  ),
  async (req, res, next) => {
    try {
      const purchase = await createPurchaseInvoice(req.body, req.user!);
      res.status(201).json({ success: true, data: purchase });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/purchases/:id/payments',
  requirePermission(PERMISSIONS.PAYMENTS_CREATE),
  validateBody(
    z.object({
      amount: z.number().positive(),
      paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']),
      referenceNo: z.string().optional().nullable(),
      notes: z.string().optional().nullable(),
    })
  ),
  async (req, res, next) => {
    try {
      const result = await addSupplierPayment(String(req.params.id), req.body, req.user!);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/purchases/:id/return',
  requirePermission(PERMISSIONS.PURCHASES_RETURN),
  validateBody(
    z.object({
      reason: z.string().trim().min(2),
      items: z.array(z.object({ productId: z.string(), quantity: z.number().int().positive() })).min(1),
    })
  ),
  async (req, res, next) => {
    try {
      const updated = await processPurchaseReturn(String(req.params.id), req.body, req.user!);
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
