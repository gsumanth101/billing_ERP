import React, { useMemo, useState } from 'react';
import { Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { apiClient, getApiBaseUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { DataColumn, DataTable } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { GlassCard } from '../components/GlassCard';

const REPORT_TYPES = [
  { id: 'daily-sales', label: 'Daily Sales Report' },
  { id: 'weekly-sales', label: 'Weekly Sales Report' },
  { id: 'monthly-sales', label: 'Monthly Sales Report' },
  { id: 'yearly-sales', label: 'Yearly Sales Report' },
  { id: 'product-sales', label: 'Product-wise Sales & Margin' },
  { id: 'category-sales', label: 'Category-wise Sales' },
  { id: 'profit-margin', label: 'Invoice Profit & Margin' },
  { id: 'purchase', label: 'Purchase Report' },
  { id: 'inventory', label: 'Inventory Summary' },
  { id: 'stock-valuation', label: 'Stock Valuation Report' },
  { id: 'stock-aging', label: 'Stock Aging Analysis' },
  { id: 'low-stock', label: 'Low Stock & Out of Stock' },
  { id: 'customer', label: 'Customer Purchase Report' },
  { id: 'customer-insights', label: 'Customer Purchase Insights' },
  { id: 'customer-outstanding', label: 'Customer Outstanding' },
  { id: 'supplier-outstanding', label: 'Supplier Outstanding' },
  { id: 'supplier-payments', label: 'Supplier Payment Tracking' },
  { id: 'payments', label: 'Payment Transactions Report' },
  { id: 'expenses', label: 'Expense Report' },
  { id: 'gst', label: 'GST Tax Summary Report' },
  { id: 'repair-jobs', label: 'Repair Jobs Report' },
  { id: 'service-profitability', label: 'Service & Repair Profitability' },
  { id: 'technician-performance', label: 'Technician Performance' },
];

interface ReportRow {
  id: string;
  cells: Array<string | number>;
}

export const ReportsPage: React.FC = () => {
  const { branchId, token } = useAppStore();
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
  const todayStr = today.toISOString().slice(0, 10);

  const [reportType, setReportType] = useState('daily-sales');
  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(todayStr);
  const [search, setSearch] = useState('');

  const { data: report, isLoading, isError, refetch } = useQuery({
    queryKey: ['report', reportType, branchId, startDate, endDate],
    queryFn: async () =>
      (await apiClient.get(`/reports/${reportType}?startDate=${startDate}&endDate=${endDate}`)).data.data,
  });

  const exportUrl = (format: 'pdf' | 'xlsx' | 'csv') =>
    `${getApiBaseUrl()}/reports/${reportType}/export?format=${format}&startDate=${startDate}&endDate=${endDate}&token=${encodeURIComponent(token || '')}`;

  const handlePrint = () => {
    const url = exportUrl('pdf');
    if (window.electronAPI?.printPdfUrl) {
      window.electronAPI.printPdfUrl(url, { paperSize: 'A4', silent: false });
    } else {
      window.open(url, '_blank');
    }
  };

  const rows: ReportRow[] = useMemo(() => {
    const allRows = ((report?.rows || []) as Array<Array<string | number>>).map((cells, idx) => ({
      id: `${reportType}-${idx}`,
      cells,
    }));
    const q = search.trim().toLowerCase();
    if (!q) return allRows;
    return allRows.filter((r) => r.cells.join(' ').toLowerCase().includes(q));
  }, [report?.rows, reportType, search]);

  const columns: DataColumn<ReportRow>[] = useMemo(() => {
    const cols: string[] = report?.columns || [];
    const sample = rows[0]?.cells || [];
    return cols.map((col, cIdx) => {
      const val = sample[cIdx];
      const isNumeric = typeof val === 'number' || (typeof val === 'string' && /^[₹\d.,-]+%?$/.test(val.trim()));
      return {
        id: `col_${cIdx}`,
        label: col,
        align: isNumeric ? 'right' : 'left',
        sortable: true,
        sortValue: (row) => row.cells[cIdx] ?? '',
        exportValue: (row) => row.cells[cIdx] ?? '',
        render: (row) => (
          <Typography variant="body2" className="tabular-nums" fontWeight={cIdx === 0 ? 600 : 400}>
            {row.cells[cIdx] ?? '—'}
          </Typography>
        ),
      };
    });
  }, [report?.columns, rows]);

  const activeLabel = REPORT_TYPES.find((r) => r.id === reportType)?.label || 'Report';

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Reports & Analytics"
        subtitle="Real-time financial, GST, stock aging, customer insights, and service profitability with PDF, Excel, and CSV export"
        badge={report?.title || activeLabel}
        actions={
          <>
            <Button size="small" variant="outlined" startIcon={<FileText size={15} />} href={exportUrl('pdf')} target="_blank">
              PDF
            </Button>
            <Button size="small" variant="outlined" startIcon={<FileSpreadsheet size={15} />} href={exportUrl('xlsx')} target="_blank">
              Excel
            </Button>
            <Button size="small" variant="outlined" startIcon={<Download size={15} />} href={exportUrl('csv')} target="_blank">
              CSV
            </Button>
            <Button size="small" variant="contained" startIcon={<Printer size={15} />} onClick={handlePrint}>
              Print
            </Button>
          </>
        }
      />

      <GlassCard sx={{ p: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} flexWrap="wrap" useFlexGap>
          <TextField
            select
            size="small"
            label="Select Report"
            value={reportType}
            onChange={(e) => {
              setReportType(e.target.value);
              setSearch('');
            }}
            sx={{ minWidth: { xs: '100%', sm: 300 } }}
          >
            {REPORT_TYPES.map((rt) => (
              <MenuItem key={rt.id} value={rt.id}>
                {rt.label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            type="date"
            label="Start Date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
          <TextField
            size="small"
            type="date"
            label="End Date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
        </Stack>
      </GlassCard>

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(r) => r.id}
        loading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        searchPlaceholder={`Search within ${activeLabel}...`}
        searchValue={search}
        onSearchChange={setSearch}
        searchKeys={(r) => r.cells.join(' ')}
        onExportExcel={() => window.open(exportUrl('xlsx'), '_blank')}
        onExportCsv={() => window.open(exportUrl('csv'), '_blank')}
        emptyIllustration="reports"
        emptyTitle="No report data available."
        emptyDescription="Reports will appear once you have business transactions in the selected date range."
        hasActiveFilter={Boolean(search)}
        onResetFilters={() => setSearch('')}
      />
    </Stack>
  );
};
