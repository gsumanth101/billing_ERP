import React, { useRef, useState } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useToast } from '../components/ToastProvider';
import { NumberField } from '../components/NumberField';
import { PageHeader } from '../components/PageHeader';
import { DataColumn, DataTable } from '../components/DataTable';
import { useShortcutListener } from '../utils/shortcuts';

export const ExpensesPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId } = useAppStore();
  const currency = settings?.currencySymbol || '₹';
  const searchRef = useRef<HTMLInputElement | null>(null);

  const [catFilter, setCatFilter] = useState('');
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

  const { data: expenses = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['expenses', branchId],
    queryFn: async () => (await apiClient.get('/expenses')).data.data,
  });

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

  useShortcutListener(
    {
      search: () => searchRef.current?.focus(),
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

  const visibleExpenses = catFilter
    ? expenses.filter((e: any) => e.categoryId === catFilter)
    : expenses;

  const columns: DataColumn<any>[] = [
    {
      id: 'expenseNumber',
      label: 'Expense #',
      sortable: true,
      sortValue: (e) => e.expenseNumber,
      exportValue: (e) => e.expenseNumber,
      render: (e) => <Typography variant="body2" fontWeight={700}>{e.expenseNumber}</Typography>,
    },
    {
      id: 'date',
      label: 'Date',
      sortable: true,
      sortValue: (e) => new Date(e.expenseDate).getTime(),
      exportValue: (e) => new Date(e.expenseDate).toLocaleDateString('en-IN'),
      render: (e) => new Date(e.expenseDate).toLocaleDateString('en-IN'),
    },
    {
      id: 'category',
      label: 'Category',
      sortable: true,
      sortValue: (e) => e.category?.name || '',
      exportValue: (e) => e.category?.name || '',
      render: (e) => e.category?.name,
    },
    {
      id: 'title',
      label: 'Description',
      exportValue: (e) => e.title,
      render: (e) => e.title,
    },
    {
      id: 'method',
      label: 'Method',
      exportValue: (e) => e.paymentMethod,
      render: (e) => e.paymentMethod,
    },
    {
      id: 'amount',
      label: 'Amount',
      align: 'right',
      sortable: true,
      sortValue: (e) => Number(e.amount),
      exportValue: (e) => Number(e.amount),
      render: (e) => <Typography variant="body2" className="tabular-nums" fontWeight={600}>{currency}{Number(e.amount).toFixed(2)}</Typography>,
    },
    {
      id: 'actions',
      label: 'Action',
      align: 'right',
      render: (e) => (
        <IconButton size="small" color="error" onClick={() => deleteMutation.mutate(e.id)}>
          <Trash2 size={16} />
        </IconButton>
      ),
    },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Business Expenses"
        subtitle="Track shop rent, electricity, salaries, courier, and daily operating expenses"
        actions={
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
        }
      />

      <DataTable
        rows={visibleExpenses}
        columns={columns}
        getRowId={(e) => e.id}
        loading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        searchInputRef={searchRef}
        searchPlaceholder="Search expense #, description, or category..."
        searchKeys={(e) => `${e.expenseNumber} ${e.title} ${e.category?.name || ''} ${e.paymentMethod}`}
        hasActiveFilter={Boolean(catFilter)}
        onResetFilters={() => setCatFilter('')}
        filters={
          <TextField select size="small" label="Category" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} sx={{ minWidth: 170 }}>
            <MenuItem value="">All Categories</MenuItem>
            {categories.map((c: any) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
          </TextField>
        }
        exportTitle="Business Expenses"
        exportFileName="mobileshop-expenses"
        emptyIllustration="accounts"
        emptyTitle="No expenses recorded yet"
        emptyDescription="Track store operating costs here so Profit & Loss reports stay accurate."
        emptyActionLabel="Add Expense"
        onEmptyAction={() => {
          setForm({ categoryId: categories[0]?.id || '', title: '', amount: 0, paymentMethod: 'CASH', notes: '' });
          setOpen(true);
        }}
      />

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
