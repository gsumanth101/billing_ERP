import React, { useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid2 as Grid,
  MenuItem,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileSpreadsheet, QrCode, SlidersHorizontal, Trash2 } from 'lucide-react';
import { apiClient, getApiBaseUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { NumberField } from '../components/NumberField';
import { TableSkeleton } from '../components/LoadingState';
import { ImeiManagerDialog } from '../components/ImeiManagerDialog';
import { usePagination } from '../hooks/usePagination';
import { useShortcutListener } from '../utils/shortcuts';

export const InventoryPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId, token } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const [tab, setTab] = useState(0);
  const [deviceSearch, setDeviceSearch] = useState('');
  const [selectedDeviceIds, setSelectedDeviceIds] = useState<string[]>([]);
  const [bulkImeiProductPickerOpen, setBulkImeiProductPickerOpen] = useState(false);
  const [selectedBulkProduct, setSelectedBulkProduct] = useState<any | null>(null);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    productId: '',
    movementType: 'ADJUSTMENT_IN',
    quantity: 1,
    notes: '',
  });

  const { data: valuation } = useQuery({
    queryKey: ['inventory-valuation', branchId],
    queryFn: async () => (await apiClient.get('/inventory/valuation')).data.data,
  });

  const { data: movements = [], isLoading: movementsLoading } = useQuery({
    queryKey: ['stock-movements', branchId],
    queryFn: async () => (await apiClient.get('/inventory/movements')).data.data,
  });

  const { data: devices = [] } = useQuery({
    queryKey: ['devices-list', branchId, deviceSearch],
    queryFn: async () => (await apiClient.get(`/devices?q=${encodeURIComponent(deviceSearch)}`)).data.data,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-list', branchId],
    queryFn: async () => (await apiClient.get('/products')).data.data,
  });

  const movPag = usePagination<any>(movements);
  const devPag = usePagination<any>(devices);
  const alertList = [...(valuation?.outOfStock || []), ...(valuation?.lowStock || [])];
  const alertPag = usePagination<any>(alertList);

  useShortcutListener(
    {
      'new-record': () => setAdjustOpen(true),
      escape: () => {
        setAdjustOpen(false);
        setBulkImeiProductPickerOpen(false);
        setSelectedBulkProduct(null);
      },
    },
    []
  );

  const adjustMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/inventory/adjust', adjustForm)).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory-valuation'] });
      qc.invalidateQueries({ queryKey: ['stock-movements'] });
      qc.invalidateQueries({ queryKey: ['products-list'] });
      setAdjustOpen(false);
      setAdjustForm({ productId: '', movementType: 'ADJUSTMENT_IN', quantity: 1, notes: '' });
      showToast('Stock adjustment recorded.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const bulkRemoveDevicesMutation = useMutation({
    mutationFn: async () =>
      (await apiClient.post('/devices/bulk-remove', { deviceIds: selectedDeviceIds })).data.data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['devices-list'] });
      qc.invalidateQueries({ queryKey: ['products-list'] });
      qc.invalidateQueries({ queryKey: ['inventory-valuation'] });
      qc.invalidateQueries({ queryKey: ['stock-movements'] });
      setSelectedDeviceIds([]);
      showToast(`Removed ${res.removedCount} IMEI(s).`, 'info');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const deviceStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'IN_STOCK' | 'DEFECTIVE' }) =>
      (await apiClient.patch(`/devices/${id}/status`, { status })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['devices-list'] });
      qc.invalidateQueries({ queryKey: ['products-list'] });
      qc.invalidateQueries({ queryKey: ['inventory-valuation'] });
      showToast('Device status updated.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const exportStockUrl = (fmt: 'xlsx' | 'csv') =>
    `${getApiBaseUrl()}/products/export?format=${fmt}&token=${encodeURIComponent(token || '')}`;

  const selectableDevices = devices.filter((d: any) => d.status !== 'SOLD');
  const allSelected =
    selectableDevices.length > 0 && selectableDevices.every((d: any) => selectedDeviceIds.includes(d.id));

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2}>
        <Box>
          <Typography variant="h4">Inventory & IMEI Tracking</Typography>
          <Typography variant="body2" color="text.secondary">
            Real-time stock valuation, bulk IMEI management, auditable movements, and stock exports
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} flexWrap="wrap">
          <Button variant="outlined" startIcon={<FileSpreadsheet size={16} />} href={exportStockUrl('xlsx')} target="_blank">
            Excel Stock
          </Button>
          <Button variant="outlined" startIcon={<Download size={16} />} href={exportStockUrl('csv')} target="_blank">
            CSV Stock
          </Button>
          <Button variant="contained" startIcon={<SlidersHorizontal size={17} />} onClick={() => setAdjustOpen(true)}>
            Stock Adjustment
          </Button>
        </Stack>
      </Stack>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <GlassCard sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary">Total Units In Stock</Typography>
            <Typography variant="h5" className="tabular-nums">{valuation?.totalUnits ?? 0}</Typography>
          </GlassCard>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <GlassCard sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary">Inventory Cost Value</Typography>
            <Typography variant="h5" className="tabular-nums">{currency}{(valuation?.totalCostValue ?? 0).toLocaleString('en-IN')}</Typography>
          </GlassCard>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <GlassCard sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary">Potential Retail Value</Typography>
            <Typography variant="h5" color="primary.main" className="tabular-nums">{currency}{(valuation?.totalRetailValue ?? 0).toLocaleString('en-IN')}</Typography>
          </GlassCard>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <GlassCard sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary">Low / Out of Stock Alerts</Typography>
            <Typography variant="h5" color="warning.main" className="tabular-nums">
              {(valuation?.lowStockCount ?? 0) + (valuation?.outOfStockCount ?? 0)}
            </Typography>
          </GlassCard>
        </Grid>
      </Grid>

      <GlassCard sx={{ p: 2 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
          <Tab label="Stock Movement Ledger" />
          <Tab label="IMEI / Serialized Devices" />
          <Tab label="Low & Out-of-Stock Alerts" />
        </Tabs>

        {tab === 0 &&
          (movementsLoading ? (
            <TableSkeleton rows={6} />
          ) : (
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Timestamp</TableCell>
                    <TableCell>Product</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell align="right">Change</TableCell>
                    <TableCell align="right">Before → After</TableCell>
                    <TableCell>IMEI / Ref</TableCell>
                    <TableCell>Notes</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {movPag.pagedRows.map((m: any) => (
                    <TableRow key={m.id}>
                      <TableCell>{new Date(m.createdAt).toLocaleString()}</TableCell>
                      <TableCell>{m.product?.name}</TableCell>
                      <TableCell><Chip size="small" label={m.movementType} variant="outlined" /></TableCell>
                      <TableCell align="right" className="tabular-nums">
                        <Typography color={m.quantityChange >= 0 ? 'success.main' : 'error.main'} fontWeight={700} variant="body2">
                          {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" className="tabular-nums">{m.stockBefore} → {m.stockAfter}</TableCell>
                      <TableCell>{m.serializedDevice?.imei1 || m.referenceType}</TableCell>
                      <TableCell>{m.notes || '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination
                component="div"
                count={movPag.totalCount}
                page={movPag.page}
                rowsPerPage={movPag.rowsPerPage}
                onPageChange={movPag.onPageChange}
                onRowsPerPageChange={movPag.onRowsPerPageChange}
              />
            </TableContainer>
          ))}

        {tab === 1 && (
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1.5}>
              <TextField
                size="small"
                placeholder="Search by IMEI or Serial Number..."
                value={deviceSearch}
                onChange={(e) => setDeviceSearch(e.target.value)}
                sx={{ maxWidth: 340 }}
              />
              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  startIcon={bulkRemoveDevicesMutation.isPending ? <CircularProgress size={14} /> : <Trash2 size={15} />}
                  disabled={selectedDeviceIds.length === 0 || bulkRemoveDevicesMutation.isPending}
                  onClick={() => bulkRemoveDevicesMutation.mutate()}
                >
                  Remove Selected ({selectedDeviceIds.length})
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<QrCode size={15} />}
                  onClick={() => setBulkImeiProductPickerOpen(true)}
                >
                  Bulk Add IMEIs
                </Button>
              </Stack>
            </Stack>

            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={allSelected}
                        onChange={(e) =>
                          setSelectedDeviceIds(e.target.checked ? selectableDevices.map((d: any) => d.id) : [])
                        }
                      />
                    </TableCell>
                    <TableCell>IMEI 1</TableCell>
                    <TableCell>Serial No</TableCell>
                    <TableCell>Product</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Customer / Invoice</TableCell>
                    <TableCell align="right">Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {devPag.pagedRows.map((d: any) => {
                    const isSold = d.status === 'SOLD';
                    return (
                      <TableRow key={d.id} hover>
                        <TableCell padding="checkbox">
                          <Checkbox
                            size="small"
                            disabled={isSold}
                            checked={selectedDeviceIds.includes(d.id)}
                            onChange={(e) =>
                              setSelectedDeviceIds((prev) =>
                                e.target.checked ? [...prev, d.id] : prev.filter((id) => id !== d.id)
                              )
                            }
                          />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{d.imei1 || '-'}</TableCell>
                        <TableCell>{d.serialNumber || '-'}</TableCell>
                        <TableCell>{d.product?.name}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={d.status}
                            color={d.status === 'IN_STOCK' ? 'success' : d.status === 'SOLD' ? 'primary' : 'warning'}
                          />
                        </TableCell>
                        <TableCell>
                          {d.customer ? `${d.customer.name} (${d.saleInvoice?.invoiceNumber || ''})` : '-'}
                        </TableCell>
                        <TableCell align="right">
                          {!isSold && (
                            <Button
                              size="small"
                              color={d.status === 'IN_STOCK' ? 'warning' : 'success'}
                              onClick={() =>
                                deviceStatusMutation.mutate({
                                  id: d.id,
                                  status: d.status === 'IN_STOCK' ? 'DEFECTIVE' : 'IN_STOCK',
                                })
                              }
                            >
                              {d.status === 'IN_STOCK' ? 'Mark Defective' : 'Restore Stock'}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <TablePagination
                component="div"
                count={devPag.totalCount}
                page={devPag.page}
                rowsPerPage={devPag.rowsPerPage}
                onPageChange={devPag.onPageChange}
                onRowsPerPageChange={devPag.onRowsPerPageChange}
              />
            </TableContainer>
          </Stack>
        )}

        {tab === 2 && (
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>SKU</TableCell>
                  <TableCell>Product</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell align="right">Stock Qty</TableCell>
                  <TableCell align="right">Threshold</TableCell>
                  <TableCell>Alert</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {alertPag.pagedRows.map((p: any) => (
                  <TableRow key={p.id}>
                    <TableCell>{p.sku}</TableCell>
                    <TableCell>{p.name}</TableCell>
                    <TableCell>{p.category?.name}</TableCell>
                    <TableCell align="right">{p.stockQty}</TableCell>
                    <TableCell align="right">{p.minStockThreshold}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={p.stockQty <= 0 ? 'OUT OF STOCK' : 'LOW STOCK'}
                        color={p.stockQty <= 0 ? 'error' : 'warning'}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <TablePagination
              component="div"
              count={alertPag.totalCount}
              page={alertPag.page}
              rowsPerPage={alertPag.rowsPerPage}
              onPageChange={alertPag.onPageChange}
              onRowsPerPageChange={alertPag.onRowsPerPageChange}
            />
          </TableContainer>
        )}
      </GlassCard>

      {/* Choose Product for Bulk IMEI Manager */}
      <Dialog open={bulkImeiProductPickerOpen} onClose={() => setBulkImeiProductPickerOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Select Product for Bulk IMEIs</DialogTitle>
        <DialogContent>
          <Stack spacing={1} mt={1}>
            {products.map((p: any) => (
              <Button
                key={p.id}
                variant="outlined"
                sx={{ justifyContent: 'space-between' }}
                onClick={() => {
                  setBulkImeiProductPickerOpen(false);
                  setSelectedBulkProduct(p);
                }}
              >
                <span>{p.name}</span>
                <Chip size="small" label={`Stock: ${p.stockQty}`} />
              </Button>
            ))}
          </Stack>
        </DialogContent>
      </Dialog>

      <ImeiManagerDialog
        open={Boolean(selectedBulkProduct)}
        product={selectedBulkProduct}
        onClose={() => setSelectedBulkProduct(null)}
      />

      <Dialog open={adjustOpen} onClose={() => setAdjustOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Record Stock Adjustment</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField
              select
              label="Product"
              value={adjustForm.productId}
              onChange={(e) => setAdjustForm({ ...adjustForm, productId: e.target.value })}
              fullWidth
            >
              {products.map((p: any) => (
                <MenuItem key={p.id} value={p.id}>{p.name} (Stock: {p.stockQty})</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Adjustment Type"
              value={adjustForm.movementType}
              onChange={(e) => setAdjustForm({ ...adjustForm, movementType: e.target.value })}
              fullWidth
            >
              <MenuItem value="ADJUSTMENT_IN">Stock In (+)</MenuItem>
              <MenuItem value="ADJUSTMENT_OUT">Stock Out (-)</MenuItem>
              <MenuItem value="DAMAGE_OUT">Damaged / Write-off (-)</MenuItem>
              <MenuItem value="SALE_RETURN">Customer Return (+)</MenuItem>
            </TextField>
            <NumberField
              label="Quantity"
              allowDecimal={false}
              min={1}
              value={adjustForm.quantity}
              onValueChange={(v) => setAdjustForm({ ...adjustForm, quantity: Math.max(1, v) })}
              fullWidth
            />
            <TextField
              label="Reason / Notes"
              placeholder="e.g. Physical count correction"
              value={adjustForm.notes}
              onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })}
              fullWidth
              multiline
              rows={2}
              required
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAdjustOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={adjustMutation.isPending ? <CircularProgress size={14} color="inherit" /> : undefined}
            disabled={!adjustForm.productId || adjustForm.notes.trim().length < 2 || adjustMutation.isPending}
            onClick={() => adjustMutation.mutate()}
          >
            Save Adjustment
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};
