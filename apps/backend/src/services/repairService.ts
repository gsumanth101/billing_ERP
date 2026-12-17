import { PaymentMethod, RepairStatus } from '@prisma/client';
import { calculateInvoiceTotals, round2 } from '@mobileshop/shared';
import { prisma, toNumber } from '../db/prisma';
import { AppError, recordAuditLog } from '../middleware/errorHandler';
import { AuthUser } from '../middleware/auth';
import { generateNextNumber } from './sequenceService';
import { recordStockMovement } from './stockService';
import { computePaymentStatus } from './invoiceService';

export async function createRepairJob(
  input: {
    customerId: string;
    deviceBrand: string;
    deviceModel: string;
    imei?: string | null;
    serialNumber?: string | null;
    reportedProblem: string;
    physicalCondition?: string | null;
    accessoriesReceived?: string | null;
    technicianId?: string | null;
    estimatedCost?: number;
    advancePaid?: number;
    advancePaymentMethod?: PaymentMethod;
    expectedDeliveryDate?: string | null;
    serviceNotes?: string | null;
  },
  user: AuthUser
) {
  const job = await prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({ where: { id: input.customerId } });
    if (!customer || !customer.isActive) {
      throw new AppError('Customer not found or inactive.', 404, 'CUSTOMER_NOT_FOUND');
    }

    const settings = await tx.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });
    const jobNumber = await generateNextNumber(tx, 'repairJob', settings.repairJobPrefix);

    const advancePaid = Math.max(0, round2(input.advancePaid ?? 0));

    const created = await tx.repairJob.create({
      data: {
        jobNumber,
        customerId: customer.id,
        branchId: user.branchId,
        createdById: user.id,
        technicianId: input.technicianId || null,
        deviceBrand: input.deviceBrand.trim(),
        deviceModel: input.deviceModel.trim(),
        imei: input.imei || null,
        serialNumber: input.serialNumber || null,
        reportedProblem: input.reportedProblem.trim(),
        physicalCondition: input.physicalCondition || null,
        accessoriesReceived: input.accessoriesReceived || null,
        status: 'DEVICE_RECEIVED',
        estimatedCost: input.estimatedCost ?? 0,
        advancePaid,
        expectedDeliveryDate: input.expectedDeliveryDate ? new Date(input.expectedDeliveryDate) : null,
        serviceNotes: input.serviceNotes || null,
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: 'DEVICE_RECEIVED',
            notes: 'Device checked in for service.',
            changedById: user.id,
          },
        },
      },
      include: {
        customer: true,
        technician: { select: { id: true, fullName: true } },
        statusHistory: true,
      },
    });

    if (advancePaid > 0) {
      const openRegister = await tx.cashRegisterSession.findFirst({
        where: { branchId: user.branchId, status: 'OPEN' },
      });
      const method = input.advancePaymentMethod || 'CASH';
      const paymentNumber = await generateNextNumber(tx, 'payment', 'PAY');
      await tx.payment.create({
        data: {
          paymentNumber,
          direction: 'IN',
          category: 'SERVICE_ADVANCE',
          paymentMethod: method,
          amount: advancePaid,
          notes: `Advance for repair job ${jobNumber}`,
          customerId: customer.id,
          repairJobId: created.id,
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
    action: 'CREATE_REPAIR_JOB',
    entityType: 'RepairJob',
    entityId: job.id,
    details: { jobNumber: job.jobNumber, device: `${job.deviceBrand} ${job.deviceModel}` },
  });

  return job;
}

export async function updateRepairStatus(
  jobId: string,
  input: {
    status: RepairStatus;
    notes?: string | null;
    technicianId?: string | null;
  },
  user: AuthUser
) {
  const updated = await prisma.$transaction(async (tx) => {
    const job = await tx.repairJob.findUnique({ where: { id: jobId } });
    if (!job) throw new AppError('Repair job not found.', 404, 'REPAIR_JOB_NOT_FOUND');

    const prevStatus = job.status;
    const deliveredAt = input.status === 'DELIVERED' ? new Date() : job.deliveredAt;

    const updatedJob = await tx.repairJob.update({
      where: { id: job.id },
      data: {
        status: input.status,
        technicianId: input.technicianId !== undefined ? input.technicianId : job.technicianId,
        deliveredAt,
        serviceNotes: input.notes ? `${job.serviceNotes ? job.serviceNotes + '\n' : ''}${input.notes}` : job.serviceNotes,
      },
      include: {
        customer: true,
        technician: { select: { id: true, fullName: true } },
        parts: { include: { product: true } },
        statusHistory: { orderBy: { createdAt: 'asc' }, include: { changedBy: { select: { fullName: true } } } },
        payments: true,
        invoice: true,
      },
    });

    await tx.repairStatusHistory.create({
      data: {
        repairJobId: job.id,
        fromStatus: prevStatus,
        toStatus: input.status,
        notes: input.notes || null,
        changedById: user.id,
      },
    });

    return updatedJob;
  });

  await recordAuditLog({
    userId: user.id,
    action: 'UPDATE_REPAIR_STATUS',
    entityType: 'RepairJob',
    entityId: jobId,
    details: { newStatus: input.status },
  });

  return updated;
}

export async function addRepairSparePart(
  jobId: string,
  input: { productId: string; quantity: number; unitPrice?: number },
  user: AuthUser
) {
  if (input.quantity <= 0) {
    throw new AppError('Quantity must be greater than zero.', 400, 'INVALID_QUANTITY');
  }

  return prisma.$transaction(async (tx) => {
    const job = await tx.repairJob.findUnique({ where: { id: jobId } });
    if (!job) throw new AppError('Repair job not found.', 404, 'REPAIR_JOB_NOT_FOUND');
    if (job.isBilled) {
      throw new AppError('Cannot add spare parts after final service invoice is generated.', 400, 'ALREADY_BILLED');
    }

    const product = await tx.product.findUnique({ where: { id: input.productId } });
    if (!product) throw new AppError('Spare part product not found.', 404, 'PRODUCT_NOT_FOUND');

    const unitPrice = input.unitPrice ?? toNumber(product.sellingPrice);
    const lineTotal = round2(unitPrice * input.quantity);

    await recordStockMovement(tx, {
      productId: product.id,
      branchId: job.branchId,
      movementType: 'REPAIR_PART_OUT',
      quantityChange: -input.quantity,
      unitCost: toNumber(product.purchasePrice),
      referenceType: 'REPAIR_JOB',
      referenceId: job.id,
      notes: `Spare part used in repair ${job.jobNumber}`,
      userId: user.id,
    });

    const part = await tx.repairPart.create({
      data: {
        repairJobId: job.id,
        productId: product.id,
        partName: product.name,
        quantity: input.quantity,
        unitPrice,
        unitCost: product.purchasePrice,
        gstPercent: product.gstPercent,
        lineTotal,
        stockDeducted: true,
        addedById: user.id,
      },
    });

    const allParts = await tx.repairPart.findMany({ where: { repairJobId: job.id } });
    const partsTotal = round2(allParts.reduce((s, p) => s + toNumber(p.lineTotal), 0));

    await tx.repairJob.update({
      where: { id: job.id },
      data: { partsTotal },
    });

    return part;
  });
}

export async function generateRepairInvoice(
  jobId: string,
  input: {
    labourCharge: number;
    serviceCharge: number;
    discountAmount?: number;
    gstPercent?: number;
    isGst?: boolean;
    paymentMethod?: PaymentMethod;
    amountPaidNow?: number;
    markDelivered?: boolean;
    notes?: string | null;
  },
  user: AuthUser
) {
  const result = await prisma.$transaction(async (tx) => {
    const job = await tx.repairJob.findUnique({
      where: { id: jobId },
      include: { customer: true, parts: { include: { product: true } } },
    });
    if (!job) throw new AppError('Repair job not found.', 404, 'REPAIR_JOB_NOT_FOUND');
    if (job.isBilled) {
      throw new AppError('Service invoice already generated for this repair job.', 400, 'ALREADY_BILLED');
    }

    const settings = await tx.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });
    const isGst = input.isGst ?? settings.enableGst;
    const supplyType = !isGst
      ? 'NON_GST'
      : job.customer.state && settings.state && job.customer.state.toLowerCase() !== settings.state.toLowerCase()
        ? 'INTER_STATE'
        : settings.defaultSupplyType;

    const serviceGst = input.gstPercent ?? 18;
    const lineInputs: Array<{
      productId: string | null;
      itemName: string;
      hsnSacCode: string | null;
      quantity: number;
      unitPrice: number;
      purchasePrice: number;
      gstPercent: number;
    }> = [];

    for (const part of job.parts) {
      lineInputs.push({
        productId: part.productId,
        itemName: part.partName,
        hsnSacCode: part.product.hsnCode || '85177990',
        quantity: part.quantity,
        unitPrice: toNumber(part.unitPrice),
        purchasePrice: toNumber(part.unitCost),
        gstPercent: toNumber(part.gstPercent),
      });
    }

    if (input.labourCharge > 0) {
      lineInputs.push({
        productId: null,
        itemName: `Repair Labour Charges (${job.deviceBrand} ${job.deviceModel})`,
        hsnSacCode: '998719',
        quantity: 1,
        unitPrice: input.labourCharge,
        purchasePrice: 0,
        gstPercent: serviceGst,
      });
    }

    if (input.serviceCharge > 0) {
      lineInputs.push({
        productId: null,
        itemName: `Service & Diagnostic Fee (${job.jobNumber})`,
        hsnSacCode: '998719',
        quantity: 1,
        unitPrice: input.serviceCharge,
        purchasePrice: 0,
        gstPercent: serviceGst,
      });
    }

    if (lineInputs.length === 0) {
      throw new AppError('Add labour, service charge, or spare parts before generating invoice.', 400, 'EMPTY_SERVICE_BILL');
    }

    const totals = calculateInvoiceTotals({
      items: lineInputs.map((l) => ({
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        gstPercent: l.gstPercent,
        taxMode: settings.defaultTaxMode,
      })),
      supplyType,
      invoiceDiscountAmount: input.discountAmount ?? 0,
      roundToNearestRupee: settings.roundToNearestRupee,
    });

    const advancePaid = toNumber(job.advancePaid);
    const paidNow = Math.max(0, round2(input.amountPaidNow ?? 0));
    const totalPaid = round2(advancePaid + paidNow);
    if (totalPaid > totals.grandTotal + 0.01) {
      throw new AppError('Total payments (advance + paid now) exceed final service bill.', 400, 'OVERPAYMENT');
    }

    const balanceDue = Math.max(0, round2(totals.grandTotal - totalPaid));
    const paymentStatus = computePaymentStatus(totals.grandTotal, totalPaid);
    const invoiceNumber = await generateNextNumber(tx, 'invoice', settings.serviceInvoicePrefix);

    const invoice = await tx.invoice.create({
      data: {
        invoiceNumber,
        invoiceType: 'SERVICE',
        isGst,
        supplyType,
        taxMode: settings.defaultTaxMode,
        customerId: job.customerId,
        branchId: job.branchId,
        userId: user.id,
        repairJobId: job.id,
        subtotal: totals.subtotal,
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
        notes: input.notes || `Service invoice for ${job.jobNumber} (${job.deviceBrand} ${job.deviceModel})`,
        terms: settings.invoiceTerms,
        items: {
          create: lineInputs.map((line, idx) => {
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
            };
          }),
        },
      },
      include: { items: true, customer: true },
    });

    if (paidNow > 0) {
      const openRegister = await tx.cashRegisterSession.findFirst({
        where: { branchId: job.branchId, status: 'OPEN' },
      });
      const method = input.paymentMethod || 'CASH';
      const paymentNumber = await generateNextNumber(tx, 'payment', 'PAY');
      await tx.payment.create({
        data: {
          paymentNumber,
          direction: 'IN',
          category: 'SERVICE_PAYMENT',
          paymentMethod: method,
          amount: paidNow,
          notes: `Final service payment for ${job.jobNumber} (${invoiceNumber})`,
          customerId: job.customerId,
          invoiceId: invoice.id,
          repairJobId: job.id,
          cashRegisterSessionId: method === 'CASH' ? openRegister?.id ?? null : null,
          branchId: job.branchId,
          userId: user.id,
        },
      });
    }

    const nextStatus: RepairStatus = input.markDelivered ? 'DELIVERED' : job.status;
    await tx.repairJob.update({
      where: { id: job.id },
      data: {
        labourCharge: input.labourCharge,
        serviceCharge: input.serviceCharge,
        discountAmount: input.discountAmount ?? 0,
        gstPercent: serviceGst,
        taxAmount: totals.taxTotal,
        finalTotal: totals.grandTotal,
        isBilled: true,
        status: nextStatus,
        deliveredAt: input.markDelivered ? new Date() : job.deliveredAt,
      },
    });

    if (input.markDelivered && job.status !== 'DELIVERED') {
      await tx.repairStatusHistory.create({
        data: {
          repairJobId: job.id,
          fromStatus: job.status,
          toStatus: 'DELIVERED',
          notes: `Final service invoice ${invoiceNumber} generated and device delivered.`,
          changedById: user.id,
        },
      });
    }

    return invoice;
  });

  await recordAuditLog({
    userId: user.id,
    action: 'GENERATE_REPAIR_INVOICE',
    entityType: 'RepairJob',
    entityId: jobId,
    details: { invoiceNumber: result.invoiceNumber, grandTotal: toNumber(result.grandTotal) },
  });

  return result;
}
