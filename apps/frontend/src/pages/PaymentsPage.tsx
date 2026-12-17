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
import { Lock, Unlock } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { NumberField } from '../components/NumberField';
import { usePagination } from '../hooks/usePagination';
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

  const { data: payments = [] } = useQuery({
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

  const pag = usePagination<any>(payments);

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

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2}>
        <Box>
          <Typography variant="h4">Payments & Cash Register</Typography>
          <Typography variant="body2" color="text.secondary">
            Track Cash, UPI, Card, Bank Transfer transactions and daily cash drawer opening/closing
          </Typography>
        </Box>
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
      </Stack>

      <GlassCard sx={{ p: 2.5 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} gap={2}>
          <Box>
            <Typography variant="h6">Daily Cash Register</Typography>
            {currentReg ? (
              <Grid container spacing={3} mt={0.5}>
                <Grid><Typography variant="caption" color="text.secondary">Opening</Typography><Typography fontWeight={700}>{currency}{Number(currentReg.openingBalance).toFixed(2)}</Typography></Grid>
                <Grid><Typography variant="caption" color="text.secondary">Cash In</Typography><Typography fontWeight={700} color="success.main">+{currency}{Number(currentReg.cashIn).toFixed(2)}</Typography></Grid>
                <Grid><Typography variant="caption" color="text.secondary">Cash Out</Typography><Typography fontWeight={700} color="error.main">-{currency}{Number(currentReg.cashOut).toFixed(2)}</Typography></Grid>
                <Grid><Typography variant="caption" color="text.secondary">Expected Closing</Typography><Typography fontWeight={700} color="primary.main">{currency}{Number(currentReg.expectedClosing).toFixed(2)}</Typography></Grid>
              </Grid>
            ) : (
              <Typography variant="body2" color="text.secondary">
                No cash register session is currently open for this branch.
              </Typography>
            )}
          </Box>
          {currentReg ? (
            <Button
              variant="contained"
              color="warning"
              startIcon={<Lock size={16} />}
              onClick={() => {
                setActualClosing(Number(currentReg.expectedClosing));
                setCloseRegDialog(true);
              }}
            >
              Close Register
            </Button>
          ) : (
            <Button variant="contained" startIcon={<Unlock size={16} />} onClick={() => setOpenRegDialog(true)}>
              Open Cash Register
            </Button>
          )}
        </Stack>
      </GlassCard>

      <GlassCard sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Payment #</TableCell>
              <TableCell>Date</TableCell>
              <TableCell>Direction</TableCell>
              <TableCell>Category</TableCell>
              <TableCell>Method</TableCell>
              <TableCell>Party / Ref</TableCell>
              <TableCell align="right">Amount</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pag.pagedRows.map((p: any) => (
              <TableRow key={p.id} hover>
                <TableCell sx={{ fontWeight: 600 }}>{p.paymentNumber}</TableCell>
                <TableCell>{new Date(p.paymentDate).toLocaleString()}</TableCell>
                <TableCell>
                  <Chip size="small" label={p.direction} color={p.direction === 'IN' ? 'success' : 'error'} />
                </TableCell>
                <TableCell>{p.category}</TableCell>
                <TableCell>{p.paymentMethod}</TableCell>
                <TableCell>
                  {p.customer?.name || p.supplier?.name || '-'}{' '}
                  {p.invoice?.invoiceNumber || p.purchaseInvoice?.purchaseNumber || p.repairJob?.jobNumber || ''}
                </TableCell>
                <TableCell align="right" className="tabular-nums">
                  {currency}{Number(p.amount).toFixed(2)}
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

      <Dialog open={openRegDialog} onClose={() => setOpenRegDialog(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Open Cash Register</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <NumberField label="Opening Cash Balance" value={openingBalance} onValueChange={(v) => setOpeningBalance(v)} fullWidth />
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
            <Typography variant="body2">
              Expected Cash: <strong>{currency}{Number(currentReg?.expectedClosing || 0).toFixed(2)}</strong>
            </Typography>
            <NumberField label="Actual Counted Cash" value={actualClosing} onValueChange={(v) => setActualClosing(v)} fullWidth />
            <TextField label="Closing Notes" value={regNotes} onChange={(e) => setRegNotes(e.target.value)} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCloseRegDialog(false)}>Cancel</Button>
          <Button variant="contained" color="warning" onClick={() => closeRegMutation.mutate()}>Close Register</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};
