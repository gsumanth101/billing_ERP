import React, { useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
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
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { NumberField } from '../components/NumberField';
import { usePagination } from '../hooks/usePagination';
import { useShortcutListener } from '../utils/shortcuts';

export const ExpensesPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    categoryId: '',
    title: '',
    amount: 0,
    paymentMethod: 'CASH',
    notes: '',
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['expense-categories'],
    queryFn: async () => (await apiClient.get('/expenses/categories')).data.data,
  });

  const { data: expenses = [] } = useQuery({
    queryKey: ['expenses', branchId],
    queryFn: async () => (await apiClient.get('/expenses')).data.data,
  });

  const pag = usePagination<any>(expenses);

  useShortcutListener(
    {
      'new-record': () => {
        setForm({ categoryId: categories[0]?.id || '', title: '', amount: 0, paymentMethod: 'CASH', notes: '' });
        setOpen(true);
      },
      save: () => {
        if (open) createMutation.mutate();
      },
      escape: () => setOpen(false),
    },
    [open, categories]
  );

  const createMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/expenses', form)).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['expenses'] });
      qc.invalidateQueries({ queryKey: ['cash-register-current'] });
      setOpen(false);
      setForm({ categoryId: categories[0]?.id || '', title: '', amount: 0, paymentMethod: 'CASH', notes: '' });
      showToast('Expense recorded.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => (await apiClient.delete(`/expenses/${id}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['expenses'] });
      showToast('Expense removed.', 'info');
    },
  });

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Box>
          <Typography variant="h4">Business Expenses</Typography>
          <Typography variant="body2" color="text.secondary">
            Track rent, electricity, salaries, courier, and store operating expenses
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<Plus size={18} />}
          onClick={() => {
            setForm({ categoryId: categories[0]?.id || '', title: '', amount: 0, paymentMethod: 'CASH', notes: '' });
            setOpen(true);
          }}
        >
          Add Expense (Ctrl+N)
        </Button>
      </Stack>

      <GlassCard sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Expense #</TableCell>
              <TableCell>Date</TableCell>
              <TableCell>Category</TableCell>
              <TableCell>Description</TableCell>
              <TableCell>Method</TableCell>
              <TableCell align="right">Amount</TableCell>
              <TableCell align="right">Action</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pag.pagedRows.map((e: any) => (
              <TableRow key={e.id} hover>
                <TableCell sx={{ fontWeight: 600 }}>{e.expenseNumber}</TableCell>
                <TableCell>{new Date(e.expenseDate).toLocaleDateString()}</TableCell>
                <TableCell>{e.category?.name}</TableCell>
                <TableCell>{e.title}</TableCell>
                <TableCell>{e.paymentMethod}</TableCell>
                <TableCell align="right" className="tabular-nums">{currency}{Number(e.amount).toFixed(2)}</TableCell>
                <TableCell align="right">
                  <IconButton size="small" color="error" onClick={() => deleteMutation.mutate(e.id)}>
                    <Trash2 size={16} />
                  </IconButton>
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

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Record Business Expense</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField select label="Category" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} fullWidth>
              {categories.map((c: any) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
            </TextField>
            <TextField label="Title / Purpose" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} fullWidth required />
            <NumberField label="Amount" value={form.amount} onValueChange={(v) => setForm({ ...form, amount: v })} fullWidth required />
            <TextField select label="Payment Method" value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })} fullWidth>
              <MenuItem value="CASH">Cash</MenuItem>
              <MenuItem value="UPI">UPI</MenuItem>
              <MenuItem value="CARD">Card</MenuItem>
              <MenuItem value="BANK_TRANSFER">Bank Transfer</MenuItem>
            </TextField>
            <TextField label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => createMutation.mutate()}>Save</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};
