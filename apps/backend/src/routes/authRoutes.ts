import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import {
  GSTIN_REGEX,
  USERNAME_REGEX,
  loginSchema,
  validatePhone,
} from '@mobileshop/shared';
import { prisma } from '../db/prisma';
import { config } from '../config/env';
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
  shopName: z.string().trim().min(2, 'Shop Name must be at least 2 characters.'),
  phone: z
    .string()
    .trim()
    .refine((v) => !v || validatePhone(v, false) === '', { message: 'Enter a valid 7-15 digit phone number.' })
    .optional(),
  email: z.string().trim().email('Enter a valid email address.').optional().or(z.literal('')),
  address: z.string().trim().optional(),
  state: z.string().trim().min(2).default('Karnataka'),
  gstin: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => !v || GSTIN_REGEX.test(v), { message: 'GSTIN must be 15 characters (e.g. 29ABCDE1234F1Z5).' })
    .optional(),
  enableGst: z.boolean().default(true),
  defaultTaxMode: z.enum(['INCLUSIVE', 'EXCLUSIVE']).default('INCLUSIVE'),
  defaultPaperSize: z.enum(['58mm', '80mm', 'A4']).default('80mm'),
  adminFullName: z.string().trim().min(2, 'Full Name must be at least 2 characters.'),
  adminUsername: z
    .string()
    .trim()
    .refine((v) => USERNAME_REGEX.test(v), {
      message: 'Username must be 3-32 characters (letters, numbers, ., _, -).',
    }),
  adminPassword: z.string().min(6, 'Password must be at least 6 characters.'),
  recoveryKey: z.string().trim().min(6, 'Recovery Key must be at least 6 characters.').optional().or(z.literal('')),
});

router.post('/setup/initialize', validateBody(setupSchema), async (req, res, next) => {
  try {
    const { adminUser, settings, recoveryKey } = await initializeShopSetup(req.body);
    const token = signToken(adminUser);

    res.status(201).json({
      success: true,
      data: {
        token,
        recoveryKey,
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
      currentPassword: z.string().min(4, 'Current password is required.'),
      newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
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

router.post(
  '/auth/recovery-key',
  authenticate,
  validateBody(
    z.object({
      recoveryKey: z.string().trim().min(6, 'Recovery key must be at least 6 characters.').optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const generated =
        (req.body.recoveryKey || '').trim().toUpperCase() ||
        `MS-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const recoveryKeyHash = await bcrypt.hash(generated, 10);
      await prisma.user.update({
        where: { id: req.user!.id },
        data: { recoveryKeyHash },
      });
      await recordAuditLog({
        userId: req.user!.id,
        action: 'UPDATE_RECOVERY_KEY',
        entityType: 'User',
        entityId: req.user!.id,
      });
      res.json({ success: true, data: { recoveryKey: generated } });
    } catch (err) {
      next(err);
    }
  }
);

function matchesEmergencyRecoveryFile(submittedCode: string): { matched: boolean; emergencyJsonPath: string } {
  const emergencyJsonPath = path.join(config.dataDir, 'emergency-recovery.json');
  if (!submittedCode || !fs.existsSync(emergencyJsonPath)) {
    return { matched: false, emergencyJsonPath };
  }
  try {
    const payload = JSON.parse(fs.readFileSync(emergencyJsonPath, 'utf-8'));
    const expected = String(payload.code || '').trim().toUpperCase();
    const expiresAt = Number(payload.expiresAt || 0);
    if (expected && Date.now() <= expiresAt && expected.length === submittedCode.length) {
      const a = Buffer.from(expected, 'utf-8');
      const b = Buffer.from(submittedCode, 'utf-8');
      if (crypto.timingSafeEqual(a, b)) {
        return { matched: true, emergencyJsonPath };
      }
    }
  } catch {
    // Ignore malformed recovery file
  }
  return { matched: false, emergencyJsonPath };
}

router.post(
  '/auth/signup',
  validateBody(
    z.object({
      fullName: z.string().trim().min(2, 'Full Name must be at least 2 characters.'),
      username: z
        .string()
        .trim()
        .refine((v) => USERNAME_REGEX.test(v), {
          message: 'Username must be 3-32 characters (letters, numbers, ., _, -).',
        }),
      phone: z
        .string()
        .trim()
        .refine((v) => !v || validatePhone(v, false) === '', { message: 'Enter a valid 7-15 digit phone number.' })
        .optional()
        .or(z.literal('')),
      email: z.string().trim().email('Enter a valid email address.').optional().or(z.literal('')),
      password: z.string().min(6, 'Password must be at least 6 characters.'),
      roleName: z.enum(['CASHIER', 'TECHNICIAN']).default('CASHIER'),
    })
  ),
  async (req, res, next) => {
    try {
      const status = await ensureBaseSystemRecords();
      if (status.needsInitialSetup) {
        throw new AppError('Please complete initial store setup before creating staff accounts.', 400, 'SETUP_REQUIRED');
      }

      const normalizedUsername = req.body.username.trim().toLowerCase();
      const existing = await prisma.user.findUnique({ where: { username: normalizedUsername } });
      if (existing) {
        throw new AppError('This username is already registered. Choose another or sign in.', 409, 'USERNAME_TAKEN');
      }

      const role = await prisma.role.findUnique({ where: { name: req.body.roleName } });
      if (!role) {
        throw new AppError('Selected staff role is unavailable.', 400, 'ROLE_NOT_FOUND');
      }

      const passwordHash = await bcrypt.hash(req.body.password, 10);
      const recoveryKey = `MS-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const recoveryKeyHash = await bcrypt.hash(recoveryKey, 10);

      const user = await prisma.user.create({
        data: {
          username: normalizedUsername,
          fullName: req.body.fullName.trim(),
          phone: req.body.phone ? req.body.phone.trim() : null,
          email: req.body.email ? req.body.email.trim() : null,
          passwordHash,
          recoveryKeyHash,
          roleId: role.id,
          branchId: status.branchId,
          isActive: true,
        },
        include: { role: true, branch: true },
      });

      await recordAuditLog({
        userId: user.id,
        action: 'SELF_SIGNUP',
        entityType: 'User',
        entityId: user.id,
        details: { username: user.username, role: user.role.name },
      });

      const token = signToken(user);
      res.status(201).json({
        success: true,
        data: {
          token,
          recoveryKey,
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
  }
);

router.post(
  '/auth/forgot-password/find-account',
  validateBody(
    z.object({
      recoveryCode: z.string().trim().optional(),
      contact: z.string().trim().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const code = (req.body.recoveryCode || '').trim().toUpperCase();
      const contact = (req.body.contact || '').trim().toLowerCase();

      if (!code && !contact) {
        throw new AppError('Enter a Recovery Key, Emergency PC Code, or registered Email / Mobile.', 400, 'MISSING_LOOKUP');
      }

      const activeUsers = await prisma.user.findMany({
        where: { isActive: true },
        include: { role: { select: { name: true } } },
        orderBy: { createdAt: 'asc' },
      });

      const matches: Array<{ username: string; fullName: string; roleName: string }> = [];

      if (code) {
        const emergency = matchesEmergencyRecoveryFile(code);
        if (emergency.matched) {
          for (const u of activeUsers) {
            matches.push({ username: u.username, fullName: u.fullName, roleName: u.role.name });
          }
        } else {
          for (const u of activeUsers) {
            if (u.recoveryKeyHash && (await bcrypt.compare(code, u.recoveryKeyHash))) {
              matches.push({ username: u.username, fullName: u.fullName, roleName: u.role.name });
            }
          }
        }
      }

      if (matches.length === 0 && contact) {
        const digits = contact.replace(/\D/g, '');
        for (const u of activeUsers) {
          const emailMatch = u.email && u.email.trim().toLowerCase() === contact;
          const phoneDigits = (u.phone || '').replace(/\D/g, '');
          const phoneMatch = Boolean(digits.length >= 7 && phoneDigits && phoneDigits.endsWith(digits));
          if (emailMatch || phoneMatch) {
            matches.push({ username: u.username, fullName: u.fullName, roleName: u.role.name });
          }
        }
      }

      if (matches.length === 0) {
        throw new AppError(
          'No matching account found. Check your Recovery Key, generate RECOVERY-CODE.txt on this PC, or ask your Store Admin.',
          404,
          'ACCOUNT_NOT_FOUND'
        );
      }

      res.json({ success: true, data: { matches } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/forgot-password/reset',
  validateBody(
    z.object({
      username: z.string().trim().optional().or(z.literal('')),
      recoveryCode: z.string().trim().min(6, 'Recovery code is required.'),
      newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
    })
  ),
  async (req, res, next) => {
    try {
      const requestedUsername = (req.body.username || '').trim().toLowerCase();
      const submittedCode = req.body.recoveryCode.trim().toUpperCase();
      const emergency = matchesEmergencyRecoveryFile(submittedCode);

      let user = requestedUsername
        ? await prisma.user.findUnique({ where: { username: requestedUsername }, include: { role: true } })
        : null;

      let authorized = false;
      let usedEmergencyFile = false;

      if (user) {
        if (!user.isActive) {
          throw new AppError('This user account is deactivated.', 403, 'ACCOUNT_INACTIVE');
        }
        if (user.recoveryKeyHash && (await bcrypt.compare(submittedCode, user.recoveryKeyHash))) {
          authorized = true;
        } else if (emergency.matched) {
          authorized = true;
          usedEmergencyFile = true;
        }
      } else if (!requestedUsername) {
        const activeUsers = await prisma.user.findMany({
          where: { isActive: true },
          include: { role: true },
          orderBy: { createdAt: 'asc' },
        });
        for (const candidate of activeUsers) {
          if (candidate.recoveryKeyHash && (await bcrypt.compare(submittedCode, candidate.recoveryKeyHash))) {
            user = candidate;
            authorized = true;
            break;
          }
        }
        if (!authorized && emergency.matched) {
          // Pick primary ADMIN user when emergency file matches and username was forgotten
          user = activeUsers.find((u) => u.role.name === 'ADMIN') || activeUsers[0] || null;
          if (user) {
            authorized = true;
            usedEmergencyFile = true;
          }
        }
      }

      if (!user || !authorized) {
        throw new AppError(
          'Invalid or expired recovery code (or username mismatch). Use Find My Username if you forgot your username.',
          400,
          'INVALID_RECOVERY_CODE'
        );
      }

      const passwordHash = await bcrypt.hash(req.body.newPassword, 10);
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });

      if (usedEmergencyFile) {
        try {
          fs.rmSync(emergency.emergencyJsonPath, { force: true });
          fs.rmSync(path.join(path.dirname(config.dataDir), 'RECOVERY-CODE.txt'), { force: true });
        } catch {
          // Ignore cleanup failure
        }
      }

      await recordAuditLog({
        userId: user.id,
        action: 'FORGOT_PASSWORD_RESET',
        entityType: 'User',
        entityId: user.id,
        details: { method: usedEmergencyFile ? 'LOCAL_PC_FILE' : 'RECOVERY_KEY' },
      });

      res.json({
        success: true,
        data: { recoveredUsername: user.username },
        message: `Password reset for @${user.username}. Please sign in with your new password.`,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/search/global', authenticate, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q || q.length < 2) {
      res.json({
        success: true,
        data: {
          products: [],
          customers: [],
          suppliers: [],
          invoices: [],
          purchases: [],
          repairs: [],
          devices: [],
          transactions: [],
        },
      });
      return;
    }

    const branchId = req.user!.branchId;
    const [products, customers, suppliers, invoices, purchases, repairs, devices, transactions] = await Promise.all([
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
      prisma.supplier.findMany({
        where: {
          branchId,
          isActive: true,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { mobile: { contains: q, mode: 'insensitive' } },
            { contactPerson: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 6,
        select: { id: true, name: true, mobile: true },
      }),
      prisma.invoice.findMany({
        where: {
          branchId,
          OR: [
            { invoiceNumber: { contains: q, mode: 'insensitive' } },
            { customer: { name: { contains: q, mode: 'insensitive' } } },
          ],
        },
        take: 6,
        select: { id: true, invoiceNumber: true, grandTotal: true, paymentStatus: true },
      }),
      prisma.purchaseInvoice.findMany({
        where: {
          branchId,
          OR: [
            { purchaseNumber: { contains: q, mode: 'insensitive' } },
            { supplierBillNo: { contains: q, mode: 'insensitive' } },
            { supplier: { name: { contains: q, mode: 'insensitive' } } },
          ],
        },
        take: 6,
        include: { supplier: { select: { name: true } } },
      }),
      prisma.repairJob.findMany({
        where: {
          branchId,
          OR: [
            { jobNumber: { contains: q, mode: 'insensitive' } },
            { imei: { contains: q, mode: 'insensitive' } },
            { deviceModel: { contains: q, mode: 'insensitive' } },
            { customer: { name: { contains: q, mode: 'insensitive' } } },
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
      prisma.payment.findMany({
        where: {
          branchId,
          OR: [
            { paymentNumber: { contains: q, mode: 'insensitive' } },
            { referenceNo: { contains: q, mode: 'insensitive' } },
            { customer: { name: { contains: q, mode: 'insensitive' } } },
            { supplier: { name: { contains: q, mode: 'insensitive' } } },
          ],
        },
        take: 6,
        include: { customer: { select: { name: true } }, supplier: { select: { name: true } } },
      }),
    ]);

    res.json({
      success: true,
      data: {
        products,
        customers,
        suppliers,
        invoices,
        purchases: purchases.map((p) => ({
          id: p.id,
          purchaseNumber: p.purchaseNumber,
          supplierName: p.supplier?.name,
          grandTotal: p.grandTotal,
        })),
        repairs,
        devices,
        transactions: transactions.map((t) => ({
          id: t.id,
          paymentNumber: t.paymentNumber,
          method: t.paymentMethod,
          amount: t.amount,
          party: t.customer?.name || t.supplier?.name || t.category,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
