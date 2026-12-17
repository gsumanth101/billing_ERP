import React, { useRef, useState } from 'react';
import {
  Box,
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
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Download, Edit, FileSpreadsheet, FileText, Plus } from 'lucide-react';
import { INDIAN_STATES } from '@mobileshop/shared';
import { apiClient, getApiBaseUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { NumberField } from '../components/NumberField';
import { usePagination } from '../hooks/usePagination';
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
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyCustomer);
  const [statementId, setStatementId] = useState<string | null>(null);

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-list', branchId, q],
    queryFn: async () => (await apiClient.get(`/customers?q=${encodeURIComponent(q)}`)).data.data,
  });

  const pag = usePagination<any>(customers);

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

  const { data: customerDetail } = useQuery({
    queryKey: ['customer-detail', statementId],
    queryFn: async () => (await apiClient.get(`/customers/${statementId}`)).data.data,
    enabled: Boolean(statementId),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingId) return (await apiClient.put(`/customers/${editingId}`, form)).data.data;
      return (await apiClient.post('/customers', form)).data.data;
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

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2}>
        <Box>
          <Typography variant="h4">Customers</Typography>
          <Typography variant="body2" color="text.secondary">
            Centralized customer directory, purchase history, outstanding dues, and statements
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.25} flexWrap="wrap">
          <TextField
            size="small"
            inputRef={searchRef}
            placeholder="Search name or mobile (Ctrl+F)..."
            value={q}
            onChange={(e) => { setQ(e.target.value); pag.resetPage(); }}
          />
          <Button variant="outlined" startIcon={<FileSpreadsheet size={16} />} href={exportCustomersUrl('xlsx')} target="_blank">
            Excel
          </Button>
          <Button variant="outlined" startIcon={<Download size={16} />} href={exportCustomersUrl('csv')} target="_blank">
            CSV
          </Button>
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
        </Stack>
      </Stack>

      <GlassCard sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Mobile</TableCell>
              <TableCell>Type</TableCell>
              <TableCell align="right">Invoices</TableCell>
              <TableCell align="right">Total Purchased</TableCell>
              <TableCell align="right">Outstanding</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pag.pagedRows.map((c: any) => (
              <TableRow key={c.id} hover>
                <TableCell sx={{ fontWeight: 600 }}>{c.name}</TableCell>
                <TableCell>{c.mobile}</TableCell>
                <TableCell><Chip size="small" label={c.customerType} variant="outlined" /></TableCell>
                <TableCell align="right">{c._count?.invoices ?? 0}</TableCell>
                <TableCell align="right" className="tabular-nums">{currency}{Number(c.totalPurchased || 0).toFixed(2)}</TableCell>
                <TableCell align="right" className="tabular-nums">
                  <Typography color={c.outstandingBalance > 0 ? 'error.main' : 'text.primary'} fontWeight={600} variant="body2">
                    {currency}{Number(c.outstandingBalance || 0).toFixed(2)}
                  </Typography>
                </TableCell>
                <TableCell align="right">
                  <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                    <Tooltip title="Statement & History">
                      <IconButton size="small" onClick={() => setStatementId(c.id)}>
                        <FileText size={16} />
                      </IconButton>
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
                          <IconButton size="small" color="error" onClick={() => archiveMutation.mutate(c.id)}>
                            <Archive size={16} />
                          </IconButton>
                        </Tooltip>
                      </>
                    )}
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <TablePagination
          component="div"
          count={pag.totalCount}
          page={pag.page}
          rowsPerPage={pag.rowsPerPage}
          onPageChange={pag.onPageChange}
          onRowsPerPageChange={pag.onRowsPerPageChange}
        />
      </GlassCard>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit Customer' : 'Register Customer'}</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} mt={0.2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} fullWidth required />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Mobile" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} fullWidth required />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Alt Mobile" value={form.altMobile} onChange={(e) => setForm({ ...form, altMobile: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} fullWidth />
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
              <NumberField label="Default Discount %" value={form.discountPercent} onValueChange={(v) => setForm({ ...form, discountPercent: v })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="GSTIN" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} fullWidth />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => saveMutation.mutate()}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(statementId)} onClose={() => setStatementId(null)} maxWidth="md" fullWidth>
        <DialogTitle>Customer Statement — {customerDetail?.name}</DialogTitle>
        <DialogContent dividers>
          {customerDetail && (
            <Stack spacing={2}>
              <Stack direction="row" spacing={3}>
                <Typography>Mobile: <strong>{customerDetail.mobile}</strong></Typography>
                <Typography>Total Purchased: <strong>{currency}{Number(customerDetail.totalPurchased).toFixed(2)}</strong></Typography>
                <Typography color="error.main">Outstanding: <strong>{currency}{Number(customerDetail.outstandingBalance).toFixed(2)}</strong></Typography>
              </Stack>
              <Typography variant="subtitle2">Invoice History</Typography>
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
                      <TableCell>{new Date(inv.invoiceDate).toLocaleDateString()}</TableCell>
                      <TableCell align="right">{currency}{Number(inv.grandTotal).toFixed(2)}</TableCell>
                      <TableCell align="right">{currency}{Number(inv.paidAmount).toFixed(2)}</TableCell>
                      <TableCell align="right">{currency}{Number(inv.balanceDue).toFixed(2)}</TableCell>
                      <TableCell>{inv.paymentStatus}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Stack>
          )}
        </DialogContent>
      </Dialog>
    </Stack>
  );
};
