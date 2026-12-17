import React, { useState } from 'react';
import {
  Box,
  Button,
  ButtonGroup,
  Chip,
  Grid2 as Grid,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  FileText,
  IndianRupee,
  Package,
  PackageX,
  Smartphone,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';

export const DashboardPage: React.FC = () => {
  const branchId = useAppStore((s) => s.branchId);
  const currency = useAppStore((s) => s.settings?.currencySymbol || '₹');

  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
  const todayStr = today.toISOString().slice(0, 10);

  const [preset, setPreset] = useState<'today' | 'week' | 'month' | 'year' | 'custom'>('month');
  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(todayStr);

  const applyPreset = (p: 'today' | 'week' | 'month' | 'year') => {
    setPreset(p);
    const now = new Date();
    const end = now.toISOString().slice(0, 10);
    if (p === 'today') {
      setStartDate(end);
      setEndDate(end);
    } else if (p === 'week') {
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 6);
      setStartDate(weekAgo.toISOString().slice(0, 10));
      setEndDate(end);
    } else if (p === 'month') {
      setStartDate(new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10));
      setEndDate(end);
    } else {
      setStartDate(new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10));
      setEndDate(end);
    }
  };

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', branchId, startDate, endDate],
    queryFn: async () => {
      const res = await apiClient.get(`/dashboard?startDate=${startDate}&endDate=${endDate}`);
      return res.data.data;
    },
  });

  const kpis = data?.kpis;
  const fmt = (n: number | undefined) => `${currency}${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const kpiCards = [
    { label: "Today's Sales", value: fmt(kpis?.todaySales), icon: <IndianRupee size={20} />, color: '#4F46E5' },
    { label: 'Monthly Sales', value: fmt(kpis?.monthlySales), icon: <TrendingUp size={20} />, color: '#2563EB' },
    { label: 'Total Revenue (All Time)', value: fmt(kpis?.totalRevenue), icon: <IndianRupee size={20} />, color: '#0F766E' },
    { label: 'Total Purchases (Range)', value: fmt(kpis?.totalPurchases), icon: <Package size={20} />, color: '#7C3AED' },
    { label: "Today's Profit", value: fmt(kpis?.todayProfit), icon: <TrendingUp size={20} />, color: '#059669' },
    { label: 'Pending Payments', value: fmt(kpis?.pendingPayments), icon: <CreditCard size={20} />, color: '#D97706' },
    { label: 'Cash Collected (Today)', value: fmt(kpis?.cashCollected), icon: <Banknote size={20} />, color: '#16A34A' },
    { label: 'UPI Collected (Today)', value: fmt(kpis?.upiCollected), icon: <Smartphone size={20} />, color: '#6366F1' },
    { label: 'Total Products', value: String(kpis?.totalProducts ?? 0), icon: <Package size={20} />, color: '#0284C7' },
    { label: 'Low Stock Products', value: String(kpis?.lowStockProducts ?? 0), icon: <AlertTriangle size={20} />, color: '#EA580C' },
    { label: 'Out of Stock', value: String(kpis?.outOfStockProducts ?? 0), icon: <PackageX size={20} />, color: '#DC2626' },
    { label: 'Pending Repair Jobs', value: String(kpis?.pendingRepairJobs ?? 0), icon: <Wrench size={20} />, color: '#F59E0B' },
    { label: 'Completed Repairs', value: String(kpis?.completedServiceJobs ?? 0), icon: <CheckCircle2 size={20} />, color: '#10B981' },
    { label: 'Registered Customers', value: String(kpis?.totalCustomers ?? 0), icon: <Users size={20} />, color: '#0891B2' },
    { label: 'Total Invoices', value: String(kpis?.totalInvoices ?? 0), icon: <FileText size={20} />, color: '#64748B' },
  ];

  const methodColors: Record<string, string> = {
    CASH: '#059669',
    UPI: '#4F46E5',
    CARD: '#0891B2',
    BANK_TRANSFER: '#7C3AED',
    OTHER: '#64748B',
  };
  const paymentMixData = (data?.paymentBreakdown?.length
    ? data.paymentBreakdown.map((p: any) => ({
        name: p.method,
        value: p.amount,
        color: methodColors[p.method] || '#0284C7',
      }))
    : [
        { name: 'Cash (Today)', value: kpis?.cashCollected ?? 0, color: '#059669' },
        { name: 'UPI (Today)', value: kpis?.upiCollected ?? 0, color: '#4F46E5' },
      ]
  ).filter((d: any) => d.value > 0);

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', lg: 'row' }} justifyContent="space-between" alignItems={{ lg: 'center' }} flexWrap="wrap" gap={2}>
        <Box>
          <Typography variant="h4">Business Dashboard</Typography>
          <Typography variant="body2" color="text.secondary">
            Live analytics across sales, inventory, collections, and mobile servicing
          </Typography>
        </Box>
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.25} alignItems="center">
          <ButtonGroup
            size="small"
            variant="outlined"
            sx={{ '& .MuiButton-root': { whiteSpace: 'nowrap', px: 1.5, fontSize: '0.79rem' } }}
          >
            <Button variant={preset === 'today' ? 'contained' : 'outlined'} onClick={() => applyPreset('today')}>Today</Button>
            <Button variant={preset === 'week' ? 'contained' : 'outlined'} onClick={() => applyPreset('week')}>This Week</Button>
            <Button variant={preset === 'month' ? 'contained' : 'outlined'} onClick={() => applyPreset('month')}>This Month</Button>
            <Button variant={preset === 'year' ? 'contained' : 'outlined'} onClick={() => applyPreset('year')}>This Year</Button>
          </ButtonGroup>
          <Stack direction="row" spacing={1}>
            <TextField
              type="date"
              size="small"
              label="From"
              value={startDate}
              onChange={(e) => { setPreset('custom'); setStartDate(e.target.value); }}
              InputLabelProps={{ shrink: true }}
            />
            <TextField
              type="date"
              size="small"
              label="To"
              value={endDate}
              onChange={(e) => { setPreset('custom'); setEndDate(e.target.value); }}
              InputLabelProps={{ shrink: true }}
            />
          </Stack>
        </Stack>
      </Stack>

      <Grid container spacing={2}>
        {kpiCards.map((card, idx) => (
          <Grid key={card.label} size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: idx * 0.025 }}
            >
              <GlassCard
                sx={{
                  p: 2.25,
                  transition: 'transform 160ms ease',
                  '&:hover': { transform: 'translateY(-2px)' },
                }}
              >
                {isLoading ? (
                  <Skeleton variant="rounded" height={58} />
                ) : (
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Box>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>
                        {card.label}
                      </Typography>
                      <Typography variant="h6" className="tabular-nums" mt={0.4}>
                        {card.value}
                      </Typography>
                    </Box>
                    <Box
                      sx={{
                        width: 42,
                        height: 42,
                        borderRadius: 2.5,
                        bgcolor: `${card.color}18`,
                        color: card.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {card.icon}
                    </Box>
                  </Stack>
                )}
              </GlassCard>
            </motion.div>
          </Grid>
        ))}
      </Grid>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 5 }}>
          <GlassCard sx={{ p: 2.5, height: 340 }}>
            <Typography variant="h6" mb={2}>
              Sales & Profit Trend
            </Typography>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={data?.salesTrends || []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <RechartsTooltip />
                <Area type="monotone" dataKey="sales" stroke="#4F46E5" fill="#4F46E528" name="Sales" />
                <Area type="monotone" dataKey="profit" stroke="#059669" fill="#05966928" name="Profit" />
              </AreaChart>
            </ResponsiveContainer>
          </GlassCard>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }}>
          <GlassCard sx={{ p: 2.5, height: 340 }}>
            <Typography variant="h6" mb={2}>
              Category-wise Sales
            </Typography>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data?.categorySales || []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <RechartsTooltip />
                <Bar dataKey="revenue" fill="#0891B2" radius={[6, 6, 0, 0]} name="Revenue" />
              </BarChart>
            </ResponsiveContainer>
          </GlassCard>
        </Grid>

        <Grid size={{ xs: 12, lg: 3 }}>
          <GlassCard sx={{ p: 2.5, height: 340 }}>
            <Typography variant="h6" mb={2}>
              Payment Method Breakdown
            </Typography>
            {paymentMixData.length === 0 ? (
              <Box height={240} display="flex" alignItems="center" justifyContent="center">
                <Typography variant="body2" color="text.secondary">No collections recorded in range</Typography>
              </Box>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={paymentMixData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={85} paddingAngle={4}>
                    {paymentMixData.map((entry: any) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </GlassCard>
        </Grid>
      </Grid>

      <GlassCard sx={{ p: 2.5 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} mb={2} gap={1}>
          <Box>
            <Typography variant="h6">Stock Movement Overview</Typography>
            <Typography variant="caption" color="text.secondary">
              Units received vs units sold/adjusted in selected period
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Chip color="success" variant="outlined" label={`Inward: +${data?.stockMovementSummary?.inwardUnits ?? 0} units`} />
            <Chip color="warning" variant="outlined" label={`Outward: -${data?.stockMovementSummary?.outwardUnits ?? 0} units`} />
            <Chip label={`Logs: ${data?.stockMovementSummary?.movementCount ?? 0}`} />
          </Stack>
        </Stack>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={data?.stockMovementSummary?.byDay || []}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <RechartsTooltip />
            <Bar dataKey="inward" fill="#10B981" radius={[4, 4, 0, 0]} name="Stock In" />
            <Bar dataKey="outward" fill="#F59E0B" radius={[4, 4, 0, 0]} name="Stock Out" />
          </BarChart>
        </ResponsiveContainer>
      </GlassCard>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 4 }} sx={{ minWidth: 0 }}>
          <GlassCard sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={1.5}>
              Top Selling Products
            </Typography>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Product</TableCell>
                    <TableCell align="right">Qty</TableCell>
                    <TableCell align="right">Revenue</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(data?.topProducts || []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} align="center">No sales in selected range</TableCell>
                    </TableRow>
                  ) : (
                    (data?.topProducts || []).map((p: any) => (
                      <TableRow key={p.name}>
                        <TableCell>{p.name}</TableCell>
                        <TableCell align="right" className="tabular-nums">{p.quantity}</TableCell>
                        <TableCell align="right" className="tabular-nums">{fmt(p.revenue)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </GlassCard>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }} sx={{ minWidth: 0 }}>
          <GlassCard sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={1.5}>
              Recent Invoices
            </Typography>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Invoice #</TableCell>
                    <TableCell>Customer</TableCell>
                    <TableCell align="right">Total</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(data?.recentInvoices || []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} align="center">No invoices yet</TableCell>
                    </TableRow>
                  ) : (
                    (data?.recentInvoices || []).map((inv: any) => (
                      <TableRow key={inv.id}>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{inv.invoiceNumber}</TableCell>
                        <TableCell>{inv.customerName}</TableCell>
                        <TableCell align="right" className="tabular-nums" sx={{ whiteSpace: 'nowrap' }}>{fmt(inv.grandTotal)}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={inv.paymentStatus}
                            color={inv.paymentStatus === 'PAID' ? 'success' : inv.paymentStatus === 'PARTIAL' ? 'warning' : 'error'}
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </GlassCard>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }} sx={{ minWidth: 0 }}>
          <GlassCard sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={1.5}>
              Recent Transactions
            </Typography>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Ref</TableCell>
                    <TableCell>Party</TableCell>
                    <TableCell>Method</TableCell>
                    <TableCell align="right">Amount</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(data?.recentTransactions || []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} align="center">No transactions yet</TableCell>
                    </TableRow>
                  ) : (
                    (data?.recentTransactions || []).map((t: any) => (
                      <TableRow key={t.id}>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{t.paymentNumber}</TableCell>
                        <TableCell>{t.party}</TableCell>
                        <TableCell>{t.method}</TableCell>
                        <TableCell align="right" className="tabular-nums" sx={{ whiteSpace: 'nowrap' }}>
                          {t.direction === 'OUT' ? '-' : '+'}
                          {fmt(t.amount)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </GlassCard>
        </Grid>
      </Grid>
    </Stack>
  );
};
