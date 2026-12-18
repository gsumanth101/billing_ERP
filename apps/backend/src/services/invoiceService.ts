import { PaymentMethod, PaymentStatus, Prisma, SupplyType, TaxMode } from '@prisma/client';
import { calculateInvoiceTotals, PERMISSIONS, hasPermission, round2 } from '@mobileshop/shared';
import { prisma, toNumber } from '../db/prisma';
import { AppError, recordAuditLog } from '../middleware/errorHandler';
import { AuthUser } from '../middleware/auth';
import { generateNextNumber } from './sequenceService';
import { recordStockMovement, transitionSerializedDevice } from './stockService';

export interface CreateInvoiceLineInput {
  productId?: string | null;
  itemName?: string;
  hsnSacCode?: string | null;
  quantity: number;
  unitPrice?: number;
  discountPercent?: number;
  discountAmount?: number;
  gstPercent?: number;
  serializedDeviceId?: string | null;
}

export interface InvoicePaymentInput {
  paymentMethod: PaymentMethod;
  amount: number;
  referenceNo?: string | null;
  notes?: string | null;
}

export interface CreateInvoiceInput {
  idempotencyKey?: string;
  customerId?: string;
  customerInline?: {
    name?: string;
    mobile?: string;
    email?: string;
    state?: string;
    gstin?: string;
  };
  isGst?: boolean;
  supplyType?: SupplyType;
  taxMode?: TaxMode;
  invoiceDiscountAmount?: number;
  invoiceDiscountPercent?: number;
  items: CreateInvoiceLineInput[];
  payments?: InvoicePaymentInput[];
  notes?: string | null;
  terms?: string | null;
}

export interface UpdateInvoiceInput {
  customerId?: string;
  isGst?: boolean;
  supplyType?: SupplyType;
  taxMode?: TaxMode;
  invoiceDiscountAmount?: number;
  invoiceDiscountPercent?: number;
  items: CreateInvoiceLineInput[];
  notes?: string | null;
  terms?: string | null;
  editNotes: string;
}

interface ResolvedInvoiceLine {
  productId: string | null;
  itemName: string;
  hsnSacCode: string | null;
  quantity: number;
  unitPrice: number;
  purchasePrice: number;
  discountPercent?: number;
  discountAmount?: number;
  gstPercent: number;
  serializedDeviceId: string | null;
  imeiSnapshot: string | null;
}

function buildInvoiceSnapshot(invoice: any) {
  return {
    invoiceNumber: invoice.invoiceNumber,
    invoiceType: invoice.invoiceType,
    customerId: invoice.customerId,
    customerName: invoice.customer?.name || null,
    customerMobile: invoice.customer?.mobile || null,
    isGst: invoice.isGst,
    supplyType: invoice.supplyType,
    taxMode: invoice.taxMode,
    subtotal: toNumber(invoice.subtotal),
    itemDiscountTotal: toNumber(invoice.itemDiscountTotal),
    invoiceDiscountAmount: toNumber(invoice.invoiceDiscountAmount),
    totalDiscount: toNumber(invoice.totalDiscount),
    taxableTotal: toNumber(invoice.taxableTotal),
    cgstTotal: toNumber(invoice.cgstTotal),
    sgstTotal: toNumber(invoice.sgstTotal),
    igstTotal: toNumber(invoice.igstTotal),
    taxTotal: toNumber(invoice.taxTotal),
    roundOff: toNumber(invoice.roundOff),
    grandTotal: toNumber(invoice.grandTotal),
    paidAmount: toNumber(invoice.paidAmount),
    balanceDue: toNumber(invoice.balanceDue),
    paymentStatus: invoice.paymentStatus,
    notes: invoice.notes ?? null,
    terms: invoice.terms ?? null,
    items: (invoice.items || []).map((item: any) => ({
      productId: item.productId ?? null,
      itemName: item.itemName,
      hsnSacCode: item.hsnSacCode ?? null,
      quantity: item.quantity,
      unitPrice: toNumber(item.unitPrice),
      discountAmount: toNumber(item.discountAmount),
      gstPercent: toNumber(item.gstPercent),
      lineTotal: toNumber(item.lineTotal),
      serializedDeviceId: item.serializedDeviceId ?? null,
      imeiSnapshot: item.imeiSnapshot ?? null,
    })),
  };
}

async function resolveInvoiceLinesInTx(
  tx: Prisma.TransactionClient,
  params: {
    items: CreateInvoiceLineInput[];
    user: AuthUser;
    settings: { enableImeiTracking: boolean };
    existingItemPrices?: Map<string, number>;
    enforceImei?: boolean;
  }
): Promise<ResolvedInvoiceLine[]> {
  const { items, user, settings, existingItemPrices, enforceImei = true } = params;
  const resolvedLines: ResolvedInvoiceLine[] = [];
  const seenDeviceIds = new Set<string>();

  for (const line of items) {
    if (line.quantity <= 0) {
      throw new AppError('Item quantity must be greater than zero.', 400, 'INVALID_QUANTITY');
    }

    const hasLineDiscount =
      (line.discountAmount && line.discountAmount > 0) ||
      (line.discountPercent && line.discountPercent > 0);
    if (hasLineDiscount && !hasPermission(user.permissions, PERMISSIONS.POS_DISCOUNT)) {
      throw new AppError('Permission denied: you cannot apply item discounts.', 403, 'DISCOUNT_FORBIDDEN');
    }

    if (line.productId) {
      const product = await tx.product.findUnique({ where: { id: line.productId } });
      if (!product) {
        throw new AppError(`Product ${line.productId} not found.`, 404, 'PRODUCT_NOT_FOUND');
      }

      const catalogPrice = toNumber(product.sellingPrice);
      const existingPrice = existingItemPrices?.get(product.id);
      const unitPrice = line.unitPrice !== undefined ? line.unitPrice : catalogPrice;
      const matchesCatalogOrExisting =
        round2(unitPrice) === round2(catalogPrice) ||
        (existingPrice !== undefined && round2(unitPrice) === round2(existingPrice));

      if (line.unitPrice !== undefined && !matchesCatalogOrExisting) {
        if (!hasPermission(user.permissions, PERMISSIONS.POS_CUSTOM_PRICE)) {
          throw new AppError(
            `Permission denied: custom pricing is restricted for "${product.name}".`,
            403,
            'CUSTOM_PRICE_FORBIDDEN'
          );
        }
        if (product.minSellingPrice && unitPrice < toNumber(product.minSellingPrice)) {
          throw new AppError(
            `Selling price for "${product.name}" cannot be lower than minimum selling price (${toNumber(product.minSellingPrice)}).`,
            400,
            'BELOW_MIN_PRICE'
          );
        }
      }

      let imeiSnapshot: string | null = null;
      const mustEnforceImei = enforceImei && settings.enableImeiTracking && product.trackImei;
      if (mustEnforceImei || line.serializedDeviceId) {
        if (mustEnforceImei && line.quantity !== 1) {
          throw new AppError(
            `IMEI-tracked product "${product.name}" must be billed 1 unit per serialized line.`,
            400,
            'SERIALIZED_QTY_MUST_BE_ONE'
          );
        }
        if (mustEnforceImei && !line.serializedDeviceId) {
          throw new AppError(
            `Please select or scan an IMEI / Serial Number for "${product.name}".`,
            400,
            'IMEI_REQUIRED'
          );
        }
        if (line.serializedDeviceId) {
          if (seenDeviceIds.has(line.serializedDeviceId)) {
            throw new AppError('Duplicate serialized device in the same invoice.', 400, 'DUPLICATE_IMEI');
          }
          seenDeviceIds.add(line.serializedDeviceId);

          const device = await tx.serializedDevice.findUnique({ where: { id: line.serializedDeviceId } });
          if (!device || device.productId !== product.id) {
            throw new AppError(`Invalid serialized device for "${product.name}".`, 400, 'INVALID_DEVICE');
          }
          if (device.status !== 'IN_STOCK') {
            throw new AppError(
              `Device ${device.imei1 || device.serialNumber} is already ${device.status} and cannot be sold.`,
              409,
              'DEVICE_ALREADY_SOLD'
            );
          }
          imeiSnapshot = device.imei1 || device.serialNumber || null;
        }
      }

      resolvedLines.push({
        productId: product.id,
        itemName: line.itemName || product.name,
        hsnSacCode: line.hsnSacCode ?? product.hsnCode,
        quantity: line.quantity,
        unitPrice,
        purchasePrice: toNumber(product.purchasePrice),
        discountPercent: line.discountPercent,
        discountAmount: line.discountAmount,
        gstPercent: line.gstPercent ?? toNumber(product.gstPercent),
        serializedDeviceId: line.serializedDeviceId ?? null,
        imeiSnapshot,
      });
    } else {
      if (existingItemPrices === undefined && !hasPermission(user.permissions, PERMISSIONS.POS_CUSTOM_PRICE)) {
        throw new AppError('Permission denied: custom line items require custom price permission.', 403, 'CUSTOM_PRICE_FORBIDDEN');
      }
      if (!line.itemName || line.unitPrice === undefined) {
        throw new AppError('Custom items require itemName and unitPrice.', 400, 'INVALID_CUSTOM_ITEM');
      }
      resolvedLines.push({
        productId: null,
        itemName: line.itemName,
        hsnSacCode: line.hsnSacCode ?? null,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        purchasePrice: 0,
        discountPercent: line.discountPercent,
        discountAmount: line.discountAmount,
        gstPercent: line.gstPercent ?? 18,
        serializedDeviceId: null,
        imeiSnapshot: null,
      });
    }
  }

  return resolvedLines;
}

export function computePaymentStatus(grandTotal: number, paidAmount: number): PaymentStatus {
  const paid = round2(paidAmount);
  const total = round2(grandTotal);
  if (total === 0 || paid >= total) return 'PAID';
  if (paid > 0) return 'PARTIAL';
  return 'DUE';
}

export async function createSaleInvoice(input: CreateInvoiceInput, user: AuthUser) {
  if (!input.items || input.items.length === 0) {
    throw new AppError('Invoice must contain at least one item.', 400, 'EMPTY_INVOICE');
  }

  // Idempotency protection prevents duplicate submissions & double stock deductions
  if (input.idempotencyKey) {
    const existing = await prisma.invoice.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { items: true, customer: true, payments: true },
    });
    if (existing) {
      return { invoice: existing, deduplicated: true };
    }
  }

  const invoice = await prisma.$transaction(async (tx) => {
    const settings = await tx.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });

    let customerId = input.customerId;
    if (input.customerInline && (input.customerInline.mobile?.trim() || input.customerInline.name?.trim())) {
      const mobile = (input.customerInline.mobile || '').trim();
      const name = (input.customerInline.name || '').trim() || `Customer ${mobile}`;
      if (mobile) {
        const existingByPhone = await tx.customer.findFirst({
          where: { branchId: user.branchId, mobile, isActive: true },
        });
        if (existingByPhone) {
          customerId = existingByPhone.id;
        } else {
          const createdCust = await tx.customer.create({
            data: {
              name,
              mobile,
              email: input.customerInline.email?.trim() || null,
              state: input.customerInline.state || settings.state,
              gstin: input.customerInline.gstin?.trim() || null,
              customerType: 'RETAIL',
              branchId: user.branchId,
            },
          });
          customerId = createdCust.id;
        }
      }
    }

    if (!customerId) {
      const walkIn = await tx.customer.findFirst({ where: { isWalkIn: true } });
      if (!walkIn) throw new AppError('Default walk-in customer not found.', 500, 'WALKIN_MISSING');
      customerId = walkIn.id;
    }

    const customer = await tx.customer.findUnique({ where: { id: customerId } });
    if (!customer || !customer.isActive) {
      throw new AppError('Selected customer was not found or is inactive.', 404, 'CUSTOMER_NOT_FOUND');
    }

    const isGst = input.isGst ?? settings.enableGst;
    let supplyType: SupplyType = input.supplyType ?? settings.defaultSupplyType;
    if (!isGst) {
      supplyType = 'NON_GST';
    } else if (!input.supplyType && customer.state && settings.state) {
      supplyType =
        customer.state.trim().toLowerCase() === settings.state.trim().toLowerCase()
          ? 'INTRA_STATE'
          : 'INTER_STATE';
    }
    const taxMode: TaxMode = input.taxMode ?? settings.defaultTaxMode;

    // Permission checks for custom pricing & discounts
    const hasInvoiceDiscount =
      (input.invoiceDiscountAmount && input.invoiceDiscountAmount > 0) ||
      (input.invoiceDiscountPercent && input.invoiceDiscountPercent > 0);
    if (hasInvoiceDiscount && !hasPermission(user.permissions, PERMISSIONS.POS_DISCOUNT)) {
      throw new AppError('Permission denied: you cannot apply invoice discounts.', 403, 'DISCOUNT_FORBIDDEN');
    }

    const resolvedLines = await resolveInvoiceLinesInTx(tx, {
      items: input.items,
      user,
      settings,
    });

    const customerDiscountPct =
      !hasInvoiceDiscount && toNumber(customer.discountPercent) > 0
        ? toNumber(customer.discountPercent)
        : input.invoiceDiscountPercent;

    const totals = calculateInvoiceTotals({
      items: resolvedLines.map((l) => ({
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountPercent: l.discountPercent,
        discountAmount: l.discountAmount,
        gstPercent: l.gstPercent,
        taxMode,
      })),
      supplyType,
      invoiceDiscountAmount: input.invoiceDiscountAmount,
      invoiceDiscountPercent: customerDiscountPct,
      roundToNearestRupee: settings.roundToNearestRupee,
    });

    const requestedPayments = (input.payments || []).filter((p) => p.amount > 0);
    const totalPaid = round2(requestedPayments.reduce((s, p) => s + p.amount, 0));

    if (totalPaid > totals.grandTotal + 0.01) {
      throw new AppError('Paid amount cannot exceed invoice grand total.', 400, 'OVERPAYMENT');
    }

    if (customer.isWalkIn && totalPaid < totals.grandTotal) {
      throw new AppError(
        'Walk-in customers cannot have a balance due. Please select/register a customer for partial or due payments.',
        400,
        'WALKIN_NO_CREDIT'
      );
    }

    const balanceDue = Math.max(0, round2(totals.grandTotal - totalPaid));
    const paymentStatus = computePaymentStatus(totals.grandTotal, totalPaid);
    const invoiceNumber = await generateNextNumber(tx, 'invoice', settings.invoicePrefix);

    const createdInvoice = await tx.invoice.create({
      data: {
        invoiceNumber,
        idempotencyKey: input.idempotencyKey || null,
        invoiceType: 'SALE',
        isGst,
        supplyType,
        taxMode,
        customerId: customer.id,
        branchId: user.branchId,
        userId: user.id,
        subtotal: totals.subtotal,
        itemDiscountTotal: totals.itemDiscountTotal,
        invoiceDiscountAmount: totals.invoiceDiscountAmount,
        totalDiscount: totals.totalDiscount,
        taxableTotal: totals.taxableTotal,
        cgstTotal: totals.cgstTotal,
        sgstTotal: totals.sgstTotal,
        igstTotal: totals.igstTotal,
        taxTotal: totals.taxTotal,
        roundOff: totals.roundOff,
        grandTotal: totals.grandTotal,
        paidAmount: totalPaid,
        balanceDue,
        paymentStatus,
        status: 'FINALIZED',
        notes: input.notes ?? null,
        terms: input.terms ?? settings.invoiceTerms,
        items: {
          create: resolvedLines.map((line, idx) => {
            const calc = totals.items[idx];
            return {
              productId: line.productId,
              itemName: line.itemName,
              hsnSacCode: line.hsnSacCode,
              quantity: calc.quantity,
              unitPrice: calc.unitPrice,
              purchasePrice: line.purchasePrice,
              discountAmount: calc.discountAmount,
              taxableValue: calc.taxableValue,
              gstPercent: calc.gstPercent,
              cgstPercent: calc.cgstPercent,
              sgstPercent: calc.sgstPercent,
              igstPercent: calc.igstPercent,
              cgstAmount: calc.cgstAmount,
              sgstAmount: calc.sgstAmount,
              igstAmount: calc.igstAmount,
              taxAmount: calc.taxAmount,
              lineTotal: calc.lineTotal,
              serializedDeviceId: line.serializedDeviceId,
              imeiSnapshot: line.imeiSnapshot,
            };
          }),
        },
      },
      include: { items: true, customer: true },
    });

    // Deduct stock and mark IMEI devices SOLD atomically
    for (const line of resolvedLines) {
      if (line.productId) {
        await recordStockMovement(tx, {
          productId: line.productId,
          branchId: user.branchId,
          movementType: 'SALE_OUT',
          quantityChange: -line.quantity,
          unitCost: line.purchasePrice,
          referenceType: 'INVOICE',
          referenceId: createdInvoice.id,
          serializedDeviceId: line.serializedDeviceId ?? undefined,
          notes: `Sold on ${invoiceNumber}`,
          userId: user.id,
        });

        if (line.serializedDeviceId) {
          await transitionSerializedDevice(tx, {
            deviceId: line.serializedDeviceId,
            expectedStatus: 'IN_STOCK',
            newStatus: 'SOLD',
            saleInvoiceId: createdInvoice.id,
            customerId: customer.id,
          });
        }
      }
    }

    // Record payments & link open cash register if cash
    const openRegister = await tx.cashRegisterSession.findFirst({
      where: { branchId: user.branchId, status: 'OPEN' },
    });

    for (const pay of requestedPayments) {
      const paymentNumber = await generateNextNumber(tx, 'payment', 'PAY');
      await tx.payment.create({
        data: {
          paymentNumber,
          direction: 'IN',
          category: 'INVOICE_PAYMENT',
          paymentMethod: pay.paymentMethod,
          amount: pay.amount,
          referenceNo: pay.referenceNo ?? null,
          notes: pay.notes ?? `Payment for ${invoiceNumber}`,
          customerId: customer.id,
          invoiceId: createdInvoice.id,
          cashRegisterSessionId: pay.paymentMethod === 'CASH' ? openRegister?.id ?? null : null,
          branchId: user.branchId,
          userId: user.id,
        },
      });
    }

    return tx.invoice.findUniqueOrThrow({
      where: { id: createdInvoice.id },
      include: {
        items: { include: { product: true, serializedDevice: true } },
        customer: true,
        payments: true,
        user: { select: { id: true, fullName: true, username: true } },
      },
    });
  });

  await recordAuditLog({
    userId: user.id,
    action: 'CREATE_INVOICE',
    entityType: 'Invoice',
    entityId: invoice.id,
    details: { invoiceNumber: invoice.invoiceNumber, grandTotal: toNumber(invoice.grandTotal) },
  });

  return { invoice, deduplicated: false };
}

export async function addInvoicePayment(
  invoiceId: string,
  payment: InvoicePaymentInput,
  user: AuthUser
) {
  if (payment.amount <= 0) {
    throw new AppError('Payment amount must be positive.', 400, 'INVALID_AMOUNT');
  }

  const result = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND');
    if (invoice.status === 'CANCELLED') {
      throw new AppError('Cannot record payment on a cancelled invoice.', 400, 'INVOICE_CANCELLED');
    }

    const currentDue = toNumber(invoice.balanceDue);
    if (payment.amount > currentDue + 0.01) {
      throw new AppError(
        `Payment (${payment.amount}) exceeds remaining balance due (${currentDue}).`,
        400,
        'OVERPAYMENT'
      );
    }

    const newPaid = round2(toNumber(invoice.paidAmount) + payment.amount);
    const newDue = Math.max(0, round2(toNumber(invoice.grandTotal) - newPaid));
    const paymentStatus = computePaymentStatus(toNumber(invoice.grandTotal), newPaid);

    const openRegister = await tx.cashRegisterSession.findFirst({
      where: { branchId: user.branchId, status: 'OPEN' },
    });

    const paymentNumber = await generateNextNumber(tx, 'payment', 'PAY');
    const createdPayment = await tx.payment.create({
      data: {
        paymentNumber,
        direction: 'IN',
        category: invoice.invoiceType === 'SERVICE' ? 'SERVICE_PAYMENT' : 'INVOICE_PAYMENT',
        paymentMethod: payment.paymentMethod,
        amount: payment.amount,
        referenceNo: payment.referenceNo ?? null,
        notes: payment.notes ?? `Payment for ${invoice.invoiceNumber}`,
        customerId: invoice.customerId,
        invoiceId: invoice.id,
        repairJobId: invoice.repairJobId,
        cashRegisterSessionId: payment.paymentMethod === 'CASH' ? openRegister?.id ?? null : null,
        branchId: user.branchId,
        userId: user.id,
      },
    });

    const updatedInvoice = await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        paidAmount: newPaid,
        balanceDue: newDue,
        paymentStatus,
      },
      include: { customer: true, payments: true, items: true },
    });

    return { invoice: updatedInvoice, payment: createdPayment };
  });

  await recordAuditLog({
    userId: user.id,
    action: 'INVOICE_PAYMENT',
    entityType: 'Invoice',
    entityId: invoiceId,
    details: { paymentAmount: payment.amount, method: payment.paymentMethod },
  });

  return result;
}

export async function cancelInvoice(invoiceId: string, reason: string, user: AuthUser) {
  const updated = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: { items: true },
    });

    if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND');
    if (invoice.status === 'CANCELLED') {
      throw new AppError('Invoice is already cancelled.', 400, 'ALREADY_CANCELLED');
    }

    // Reverse stock and IMEI devices
    for (const item of invoice.items) {
      if (item.productId) {
        await recordStockMovement(tx, {
          productId: item.productId,
          branchId: invoice.branchId,
          movementType: 'ADJUSTMENT_IN',
          quantityChange: item.quantity,
          unitCost: toNumber(item.purchasePrice),
          referenceType: 'INVOICE_CANCEL',
          referenceId: invoice.id,
          serializedDeviceId: item.serializedDeviceId ?? undefined,
          notes: `Cancelled invoice ${invoice.invoiceNumber}: ${reason}`,
          userId: user.id,
        });

        if (item.serializedDeviceId) {
          await transitionSerializedDevice(tx, {
            deviceId: item.serializedDeviceId,
            expectedStatus: 'SOLD',
            newStatus: 'IN_STOCK',
            saleInvoiceId: null,
            customerId: null,
          });
        }
      }
    }

    return tx.invoice.update({
      where: { id: invoice.id },
      data: {
        status: 'CANCELLED',
        paymentStatus: 'CANCELLED',
        cancelledReason: reason,
        cancelledAt: new Date(),
        cancelledById: user.id,
      },
      include: { items: true, customer: true, payments: true },
    });
  });

  await recordAuditLog({
    userId: user.id,
    action: 'CANCEL_INVOICE',
    entityType: 'Invoice',
    entityId: invoiceId,
    details: { reason },
  });

  return updated;
}

export async function processSalesReturn(
  invoiceId: string,
  params: {
    items: Array<{ invoiceItemId: string; quantity: number }>;
    refundMethod?: PaymentMethod;
    refundAmount?: number;
    reason: string;
  },
  user: AuthUser
) {
  const result = await prisma.$transaction(async (tx) => {
    const original = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: { items: true, customer: true },
    });
    if (!original) throw new AppError('Original invoice not found.', 404, 'INVOICE_NOT_FOUND');
    if (original.status === 'CANCELLED') {
      throw new AppError('Cannot return a cancelled invoice.', 400, 'INVOICE_CANCELLED');
    }

    const settings = await tx.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });

    const returnLines: Array<{
      origItem: (typeof original.items)[number];
      qty: number;
      lineTotal: number;
      taxableValue: number;
      taxAmount: number;
      cgstAmount: number;
      sgstAmount: number;
      igstAmount: number;
    }> = [];

    for (const reqItem of params.items) {
      const origItem = original.items.find((i) => i.id === reqItem.invoiceItemId);
      if (!origItem) {
        throw new AppError(`Invoice item ${reqItem.invoiceItemId} not found.`, 404, 'ITEM_NOT_FOUND');
      }
      if (reqItem.quantity <= 0 || reqItem.quantity > origItem.quantity) {
        throw new AppError(`Invalid return quantity for ${origItem.itemName}.`, 400, 'INVALID_RETURN_QTY');
      }

      const ratio = reqItem.quantity / origItem.quantity;
      returnLines.push({
        origItem,
        qty: reqItem.quantity,
        lineTotal: round2(toNumber(origItem.lineTotal) * ratio),
        taxableValue: round2(toNumber(origItem.taxableValue) * ratio),
        taxAmount: round2(toNumber(origItem.taxAmount) * ratio),
        cgstAmount: round2(toNumber(origItem.cgstAmount) * ratio),
        sgstAmount: round2(toNumber(origItem.sgstAmount) * ratio),
        igstAmount: round2(toNumber(origItem.igstAmount) * ratio),
      });
    }

    if (returnLines.length === 0) {
      throw new AppError('Select at least one item to return.', 400, 'EMPTY_RETURN');
    }

    const subtotal = round2(returnLines.reduce((s, r) => s + r.lineTotal, 0));
    const taxableTotal = round2(returnLines.reduce((s, r) => s + r.taxableValue, 0));
    const cgstTotal = round2(returnLines.reduce((s, r) => s + r.cgstAmount, 0));
    const sgstTotal = round2(returnLines.reduce((s, r) => s + r.sgstAmount, 0));
    const igstTotal = round2(returnLines.reduce((s, r) => s + r.igstAmount, 0));
    const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);
    const refundAmount = params.refundAmount !== undefined ? Math.min(subtotal, params.refundAmount) : subtotal;

    const returnNumber = await generateNextNumber(tx, 'invoice', `${settings.invoicePrefix}R`);

    const creditNote = await tx.invoice.create({
      data: {
        invoiceNumber: returnNumber,
        invoiceType: 'RETURN',
        isGst: original.isGst,
        supplyType: original.supplyType,
        taxMode: original.taxMode,
        customerId: original.customerId,
        branchId: original.branchId,
        userId: user.id,
        originalInvoiceId: original.id,
        subtotal,
        taxableTotal,
        cgstTotal,
        sgstTotal,
        igstTotal,
        taxTotal,
        grandTotal: subtotal,
        paidAmount: refundAmount,
        balanceDue: 0,
        paymentStatus: 'REFUNDED',
        status: 'RETURNED',
        notes: `Sales return for ${original.invoiceNumber}: ${params.reason}`,
        items: {
          create: returnLines.map((r) => ({
            productId: r.origItem.productId,
            itemName: r.origItem.itemName,
            hsnSacCode: r.origItem.hsnSacCode,
            quantity: r.qty,
            unitPrice: r.origItem.unitPrice,
            purchasePrice: r.origItem.purchasePrice,
            discountAmount: 0,
            taxableValue: r.taxableValue,
            gstPercent: r.origItem.gstPercent,
            cgstPercent: r.origItem.cgstPercent,
            sgstPercent: r.origItem.sgstPercent,
            igstPercent: r.origItem.igstPercent,
            cgstAmount: r.cgstAmount,
            sgstAmount: r.sgstAmount,
            igstAmount: r.igstAmount,
            taxAmount: r.taxAmount,
            lineTotal: r.lineTotal,
            serializedDeviceId: r.origItem.serializedDeviceId,
            imeiSnapshot: r.origItem.imeiSnapshot,
          })),
        },
      },
      include: { items: true, customer: true },
    });

    for (const r of returnLines) {
      if (r.origItem.productId) {
        await recordStockMovement(tx, {
          productId: r.origItem.productId,
          branchId: original.branchId,
          movementType: 'SALE_RETURN',
          quantityChange: r.qty,
          unitCost: toNumber(r.origItem.purchasePrice),
          referenceType: 'SALES_RETURN',
          referenceId: creditNote.id,
          serializedDeviceId: r.origItem.serializedDeviceId ?? undefined,
          notes: `Returned from ${original.invoiceNumber}`,
          userId: user.id,
        });

        if (r.origItem.serializedDeviceId) {
          await transitionSerializedDevice(tx, {
            deviceId: r.origItem.serializedDeviceId,
            expectedStatus: 'SOLD',
            newStatus: 'IN_STOCK',
            saleInvoiceId: null,
            customerId: null,
          });
        }
      }
    }

    if (refundAmount > 0) {
      const openRegister = await tx.cashRegisterSession.findFirst({
        where: { branchId: user.branchId, status: 'OPEN' },
      });
      const method = params.refundMethod || 'CASH';
      const paymentNumber = await generateNextNumber(tx, 'payment', 'PAY');
      await tx.payment.create({
        data: {
          paymentNumber,
          direction: 'OUT',
          category: 'REFUND',
          paymentMethod: method,
          amount: refundAmount,
          notes: `Refund for ${original.invoiceNumber} (${returnNumber})`,
          customerId: original.customerId,
          invoiceId: creditNote.id,
          cashRegisterSessionId: method === 'CASH' ? openRegister?.id ?? null : null,
          branchId: original.branchId,
          userId: user.id,
        },
      });
    }

    return creditNote;
  });

  await recordAuditLog({
    userId: user.id,
    action: 'SALES_RETURN',
    entityType: 'Invoice',
    entityId: result.id,
    details: { originalInvoiceId: invoiceId, reason: params.reason },
  });

  return result;
}

export async function deleteInvoices(
  params: { ids?: string[]; deleteAll?: boolean },
  user: AuthUser
) {
  const targetInvoices = await prisma.invoice.findMany({
    where: {
      branchId: user.branchId,
      ...(!params.deleteAll && params.ids?.length ? { id: { in: params.ids } } : {}),
    },
    include: { items: true },
  });

  if (targetInvoices.length === 0) {
    return { deletedCount: 0 };
  }

  const targetIds = targetInvoices.map((inv) => inv.id);

  await prisma.$transaction(async (tx) => {
    for (const invoice of targetInvoices) {
      if (invoice.status === 'FINALIZED' && invoice.invoiceType === 'SALE') {
        for (const item of invoice.items) {
          if (item.productId) {
            await tx.product.update({
              where: { id: item.productId },
              data: { stockQty: { increment: item.quantity } },
            });
          }
          if (item.serializedDeviceId) {
            await tx.serializedDevice.updateMany({
              where: { id: item.serializedDeviceId, status: 'SOLD' },
              data: { status: 'IN_STOCK', saleInvoiceId: null, customerId: null },
            });
          }
        }
      }
    }

    await tx.invoice.updateMany({
      where: { originalInvoiceId: { in: targetIds } },
      data: { originalInvoiceId: null },
    });

    await tx.serializedDevice.updateMany({
      where: { saleInvoiceId: { in: targetIds } },
      data: { saleInvoiceId: null, customerId: null, status: 'IN_STOCK' },
    });

    await tx.payment.deleteMany({
      where: { invoiceId: { in: targetIds } },
    });

    await tx.stockMovement.deleteMany({
      where: { referenceId: { in: targetIds } },
    });

    await tx.invoice.deleteMany({
      where: { id: { in: targetIds } },
    });
  });

  await recordAuditLog({
    userId: user.id,
    action: 'DELETE_INVOICES',
    entityType: 'Invoice',
    details: { count: targetIds.length, deleteAll: Boolean(params.deleteAll) },
  });

  return { deletedCount: targetIds.length };
}

export async function updateInvoice(invoiceId: string, input: UpdateInvoiceInput, user: AuthUser) {
  const editNotes = input.editNotes.trim();
  if (editNotes.length < 3) {
    throw new AppError('Please enter edit notes (at least 3 characters) to save invoice history.', 400, 'EDIT_NOTES_REQUIRED');
  }
  if (!input.items || input.items.length === 0) {
    throw new AppError('Invoice must contain at least one item.', 400, 'EMPTY_INVOICE');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        items: true,
        customer: true,
        payments: true,
        revisions: { orderBy: { revisionNumber: 'desc' }, take: 1 },
      },
    });

    if (!existing) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND');
    if (existing.branchId !== user.branchId) {
      throw new AppError('Access denied for invoice outside your branch.', 403, 'BRANCH_MISMATCH');
    }
    if (existing.status !== 'FINALIZED') {
      throw new AppError('Only finalized invoices can be edited.', 400, 'INVOICE_NOT_EDITABLE');
    }
    if (existing.invoiceType === 'CREDIT_NOTE' || existing.invoiceType === 'RETURN') {
      throw new AppError('Return credit notes cannot be edited.', 400, 'INVOICE_TYPE_LOCKED');
    }

    const settings = await tx.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });
    const previousSnapshot = buildInvoiceSnapshot(existing);

    const customerId = input.customerId || existing.customerId;
    const customer = await tx.customer.findUnique({ where: { id: customerId } });
    if (!customer || !customer.isActive) {
      throw new AppError('Selected customer was not found or is inactive.', 404, 'CUSTOMER_NOT_FOUND');
    }

    const isGst = input.isGst ?? existing.isGst;
    let supplyType: SupplyType = input.supplyType ?? (isGst ? existing.supplyType === 'NON_GST' ? settings.defaultSupplyType : existing.supplyType : 'NON_GST');
    if (!isGst) {
      supplyType = 'NON_GST';
    }
    const taxMode: TaxMode = input.taxMode ?? existing.taxMode;

    const existingInvoiceDisc = toNumber(existing.invoiceDiscountAmount);
    const hasNewInvoiceDiscount =
      (input.invoiceDiscountAmount !== undefined && round2(input.invoiceDiscountAmount) !== round2(existingInvoiceDisc) && input.invoiceDiscountAmount > 0) ||
      (input.invoiceDiscountPercent !== undefined && input.invoiceDiscountPercent > 0);
    if (hasNewInvoiceDiscount && !hasPermission(user.permissions, PERMISSIONS.POS_DISCOUNT)) {
      throw new AppError('Permission denied: you cannot apply invoice discounts.', 403, 'DISCOUNT_FORBIDDEN');
    }

    const existingItemPrices = new Map<string, number>();
    for (const oldItem of existing.items) {
      if (oldItem.productId) {
        existingItemPrices.set(oldItem.productId, toNumber(oldItem.unitPrice));
      }
    }

    // Revert existing SALE stock deductions and release sold IMEIs before applying edited lines
    if (existing.invoiceType === 'SALE') {
      for (const oldItem of existing.items) {
        if (oldItem.productId) {
          await recordStockMovement(tx, {
            productId: oldItem.productId,
            branchId: existing.branchId,
            movementType: 'ADJUSTMENT_IN',
            quantityChange: oldItem.quantity,
            unitCost: toNumber(oldItem.purchasePrice),
            referenceType: 'INVOICE_EDIT',
            referenceId: existing.id,
            serializedDeviceId: oldItem.serializedDeviceId ?? undefined,
            notes: `Edit reversal on ${existing.invoiceNumber}: ${editNotes}`,
            userId: user.id,
          });
          if (oldItem.serializedDeviceId) {
            await transitionSerializedDevice(tx, {
              deviceId: oldItem.serializedDeviceId,
              expectedStatus: 'SOLD',
              newStatus: 'IN_STOCK',
              saleInvoiceId: null,
              customerId: null,
            });
          }
        }
      }
    }

    const resolvedLines = await resolveInvoiceLinesInTx(tx, {
      items: input.items,
      user,
      settings,
      existingItemPrices,
      enforceImei: existing.invoiceType === 'SALE',
    });

    const totals = calculateInvoiceTotals({
      items: resolvedLines.map((l) => ({
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountPercent: l.discountPercent,
        discountAmount: l.discountAmount,
        gstPercent: l.gstPercent,
        taxMode,
      })),
      supplyType,
      invoiceDiscountAmount: input.invoiceDiscountAmount ?? existingInvoiceDisc,
      invoiceDiscountPercent: input.invoiceDiscountPercent ?? 0,
      roundToNearestRupee: settings.roundToNearestRupee,
    });

    const paidAmount = round2(toNumber(existing.paidAmount));
    if (paidAmount > totals.grandTotal + 0.01) {
      throw new AppError(
        `Updated grand total (${totals.grandTotal.toFixed(2)}) cannot be lower than already collected payments (${paidAmount.toFixed(2)}).`,
        400,
        'TOTAL_BELOW_PAID'
      );
    }
    if (customer.isWalkIn && totals.grandTotal > paidAmount + 0.01) {
      throw new AppError(
        'Walk-in customer invoices cannot carry an unpaid balance due. Select a named customer first.',
        400,
        'WALKIN_NO_CREDIT'
      );
    }

    const balanceDue = Math.max(0, round2(totals.grandTotal - paidAmount));
    const paymentStatus = computePaymentStatus(totals.grandTotal, paidAmount);

    await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });

    const savedInvoice = await tx.invoice.update({
      where: { id: existing.id },
      data: {
        customerId: customer.id,
        isGst,
        supplyType,
        taxMode,
        subtotal: totals.subtotal,
        itemDiscountTotal: totals.itemDiscountTotal,
        invoiceDiscountAmount: totals.invoiceDiscountAmount,
        totalDiscount: totals.totalDiscount,
        taxableTotal: totals.taxableTotal,
        cgstTotal: totals.cgstTotal,
        sgstTotal: totals.sgstTotal,
        igstTotal: totals.igstTotal,
        taxTotal: totals.taxTotal,
        roundOff: totals.roundOff,
        grandTotal: totals.grandTotal,
        balanceDue,
        paymentStatus,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        terms: input.terms !== undefined ? input.terms : existing.terms,
        items: {
          create: resolvedLines.map((line, idx) => {
            const calc = totals.items[idx];
            return {
              productId: line.productId,
              itemName: line.itemName,
              hsnSacCode: line.hsnSacCode,
              quantity: calc.quantity,
              unitPrice: calc.unitPrice,
              purchasePrice: line.purchasePrice,
              discountAmount: calc.discountAmount,
              taxableValue: calc.taxableValue,
              gstPercent: calc.gstPercent,
              cgstPercent: calc.cgstPercent,
              sgstPercent: calc.sgstPercent,
              igstPercent: calc.igstPercent,
              cgstAmount: calc.cgstAmount,
              sgstAmount: calc.sgstAmount,
              igstAmount: calc.igstAmount,
              taxAmount: calc.taxAmount,
              lineTotal: calc.lineTotal,
              serializedDeviceId: line.serializedDeviceId,
              imeiSnapshot: line.imeiSnapshot,
            };
          }),
        },
      },
      include: {
        items: { include: { product: true, serializedDevice: true } },
        customer: true,
        payments: { orderBy: { paymentDate: 'asc' } },
      },
    });

    // Deduct updated stock and mark updated IMEIs SOLD for SALE invoices
    if (existing.invoiceType === 'SALE') {
      for (const line of resolvedLines) {
        if (line.productId) {
          await recordStockMovement(tx, {
            productId: line.productId,
            branchId: existing.branchId,
            movementType: 'SALE_OUT',
            quantityChange: -line.quantity,
            unitCost: line.purchasePrice,
            referenceType: 'INVOICE_EDIT',
            referenceId: existing.id,
            serializedDeviceId: line.serializedDeviceId ?? undefined,
            notes: `Updated sale on ${existing.invoiceNumber}: ${editNotes}`,
            userId: user.id,
          });
          if (line.serializedDeviceId) {
            await transitionSerializedDevice(tx, {
              deviceId: line.serializedDeviceId,
              expectedStatus: 'IN_STOCK',
              newStatus: 'SOLD',
              saleInvoiceId: existing.id,
              customerId: customer.id,
            });
          }
        }
      }
    }

    const nextRevisionNumber = (existing.revisions[0]?.revisionNumber || 0) + 1;
    const newSnapshot = buildInvoiceSnapshot(savedInvoice);

    await tx.invoiceRevision.create({
      data: {
        invoiceId: existing.id,
        revisionNumber: nextRevisionNumber,
        editNotes,
        editedById: user.id,
        previousSnapshot: previousSnapshot as Prisma.InputJsonValue,
        newSnapshot: newSnapshot as Prisma.InputJsonValue,
        previousTotal: toNumber(existing.grandTotal),
        newTotal: totals.grandTotal,
      },
    });

    return tx.invoice.findUniqueOrThrow({
      where: { id: existing.id },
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
  });

  await recordAuditLog({
    userId: user.id,
    action: 'UPDATE_INVOICE',
    entityType: 'Invoice',
    entityId: invoiceId,
    details: { editNotes, grandTotal: toNumber(updated.grandTotal) },
  });

  return updated;
}
