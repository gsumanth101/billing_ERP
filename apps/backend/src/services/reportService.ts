import ExcelJS from 'exceljs';
import { prisma, toNumber } from '../db/prisma';
import { round2 } from '@mobileshop/shared';

export interface DateRangeFilter {
  startDate?: Date;
  endDate?: Date;
  branchId?: string;
  categoryId?: string;
  productId?: string;
  customerId?: string;
}

export function buildDateBounds(startStr?: string, endStr?: string) {
  const now = new Date();
  const start = startStr
    ? new Date(startStr)
    : new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const end = endStr
    ? new Date(new Date(endStr).setHours(23, 59, 59, 999))
    : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return { start, end };
}

export async function getDashboardSummary(branchId: string, startStr?: string, endStr?: string) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const range = buildDateBounds(startStr, endStr);
  const rangeDurationMs = Math.max(86400000, range.end.getTime() - range.start.getTime());
  const prevStart = new Date(range.start.getTime() - rangeDurationMs);
  const prevEnd = new Date(range.start.getTime() - 1);

  const [
    todayInvoices,
    allRangeInvoices,
    totalInvoiceCount,
    pendingInvoices,
    todayPayments,
    products,
    pendingRepairs,
    completedRepairs,
    customerCount,
    recentInvoices,
    recentPayments,
    monthSalesAgg,
    rangePurchasesAgg,
    allTimeRevenueAgg,
    rangePayments,
    rangeStockMovements,
    prevSalesAgg,
    recentPurchases,
    outstandingInvoicesList,
  ] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        branchId,
        status: 'FINALIZED',
        invoiceType: { in: ['SALE', 'SERVICE'] },
        invoiceDate: { gte: todayStart, lte: todayEnd },
      },
      include: { items: true },
    }),
    prisma.invoice.findMany({
      where: {
        branchId,
        status: 'FINALIZED',
        invoiceType: { in: ['SALE', 'SERVICE'] },
        invoiceDate: { gte: range.start, lte: range.end },
      },
      include: { items: { include: { product: { include: { category: true } } } } },
    }),
    prisma.invoice.count({ where: { branchId, status: 'FINALIZED' } }),
    prisma.invoice.aggregate({
      where: { branchId, status: 'FINALIZED', balanceDue: { gt: 0 } },
      _sum: { balanceDue: true },
    }),
    prisma.payment.findMany({
      where: {
        branchId,
        direction: 'IN',
        paymentDate: { gte: todayStart, lte: todayEnd },
      },
    }),
    prisma.product.findMany({
      where: { branchId, status: 'ACTIVE' },
      select: { id: true, stockQty: true, minStockThreshold: true, purchasePrice: true },
    }),
    prisma.repairJob.count({
      where: { branchId, status: { notIn: ['DELIVERED', 'CANCELLED'] } },
    }),
    prisma.repairJob.count({
      where: { branchId, status: 'DELIVERED' },
    }),
    prisma.customer.count({ where: { branchId, isActive: true, isWalkIn: false } }),
    prisma.invoice.findMany({
      where: { branchId },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: { customer: { select: { name: true, mobile: true } } },
    }),
    prisma.payment.findMany({
      where: { branchId },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: {
        customer: { select: { name: true } },
        supplier: { select: { name: true } },
      },
    }),
    prisma.invoice.aggregate({
      where: {
        branchId,
        status: 'FINALIZED',
        invoiceType: { in: ['SALE', 'SERVICE'] },
        invoiceDate: { gte: monthStart, lte: todayEnd },
      },
      _sum: { grandTotal: true },
    }),
    prisma.purchaseInvoice.aggregate({
      where: {
        branchId,
        status: 'RECEIVED',
        purchaseDate: { gte: range.start, lte: range.end },
      },
      _sum: { grandTotal: true },
    }),
    prisma.invoice.aggregate({
      where: {
        branchId,
        status: 'FINALIZED',
        invoiceType: { in: ['SALE', 'SERVICE'] },
      },
      _sum: { grandTotal: true },
    }),
    prisma.payment.findMany({
      where: {
        branchId,
        direction: 'IN',
        paymentDate: { gte: range.start, lte: range.end },
      },
      select: { paymentMethod: true, amount: true },
    }),
    prisma.stockMovement.findMany({
      where: {
        branchId,
        createdAt: { gte: range.start, lte: range.end },
      },
      select: { quantityChange: true, createdAt: true },
    }),
    prisma.invoice.aggregate({
      where: {
        branchId,
        status: 'FINALIZED',
        invoiceType: { in: ['SALE', 'SERVICE'] },
        invoiceDate: { gte: prevStart, lte: prevEnd },
      },
      _sum: { grandTotal: true },
    }),
    prisma.purchaseInvoice.findMany({
      where: { branchId },
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: { supplier: { select: { name: true } } },
    }),
    prisma.invoice.findMany({
      where: { branchId, status: 'FINALIZED', balanceDue: { gt: 0 } },
      include: { customer: { select: { id: true, name: true, mobile: true } } },
      orderBy: { balanceDue: 'desc' },
      take: 25,
    }),
  ]);

  const todaySales = round2(todayInvoices.reduce((s, inv) => s + toNumber(inv.grandTotal), 0));
  const todayCost = round2(
    todayInvoices.reduce(
      (s, inv) =>
        s +
        inv.items.reduce((itemSum, item) => itemSum + toNumber(item.purchasePrice) * item.quantity, 0),
      0
    )
  );
  const todayTax = round2(todayInvoices.reduce((s, inv) => s + toNumber(inv.taxTotal), 0));
  const todayProfit = round2(todaySales - todayTax - todayCost);

  const cashCollected = round2(
    todayPayments.filter((p) => p.paymentMethod === 'CASH').reduce((s, p) => s + toNumber(p.amount), 0)
  );
  const upiCollected = round2(
    todayPayments.filter((p) => p.paymentMethod === 'UPI').reduce((s, p) => s + toNumber(p.amount), 0)
  );

  const lowStockCount = products.filter((p) => p.stockQty > 0 && p.stockQty <= p.minStockThreshold).length;
  const outOfStockCount = products.filter((p) => p.stockQty <= 0).length;
  const inventoryValue = round2(
    products.reduce((s, p) => s + Math.max(0, p.stockQty) * toNumber(p.purchasePrice), 0)
  );

  // Sales trend by day
  const trendMap = new Map<string, { date: string; sales: number; profit: number; count: number }>();
  const productAgg = new Map<string, { name: string; quantity: number; revenue: number }>();
  const categoryAgg = new Map<string, { category: string; revenue: number; quantity: number }>();

  for (const inv of allRangeInvoices) {
    const day = new Date(inv.invoiceDate).toISOString().slice(0, 10);
    const invTotal = toNumber(inv.grandTotal);
    const invTax = toNumber(inv.taxTotal);
    const invCost = inv.items.reduce((s, i) => s + toNumber(i.purchasePrice) * i.quantity, 0);
    const existingDay = trendMap.get(day) || { date: day, sales: 0, profit: 0, count: 0 };
    existingDay.sales = round2(existingDay.sales + invTotal);
    existingDay.profit = round2(existingDay.profit + (invTotal - invTax - invCost));
    existingDay.count += 1;
    trendMap.set(day, existingDay);

    for (const item of inv.items) {
      const pKey = item.productId || item.itemName;
      const pAgg = productAgg.get(pKey) || { name: item.itemName, quantity: 0, revenue: 0 };
      pAgg.quantity += item.quantity;
      pAgg.revenue = round2(pAgg.revenue + toNumber(item.lineTotal));
      productAgg.set(pKey, pAgg);

      const catName = item.product?.category?.name || (inv.invoiceType === 'SERVICE' ? 'Services' : 'General');
      const cAgg = categoryAgg.get(catName) || { category: catName, revenue: 0, quantity: 0 };
      cAgg.quantity += item.quantity;
      cAgg.revenue = round2(cAgg.revenue + toNumber(item.lineTotal));
      categoryAgg.set(catName, cAgg);
    }
  }

  const monthlySales = round2(toNumber(monthSalesAgg._sum.grandTotal));
  const totalPurchases = round2(toNumber(rangePurchasesAgg._sum.grandTotal));
  const totalRevenue = round2(toNumber(allTimeRevenueAgg._sum.grandTotal));
  const rangeSales = round2(allRangeInvoices.reduce((s, inv) => s + toNumber(inv.grandTotal), 0));
  const previousPeriodSales = round2(toNumber(prevSalesAgg._sum.grandTotal));
  const salesGrowthPercent =
    previousPeriodSales > 0 ? round2(((rangeSales - previousPeriodSales) / previousPeriodSales) * 100) : rangeSales > 0 ? 100 : 0;

  const custDueMap = new Map<string, { customerId: string; customerName: string; mobile: string; balanceDue: number; invoices: number }>();
  for (const inv of outstandingInvoicesList) {
    const existing = custDueMap.get(inv.customerId) || {
      customerId: inv.customerId,
      customerName: inv.customer.name,
      mobile: inv.customer.mobile,
      balanceDue: 0,
      invoices: 0,
    };
    existing.balanceDue = round2(existing.balanceDue + toNumber(inv.balanceDue));
    existing.invoices += 1;
    custDueMap.set(inv.customerId, existing);
  }
  const rangeProfit = round2(
    allRangeInvoices.reduce((s, inv) => {
      const tax = toNumber(inv.taxTotal);
      const cost = inv.items.reduce((itemSum, item) => itemSum + toNumber(item.purchasePrice) * item.quantity, 0);
      return s + (toNumber(inv.grandTotal) - tax - cost);
    }, 0)
  );

  const methodMap = new Map<string, number>();
  for (const p of rangePayments) {
    methodMap.set(p.paymentMethod, round2((methodMap.get(p.paymentMethod) || 0) + toNumber(p.amount)));
  }

  let inwardUnits = 0;
  let outwardUnits = 0;
  const stockDayMap = new Map<string, { date: string; inward: number; outward: number }>();
  for (const m of rangeStockMovements) {
    const day = new Date(m.createdAt).toISOString().slice(0, 10);
    const entry = stockDayMap.get(day) || { date: day, inward: 0, outward: 0 };
    if (m.quantityChange >= 0) {
      inwardUnits += m.quantityChange;
      entry.inward += m.quantityChange;
    } else {
      const absOut = Math.abs(m.quantityChange);
      outwardUnits += absOut;
      entry.outward += absOut;
    }
    stockDayMap.set(day, entry);
  }

  return {
    kpis: {
      todaySales,
      todayProfit,
      monthlySales,
      totalRevenue,
      rangeSales,
      rangeProfit,
      totalPurchases,
      totalInvoices: totalInvoiceCount,
      pendingPayments: round2(toNumber(pendingInvoices._sum.balanceDue)),
      cashCollected,
      upiCollected,
      totalProducts: products.length,
      lowStockProducts: lowStockCount,
      outOfStockProducts: outOfStockCount,
      inventoryValue,
      previousPeriodSales,
      salesGrowthPercent,
      pendingRepairJobs: pendingRepairs,
      completedServiceJobs: completedRepairs,
      totalCustomers: customerCount,
    },
    paymentBreakdown: Array.from(methodMap.entries()).map(([method, amount]) => ({ method, amount })),
    stockMovementSummary: {
      inwardUnits,
      outwardUnits,
      movementCount: rangeStockMovements.length,
      byDay: Array.from(stockDayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    },
    salesTrends: Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    topProducts: Array.from(productAgg.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 7),
    categorySales: Array.from(categoryAgg.values()).sort((a, b) => b.revenue - a.revenue),
    recentInvoices: recentInvoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      customerName: inv.customer.name,
      grandTotal: toNumber(inv.grandTotal),
      paidAmount: toNumber(inv.paidAmount),
      balanceDue: toNumber(inv.balanceDue),
      paymentStatus: inv.paymentStatus,
      invoiceDate: inv.invoiceDate,
    })),
    recentTransactions: recentPayments.map((p) => ({
      id: p.id,
      paymentNumber: p.paymentNumber,
      direction: p.direction,
      category: p.category,
      method: p.paymentMethod,
      amount: toNumber(p.amount),
      party: p.customer?.name || p.supplier?.name || '-',
      paymentDate: p.paymentDate,
    })),
    recentPurchases: recentPurchases.map((pur) => ({
      id: pur.id,
      purchaseNumber: pur.purchaseNumber,
      supplierName: pur.supplier?.name || '-',
      grandTotal: toNumber(pur.grandTotal),
      balanceDue: toNumber(pur.balanceDue),
      paymentStatus: pur.paymentStatus,
      purchaseDate: pur.purchaseDate,
    })),
    outstandingCustomers: Array.from(custDueMap.values())
      .sort((a, b) => b.balanceDue - a.balanceDue)
      .slice(0, 8),
  };
}

export async function generateBusinessReport(
  reportType: string,
  branchId: string,
  filters: { startDate?: string; endDate?: string; categoryId?: string; productId?: string; customerId?: string }
) {
  const { start, end } = buildDateBounds(filters.startDate, filters.endDate);

  switch (reportType) {
    case 'daily-sales':
    case 'weekly-sales':
    case 'monthly-sales':
    case 'yearly-sales': {
      const invoices = await prisma.invoice.findMany({
        where: {
          branchId,
          status: 'FINALIZED',
          invoiceType: { in: ['SALE', 'SERVICE'] },
          invoiceDate: { gte: start, lte: end },
          ...(filters.customerId ? { customerId: filters.customerId } : {}),
        },
        include: { items: true },
        orderBy: { invoiceDate: 'asc' },
      });

      const buckets = new Map<string, { period: string; invoices: number; subtotal: number; tax: number; total: number; cost: number; profit: number }>();
      for (const inv of invoices) {
        const d = new Date(inv.invoiceDate);
        let key = d.toISOString().slice(0, 10);
        if (reportType === 'monthly-sales') key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (reportType === 'yearly-sales') key = String(d.getFullYear());
        if (reportType === 'weekly-sales') {
          const temp = new Date(d);
          temp.setDate(temp.getDate() - temp.getDay());
          key = `Week of ${temp.toISOString().slice(0, 10)}`;
        }
        const cost = inv.items.reduce((s, i) => s + toNumber(i.purchasePrice) * i.quantity, 0);
        const cur = buckets.get(key) || { period: key, invoices: 0, subtotal: 0, tax: 0, total: 0, cost: 0, profit: 0 };
        cur.invoices += 1;
        cur.subtotal = round2(cur.subtotal + toNumber(inv.taxableTotal));
        cur.tax = round2(cur.tax + toNumber(inv.taxTotal));
        cur.total = round2(cur.total + toNumber(inv.grandTotal));
        cur.cost = round2(cur.cost + cost);
        cur.profit = round2(cur.total - cur.tax - cur.cost);
        buckets.set(key, cur);
      }

      return {
        title: `${reportType.replace('-', ' ').toUpperCase()} Report`,
        columns: ['Period', 'Invoices', 'Taxable', 'GST', 'Total Sales', 'Est. Cost', 'Est. Profit'],
        rows: Array.from(buckets.values()).map((b) => [b.period, b.invoices, b.subtotal, b.tax, b.total, b.cost, b.profit]),
      };
    }

    case 'product-sales': {
      const items = await prisma.invoiceItem.findMany({
        where: {
          invoice: {
            branchId,
            status: 'FINALIZED',
            invoiceType: { in: ['SALE', 'SERVICE'] },
            invoiceDate: { gte: start, lte: end },
          },
          ...(filters.productId ? { productId: filters.productId } : {}),
        },
        include: { product: { include: { category: true } } },
      });
      const map = new Map<string, { sku: string; name: string; category: string; qty: number; revenue: number; cost: number; profit: number }>();
      for (const item of items) {
        if (filters.categoryId && item.product?.categoryId !== filters.categoryId) continue;
        const key = item.productId || item.itemName;
        const cur = map.get(key) || {
          sku: item.product?.sku || 'CUSTOM',
          name: item.itemName,
          category: item.product?.category?.name || 'Service',
          qty: 0,
          revenue: 0,
          cost: 0,
          profit: 0,
        };
        cur.qty += item.quantity;
        cur.revenue = round2(cur.revenue + toNumber(item.lineTotal));
        cur.cost = round2(cur.cost + toNumber(item.purchasePrice) * item.quantity);
        cur.profit = round2(cur.revenue - cur.cost);
        map.set(key, cur);
      }
      return {
        title: 'Product-wise Sales & Margin Report',
        columns: ['SKU', 'Product', 'Category', 'Qty Sold', 'Revenue', 'Cost', 'Gross Profit'],
        rows: Array.from(map.values()).map((r) => [r.sku, r.name, r.category, r.qty, r.revenue, r.cost, r.profit]),
      };
    }

    case 'category-sales': {
      const items = await prisma.invoiceItem.findMany({
        where: {
          invoice: { branchId, status: 'FINALIZED', invoiceDate: { gte: start, lte: end } },
        },
        include: { product: { include: { category: true } } },
      });
      const map = new Map<string, { category: string; qty: number; revenue: number; tax: number }>();
      for (const item of items) {
        const cat = item.product?.category?.name || 'Service / Custom';
        const cur = map.get(cat) || { category: cat, qty: 0, revenue: 0, tax: 0 };
        cur.qty += item.quantity;
        cur.revenue = round2(cur.revenue + toNumber(item.lineTotal));
        cur.tax = round2(cur.tax + toNumber(item.taxAmount));
        map.set(cat, cur);
      }
      return {
        title: 'Category-wise Sales Report',
        columns: ['Category', 'Units Sold', 'Total Revenue', 'GST Collected'],
        rows: Array.from(map.values()).map((r) => [r.category, r.qty, r.revenue, r.tax]),
      };
    }

    case 'profit-margin': {
      const invoices = await prisma.invoice.findMany({
        where: { branchId, status: 'FINALIZED', invoiceType: { in: ['SALE', 'SERVICE'] }, invoiceDate: { gte: start, lte: end } },
        include: { items: true, customer: true },
        orderBy: { invoiceDate: 'desc' },
      });
      return {
        title: 'Profit & Margin Report',
        columns: ['Invoice #', 'Date', 'Customer', 'Taxable Sales', 'Cost of Goods', 'Net Profit', 'Margin %'],
        rows: invoices.map((inv) => {
          const taxable = toNumber(inv.taxableTotal);
          const cost = round2(inv.items.reduce((s, i) => s + toNumber(i.purchasePrice) * i.quantity, 0));
          const profit = round2(taxable - cost);
          const margin = taxable > 0 ? round2((profit / taxable) * 100) : 0;
          return [inv.invoiceNumber, new Date(inv.invoiceDate).toLocaleDateString(), inv.customer.name, taxable, cost, profit, `${margin}%`];
        }),
      };
    }

    case 'purchase': {
      const purchases = await prisma.purchaseInvoice.findMany({
        where: { branchId, purchaseDate: { gte: start, lte: end } },
        include: { supplier: true },
        orderBy: { purchaseDate: 'desc' },
      });
      return {
        title: 'Purchase Report',
        columns: ['Purchase #', 'Date', 'Supplier', 'Bill No', 'Subtotal', 'Tax', 'Grand Total', 'Paid', 'Balance'],
        rows: purchases.map((p) => [
          p.purchaseNumber,
          new Date(p.purchaseDate).toLocaleDateString(),
          p.supplier.name,
          p.supplierBillNo || '-',
          toNumber(p.subtotal),
          toNumber(p.taxTotal),
          toNumber(p.grandTotal),
          toNumber(p.paidAmount),
          toNumber(p.balanceDue),
        ]),
      };
    }

    case 'inventory':
    case 'stock-valuation':
    case 'low-stock': {
      const products = await prisma.product.findMany({
        where: {
          branchId,
          status: 'ACTIVE',
          ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
        },
        include: { category: true, brand: true },
        orderBy: { name: 'asc' },
      });
      const filtered = reportType === 'low-stock' ? products.filter((p) => p.stockQty <= p.minStockThreshold) : products;
      return {
        title:
          reportType === 'low-stock'
            ? 'Low Stock & Out of Stock Report'
            : reportType === 'stock-valuation'
              ? 'Inventory Stock Valuation Report'
              : 'Inventory Summary Report',
        columns: ['SKU', 'Product', 'Category', 'Stock Qty', 'Min Threshold', 'Purchase Price', 'Selling Price', 'Stock Value'],
        rows: filtered.map((p) => [
          p.sku,
          p.name,
          p.category.name,
          p.stockQty,
          p.minStockThreshold,
          toNumber(p.purchasePrice),
          toNumber(p.sellingPrice),
          round2(p.stockQty * toNumber(p.purchasePrice)),
        ]),
      };
    }

    case 'customer':
    case 'customer-outstanding': {
      const customers = await prisma.customer.findMany({
        where: { branchId, isActive: true, ...(filters.customerId ? { id: filters.customerId } : {}) },
        include: { invoices: { where: { status: 'FINALIZED' } } },
        orderBy: { name: 'asc' },
      });
      const rows = customers
        .map((c) => {
          const totalPurchased = round2(c.invoices.reduce((s, i) => s + toNumber(i.grandTotal), 0));
          const outstanding = round2(c.invoices.reduce((s, i) => s + toNumber(i.balanceDue), 0));
          return { name: c.name, mobile: c.mobile, type: c.customerType, count: c.invoices.length, totalPurchased, outstanding };
        })
        .filter((r) => (reportType === 'customer-outstanding' ? r.outstanding > 0 : true));
      return {
        title: reportType === 'customer-outstanding' ? 'Customer Outstanding Report' : 'Customer Purchase Summary Report',
        columns: ['Customer', 'Mobile', 'Type', 'Invoices', 'Total Purchased', 'Outstanding Balance'],
        rows: rows.map((r) => [r.name, r.mobile, r.type, r.count, r.totalPurchased, r.outstanding]),
      };
    }

    case 'supplier-outstanding': {
      const suppliers = await prisma.supplier.findMany({
        where: { branchId, isActive: true },
        include: { purchaseInvoices: { where: { status: 'RECEIVED' } } },
      });
      const rows = suppliers
        .map((s) => {
          const total = round2(s.purchaseInvoices.reduce((a, p) => a + toNumber(p.grandTotal), 0));
          const due = round2(s.purchaseInvoices.reduce((a, p) => a + toNumber(p.balanceDue), 0));
          return [s.name, s.mobile, s.purchaseInvoices.length, total, due];
        })
        .filter((r) => Number(r[4]) > 0);
      return {
        title: 'Supplier Outstanding Report',
        columns: ['Supplier', 'Mobile', 'Purchases', 'Total Billed', 'Pending Payable'],
        rows,
      };
    }

    case 'payments': {
      const payments = await prisma.payment.findMany({
        where: { branchId, paymentDate: { gte: start, lte: end } },
        include: { customer: true, supplier: true },
        orderBy: { paymentDate: 'desc' },
      });
      return {
        title: 'Payments Ledger Report',
        columns: ['Payment #', 'Date', 'Direction', 'Category', 'Method', 'Party', 'Amount', 'Reference'],
        rows: payments.map((p) => [
          p.paymentNumber,
          new Date(p.paymentDate).toLocaleString(),
          p.direction,
          p.category,
          p.paymentMethod,
          p.customer?.name || p.supplier?.name || '-',
          toNumber(p.amount),
          p.referenceNo || '-',
        ]),
      };
    }

    case 'expenses': {
      const expenses = await prisma.expense.findMany({
        where: { branchId, expenseDate: { gte: start, lte: end } },
        include: { category: true },
        orderBy: { expenseDate: 'desc' },
      });
      return {
        title: 'Business Expenses Report',
        columns: ['Expense #', 'Date', 'Category', 'Title', 'Method', 'Amount'],
        rows: expenses.map((e) => [
          e.expenseNumber,
          new Date(e.expenseDate).toLocaleDateString(),
          e.category.name,
          e.title,
          e.paymentMethod,
          toNumber(e.amount),
        ]),
      };
    }

    case 'gst': {
      const invoices = await prisma.invoice.findMany({
        where: { branchId, status: 'FINALIZED', isGst: true, invoiceDate: { gte: start, lte: end } },
        include: { customer: true },
        orderBy: { invoiceDate: 'desc' },
      });
      return {
        title: 'GST Tax Summary Report',
        columns: ['Invoice #', 'Date', 'Customer', 'Customer GSTIN', 'Supply Type', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total Tax', 'Grand Total'],
        rows: invoices.map((i) => [
          i.invoiceNumber,
          new Date(i.invoiceDate).toLocaleDateString(),
          i.customer.name,
          i.customer.gstin || '-',
          i.supplyType,
          toNumber(i.taxableTotal),
          toNumber(i.cgstTotal),
          toNumber(i.sgstTotal),
          toNumber(i.igstTotal),
          toNumber(i.taxTotal),
          toNumber(i.grandTotal),
        ]),
      };
    }

    case 'repair-jobs': {
      const jobs = await prisma.repairJob.findMany({
        where: { branchId, receivedAt: { gte: start, lte: end } },
        include: { customer: true, technician: true },
        orderBy: { receivedAt: 'desc' },
      });
      return {
        title: 'Mobile Repair Jobs Report',
        columns: ['Job #', 'Received', 'Customer', 'Device', 'IMEI', 'Technician', 'Status', 'Final Total'],
        rows: jobs.map((j) => [
          j.jobNumber,
          new Date(j.receivedAt).toLocaleDateString(),
          j.customer.name,
          `${j.deviceBrand} ${j.deviceModel}`,
          j.imei || '-',
          j.technician?.fullName || 'Unassigned',
          j.status,
          toNumber(j.finalTotal || j.estimatedCost),
        ]),
      };
    }

    case 'technician-performance': {
      const jobs = await prisma.repairJob.findMany({
        where: { branchId, receivedAt: { gte: start, lte: end }, technicianId: { not: null } },
        include: { technician: true },
      });
      const techMap = new Map<string, { name: string; total: number; delivered: number; active: number; revenue: number }>();
      for (const j of jobs) {
        if (!j.technician) continue;
        const cur = techMap.get(j.technician.id) || { name: j.technician.fullName, total: 0, delivered: 0, active: 0, revenue: 0 };
        cur.total += 1;
        if (j.status === 'DELIVERED') {
          cur.delivered += 1;
          cur.revenue = round2(cur.revenue + toNumber(j.finalTotal));
        } else if (j.status !== 'CANCELLED') {
          cur.active += 1;
        }
        techMap.set(j.technician.id, cur);
      }
      return {
        title: 'Technician Performance Report',
        columns: ['Technician', 'Total Jobs', 'Delivered', 'Active', 'Service Revenue'],
        rows: Array.from(techMap.values()).map((t) => [t.name, t.total, t.delivered, t.active, t.revenue]),
      };
    }

    case 'stock-aging': {
      const products = await prisma.product.findMany({
        where: { branchId, status: 'ACTIVE', stockQty: { gt: 0 } },
        include: {
          category: true,
          stockMovements: {
            where: { quantityChange: { gt: 0 } },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: { createdAt: 'asc' },
      });
      const nowMs = Date.now();
      return {
        title: 'Stock Aging Report',
        columns: ['SKU', 'Product', 'Category', 'Stock Qty', 'Stock Value', 'Days Since Last Inward', 'Age Bucket'],
        rows: products.map((p) => {
          const refDate = p.stockMovements[0]?.createdAt || p.createdAt;
          const ageDays = Math.max(0, Math.floor((nowMs - new Date(refDate).getTime()) / 86400000));
          const bucket = ageDays <= 30 ? '0-30 Days' : ageDays <= 60 ? '31-60 Days' : ageDays <= 90 ? '61-90 Days' : '90+ Days';
          return [p.sku, p.name, p.category.name, p.stockQty, round2(p.stockQty * toNumber(p.purchasePrice)), ageDays, bucket];
        }),
      };
    }

    case 'service-profitability': {
      const jobs = await prisma.repairJob.findMany({
        where: { branchId, receivedAt: { gte: start, lte: end }, isBilled: true },
        include: { customer: true, parts: true },
        orderBy: { receivedAt: 'desc' },
      });
      return {
        title: 'Service Profitability Report',
        columns: ['Job #', 'Customer', 'Device', 'Labour + Service', 'Parts Cost', 'Final Total', 'Net Profit'],
        rows: jobs.map((j) => {
          const partsCost = round2(j.parts.reduce((s, p) => s + toNumber(p.unitCost) * p.quantity, 0));
          const netRevenue = round2(toNumber(j.finalTotal) - toNumber(j.taxAmount));
          const profit = round2(netRevenue - partsCost);
          return [
            j.jobNumber,
            j.customer.name,
            `${j.deviceBrand} ${j.deviceModel}`,
            round2(toNumber(j.labourCharge) + toNumber(j.serviceCharge)),
            partsCost,
            toNumber(j.finalTotal),
            profit,
          ];
        }),
      };
    }

    case 'customer-insights': {
      const customers = await prisma.customer.findMany({
        where: { branchId, isActive: true, isWalkIn: false },
        include: {
          invoices: { where: { status: 'FINALIZED' }, orderBy: { invoiceDate: 'desc' } },
          _count: { select: { repairJobs: true } },
        },
      });
      return {
        title: 'Customer Purchase Insights Report',
        columns: ['Customer', 'Mobile', 'Invoices', 'Repair Jobs', 'Total Spent', 'Avg Bill Value', 'Outstanding'],
        rows: customers.map((c) => {
          const spent = round2(c.invoices.reduce((s, i) => s + toNumber(i.grandTotal), 0));
          const due = round2(c.invoices.reduce((s, i) => s + toNumber(i.balanceDue), 0));
          const avg = c.invoices.length > 0 ? round2(spent / c.invoices.length) : 0;
          return [c.name, c.mobile, c.invoices.length, c._count.repairJobs, spent, avg, due];
        }),
      };
    }

    case 'supplier-payments': {
      const suppliers = await prisma.supplier.findMany({
        where: { branchId, isActive: true },
        include: { purchaseInvoices: true },
      });
      return {
        title: 'Supplier Payment Tracking Report',
        columns: ['Supplier', 'Mobile', 'Purchases', 'Total Billed', 'Paid', 'Pending Payable'],
        rows: suppliers.map((s) => {
          const billed = round2(s.purchaseInvoices.reduce((acc, p) => acc + toNumber(p.grandTotal), 0));
          const paid = round2(s.purchaseInvoices.reduce((acc, p) => acc + toNumber(p.paidAmount), 0));
          const due = round2(s.purchaseInvoices.reduce((acc, p) => acc + toNumber(p.balanceDue), 0));
          return [s.name, s.mobile, s.purchaseInvoices.length, billed, paid, due];
        }),
      };
    }

    default:
      return {
        title: 'Report',
        columns: ['Info'],
        rows: [['Unknown report type requested.']],
      };
  }
}

export async function exportReportToExcel(
  title: string,
  columns: string[],
  rows: Array<Array<string | number>>
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Report');
  sheet.addRow([title]);
  sheet.addRow([`Generated: ${new Date().toLocaleString()}`]);
  sheet.addRow([]);
  const headerRow = sheet.addRow(columns);
  headerRow.font = { bold: true };
  rows.forEach((r) => sheet.addRow(r));
  sheet.columns.forEach((col) => {
    col.width = 18;
  });
  const arrayBuf = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}

export function exportReportToCsv(columns: string[], rows: Array<Array<string | number>>): string {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [columns.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}
