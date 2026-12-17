import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, round2 } from '@mobileshop/shared';
import { prisma, toNumber } from '../db/prisma';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError, recordAuditLog } from '../middleware/errorHandler';
import { recordStockMovement, transitionSerializedDevice } from '../services/stockService';

const router = Router();
router.use(authenticate);

router.get('/inventory/movements', requirePermission(PERMISSIONS.INVENTORY_VIEW), async (req, res, next) => {
  try {
    const productId = req.query.productId ? String(req.query.productId) : undefined;
    const movements = await prisma.stockMovement.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(productId ? { productId } : {}),
      },
      include: {
        product: { select: { id: true, name: true, sku: true } },
        serializedDevice: { select: { id: true, imei1: true, serialNumber: true } },
        createdBy: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 250,
    });
    res.json({ success: true, data: movements });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/inventory/adjust',
  requirePermission(PERMISSIONS.INVENTORY_ADJUST),
  validateBody(
    z.object({
      productId: z.string().min(1),
      movementType: z.enum(['ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'DAMAGE_OUT', 'SALE_RETURN', 'OPENING_STOCK']),
      quantity: z.number().int().positive(),
      serializedDeviceId: z.string().optional().nullable(),
      notes: z.string().trim().min(2),
    })
  ),
  async (req, res, next) => {
    try {
      const isOut = ['ADJUSTMENT_OUT', 'DAMAGE_OUT'].includes(req.body.movementType);
      const quantityChange = isOut ? -req.body.quantity : req.body.quantity;

      const result = await prisma.$transaction(async (tx) => {
        const resMovement = await recordStockMovement(tx, {
          productId: req.body.productId,
          branchId: req.user!.branchId,
          movementType: req.body.movementType,
          quantityChange,
          referenceType: 'ADJUSTMENT',
          serializedDeviceId: req.body.serializedDeviceId || undefined,
          notes: req.body.notes,
          userId: req.user!.id,
        });

        if (req.body.serializedDeviceId) {
          await transitionSerializedDevice(tx, {
            deviceId: req.body.serializedDeviceId,
            expectedStatus: isOut ? 'IN_STOCK' : ['DEFECTIVE', 'RETURNED'],
            newStatus: req.body.movementType === 'DAMAGE_OUT' ? 'DEFECTIVE' : isOut ? 'DEFECTIVE' : 'IN_STOCK',
          });
        }

        return resMovement;
      });

      await recordAuditLog({
        userId: req.user!.id,
        action: 'STOCK_ADJUSTMENT',
        entityType: 'Product',
        entityId: req.body.productId,
        details: req.body,
      });

      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/inventory/transfer',
  requirePermission(PERMISSIONS.INVENTORY_TRANSFER),
  validateBody(
    z.object({
      productId: z.string().min(1),
      targetBranchId: z.string().min(1),
      quantity: z.number().int().positive(),
      notes: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      if (req.body.targetBranchId === req.user!.branchId) {
        throw new AppError('Target branch must differ from source branch.', 400, 'SAME_BRANCH');
      }
      const targetBranch = await prisma.branch.findUnique({ where: { id: req.body.targetBranchId } });
      if (!targetBranch) throw new AppError('Target branch not found.', 404, 'BRANCH_NOT_FOUND');

      const result = await prisma.$transaction(async (tx) => {
        const sourceProd = await tx.product.findUnique({ where: { id: req.body.productId } });
        if (!sourceProd) throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');

        const outMove = await recordStockMovement(tx, {
          productId: sourceProd.id,
          branchId: req.user!.branchId,
          movementType: 'TRANSFER_OUT',
          quantityChange: -req.body.quantity,
          referenceType: 'TRANSFER',
          referenceId: targetBranch.id,
          notes: req.body.notes || `Transferred to ${targetBranch.name}`,
          userId: req.user!.id,
        });

        return outMove;
      });

      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/inventory/valuation', requirePermission(PERMISSIONS.INVENTORY_VIEW), async (req, res, next) => {
  try {
    const products = await prisma.product.findMany({
      where: { branchId: req.user!.branchId, status: 'ACTIVE' },
      include: { category: true },
    });

    const totalUnits = products.reduce((s, p) => s + p.stockQty, 0);
    const totalCostValue = round2(products.reduce((s, p) => s + p.stockQty * toNumber(p.purchasePrice), 0));
    const totalRetailValue = round2(products.reduce((s, p) => s + p.stockQty * toNumber(p.sellingPrice), 0));
    const lowStock = products.filter((p) => p.stockQty > 0 && p.stockQty <= p.minStockThreshold);
    const outOfStock = products.filter((p) => p.stockQty <= 0);

    res.json({
      success: true,
      data: {
        totalSkus: products.length,
        totalUnits,
        totalCostValue,
        totalRetailValue,
        potentialProfit: round2(totalRetailValue - totalCostValue),
        lowStockCount: lowStock.length,
        outOfStockCount: outOfStock.length,
        lowStock,
        outOfStock,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
