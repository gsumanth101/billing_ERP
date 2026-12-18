import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import Grid from '@mui/material/Grid2';
import { useMutation, useQuery } from '@tanstack/react-query';
import { History, Plus, Save, Trash2 } from 'lucide-react';
import { calculateInvoiceTotals, SupplyType, TaxMode } from '@mobileshop/shared';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useToast } from './ToastProvider';
import { NumberField } from './NumberField';

interface EditableLine {
  key: string;
  productId: string | null;
  itemName: string;
  hsnSacCode: string | null;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  gstPercent: number;
  serializedDeviceId: string | null;
  imeiSnapshot: string | null;
  trackImei?: boolean;
}

export interface InvoiceEditDialogProps {
  open: boolean;
  invoice: any | null;
  onClose: () => void;
  onSaved: (updatedInvoice: any) => void;
}

export const InvoiceEditDialog: React.FC<InvoiceEditDialogProps> = ({ open, invoice, onClose, onSaved }) => {
  const { showToast } = useToast();
  const { settings } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const [customerId, setCustomerId] = useState('');
  const [isGst, setIsGst] = useState(true);
  const [supplyType, setSupplyType] = useState<SupplyType>('INTRA_STATE');
  const [taxMode, setTaxMode] = useState<TaxMode>('INCLUSIVE');
  const [invoiceDiscountAmount, setInvoiceDiscountAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [items, setItems] = useState<EditableLine[]>([]);
  const [selectedAddProduct, setSelectedAddProduct] = useState<any | null>(null);
  const [selectedImeiId, setSelectedImeiId] = useState('');
  const [customLineName, setCustomLineName] = useState('');
  const [customLinePrice, setCustomLinePrice] = useState(0);

  const { data: customers = [] } = useQuery({
    queryKey: ['edit-inv-customers'],
    queryFn: async () => (await apiClient.get('/customers')).data.data,
    enabled: open,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['edit-inv-products'],
    queryFn: async () => (await apiClient.get('/products')).data.data,
    enabled: open,
  });

  const { data: imeiCandidates = [] } = useQuery({
    queryKey: ['edit-inv-imeis', selectedAddProduct?.id],
    queryFn: async () =>
      (await apiClient.get(`/devices?productId=${selectedAddProduct.id}&status=IN_STOCK`)).data.data,
    enabled: Boolean(open && selectedAddProduct?.id && selectedAddProduct?.trackImei && settings?.enableImeiTracking),
  });

  useEffect(() => {
    if (!open || !invoice) return;
    setCustomerId(invoice.customerId || '');
    setIsGst(Boolean(invoice.isGst));
    setSupplyType((invoice.supplyType as SupplyType) || 'INTRA_STATE');
    setTaxMode((invoice.taxMode as TaxMode) || 'INCLUSIVE');
    setInvoiceDiscountAmount(Number(invoice.invoiceDiscountAmount || 0));
    setNotes(invoice.notes || '');
    setEditNotes('');
    setSelectedAddProduct(null);
    setSelectedImeiId('');
    setCustomLineName('');
    setCustomLinePrice(0);
    setItems(
      (invoice.items || []).map((item: any, idx: number) => ({
        key: item.id || `${idx}-${Date.now()}`,
        productId: item.productId || null,
        itemName: item.itemName || '',
        hsnSacCode: item.hsnSacCode || null,
        quantity: Number(item.quantity || 1),
        unitPrice: Number(item.unitPrice || 0),
        discountAmount: Number(item.discountAmount || 0),
        gstPercent: Number(item.gstPercent || 0),
        serializedDeviceId: item.serializedDeviceId || null,
        imeiSnapshot: item.imeiSnapshot || null,
        trackImei: Boolean(item.serializedDeviceId),
      }))
    );
  }, [open, invoice]);

  const effectiveSupplyType: SupplyType = isGst ? (supplyType === 'NON_GST' ? 'INTRA_STATE' : supplyType) : 'NON_GST';

  const totals = useMemo(() => {
    if (items.length === 0) {
      return { subtotal: 0, totalDiscount: 0, taxTotal: 0, grandTotal: 0 };
    }
    return calculateInvoiceTotals({
      items: items.map((l) => ({
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountAmount: l.discountAmount,
        gstPercent: l.gstPercent,
        taxMode,
      })),
      supplyType: effectiveSupplyType,
      invoiceDiscountAmount,
      roundToNearestRupee: settings?.roundToNearestRupee ?? true,
    });
  }, [items, taxMode, effectiveSupplyType, invoiceDiscountAmount, settings?.roundToNearestRupee]);

  const paidAmount = Number(invoice?.paidAmount || 0);
  const newBalanceDue = Math.max(0, totals.grandTotal - paidAmount);
  const totalBelowPaid = totals.grandTotal + 0.01 < paidAmount;

  const updateLine = (key: string, patch: Partial<EditableLine>) => {
    setItems((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  };

  const removeLine = (key: string) => {
    setItems((prev) => prev.filter((line) => line.key !== key));
  };

  const addSelectedProductLine = () => {
    if (!selectedAddProduct) return;
    const needsImei = Boolean(
      invoice?.invoiceType === 'SALE' && selectedAddProduct.trackImei && settings?.enableImeiTracking
    );
    if (needsImei && !selectedImeiId) {
      showToast('Select an in-stock IMEI/serial device for this product first.', 'warning');
      return;
    }
    const dev = imeiCandidates.find((d: any) => d.id === selectedImeiId);
    setItems((prev) => [
      ...prev,
      {
        key: `${selectedAddProduct.id}-${Date.now()}`,
        productId: selectedAddProduct.id,
        itemName: selectedAddProduct.name,
        hsnSacCode: selectedAddProduct.hsnCode || null,
        quantity: 1,
        unitPrice: Number(selectedAddProduct.sellingPrice || 0),
        discountAmount: 0,
        gstPercent: Number(selectedAddProduct.gstPercent ?? 18),
        serializedDeviceId: needsImei ? selectedImeiId : null,
        imeiSnapshot: dev ? dev.imei1 || dev.serialNumber : null,
        trackImei: Boolean(selectedAddProduct.trackImei),
      },
    ]);
    setSelectedAddProduct(null);
    setSelectedImeiId('');
  };

  const addCustomLine = () => {
    if (!customLineName.trim()) return;
    setItems((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}`,
        productId: null,
        itemName: customLineName.trim(),
        hsnSacCode: null,
        quantity: 1,
        unitPrice: Math.max(0, customLinePrice),
        discountAmount: 0,
        gstPercent: isGst ? 18 : 0,
        serializedDeviceId: null,
        imeiSnapshot: null,
      },
    ]);
    setCustomLineName('');
    setCustomLinePrice(0);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!invoice) throw new Error('No invoice loaded.');
      if (items.length === 0) throw new Error('Invoice must keep at least one line item.');
      if (editNotes.trim().length < 3) {
        throw new Error('Please enter edit notes (at least 3 characters) to record revision history.');
      }
      const res = await apiClient.put(`/invoices/${invoice.id}`, {
        customerId: customerId || undefined,
        isGst,
        supplyType: effectiveSupplyType,
        taxMode,
        invoiceDiscountAmount,
        notes: notes.trim() || null,
        editNotes: editNotes.trim(),
        items: items.map((line) => ({
          productId: line.productId,
          itemName: line.itemName,
          hsnSacCode: line.hsnSacCode,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discountAmount: line.discountAmount,
          gstPercent: line.gstPercent,
          serializedDeviceId: line.serializedDeviceId,
        })),
      });
      return res.data.data;
    },
    onSuccess: (updated) => {
      showToast('Invoice updated and revision history saved.', 'success');
      onSaved(updated);
      onClose();
    },
    onError: (err: any) => showToast(err.message || 'Failed to update invoice', 'error'),
  });

  if (!invoice) return null;

  const selectedCustomerObj = customers.find((c: any) => c.id === customerId) || invoice.customer || null;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
          <Box>
            <Typography variant="h6" fontWeight={700}>
              Edit Invoice — {invoice.invoiceNumber}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Every save preserves a complete before/after revision snapshot with your edit notes
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Chip size="small" label={invoice.invoiceType} variant="outlined" />
            <Chip size="small" color="info" label={`Paid: ${currency}${paidAmount.toFixed(2)}`} />
          </Stack>
        </Stack>
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={2.5}>
          {/* Customer & Tax Controls */}
          <Grid container spacing={2} alignItems="center">
            <Grid size={{ xs: 12, md: 5 }}>
              <Autocomplete
                options={customers}
                value={selectedCustomerObj}
                getOptionLabel={(c: any) => (c?.mobile && c.mobile !== '0000000000' ? `${c.name} (${c.mobile})` : c?.name || '')}
                isOptionEqualToValue={(a: any, b: any) => a?.id === b?.id}
                onChange={(_e, val: any) => setCustomerId(val?.id || invoice.customerId)}
                renderInput={(params) => <TextField {...params} label="Customer" size="small" />}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 2 }}>
              <FormControlLabel
                control={<Switch checked={isGst} onChange={(e) => setIsGst(e.target.checked)} />}
                label="GST Bill"
              />
            </Grid>
            <Grid size={{ xs: 6, md: 2.5 }}>
              <TextField
                select
                size="small"
                fullWidth
                label="Supply Type"
                value={effectiveSupplyType}
                disabled={!isGst}
                onChange={(e) => setSupplyType(e.target.value as SupplyType)}
              >
                <MenuItem value="INTRA_STATE">Intra-State (CGST+SGST)</MenuItem>
                <MenuItem value="INTER_STATE">Inter-State (IGST)</MenuItem>
                <MenuItem value="NON_GST">Non-GST</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, md: 2.5 }}>
              <TextField
                select
                size="small"
                fullWidth
                label="Tax Mode"
                value={taxMode}
                disabled={!isGst}
                onChange={(e) => setTaxMode(e.target.value as TaxMode)}
              >
                <MenuItem value="INCLUSIVE">Tax Inclusive</MenuItem>
                <MenuItem value="EXCLUSIVE">Tax Exclusive</MenuItem>
              </TextField>
            </Grid>
          </Grid>

          {/* Line Items */}
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Item</TableCell>
                  <TableCell sx={{ width: 95 }}>Qty</TableCell>
                  <TableCell sx={{ width: 135 }}>Unit Price ({currency})</TableCell>
                  <TableCell sx={{ width: 120 }}>Disc ({currency})</TableCell>
                  <TableCell sx={{ width: 95 }}>GST %</TableCell>
                  <TableCell align="right">Line Net</TableCell>
                  <TableCell align="center" sx={{ width: 56 }}>Del</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((line) => {
                  const lineGross = Math.max(0, line.quantity * line.unitPrice - line.discountAmount);
                  return (
                    <TableRow key={line.key}>
                      <TableCell>
                        <TextField
                          size="small"
                          value={line.itemName}
                          onChange={(e) => updateLine(line.key, { itemName: e.target.value })}
                          fullWidth
                        />
                        {line.imeiSnapshot && (
                          <Chip size="small" label={`IMEI: ${line.imeiSnapshot}`} sx={{ mt: 0.5 }} />
                        )}
                      </TableCell>
                      <TableCell>
                        <NumberField
                          size="small"
                          value={line.quantity}
                          min={1}
                          allowDecimal={false}
                          disabled={Boolean(line.serializedDeviceId)}
                          onValueChange={(v) => updateLine(line.key, { quantity: Math.max(1, Math.round(v || 1)) })}
                        />
                      </TableCell>
                      <TableCell>
                        <NumberField
                          size="small"
                          value={line.unitPrice}
                          min={0}
                          onValueChange={(v) => updateLine(line.key, { unitPrice: Math.max(0, v) })}
                        />
                      </TableCell>
                      <TableCell>
                        <NumberField
                          size="small"
                          value={line.discountAmount}
                          min={0}
                          onValueChange={(v) => updateLine(line.key, { discountAmount: Math.max(0, v) })}
                        />
                      </TableCell>
                      <TableCell>
                        <NumberField
                          size="small"
                          value={line.gstPercent}
                          min={0}
                          disabled={!isGst}
                          onValueChange={(v) => updateLine(line.key, { gstPercent: Math.min(28, Math.max(0, v)) })}
                        />
                      </TableCell>
                      <TableCell align="right" className="tabular-nums" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {currency}{lineGross.toFixed(2)}
                      </TableCell>
                      <TableCell align="center">
                        <IconButton size="small" color="error" onClick={() => removeLine(line.key)} aria-label={`Remove ${line.itemName}`}>
                          <Trash2 size={15} />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          {/* Add Product or Custom Item */}
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" mb={1}>
              ADD PRODUCT OR CHARGE TO INVOICE
            </Typography>
            <Grid container spacing={1.5} alignItems="center">
              <Grid size={{ xs: 12, md: selectedAddProduct?.trackImei ? 4 : 6 }}>
                <Autocomplete
                  size="small"
                  options={products.filter((p: any) => p.status !== 'DISCONTINUED')}
                  value={selectedAddProduct}
                  getOptionLabel={(p: any) => `${p.name} (${p.sku}) — ${currency}${Number(p.sellingPrice).toFixed(2)} [${p.stockQty} left]`}
                  isOptionEqualToValue={(a: any, b: any) => a?.id === b?.id}
                  onChange={(_e, val: any) => {
                    setSelectedAddProduct(val);
                    setSelectedImeiId('');
                  }}
                  renderInput={(params) => <TextField {...params} label="Pick catalog product" />}
                />
              </Grid>
              {selectedAddProduct?.trackImei && settings?.enableImeiTracking && invoice.invoiceType === 'SALE' && (
                <Grid size={{ xs: 12, md: 3 }}>
                  <TextField
                    select
                    size="small"
                    fullWidth
                    label="Select IMEI"
                    value={selectedImeiId}
                    onChange={(e) => setSelectedImeiId(e.target.value)}
                  >
                    {imeiCandidates.map((d: any) => (
                      <MenuItem key={d.id} value={d.id}>
                        {d.imei1 || d.serialNumber}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
              )}
              <Grid size={{ xs: 12, md: 'auto' }}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Plus size={15} />}
                  disabled={!selectedAddProduct}
                  onClick={addSelectedProductLine}
                >
                  Add Product
                </Button>
              </Grid>
              <Grid size={{ xs: 7, md: 2.5 }}>
                <TextField
                  size="small"
                  fullWidth
                  label="Custom charge / item"
                  value={customLineName}
                  onChange={(e) => setCustomLineName(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 5, md: 1.5 }}>
                <NumberField
                  size="small"
                  label="Price"
                  value={customLinePrice}
                  onValueChange={setCustomLinePrice}
                />
              </Grid>
              <Grid size={{ xs: 12, md: 'auto' }}>
                <Button size="small" variant="text" onClick={addCustomLine} disabled={!customLineName.trim()}>
                  + Custom Line
                </Button>
              </Grid>
            </Grid>
          </Paper>

          {/* Invoice Discount, Bill Notes & Mandatory Edit History Notes */}
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 3 }}>
              <NumberField
                size="small"
                fullWidth
                label={`Invoice Discount (${currency})`}
                value={invoiceDiscountAmount}
                min={0}
                onValueChange={(v) => setInvoiceDiscountAmount(Math.max(0, v))}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <TextField
                size="small"
                fullWidth
                label="Invoice Notes (printed / on record)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional bill note or customer remarks..."
              />
            </Grid>
            <Grid size={{ xs: 12, md: 5 }}>
              <TextField
                size="small"
                fullWidth
                required
                label="Edit Reason / History Notes *"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="e.g., Applied agreed customer discount / corrected screen price"
                error={editNotes.length > 0 && editNotes.trim().length < 3}
                helperText="Required (min 3 chars) — saved permanently in Revision History"
              />
            </Grid>
          </Grid>

          {totalBelowPaid && (
            <Alert severity="error">
              Updated grand total ({currency}{totals.grandTotal.toFixed(2)}) is lower than already paid amount ({currency}{paidAmount.toFixed(2)}). Increase item total or process a Sales Return instead.
            </Alert>
          )}

          {/* Totals Summary Bar */}
          <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'action.hover' }}>
            <Stack direction="row" justifyContent="space-between" flexWrap="wrap" gap={2}>
              <Typography variant="body2">Subtotal: <strong>{currency}{totals.subtotal.toFixed(2)}</strong></Typography>
              <Typography variant="body2">Discounts: <strong>-{currency}{totals.totalDiscount.toFixed(2)}</strong></Typography>
              <Typography variant="body2">Tax (GST): <strong>{currency}{totals.taxTotal.toFixed(2)}</strong></Typography>
              <Typography variant="subtitle1" fontWeight={700} color="primary.main">
                New Grand Total: {currency}{totals.grandTotal.toFixed(2)}
              </Typography>
              <Typography variant="body2">
                New Balance Due: <strong style={{ color: newBalanceDue > 0 ? '#DC2626' : '#059669' }}>{currency}{newBalanceDue.toFixed(2)}</strong>
              </Typography>
            </Stack>
          </Paper>

          {/* Previous Revisions Preview */}
          {(invoice.revisions || []).length > 0 && (
            <Box>
              <Divider sx={{ mb: 1.5 }} />
              <Stack direction="row" spacing={1} alignItems="center" mb={1}>
                <History size={16} />
                <Typography variant="subtitle2">
                  Previous Revision History ({invoice.revisions.length})
                </Typography>
              </Stack>
              <Stack spacing={1} sx={{ maxHeight: 150, overflowY: 'auto' }}>
                {invoice.revisions.map((rev: any) => (
                  <Paper key={rev.id} variant="outlined" sx={{ p: 1.25 }}>
                    <Stack direction="row" justifyContent="space-between" flexWrap="wrap" gap={1}>
                      <Typography variant="caption" fontWeight={700}>
                        Rev #{rev.revisionNumber} • {rev.editedBy?.fullName || rev.editedBy?.username || 'Staff'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {new Date(rev.createdAt).toLocaleString('en-IN')} • {currency}{Number(rev.previousTotal).toFixed(2)} → {currency}{Number(rev.newTotal).toFixed(2)}
                      </Typography>
                    </Stack>
                    <Typography variant="body2" sx={{ mt: 0.5 }}>{rev.editNotes}</Typography>
                  </Paper>
                ))}
              </Stack>
            </Box>
          )}
        </Stack>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} disabled={saveMutation.isPending}>Cancel</Button>
        <Button
          variant="contained"
          startIcon={saveMutation.isPending ? <CircularProgress size={14} color="inherit" /> : <Save size={15} />}
          disabled={saveMutation.isPending || items.length === 0 || editNotes.trim().length < 3 || totalBelowPaid}
          onClick={() => saveMutation.mutate()}
        >
          {saveMutation.isPending ? 'Saving...' : 'Save Edit & Record History'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
