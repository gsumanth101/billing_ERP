import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, round2 } from '@mobileshop/shared';
import { prisma, toNumber } from '../db/prisma';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import { generateNextNumber } from '../services/sequenceService';

const router = Router();
router.use(authenticate);

// Payments
router.get('/payments', requirePermission(PERMISSIONS.PAYMENTS_VIEW), async (req, res, next) => {
  try {
    const method = req.query.method ? String(req.query.method) : undefined;
    const direction = req.query.direction ? String(req.query.direction) : undefined;
    const payments = await prisma.payment.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(method ? { paymentMethod: method as 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'OTHER' } : {}),
        ...(direction ? { direction: direction as 'IN' | 'OUT' } : {}),
      },
      include: {
        customer: { select: { id: true, name: true, mobile: true } },
        supplier: { select: { id: true, name: true } },
        invoice: { select: { id: true, invoiceNumber: true } },
        purchaseInvoice: { select: { id: true, purchaseNumber: true } },
        repairJob: { select: { id: true, jobNumber: true } },
        user: { select: { id: true, fullName: true } },
      },
      orderBy: { paymentDate: 'desc' },
      take: 250,
    });
    res.json({ success: true, data: payments });
  } catch (err) {
    next(err);
  }
});

// Cash Register
router.get('/cash-register/current', requirePermission(PERMISSIONS.CASH_REGISTER_MANAGE), async (req, res, next) => {
  try {
    const session = await prisma.cashRegisterSession.findFirst({
      where: { branchId: req.user!.branchId, status: 'OPEN' },
      include: {
        openedBy: { select: { fullName: true } },
        payments: true,
        expenses: true,
      },
    });

    if (!session) {
      res.json({ success: true, data: null });
      return;
    }

    const cashIn = round2(session.payments.filter((p) => p.direction === 'IN').reduce((s, p) => s + toNumber(p.amount), 0));
    const cashOutPayments = round2(session.payments.filter((p) => p.direction === 'OUT').reduce((s, p) => s + toNumber(p.amount), 0));
    const cashOutExpenses = round2(session.expenses.reduce((s, e) => s + toNumber(e.amount), 0));
    const expectedClosing = round2(toNumber(session.openingBalance) + cashIn - cashOutPayments - cashOutExpenses);

    res.json({
      success: true,
      data: {
        ...session,
        cashIn,
        cashOut: round2(cashOutPayments + cashOutExpenses),
        expectedClosing,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/cash-register/sessions', requirePermission(PERMISSIONS.CASH_REGISTER_MANAGE), async (req, res, next) => {
  try {
    const sessions = await prisma.cashRegisterSession.findMany({
      where: { branchId: req.user!.branchId },
      include: {
        openedBy: { select: { fullName: true } },
        closedBy: { select: { fullName: true } },
      },
      orderBy: { openedAt: 'desc' },
      take: 60,
    });
    res.json({ success: true, data: sessions });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/cash-register/open',
  requirePermission(PERMISSIONS.CASH_REGISTER_MANAGE),
  validateBody(z.object({ openingBalance: z.number().min(0), notes: z.string().optional().nullable() })),
  async (req, res, next) => {
    try {
      const existing = await prisma.cashRegisterSession.findFirst({
        where: { branchId: req.user!.branchId, status: 'OPEN' },
      });
      if (existing) {
        throw new AppError('A cash register session is already open.', 400, 'REGISTER_ALREADY_OPEN');
      }
      const session = await prisma.cashRegisterSession.create({
        data: {
          branchId: req.user!.branchId,
          openedById: req.user!.id,
          openingBalance: req.body.openingBalance,
          notes: req.body.notes || null,
        },
        include: { openedBy: { select: { fullName: true } } },
      });
      res.status(201).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/cash-register/close',
  requirePermission(PERMISSIONS.CASH_REGISTER_MANAGE),
  validateBody(z.object({ actualClosing: z.number().min(0), notes: z.string().optional().nullable() })),
  async (req, res, next) => {
    try {
      const session = await prisma.cashRegisterSession.findFirst({
        where: { branchId: req.user!.branchId, status: 'OPEN' },
        include: { payments: true, expenses: true },
      });
      if (!session) {
        throw new AppError('No open cash register session found.', 404, 'NO_OPEN_REGISTER');
      }

      const cashIn = round2(session.payments.filter((p) => p.direction === 'IN').reduce((s, p) => s + toNumber(p.amount), 0));
      const cashOut = round2(
        session.payments.filter((p) => p.direction === 'OUT').reduce((s, p) => s + toNumber(p.amount), 0) +
          session.expenses.reduce((s, e) => s + toNumber(e.amount), 0)
      );
      const expectedClosing = round2(toNumber(session.openingBalance) + cashIn - cashOut);
      const variance = round2(req.body.actualClosing - expectedClosing);

      const closed = await prisma.cashRegisterSession.update({
        where: { id: session.id },
        data: {
          expectedClosing,
          actualClosing: req.body.actualClosing,
          variance,
          status: 'CLOSED',
          closedById: req.user!.id,
          closedAt: new Date(),
          notes: req.body.notes || session.notes,
        },
      });

      res.json({ success: true, data: closed });
    } catch (err) {
      next(err);
    }
  }
);

// Expenses
router.get('/expenses/categories', requirePermission(PERMISSIONS.EXPENSES_VIEW), async (_req, res, next) => {
  try {
    const categories = await prisma.expenseCategory.findMany({ orderBy: { name: 'asc' } });
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/expenses/categories',
  requirePermission(PERMISSIONS.EXPENSES_MANAGE),
  validateBody(z.object({ name: z.string().trim().min(1), description: z.string().optional().nullable() })),
  async (req, res, next) => {
    try {
      const cat = await prisma.expenseCategory.create({ data: req.body });
      res.status(201).json({ success: true, data: cat });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/expenses', requirePermission(PERMISSIONS.EXPENSES_VIEW), async (req, res, next) => {
  try {
    const expenses = await prisma.expense.findMany({
      where: { branchId: req.user!.branchId },
      include: { category: true, user: { select: { fullName: true } } },
      orderBy: { expenseDate: 'desc' },
      take: 250,
    });
    res.json({ success: true, data: expenses });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/expenses',
  requirePermission(PERMISSIONS.EXPENSES_MANAGE),
  validateBody(
    z.object({
      categoryId: z.string().min(1),
      title: z.string().trim().min(2),
      amount: z.number().positive(),
      paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']).default('CASH'),
      referenceNo: z.string().optional().nullable(),
      notes: z.string().optional().nullable(),
      expenseDate: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const expense = await prisma.$transaction(async (tx) => {
        const expenseNumber = await generateNextNumber(tx, 'expense', 'EXP');
        const openRegister =
          req.body.paymentMethod === 'CASH'
            ? await tx.cashRegisterSession.findFirst({ where: { branchId: req.user!.branchId, status: 'OPEN' } })
            : null;

        return tx.expense.create({
          data: {
            expenseNumber,
            categoryId: req.body.categoryId,
            title: req.body.title,
            amount: req.body.amount,
            paymentMethod: req.body.paymentMethod,
            referenceNo: req.body.referenceNo || null,
            notes: req.body.notes || null,
            expenseDate: req.body.expenseDate ? new Date(req.body.expenseDate) : new Date(),
            cashRegisterSessionId: openRegister?.id ?? null,
            branchId: req.user!.branchId,
            userId: req.user!.id,
          },
          include: { category: true },
        });
      });
      res.status(201).json({ success: true, data: expense });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/expenses/:id', requirePermission(PERMISSIONS.EXPENSES_MANAGE), async (req, res, next) => {
  try {
    await prisma.expense.delete({ where: { id: String(req.params.id) } });
    res.json({ success: true, message: 'Expense deleted.' });
  } catch (err) {
    next(err);
  }
});

// Accounts summary: Receivables, Payables, Cashbook, P&L & GST
router.get('/accounts/summary', requirePermission(PERMISSIONS.PAYMENTS_VIEW), async (req, res, next) => {
  try {
    const branchId = req.user!.branchId;
    const now = new Date();
    const start = req.query.startDate
      ? new Date(String(req.query.startDate))
      : new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = req.query.endDate
      ? new Date(`${String(req.query.endDate).slice(0, 10)}T23:59:59.999Z`)
      : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [
      openInvoices,
      openPurchases,
      rangeInvoices,
      rangePurchases,
      rangePayments,
      rangeExpenses,
    ] = await Promise.all([
      prisma.invoice.findMany({
        where: { branchId, status: 'FINALIZED', balanceDue: { gt: 0 } },
        include: { customer: { select: { name: true, mobile: true } } },
        orderBy: { invoiceDate: 'desc' },
      }),
      prisma.purchaseInvoice.findMany({
        where: { branchId, status: 'RECEIVED', balanceDue: { gt: 0 } },
        include: { supplier: { select: { name: true, mobile: true } } },
        orderBy: { purchaseDate: 'desc' },
      }),
      prisma.invoice.findMany({
        where: {
          branchId,
          status: 'FINALIZED',
          invoiceType: { in: ['SALE', 'SERVICE'] },
          invoiceDate: { gte: start, lte: end },
        },
        include: { items: true },
      }),
      prisma.purchaseInvoice.findMany({
        where: {
          branchId,
          status: 'RECEIVED',
          purchaseDate: { gte: start, lte: end },
        },
      }),
      prisma.payment.findMany({
        where: { branchId, paymentDate: { gte: start, lte: end } },
        include: {
          customer: { select: { name: true } },
          supplier: { select: { name: true } },
        },
        orderBy: { paymentDate: 'asc' },
      }),
      prisma.expense.findMany({
        where: { branchId, expenseDate: { gte: start, lte: end } },
        include: { category: true },
        orderBy: { expenseDate: 'asc' },
      }),
    ]);

    const totalReceivables = round2(openInvoices.reduce((s, i) => s + toNumber(i.balanceDue), 0));
    const totalPayables = round2(openPurchases.reduce((s, p) => s + toNumber(p.balanceDue), 0));
    const grossSales = round2(rangeInvoices.reduce((s, i) => s + toNumber(i.grandTotal), 0));
    const outputGst = round2(rangeInvoices.reduce((s, i) => s + toNumber(i.taxTotal), 0));
    const estimatedCogs = round2(
      rangeInvoices.reduce(
        (s, i) => s + i.items.reduce((isum, item) => isum + toNumber(item.purchasePrice) * item.quantity, 0),
        0
      )
    );
    const totalPurchases = round2(rangePurchases.reduce((s, p) => s + toNumber(p.grandTotal), 0));
    const inputGst = round2(rangePurchases.reduce((s, p) => s + toNumber(p.taxTotal), 0));
    const totalExpenses = round2(rangeExpenses.reduce((s, e) => s + toNumber(e.amount), 0));
    const grossProfit = round2(grossSales - outputGst - estimatedCogs);
    const netProfit = round2(grossProfit - totalExpenses);

    // Build chronological cashbook
    const ledgerEntries = [
      ...rangePayments.map((p) => ({
        id: `PAY-${p.id}`,
        date: p.paymentDate,
        ref: p.paymentNumber,
        type: p.direction === 'IN' ? ('INFLOW' as const) : ('OUTFLOW' as const),
        party: p.customer?.name || p.supplier?.name || p.category,
        method: p.paymentMethod,
        notes: p.notes || '',
        inflow: p.direction === 'IN' ? round2(toNumber(p.amount)) : 0,
        outflow: p.direction === 'OUT' ? round2(toNumber(p.amount)) : 0,
      })),
      ...rangeExpenses.map((e) => ({
        id: `EXP-${e.id}`,
        date: e.expenseDate,
        ref: e.expenseNumber,
        type: 'EXPENSE' as const,
        party: `${e.category.name}: ${e.title}`,
        method: e.paymentMethod,
        notes: e.notes || '',
        inflow: 0,
        outflow: round2(toNumber(e.amount)),
      })),
    ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let runningBalance = 0;
    const cashbookWithBalance = ledgerEntries.map((entry) => {
      runningBalance = round2(runningBalance + entry.inflow - entry.outflow);
      return { ...entry, runningBalance };
    });

    const cashInflow = round2(ledgerEntries.reduce((s, e) => s + e.inflow, 0));
    const cashOutflow = round2(ledgerEntries.reduce((s, e) => s + e.outflow, 0));

    res.json({
      success: true,
      data: {
        summary: {
          totalReceivables,
          totalPayables,
          cashInflow,
          cashOutflow,
          netCashFlow: round2(cashInflow - cashOutflow),
          grossSales,
          totalPurchases,
          totalExpenses,
          estimatedCogs,
          grossProfit,
          netProfit,
          outputGst,
          inputGst,
          netGstLiability: round2(outputGst - inputGst),
        },
        receivables: openInvoices.map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          invoiceDate: inv.invoiceDate,
          customerId: inv.customerId,
          customerName: inv.customer.name,
          customerMobile: inv.customer.mobile,
          grandTotal: toNumber(inv.grandTotal),
          paidAmount: toNumber(inv.paidAmount),
          balanceDue: toNumber(inv.balanceDue),
          paymentStatus: inv.paymentStatus,
        })),
        payables: openPurchases.map((pur) => ({
          id: pur.id,
          purchaseNumber: pur.purchaseNumber,
          supplierBillNo: pur.supplierBillNo,
          purchaseDate: pur.purchaseDate,
          supplierId: pur.supplierId,
          supplierName: pur.supplier.name,
          supplierMobile: pur.supplier.mobile,
          grandTotal: toNumber(pur.grandTotal),
          paidAmount: toNumber(pur.paidAmount),
          balanceDue: toNumber(pur.balanceDue),
          paymentStatus: pur.paymentStatus,
        })),
        cashbook: cashbookWithBalance.reverse(),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
