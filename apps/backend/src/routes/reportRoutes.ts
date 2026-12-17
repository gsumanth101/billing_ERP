import { Router } from 'express';
import { PERMISSIONS } from '@mobileshop/shared';
import { authenticate, requirePermission } from '../middleware/auth';
import {
  exportReportToCsv,
  exportReportToExcel,
  generateBusinessReport,
  getDashboardSummary,
} from '../services/reportService';
import { generateReportPdfBuffer } from '../services/pdfService';

const router = Router();
router.use(authenticate);

router.get('/dashboard', requirePermission(PERMISSIONS.DASHBOARD_VIEW), async (req, res, next) => {
  try {
    const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate) : undefined;
    const summary = await getDashboardSummary(req.user!.branchId, startDate, endDate);
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/:type', requirePermission(PERMISSIONS.REPORTS_VIEW), async (req, res, next) => {
  try {
    const report = await generateBusinessReport(String(req.params.type), req.user!.branchId, {
      startDate: req.query.startDate ? String(req.query.startDate) : undefined,
      endDate: req.query.endDate ? String(req.query.endDate) : undefined,
      categoryId: req.query.categoryId ? String(req.query.categoryId) : undefined,
      productId: req.query.productId ? String(req.query.productId) : undefined,
      customerId: req.query.customerId ? String(req.query.customerId) : undefined,
    });
    res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/:type/export', requirePermission(PERMISSIONS.REPORTS_EXPORT), async (req, res, next) => {
  try {
    const format = String(req.query.format || 'csv').toLowerCase();
    const report = await generateBusinessReport(String(req.params.type), req.user!.branchId, {
      startDate: req.query.startDate ? String(req.query.startDate) : undefined,
      endDate: req.query.endDate ? String(req.query.endDate) : undefined,
      categoryId: req.query.categoryId ? String(req.query.categoryId) : undefined,
      productId: req.query.productId ? String(req.query.productId) : undefined,
      customerId: req.query.customerId ? String(req.query.customerId) : undefined,
    });

    if (format === 'pdf') {
      const buf = await generateReportPdfBuffer(report.title, report.columns, report.rows);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${String(req.params.type)}.pdf"`);
      res.send(buf);
      return;
    }

    if (format === 'xlsx' || format === 'excel') {
      const buf = await exportReportToExcel(report.title, report.columns, report.rows);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${String(req.params.type)}.xlsx"`);
      res.send(buf);
      return;
    }

    const csv = exportReportToCsv(report.columns, report.rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${String(req.params.type)}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

export default router;
