import React, { useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid2 as Grid,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Lock, Unlock, Wallet } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { NumberField } from '../components/NumberField';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { DataColumn, DataTable } from '../components/DataTable';
import { useShortcutListener } from '../utils/shortcuts';

export const PaymentsPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const [methodFilter, setMethodFilter] = useState('');
  const [openRegDialog, setOpenRegDialog] = useState(false);
  const [closeRegDialog, setCloseRegDialog] = useState(false);
  const [openingBalance, setOpeningBalance] = useState(0);
  const [actualClosing, setActualClosing] = useState(0);
  const [regNotes, setRegNotes] = useState('');

  const { data: payments = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['payments', branchId, methodFilter],
    queryFn: async () => {
      const qs = methodFilter ? `?method=${methodFilter}` : '';
      return (await apiClient.get(`/payments${qs}`)).data.data;
    },
  });

  const { data: currentReg } = useQuery({
    queryKey: ['cash-register-current', branchId],
    queryFn: async () => (await apiClient.get('/cash-register/current')).data.data,
  });

  useShortcutListener(
    {
      escape: () => {
        setOpenRegDialog(false);
        setCloseRegDialog(false);
      },
    },
    []
  );

  const openRegMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/cash-register/open', { openingBalance, notes: regNotes })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cash-register-current'] });
      setOpenRegDialog(false);
      showToast('Cash register opened.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const closeRegMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/cash-register/close', { actualClosing, notes: regNotes })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cash-register-current'] });
      setCloseRegDialog(false);
      showToast('Cash register closed and reconciled.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const columns: DataColumn<any>[] = [
    {
      id: 'paymentNumber',
      label: 'Payment #',
      sortable: true,
      sortValue: (p) => p.paymentNumber,
      exportValue: (p) => p.paymentNumber,
      render: (p) => <Typography variant="body2" fontWeight={700}>{p.paymentNumber}</Typography>,
    },
    {
      id: 'date',
      label: 'Date',
      sortable: true,
      sortValue: (p) => new Date(p.paymentDate).getTime(),
      exportValue: (p) => new Date(p.paymentDate).toLocaleString('en-IN'),
      render: (p) => new Date(p.paymentDate).toLocaleString('en-IN'),
    },
    {
      id: 'direction',
      label: 'Direction',
      sortable: true,
      sortValue: (p) => p.direction,
      exportValue: (p) => p.direction,
      render: (p) => <Chip size="small" label={p.direction} color={p.direction === 'IN' ? 'success' : 'error'} />,
    },
    {
      id: 'category',
      label: 'Category',
      exportValue: (p) => p.category,
      render: (p) => p.category,
    },
    {
      id: 'method',
      label: 'Method',
      sortable: true,
      sortValue: (p) => p.paymentMethod,
      exportValue: (p) => p.paymentMethod,
      render: (p) => p.paymentMethod,
    },
    {
      id: 'party',
      label: 'Party / Ref',
      exportValue: (p) => `${p.customer?.name || p.supplier?.name || '-'} ${p.invoice?.invoiceNumber || p.purchaseInvoice?.purchaseNumber || p.repairJob?.jobNumber || ''}`.trim(),
      render: (p) => (
        <span>
          {p.customer?.name || p.supplier?.name || '-'}{' '}
          {p.invoice?.invoiceNumber || p.purchaseInvoice?.purchaseNumber || p.repairJob?.jobNumber || ''}
        </span>
      ),
    },
    {
      id: 'amount',
      label: 'Amount',
      align: 'right',
      sortable: true,
      sortValue: (p) => Number(p.amount),
      exportValue: (p) => Number(p.amount),
      render: (p) => (
        <Typography variant="body2" className="tabular-nums" fontWeight={600}>
          {currency}{Number(p.amount).toFixed(2)}
        </Typography>
      ),
    },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Payments & Cash Register"
        subtitle="Track Cash, UPI, Card, and Bank receipts alongside daily drawer opening and closing reconciliation"
        actions={
          currentReg ? (
            <Button
              variant="contained"
              color="warning"
              startIcon={<Lock size={16} />}
              onClick={() => {
                setActualClosing(Number(currentReg.expectedClosing));
                setCloseRegDialog(true);
              }}
            >
              Close Cash Register
            </Button>
          ) : (
            <Button variant="contained" startIcon={<Unlock size={16} />} onClick={() => setOpenRegDialog(true)}>
              Open Cash Register
            </Button>
          )
        }
      />

      {currentReg ? (
        <Grid container spacing={2}>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard label="Opening Balance" value={`${currency}${Number(currentReg.openingBalance).toFixed(2)}`} icon={<Wallet size={20} />} color="#4F46E5" />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard label="Cash Collected (In)" value={`+${currency}${Number(currentReg.cashIn).toFixed(2)}`} icon={<ArrowDownLeft size={20} />} color="#059669" />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard label="Cash Paid Out" value={`-${currency}${Number(currentReg.cashOut).toFixed(2)}`} icon={<ArrowUpRight size={20} />} color="#DC2626" />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard label="Expected Drawer Balance" value={`${currency}${Number(currentReg.expectedClosing).toFixed(2)}`} icon={<Wallet size={20} />} color="#0891B2" />
          </Grid>
        </Grid>
      ) : (
        <GlassCard sx={{ p: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
            <Box>
              <Typography variant="subtitle1" fontWeight={700}>Daily Cash Register is Closed</Typography>
              <Typography variant="body2" color="text.secondary">Open a cash register session to track drawer cash-in, cash-out, and end-of-day variance.</Typography>
            </Box>
            <Button variant="outlined" startIcon={<Unlock size={15} />} onClick={() => setOpenRegDialog(true)}>Open Register</Button>
          </Stack>
        </GlassCard>
      )}

      <DataTable
        rows={payments}
        columns={columns}
        getRowId={(p) => p.id}
        loading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        searchPlaceholder="Search payment #, customer, supplier, or invoice #..."
        searchKeys={(p) => `${p.paymentNumber} ${p.customer?.name || ''} ${p.supplier?.name || ''} ${p.invoice?.invoiceNumber || ''} ${p.paymentMethod}`}
        hasActiveFilter={Boolean(methodFilter)}
        onResetFilters={() => setMethodFilter('')}
        filters={
          <TextField
            select
            size="small"
            label="Method"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="">All Methods</MenuItem>
            <MenuItem value="CASH">Cash</MenuItem>
            <MenuItem value="UPI">UPI</MenuItem>
            <MenuItem value="CARD">Card</MenuItem>
            <MenuItem value="BANK_TRANSFER">Bank Transfer</MenuItem>
          </TextField>
        }
        exportTitle="Payment Transactions"
        exportFileName="mobileshop-payments"
        emptyIllustration="payments"
        emptyTitle="No payment transactions yet"
        emptyDescription="Customer payments, supplier settlements, and repair advances will appear here."
      />

      <Dialog open={openRegDialog} onClose={() => setOpenRegDialog(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Open Daily Cash Register</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <NumberField label="Opening Cash Balance" value={openingBalance} onValueChange={setOpeningBalance} fullWidth />
            <TextField label="Notes" value={regNotes} onChange={(e) => setRegNotes(e.target.value)} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenRegDialog(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => openRegMutation.mutate()}>Open Register</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={closeRegDialog} onClose={() => setCloseRegDialog(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Close Cash Register</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <Typography variant="body2">Expected Closing: <strong>{currency}{Number(currentReg?.expectedClosing || 0).toFixed(2)}</strong></Typography>
            <NumberField label="Actual Counted Cash" value={actualClosing} onValueChange={setActualClosing} fullWidth />
            <TextField label="Closing Notes" value={regNotes} onChange={(e) => setRegNotes(e.target.value)} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCloseRegDialog(false)}>Cancel</Button>
          <Button variant="contained" color="warning" onClick={() => closeRegMutation.mutate()}>Close &amp; Reconcile</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};
