import { PaymentMethod } from '@prisma/client';
import { round2 } from '@mobileshop/shared';
import { prisma, toNumber } from '../db/prisma';
import { AppError, recordAuditLog } from '../middleware/errorHandler';
import { AuthUser } from '../middleware/auth';
import { generateNextNumber } from './sequenceService';
import { recordStockMovement, transitionSerializedDevice } from './stockService';
import { computePaymentStatus } from './invoiceService';

export async function createPurchaseInvoice(
  input: {
    supplierId: string;
    supplierBillNo?: string | null;
    purchaseOrderId?: string | null;
    discountAmount?: number;
    paidAmount?: number;
    paymentMethod?: PaymentMethod;
    notes?: string | null;
    items: Array<{
      productId: string;
      quantity: number;
      unitCost: number;
      gstPercent?: number;
      imeis?: string[];
    }>;
  },
  user: AuthUser
) {
  if (!input.items || input.items.length === 0) {
    throw new AppError('Purchase must contain at least one item.', 400, 'EMPTY_PURCHASE');
  }

  const purchase = await prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({ where: { id: input.supplierId } });
    if (!supplier || !supplier.isActive) {
      throw new AppError('Supplier not found or inactive.', 404, 'SUPPLIER_NOT_FOUND');
    }

    const settings = await tx.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });
    const purchaseNumber = await generateNextNumber(tx, 'purchaseInvoice', settings.purchasePrefix);

    let subtotal = 0;
    let taxTotal = 0;

    const preparedItems: Array<{
      productId: string;
      quantity: number;
      unitCost: number;
      gstPercent: number;
      taxAmount: number;
      lineTotal: number;
      imeis: string[];
      trackImei: boolean;
      warrantyDays: number;
      sellingPrice: number;
    }> = [];

    for (const item of input.items) {
      if (item.quantity <= 0) {
        throw new AppError('Purchase item quantity must be positive.', 400, 'INVALID_QUANTITY');
      }

      const product = await tx.product.findUnique({ where: { id: item.productId } });
      if (!product) {
        throw new AppError(`Product ${item.productId} not found.`, 404, 'PRODUCT_NOT_FOUND');
      }

      const imeis = (item.imeis || []).map((s) => s.trim()).filter(Boolean);
      const trackImeiNow = settings.enableImeiTracking && product.trackImei;
      if (trackImeiNow && imeis.length !== item.quantity) {
        throw new AppError(
          `Product "${product.name}" requires ${item.quantity} IMEI/Serial numbers, but ${imeis.length} provided.`,
          400,
          'IMEI_COUNT_MISMATCH'
        );
      }

      const gstPercent = item.gstPercent ?? toNumber(product.gstPercent);
      const lineSub = round2(item.quantity * item.unitCost);
      const taxAmount = round2((lineSub * gstPercent) / 100);
      const lineTotal = round2(lineSub + taxAmount);

      subtotal = round2(subtotal + lineSub);
      taxTotal = round2(taxTotal + taxAmount);

      preparedItems.push({
        productId: product.id,
        quantity: item.quantity,
        unitCost: item.unitCost,
        gstPercent,
        taxAmount,
        lineTotal,
        imeis,
        trackImei: trackImeiNow && imeis.length > 0,
        warrantyDays: product.warrantyDays,
        sellingPrice: toNumber(product.sellingPrice),
      });
    }

    const discountAmount = Math.max(0, round2(input.discountAmount ?? 0));
    const grandTotal = Math.max(0, round2(subtotal + taxTotal - discountAmount));
    const paidAmount = Math.min(grandTotal, Math.max(0, round2(input.paidAmount ?? 0)));
    const balanceDue = Math.max(0, round2(grandTotal - paidAmount));
    const paymentStatus = computePaymentStatus(grandTotal, paidAmount);

    const created = await tx.purchaseInvoice.create({
      data: {
        purchaseNumber,
        supplierBillNo: input.supplierBillNo || null,
        supplierId: supplier.id,
        purchaseOrderId: input.purchaseOrderId || null,
        branchId: user.branchId,
        userId: user.id,
        purchaseType: 'PURCHASE',
        subtotal,
        taxTotal,
        discountAmount,
        grandTotal,
        paidAmount,
        balanceDue,
        paymentStatus,
        status: 'RECEIVED',
        notes: input.notes || null,
        items: {
          create: preparedItems.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            unitCost: i.unitCost,
            gstPercent: i.gstPercent,
            taxAmount: i.taxAmount,
            lineTotal: i.lineTotal,
            imeis: i.imeis,
          })),
        },
      },
      include: { items: true, supplier: true },
    });

    for (const item of preparedItems) {
      const product = await tx.product.findUniqueOrThrow({ where: { id: item.productId } });
      if (toNumber(product.purchasePrice) !== item.unitCost) {
        await tx.priceHistory.create({
          data: {
            productId: product.id,
            oldPurchasePrice: product.purchasePrice,
            newPurchasePrice: item.unitCost,
            oldSellingPrice: product.sellingPrice,
            newSellingPrice: product.sellingPrice,
            oldMrp: product.mrp,
            newMrp: product.mrp,
            reason: `Purchase ${purchaseNumber}`,
            changedById: user.id,
          },
        });
        await tx.product.update({
          where: { id: product.id },
          data: { purchasePrice: item.unitCost },
        });
      }

      if (item.trackImei) {
        for (const imei of item.imeis) {
          const device = await tx.serializedDevice.create({
            data: {
              productId: item.productId,
              imei1: imei,
              purchasePrice: item.unitCost,
              sellingPrice: item.sellingPrice,
              warrantyDays: item.warrantyDays,
              status: 'IN_STOCK',
              purchaseInvoiceId: created.id,
              branchId: user.branchId,
            },
          });

          await recordStockMovement(tx, {
            productId: item.productId,
            branchId: user.branchId,
            movementType: 'PURCHASE_IN',
            quantityChange: 1,
            unitCost: item.unitCost,
            referenceType: 'PURCHASE',
            referenceId: created.id,
            serializedDeviceId: device.id,
            notes: `Purchased from ${supplier.name} (${purchaseNumber})`,
            userId: user.id,
          });
        }
      } else {
        await recordStockMovement(tx, {
          productId: item.productId,
          branchId: user.branchId,
          movementType: 'PURCHASE_IN',
          quantityChange: item.quantity,
          unitCost: item.unitCost,
          referenceType: 'PURCHASE',
          referenceId: created.id,
          notes: `Purchased from ${supplier.name} (${purchaseNumber})`,
          userId: user.id,
        });
      }
    }

    if (input.purchaseOrderId) {
      await tx.purchaseOrder.update({
        where: { id: input.purchaseOrderId },
        data: { status: 'RECEIVED' },
      });
    }

    if (paidAmount > 0) {
      const openRegister = await tx.cashRegisterSession.findFirst({
        where: { branchId: user.branchId, status: 'OPEN' },
      });
      const method = input.paymentMethod || 'BANK_TRANSFER';
      const paymentNumber = await generateNextNumber(tx, 'payment', 'PAY');
      await tx.payment.create({
        data: {
          paymentNumber,
          direction: 'OUT',
          category: 'PURCHASE_PAYMENT',
          paymentMethod: method,
          amount: paidAmount,
          notes: `Payment for ${purchaseNumber}`,
          supplierId: supplier.id,
          purchaseInvoiceId: created.id,
          cashRegisterSessionId: method === 'CASH' ? openRegister?.id ?? null : null,
          branchId: user.branchId,
          userId: user.id,
        },
      });
    }

    return created;
  });

  await recordAuditLog({
    userId: user.id,
    action: 'CREATE_PURCHASE',
    entityType: 'PurchaseInvoice',
    entityId: purchase.id,
    details: { purchaseNumber: purchase.purchaseNumber, grandTotal: toNumber(purchase.grandTotal) },
  });

  return purchase;
}

export async function addSupplierPayment(
  purchaseId: string,
  input: { amount: number; paymentMethod: PaymentMethod; referenceNo?: string | null; notes?: string | null },
  user: AuthUser
) {
  if (input.amount <= 0) {
    throw new AppError('Payment amount must be positive.', 400, 'INVALID_AMOUNT');
  }

  return prisma.$transaction(async (tx) => {
    const purchase = await tx.purchaseInvoice.findUnique({ where: { id: purchaseId } });
    if (!purchase) throw new AppError('Purchase invoice not found.', 404, 'PURCHASE_NOT_FOUND');

    const due = toNumber(purchase.balanceDue);
    if (input.amount > due + 0.01) {
      throw new AppError(`Amount exceeds supplier balance due (${due}).`, 400, 'OVERPAYMENT');
    }

    const newPaid = round2(toNumber(purchase.paidAmount) + input.amount);
    const newDue = Math.max(0, round2(toNumber(purchase.grandTotal) - newPaid));
    const paymentStatus = computePaymentStatus(toNumber(purchase.grandTotal), newPaid);

    const openRegister = await tx.cashRegisterSession.findFirst({
      where: { branchId: user.branchId, status: 'OPEN' },
    });

    const paymentNumber = await generateNextNumber(tx, 'payment', 'PAY');
    const payment = await tx.payment.create({
      data: {
        paymentNumber,
        direction: 'OUT',
        category: 'PURCHASE_PAYMENT',
        paymentMethod: input.paymentMethod,
        amount: input.amount,
        referenceNo: input.referenceNo || null,
        notes: input.notes || `Supplier payment for ${purchase.purchaseNumber}`,
        supplierId: purchase.supplierId,
        purchaseInvoiceId: purchase.id,
        cashRegisterSessionId: input.paymentMethod === 'CASH' ? openRegister?.id ?? null : null,
        branchId: user.branchId,
        userId: user.id,
      },
    });

    const updated = await tx.purchaseInvoice.update({
      where: { id: purchase.id },
      data: { paidAmount: newPaid, balanceDue: newDue, paymentStatus },
      include: { supplier: true, payments: true },
    });

    return { purchase: updated, payment };
  });
}

export async function processPurchaseReturn(
  purchaseId: string,
  input: { reason: string; items: Array<{ productId: string; quantity: number }> },
  user: AuthUser
) {
  return prisma.$transaction(async (tx) => {
    const purchase = await tx.purchaseInvoice.findUnique({
      where: { id: purchaseId },
      include: { items: true, serializedDevices: true },
    });
    if (!purchase) throw new AppError('Purchase invoice not found.', 404, 'PURCHASE_NOT_FOUND');
    if (purchase.status === 'RETURNED') {
      throw new AppError('Purchase has already been returned.', 400, 'ALREADY_RETURNED');
    }

    for (const reqItem of input.items) {
      const origItem = purchase.items.find((i) => i.productId === reqItem.productId);
      if (!origItem || reqItem.quantity <= 0 || reqItem.quantity > origItem.quantity) {
        throw new AppError('Invalid purchase return item or quantity.', 400, 'INVALID_RETURN');
      }

      await recordStockMovement(tx, {
        productId: reqItem.productId,
        branchId: purchase.branchId,
        movementType: 'PURCHASE_RETURN',
        quantityChange: -reqItem.quantity,
        unitCost: toNumber(origItem.unitCost),
        referenceType: 'PURCHASE_RETURN',
        referenceId: purchase.id,
        notes: `Returned to supplier (${purchase.purchaseNumber}): ${input.reason}`,
        userId: user.id,
      });

      const matchingDevices = purchase.serializedDevices.filter(
        (d) => d.productId === reqItem.productId && d.status === 'IN_STOCK'
      );
      for (const dev of matchingDevices.slice(0, reqItem.quantity)) {
        await transitionSerializedDevice(tx, {
          deviceId: dev.id,
          expectedStatus: 'IN_STOCK',
          newStatus: 'RETURNED',
        });
      }
    }

    return tx.purchaseInvoice.update({
      where: { id: purchase.id },
      data: { status: 'RETURNED', notes: `${purchase.notes || ''}\nReturned: ${input.reason}` },
    });
  });
}
