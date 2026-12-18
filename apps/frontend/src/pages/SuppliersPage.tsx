import React, { useRef, useState } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid2 as Grid,
  TextField,
  Typography,
  Stack,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import {
  collapseWhitespace,
  formatGstinInput,
  formatPhoneInput,
  validateEmail,
  validateGstin,
  validatePhone,
} from '@mobileshop/shared';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useToast } from '../components/ToastProvider';
import { PageHeader } from '../components/PageHeader';
import { DataColumn, DataTable } from '../components/DataTable';
import { useShortcutListener } from '../utils/shortcuts';

export const SuppliersPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId } = useAppStore();
  const currency = settings?.currencySymbol || '₹';
  const searchRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    contactPerson: '',
    mobile: '',
    email: '',
    address: '',
    state: settings?.state || 'Karnataka',
    gstin: '',
    paymentTerms: 'Net 15 Days',
  });

  const { data: suppliers = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['suppliers', branchId],
    queryFn: async () => (await apiClient.get('/suppliers')).data.data,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const cleanName = collapseWhitespace(form.name);
      if (!cleanName) throw new Error('Supplier name is required.');
      const mobErr = validatePhone(form.mobile, true);
      if (mobErr) throw new Error(mobErr);
      const mailErr = form.email ? validateEmail(form.email, false) : '';
      if (mailErr) throw new Error(mailErr);
      const gstErr = form.gstin ? validateGstin(form.gstin, false) : '';
      if (gstErr) throw new Error(gstErr);

      return (
        await apiClient.post('/suppliers', {
          ...form,
          name: cleanName,
          contactPerson: collapseWhitespace(form.contactPerson),
          mobile: form.mobile.trim(),
          email: form.email.trim(),
          gstin: formatGstinInput(form.gstin),
          address: collapseWhitespace(form.address),
        })
      ).data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      setOpen(false);
      setForm({ name: '', contactPerson: '', mobile: '', email: '', address: '', state: settings?.state || 'Karnataka', gstin: '', paymentTerms: 'Net 15 Days' });
      showToast('Supplier added.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  useShortcutListener(
    {
      search: () => searchRef.current?.focus(),
      'new-record': () => setOpen(true),
      save: () => {
        if (open) createMutation.mutate();
      },
      escape: () => setOpen(false),
    },
    [open]
  );

  const columns: DataColumn<any>[] = [
    {
      id: 'name',
      label: 'Supplier Name',
      sortable: true,
      sortValue: (s) => s.name,
      exportValue: (s) => s.name,
      render: (s) => <Typography variant="body2" fontWeight={600}>{s.name}</Typography>,
    },
    {
      id: 'contactPerson',
      label: 'Contact Person',
      exportValue: (s) => s.contactPerson || '-',
      render: (s) => s.contactPerson || '-',
    },
    {
      id: 'mobile',
      label: 'Mobile',
      exportValue: (s) => s.mobile,
      render: (s) => s.mobile,
    },
    {
      id: 'gstin',
      label: 'GSTIN',
      exportValue: (s) => s.gstin || '-',
      render: (s) => s.gstin || '-',
    },
    {
      id: 'paymentTerms',
      label: 'Payment Terms',
      exportValue: (s) => s.paymentTerms || '-',
      render: (s) => s.paymentTerms || '-',
    },
    {
      id: 'totalPurchased',
      label: 'Total Purchased',
      align: 'right',
      sortable: true,
      sortValue: (s) => Number(s.totalPurchased || 0),
      exportValue: (s) => Number(s.totalPurchased || 0),
      render: (s) => <Typography variant="body2" className="tabular-nums">{currency}{Number(s.totalPurchased || 0).toFixed(2)}</Typography>,
    },
    {
      id: 'pendingPayable',
      label: 'Pending Payable',
      align: 'right',
      sortable: true,
      sortValue: (s) => Number(s.pendingPayable || 0),
      exportValue: (s) => Number(s.pendingPayable || 0),
      render: (s) => (
        <Typography variant="body2" className="tabular-nums" fontWeight={600} color={Number(s.pendingPayable || 0) > 0 ? 'error.main' : 'text.primary'}>
          {currency}{Number(s.pendingPayable || 0).toFixed(2)}
        </Typography>
      ),
    },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Suppliers & Distributors"
        subtitle="Manage wholesale distributors, GSTIN details, payment terms, and payable balances"
        actions={
          <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => setOpen(true)}>
            Add Supplier (Ctrl+N)
          </Button>
        }
      />

      <DataTable
        rows={suppliers}
        columns={columns}
        getRowId={(s) => s.id}
        loading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        searchInputRef={searchRef}
        searchPlaceholder="Search supplier name, mobile, or GSTIN..."
        searchKeys={(s) => `${s.name} ${s.contactPerson || ''} ${s.mobile} ${s.gstin || ''}`}
        exportTitle="Suppliers Directory"
        exportFileName="mobileshop-suppliers"
        emptyIllustration="suppliers"
        emptyTitle="No suppliers registered yet"
        emptyDescription="Add your mobile and accessory distributors to record purchases and track payables."
        emptyActionLabel="Add Supplier"
        onEmptyAction={() => setOpen(true)}
      />

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Register Supplier</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} mt={0.2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Supplier Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                onBlur={() => setForm((f) => ({ ...f, name: collapseWhitespace(f.name) }))}
                fullWidth
                required
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Contact Person"
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                onBlur={() => setForm((f) => ({ ...f, contactPerson: collapseWhitespace(f.contactPerson) }))}
                fullWidth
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
                label="Email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value.trim() })}
                error={Boolean(form.email && validateEmail(form.email, false))}
                helperText={form.email ? validateEmail(form.email, false) || undefined : undefined}
                fullWidth
              />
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
                label="Payment Terms"
                value={form.paymentTerms}
                onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
                onBlur={() => setForm((f) => ({ ...f, paymentTerms: collapseWhitespace(f.paymentTerms) }))}
                fullWidth
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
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
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => createMutation.mutate()}>Save</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};
