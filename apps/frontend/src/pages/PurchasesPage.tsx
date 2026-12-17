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
import { CreditCard, Plus } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { NumberField } from '../components/NumberField';
import { usePagination } from '../hooks/usePagination';
import { useShortcutListener } from '../utils/shortcuts';

export const PurchasesPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const [newOpen, setNewOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [supplierBillNo, setSupplierBillNo] = useState('');
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER'>('BANK_TRANSFER');
  const [items, setItems] = useState<Array<{ productId: string; quantity: number; unitCost: number; gstPercent: number; imeisText: string }>>([
    { productId: '', quantity: 1, unitCost: 0, gstPercent: 18, imeisText: '' },
  ]);

  const [payPurchase, setPayPurchase] = useState<any | null>(null);
  const [payAmt, setPayAmt] = useState(0);

  const { data: purchases = [] } = useQuery({
    queryKey: ['purchases', branchId],
    queryFn: async () => (await apiClient.get('/purchases')).data.data,
  });

  const pag = usePagination<any>(purchases);

  useShortcutListener(
    {
      'new-record': () => setNewOpen(true),
      escape: () => {
        setNewOpen(false);
        setPayPurchase(null);
      },
    },
    []
  );

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', branchId],
    queryFn: async () => (await apiClient.get('/suppliers')).data.data,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-list', branchId],
    queryFn: async () => (await apiClient.get('/products')).data.data,
  });

  const createPurchaseMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/purchases', {
          supplierId,
          supplierBillNo,
          paidAmount,
          paymentMethod,
          items: items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            unitCost: i.unitCost,
            gstPercent: i.gstPercent,
            imeis: i.imeisText
              .split(/[\n,]+/)
              .map((s) => s.trim())
              .filter(Boolean),
          })),
        })
      ).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['purchases'] });
      qc.invalidateQueries({ queryKey: ['products-list'] });
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      setNewOpen(false);
      setItems([{ productId: '', quantity: 1, unitCost: 0, gstPercent: 18, imeisText: '' }]);
      showToast('Purchase recorded and stock updated!', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const supplierPayMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post(`/purchases/${payPurchase.id}/payments`, {
          amount: payAmt,
          paymentMethod: 'BANK_TRANSFER',
        })
      ).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['purchases'] });
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      setPayPurchase(null);
      showToast('Supplier payment recorded.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Box>
          <Typography variant="h4">Purchases & Stock Receiving</Typography>
          <Typography variant="body2" color="text.secondary">
            Record supplier purchases, receive serialized IMEI devices, and track supplier payables
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => setNewOpen(true)}>
          New Purchase Bill (Ctrl+N)
        </Button>
      </Stack>

      <GlassCard sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Purchase #</TableCell>
              <TableCell>Date</TableCell>
              <TableCell>Supplier</TableCell>
              <TableCell>Supplier Bill</TableCell>
              <TableCell align="right">Grand Total</TableCell>
              <TableCell align="right">Paid</TableCell>
              <TableCell align="right">Balance Due</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Action</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pag.pagedRows.map((p: any) => (
              <TableRow key={p.id} hover>
                <TableCell sx={{ fontWeight: 600 }}>{p.purchaseNumber}</TableCell>
                <TableCell>{new Date(p.purchaseDate).toLocaleDateString()}</TableCell>
                <TableCell>{p.supplier?.name}</TableCell>
                <TableCell>{p.supplierBillNo || '-'}</TableCell>
                <TableCell align="right" className="tabular-nums">{currency}{Number(p.grandTotal).toFixed(2)}</TableCell>
                <TableCell align="right" className="tabular-nums">{currency}{Number(p.paidAmount).toFixed(2)}</TableCell>
                <TableCell align="right" className="tabular-nums">{currency}{Number(p.balanceDue).toFixed(2)}</TableCell>
                <TableCell>
                  <Chip size="small" label={p.paymentStatus} color={p.paymentStatus === 'PAID' ? 'success' : 'warning'} />
                </TableCell>
                <TableCell align="right">
                  {Number(p.balanceDue) > 0 && (
                    <Button
                      size="small"
                      startIcon={<CreditCard size={14} />}
                      onClick={() => {
                        setPayPurchase(p);
                        setPayAmt(Number(p.balanceDue));
                      }}
                    >
                      Pay
                    </Button>
                  )}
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

      <Dialog open={newOpen} onClose={() => setNewOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Record Supplier Purchase & Stock In</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField select label="Supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} fullWidth required>
                {suppliers.map((s: any) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Supplier Invoice / Bill No" value={supplierBillNo} onChange={(e) => setSupplierBillNo(e.target.value)} fullWidth />
            </Grid>
          </Grid>

          <Stack spacing={1.5} mt={2}>
            {items.map((item, idx) => {
              const prod = products.find((p: any) => p.id === item.productId);
              return (
                <Box key={idx} p={1.5} border="1px solid" borderColor="divider" borderRadius={2}>
                  <Grid container spacing={1.5}>
                    <Grid size={{ xs: 12, sm: 5 }}>
                      <TextField
                        select
                        size="small"
                        label="Product"
                        value={item.productId}
                        onChange={(e) => {
                          const p = products.find((x: any) => x.id === e.target.value);
                          const copy = [...items];
                          copy[idx].productId = e.target.value;
                          if (p) {
                            copy[idx].unitCost = Number(p.purchasePrice);
                            copy[idx].gstPercent = Number(p.gstPercent);
                          }
                          setItems(copy);
                        }}
                        fullWidth
                      >
                        {products.map((p: any) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
                      </TextField>
                    </Grid>
                    <Grid size={{ xs: 4, sm: 2 }}>
                      <NumberField
                        size="small"
                        label="Qty"
                        allowDecimal={false}
                        min={1}
                        value={item.quantity}
                        onValueChange={(v) => {
                          const copy = [...items];
                          copy[idx].quantity = Math.max(1, v);
                          setItems(copy);
                        }}
                        fullWidth
                      />
                    </Grid>
                    <Grid size={{ xs: 4, sm: 3 }}>
                      <NumberField
                        size="small"
                        label="Unit Cost"
                        value={item.unitCost}
                        onValueChange={(v) => {
                          const copy = [...items];
                          copy[idx].unitCost = v;
                          setItems(copy);
                        }}
                        fullWidth
                      />
                    </Grid>
                    <Grid size={{ xs: 4, sm: 2 }}>
                      <NumberField
                        size="small"
                        label="GST %"
                        value={item.gstPercent}
                        onValueChange={(v) => {
                          const copy = [...items];
                          copy[idx].gstPercent = v;
                          setItems(copy);
                        }}
                        fullWidth
                      />
                    </Grid>
                    {prod?.trackImei && (
                      <Grid size={{ xs: 12 }}>
                        <TextField
                          size="small"
                          label={`IMEIs (${item.quantity} required, comma or newline separated)`}
                          value={item.imeisText}
                          onChange={(e) => {
                            const copy = [...items];
                            copy[idx].imeisText = e.target.value;
                            setItems(copy);
                          }}
                          fullWidth
                          multiline
                          rows={2}
                        />
                      </Grid>
                    )}
                  </Grid>
                </Box>
              );
            })}
            <Button
              size="small"
              onClick={() => setItems([...items, { productId: '', quantity: 1, unitCost: 0, gstPercent: 18, imeisText: '' }])}
              sx={{ alignSelf: 'flex-start' }}
            >
              + Add Line Item
            </Button>
          </Stack>

          <Grid container spacing={2} mt={1}>
            <Grid size={{ xs: 6 }}>
              <NumberField label="Paid Amount" value={paidAmount} onValueChange={(v) => setPaidAmount(v)} fullWidth />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField select label="Payment Method" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as any)} fullWidth>
                <MenuItem value="BANK_TRANSFER">Bank Transfer</MenuItem>
                <MenuItem value="CASH">Cash</MenuItem>
                <MenuItem value="UPI">UPI</MenuItem>
                <MenuItem value="CARD">Card</MenuItem>
              </TextField>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => createPurchaseMutation.mutate()} disabled={createPurchaseMutation.isPending}>
            Save Purchase & Receive Stock
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(payPurchase)} onClose={() => setPayPurchase(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Pay Supplier — {payPurchase?.purchaseNumber}</DialogTitle>
        <DialogContent>
          <NumberField
            label="Payment Amount"
            value={payAmt}
            onValueChange={(v) => setPayAmt(v)}
            fullWidth
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPayPurchase(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => supplierPayMutation.mutate()}>Pay</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};
