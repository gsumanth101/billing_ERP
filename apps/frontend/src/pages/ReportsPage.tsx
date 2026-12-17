import React, { useState } from 'react';
import {
  Box,
  Button,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { apiClient, getApiBaseUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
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
  { id: 'low-stock', label: 'Low Stock & Out of Stock' },
  { id: 'customer', label: 'Customer Purchase Report' },
  { id: 'customer-outstanding', label: 'Customer Outstanding' },
  { id: 'supplier-outstanding', label: 'Supplier Outstanding' },
  { id: 'payments', label: 'Payment Transactions Report' },
  { id: 'expenses', label: 'Expense Report' },
  { id: 'gst', label: 'GST Tax Summary Report' },
  { id: 'repair-jobs', label: 'Repair Jobs Report' },
  { id: 'technician-performance', label: 'Technician Performance' },
];

export const ReportsPage: React.FC = () => {
  const { branchId, token } = useAppStore();
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
  const todayStr = today.toISOString().slice(0, 10);

  const [reportType, setReportType] = useState('daily-sales');
  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(todayStr);

  const { data: report } = useQuery({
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

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} gap={2}>
        <Box>
          <Typography variant="h4">Reports & Analytics</Typography>
          <Typography variant="body2" color="text.secondary">
            Real-time financial, GST, stock, customer, and service center analytics with PDF, Excel, and CSV export
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} flexWrap="wrap">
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
        </Stack>
      </Stack>

      <GlassCard sx={{ p: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            select
            size="small"
            label="Select Report"
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            sx={{ minWidth: 280 }}
          >
            {REPORT_TYPES.map((rt) => (
              <MenuItem key={rt.id} value={rt.id}>{rt.label}</MenuItem>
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

      <GlassCard sx={{ p: 2, overflowX: 'auto' }}>
        <Typography variant="h6" mb={1.5}>{report?.title || 'Report'}</Typography>
        <Table size="small">
          <TableHead>
            <TableRow>
              {(report?.columns || []).map((col: string) => (
                <TableCell key={col}>{col}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {(report?.rows || []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={report?.columns?.length || 1} align="center">
                  No records match the selected filters.
                </TableCell>
              </TableRow>
            ) : (
              (report?.rows || []).map((row: Array<string | number>, idx: number) => (
                <TableRow key={idx} hover>
                  {row.map((cell, cIdx) => (
                    <TableCell key={cIdx} className="tabular-nums">
                      {cell}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </GlassCard>
    </Stack>
  );
};
