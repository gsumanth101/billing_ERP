import bcrypt from 'bcryptjs';
import { prisma } from '../src/db/prisma';
import { ensureBaseSystemRecords } from '../src/db/bootstrap';

async function main() {
  const { branchId } = await ensureBaseSystemRecords();

  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'ADMIN' } });
  const managerRole = await prisma.role.findUniqueOrThrow({ where: { name: 'MANAGER' } });
  const cashierRole = await prisma.role.findUniqueOrThrow({ where: { name: 'CASHIER' } });
  const techRole = await prisma.role.findUniqueOrThrow({ where: { name: 'TECHNICIAN' } });

  const usersCount = await prisma.user.count();
  if (usersCount === 0) {
    const adminPass = await bcrypt.hash('admin123', 10);
    const staffPass = await bcrypt.hash('staff123', 10);

    await prisma.user.createMany({
      data: [
        {
          username: 'admin',
          fullName: 'Store Administrator',
          email: 'admin@mobileshop.local',
          passwordHash: adminPass,
          roleId: adminRole.id,
          branchId,
        },
        {
          username: 'manager',
          fullName: 'Store Manager',
          passwordHash: staffPass,
          roleId: managerRole.id,
          branchId,
        },
        {
          username: 'cashier',
          fullName: 'Counter Cashier',
          passwordHash: staffPass,
          roleId: cashierRole.id,
          branchId,
        },
        {
          username: 'tech1',
          fullName: 'Senior Technician',
          passwordHash: staffPass,
          roleId: techRole.id,
          branchId,
        },
      ],
    });
  }

  await prisma.shopSettings.update({
    where: { id: 'default' },
    data: { isSetupCompleted: true },
  });

  // Seed sample brands & catalog only if product table is empty
  const productCount = await prisma.product.count();
  if (productCount === 0) {
    const brands = ['Apple', 'Samsung', 'OnePlus', 'Xiaomi', 'Anker', 'Spigen'];
    for (const name of brands) {
      await prisma.brand.upsert({ where: { name }, update: {}, create: { name } });
    }

    const smartphonesCat = await prisma.category.findUniqueOrThrow({ where: { name: 'Smartphones' } });
    const chargersCat = await prisma.category.findUniqueOrThrow({ where: { name: 'Chargers & Cables' } });
    const spareCat = await prisma.category.findUniqueOrThrow({ where: { name: 'Spare Parts' } });
    const casesCat = await prisma.category.findUniqueOrThrow({ where: { name: 'Cases & Covers' } });

    const appleBrand = await prisma.brand.findUniqueOrThrow({ where: { name: 'Apple' } });
    const samsungBrand = await prisma.brand.findUniqueOrThrow({ where: { name: 'Samsung' } });
    const ankerBrand = await prisma.brand.findUniqueOrThrow({ where: { name: 'Anker' } });
    const spigenBrand = await prisma.brand.findUniqueOrThrow({ where: { name: 'Spigen' } });
    const pcsUnit = await prisma.unitOfMeasure.findUniqueOrThrow({ where: { name: 'Piece' } });

    const supplier = await prisma.supplier.create({
      data: {
        name: 'Metro Telecom Distributors',
        contactPerson: 'Rajesh Sharma',
        mobile: '9845012345',
        email: 'orders@metrotelecom.example',
        address: 'SP Road, Bengaluru',
        state: 'Karnataka',
        gstin: '29AABCM1234F1Z5',
        paymentTerms: 'Net 15 Days',
        branchId,
      },
    });

    const iphone = await prisma.product.create({
      data: {
        name: 'Apple iPhone 16 128GB Black',
        sku: 'IPH16-128-BLK',
        barcode: '890100000101',
        brandId: appleBrand.id,
        categoryId: smartphonesCat.id,
        model: 'iPhone 16',
        unitId: pcsUnit.id,
        purchasePrice: 68500,
        sellingPrice: 74900,
        mrp: 79900,
        wholesalePrice: 72500,
        minSellingPrice: 71000,
        gstPercent: 18,
        hsnCode: '85171300',
        stockQty: 2,
        minStockThreshold: 2,
        defaultSupplierId: supplier.id,
        warrantyDays: 365,
        trackImei: true,
        variantAttributes: { storage: '128GB', color: 'Black' },
        branchId,
      },
    });

    await prisma.serializedDevice.createMany({
      data: [
        {
          productId: iphone.id,
          imei1: '356938035643801',
          imei2: '356938035643802',
          serialNumber: 'C8Q16BLK0001',
          modelNumber: 'A3287',
          color: 'Black',
          storage: '128GB',
          purchasePrice: 68500,
          sellingPrice: 74900,
          warrantyDays: 365,
          status: 'IN_STOCK',
          branchId,
        },
        {
          productId: iphone.id,
          imei1: '356938035643811',
          imei2: '356938035643812',
          serialNumber: 'C8Q16BLK0002',
          modelNumber: 'A3287',
          color: 'Black',
          storage: '128GB',
          purchasePrice: 68500,
          sellingPrice: 74900,
          warrantyDays: 365,
          status: 'IN_STOCK',
          branchId,
        },
      ],
    });

    const samsung = await prisma.product.create({
      data: {
        name: 'Samsung Galaxy S24 256GB Onyx Gray',
        sku: 'SGS24-256-GRY',
        barcode: '890100000102',
        brandId: samsungBrand.id,
        categoryId: smartphonesCat.id,
        model: 'Galaxy S24',
        unitId: pcsUnit.id,
        purchasePrice: 62000,
        sellingPrice: 69999,
        mrp: 74999,
        wholesalePrice: 67500,
        minSellingPrice: 66000,
        gstPercent: 18,
        hsnCode: '85171300',
        stockQty: 1,
        minStockThreshold: 2,
        defaultSupplierId: supplier.id,
        warrantyDays: 365,
        trackImei: true,
        variantAttributes: { storage: '256GB', color: 'Onyx Gray' },
        branchId,
      },
    });

    await prisma.serializedDevice.create({
      data: {
        productId: samsung.id,
        imei1: '352910098765431',
        serialNumber: 'RF8X24GRY01',
        modelNumber: 'SM-S921B',
        color: 'Onyx Gray',
        storage: '256GB',
        purchasePrice: 62000,
        sellingPrice: 69999,
        warrantyDays: 365,
        status: 'IN_STOCK',
        branchId,
      },
    });

    await prisma.product.createMany({
      data: [
        {
          name: 'Anker 30W USB-C GaN Fast Charger',
          sku: 'ANK-30W-GAN',
          barcode: '890100000201',
          brandId: ankerBrand.id,
          categoryId: chargersCat.id,
          model: 'PowerPort Nano 30W',
          unitId: pcsUnit.id,
          purchasePrice: 950,
          sellingPrice: 1499,
          mrp: 1999,
          wholesalePrice: 1250,
          minSellingPrice: 1150,
          gstPercent: 18,
          hsnCode: '85044090',
          stockQty: 18,
          minStockThreshold: 5,
          defaultSupplierId: supplier.id,
          warrantyDays: 540,
          trackImei: false,
          branchId,
        },
        {
          name: 'Spigen Ultra Hybrid MagFit iPhone 16 Case',
          sku: 'SPG-UH-IP16',
          barcode: '890100000301',
          brandId: spigenBrand.id,
          categoryId: casesCat.id,
          model: 'Ultra Hybrid',
          unitId: pcsUnit.id,
          purchasePrice: 780,
          sellingPrice: 1299,
          mrp: 1699,
          wholesalePrice: 1050,
          minSellingPrice: 999,
          gstPercent: 18,
          hsnCode: '39269099',
          stockQty: 12,
          minStockThreshold: 4,
          defaultSupplierId: supplier.id,
          warrantyDays: 90,
          trackImei: false,
          branchId,
        },
        {
          name: 'Original OLED Display Assembly - iPhone 14',
          sku: 'SPR-OLED-IP14',
          barcode: '890100000401',
          brandId: appleBrand.id,
          categoryId: spareCat.id,
          model: 'iPhone 14',
          unitId: pcsUnit.id,
          purchasePrice: 6800,
          sellingPrice: 9500,
          mrp: 11000,
          gstPercent: 18,
          hsnCode: '85177990',
          stockQty: 4,
          minStockThreshold: 2,
          defaultSupplierId: supplier.id,
          warrantyDays: 90,
          trackImei: false,
          branchId,
        },
      ],
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
