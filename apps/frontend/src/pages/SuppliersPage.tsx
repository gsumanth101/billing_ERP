import React, { useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid2 as Grid,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { usePagination } from '../hooks/usePagination';
import { useShortcutListener } from '../utils/shortcuts';

export const SuppliersPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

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

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', branchId],
    queryFn: async () => (await apiClient.get('/suppliers')).data.data,
  });

  const pag = usePagination<any>(suppliers);

  useShortcutListener(
    {
      'new-record': () => setOpen(true),
      save: () => {
        if (open) createMutation.mutate();
      },
      escape: () => setOpen(false),
    },
    [open]
  );

  const createMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/suppliers', form)).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      setOpen(false);
      setForm({ name: '', contactPerson: '', mobile: '', email: '', address: '', state: 'Karnataka', gstin: '', paymentTerms: 'Net 15 Days' });
      showToast('Supplier added.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Box>
          <Typography variant="h4">Suppliers</Typography>
          <Typography variant="body2" color="text.secondary">
            Distributors, wholesalers, GSTIN details, and payable balances
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => setOpen(true)}>
          Add Supplier (Ctrl+N)
        </Button>
      </Stack>

      <GlassCard sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Supplier Name</TableCell>
              <TableCell>Contact Person</TableCell>
              <TableCell>Mobile</TableCell>
              <TableCell>GSTIN</TableCell>
              <TableCell>Terms</TableCell>
              <TableCell align="right">Total Purchased</TableCell>
              <TableCell align="right">Pending Payable</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pag.pagedRows.map((s: any) => (
              <TableRow key={s.id} hover>
                <TableCell sx={{ fontWeight: 600 }}>{s.name}</TableCell>
                <TableCell>{s.contactPerson || '-'}</TableCell>
                <TableCell>{s.mobile}</TableCell>
                <TableCell>{s.gstin || '-'}</TableCell>
                <TableCell>{s.paymentTerms || '-'}</TableCell>
                <TableCell align="right" className="tabular-nums">{currency}{Number(s.totalPurchased || 0).toFixed(2)}</TableCell>
                <TableCell align="right" className="tabular-nums">{currency}{Number(s.pendingPayable || 0).toFixed(2)}</TableCell>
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

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Register Supplier</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} mt={0.2}>
            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Supplier Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} fullWidth required /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Contact Person" value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} fullWidth /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Mobile" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} fullWidth required /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} fullWidth /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField label="GSTIN" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} fullWidth /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Payment Terms" value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} fullWidth /></Grid>
            <Grid size={{ xs: 12 }}><TextField label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} fullWidth /></Grid>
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
