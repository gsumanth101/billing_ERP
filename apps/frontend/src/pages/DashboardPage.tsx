import React, { useState } from 'react';
import {
  Box,
  Button,
  ButtonGroup,
  Checkbox,
  Chip,
  FormControlLabel,
  Grid2 as Grid,
  Popover,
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
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Package,
  SlidersHorizontal,
  TrendingUp,
  Truck,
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
import { StatCard } from '../components/StatCard';
import { EmptyState } from '../components/EmptyState';
import { Illustration } from '../components/Illustration';
import type { NavKey } from '../components/AppShell';

function getPresetBounds(preset: 'today' | 'week' | 'month' | 'year') {
  const now = new Date();
  const end = now.toISOString().slice(0, 10);
  if (preset === 'today') return { start: end, end };
  if (preset === 'week') {
    const w = new Date(now);
    w.setDate(now.getDate() - 6);
    return { start: w.toISOString().slice(0, 10), end };
  }
  if (preset === 'month') {
    return { start: new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10), end };
  }
  return { start: new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10), end };
}

export const DashboardPage: React.FC<{ onNavigate?: (page: NavKey) => void }> = ({ onNavigate }) => {
  const { user, branchId, settings, preferences, updatePreferences, onboardingDismissed, setOnboardingDismissed } =
    useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const initialPreset = preferences.defaultDateRange || 'month';
  const initialBounds = getPresetBounds(initialPreset);
  const [preset, setPreset] = useState<'today' | 'week' | 'month' | 'year' | 'custom'>(initialPreset);
  const [startDate, setStartDate] = useState(initialBounds.start);
  const [endDate, setEndDate] = useState(initialBounds.end);
  const [widgetsAnchor, setWidgetsAnchor] = useState<HTMLElement | null>(null);

  const applyPreset = (p: 'today' | 'week' | 'month' | 'year') => {
    setPreset(p);
    const b = getPresetBounds(p);
    setStartDate(b.start);
    setEndDate(b.end);
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', branchId, startDate, endDate],
    queryFn: async () => (await apiClient.get(`/dashboard?startDate=${startDate}&endDate=${endDate}`)).data.data,
  });

  const kpis = data?.kpis;
  const fmt = (n: number | undefined) =>
    `${currency}${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const dateLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const showOnboarding =
    !isLoading &&
    !onboardingDismissed &&
    kpis &&
    (kpis.totalProducts === 0 || kpis.totalInvoices === 0);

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

  const w = preferences.dashboardWidgets;

  return (
    <Stack spacing={3}>
      {/* Top Welcome & Date Filter Toolbar */}
      <Stack
        direction={{ xs: 'column', xl: 'row' }}
        justifyContent="space-between"
        alignItems={{ xl: 'center' }}
        flexWrap="wrap"
        useFlexGap
        gap={2}
      >
        <Box>
          <Typography variant="h4">
            {greeting}, {user?.fullName?.split(' ')[0] || 'Owner'}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {settings?.shopName || 'MobileShop ERP'} • {dateLabel}
          </Typography>
        </Box>

        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.25} alignItems="center">
          <ButtonGroup
            size="small"
            variant="outlined"
            sx={{ '& .MuiButton-root': { whiteSpace: 'nowrap', px: 1.5, fontSize: '0.78rem' } }}
          >
            <Button variant={preset === 'today' ? 'contained' : 'outlined'} onClick={() => applyPreset('today')}>
              Today
            </Button>
            <Button variant={preset === 'week' ? 'contained' : 'outlined'} onClick={() => applyPreset('week')}>
              This Week
            </Button>
            <Button variant={preset === 'month' ? 'contained' : 'outlined'} onClick={() => applyPreset('month')}>
              This Month
            </Button>
            <Button variant={preset === 'year' ? 'contained' : 'outlined'} onClick={() => applyPreset('year')}>
              This Year
            </Button>
          </ButtonGroup>

          <TextField
            type="date"
            size="small"
            label="From"
            value={startDate}
            onChange={(e) => {
              setPreset('custom');
              setStartDate(e.target.value);
            }}
            InputLabelProps={{ shrink: true }}
          />
          <TextField
            type="date"
            size="small"
            label="To"
            value={endDate}
            onChange={(e) => {
              setPreset('custom');
              setEndDate(e.target.value);
            }}
            InputLabelProps={{ shrink: true }}
          />

          <Button
            size="small"
            variant="outlined"
            startIcon={<SlidersHorizontal size={14} />}
            onClick={(e) => setWidgetsAnchor(e.currentTarget)}
          >
            Widgets
          </Button>
        </Stack>
      </Stack>

      <Popover
        open={Boolean(widgetsAnchor)}
        anchorEl={widgetsAnchor}
        onClose={() => setWidgetsAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Box sx={{ p: 2, width: 250 }}>
          <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" mb={1}>
            DASHBOARD WIDGETS
          </Typography>
          <Stack>
            {[
              { key: 'showKpis', label: 'Business Overview KPIs' },
              { key: 'showCharts', label: 'Sales & Payment Charts' },
              { key: 'showStockMovement', label: 'Stock Movement Overview' },
              { key: 'showOperations', label: 'Recent Activity & Dues' },
              { key: 'showInsights', label: 'Stock & Service Alerts' },
            ].map((item) => (
              <FormControlLabel
                key={item.key}
                control={
                  <Checkbox
                    size="small"
                    checked={(w as any)[item.key]}
                    onChange={(e) =>
                      updatePreferences({
                        dashboardWidgets: { ...w, [item.key]: e.target.checked },
                      })
                    }
                  />
                }
                label={<Typography variant="body2">{item.label}</Typography>}
              />
            ))}
          </Stack>
        </Box>
      </Popover>

      {isError && (
        <GlassCard>
          <EmptyState
            reason="error"
            title="Could not load dashboard metrics"
            description="Your local database or service may still be initializing."
            actionLabel="Retry Now"
            onAction={() => refetch()}
            compact
          />
        </GlassCard>
      )}

      {/* Store Onboarding Checklist (only shown before first products/sales) */}
      {showOnboarding && (
        <GlassCard sx={{ p: 2.5 }}>
          <Grid container spacing={3} alignItems="center">
            <Grid size={{ xs: 12, md: 3 }} sx={{ display: 'flex', justifyContent: 'center' }}>
              <Illustration name="dashboard" maxWidth={185} height={135} />
            </Grid>
            <Grid size={{ xs: 12, md: 9 }}>
              <Stack spacing={1.5}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                  <Box>
                    <Typography variant="h6" fontWeight={700}>
                      Get Your Store Ready for Billing
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Complete these quick steps to start selling, tracking IMEIs, and managing repairs.
                    </Typography>
                  </Box>
                  <Button size="small" color="inherit" onClick={() => setOnboardingDismissed(true)}>
                    Dismiss Guide
                  </Button>
                </Stack>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Chip
                    color={kpis.totalProducts > 0 ? 'success' : 'primary'}
                    variant={kpis.totalProducts > 0 ? 'filled' : 'outlined'}
                    icon={<Package size={14} />}
                    label={`1. Add First Product (${kpis.totalProducts})`}
                    onClick={() => onNavigate?.('products')}
                    clickable
                  />
                  <Chip
                    color={kpis.totalCustomers > 0 ? 'success' : 'primary'}
                    variant={kpis.totalCustomers > 0 ? 'filled' : 'outlined'}
                    icon={<Users size={14} />}
                    label={`2. Add Customers (${kpis.totalCustomers})`}
                    onClick={() => onNavigate?.('customers')}
                    clickable
                  />
                  <Chip
                    color={kpis.totalInvoices > 0 ? 'success' : 'primary'}
                    variant={kpis.totalInvoices > 0 ? 'filled' : 'outlined'}
                    icon={<IndianRupee size={14} />}
                    label="3. Complete First Sale (F2)"
                    onClick={() => onNavigate?.('pos')}
                    clickable
                  />
                  <Chip
                    variant="outlined"
                    icon={<SlidersHorizontal size={14} />}
                    label="4. Customize Invoice & Email"
                    onClick={() => onNavigate?.('settings')}
                    clickable
                  />
                </Stack>
              </Stack>
            </Grid>
          </Grid>
        </GlassCard>
      )}

      {/* Business Overview KPIs */}
      {w.showKpis && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
            <StatCard
              loading={isLoading}
              label="Today's Sales"
              value={fmt(kpis?.todaySales)}
              subtitle={`Cash ${fmt(kpis?.cashCollected)} • UPI ${fmt(kpis?.upiCollected)}`}
              icon={<IndianRupee size={20} />}
              color="#4F46E5"
              onClick={() => onNavigate?.('sales')}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
            <StatCard
              loading={isLoading}
              label="Selected Period Sales"
              value={fmt(kpis?.rangeSales)}
              trendPercent={kpis?.salesGrowthPercent ?? 0}
              subtitle={`Prev ${fmt(kpis?.previousPeriodSales)}`}
              icon={<TrendingUp size={20} />}
              color="#2563EB"
              onClick={() => onNavigate?.('reports')}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
            <StatCard
              loading={isLoading}
              label="Today's Net Profit"
              value={fmt(kpis?.todayProfit)}
              subtitle={`Monthly ${fmt(kpis?.monthlySales)}`}
              icon={<Banknote size={20} />}
              color="#059669"
              onClick={() => onNavigate?.('accounts')}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
            <StatCard
              loading={isLoading}
              label="Pending Collections"
              value={fmt(kpis?.pendingPayments)}
              subtitle={`${kpis?.totalCustomers ?? 0} registered customers`}
              icon={<CreditCard size={20} />}
              color="#D97706"
              onClick={() => onNavigate?.('accounts')}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
            <StatCard
              loading={isLoading}
              label="Total Revenue (All Time)"
              value={fmt(kpis?.totalRevenue)}
              subtitle={`${kpis?.totalInvoices ?? 0} finalized invoices`}
              icon={<IndianRupee size={20} />}
              color="#0F766E"
              onClick={() => onNavigate?.('invoices')}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
            <StatCard
              loading={isLoading}
              label="Total Purchases (Range)"
              value={fmt(kpis?.totalPurchases)}
              subtitle="Stock receiving & supplier bills"
              icon={<Truck size={20} />}
              color="#7C3AED"
              onClick={() => onNavigate?.('purchases')}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
            <StatCard
              loading={isLoading}
              label="Current Inventory Value"
              value={fmt(kpis?.inventoryValue)}
              subtitle={`${kpis?.totalProducts ?? 0} SKUs • ${kpis?.lowStockProducts ?? 0} low stock`}
              icon={<Package size={20} />}
              color="#0891B2"
              onClick={() => onNavigate?.('inventory')}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
            <StatCard
              loading={isLoading}
              label="Mobile Servicing"
              value={`${kpis?.pendingRepairJobs ?? 0} Active`}
              subtitle={`${kpis?.completedServiceJobs ?? 0} delivered`}
              icon={<Wrench size={20} />}
              color="#EA580C"
              onClick={() => onNavigate?.('repairs')}
            />
          </Grid>
        </Grid>
      )}

      {/* Alerts Strip */}
      {w.showInsights && kpis && (kpis.lowStockProducts > 0 || kpis.outOfStockProducts > 0 || kpis.pendingRepairJobs > 0) && (
        <GlassCard sx={{ p: 2 }}>
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
            <Stack direction="row" spacing={0.75} alignItems="center">
              <AlertTriangle size={18} color="#D97706" />
              <Typography variant="subtitle2" fontWeight={700}>Operational Alerts:</Typography>
            </Stack>
            {kpis.outOfStockProducts > 0 && (
              <Chip
                size="small"
                color="error"
                label={`${kpis.outOfStockProducts} Out of Stock Products`}
                onClick={() => onNavigate?.('inventory')}
                clickable
              />
            )}
            {kpis.lowStockProducts > 0 && (
              <Chip
                size="small"
                color="warning"
                label={`${kpis.lowStockProducts} Low Stock Alerts`}
                onClick={() => onNavigate?.('inventory')}
                clickable
              />
            )}
            {kpis.pendingRepairJobs > 0 && (
              <Chip
                size="small"
                color="info"
                label={`${kpis.pendingRepairJobs} Open Repair Jobs`}
                onClick={() => onNavigate?.('repairs')}
                clickable
              />
            )}
            <Chip
              size="small"
              color="success"
              variant="outlined"
              icon={<CheckCircle2 size={14} />}
              label={`Period Net Profit Estimate: ${fmt(kpis.rangeProfit)}`}
              onClick={() => onNavigate?.('accounts')}
              clickable
            />
          </Stack>
        </GlassCard>
      )}

      {/* Analytics Charts */}
      {w.showCharts && (
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, lg: 5 }}>
            <GlassCard sx={{ p: 2.5, height: 340 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
                <Typography variant="h6">Sales &amp; Profit Trend</Typography>
                <Typography variant="caption" color="text.secondary">
                  Period Profit: {fmt(kpis?.rangeProfit)}
                </Typography>
              </Stack>
              {(data?.salesTrends || []).length === 0 ? (
                <EmptyState
                  reason="no-date-range"
                  illustration="dashboard"
                  title="No sales in this range"
                  description="Completed invoices in the selected dates will plot your revenue and margin curve."
                  compact
                />
              ) : (
                <ResponsiveContainer width="100%" height={255}>
                  <AreaChart data={data?.salesTrends || []}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.22} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <RechartsTooltip />
                    <Area type="monotone" dataKey="sales" stroke="#4F46E5" fill="#4F46E526" name="Sales" />
                    <Area type="monotone" dataKey="profit" stroke="#059669" fill="#05966926" name="Profit" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </GlassCard>
          </Grid>

          <Grid size={{ xs: 12, lg: 4 }}>
            <GlassCard sx={{ p: 2.5, height: 340 }}>
              <Typography variant="h6" mb={1.5}>Category-wise Sales</Typography>
              {(data?.categorySales || []).length === 0 ? (
                <EmptyState
                  reason="no-date-range"
                  illustration="reports"
                  title="No category sales yet"
                  description="Category revenue breakdown appears after billing."
                  compact
                />
              ) : (
                <ResponsiveContainer width="100%" height={255}>
                  <BarChart data={data?.categorySales || []}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.22} />
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <RechartsTooltip />
                    <Bar dataKey="revenue" fill="#0891B2" radius={[6, 6, 0, 0]} name="Revenue" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </GlassCard>
          </Grid>

          <Grid size={{ xs: 12, lg: 3 }}>
            <GlassCard sx={{ p: 2.5, height: 340 }}>
              <Typography variant="h6" mb={1.5}>Payment Methods</Typography>
              {paymentMixData.length === 0 ? (
                <EmptyState
                  reason="no-date-range"
                  illustration="payments"
                  title="No collections recorded"
                  description="Cash, UPI, Card, and Bank receipts appear here."
                  compact
                />
              ) : (
                <ResponsiveContainer width="100%" height={255}>
                  <PieChart>
                    <Pie data={paymentMixData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={84} paddingAngle={4}>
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
      )}

      {/* Stock Movement */}
      {w.showStockMovement && (
        <GlassCard sx={{ p: 2.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} mb={1.5} gap={1}>
            <Box>
              <Typography variant="h6">Inventory Movement Overview</Typography>
              <Typography variant="caption" color="text.secondary">
                Stock received vs outward sales &amp; adjustments in selected range
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} flexWrap="wrap">
              <Chip color="success" variant="outlined" label={`Inward: +${data?.stockMovementSummary?.inwardUnits ?? 0} units`} />
              <Chip color="warning" variant="outlined" label={`Outward: -${data?.stockMovementSummary?.outwardUnits ?? 0} units`} />
              <Chip label={`Movements: ${data?.stockMovementSummary?.movementCount ?? 0}`} />
            </Stack>
          </Stack>
          <ResponsiveContainer width="100%" height={195}>
            <BarChart data={data?.stockMovementSummary?.byDay || []}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.22} />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <RechartsTooltip />
              <Bar dataKey="inward" fill="#10B981" radius={[4, 4, 0, 0]} name="Stock In" />
              <Bar dataKey="outward" fill="#F59E0B" radius={[4, 4, 0, 0]} name="Stock Out" />
            </BarChart>
          </ResponsiveContainer>
        </GlassCard>
      )}

      {/* Operational Lists */}
      {w.showOperations && (
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, lg: 4 }} sx={{ minWidth: 0 }}>
            <GlassCard sx={{ p: 2.25, height: '100%' }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.25}>
                <Typography variant="h6">Top Selling Products</Typography>
                <Button size="small" onClick={() => onNavigate?.('products')}>Catalog</Button>
              </Stack>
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
            <GlassCard sx={{ p: 2.25, height: '100%' }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.25}>
                <Typography variant="h6">Recent Invoices</Typography>
                <Button size="small" onClick={() => onNavigate?.('invoices')}>All Invoices</Button>
              </Stack>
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
                          <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{inv.invoiceNumber}</TableCell>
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
            <GlassCard sx={{ p: 2.25, height: '100%' }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.25}>
                <Typography variant="h6">Outstanding Customer Dues</Typography>
                <Button size="small" onClick={() => onNavigate?.('accounts')}>Accounts</Button>
              </Stack>
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Customer</TableCell>
                      <TableCell align="right">Invoices</TableCell>
                      <TableCell align="right">Balance Due</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(data?.outstandingCustomers || []).length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={3} align="center">Zero overdue customer balances</TableCell>
                      </TableRow>
                    ) : (
                      (data?.outstandingCustomers || []).map((c: any) => (
                        <TableRow key={c.customerId}>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>{c.customerName}</Typography>
                            <Typography variant="caption" color="text.secondary">{c.mobile}</Typography>
                          </TableCell>
                          <TableCell align="right">{c.invoices}</TableCell>
                          <TableCell align="right" className="tabular-nums" sx={{ color: 'error.main', fontWeight: 700 }}>
                            {fmt(c.balanceDue)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </GlassCard>
          </Grid>

          <Grid size={{ xs: 12, lg: 6 }} sx={{ minWidth: 0 }}>
            <GlassCard sx={{ p: 2.25 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.25}>
                <Typography variant="h6">Recent Purchases</Typography>
                <Button size="small" onClick={() => onNavigate?.('purchases')}>Purchases</Button>
              </Stack>
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Purchase #</TableCell>
                      <TableCell>Supplier</TableCell>
                      <TableCell align="right">Total</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(data?.recentPurchases || []).length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} align="center">No purchase entries recorded yet</TableCell>
                      </TableRow>
                    ) : (
                      (data?.recentPurchases || []).map((pur: any) => (
                        <TableRow key={pur.id}>
                          <TableCell sx={{ fontWeight: 600 }}>{pur.purchaseNumber}</TableCell>
                          <TableCell>{pur.supplierName}</TableCell>
                          <TableCell align="right" className="tabular-nums">{fmt(pur.grandTotal)}</TableCell>
                          <TableCell>
                            <Chip size="small" label={pur.paymentStatus} color={pur.paymentStatus === 'PAID' ? 'success' : 'warning'} />
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </GlassCard>
          </Grid>

          <Grid size={{ xs: 12, lg: 6 }} sx={{ minWidth: 0 }}>
            <GlassCard sx={{ p: 2.25 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.25}>
                <Typography variant="h6">Recent Transactions</Typography>
                <Button size="small" onClick={() => onNavigate?.('cashbook')}>Cashbook</Button>
              </Stack>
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
                          <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{t.paymentNumber}</TableCell>
                          <TableCell>{t.party}</TableCell>
                          <TableCell>{t.method}</TableCell>
                          <TableCell align="right" className="tabular-nums" sx={{ whiteSpace: 'nowrap', color: t.direction === 'OUT' ? 'error.main' : 'success.main', fontWeight: 600 }}>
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
      )}
    </Stack>
  );
};
