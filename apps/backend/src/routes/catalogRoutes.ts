import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { PERMISSIONS } from '@mobileshop/shared';
import { prisma, toNumber } from '../db/prisma';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError, recordAuditLog } from '../middleware/errorHandler';
import { config } from '../config/env';
import { generateBulkStockTemplateWorkbook, importBulkStockFile } from '../services/bulkStockService';
import { exportReportToCsv, exportReportToExcel, generateBusinessReport } from '../services/reportService';

const router = Router();
router.use(authenticate);

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const dir = path.join(config.uploadDir, 'products');
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    cb(null, `prod-${Date.now()}${ext}`);
  },
});
const upload = multer({ storage: uploadStorage, limits: { fileSize: 5 * 1024 * 1024 } });
const bulkUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

// Categories
router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: true } } },
    });
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/categories',
  requirePermission(PERMISSIONS.CATEGORIES_MANAGE),
  validateBody(z.object({ name: z.string().trim().min(1), description: z.string().optional().nullable() })),
  async (req, res, next) => {
    try {
      const category = await prisma.category.create({ data: req.body });
      res.status(201).json({ success: true, data: category });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/categories/:id',
  requirePermission(PERMISSIONS.CATEGORIES_MANAGE),
  validateBody(
    z.object({
      name: z.string().trim().min(1).optional(),
      description: z.string().optional().nullable(),
      isActive: z.boolean().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const category = await prisma.category.update({ where: { id: String(req.params.id) }, data: req.body });
      res.json({ success: true, data: category });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/categories/:id', requirePermission(PERMISSIONS.CATEGORIES_MANAGE), async (req, res, next) => {
  try {
    const count = await prisma.product.count({ where: { categoryId: String(req.params.id) } });
    if (count > 0) {
      throw new AppError('Cannot delete category with assigned products. Deactivate it instead.', 400, 'CATEGORY_IN_USE');
    }
    await prisma.category.delete({ where: { id: String(req.params.id) } });
    res.json({ success: true, message: 'Category deleted.' });
  } catch (err) {
    next(err);
  }
});

// Brands & Units
router.get('/brands', async (_req, res, next) => {
  try {
    const brands = await prisma.brand.findMany({ orderBy: { name: 'asc' } });
    res.json({ success: true, data: brands });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/brands',
  requirePermission(PERMISSIONS.CATEGORIES_MANAGE),
  validateBody(z.object({ name: z.string().trim().min(1) })),
  async (req, res, next) => {
    try {
      const brand = await prisma.brand.create({ data: { name: req.body.name } });
      res.status(201).json({ success: true, data: brand });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/units', async (_req, res, next) => {
  try {
    const units = await prisma.unitOfMeasure.findMany({ orderBy: { name: 'asc' } });
    res.json({ success: true, data: units });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/units',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(z.object({ name: z.string().trim().min(1), symbol: z.string().trim().min(1) })),
  async (req, res, next) => {
    try {
      const unit = await prisma.unitOfMeasure.create({ data: req.body });
      res.status(201).json({ success: true, data: unit });
    } catch (err) {
      next(err);
    }
  }
);

// Products
const productSchema = z.object({
  name: z.string().trim().min(1),
  sku: z.string().trim().min(1),
  barcode: z.string().trim().optional().nullable(),
  brandId: z.string().optional().nullable(),
  categoryId: z.string().min(1),
  model: z.string().trim().optional().nullable(),
  description: z.string().trim().optional().nullable(),
  unitId: z.string().optional().nullable(),
  purchasePrice: z.number().min(0),
  sellingPrice: z.number().min(0),
  mrp: z.number().min(0),
  wholesalePrice: z.number().min(0).optional().nullable(),
  minSellingPrice: z.number().min(0).optional().nullable(),
  gstPercent: z.number().min(0).max(28).default(18),
  hsnCode: z.string().trim().optional().nullable(),
  stockQty: z.number().int().min(0).default(0),
  minStockThreshold: z.number().int().min(0).default(3),
  defaultSupplierId: z.string().optional().nullable(),
  warrantyDays: z.number().int().min(0).default(365),
  trackImei: z.boolean().default(false),
  hasVariations: z.boolean().default(false),
  parentProductId: z.string().optional().nullable(),
  variantAttributes: z.record(z.string()).optional().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'DISCONTINUED']).default('ACTIVE'),
});

router.get('/products', requirePermission(PERMISSIONS.PRODUCTS_VIEW), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;
    const lowStock = req.query.lowStock === 'true';

    const products = await prisma.product.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(categoryId ? { categoryId } : {}),
        ...(status ? { status: status as 'ACTIVE' | 'INACTIVE' | 'DISCONTINUED' } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { sku: { contains: q, mode: 'insensitive' } },
                { barcode: { contains: q, mode: 'insensitive' } },
                { model: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        category: true,
        brand: true,
        unit: true,
        defaultSupplier: { select: { id: true, name: true } },
        serializedDevices: {
          where: { status: 'IN_STOCK' },
          select: { id: true, imei1: true, imei2: true, serialNumber: true, color: true, storage: true, status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const filtered = lowStock ? products.filter((p) => p.stockQty <= p.minStockThreshold) : products;
    res.json({ success: true, data: filtered });
  } catch (err) {
    next(err);
  }
});

router.get('/products/bulk-template', requirePermission(PERMISSIONS.PRODUCTS_VIEW), async (_req, res, next) => {
  try {
    const buffer = await generateBulkStockTemplateWorkbook();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="MobileShop-Bulk-Stock-Template.xlsx"');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/products/bulk-upload',
  requirePermission([PERMISSIONS.PRODUCTS_CREATE, PERMISSIONS.INVENTORY_ADJUST]),
  bulkUpload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) throw new AppError('Please choose an Excel (.xlsx) or CSV (.csv) file.', 400, 'NO_FILE');
      const result = await importBulkStockFile(req.file.buffer, req.file.originalname, req.user!);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/products/export', requirePermission(PERMISSIONS.PRODUCTS_VIEW), async (req, res, next) => {
  try {
    const format = String(req.query.format || 'xlsx').toLowerCase();
    const report = await generateBusinessReport('inventory', req.user!.branchId, {});
    if (format === 'csv') {
      const csv = exportReportToCsv(report.columns, report.rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="mobileshop-stock.csv"');
      res.send(csv);
      return;
    }
    const buf = await exportReportToExcel(report.title, report.columns, report.rows);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="mobileshop-stock.xlsx"');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

router.get('/products/scan/:code', requirePermission(PERMISSIONS.PRODUCTS_VIEW), async (req, res, next) => {
  try {
    const code = String(req.params.code).trim();
    // 1. Check serialized device IMEI/serial first
    const device = await prisma.serializedDevice.findFirst({
      where: {
        branchId: req.user!.branchId,
        OR: [{ imei1: code }, { imei2: code }, { serialNumber: code }],
      },
      include: {
        product: { include: { category: true, brand: true } },
      },
    });

    if (device) {
      if (device.status !== 'IN_STOCK') {
        throw new AppError(
          `Scanned IMEI/Serial (${code}) belongs to "${device.product.name}" with status ${device.status} and cannot be sold.`,
          409,
          'DEVICE_NOT_AVAILABLE'
        );
      }
      res.json({ success: true, data: { type: 'SERIALIZED_DEVICE', product: device.product, device } });
      return;
    }

    // 2. Check product barcode or SKU
    const product = await prisma.product.findFirst({
      where: {
        branchId: req.user!.branchId,
        status: 'ACTIVE',
        OR: [{ barcode: code }, { sku: code }],
      },
      include: {
        category: true,
        brand: true,
        serializedDevices: { where: { status: 'IN_STOCK' } },
      },
    });

    if (!product) {
      throw new AppError(`No product or IMEI matching "${code}" found.`, 404, 'SCAN_NOT_FOUND');
    }

    res.json({ success: true, data: { type: 'PRODUCT', product, device: null } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/products/scan-batch',
  requirePermission(PERMISSIONS.PRODUCTS_VIEW),
  validateBody(z.object({ codes: z.array(z.string().min(1)).min(1).max(200) })),
  async (req, res, next) => {
    try {
      const branchId = req.user!.branchId;
      const codes = Array.from(new Set((req.body.codes as string[]).map((c) => c.trim()).filter(Boolean)));

      const [devices, products] = await Promise.all([
        prisma.serializedDevice.findMany({
          where: {
            branchId,
            OR: [{ imei1: { in: codes } }, { imei2: { in: codes } }, { serialNumber: { in: codes } }],
          },
          include: {
            product: { include: { category: true, brand: true } },
          },
        }),
        prisma.product.findMany({
          where: {
            branchId,
            status: 'ACTIVE',
            OR: [{ barcode: { in: codes } }, { sku: { in: codes } }],
          },
          include: {
            category: true,
            brand: true,
            serializedDevices: { where: { status: 'IN_STOCK' } },
          },
        }),
      ]);

      const results = (req.body.codes as string[]).map((raw) => {
        const code = raw.trim();
        const device = devices.find((d) => d.imei1 === code || d.imei2 === code || d.serialNumber === code);
        if (device) {
          if (device.status !== 'IN_STOCK') {
            return {
              code,
              found: false,
              error: `IMEI/Serial ${code} (${device.product.name}) has status ${device.status}`,
            };
          }
          return { code, found: true, type: 'SERIALIZED_DEVICE' as const, product: device.product, device };
        }
        const product = products.find((p) => p.barcode === code || p.sku === code);
        if (product) {
          return { code, found: true, type: 'PRODUCT' as const, product, device: null };
        }
        return { code, found: false, error: `No product or IMEI matching "${code}"` };
      });

      res.json({ success: true, data: results });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/products',
  requirePermission(PERMISSIONS.PRODUCTS_CREATE),
  validateBody(productSchema),
  async (req, res, next) => {
    try {
      const data = req.body;
      const product = await prisma.$transaction(async (tx) => {
        const created = await tx.product.create({
          data: {
            ...data,
            barcode: data.barcode || null,
            brandId: data.brandId || null,
            unitId: data.unitId || null,
            defaultSupplierId: data.defaultSupplierId || null,
            parentProductId: data.parentProductId || null,
            variantAttributes: data.variantAttributes || undefined,
            branchId: req.user!.branchId,
          },
          include: { category: true, brand: true, unit: true },
        });

        if (created.stockQty > 0 && !created.trackImei) {
          await tx.stockMovement.create({
            data: {
              productId: created.id,
              branchId: created.branchId,
              movementType: 'OPENING_STOCK',
              quantityChange: created.stockQty,
              stockBefore: 0,
              stockAfter: created.stockQty,
              unitCost: created.purchasePrice,
              referenceType: 'OPENING_STOCK',
              referenceId: created.id,
              notes: 'Initial opening stock on product creation',
              createdById: req.user!.id,
            },
          });
        }
        return created;
      });

      await recordAuditLog({
        userId: req.user!.id,
        action: 'CREATE_PRODUCT',
        entityType: 'Product',
        entityId: product.id,
        details: { sku: product.sku, name: product.name },
      });

      res.status(201).json({ success: true, data: product });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/products/:id',
  requirePermission(PERMISSIONS.PRODUCTS_EDIT),
  validateBody(productSchema.partial()),
  async (req, res, next) => {
    try {
      const existing = await prisma.product.findUnique({ where: { id: String(req.params.id) } });
      if (!existing) throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');

      const priceChanged =
        (req.body.purchasePrice !== undefined && req.body.purchasePrice !== toNumber(existing.purchasePrice)) ||
        (req.body.sellingPrice !== undefined && req.body.sellingPrice !== toNumber(existing.sellingPrice)) ||
        (req.body.mrp !== undefined && req.body.mrp !== toNumber(existing.mrp));

      const updated = await prisma.$transaction(async (tx) => {
        if (priceChanged) {
          await tx.priceHistory.create({
            data: {
              productId: existing.id,
              oldPurchasePrice: existing.purchasePrice,
              newPurchasePrice: req.body.purchasePrice ?? existing.purchasePrice,
              oldSellingPrice: existing.sellingPrice,
              newSellingPrice: req.body.sellingPrice ?? existing.sellingPrice,
              oldMrp: existing.mrp,
              newMrp: req.body.mrp ?? existing.mrp,
              reason: 'Manual price update',
              changedById: req.user!.id,
            },
          });
        }

        const { stockQty: _ignoredStock, ...rest } = req.body;
        return tx.product.update({
          where: { id: existing.id },
          data: rest,
          include: { category: true, brand: true, unit: true },
        });
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/products/bulk-price',
  requirePermission(PERMISSIONS.PRODUCTS_PRICE_UPDATE),
  validateBody(
    z.object({
      updates: z.array(
        z.object({
          productId: z.string(),
          purchasePrice: z.number().min(0).optional(),
          sellingPrice: z.number().min(0).optional(),
          mrp: z.number().min(0).optional(),
        })
      ),
      reason: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const results = await prisma.$transaction(async (tx) => {
        const updatedList = [];
        for (const item of req.body.updates) {
          const prod = await tx.product.findUnique({ where: { id: item.productId } });
          if (!prod) continue;
          await tx.priceHistory.create({
            data: {
              productId: prod.id,
              oldPurchasePrice: prod.purchasePrice,
              newPurchasePrice: item.purchasePrice ?? prod.purchasePrice,
              oldSellingPrice: prod.sellingPrice,
              newSellingPrice: item.sellingPrice ?? prod.sellingPrice,
              oldMrp: prod.mrp,
              newMrp: item.mrp ?? prod.mrp,
              reason: req.body.reason || 'Bulk price update',
              changedById: req.user!.id,
            },
          });
          const u = await tx.product.update({
            where: { id: prod.id },
            data: {
              purchasePrice: item.purchasePrice ?? prod.purchasePrice,
              sellingPrice: item.sellingPrice ?? prod.sellingPrice,
              mrp: item.mrp ?? prod.mrp,
            },
          });
          updatedList.push(u);
        }
        return updatedList;
      });
      res.json({ success: true, data: results });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/products/:id/price-history', requirePermission(PERMISSIONS.PRODUCTS_VIEW), async (req, res, next) => {
  try {
    const history = await prisma.priceHistory.findMany({
      where: { productId: String(req.params.id) },
      orderBy: { createdAt: 'desc' },
      include: { changedBy: { select: { fullName: true } } },
    });
    res.json({ success: true, data: history });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/products/:id/image',
  requirePermission(PERMISSIONS.PRODUCTS_EDIT),
  upload.single('image'),
  async (req, res, next) => {
    try {
      if (!req.file) throw new AppError('No image file uploaded.', 400, 'NO_FILE');
      const imageUrl = `/uploads/products/${req.file.filename}`;
      const product = await prisma.product.update({
        where: { id: String(req.params.id) },
        data: { imageUrl },
      });
      res.json({ success: true, data: product });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/products/:id/image',
  requirePermission(PERMISSIONS.PRODUCTS_EDIT),
  async (req, res, next) => {
    try {
      const product = await prisma.product.update({
        where: { id: String(req.params.id) },
        data: { imageUrl: null },
      });
      res.json({ success: true, data: product });
    } catch (err) {
      next(err);
    }
  }
);

async function deleteOrArchiveProducts(targetIds: string[], branchId: string, userId: string) {
  let deletedCount = 0;
  let archivedCount = 0;

  for (const productId of targetIds) {
    const product = await prisma.product.findFirst({ where: { id: productId, branchId } });
    if (!product) continue;

    const [invRefs, purRefs, repRefs] = await Promise.all([
      prisma.invoiceItem.count({ where: { productId } }),
      prisma.purchaseItem.count({ where: { productId } }),
      prisma.repairPart.count({ where: { productId } }),
    ]);

    if (invRefs + purRefs + repRefs > 0) {
      await prisma.product.update({
        where: { id: productId },
        data: { status: 'DISCONTINUED' },
      });
      archivedCount += 1;
    } else {
      await prisma.$transaction(async (tx) => {
        await tx.stockMovement.deleteMany({ where: { productId } });
        await tx.priceHistory.deleteMany({ where: { productId } });
        await tx.serializedDevice.deleteMany({ where: { productId } });
        await tx.product.delete({ where: { id: productId } });
      });
      deletedCount += 1;
    }
  }

  if (deletedCount + archivedCount > 0) {
    await recordAuditLog({
      userId,
      action: 'DELETE_PRODUCTS',
      entityType: 'Product',
      details: { deletedCount, archivedCount },
    });
  }

  return { deletedCount, archivedCount };
}

router.delete('/products/:id', requirePermission(PERMISSIONS.PRODUCTS_EDIT), async (req, res, next) => {
  try {
    const resData = await deleteOrArchiveProducts([String(req.params.id)], req.user!.branchId, req.user!.id);
    if (resData.deletedCount + resData.archivedCount === 0) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }
    res.json({
      success: true,
      data: resData,
      message: resData.deletedCount > 0 ? 'Product deleted.' : 'Product archived (used in past bills/purchases).',
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/products/bulk-delete',
  requirePermission(PERMISSIONS.PRODUCTS_EDIT),
  validateBody(
    z.object({
      ids: z.array(z.string()).optional(),
      deleteAll: z.boolean().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      let targetIds = req.body.ids || [];
      if (req.body.deleteAll) {
        const all = await prisma.product.findMany({
          where: { branchId: req.user!.branchId },
          select: { id: true },
        });
        targetIds = all.map((p) => p.id);
      }
      if (targetIds.length === 0) {
        throw new AppError('Select at least one product to remove.', 400, 'NO_SELECTION');
      }
      const resData = await deleteOrArchiveProducts(targetIds, req.user!.branchId, req.user!.id);
      res.json({
        success: true,
        data: resData,
        message: `Removed ${resData.deletedCount} product(s)${resData.archivedCount > 0 ? ` and archived ${resData.archivedCount} used in bills` : ''}.`,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Serialized Devices (IMEI / Serial tracking)
router.get('/devices', requirePermission(PERMISSIONS.INVENTORY_VIEW), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const status = req.query.status ? String(req.query.status) : undefined;
    const productId = req.query.productId ? String(req.query.productId) : undefined;

    const devices = await prisma.serializedDevice.findMany({
      where: {
        branchId: req.user!.branchId,
        ...(status ? { status: status as 'IN_STOCK' | 'SOLD' | 'RETURNED' | 'DEFECTIVE' | 'IN_REPAIR' } : {}),
        ...(productId ? { productId } : {}),
        ...(q
          ? {
              OR: [
                { imei1: { contains: q, mode: 'insensitive' } },
                { imei2: { contains: q, mode: 'insensitive' } },
                { serialNumber: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        product: { select: { id: true, name: true, sku: true } },
        customer: { select: { id: true, name: true, mobile: true } },
        saleInvoice: { select: { id: true, invoiceNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: devices });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/devices',
  requirePermission(PERMISSIONS.INVENTORY_IMEI_MANAGE),
  validateBody(
    z.object({
      productId: z.string().min(1),
      imei1: z.string().trim().optional().nullable(),
      imei2: z.string().trim().optional().nullable(),
      serialNumber: z.string().trim().optional().nullable(),
      modelNumber: z.string().trim().optional().nullable(),
      color: z.string().trim().optional().nullable(),
      storage: z.string().trim().optional().nullable(),
      notes: z.string().trim().optional().nullable(),
    })
  ),
  async (req, res, next) => {
    try {
      if (!req.body.imei1 && !req.body.serialNumber) {
        throw new AppError('Either IMEI1 or Serial Number is required.', 400, 'IMEI_OR_SERIAL_REQUIRED');
      }

      const device = await prisma.$transaction(async (tx) => {
        const product = await tx.product.findUnique({ where: { id: req.body.productId } });
        if (!product) throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');

        const created = await tx.serializedDevice.create({
          data: {
            productId: product.id,
            imei1: req.body.imei1 || null,
            imei2: req.body.imei2 || null,
            serialNumber: req.body.serialNumber || null,
            modelNumber: req.body.modelNumber || product.model,
            color: req.body.color || null,
            storage: req.body.storage || null,
            purchasePrice: product.purchasePrice,
            sellingPrice: product.sellingPrice,
            warrantyDays: product.warrantyDays,
            status: 'IN_STOCK',
            branchId: req.user!.branchId,
            notes: req.body.notes || null,
          },
        });

        const stockBefore = product.stockQty;
        await tx.product.update({
          where: { id: product.id },
          data: { stockQty: stockBefore + 1, trackImei: true },
        });
        await tx.stockMovement.create({
          data: {
            productId: product.id,
            branchId: req.user!.branchId,
            movementType: 'ADJUSTMENT_IN',
            quantityChange: 1,
            stockBefore,
            stockAfter: stockBefore + 1,
            unitCost: product.purchasePrice,
            referenceType: 'IMEI_REGISTER',
            referenceId: created.id,
            serializedDeviceId: created.id,
            notes: `Added serialized device ${created.imei1 || created.serialNumber}`,
            createdById: req.user!.id,
          },
        });

        return created;
      });

      res.status(201).json({ success: true, data: device });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/devices/bulk',
  requirePermission(PERMISSIONS.INVENTORY_IMEI_MANAGE),
  validateBody(
    z.object({
      productId: z.string().min(1),
      imeis: z.array(z.string().trim().min(1)).min(1),
      color: z.string().trim().optional().nullable(),
      storage: z.string().trim().optional().nullable(),
      modelNumber: z.string().trim().optional().nullable(),
      notes: z.string().trim().optional().nullable(),
    })
  ),
  async (req, res, next) => {
    try {
      const rawImeis: string[] = Array.isArray(req.body.imeis) ? req.body.imeis : [];
      const uniqueImeis: string[] = Array.from(
        new Set(rawImeis.map((s) => String(s).trim()).filter(Boolean))
      );
      if (uniqueImeis.length === 0) {
        throw new AppError('Provide at least one valid IMEI or Serial Number.', 400, 'EMPTY_IMEIS');
      }

      const result = await prisma.$transaction(async (tx) => {
        const product = await tx.product.findUnique({ where: { id: req.body.productId } });
        if (!product) throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');

        const existing = await tx.serializedDevice.findMany({
          where: {
            OR: [{ imei1: { in: uniqueImeis } }, { serialNumber: { in: uniqueImeis } }],
          },
          select: { imei1: true, serialNumber: true },
        });
        const existingSet = new Set(
          existing.flatMap((d) => [d.imei1, d.serialNumber].filter(Boolean) as string[])
        );

        const toCreate = uniqueImeis.filter((i) => !existingSet.has(i));
        const skipped = uniqueImeis.filter((i) => existingSet.has(i));

        if (toCreate.length === 0) {
          throw new AppError('All provided IMEIs already exist in the database.', 409, 'ALL_IMEIS_DUPLICATE');
        }

        let currentStock = product.stockQty;
        const createdDevices = [];
        for (const code of toCreate) {
          const created = await tx.serializedDevice.create({
            data: {
              productId: product.id,
              imei1: code,
              modelNumber: req.body.modelNumber || product.model,
              color: req.body.color || null,
              storage: req.body.storage || null,
              purchasePrice: product.purchasePrice,
              sellingPrice: product.sellingPrice,
              warrantyDays: product.warrantyDays,
              status: 'IN_STOCK',
              branchId: req.user!.branchId,
              notes: req.body.notes || 'Bulk IMEI add',
            },
          });
          createdDevices.push(created);

          await tx.stockMovement.create({
            data: {
              productId: product.id,
              branchId: req.user!.branchId,
              movementType: 'ADJUSTMENT_IN',
              quantityChange: 1,
              stockBefore: currentStock,
              stockAfter: currentStock + 1,
              unitCost: product.purchasePrice,
              referenceType: 'IMEI_BULK_ADD',
              referenceId: created.id,
              serializedDeviceId: created.id,
              notes: `Bulk added IMEI ${code}`,
              createdById: req.user!.id,
            },
          });
          currentStock += 1;
        }

        await tx.product.update({
          where: { id: product.id },
          data: { stockQty: currentStock, trackImei: true },
        });

        return { addedCount: createdDevices.length, skippedDuplicates: skipped, devices: createdDevices };
      });

      await recordAuditLog({
        userId: req.user!.id,
        action: 'BULK_ADD_IMEI',
        entityType: 'Product',
        entityId: req.body.productId,
        details: { addedCount: result.addedCount, skippedCount: result.skippedDuplicates.length },
      });

      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/devices/bulk-remove',
  requirePermission(PERMISSIONS.INVENTORY_IMEI_MANAGE),
  validateBody(
    z.object({
      deviceIds: z.array(z.string().min(1)).min(1),
      reason: z.string().trim().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const result = await prisma.$transaction(async (tx) => {
        const devices = await tx.serializedDevice.findMany({
          where: { id: { in: req.body.deviceIds }, branchId: req.user!.branchId },
          include: { product: true },
        });

        const sold = devices.filter((d) => d.status === 'SOLD');
        if (sold.length > 0) {
          throw new AppError(
            `Cannot remove ${sold.length} device(s) already marked SOLD (${sold[0].imei1 || sold[0].serialNumber}).`,
            409,
            'CANNOT_REMOVE_SOLD_DEVICE'
          );
        }

        let removedCount = 0;
        const stockDeltas = new Map<string, number>();

        for (const dev of devices) {
          if (dev.status === 'IN_STOCK') {
            stockDeltas.set(dev.productId, (stockDeltas.get(dev.productId) || 0) + 1);
          }
          await tx.serializedDevice.delete({ where: { id: dev.id } });
          removedCount++;
        }

        for (const [productId, qtyRemoved] of stockDeltas.entries()) {
          const prod = await tx.product.findUniqueOrThrow({ where: { id: productId } });
          const nextQty = Math.max(0, prod.stockQty - qtyRemoved);
          await tx.product.update({ where: { id: productId }, data: { stockQty: nextQty } });
          await tx.stockMovement.create({
            data: {
              productId,
              branchId: req.user!.branchId,
              movementType: 'ADJUSTMENT_OUT',
              quantityChange: -qtyRemoved,
              stockBefore: prod.stockQty,
              stockAfter: nextQty,
              unitCost: prod.purchasePrice,
              referenceType: 'IMEI_BULK_REMOVE',
              notes: req.body.reason || `Bulk removed ${qtyRemoved} IMEI(s)`,
              createdById: req.user!.id,
            },
          });
        }

        return { removedCount };
      });

      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/devices/:id/status',
  requirePermission(PERMISSIONS.INVENTORY_IMEI_MANAGE),
  validateBody(z.object({ status: z.enum(['IN_STOCK', 'DEFECTIVE', 'RETURNED']) })),
  async (req, res, next) => {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const dev = await tx.serializedDevice.findUnique({
          where: { id: String(req.params.id) },
          include: { product: true },
        });
        if (!dev) throw new AppError('Device not found.', 404, 'DEVICE_NOT_FOUND');
        if (dev.status === 'SOLD') {
          throw new AppError('Sold device status cannot be changed directly; process a sales return instead.', 409, 'DEVICE_SOLD');
        }

        const wasInStock = dev.status === 'IN_STOCK';
        const willBeInStock = req.body.status === 'IN_STOCK';
        if (wasInStock !== willBeInStock) {
          const delta = willBeInStock ? 1 : -1;
          const nextQty = Math.max(0, dev.product.stockQty + delta);
          await tx.product.update({ where: { id: dev.productId }, data: { stockQty: nextQty } });
          await tx.stockMovement.create({
            data: {
              productId: dev.productId,
              branchId: dev.branchId,
              movementType: delta > 0 ? 'ADJUSTMENT_IN' : 'DAMAGE_OUT',
              quantityChange: delta,
              stockBefore: dev.product.stockQty,
              stockAfter: nextQty,
              unitCost: dev.product.purchasePrice,
              referenceType: 'IMEI_STATUS_CHANGE',
              serializedDeviceId: dev.id,
              notes: `IMEI ${dev.imei1 || dev.serialNumber} marked ${req.body.status}`,
              createdById: req.user!.id,
            },
          });
        }

        return tx.serializedDevice.update({
          where: { id: dev.id },
          data: { status: req.body.status },
        });
      });
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
