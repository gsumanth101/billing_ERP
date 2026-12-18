import React, { useRef, useState } from 'react';
import {
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid2 as Grid,
  IconButton,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Edit, FileText, Plus } from 'lucide-react';
import {
  INDIAN_STATES,
  collapseWhitespace,
  formatGstinInput,
  formatPhoneInput,
  validateEmail,
  validateGstin,
  validatePhone,
} from '@mobileshop/shared';
import { apiClient, getApiBaseUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useToast } from '../components/ToastProvider';
import { NumberField } from '../components/NumberField';
import { PageHeader } from '../components/PageHeader';
import { DataColumn, DataTable } from '../components/DataTable';
import { RecordDrawer } from '../components/RecordDrawer';
import { useShortcutListener } from '../utils/shortcuts';

const emptyCustomer = {
  name: '',
  mobile: '',
  altMobile: '',
  email: '',
  address: '',
  state: 'Karnataka',
  gstin: '',
  customerType: 'RETAIL',
  discountPercent: 0,
  notes: '',
};

export const CustomersPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId, token } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyCustomer);
  const [statementId, setStatementId] = useState<string | null>(null);

  const { data: customers = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['customers-list', branchId, q],
    queryFn: async () => (await apiClient.get(`/customers?q=${encodeURIComponent(q)}`)).data.data,
  });

  const { data: customerDetail } = useQuery({
    queryKey: ['customer-detail', statementId],
    queryFn: async () => (await apiClient.get(`/customers/${statementId}`)).data.data,
    enabled: Boolean(statementId),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const cleanName = collapseWhitespace(form.name);
      if (!cleanName) throw new Error('Customer name is required.');
      const mobErr = validatePhone(form.mobile, true);
      if (mobErr) throw new Error(mobErr);
      const altErr = form.altMobile ? validatePhone(form.altMobile, false) : '';
      if (altErr) throw new Error(altErr);
      const mailErr = form.email ? validateEmail(form.email, false) : '';
      if (mailErr) throw new Error(mailErr);
      const gstErr = form.gstin ? validateGstin(form.gstin, false) : '';
      if (gstErr) throw new Error(gstErr);

      const payload = {
        ...form,
        name: cleanName,
        mobile: form.mobile.trim(),
        altMobile: form.altMobile.trim(),
        email: form.email.trim(),
        gstin: formatGstinInput(form.gstin),
        address: form.address.trim(),
      };
      if (editingId) return (await apiClient.put(`/customers/${editingId}`, payload)).data.data;
      return (await apiClient.post('/customers', payload)).data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customers-list'] });
      qc.invalidateQueries({ queryKey: ['customers-pos'] });
      setDialogOpen(false);
      showToast(editingId ? 'Customer updated.' : 'Customer registered.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const archiveMutation = useMutation({
    mutationFn: async (id: string) => (await apiClient.delete(`/customers/${id}`)).data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['customers-list'] });
      showToast(res.message || 'Customer archived/removed.', 'info');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  useShortcutListener(
    {
      search: () => searchRef.current?.focus(),
      'new-record': () => {
        setEditingId(null);
        setForm({ ...emptyCustomer, state: settings?.state || 'Karnataka' });
        setDialogOpen(true);
      },
      save: () => {
        if (dialogOpen) saveMutation.mutate();
      },
      escape: () => {
        setDialogOpen(false);
        setStatementId(null);
      },
    },
    [dialogOpen, settings?.state]
  );

  const exportCustomersUrl = (fmt: 'xlsx' | 'csv') =>
    `${getApiBaseUrl()}/customers/export?format=${fmt}&q=${encodeURIComponent(q)}&token=${encodeURIComponent(token || '')}`;

  const visibleCustomers = typeFilter
    ? customers.filter((c: any) => c.customerType === typeFilter)
    : customers;

  const columns: DataColumn<any>[] = [
    {
      id: 'name',
      label: 'Customer Name',
      sortable: true,
      sortValue: (c) => c.name,
      exportValue: (c) => c.name,
      render: (c) => <Typography variant="body2" fontWeight={600}>{c.name}</Typography>,
    },
    {
      id: 'mobile',
      label: 'Mobile',
      sortable: true,
      sortValue: (c) => c.mobile,
      exportValue: (c) => c.mobile,
      render: (c) => c.mobile,
    },
    {
      id: 'type',
      label: 'Type',
      sortable: true,
      sortValue: (c) => c.customerType,
      exportValue: (c) => c.customerType,
      render: (c) => <Chip size="small" label={c.customerType} variant="outlined" />,
    },
    {
      id: 'invoices',
      label: 'Invoices',
      align: 'right',
      sortable: true,
      sortValue: (c) => c._count?.invoices ?? 0,
      exportValue: (c) => c._count?.invoices ?? 0,
      render: (c) => c._count?.invoices ?? 0,
    },
    {
      id: 'totalPurchased',
      label: 'Total Purchased',
      align: 'right',
      sortable: true,
      sortValue: (c) => Number(c.totalPurchased || 0),
      exportValue: (c) => Number(c.totalPurchased || 0),
      render: (c) => <Typography variant="body2" className="tabular-nums">{currency}{Number(c.totalPurchased || 0).toFixed(2)}</Typography>,
    },
    {
      id: 'outstandingBalance',
      label: 'Outstanding',
      align: 'right',
      sortable: true,
      sortValue: (c) => Number(c.outstandingBalance || 0),
      exportValue: (c) => Number(c.outstandingBalance || 0),
      render: (c) => (
        <Typography color={c.outstandingBalance > 0 ? 'error.main' : 'text.primary'} fontWeight={600} variant="body2" className="tabular-nums">
          {currency}{Number(c.outstandingBalance || 0).toFixed(2)}
        </Typography>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (c) => (
        <Stack direction="row" spacing={0.25} justifyContent="flex-end" onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Statement & History">
            <IconButton size="small" onClick={() => setStatementId(c.id)}><FileText size={16} /></IconButton>
          </Tooltip>
          {!c.isWalkIn && (
            <>
              <Tooltip title="Edit">
                <IconButton
                  size="small"
                  onClick={() => {
                    setEditingId(c.id);
                    setForm({
                      name: c.name,
                      mobile: c.mobile,
                      altMobile: c.altMobile || '',
                      email: c.email || '',
                      address: c.address || '',
                      state: c.state || 'Karnataka',
                      gstin: c.gstin || '',
                      customerType: c.customerType,
                      discountPercent: Number(c.discountPercent || 0),
                      notes: c.notes || '',
                    });
                    setDialogOpen(true);
                  }}
                >
                  <Edit size={16} />
                </IconButton>
              </Tooltip>
              <Tooltip title="Archive / Delete">
                <IconButton size="small" color="error" onClick={() => archiveMutation.mutate(c.id)}><Archive size={16} /></IconButton>
              </Tooltip>
            </>
          )}
        </Stack>
      ),
    },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Customers"
        subtitle="Manage customer profiles, purchase history, repair history, and outstanding dues"
        actions={
          <Button
            variant="contained"
            startIcon={<Plus size={18} />}
            onClick={() => {
              setEditingId(null);
              setForm({ ...emptyCustomer, state: settings?.state || 'Karnataka' });
              setDialogOpen(true);
            }}
          >
            Add Customer (Ctrl+N)
          </Button>
        }
      />

      <DataTable
        rows={visibleCustomers}
        columns={columns}
        getRowId={(c) => c.id}
        loading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        searchInputRef={searchRef}
        searchValue={q}
        onSearchChange={setQ}
        searchPlaceholder="Search customer name, mobile, or email (Ctrl+F)..."
        hasActiveFilter={Boolean(typeFilter)}
        onResetFilters={() => setTypeFilter('')}
        filters={
          <TextField
            select
            size="small"
            label="Type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            sx={{ minWidth: 140 }}
          >
            <MenuItem value="">All Types</MenuItem>
            <MenuItem value="RETAIL">Retail</MenuItem>
            <MenuItem value="WHOLESALE">Wholesale</MenuItem>
            <MenuItem value="CORPORATE">Corporate</MenuItem>
          </TextField>
        }
        onExportExcel={() => window.open(exportCustomersUrl('xlsx'), '_blank')}
        onExportCsv={() => window.open(exportCustomersUrl('csv'), '_blank')}
        onRowClick={(c) => setStatementId(c.id)}
        emptyIllustration="customers"
        emptyTitle="No customers added yet."
        emptyDescription="Keep your customer information, GSTIN, and purchase history organized in one place."
        emptyActionLabel="Add Customer"
        onEmptyAction={() => {
          setEditingId(null);
          setForm({ ...emptyCustomer, state: settings?.state || 'Karnataka' });
          setDialogOpen(true);
        }}
      />

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit Customer' : 'Register Customer'}</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} mt={0.2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                onBlur={() => setForm((f) => ({ ...f, name: collapseWhitespace(f.name) }))}
                fullWidth
                required
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Mobile"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: formatPhoneInput(e.target.value) })}
                error={Boolean(form.mobile && validatePhone(form.mobile, true))}
                helperText={form.mobile ? validatePhone(form.mobile, true) || undefined : undefined}
                fullWidth
                required
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Alt Mobile"
                value={form.altMobile}
                onChange={(e) => setForm({ ...form, altMobile: formatPhoneInput(e.target.value) })}
                error={Boolean(form.altMobile && validatePhone(form.altMobile, false))}
                helperText={form.altMobile ? validatePhone(form.altMobile, false) || undefined : undefined}
                fullWidth
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value.trim() })}
                error={Boolean(form.email && validateEmail(form.email, false))}
                helperText={form.email ? validateEmail(form.email, false) || undefined : undefined}
                fullWidth
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField select label="Type" value={form.customerType} onChange={(e) => setForm({ ...form, customerType: e.target.value })} fullWidth>
                <MenuItem value="RETAIL">Retail</MenuItem>
                <MenuItem value="WHOLESALE">Wholesale</MenuItem>
                <MenuItem value="CORPORATE">Corporate</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField select label="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} fullWidth>
                {INDIAN_STATES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <NumberField label="Default Discount %" value={form.discountPercent} onValueChange={(v) => setForm({ ...form, discountPercent: Math.min(100, Math.max(0, v)) })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="GSTIN"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: formatGstinInput(e.target.value) })}
                error={Boolean(form.gstin && validateGstin(form.gstin, false))}
                helperText={form.gstin ? validateGstin(form.gstin, false) || undefined : undefined}
                fullWidth
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                onBlur={() => setForm((f) => ({ ...f, address: collapseWhitespace(f.address) }))}
                fullWidth
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => saveMutation.mutate()}>Save</Button>
        </DialogActions>
      </Dialog>

      <RecordDrawer
        open={Boolean(statementId)}
        onClose={() => setStatementId(null)}
        title={customerDetail?.name || 'Customer Statement'}
        subtitle={customerDetail ? `Mobile: ${customerDetail.mobile}${customerDetail.email ? ` • ${customerDetail.email}` : ''}` : undefined}
        width={620}
      >
        {customerDetail && (
          <Stack spacing={2}>
            <Stack direction="row" spacing={3} flexWrap="wrap">
              <Typography>Total Purchased: <strong>{currency}{Number(customerDetail.totalPurchased).toFixed(2)}</strong></Typography>
              <Typography color="error.main">Outstanding: <strong>{currency}{Number(customerDetail.outstandingBalance).toFixed(2)}</strong></Typography>
            </Stack>
            <Typography variant="subtitle2">Invoice History ({customerDetail.invoices?.length || 0})</Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Invoice #</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell align="right">Total</TableCell>
                  <TableCell align="right">Paid</TableCell>
                  <TableCell align="right">Due</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(customerDetail.invoices || []).map((inv: any) => (
                  <TableRow key={inv.id}>
                    <TableCell>{inv.invoiceNumber}</TableCell>
                    <TableCell>{new Date(inv.invoiceDate).toLocaleDateString('en-IN')}</TableCell>
                    <TableCell align="right" className="tabular-nums">{currency}{Number(inv.grandTotal).toFixed(2)}</TableCell>
                    <TableCell align="right" className="tabular-nums">{currency}{Number(inv.paidAmount).toFixed(2)}</TableCell>
                    <TableCell align="right" className="tabular-nums">{currency}{Number(inv.balanceDue).toFixed(2)}</TableCell>
                    <TableCell><Chip size="small" label={inv.paymentStatus} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Stack>
        )}
      </RecordDrawer>
    </Stack>
  );
};
