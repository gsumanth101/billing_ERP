import request from 'supertest';
import { describe, expect, it, beforeAll } from 'vitest';
import { createApp } from '../app';
import { prisma } from '../db/prisma';
import { ensureBaseSystemRecords } from '../db/bootstrap';

const app = createApp();

describe('MobileShop ERP End-to-End API & Database Integration Suite', () => {
  let adminToken = '';
  let cashierToken = '';
  let techToken = '';
  let categoryId = '';
  let phoneProductId = '';
  let chargerProductId = '';
  let imeiDeviceId = '';
  let customerId = '';
  let supplierId = '';
  let invoiceId = '';
  let repairJobId = '';
  let backupId = '';

  beforeAll(async () => {
    await ensureBaseSystemRecords();
  });

  it('0. Bootstraps initial setup, creates Admin + Cashier + Technician, and enforces RBAC', async () => {
    const setupStatus = await request(app).get('/api/v1/setup/status');
    expect(setupStatus.status).toBe(200);

    if (setupStatus.body.data.needsInitialSetup) {
      const initRes = await request(app).post('/api/v1/setup/initialize').send({
        shopName: 'Integration Test Mobiles',
        state: 'Karnataka',
        enableGst: true,
        defaultTaxMode: 'EXCLUSIVE',
        defaultPaperSize: '80mm',
        adminFullName: 'Test Admin',
        adminUsername: 'admin',
        adminPassword: 'Password123!',
      });
      expect(initRes.status).toBe(201);
      adminToken = initRes.body.data.token;
    } else {
      const loginRes = await request(app).post('/api/v1/auth/login').send({
        username: 'admin',
        password: 'Password123!',
      });
      if (loginRes.status === 200) {
        adminToken = loginRes.body.data.token;
      } else {
        const seedLogin = await request(app).post('/api/v1/auth/login').send({
          username: 'admin',
          password: 'admin123',
        });
        expect(seedLogin.status).toBe(200);
        adminToken = seedLogin.body.data.token;
      }
    }

    expect(adminToken).toBeTruthy();

    const rolesRes = await request(app).get('/api/v1/roles').set('Authorization', `Bearer ${adminToken}`);
    expect(rolesRes.status).toBe(200);
    const cashierRole = rolesRes.body.data.find((r: any) => r.name === 'CASHIER');
    const techRole = rolesRes.body.data.find((r: any) => r.name === 'TECHNICIAN');

    const uniq = Date.now().toString().slice(-5);
    await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        username: `cashier_${uniq}`,
        fullName: 'Test Cashier',
        password: 'Password123!',
        roleId: cashierRole.id,
      });

    await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        username: `tech_${uniq}`,
        fullName: 'Test Tech',
        password: 'Password123!',
        roleId: techRole.id,
      });

    const cashierLogin = await request(app).post('/api/v1/auth/login').send({
      username: `cashier_${uniq}`,
      password: 'Password123!',
    });
    expect(cashierLogin.status).toBe(200);
    cashierToken = cashierLogin.body.data.token;

    const techLogin = await request(app).post('/api/v1/auth/login').send({
      username: `tech_${uniq}`,
      password: 'Password123!',
    });
    expect(techLogin.status).toBe(200);
    techToken = techLogin.body.data.token;

    // Cashier must be denied settings management
    const forbiddenRes = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ shopName: 'Hacked' });
    expect(forbiddenRes.status).toBe(403);
  });

  it('1 & 2. Creates products, adds stock via adjustment & purchase + IMEI registration', async () => {
    const catsRes = await request(app)
      .get('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(catsRes.status).toBe(200);
    categoryId = catsRes.body.data[0].id;

    const uniq = Date.now().toString().slice(-6);

    const prodRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Test Charger ${uniq}`,
        sku: `CHG-${uniq}`,
        barcode: `8909${uniq}`,
        categoryId,
        purchasePrice: 500,
        sellingPrice: 1000,
        mrp: 1200,
        gstPercent: 18,
        hsnCode: '85044090',
        stockQty: 5,
        minStockThreshold: 2,
        trackImei: false,
      });
    expect(prodRes.status).toBe(201);
    chargerProductId = prodRes.body.data.id;

    // Add 5 more stock via adjustment
    const adjRes = await request(app)
      .post('/api/v1/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: chargerProductId,
        movementType: 'ADJUSTMENT_IN',
        quantity: 5,
        notes: 'Initial verification stock in',
      });
    expect(adjRes.status).toBe(201);
    expect(adjRes.body.data.stockAfter).toBe(10);

    // Create IMEI-tracked phone product
    const phoneRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Test Phone Pro ${uniq}`,
        sku: `PHN-${uniq}`,
        categoryId,
        purchasePrice: 40000,
        sellingPrice: 50000,
        mrp: 54999,
        gstPercent: 18,
        hsnCode: '85171300',
        stockQty: 0,
        minStockThreshold: 1,
        trackImei: true,
      });
    expect(phoneRes.status).toBe(201);
    phoneProductId = phoneRes.body.data.id;

    // Register supplier and purchase 1 IMEI unit
    const supRes = await request(app)
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Supplier ${uniq}`,
        mobile: `9800${uniq}`,
      });
    expect(supRes.status).toBe(201);
    supplierId = supRes.body.data.id;

    const testImei = `359999${uniq}01`;
    const purRes = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplierId,
        supplierBillNo: `SB-${uniq}`,
        paidAmount: 47200,
        paymentMethod: 'BANK_TRANSFER',
        items: [
          {
            productId: phoneProductId,
            quantity: 1,
            unitCost: 40000,
            gstPercent: 18,
            imeis: [testImei],
          },
        ],
      });
    expect(purRes.status).toBe(201);

    const scanRes = await request(app)
      .get(`/api/v1/products/scan/${testImei}`)
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(scanRes.status).toBe(200);
    expect(scanRes.body.data.type).toBe('SERIALIZED_DEVICE');
    imeiDeviceId = scanRes.body.data.device.id;
  });

  it('3-8. Registers customer, generates invoice with partial payment, verifies stock/IMEI, prints PDF, completes payment', async () => {
    const uniq = Date.now().toString().slice(-6);
    const custRes = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        name: `Aarav Customer ${uniq}`,
        mobile: `9911${uniq}`,
        state: 'Karnataka',
      });
    expect(custRes.status).toBe(201);
    customerId = custRes.body.data.id;

    // Ensure settings are EXCLUSIVE for predictable total check
    await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ defaultTaxMode: 'EXCLUSIVE', enableGst: true });

    const idempKey = `idem-${uniq}`;
    const invPayload = {
      idempotencyKey: idempKey,
      customerId,
      isGst: true,
      supplyType: 'INTRA_STATE',
      taxMode: 'EXCLUSIVE',
      items: [
        { productId: phoneProductId, quantity: 1, serializedDeviceId: imeiDeviceId },
        { productId: chargerProductId, quantity: 2 },
      ],
      payments: [{ paymentMethod: 'UPI', amount: 30000, referenceNo: `UTR${uniq}` }],
    };

    const invRes = await request(app)
      .post('/api/v1/invoices')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send(invPayload);
    expect(invRes.status).toBe(201);
    invoiceId = invRes.body.data.id;

    // 50,000 + 2*1,000 = 52,000 + 18% GST (9,360) = 61,360
    expect(Number(invRes.body.data.grandTotal)).toBe(61360);
    expect(Number(invRes.body.data.paidAmount)).toBe(30000);
    expect(Number(invRes.body.data.balanceDue)).toBe(31360);
    expect(invRes.body.data.paymentStatus).toBe('PARTIAL');

    // Duplicate idempotencyKey must not deduct stock twice
    const dupRes = await request(app)
      .post('/api/v1/invoices')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send(invPayload);
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.deduplicated).toBe(true);

    // Verify stock deducted properly
    const chargerAfter = await prisma.product.findUniqueOrThrow({ where: { id: chargerProductId } });
    expect(chargerAfter.stockQty).toBe(8);

    const deviceAfter = await prisma.serializedDevice.findUniqueOrThrow({ where: { id: imeiDeviceId } });
    expect(deviceAfter.status).toBe('SOLD');

    // Attempt selling the same already-sold IMEI must fail with 409
    const doubleSellRes = await request(app)
      .post('/api/v1/invoices')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        customerId,
        items: [{ productId: phoneProductId, quantity: 1, serializedDeviceId: imeiDeviceId }],
      });
    expect(doubleSellRes.status).toBe(409);

    // Generate PDF (80mm & A4)
    const pdfRes = await request(app)
      .get(`/api/v1/invoices/${invoiceId}/pdf?paper=80mm`)
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.length).toBeGreaterThan(500);

    // Complete remaining payment
    const payRes = await request(app)
      .post(`/api/v1/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ paymentMethod: 'CASH', amount: 31360 });
    expect(payRes.status).toBe(201);
    expect(payRes.body.data.invoice.paymentStatus).toBe('PAID');
    expect(Number(payRes.body.data.invoice.balanceDue)).toBe(0);
  });

  it('9-11. Registers mobile repair job, transitions status, adds spare part, generates final service invoice', async () => {
    const jobRes = await request(app)
      .post('/api/v1/repairs')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        customerId,
        deviceBrand: 'Apple',
        deviceModel: 'iPhone 14',
        imei: `358888${Date.now().toString().slice(-6)}`,
        reportedProblem: 'Broken OLED screen & charging issue',
        physicalCondition: 'Minor scratches on frame',
        accessoriesReceived: 'SIM Tray',
        estimatedCost: 2500,
        advancePaid: 500,
        advancePaymentMethod: 'CASH',
      });
    expect(jobRes.status).toBe(201);
    repairJobId = jobRes.body.data.id;

    // Intake receipt PDF
    const receiptPdf = await request(app)
      .get(`/api/v1/repairs/${repairJobId}/receipt-pdf`)
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(receiptPdf.status).toBe(200);
    expect(receiptPdf.headers['content-type']).toContain('application/pdf');

    // Technician updates status & consumes spare part
    const statusRes = await request(app)
      .patch(`/api/v1/repairs/${repairJobId}/status`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'REPAIR_IN_PROGRESS', notes: 'Replacing part' });
    expect(statusRes.status).toBe(200);

    const partRes = await request(app)
      .post(`/api/v1/repairs/${repairJobId}/parts`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ productId: chargerProductId, quantity: 1 });
    expect(partRes.status).toBe(201);

    const chargerAfterRepair = await prisma.product.findUniqueOrThrow({ where: { id: chargerProductId } });
    expect(chargerAfterRepair.stockQty).toBe(7);

    // Final service invoice (part 1000 + labour 1000 = 2000 + 18% GST = 2360; minus 500 advance = 1860 due)
    const billRes = await request(app)
      .post(`/api/v1/repairs/${repairJobId}/invoice`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        labourCharge: 1000,
        serviceCharge: 0,
        amountPaidNow: 1860,
        paymentMethod: 'UPI',
        markDelivered: true,
      });
    expect(billRes.status).toBe(201);
    expect(Number(billRes.body.data.grandTotal)).toBe(2360);
    expect(billRes.body.data.paymentStatus).toBe('PAID');

    const jobAfter = await prisma.repairJob.findUniqueOrThrow({ where: { id: repairJobId } });
    expect(jobAfter.status).toBe('DELIVERED');
    expect(jobAfter.isBilled).toBe(true);
  });

  it('12-13. Verifies Dashboard, Reports, and PostgreSQL Backup & Restore persistence', async () => {
    const dashRes = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.kpis.todaySales).toBeGreaterThan(0);

    const gstReport = await request(app)
      .get('/api/v1/reports/gst')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(gstReport.status).toBe(200);
    expect(gstReport.body.data.rows.length).toBeGreaterThanOrEqual(2);

    const csvExport = await request(app)
      .get('/api/v1/reports/gst/export?format=csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvExport.status).toBe(200);
    expect(csvExport.text).toContain('Invoice #');

    // Archive check: customer with invoices must be archived instead of hard-deleted
    const archiveRes = await request(app)
      .delete(`/api/v1/customers/${customerId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.archived).toBe(true);

    // Backup & Restore (runs when PG_BIN_DIR / pg_dump is available)
    const backupRes = await request(app)
      .post('/api/v1/database/backup')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Integration test backup' });
    expect(backupRes.status).toBe(201);
    backupId = backupRes.body.data.id;
    expect(backupRes.body.data.sizeBytes).toBeGreaterThan(1000);

    const restoreRes = await request(app)
      .post('/api/v1/database/restore')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ backupIdOrPath: backupId });
    expect(restoreRes.status).toBe(200);

    // Verify data persisted after restore
    const invCheck = await request(app)
      .get(`/api/v1/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invCheck.status).toBe(200);
    expect(invCheck.body.data.paymentStatus).toBe('PAID');
  }, 60000);

  it('14. Supports bulk stock template & CSV upload, inline POS customer billing, invoice designer settings, and direct sales/stock exports', async () => {
    // 14a. Bulk template download (.xlsx)
    const tplRes = await request(app)
      .get('/api/v1/products/bulk-template')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(tplRes.status).toBe(200);
    expect(tplRes.headers['content-type']).toContain('spreadsheetml');

    // 14b. Bulk CSV stock upload
    const uniq = Date.now().toString().slice(-5);
    const csvContent = [
      'SKU,Name,Category,Brand,Barcode,PurchasePrice,SellingPrice,MRP,GSTPercent,HSNCode,StockQty,MinStockThreshold,TrackIMEI,IMEIs',
      `BULK-${uniq},Bulk USB-C Cable,Accessories,Anker,89077${uniq},150,399,499,18,85444299,20,5,NO,`,
    ].join('\n');

    const uploadRes = await request(app)
      .post('/api/v1/products/bulk-upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(csvContent, 'utf-8'), 'stock.csv');
    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.data.createdCount).toBe(1);
    expect(uploadRes.body.data.stockUnitsAdded).toBe(20);

    // 14c. Direct Stock & Sales exports
    const stockCsv = await request(app)
      .get('/api/v1/products/export?format=csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(stockCsv.status).toBe(200);
    expect(stockCsv.text).toContain(`BULK-${uniq}`);

    const salesCsv = await request(app)
      .get('/api/v1/invoices/export?format=csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(salesCsv.status).toBe(200);
    expect(salesCsv.text).toContain('Invoice #');

    // 14d. Inline customer billing on POS (auto-creates customer if mobile doesn't exist)
    const prod = await prisma.product.findUniqueOrThrow({ where: { sku: `BULK-${uniq}` } });
    const inlineMobile = `9777${uniq}1`;
    const inlineBill = await request(app)
      .post('/api/v1/invoices')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        customerInline: { name: 'Inline Buyer', mobile: inlineMobile, email: 'buyer@example.com' },
        items: [{ productId: prod.id, quantity: 2 }],
        payments: [{ paymentMethod: 'CASH', amount: 798 }],
      });
    expect(inlineBill.status).toBe(201);
    expect(inlineBill.body.data.customer.name).toBe('Inline Buyer');
    expect(inlineBill.body.data.customer.mobile).toBe(inlineMobile);

    // 14e. Save custom Invoice Designer & Email config (masking password check)
    const settingsRes = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        invoiceTemplateConfig: {
          accentColor: '#4F46E5',
          headerStyle: 'modern',
          showLogo: true,
          showGstin: true,
          showHsn: true,
          showImei: true,
          showDiscount: true,
          showCustomerAddress: true,
          showTerms: true,
          showSignature: true,
          headerNote: 'Authorized Mobile Store',
          footerNote: 'Visit again!',
          fontScale: 'normal',
        },
        emailConfig: {
          enabled: true,
          smtpHost: 'smtp.example.com',
          smtpPort: 587,
          smtpSecure: false,
          smtpUser: 'shop@example.com',
          smtpPass: 'supersecret',
          fromName: 'My Mobile Shop',
          fromEmail: 'shop@example.com',
          subjectTemplate: 'Invoice {{invoiceNumber}}',
          bodyTemplate: 'Hello {{customerName}}',
        },
      });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.emailConfig.smtpPass).toBe('••••••••');
    expect(settingsRes.body.data.invoiceTemplateConfig.accentColor).toBe('#4F46E5');
  });

  it('15. Supports bulk IMEI add/remove/status, disabling IMEI billing enforcement, and product image upload', async () => {
    const uniq = Date.now().toString().slice(-5);

    // Upload & delete product image
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );
    const imgUp = await request(app)
      .post(`/api/v1/products/${phoneProductId}/image`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('image', tinyPng, 'phone.png');
    expect(imgUp.status).toBe(200);
    expect(imgUp.body.data.imageUrl).toContain('/uploads/products/');

    const imgDel = await request(app)
      .delete(`/api/v1/products/${phoneProductId}/image`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(imgDel.status).toBe(200);
    expect(imgDel.body.data.imageUrl).toBeNull();

    // Bulk add 3 IMEIs
    const imeiA = `351111${uniq}01`;
    const imeiB = `351111${uniq}02`;
    const imeiC = `351111${uniq}03`;
    const bulkAdd = await request(app)
      .post('/api/v1/devices/bulk')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: phoneProductId,
        imeis: [imeiA, imeiB, imeiC, imeiA], // duplicate imeiA deduplicated
        color: 'Blue',
      });
    expect(bulkAdd.status).toBe(201);
    expect(bulkAdd.body.data.addedCount).toBe(3);

    const devB = bulkAdd.body.data.devices.find((d: any) => d.imei1 === imeiB);
    const devC = bulkAdd.body.data.devices.find((d: any) => d.imei1 === imeiC);

    // Mark devB defective -> stock decreases by 1
    const stRes = await request(app)
      .patch(`/api/v1/devices/${devB.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'DEFECTIVE' });
    expect(stRes.status).toBe(200);
    expect(stRes.body.data.status).toBe('DEFECTIVE');

    // Bulk remove devB and devC
    const remRes = await request(app)
      .post('/api/v1/devices/bulk-remove')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ deviceIds: [devB.id, devC.id] });
    expect(remRes.status).toBe(200);
    expect(remRes.body.data.removedCount).toBe(2);

    // Cannot remove already-sold imeiDeviceId
    const remSold = await request(app)
      .post('/api/v1/devices/bulk-remove')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ deviceIds: [imeiDeviceId] });
    expect(remSold.status).toBe(409);

    // Disable IMEI billing enforcement globally and bill phoneProductId by quantity without IMEI
    const toggleOff = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ enableImeiTracking: false });
    expect(toggleOff.status).toBe(200);
    expect(toggleOff.body.data.enableImeiTracking).toBe(false);

    const billNoImei = await request(app)
      .post('/api/v1/invoices')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        customerInline: { name: 'Non-IMEI Buyer', mobile: '9111222333' },
        items: [{ productId: phoneProductId, quantity: 1 }],
        payments: [{ paymentMethod: 'CASH', amount: 59000 }],
      });
    expect(billNoImei.status).toBe(201);

    // Re-enable IMEI tracking
    await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ enableImeiTracking: true });
  });

  it('16. Verifies enhanced dashboard KPIs, accounts summary, and customer directory export', async () => {
    const dashRes = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(typeof dashRes.body.data.kpis.monthlySales).toBe('number');
    expect(typeof dashRes.body.data.kpis.totalRevenue).toBe('number');
    expect(typeof dashRes.body.data.kpis.totalPurchases).toBe('number');
    expect(dashRes.body.data.stockMovementSummary).toBeDefined();
    expect(Array.isArray(dashRes.body.data.paymentBreakdown)).toBe(true);

    const accRes = await request(app)
      .get('/api/v1/accounts/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(accRes.status).toBe(200);
    expect(accRes.body.data.summary.grossSales).toBeGreaterThan(0);
    expect(Array.isArray(accRes.body.data.cashbook)).toBe(true);

    const custCsv = await request(app)
      .get('/api/v1/customers/export?format=csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(custCsv.status).toBe(200);
    expect(custCsv.text).toContain('Total Purchased');

    const custXlsx = await request(app)
      .get('/api/v1/customers/export?format=xlsx')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(custXlsx.status).toBe(200);
    expect(custXlsx.headers['content-type']).toContain('spreadsheetml');

    const charger = await prisma.product.findUniqueOrThrow({ where: { id: chargerProductId } });
    const batchScan = await request(app)
      .post('/api/v1/products/scan-batch')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ codes: [charger.barcode || charger.sku, 'NON_EXISTENT_BARCODE'] });
    expect(batchScan.status).toBe(200);
    expect(batchScan.body.data).toHaveLength(2);
    expect(batchScan.body.data[0].found).toBe(true);
    expect(batchScan.body.data[1].found).toBe(false);
  });

  it('17. Verifies v2.0 universal search, POS highlights, dashboard intelligence, and new reports', async () => {
    const searchRes = await request(app)
      .get('/api/v1/search/global?q=Test')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(searchRes.status).toBe(200);
    expect(Array.isArray(searchRes.body.data.suppliers)).toBe(true);
    expect(Array.isArray(searchRes.body.data.purchases)).toBe(true);
    expect(Array.isArray(searchRes.body.data.transactions)).toBe(true);

    const hlRes = await request(app)
      .get('/api/v1/pos/highlights')
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(hlRes.status).toBe(200);
    expect(Array.isArray(hlRes.body.data.recentlySoldIds)).toBe(true);
    expect(Array.isArray(hlRes.body.data.frequentlySoldIds)).toBe(true);

    const dashRes = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(typeof dashRes.body.data.kpis.inventoryValue).toBe('number');
    expect(Array.isArray(dashRes.body.data.recentPurchases)).toBe(true);
    expect(Array.isArray(dashRes.body.data.outstandingCustomers)).toBe(true);

    for (const rpt of ['stock-aging', 'service-profitability', 'customer-insights', 'supplier-payments']) {
      const rRes = await request(app)
        .get(`/api/v1/reports/${rpt}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(rRes.status).toBe(200);
      expect(Array.isArray(rRes.body.data.columns)).toBe(true);
    }
  });

  it('18. Supports offline recovery key generation and forgot-password reset flow', async () => {
    const rkRes = await request(app)
      .post('/api/v1/auth/recovery-key')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({});
    expect(rkRes.status).toBe(200);
    const recoveryKey = rkRes.body.data.recoveryKey as string;
    expect(recoveryKey).toMatch(/^MS-/);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${cashierToken}`);
    const cashierUsername = meRes.body.data.username as string;

    // Invalid recovery code must fail
    const badReset = await request(app)
      .post('/api/v1/auth/forgot-password/reset')
      .send({
        username: cashierUsername,
        recoveryCode: 'WRONG-CODE-99',
        newPassword: 'NewPassword123',
      });
    expect(badReset.status).toBe(400);

    // Valid recovery key resets password cleanly
    const okReset = await request(app)
      .post('/api/v1/auth/forgot-password/reset')
      .send({
        username: cashierUsername,
        recoveryCode: recoveryKey,
        newPassword: 'NewPassword123',
      });
    expect(okReset.status).toBe(200);

    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: cashierUsername, password: 'NewPassword123' });
    expect(newLogin.status).toBe(200);

    // Sign Up creates a non-admin staff user + returns recovery key, and supports lost-username lookup & reset
    const suUniq = Date.now().toString().slice(-5);
    const suUsername = `signup_${suUniq}`;
    const suRes = await request(app)
      .post('/api/v1/auth/signup')
      .send({
        fullName: 'Signup Staff',
        username: suUsername,
        phone: `98450${suUniq}`,
        email: `${suUsername}@shop.test`,
        roleName: 'CASHIER',
        password: 'StaffPass123',
      });
    expect(suRes.status).toBe(201);
    const suRecoveryKey = suRes.body.data.recoveryKey as string;
    expect(suRecoveryKey).toMatch(/^MS-/);

    const findRes = await request(app)
      .post('/api/v1/auth/forgot-password/find-account')
      .send({ recoveryCode: suRecoveryKey });
    expect(findRes.status).toBe(200);
    expect(findRes.body.data.matches[0].username).toBe(suUsername);

    const suResetNoUser = await request(app)
      .post('/api/v1/auth/forgot-password/reset')
      .send({
        username: '',
        recoveryCode: suRecoveryKey,
        newPassword: 'ResetByKey999',
      });
    expect(suResetNoUser.status).toBe(200);
    expect(suResetNoUser.body.data.recoveredUsername).toBe(suUsername);

    // Create disposable product & invoice, verify individual & bulk delete restore stock cleanly
    const dispProd = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Disposable Accessory ${suUniq}`,
        sku: `DISP-${suUniq}`,
        categoryId,
        purchasePrice: 100,
        sellingPrice: 200,
        mrp: 250,
        gstPercent: 18,
        stockQty: 5,
        trackImei: false,
      });
    expect(dispProd.status).toBe(201);
    const dispId = dispProd.body.data.id;

    const dispInv = await request(app)
      .post('/api/v1/invoices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        customerInline: { name: 'Delete Test Buyer', mobile: `91234${suUniq}` },
        isGst: false,
        items: [{ productId: dispId, quantity: 2 }],
        payments: [{ paymentMethod: 'CASH', amount: 400 }],
      });
    expect(dispInv.status).toBe(201);

    // Edit invoice validation requires editNotes
    const badEdit = await request(app)
      .put(`/api/v1/invoices/${dispInv.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        isGst: false,
        items: [{ productId: dispId, quantity: 3, unitPrice: 200 }],
        editNotes: ' ',
      });
    expect(badEdit.status).toBe(400);

    // Edit invoice quantity 2 -> 3 with revision notes & verify stock, balanceDue, and revision history
    const editedInv = await request(app)
      .put(`/api/v1/invoices/${dispInv.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        isGst: false,
        notes: 'Updated bill note',
        editNotes: 'Customer added 1 extra cable at counter',
        items: [{ productId: dispId, quantity: 3, unitPrice: 200 }],
      });
    expect(editedInv.status).toBe(200);
    expect(Number(editedInv.body.data.grandTotal)).toBe(600);
    expect(Number(editedInv.body.data.balanceDue)).toBe(200);
    expect(editedInv.body.data.paymentStatus).toBe('PARTIAL');
    expect(editedInv.body.data.revisions.length).toBe(1);
    expect(editedInv.body.data.revisions[0].editNotes).toBe('Customer added 1 extra cable at counter');

    const stockMid = await prisma.product.findUniqueOrThrow({ where: { id: dispId } });
    expect(stockMid.stockQty).toBe(2);

    const revListRes = await request(app)
      .get(`/api/v1/invoices/${dispInv.body.data.id}/revisions`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(revListRes.status).toBe(200);
    expect(revListRes.body.data.length).toBe(1);

    const afterInvDel = await request(app)
      .delete(`/api/v1/invoices/${dispInv.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(afterInvDel.status).toBe(200);

    const reloadedProd = await prisma.product.findUniqueOrThrow({ where: { id: dispId } });
    expect(reloadedProd.stockQty).toBe(5);

    const delProdRes = await request(app)
      .delete(`/api/v1/products/${dispId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delProdRes.status).toBe(200);
  });
});
