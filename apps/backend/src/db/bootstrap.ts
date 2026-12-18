import bcrypt from 'bcryptjs';
import { DEFAULT_ROLE_PERMISSIONS } from '@mobileshop/shared';
import { prisma } from './prisma';

export async function ensureBaseSystemRecords(): Promise<{
  branchId: string;
  needsInitialSetup: boolean;
}> {
  let branch = await prisma.branch.findFirst({ where: { isDefault: true } });
  if (!branch) {
    branch = await prisma.branch.create({
      data: {
        code: 'MAIN',
        name: 'Main Store',
        state: 'Karnataka',
        isDefault: true,
        isActive: true,
      },
    });
  }

  let settings = await prisma.shopSettings.findUnique({ where: { id: 'default' } });
  if (!settings) {
    settings = await prisma.shopSettings.create({
      data: {
        id: 'default',
        shopName: 'MobileShop ERP',
        state: 'Karnataka',
        paymentMethodsConfig: [
          { code: 'CASH', label: 'Cash', enabled: true },
          { code: 'UPI', label: 'UPI', enabled: true },
          { code: 'CARD', label: 'Debit / Credit Card', enabled: true },
          { code: 'BANK_TRANSFER', label: 'Bank Transfer', enabled: true },
          { code: 'OTHER', label: 'Other', enabled: true },
        ],
      },
    });
  }

  for (const [roleName, permissions] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
    await prisma.role.upsert({
      where: { name: roleName },
      update: { permissions },
      create: {
        name: roleName,
        description: `System default ${roleName.toLowerCase()} role`,
        isSystem: true,
        permissions,
      },
    });
  }

  const defaultUnits = [
    { name: 'Piece', symbol: 'pcs' },
    { name: 'Box', symbol: 'box' },
    { name: 'Set', symbol: 'set' },
    { name: 'Pair', symbol: 'pair' },
  ];
  for (const unit of defaultUnits) {
    await prisma.unitOfMeasure.upsert({
      where: { name: unit.name },
      update: {},
      create: unit,
    });
  }

  const defaultCategories = [
    'Smartphones',
    'Feature Phones',
    'Tablets',
    'Chargers & Cables',
    'Cases & Covers',
    'Screen Protectors',
    'Audio & Earphones',
    'Power Banks',
    'Spare Parts',
    'Accessories',
  ];
  for (const name of defaultCategories) {
    await prisma.category.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  const defaultExpenseCategories = [
    'Shop Rent',
    'Electricity & Internet',
    'Staff Salaries',
    'Packaging & Stationery',
    'Courier & Freight',
    'Marketing',
    'Maintenance & Repairs',
    'Miscellaneous',
  ];
  for (const name of defaultExpenseCategories) {
    await prisma.expenseCategory.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  const walkIn = await prisma.customer.findFirst({ where: { isWalkIn: true } });
  if (!walkIn) {
    await prisma.customer.create({
      data: {
        name: 'Walk-in Customer',
        mobile: '0000000000',
        customerType: 'WALK_IN',
        isWalkIn: true,
        isActive: true,
        branchId: branch.id,
        state: settings.state,
      },
    });
  }

  const userCount = await prisma.user.count();
  return {
    branchId: branch.id,
    needsInitialSetup: userCount === 0 || !settings.isSetupCompleted,
  };
}

export async function initializeShopSetup(input: {
  shopName: string;
  phone?: string;
  email?: string;
  address?: string;
  state: string;
  gstin?: string;
  enableGst: boolean;
  defaultTaxMode: 'INCLUSIVE' | 'EXCLUSIVE';
  defaultPaperSize: string;
  adminFullName: string;
  adminUsername: string;
  adminPassword: string;
  recoveryKey?: string;
}) {
  const { branchId } = await ensureBaseSystemRecords();
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'ADMIN' } });

  const existingUsers = await prisma.user.count();
  if (existingUsers > 0) {
    throw new Error('Initial administrator has already been configured.');
  }

  const passwordHash = await bcrypt.hash(input.adminPassword, 10);
  const rawRecoveryKey = (input.recoveryKey || '').trim() || `MS-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const recoveryKeyHash = await bcrypt.hash(rawRecoveryKey.toUpperCase(), 10);

  const adminUser = await prisma.user.create({
    data: {
      username: input.adminUsername.trim().toLowerCase(),
      fullName: input.adminFullName.trim(),
      passwordHash,
      recoveryKeyHash,
      roleId: adminRole.id,
      branchId,
      isActive: true,
    },
    include: { role: true },
  });

  await prisma.branch.update({
    where: { id: branchId },
    data: {
      name: input.shopName.trim(),
      phone: input.phone || null,
      email: input.email || null,
      address: input.address || null,
      state: input.state,
      gstin: input.gstin || null,
    },
  });

  const settings = await prisma.shopSettings.update({
    where: { id: 'default' },
    data: {
      shopName: input.shopName.trim(),
      phone: input.phone || null,
      email: input.email || null,
      address: input.address || null,
      state: input.state,
      gstin: input.gstin || null,
      enableGst: input.enableGst,
      defaultTaxMode: input.defaultTaxMode,
      defaultPaperSize: input.defaultPaperSize || '80mm',
      isSetupCompleted: true,
    },
  });

  return { adminUser, settings, recoveryKey: rawRecoveryKey };
}
