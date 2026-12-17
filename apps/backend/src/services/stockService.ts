import { Prisma, StockMovementType, DeviceStatus } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';

type TxClient = Prisma.TransactionClient;

export interface StockChangeInput {
  productId: string;
  branchId: string;
  movementType: StockMovementType;
  quantityChange: number; // positive for IN, negative for OUT
  unitCost?: number;
  referenceType: string;
  referenceId?: string;
  serializedDeviceId?: string;
  notes?: string;
  userId?: string;
  allowNegative?: boolean;
}

export async function recordStockMovement(tx: TxClient, input: StockChangeInput) {
  const product = await tx.product.findUnique({
    where: { id: input.productId },
  });

  if (!product) {
    throw new AppError(`Product ${input.productId} not found.`, 404, 'PRODUCT_NOT_FOUND');
  }

  const stockBefore = product.stockQty;
  const stockAfter = stockBefore + input.quantityChange;

  if (!input.allowNegative && stockAfter < 0) {
    throw new AppError(
      `Insufficient stock for "${product.name}". Available: ${stockBefore}, requested: ${Math.abs(input.quantityChange)}.`,
      400,
      'INSUFFICIENT_STOCK'
    );
  }

  await tx.product.update({
    where: { id: product.id },
    data: { stockQty: stockAfter },
  });

  const movement = await tx.stockMovement.create({
    data: {
      productId: product.id,
      branchId: input.branchId,
      movementType: input.movementType,
      quantityChange: input.quantityChange,
      stockBefore,
      stockAfter,
      unitCost: input.unitCost ?? product.purchasePrice,
      referenceType: input.referenceType,
      referenceId: input.referenceId ?? null,
      serializedDeviceId: input.serializedDeviceId ?? null,
      notes: input.notes ?? null,
      createdById: input.userId ?? null,
    },
  });

  return { product, movement, stockBefore, stockAfter };
}

export async function transitionSerializedDevice(
  tx: TxClient,
  params: {
    deviceId: string;
    expectedStatus: DeviceStatus | DeviceStatus[];
    newStatus: DeviceStatus;
    saleInvoiceId?: string | null;
    customerId?: string | null;
    warrantyDays?: number;
  }
) {
  const device = await tx.serializedDevice.findUnique({
    where: { id: params.deviceId },
    include: { product: true },
  });

  if (!device) {
    throw new AppError('Serialized device (IMEI) not found.', 404, 'DEVICE_NOT_FOUND');
  }

  const expectedList = Array.isArray(params.expectedStatus) ? params.expectedStatus : [params.expectedStatus];
  if (!expectedList.includes(device.status)) {
    throw new AppError(
      `Device IMEI ${device.imei1 || device.serialNumber || device.id} is currently ${device.status} and cannot transition to ${params.newStatus}.`,
      409,
      'DEVICE_STATUS_CONFLICT'
    );
  }

  const now = new Date();
  const warrantyDays = params.warrantyDays ?? device.warrantyDays ?? device.product.warrantyDays;
  const warrantyEndDate =
    params.newStatus === 'SOLD' && warrantyDays > 0
      ? new Date(now.getTime() + warrantyDays * 24 * 60 * 60 * 1000)
      : device.warrantyEndDate;

  return tx.serializedDevice.update({
    where: { id: device.id },
    data: {
      status: params.newStatus,
      saleInvoiceId: params.saleInvoiceId !== undefined ? params.saleInvoiceId : device.saleInvoiceId,
      customerId: params.customerId !== undefined ? params.customerId : device.customerId,
      warrantyStartDate: params.newStatus === 'SOLD' ? now : device.warrantyStartDate,
      warrantyEndDate,
    },
  });
}
