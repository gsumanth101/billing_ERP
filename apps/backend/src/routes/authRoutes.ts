import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { loginSchema } from '@mobileshop/shared';
import { prisma } from '../db/prisma';
import { ensureBaseSystemRecords, initializeShopSetup } from '../db/bootstrap';
import { authenticate, signToken } from '../middleware/auth';
import { AppError, recordAuditLog } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';

const router = Router();

router.get('/setup/status', async (_req, res, next) => {
  try {
    const status = await ensureBaseSystemRecords();
    const settings = await prisma.shopSettings.findUnique({ where: { id: 'default' } });
    res.json({
      success: true,
      data: {
        needsInitialSetup: status.needsInitialSetup,
        shopName: settings?.shopName || 'MobileShop ERP',
        themeMode: settings?.themeMode || 'light',
      },
    });
  } catch (err) {
    next(err);
  }
});

const setupSchema = z.object({
  shopName: z.string().trim().min(2),
  phone: z.string().trim().optional(),
  email: z.string().trim().optional(),
  address: z.string().trim().optional(),
  state: z.string().trim().min(2).default('Karnataka'),
  gstin: z.string().trim().optional(),
  enableGst: z.boolean().default(true),
  defaultTaxMode: z.enum(['INCLUSIVE', 'EXCLUSIVE']).default('INCLUSIVE'),
  defaultPaperSize: z.enum(['58mm', '80mm', 'A4']).default('80mm'),
  adminFullName: z.string().trim().min(2),
  adminUsername: z.string().trim().min(3),
  adminPassword: z.string().min(6),
});

router.post('/setup/initialize', validateBody(setupSchema), async (req, res, next) => {
  try {
    const { adminUser, settings } = await initializeShopSetup(req.body);
    const token = signToken(adminUser);

    res.status(201).json({
      success: true,
      data: {
        token,
        user: {
          id: adminUser.id,
          username: adminUser.username,
          fullName: adminUser.fullName,
          roleName: adminUser.role.name,
          branchId: adminUser.branchId,
          permissions: adminUser.role.permissions,
        },
        settings,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/auth/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const username = req.body.username.trim().toLowerCase();
    const password = req.body.password;

    const user = await prisma.user.findUnique({
      where: { username },
      include: { role: true, branch: true },
    });

    if (!user || !user.isActive) {
      await prisma.loginHistory.create({
        data: {
          userId: user?.id ?? null,
          username,
          success: false,
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'] || null,
          reason: user ? 'Account inactive' : 'User not found',
        },
      });
      throw new AppError('Invalid username or password.', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      await prisma.loginHistory.create({
        data: {
          userId: user.id,
          username,
          success: false,
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'] || null,
          reason: 'Invalid password',
        },
      });
      throw new AppError('Invalid username or password.', 401, 'INVALID_CREDENTIALS');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await prisma.loginHistory.create({
      data: {
        userId: user.id,
        username,
        success: true,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'] || null,
      },
    });

    const token = signToken(user);

    res.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          username: user.username,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          roleId: user.roleId,
          roleName: user.role.name,
          branchId: user.branchId,
          branchName: user.branch.name,
          permissions: user.role.permissions,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/auth/me', authenticate, async (req, res) => {
  res.json({ success: true, data: req.user });
});

router.post(
  '/auth/change-password',
  authenticate,
  validateBody(
    z.object({
      currentPassword: z.string().min(4),
      newPassword: z.string().min(6),
    })
  ),
  async (req, res, next) => {
    try {
      const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
      const ok = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
      if (!ok) {
        throw new AppError('Current password is incorrect.', 400, 'INVALID_PASSWORD');
      }
      const passwordHash = await bcrypt.hash(req.body.newPassword, 10);
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
      await recordAuditLog({
        userId: user.id,
        action: 'CHANGE_PASSWORD',
        entityType: 'User',
        entityId: user.id,
      });
      res.json({ success: true, message: 'Password updated successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/search/global', authenticate, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q || q.length < 2) {
      res.json({ success: true, data: { products: [], customers: [], invoices: [], repairs: [], devices: [] } });
      return;
    }

    const branchId = req.user!.branchId;
    const [products, customers, invoices, repairs, devices] = await Promise.all([
      prisma.product.findMany({
        where: {
          branchId,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { sku: { contains: q, mode: 'insensitive' } },
            { barcode: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 6,
        select: { id: true, name: true, sku: true, sellingPrice: true, stockQty: true },
      }),
      prisma.customer.findMany({
        where: {
          branchId,
          isActive: true,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { mobile: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 6,
        select: { id: true, name: true, mobile: true },
      }),
      prisma.invoice.findMany({
        where: { branchId, invoiceNumber: { contains: q, mode: 'insensitive' } },
        take: 6,
        select: { id: true, invoiceNumber: true, grandTotal: true, paymentStatus: true },
      }),
      prisma.repairJob.findMany({
        where: {
          branchId,
          OR: [
            { jobNumber: { contains: q, mode: 'insensitive' } },
            { imei: { contains: q, mode: 'insensitive' } },
            { deviceModel: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 6,
        select: { id: true, jobNumber: true, deviceBrand: true, deviceModel: true, status: true },
      }),
      prisma.serializedDevice.findMany({
        where: {
          branchId,
          OR: [
            { imei1: { contains: q, mode: 'insensitive' } },
            { serialNumber: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 6,
        include: { product: { select: { name: true } } },
      }),
    ]);

    res.json({ success: true, data: { products, customers, invoices, repairs, devices } });
  } catch (err) {
    next(err);
  }
});

export default router;
