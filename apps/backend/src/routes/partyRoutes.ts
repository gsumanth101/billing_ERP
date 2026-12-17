import { Router } from 'express';
import { z } from 'zod';
import { customerSchema, PERMISSIONS, round2 } from '@mobileshop/shared';
import { prisma, toNumber } from '../db/prisma';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import { exportReportToCsv, exportReportToExcel } from '../services/reportService';

const router = Router();
router.use(authenticate);

// Customers
router.get('/customers', requirePermission(PERMISSIONS.CUSTOMERS_VIEW), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const includeInactive = req.query.includeInactive === 'true';

    const customers = await prisma.customer.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(includeInactive ? {} : { isActive: true }),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { mobile: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        invoices: {
          where: { status: 'FINALIZED' },
          select: { grandTotal: true, balanceDue: true },
        },
        _count: { select: { invoices: true, repairJobs: true } },
      },
      orderBy: [{ isWalkIn: 'desc' }, { name: 'asc' }],
    });

    const enriched = customers.map((c) => ({
      ...c,
      totalPurchased: round2(c.invoices.reduce((s, i) => s + toNumber(i.grandTotal), 0)),
      outstandingBalance: round2(c.invoices.reduce((s, i) => s + toNumber(i.balanceDue), 0)),
    }));

    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
});

router.get('/customers/export', requirePermission(PERMISSIONS.CUSTOMERS_VIEW), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const format = String(req.query.format || 'csv').toLowerCase();
    const includeInactive = req.query.includeInactive === 'true';

    const customers = await prisma.customer.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(includeInactive ? {} : { isActive: true }),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { mobile: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        invoices: {
          where: { status: 'FINALIZED' },
          select: { grandTotal: true, balanceDue: true },
        },
        _count: { select: { invoices: true, repairJobs: true } },
      },
      orderBy: [{ isWalkIn: 'desc' }, { name: 'asc' }],
    });

    const columns = ['Name', 'Mobile', 'Email', 'Type', 'GSTIN', 'Invoices', 'Repair Jobs', 'Total Purchased', 'Outstanding Balance'];
    const rows = customers.map((c) => [
      c.name,
      c.mobile,
      c.email || '',
      c.customerType,
      c.gstin || '',
      c._count.invoices,
      c._count.repairJobs,
      round2(c.invoices.reduce((s, i) => s + toNumber(i.grandTotal), 0)),
      round2(c.invoices.reduce((s, i) => s + toNumber(i.balanceDue), 0)),
    ]);

    if (format === 'xlsx') {
      const buf = await exportReportToExcel('Customer Directory Export', columns, rows);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="customers.xlsx"');
      res.send(buf);
      return;
    }

    const csv = exportReportToCsv(columns, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="customers.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.get('/customers/:id', requirePermission(PERMISSIONS.CUSTOMERS_VIEW), async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { id: String(req.params.id) },
      include: {
        invoices: { orderBy: { invoiceDate: 'desc' }, include: { items: true } },
        payments: { orderBy: { paymentDate: 'desc' } },
        repairJobs: { orderBy: { receivedAt: 'desc' } },
      },
    });
    if (!customer) throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');

    const totalPurchased = round2(
      customer.invoices.filter((i) => i.status === 'FINALIZED').reduce((s, i) => s + toNumber(i.grandTotal), 0)
    );
    const outstandingBalance = round2(
      customer.invoices.filter((i) => i.status === 'FINALIZED').reduce((s, i) => s + toNumber(i.balanceDue), 0)
    );

    res.json({
      success: true,
      data: {
        ...customer,
        totalPurchased,
        outstandingBalance,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/customers',
  requirePermission(PERMISSIONS.CUSTOMERS_CREATE),
  validateBody(customerSchema),
  async (req, res, next) => {
    try {
      const customer = await prisma.customer.create({
        data: {
          ...req.body,
          email: req.body.email || null,
          branchId: req.user!.branchId,
        },
      });
      res.status(201).json({ success: true, data: customer });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/customers/:id',
  requirePermission(PERMISSIONS.CUSTOMERS_EDIT),
  validateBody(customerSchema.partial().extend({ isActive: z.boolean().optional() })),
  async (req, res, next) => {
    try {
      const customer = await prisma.customer.update({
        where: { id: String(req.params.id) },
        data: req.body,
      });
      res.json({ success: true, data: customer });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/customers/:id', requirePermission(PERMISSIONS.CUSTOMERS_ARCHIVE), async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { id: String(req.params.id) },
      include: { _count: { select: { invoices: true, repairJobs: true } } },
    });
    if (!customer) throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
    if (customer.isWalkIn) {
      throw new AppError('Default walk-in customer cannot be deleted.', 400, 'WALKIN_PROTECTED');
    }

    if (customer._count.invoices > 0 || customer._count.repairJobs > 0) {
      // Archive instead of permanently deleting customers with historical invoices
      const archived = await prisma.customer.update({
        where: { id: customer.id },
        data: { isActive: false },
      });
      res.json({
        success: true,
        archived: true,
        message: 'Customer has historical invoices/repairs and was archived instead of deleted.',
        data: archived,
      });
      return;
    }

    await prisma.customer.delete({ where: { id: customer.id } });
    res.json({ success: true, archived: false, message: 'Customer deleted.' });
  } catch (err) {
    next(err);
  }
});

// Suppliers
const supplierSchema = z.object({
  name: z.string().trim().min(1),
  contactPerson: z.string().trim().optional().nullable(),
  mobile: z.string().trim().min(7),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
  address: z.string().trim().optional().nullable(),
  state: z.string().trim().optional().nullable(),
  gstin: z.string().trim().max(15).optional().nullable(),
  paymentTerms: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional(),
});

router.get('/suppliers', requirePermission(PERMISSIONS.SUPPLIERS_VIEW), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const suppliers = await prisma.supplier.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { mobile: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        purchaseInvoices: {
          where: { status: 'RECEIVED' },
          select: { grandTotal: true, balanceDue: true },
        },
        _count: { select: { purchaseInvoices: true } },
      },
      orderBy: { name: 'asc' },
    });

    const enriched = suppliers.map((s) => ({
      ...s,
      totalPurchased: round2(s.purchaseInvoices.reduce((a, p) => a + toNumber(p.grandTotal), 0)),
      pendingPayable: round2(s.purchaseInvoices.reduce((a, p) => a + toNumber(p.balanceDue), 0)),
    }));

    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/suppliers',
  requirePermission(PERMISSIONS.SUPPLIERS_MANAGE),
  validateBody(supplierSchema),
  async (req, res, next) => {
    try {
      const supplier = await prisma.supplier.create({
        data: { ...req.body, email: req.body.email || null, branchId: req.user!.branchId },
      });
      res.status(201).json({ success: true, data: supplier });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/suppliers/:id',
  requirePermission(PERMISSIONS.SUPPLIERS_MANAGE),
  validateBody(supplierSchema.partial()),
  async (req, res, next) => {
    try {
      const supplier = await prisma.supplier.update({ where: { id: String(req.params.id) }, data: req.body });
      res.json({ success: true, data: supplier });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
