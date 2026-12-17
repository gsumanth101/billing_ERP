import React, { useState } from 'react';
import {
  Box,
  Chip,
  Grid2 as Grid,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Landmark, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { usePagination } from '../hooks/usePagination';

export const AccountsPage: React.FC = () => {
  const branchId = useAppStore((s) => s.branchId);
  const currency = useAppStore((s) => s.settings?.currencySymbol || '₹');
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
  const todayStr = today.toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(todayStr);
  const [tab, setTab] = useState(0);

  const { data, isLoading } = useQuery({
    queryKey: ['accounts-summary', branchId, startDate, endDate],
    queryFn: async () => (await apiClient.get(`/accounts/summary?startDate=${startDate}&endDate=${endDate}`)).data.data,
  });

  const summary = data?.summary;
  const receivables: any[] = data?.receivables || [];
  const payables: any[] = data?.payables || [];
  const cashbook: any[] = data?.cashbook || [];

  const recPag = usePagination(receivables);
  const payPag = usePagination(payables);
  const cashPag = usePagination(cashbook);

  const fmt = (n: number | undefined) =>
    `${currency}${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const kpis = [
    { label: 'Accounts Receivable (Due from Customers)', value: fmt(summary?.totalReceivables), icon: <ArrowDownLeft size={20} />, color: '#D97706' },
    { label: 'Accounts Payable (Due to Suppliers)', value: fmt(summary?.totalPayables), icon: <ArrowUpRight size={20} />, color: '#DC2626' },
    { label: 'Net Cash Flow (Period)', value: fmt(summary?.netCashFlow), icon: <Wallet size={20} />, color: '#0891B2' },
    { label: 'Net Profit (Period)', value: fmt(summary?.netProfit), icon: <TrendingUp size={20} />, color: '#059669' },
    { label: 'Net GST Payable', value: fmt(summary?.netGstLiability), icon: <Landmark size={20} />, color: '#4F46E5' },
  ];

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={2}>
        <Box>
          <Typography variant="h4">Accounts & Financial Ledger</Typography>
          <Typography variant="body2" color="text.secondary">
            Customer receivables, supplier payables, cashbook, Profit &amp; Loss, and GST reconciliation
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5}>
          <TextField
            type="date"
            size="small"
            label="From"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
          <TextField
            type="date"
            size="small"
            label="To"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
        </Stack>
      </Stack>

      <Grid container spacing={2}>
        {kpis.map((k) => (
          <Grid key={k.label} size={{ xs: 12, sm: 6, md: 4, lg: 2.4 }}>
            <GlassCard sx={{ p: 2.25 }}>
              {isLoading ? (
                <Skeleton variant="rounded" height={54} />
              ) : (
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={600}>
                      {k.label}
                    </Typography>
                    <Typography variant="h6" className="tabular-nums" mt={0.5}>
                      {k.value}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      width: 38,
                      height: 38,
                      borderRadius: 2,
                      bgcolor: `${k.color}18`,
                      color: k.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {k.icon}
                  </Box>
                </Stack>
              )}
            </GlassCard>
          </Grid>
        ))}
      </Grid>

      <GlassCard sx={{ p: 2.5 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2.5 }}>
          <Tab label="Profit & Loss + GST Summary" />
          <Tab label={`Accounts Receivable (${receivables.length})`} />
          <Tab label={`Accounts Payable (${payables.length})`} />
          <Tab label={`Cashbook Ledger (${cashbook.length})`} />
        </Tabs>

        {tab === 0 && (
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Typography variant="h6" mb={1.5}>
                Profit &amp; Loss Statement (Selected Period)
              </Typography>
              <Table size="small">
                <TableBody>
                  <TableRow>
                    <TableCell>Gross Sales (incl. GST)</TableCell>
                    <TableCell align="right" className="tabular-nums">{fmt(summary?.grossSales)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Less: Output GST Collected</TableCell>
                    <TableCell align="right" className="tabular-nums">- {fmt(summary?.outputGst)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Less: Cost of Goods Sold (COGS)</TableCell>
                    <TableCell align="right" className="tabular-nums">- {fmt(summary?.estimatedCogs)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><strong>Gross Profit</strong></TableCell>
                    <TableCell align="right" className="tabular-nums"><strong>{fmt(summary?.grossProfit)}</strong></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Less: Operating Expenses</TableCell>
                    <TableCell align="right" className="tabular-nums">- {fmt(summary?.totalExpenses)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><strong>Net Business Profit</strong></TableCell>
                    <TableCell align="right" className="tabular-nums">
                      <Chip
                        size="small"
                        color={(summary?.netProfit ?? 0) >= 0 ? 'success' : 'error'}
                        label={fmt(summary?.netProfit)}
                      />
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </Grid>

            <Grid size={{ xs: 12, md: 6 }}>
              <Typography variant="h6" mb={1.5}>
                GST &amp; Cashflow Summary
              </Typography>
              <Table size="small">
                <TableBody>
                  <TableRow>
                    <TableCell>Output GST (on Sales &amp; Servicing)</TableCell>
                    <TableCell align="right" className="tabular-nums">{fmt(summary?.outputGst)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Input GST Credit (on Purchases)</TableCell>
                    <TableCell align="right" className="tabular-nums">- {fmt(summary?.inputGst)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><strong>Net GST Liability</strong></TableCell>
                    <TableCell align="right" className="tabular-nums"><strong>{fmt(summary?.netGstLiability)}</strong></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Total Cash / Bank Inflow</TableCell>
                    <TableCell align="right" className="tabular-nums">{fmt(summary?.cashInflow)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Total Cash / Bank Outflow (Suppliers + Expenses)</TableCell>
                    <TableCell align="right" className="tabular-nums">- {fmt(summary?.cashOutflow)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><strong>Total Purchases Recorded</strong></TableCell>
                    <TableCell align="right" className="tabular-nums">{fmt(summary?.totalPurchases)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </Grid>
          </Grid>
        )}

        {tab === 1 && (
          <>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Invoice #</TableCell>
                    <TableCell>Date</TableCell>
                    <TableCell>Customer</TableCell>
                    <TableCell>Mobile</TableCell>
                    <TableCell align="right">Invoice Total</TableCell>
                    <TableCell align="right">Paid</TableCell>
                    <TableCell align="right">Balance Due</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {recPag.pagedRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center">No pending customer dues</TableCell>
                    </TableRow>
                  ) : (
                    recPag.pagedRows.map((inv: any) => (
                      <TableRow key={inv.id} hover>
                        <TableCell>{inv.invoiceNumber}</TableCell>
                        <TableCell>{new Date(inv.invoiceDate).toLocaleDateString('en-IN')}</TableCell>
                        <TableCell>{inv.customerName}</TableCell>
                        <TableCell>{inv.customerMobile}</TableCell>
                        <TableCell align="right" className="tabular-nums">{fmt(inv.grandTotal)}</TableCell>
                        <TableCell align="right" className="tabular-nums">{fmt(inv.paidAmount)}</TableCell>
                        <TableCell align="right" className="tabular-nums"><strong>{fmt(inv.balanceDue)}</strong></TableCell>
                        <TableCell>
                          <Chip size="small" label={inv.paymentStatus} color={inv.paymentStatus === 'PARTIAL' ? 'warning' : 'error'} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={recPag.totalCount}
              page={recPag.page}
              rowsPerPage={recPag.rowsPerPage}
              onPageChange={recPag.onPageChange}
              onRowsPerPageChange={recPag.onRowsPerPageChange}
            />
          </>
        )}

        {tab === 2 && (
          <>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Purchase #</TableCell>
                    <TableCell>Supplier Bill</TableCell>
                    <TableCell>Date</TableCell>
                    <TableCell>Supplier</TableCell>
                    <TableCell align="right">Total</TableCell>
                    <TableCell align="right">Paid</TableCell>
                    <TableCell align="right">Balance Payable</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {payPag.pagedRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center">No pending supplier payables</TableCell>
                    </TableRow>
                  ) : (
                    payPag.pagedRows.map((p: any) => (
                      <TableRow key={p.id} hover>
                        <TableCell>{p.purchaseNumber}</TableCell>
                        <TableCell>{p.supplierBillNo || '-'}</TableCell>
                        <TableCell>{new Date(p.purchaseDate).toLocaleDateString('en-IN')}</TableCell>
                        <TableCell>{p.supplierName}</TableCell>
                        <TableCell align="right" className="tabular-nums">{fmt(p.grandTotal)}</TableCell>
                        <TableCell align="right" className="tabular-nums">{fmt(p.paidAmount)}</TableCell>
                        <TableCell align="right" className="tabular-nums"><strong>{fmt(p.balanceDue)}</strong></TableCell>
                        <TableCell>
                          <Chip size="small" label={p.paymentStatus} color={p.paymentStatus === 'PARTIAL' ? 'warning' : 'error'} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={payPag.totalCount}
              page={payPag.page}
              rowsPerPage={payPag.rowsPerPage}
              onPageChange={payPag.onPageChange}
              onRowsPerPageChange={payPag.onRowsPerPageChange}
            />
          </>
        )}

        {tab === 3 && (
          <>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Ref #</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Party / Particulars</TableCell>
                    <TableCell>Method</TableCell>
                    <TableCell align="right">Credit (+)</TableCell>
                    <TableCell align="right">Debit (-)</TableCell>
                    <TableCell align="right">Net Balance</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {cashPag.pagedRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center">
                        <Stack direction="row" spacing={1} justifyContent="center" py={2}>
                          <Receipt size={16} />
                          <Typography variant="body2">No transactions in selected date range</Typography>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ) : (
                    cashPag.pagedRows.map((entry: any) => (
                      <TableRow key={entry.id} hover>
                        <TableCell>{new Date(entry.date).toLocaleDateString('en-IN')}</TableCell>
                        <TableCell>{entry.ref}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={entry.type}
                            color={entry.type === 'INFLOW' ? 'success' : entry.type === 'EXPENSE' ? 'warning' : 'error'}
                            variant="outlined"
                          />
                        </TableCell>
                        <TableCell>{entry.party}</TableCell>
                        <TableCell>{entry.method}</TableCell>
                        <TableCell align="right" className="tabular-nums" sx={{ color: 'success.main' }}>
                          {entry.inflow > 0 ? fmt(entry.inflow) : '-'}
                        </TableCell>
                        <TableCell align="right" className="tabular-nums" sx={{ color: 'error.main' }}>
                          {entry.outflow > 0 ? fmt(entry.outflow) : '-'}
                        </TableCell>
                        <TableCell align="right" className="tabular-nums"><strong>{fmt(entry.runningBalance)}</strong></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={cashPag.totalCount}
              page={cashPag.page}
              rowsPerPage={cashPag.rowsPerPage}
              onPageChange={cashPag.onPageChange}
              onRowsPerPageChange={cashPag.onRowsPerPageChange}
            />
          </>
        )}
      </GlassCard>
    </Stack>
  );
};
