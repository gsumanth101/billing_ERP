import ExcelJS from 'exceljs';
import { Readable } from 'stream';
import { prisma, toNumber } from '../db/prisma';
import { AuthUser } from '../middleware/auth';
import { AppError, recordAuditLog } from '../middleware/errorHandler';
import { recordStockMovement } from './stockService';

export async function generateBulkStockTemplateWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Stock Upload');

  const headers = [
    'SKU',
    'Name',
    'Category',
    'Brand',
    'Barcode',
    'PurchasePrice',
    'SellingPrice',
    'MRP',
    'GSTPercent',
    'HSNCode',
    'StockQty',
    'MinStockThreshold',
    'TrackIMEI',
    'IMEIs',
  ];

  const headerRow = sheet.addRow(headers);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };

  sheet.addRow([
    'IPH16-128-BLK',
    'Apple iPhone 16 128GB Black',
    'Smartphones',
    'Apple',
    '890100000101',
    68500,
    74900,
    79900,
    18,
    '85171300',
    2,
    2,
    'YES',
    '356938035643901,356938035643902',
  ]);
  sheet.addRow([
    'ANK-30W-USB',
    'Anker 30W USB-C Charger',
    'Chargers & Cables',
    'Anker',
    '890100000209',
    950,
    1499,
    1999,
    18,
    '85044090',
    15,
    5,
    'NO',
    '',
  ]);

  sheet.columns.forEach((col, i) => {
    col.width = i === 1 || i === 13 ? 32 : 16;
  });

  const guide = wb.addWorksheet('Instructions');
  guide.addRow(['Column', 'Required', 'Description']);
  guide.getRow(1).font = { bold: true };
  guide.addRow(['SKU', 'Yes', 'Unique product SKU. If SKU already exists, stock & prices are updated.']);
  guide.addRow(['Name', 'Yes (for new SKU)', 'Full product display name.']);
  guide.addRow(['Category', 'Yes (for new SKU)', 'Category name (auto-created if missing).']);
  guide.addRow(['Brand', 'No', 'Brand name (auto-created if missing).']);
  guide.addRow(['Barcode', 'No', 'Barcode number for scanner lookup.']);
  guide.addRow(['PurchasePrice', 'Yes', 'Unit cost price.']);
  guide.addRow(['SellingPrice', 'Yes', 'Retail selling price.']);
  guide.addRow(['MRP', 'No', 'Maximum Retail Price (defaults to SellingPrice).']);
  guide.addRow(['GSTPercent', 'No', 'GST slab e.g. 0, 5, 12, 18, 28 (defaults to 18).']);
  guide.addRow(['HSNCode', 'No', 'HSN/SAC code e.g. 85171300.']);
  guide.addRow(['StockQty', 'Yes', 'Units to add into stock (for TrackIMEI=YES, matches IMEI count if IMEIs given).']);
  guide.addRow(['MinStockThreshold', 'No', 'Low-stock alert threshold (default 3).']);
  guide.addRow(['TrackIMEI', 'No', 'YES or NO (default NO).']);
  guide.addRow(['IMEIs', 'When TrackIMEI=YES', 'Comma-separated IMEI/Serial numbers to register into IN_STOCK.']);
  guide.columns.forEach((c) => {
    c.width = 45;
  });

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export async function importBulkStockFile(
  fileBuffer: Buffer,
  fileName: string,
  user: AuthUser
) {
  const wb = new ExcelJS.Workbook();
  const isCsv = fileName.toLowerCase().endsWith('.csv');

  if (isCsv) {
    const stream = Readable.from(fileBuffer.toString('utf-8'));
    await wb.csv.read(stream);
  } else {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await wb.xlsx.load(fileBuffer as any);
  }

  const sheet = wb.worksheets[0];
  if (!sheet || sheet.rowCount < 2) {
    throw new AppError('Uploaded file has no data rows.', 400, 'EMPTY_UPLOAD');
  }

  const headerValues: string[] = [];
  sheet.getRow(1).eachCell((cell, colNum) => {
    headerValues[colNum] = String(cell.value ?? '').trim().toLowerCase();
  });

  const colIndex = (names: string[]): number => {
    for (const n of names) {
      const idx = headerValues.findIndex((h) => h === n.toLowerCase());
      if (idx > 0) return idx;
    }
    return -1;
  };

  const skuCol = colIndex(['sku', 'product code', 'code']);
  const nameCol = colIndex(['name', 'product name', 'product']);
  const catCol = colIndex(['category']);
  const brandCol = colIndex(['brand']);
  const barcodeCol = colIndex(['barcode']);
  const costCol = colIndex(['purchaseprice', 'purchase price', 'cost']);
  const sellCol = colIndex(['sellingprice', 'selling price', 'price']);
  const mrpCol = colIndex(['mrp']);
  const gstCol = colIndex(['gstpercent', 'gst', 'gst %']);
  const hsnCol = colIndex(['hsncode', 'hsn', 'hsn code']);
  const qtyCol = colIndex(['stockqty', 'qty', 'quantity', 'stock']);
  const minCol = colIndex(['minstockthreshold', 'minstock', 'min threshold']);
  const trackCol = colIndex(['trackimei', 'track imei', 'imei tracked']);
  const imeisCol = colIndex(['imeis', 'imei']);

  if (skuCol === -1) {
    throw new AppError('Missing required "SKU" column in uploaded sheet.', 400, 'MISSING_SKU_COLUMN');
  }

  let createdCount = 0;
  let updatedCount = 0;
  let stockUnitsAdded = 0;
  let imeisAdded = 0;
  const errors: Array<{ row: number; sku: string; message: string }> = [];

  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const getStr = (idx: number) => (idx > 0 ? String(row.getCell(idx).value ?? '').trim() : '');
    const getNum = (idx: number, def = 0) => {
      if (idx <= 0) return def;
      const raw = row.getCell(idx).value;
      const num = Number(raw);
      return Number.isFinite(num) ? num : def;
    };

    const sku = getStr(skuCol);
    if (!sku) continue;

    try {
      await prisma.$transaction(async (tx) => {
        const existing = await tx.product.findUnique({ where: { sku } });

        const rawImeis = getStr(imeisCol)
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);

        const trackImei =
          ['yes', 'true', '1'].includes(getStr(trackCol).toLowerCase()) ||
          rawImeis.length > 0 ||
          Boolean(existing?.trackImei);

        const qtyToAdd = Math.max(0, Math.round(getNum(qtyCol, rawImeis.length)));

        if (trackImei && rawImeis.length > 0 && qtyToAdd > 0 && rawImeis.length !== qtyToAdd) {
          throw new Error(`IMEI count (${rawImeis.length}) does not match StockQty (${qtyToAdd}).`);
        }

        const purchasePrice = getNum(costCol, existing ? toNumber(existing.purchasePrice) : 0);
        const sellingPrice = getNum(sellCol, existing ? toNumber(existing.sellingPrice) : 0);
        const mrp = getNum(mrpCol, sellingPrice);
        const gstPercent = getNum(gstCol, existing ? toNumber(existing.gstPercent) : 18);
        const hsnCode = getStr(hsnCol) || existing?.hsnCode || null;
        const barcode = getStr(barcodeCol) || existing?.barcode || null;
        const minStockThreshold = Math.max(0, Math.round(getNum(minCol, existing?.minStockThreshold ?? 3)));

        let product = existing;

        if (!product) {
          const name = getStr(nameCol);
          if (!name) throw new Error('Product Name is required for new SKU.');
          const catName = getStr(catCol) || 'Accessories';
          const cat = await tx.category.upsert({
            where: { name: catName },
            update: {},
            create: { name: catName },
          });

          const brandName = getStr(brandCol);
          const brand = brandName
            ? await tx.brand.upsert({ where: { name: brandName }, update: {}, create: { name: brandName } })
            : null;

          product = await tx.product.create({
            data: {
              name,
              sku,
              barcode,
              categoryId: cat.id,
              brandId: brand?.id || null,
              purchasePrice,
              sellingPrice,
              mrp,
              gstPercent,
              hsnCode,
              stockQty: 0,
              minStockThreshold,
              trackImei,
              branchId: user.branchId,
            },
          });
          createdCount++;
        } else {
          product = await tx.product.update({
            where: { id: product.id },
            data: {
              ...(costCol > 0 && purchasePrice > 0 ? { purchasePrice } : {}),
              ...(sellCol > 0 && sellingPrice > 0 ? { sellingPrice } : {}),
              ...(mrpCol > 0 && mrp > 0 ? { mrp } : {}),
              ...(hsnCode ? { hsnCode } : {}),
              ...(barcode ? { barcode } : {}),
            },
          });
          updatedCount++;
        }

        if (trackImei && rawImeis.length > 0) {
          for (const imei of rawImeis) {
            const dev = await tx.serializedDevice.create({
              data: {
                productId: product.id,
                imei1: imei,
                purchasePrice: toNumber(product.purchasePrice),
                sellingPrice: toNumber(product.sellingPrice),
                warrantyDays: product.warrantyDays,
                status: 'IN_STOCK',
                branchId: user.branchId,
                notes: `Bulk upload (${fileName})`,
              },
            });
            await recordStockMovement(tx, {
              productId: product.id,
              branchId: user.branchId,
              movementType: 'ADJUSTMENT_IN',
              quantityChange: 1,
              unitCost: toNumber(product.purchasePrice),
              referenceType: 'BULK_UPLOAD',
              serializedDeviceId: dev.id,
              notes: `Bulk stock upload (${fileName})`,
              userId: user.id,
            });
            imeisAdded++;
            stockUnitsAdded++;
          }
        } else if (qtyToAdd > 0) {
          await recordStockMovement(tx, {
            productId: product.id,
            branchId: user.branchId,
            movementType: 'ADJUSTMENT_IN',
            quantityChange: qtyToAdd,
            unitCost: toNumber(product.purchasePrice),
            referenceType: 'BULK_UPLOAD',
            notes: `Bulk stock upload (${fileName})`,
            userId: user.id,
          });
          stockUnitsAdded += qtyToAdd;
        }
      });
    } catch (err: unknown) {
      errors.push({
        row: r,
        sku,
        message: err instanceof Error ? err.message : 'Row failed to import',
      });
    }
  }

  await recordAuditLog({
    userId: user.id,
    action: 'BULK_STOCK_UPLOAD',
    entityType: 'Product',
    details: { fileName, createdCount, updatedCount, stockUnitsAdded, imeisAdded, errorCount: errors.length },
  });

  return { createdCount, updatedCount, stockUnitsAdded, imeisAdded, errors };
}
