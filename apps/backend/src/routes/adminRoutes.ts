import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { ALL_PERMISSION_KEYS, PERMISSIONS } from '@mobileshop/shared';
import { checkDatabaseHealth, prisma } from '../db/prisma';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError, recordAuditLog } from '../middleware/errorHandler';
import { config } from '../config/env';
import { createDatabaseBackup, restoreDatabaseBackup } from '../services/backupService';
import { resolveEmailConfig, sanitizeEmailConfigForClient, sendTestEmail } from '../services/emailService';
import { resolveInvoiceTemplate } from '../services/pdfService';

const router = Router();
router.use(authenticate);

const logoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const dir = path.join(config.uploadDir, 'shop');
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    cb(null, `logo-${Date.now()}${ext}`);
  },
});
const logoUpload = multer({ storage: logoStorage, limits: { fileSize: 5 * 1024 * 1024 } });

// Roles & Permissions
router.get('/permissions', requirePermission(PERMISSIONS.USERS_VIEW), (_req, res) => {
  res.json({ success: true, data: ALL_PERMISSION_KEYS });
});

router.get('/roles', requirePermission(PERMISSIONS.USERS_VIEW), async (_req, res, next) => {
  try {
    const roles = await prisma.role.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data: roles });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/roles',
  requirePermission(PERMISSIONS.ROLES_MANAGE),
  validateBody(
    z.object({
      name: z.string().trim().min(2),
      description: z.string().optional().nullable(),
      permissions: z.array(z.string()).min(1),
    })
  ),
  async (req, res, next) => {
    try {
      const role = await prisma.role.create({
        data: {
          name: req.body.name.toUpperCase(),
          description: req.body.description || null,
          permissions: req.body.permissions,
          isSystem: false,
        },
      });
      res.status(201).json({ success: true, data: role });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/roles/:id',
  requirePermission(PERMISSIONS.ROLES_MANAGE),
  validateBody(
    z.object({
      name: z.string().trim().min(2).optional(),
      description: z.string().optional().nullable(),
      permissions: z.array(z.string()).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const role = await prisma.role.update({
        where: { id: String(req.params.id) },
        data: req.body,
      });
      res.json({ success: true, data: role });
    } catch (err) {
      next(err);
    }
  }
);

// Users
router.get('/users', requirePermission([PERMISSIONS.USERS_VIEW, PERMISSIONS.REPAIRS_VIEW]), async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        phone: true,
        roleId: true,
        branchId: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        role: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ success: true, data: users });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/users',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validateBody(
    z.object({
      username: z.string().trim().min(3),
      fullName: z.string().trim().min(2),
      email: z.string().trim().email().optional().or(z.literal('')).nullable(),
      phone: z.string().trim().optional().nullable(),
      password: z.string().min(6),
      roleId: z.string().min(1),
      branchId: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const passwordHash = await bcrypt.hash(req.body.password, 10);
      const user = await prisma.user.create({
        data: {
          username: req.body.username.toLowerCase(),
          fullName: req.body.fullName,
          email: req.body.email || null,
          phone: req.body.phone || null,
          passwordHash,
          roleId: req.body.roleId,
          branchId: req.body.branchId || req.user!.branchId,
        },
        select: {
          id: true,
          username: true,
          fullName: true,
          email: true,
          phone: true,
          roleId: true,
          branchId: true,
          isActive: true,
          role: true,
        },
      });
      await recordAuditLog({
        userId: req.user!.id,
        action: 'CREATE_USER',
        entityType: 'User',
        entityId: user.id,
        details: { username: user.username },
      });
      res.status(201).json({ success: true, data: user });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/users/:id',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validateBody(
    z.object({
      fullName: z.string().trim().min(2).optional(),
      email: z.string().trim().email().optional().or(z.literal('')).nullable(),
      phone: z.string().trim().optional().nullable(),
      roleId: z.string().optional(),
      branchId: z.string().optional(),
      isActive: z.boolean().optional(),
      password: z.string().min(6).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const { password, ...rest } = req.body;
      const data: Record<string, unknown> = { ...rest };
      if (password) {
        data.passwordHash = await bcrypt.hash(password, 10);
      }
      const user = await prisma.user.update({
        where: { id: String(req.params.id) },
        data,
        select: {
          id: true,
          username: true,
          fullName: true,
          email: true,
          phone: true,
          roleId: true,
          branchId: true,
          isActive: true,
          role: true,
        },
      });
      res.json({ success: true, data: user });
    } catch (err) {
      next(err);
    }
  }
);

// Audit & Login History
router.get('/audit/logins', requirePermission(PERMISSIONS.AUDIT_VIEW), async (_req, res, next) => {
  try {
    const history = await prisma.loginHistory.findMany({
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
    res.json({ success: true, data: history });
  } catch (err) {
    next(err);
  }
});

router.get('/audit/logs', requirePermission(PERMISSIONS.AUDIT_VIEW), async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      include: { user: { select: { username: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
    res.json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
});

// Branches
router.get('/branches', async (_req, res, next) => {
  try {
    const branches = await prisma.branch.findMany({ orderBy: [{ isDefault: 'desc' }, { name: 'asc' }] });
    res.json({ success: true, data: branches });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/branches',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(
    z.object({
      code: z.string().trim().min(2),
      name: z.string().trim().min(2),
      address: z.string().optional().nullable(),
      state: z.string().optional().nullable(),
      phone: z.string().optional().nullable(),
      gstin: z.string().optional().nullable(),
    })
  ),
  async (req, res, next) => {
    try {
      const branch = await prisma.branch.create({
        data: { ...req.body, code: req.body.code.toUpperCase() },
      });
      res.status(201).json({ success: true, data: branch });
    } catch (err) {
      next(err);
    }
  }
);

// Settings
router.get('/settings', requirePermission([PERMISSIONS.SETTINGS_VIEW, PERMISSIONS.POS_ACCESS]), async (_req, res, next) => {
  try {
    const settings = await prisma.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });
    res.json({
      success: true,
      data: {
        ...settings,
        invoiceTemplateConfig: resolveInvoiceTemplate(settings.invoiceTemplateConfig),
        emailConfig: sanitizeEmailConfigForClient(settings.emailConfig),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/settings',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(
    z.object({
      shopName: z.string().trim().min(1).optional(),
      address: z.string().optional().nullable(),
      state: z.string().optional(),
      phone: z.string().optional().nullable(),
      email: z.string().optional().nullable(),
      gstin: z.string().optional().nullable(),
      invoicePrefix: z.string().trim().min(1).optional(),
      serviceInvoicePrefix: z.string().trim().min(1).optional(),
      repairJobPrefix: z.string().trim().min(1).optional(),
      purchasePrefix: z.string().trim().min(1).optional(),
      defaultTaxMode: z.enum(['INCLUSIVE', 'EXCLUSIVE']).optional(),
      defaultSupplyType: z.enum(['INTRA_STATE', 'INTER_STATE', 'NON_GST']).optional(),
      enableGst: z.boolean().optional(),
      enableImeiTracking: z.boolean().optional(),
      roundToNearestRupee: z.boolean().optional(),
      invoiceTerms: z.string().optional(),
      invoiceFooter: z.string().optional(),
      defaultPrinterName: z.string().optional().nullable(),
      defaultPaperSize: z.enum(['58mm', '80mm', 'A4']).optional(),
      autoBackupEnabled: z.boolean().optional(),
      backupFrequencyHours: z.number().int().min(1).max(720).optional(),
      backupRetentionDays: z.number().int().min(1).max(365).optional(),
      themeMode: z.enum(['light', 'dark']).optional(),
      currencySymbol: z.string().optional(),
      paymentMethodsConfig: z.any().optional(),
      invoiceTemplateConfig: z.any().optional(),
      emailConfig: z.any().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const existing = await prisma.shopSettings.findUniqueOrThrow({ where: { id: 'default' } });
      const data = { ...req.body };

      if (data.emailConfig && typeof data.emailConfig === 'object') {
        const prevEmail = resolveEmailConfig(existing.emailConfig);
        const incoming = data.emailConfig;
        const nextPass =
          !incoming.smtpPass || incoming.smtpPass === '••••••••'
            ? prevEmail.smtpPass
            : incoming.smtpPass;
        data.emailConfig = {
          ...prevEmail,
          ...incoming,
          smtpPass: nextPass,
        };
      }

      const updated = await prisma.shopSettings.update({
        where: { id: 'default' },
        data,
      });
      await recordAuditLog({
        userId: req.user!.id,
        action: 'UPDATE_SETTINGS',
        entityType: 'ShopSettings',
        entityId: 'default',
      });
      res.json({
        success: true,
        data: {
          ...updated,
          invoiceTemplateConfig: resolveInvoiceTemplate(updated.invoiceTemplateConfig),
          emailConfig: sanitizeEmailConfigForClient(updated.emailConfig),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/settings/test-email',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(z.object({ toEmail: z.string().email() })),
  async (req, res, next) => {
    try {
      const result = await sendTestEmail(req.body.toEmail);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/settings/logo',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  logoUpload.single('logo'),
  async (req, res, next) => {
    try {
      if (!req.file) throw new AppError('No logo file uploaded.', 400, 'NO_FILE');
      const logoUrl = `/uploads/shop/${req.file.filename}`;
      const updated = await prisma.shopSettings.update({
        where: { id: 'default' },
        data: { logoUrl },
      });
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

// Database Management & Backup/Restore
router.get('/database/health', requirePermission(PERMISSIONS.SETTINGS_VIEW), async (_req, res, next) => {
  try {
    const health = await checkDatabaseHealth();
    res.json({ success: true, data: health });
  } catch (err) {
    next(err);
  }
});

router.get('/database/backups', requirePermission(PERMISSIONS.DATABASE_BACKUP), async (_req, res, next) => {
  try {
    const backups = await prisma.backupRecord.findMany({
      include: { createdBy: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({
      success: true,
      data: backups.map((b) => ({ ...b, sizeBytes: Number(b.sizeBytes) })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/database/backup', requirePermission(PERMISSIONS.DATABASE_BACKUP), async (req, res, next) => {
  try {
    const backup = await createDatabaseBackup({
      backupType: 'MANUAL',
      notes: req.body?.notes,
      userId: req.user!.id,
    });
    res.status(201).json({ success: true, data: backup });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/database/restore',
  requirePermission(PERMISSIONS.DATABASE_RESTORE),
  validateBody(z.object({ backupIdOrPath: z.string().min(1) })),
  async (req, res, next) => {
    try {
      const result = await restoreDatabaseBackup(req.body.backupIdOrPath, req.user!.id);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
