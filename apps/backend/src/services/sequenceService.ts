import { Prisma } from '@prisma/client';

type TxClient = Prisma.TransactionClient;

export async function generateNextNumber(
  tx: TxClient,
  model: 'invoice' | 'purchaseInvoice' | 'purchaseOrder' | 'repairJob' | 'payment' | 'expense',
  prefix: string
): Promise<string> {
  const year = new Date().getFullYear();
  const pattern = `${prefix}-${year}-`;

  let lastCode: string | null = null;

  if (model === 'invoice') {
    const row = await tx.invoice.findFirst({
      where: { invoiceNumber: { startsWith: pattern } },
      orderBy: { invoiceNumber: 'desc' },
      select: { invoiceNumber: true },
    });
    lastCode = row?.invoiceNumber ?? null;
  } else if (model === 'purchaseInvoice') {
    const row = await tx.purchaseInvoice.findFirst({
      where: { purchaseNumber: { startsWith: pattern } },
      orderBy: { purchaseNumber: 'desc' },
      select: { purchaseNumber: true },
    });
    lastCode = row?.purchaseNumber ?? null;
  } else if (model === 'purchaseOrder') {
    const row = await tx.purchaseOrder.findFirst({
      where: { poNumber: { startsWith: pattern } },
      orderBy: { poNumber: 'desc' },
      select: { poNumber: true },
    });
    lastCode = row?.poNumber ?? null;
  } else if (model === 'repairJob') {
    const row = await tx.repairJob.findFirst({
      where: { jobNumber: { startsWith: pattern } },
      orderBy: { jobNumber: 'desc' },
      select: { jobNumber: true },
    });
    lastCode = row?.jobNumber ?? null;
  } else if (model === 'payment') {
    const row = await tx.payment.findFirst({
      where: { paymentNumber: { startsWith: pattern } },
      orderBy: { paymentNumber: 'desc' },
      select: { paymentNumber: true },
    });
    lastCode = row?.paymentNumber ?? null;
  } else if (model === 'expense') {
    const row = await tx.expense.findFirst({
      where: { expenseNumber: { startsWith: pattern } },
      orderBy: { expenseNumber: 'desc' },
      select: { expenseNumber: true },
    });
    lastCode = row?.expenseNumber ?? null;
  }

  let nextSeq = 1;
  if (lastCode) {
    const suffix = lastCode.slice(pattern.length);
    const parsed = parseInt(suffix, 10);
    if (!Number.isNaN(parsed)) {
      nextSeq = parsed + 1;
    }
  }

  return `${pattern}${String(nextSeq).padStart(4, '0')}`;
}
