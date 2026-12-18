import React, { useRef, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid2 as Grid,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Camera, Plus } from 'lucide-react';
import { formatImeiInput } from '@mobileshop/shared';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useToast } from '../components/ToastProvider';
import { NumberField } from '../components/NumberField';
import { PageHeader } from '../components/PageHeader';
import { DataColumn, DataTable } from '../components/DataTable';
import { RecordDrawer } from '../components/RecordDrawer';
import { CameraBarcodeDialog } from '../components/CameraBarcodeDialog';
import { useShortcutListener } from '../utils/shortcuts';

export const PurchasesPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId } = useAppStore();
  const currency = settings?.currencySymbol || '₹';
  const searchRef = useRef<HTMLInputElement | null>(null);

  const [statusFilter, setStatusFilter] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [supplierBillNo, setSupplierBillNo] = useState('');
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER'>('BANK_TRANSFER');
  const [items, setItems] = useState<Array<{ productId: string; quantity: number; unitCost: number; gstPercent: number; imeisText: string }>>([
    { productId: '', quantity: 1, unitCost: 0, gstPercent: 18, imeisText: '' },
  ]);

  const [drawerPurchase, setDrawerPurchase] = useState<any | null>(null);
  const [payPurchase, setPayPurchase] = useState<any | null>(null);
  const [payAmt, setPayAmt] = useState(0);
  const [camItemIdx, setCamItemIdx] = useState<number | null>(null);

  const { data: purchases = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['purchases', branchId],
    queryFn: async () => (await apiClient.get('/purchases')).data.data,
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', branchId],
    queryFn: async () => (await apiClient.get('/suppliers')).data.data,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-list', branchId],
    queryFn: async () => (await apiClient.get('/products')).data.data,
  });

  useShortcutListener(
    {
      search: () => searchRef.current?.focus(),
      'new-record': () => setNewOpen(true),
      escape: () => {
        setNewOpen(false);
        setPayPurchase(null);
        setDrawerPurchase(null);
      },
    },
    []
  );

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
            imeis: i.imeisText.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean),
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

  const filteredPurchases = statusFilter
    ? purchases.filter((p: any) => p.paymentStatus === statusFilter)
    : purchases;

  const columns: DataColumn<any>[] = [
    {
      id: 'purchaseNumber',
      label: 'Purchase #',
      sortable: true,
      sortValue: (p) => p.purchaseNumber,
      exportValue: (p) => p.purchaseNumber,
      render: (p) => <Typography variant="body2" fontWeight={700}>{p.purchaseNumber}</Typography>,
    },
    {
      id: 'date',
      label: 'Date',
      sortable: true,
      sortValue: (p) => new Date(p.purchaseDate).getTime(),
      exportValue: (p) => new Date(p.purchaseDate).toLocaleDateString('en-IN'),
      render: (p) => new Date(p.purchaseDate).toLocaleDateString('en-IN'),
    },
    {
      id: 'supplier',
      label: 'Supplier',
      sortable: true,
      sortValue: (p) => p.supplier?.name || '',
      exportValue: (p) => p.supplier?.name || '',
      render: (p) => p.supplier?.name,
    },
    {
      id: 'supplierBillNo',
      label: 'Supplier Bill #',
      exportValue: (p) => p.supplierBillNo || '-',
      render: (p) => p.supplierBillNo || '-',
    },
    {
      id: 'grandTotal',
      label: 'Grand Total',
      align: 'right',
      sortable: true,
      sortValue: (p) => Number(p.grandTotal),
      exportValue: (p) => Number(p.grandTotal),
      render: (p) => <Typography variant="body2" className="tabular-nums" fontWeight={600}>{currency}{Number(p.grandTotal).toFixed(2)}</Typography>,
    },
    {
      id: 'paidAmount',
      label: 'Paid',
      align: 'right',
      exportValue: (p) => Number(p.paidAmount),
      render: (p) => <Typography variant="body2" className="tabular-nums">{currency}{Number(p.paidAmount).toFixed(2)}</Typography>,
    },
    {
      id: 'balanceDue',
      label: 'Balance Due',
      align: 'right',
      sortable: true,
      sortValue: (p) => Number(p.balanceDue),
      exportValue: (p) => Number(p.balanceDue),
      render: (p) => (
        <Typography variant="body2" className="tabular-nums" fontWeight={600} color={Number(p.balanceDue) > 0 ? 'error.main' : 'text.primary'}>
          {currency}{Number(p.balanceDue).toFixed(2)}
        </Typography>
      ),
    },
    {
      id: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (p) => p.paymentStatus,
      exportValue: (p) => p.paymentStatus,
      render: (p) => <Chip size="small" label={p.paymentStatus} color={p.paymentStatus === 'PAID' ? 'success' : 'warning'} />,
    },
    {
      id: 'actions',
      label: 'Action',
      align: 'right',
      render: (p) =>
        Number(p.balanceDue) > 0 ? (
          <Button
            size="small"
            startIcon={<CreditCard size={14} />}
            onClick={(e) => {
              e.stopPropagation();
              setPayPurchase(p);
              setPayAmt(Number(p.balanceDue));
            }}
          >
            Pay
          </Button>
        ) : null,
    },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Purchases & Stock Receiving"
        subtitle="Record supplier purchase bills, receive serialized IMEI stock, and settle supplier dues"
        actions={
          <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => setNewOpen(true)}>
            New Purchase Bill (Ctrl+N)
          </Button>
        }
      />

      <DataTable
        rows={filteredPurchases}
        columns={columns}
        getRowId={(p) => p.id}
        loading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        searchInputRef={searchRef}
        searchPlaceholder="Search purchase #, supplier name, or supplier bill #..."
        searchKeys={(p) => `${p.purchaseNumber} ${p.supplier?.name || ''} ${p.supplierBillNo || ''}`}
        hasActiveFilter={Boolean(statusFilter)}
        onResetFilters={() => setStatusFilter('')}
        filters={
          <TextField
            select
            size="small"
            label="Payment Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            sx={{ minWidth: 155 }}
          >
            <MenuItem value="">All</MenuItem>
            <MenuItem value="PAID">Paid</MenuItem>
            <MenuItem value="PARTIAL">Partial</MenuItem>
            <MenuItem value="DUE">Due</MenuItem>
          </TextField>
        }
        onRowClick={(p) => setDrawerPurchase(p)}
        exportTitle="Purchases Register"
        exportFileName="mobileshop-purchases"
        emptyIllustration="purchases"
        emptyTitle="No purchase bills recorded yet"
        emptyDescription="Record your supplier stock bills to automatically update inventory quantities and IMEI stock."
        emptyActionLabel="New Purchase Bill"
        onEmptyAction={() => setNewOpen(true)}
      />

      <RecordDrawer
        open={Boolean(drawerPurchase)}
        onClose={() => setDrawerPurchase(null)}
        title={drawerPurchase ? `Purchase ${drawerPurchase.purchaseNumber}` : ''}
        subtitle={drawerPurchase ? `${drawerPurchase.supplier?.name} • ${new Date(drawerPurchase.purchaseDate).toLocaleDateString('en-IN')}` : undefined}
        width={540}
      >
        {drawerPurchase && (
          <Stack spacing={2}>
            <Stack direction="row" justifyContent="space-between">
              <Typography variant="body2">Grand Total</Typography>
              <Typography variant="subtitle1" fontWeight={700} className="tabular-nums">{currency}{Number(drawerPurchase.grandTotal).toFixed(2)}</Typography>
            </Stack>
            <Stack direction="row" justifyContent="space-between">
              <Typography variant="body2">Balance Payable</Typography>
              <Typography variant="body2" color="error.main" fontWeight={700} className="tabular-nums">{currency}{Number(drawerPurchase.balanceDue).toFixed(2)}</Typography>
            </Stack>
            <Divider />
            <Typography variant="subtitle2">Items Received</Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Product</TableCell>
                  <TableCell align="right">Qty</TableCell>
                  <TableCell align="right">Cost</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(drawerPurchase.items || []).map((item: any) => (
                  <TableRow key={item.id}>
                    <TableCell>{item.product?.name || item.productId}</TableCell>
                    <TableCell align="right">{item.quantity}</TableCell>
                    <TableCell align="right" className="tabular-nums">{currency}{Number(item.lineTotal).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Stack>
        )}
      </RecordDrawer>

      <Dialog open={newOpen} onClose={() => setNewOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Record Supplier Purchase &amp; Stock In</DialogTitle>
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
                        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={0.75}>
                          <Typography variant="caption" color="text.secondary">
                            Enter or scan {item.quantity} IMEI / Serial number(s)
                          </Typography>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<Camera size={14} />}
                            onClick={() => setCamItemIdx(idx)}
                          >
                            Scan IMEIs with Camera
                          </Button>
                        </Stack>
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
            Save Purchase &amp; Receive Stock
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

      <CameraBarcodeDialog
        open={camItemIdx !== null}
        onClose={() => setCamItemIdx(null)}
        defaultContinuous
        title="Scan Purchase IMEIs with Camera"
        onDetect={(raw) => {
          if (camItemIdx === null) return;
          const clean = formatImeiInput(raw);
          if (!clean) return;
          setItems((prev) => {
            const copy = [...prev];
            const target = copy[camItemIdx];
            if (!target) return prev;
            const existing = target.imeisText
              .split(/[\r\n,;]+/)
              .map((s) => s.trim().toUpperCase())
              .filter(Boolean);
            if (existing.includes(clean)) {
              showToast(`IMEI ${clean} is already added to this item.`, 'warning');
              return prev;
            }
            copy[camItemIdx] = {
              ...target,
              imeisText: target.imeisText.trim() ? `${target.imeisText.trim()}\n${clean}` : clean,
            };
            showToast(`Added IMEI: ${clean}`, 'success');
            return copy;
          });
        }}
      />
    </Stack>
  );
};
