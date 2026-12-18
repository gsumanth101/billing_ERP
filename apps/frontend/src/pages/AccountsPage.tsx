import React, { useEffect, useState } from 'react';
import {
  Chip,
  Grid2 as Grid,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Landmark, TrendingUp, Wallet } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { DataColumn, DataTable } from '../components/DataTable';

export const AccountsPage: React.FC<{ initialTab?: number }> = ({ initialTab = 0 }) => {
  const branchId = useAppStore((s) => s.branchId);
  const currency = useAppStore((s) => s.settings?.currencySymbol || '₹');
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
  const todayStr = today.toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(todayStr);
  const [tab, setTab] = useState(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['accounts-summary', branchId, startDate, endDate],
    queryFn: async () => (await apiClient.get(`/accounts/summary?startDate=${startDate}&endDate=${endDate}`)).data.data,
  });

  const summary = data?.summary;
  const receivables: any[] = data?.receivables || [];
  const payables: any[] = data?.payables || [];
  const cashbook: any[] = data?.cashbook || [];

  const fmt = (n: number | undefined) =>
    `${currency}${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const recCols: DataColumn<any>[] = [
    { id: 'invoiceNumber', label: 'Invoice #', sortable: true, sortValue: (r) => r.invoiceNumber, exportValue: (r) => r.invoiceNumber, render: (r) => <Typography variant="body2" fontWeight={700}>{r.invoiceNumber}</Typography> },
    { id: 'date', label: 'Date', sortable: true, sortValue: (r) => new Date(r.invoiceDate).getTime(), exportValue: (r) => new Date(r.invoiceDate).toLocaleDateString('en-IN'), render: (r) => new Date(r.invoiceDate).toLocaleDateString('en-IN') },
    { id: 'customer', label: 'Customer', exportValue: (r) => `${r.customerName} (${r.customerMobile})`, render: (r) => r.customerName },
    { id: 'mobile', label: 'Mobile', exportValue: (r) => r.customerMobile, render: (r) => r.customerMobile },
    { id: 'total', label: 'Total', align: 'right', exportValue: (r) => Number(r.grandTotal), render: (r) => <span className="tabular-nums">{fmt(r.grandTotal)}</span> },
    { id: 'paid', label: 'Paid', align: 'right', exportValue: (r) => Number(r.paidAmount), render: (r) => <span className="tabular-nums">{fmt(r.paidAmount)}</span> },
    { id: 'due', label: 'Balance Due', align: 'right', sortable: true, sortValue: (r) => Number(r.balanceDue), exportValue: (r) => Number(r.balanceDue), render: (r) => <Typography variant="body2" fontWeight={700} color="error.main" className="tabular-nums">{fmt(r.balanceDue)}</Typography> },
    { id: 'status', label: 'Status', exportValue: (r) => r.paymentStatus, render: (r) => <Chip size="small" label={r.paymentStatus} color={r.paymentStatus === 'PARTIAL' ? 'warning' : 'error'} /> },
  ];

  const payCols: DataColumn<any>[] = [
    { id: 'purchaseNumber', label: 'Purchase #', sortable: true, sortValue: (p) => p.purchaseNumber, exportValue: (p) => p.purchaseNumber, render: (p) => <Typography variant="body2" fontWeight={700}>{p.purchaseNumber}</Typography> },
    { id: 'supplierBillNo', label: 'Supplier Bill', exportValue: (p) => p.supplierBillNo || '-', render: (p) => p.supplierBillNo || '-' },
    { id: 'date', label: 'Date', sortable: true, sortValue: (p) => new Date(p.purchaseDate).getTime(), exportValue: (p) => new Date(p.purchaseDate).toLocaleDateString('en-IN'), render: (p) => new Date(p.purchaseDate).toLocaleDateString('en-IN') },
    { id: 'supplier', label: 'Supplier', exportValue: (p) => p.supplierName, render: (p) => p.supplierName },
    { id: 'total', label: 'Total', align: 'right', exportValue: (p) => Number(p.grandTotal), render: (p) => <span className="tabular-nums">{fmt(p.grandTotal)}</span> },
    { id: 'paid', label: 'Paid', align: 'right', exportValue: (p) => Number(p.paidAmount), render: (p) => <span className="tabular-nums">{fmt(p.paidAmount)}</span> },
    { id: 'due', label: 'Balance Payable', align: 'right', sortable: true, sortValue: (p) => Number(p.balanceDue), exportValue: (p) => Number(p.balanceDue), render: (p) => <Typography variant="body2" fontWeight={700} color="error.main" className="tabular-nums">{fmt(p.balanceDue)}</Typography> },
    { id: 'status', label: 'Status', exportValue: (p) => p.paymentStatus, render: (p) => <Chip size="small" label={p.paymentStatus} color={p.paymentStatus === 'PARTIAL' ? 'warning' : 'error'} /> },
  ];

  const cashCols: DataColumn<any>[] = [
    { id: 'date', label: 'Date', sortable: true, sortValue: (e) => new Date(e.date).getTime(), exportValue: (e) => new Date(e.date).toLocaleDateString('en-IN'), render: (e) => new Date(e.date).toLocaleDateString('en-IN') },
    { id: 'ref', label: 'Ref #', exportValue: (e) => e.ref, render: (e) => <Typography variant="body2" fontWeight={600}>{e.ref}</Typography> },
    {
      id: 'type',
      label: 'Type',
      exportValue: (e) => e.type,
      render: (e) => (
        <Chip
          size="small"
          label={e.type}
          color={e.type === 'INFLOW' ? 'success' : e.type === 'EXPENSE' ? 'warning' : 'error'}
          variant="outlined"
        />
      ),
    },
    { id: 'party', label: 'Party / Particulars', exportValue: (e) => e.party, render: (e) => e.party },
    { id: 'method', label: 'Method', exportValue: (e) => e.method, render: (e) => e.method },
    { id: 'inflow', label: 'Credit (+)', align: 'right', exportValue: (e) => Number(e.inflow || 0), render: (e) => <Typography variant="body2" className="tabular-nums" sx={{ color: 'success.main' }}>{e.inflow > 0 ? fmt(e.inflow) : '-'}</Typography> },
    { id: 'outflow', label: 'Debit (-)', align: 'right', exportValue: (e) => Number(e.outflow || 0), render: (e) => <Typography variant="body2" className="tabular-nums" sx={{ color: 'error.main' }}>{e.outflow > 0 ? fmt(e.outflow) : '-'}</Typography> },
    { id: 'runningBalance', label: 'Net Balance', align: 'right', exportValue: (e) => Number(e.runningBalance), render: (e) => <Typography variant="body2" fontWeight={700} className="tabular-nums">{fmt(e.runningBalance)}</Typography> },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title={tab === 3 ? 'Cashbook Ledger' : 'Financial Accounts & Ledger'}
        subtitle="Customer receivables, supplier payables, chronological cashbook, Profit & Loss, and GST reconciliation"
        actions={
          <Stack direction="row" spacing={1.25}>
            <TextField type="date" size="small" label="From" value={startDate} onChange={(e) => setStartDate(e.target.value)} InputLabelProps={{ shrink: true }} />
            <TextField type="date" size="small" label="To" value={endDate} onChange={(e) => setEndDate(e.target.value)} InputLabelProps={{ shrink: true }} />
          </Stack>
        }
      />

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2.4 }}>
          <StatCard loading={isLoading} label="Accounts Receivable" value={fmt(summary?.totalReceivables)} icon={<ArrowDownLeft size={20} />} color="#D97706" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2.4 }}>
          <StatCard loading={isLoading} label="Accounts Payable" value={fmt(summary?.totalPayables)} icon={<ArrowUpRight size={20} />} color="#DC2626" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2.4 }}>
          <StatCard loading={isLoading} label="Net Cash Flow" value={fmt(summary?.netCashFlow)} icon={<Wallet size={20} />} color="#0891B2" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 6, lg: 2.4 }}>
          <StatCard loading={isLoading} label="Net Profit (Period)" value={fmt(summary?.netProfit)} icon={<TrendingUp size={20} />} color="#059669" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 6, lg: 2.4 }}>
          <StatCard loading={isLoading} label="Net GST Payable" value={fmt(summary?.netGstLiability)} icon={<Landmark size={20} />} color="#4F46E5" />
        </Grid>
      </Grid>

      <GlassCard sx={{ px: 2, pt: 1 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab label="Profit & Loss + GST Summary" />
          <Tab label={`Accounts Receivable (${receivables.length})`} />
          <Tab label={`Accounts Payable (${payables.length})`} />
          <Tab label={`Cashbook Ledger (${cashbook.length})`} />
        </Tabs>
      </GlassCard>

      {tab === 0 && (
        <GlassCard sx={{ p: 3 }}>
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Typography variant="h6" mb={1.5}>Profit &amp; Loss Statement (Selected Period)</Typography>
              <Table size="small">
                <TableBody>
                  <TableRow><TableCell>Gross Sales (incl. GST)</TableCell><TableCell align="right" className="tabular-nums">{fmt(summary?.grossSales)}</TableCell></TableRow>
                  <TableRow><TableCell>Less: Output GST Collected</TableCell><TableCell align="right" className="tabular-nums">- {fmt(summary?.outputGst)}</TableCell></TableRow>
                  <TableRow><TableCell>Less: Cost of Goods Sold (COGS)</TableCell><TableCell align="right" className="tabular-nums">- {fmt(summary?.estimatedCogs)}</TableCell></TableRow>
                  <TableRow><TableCell><strong>Gross Profit</strong></TableCell><TableCell align="right" className="tabular-nums"><strong>{fmt(summary?.grossProfit)}</strong></TableCell></TableRow>
                  <TableRow><TableCell>Less: Operating Expenses</TableCell><TableCell align="right" className="tabular-nums">- {fmt(summary?.totalExpenses)}</TableCell></TableRow>
                  <TableRow>
                    <TableCell><strong>Net Business Profit</strong></TableCell>
                    <TableCell align="right" className="tabular-nums">
                      <Chip size="small" color={(summary?.netProfit ?? 0) >= 0 ? 'success' : 'error'} label={fmt(summary?.netProfit)} />
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </Grid>

            <Grid size={{ xs: 12, md: 6 }}>
              <Typography variant="h6" mb={1.5}>GST &amp; Cashflow Summary</Typography>
              <Table size="small">
                <TableBody>
                  <TableRow><TableCell>Output GST (on Sales &amp; Servicing)</TableCell><TableCell align="right" className="tabular-nums">{fmt(summary?.outputGst)}</TableCell></TableRow>
                  <TableRow><TableCell>Input GST Credit (on Purchases)</TableCell><TableCell align="right" className="tabular-nums">- {fmt(summary?.inputGst)}</TableCell></TableRow>
                  <TableRow><TableCell><strong>Net GST Liability</strong></TableCell><TableCell align="right" className="tabular-nums"><strong>{fmt(summary?.netGstLiability)}</strong></TableCell></TableRow>
                  <TableRow><TableCell>Total Cash / Bank Inflow</TableCell><TableCell align="right" className="tabular-nums">{fmt(summary?.cashInflow)}</TableCell></TableRow>
                  <TableRow><TableCell>Total Cash / Bank Outflow</TableCell><TableCell align="right" className="tabular-nums">- {fmt(summary?.cashOutflow)}</TableCell></TableRow>
                  <TableRow><TableCell><strong>Total Purchases Recorded</strong></TableCell><TableCell align="right" className="tabular-nums">{fmt(summary?.totalPurchases)}</TableCell></TableRow>
                </TableBody>
              </Table>
            </Grid>
          </Grid>
        </GlassCard>
      )}

      {tab === 1 && (
        <DataTable
          rows={receivables}
          columns={recCols}
          getRowId={(r) => r.id}
          loading={isLoading}
          isError={isError}
          onRetry={() => refetch()}
          searchKeys={(r) => `${r.invoiceNumber} ${r.customerName} ${r.customerMobile}`}
          searchPlaceholder="Search customer or invoice #..."
          exportTitle="Accounts Receivable"
          exportFileName="mobileshop-receivables"
          emptyIllustration="accounts"
          emptyTitle="No pending customer dues"
          emptyDescription="All customer invoices are currently settled."
        />
      )}

      {tab === 2 && (
        <DataTable
          rows={payables}
          columns={payCols}
          getRowId={(p) => p.id}
          loading={isLoading}
          isError={isError}
          onRetry={() => refetch()}
          searchKeys={(p) => `${p.purchaseNumber} ${p.supplierName} ${p.supplierBillNo || ''}`}
          searchPlaceholder="Search supplier or purchase #..."
          exportTitle="Accounts Payable"
          exportFileName="mobileshop-payables"
          emptyIllustration="suppliers"
          emptyTitle="No pending supplier payables"
          emptyDescription="All supplier purchase bills are settled."
        />
      )}

      {tab === 3 && (
        <DataTable
          rows={cashbook}
          columns={cashCols}
          getRowId={(e) => e.id}
          loading={isLoading}
          isError={isError}
          onRetry={() => refetch()}
          searchKeys={(e) => `${e.ref} ${e.party} ${e.method} ${e.type}`}
          searchPlaceholder="Search cashbook ref, party, or method..."
          exportTitle="Cashbook Ledger"
          exportFileName="mobileshop-cashbook"
          emptyIllustration="accounts"
          emptyTitle="No cashbook entries in selected period"
          emptyDescription="Payments and expenses in this date range will appear here chronologically."
        />
      )}
    </Stack>
  );
};
