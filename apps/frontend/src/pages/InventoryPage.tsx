import React, { useEffect, useRef, useState } from 'react';
import {
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogActions,
  Grid2 as Grid,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Boxes, Download, FileSpreadsheet, IndianRupee, QrCode, SlidersHorizontal, Trash2 } from 'lucide-react';
import { apiClient, getApiBaseUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { NumberField } from '../components/NumberField';
import { ImeiManagerDialog } from '../components/ImeiManagerDialog';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { DataColumn, DataTable } from '../components/DataTable';
import { useShortcutListener } from '../utils/shortcuts';

export const InventoryPage: React.FC<{ initialTab?: number }> = ({ initialTab = 0 }) => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId, token } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const [tab, setTab] = useState(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const [deviceSearch, setDeviceSearch] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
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

  const { data: devices = [], isLoading: devicesLoading } = useQuery({
    queryKey: ['devices-list', branchId, deviceSearch],
    queryFn: async () => (await apiClient.get(`/devices?q=${encodeURIComponent(deviceSearch)}`)).data.data,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-list', branchId],
    queryFn: async () => (await apiClient.get('/products')).data.data,
  });

  useShortcutListener(
    {
      search: () => searchRef.current?.focus(),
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
      showToast(`Removed ${res.removedCount} IMEI/serial device(s).`, 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const deviceStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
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

  const movementCols: DataColumn<any>[] = [
    {
      id: 'createdAt',
      label: 'Timestamp',
      sortable: true,
      sortValue: (m) => new Date(m.createdAt).getTime(),
      exportValue: (m) => new Date(m.createdAt).toLocaleString('en-IN'),
      render: (m) => new Date(m.createdAt).toLocaleString('en-IN'),
    },
    {
      id: 'product',
      label: 'Product',
      sortable: true,
      sortValue: (m) => m.product?.name || '',
      exportValue: (m) => m.product?.name || '',
      render: (m) => <Typography variant="body2" fontWeight={600}>{m.product?.name}</Typography>,
    },
    {
      id: 'type',
      label: 'Movement Type',
      sortable: true,
      sortValue: (m) => m.movementType,
      exportValue: (m) => m.movementType,
      render: (m) => <Chip size="small" label={m.movementType} variant="outlined" />,
    },
    {
      id: 'change',
      label: 'Change',
      align: 'right',
      sortable: true,
      sortValue: (m) => m.quantityChange,
      exportValue: (m) => m.quantityChange,
      render: (m) => (
        <Typography color={m.quantityChange >= 0 ? 'success.main' : 'error.main'} fontWeight={700} variant="body2" className="tabular-nums">
          {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
        </Typography>
      ),
    },
    {
      id: 'balance',
      label: 'Before → After',
      align: 'right',
      exportValue: (m) => `${m.stockBefore} -> ${m.stockAfter}`,
      render: (m) => <span className="tabular-nums">{m.stockBefore} → {m.stockAfter}</span>,
    },
    {
      id: 'ref',
      label: 'IMEI / Ref',
      exportValue: (m) => m.serializedDevice?.imei1 || m.referenceType,
      render: (m) => m.serializedDevice?.imei1 || m.referenceType,
    },
    {
      id: 'notes',
      label: 'Notes',
      exportValue: (m) => m.notes || '-',
      render: (m) => m.notes || '-',
    },
  ];

  const deviceCols: DataColumn<any>[] = [
    {
      id: 'imei1',
      label: 'IMEI 1',
      sortable: true,
      sortValue: (d) => d.imei1 || '',
      exportValue: (d) => d.imei1 || '-',
      render: (d) => <Typography variant="body2" fontWeight={700}>{d.imei1 || '-'}</Typography>,
    },
    {
      id: 'serialNumber',
      label: 'Serial No',
      exportValue: (d) => d.serialNumber || '-',
      render: (d) => d.serialNumber || '-',
    },
    {
      id: 'product',
      label: 'Product',
      sortable: true,
      sortValue: (d) => d.product?.name || '',
      exportValue: (d) => d.product?.name || '',
      render: (d) => d.product?.name,
    },
    {
      id: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (d) => d.status,
      exportValue: (d) => d.status,
      render: (d) => (
        <Chip
          size="small"
          label={d.status}
          color={d.status === 'IN_STOCK' ? 'success' : d.status === 'SOLD' ? 'primary' : 'warning'}
        />
      ),
    },
    {
      id: 'customer',
      label: 'Customer / Invoice',
      exportValue: (d) => (d.customer ? `${d.customer.name} (${d.saleInvoice?.invoiceNumber || ''})` : '-'),
      render: (d) => (d.customer ? `${d.customer.name} (${d.saleInvoice?.invoiceNumber || ''})` : '-'),
    },
    {
      id: 'action',
      label: 'Action',
      align: 'right',
      render: (d) =>
        d.status !== 'SOLD' ? (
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
        ) : null,
    },
  ];

  const alertRows = [...(valuation?.outOfStock || []), ...(valuation?.lowStock || [])];
  const alertCols: DataColumn<any>[] = [
    { id: 'sku', label: 'SKU', exportValue: (p) => p.sku, render: (p) => p.sku },
    { id: 'name', label: 'Product', exportValue: (p) => p.name, render: (p) => <Typography variant="body2" fontWeight={600}>{p.name}</Typography> },
    { id: 'category', label: 'Category', exportValue: (p) => p.category?.name || '-', render: (p) => p.category?.name || '-' },
    { id: 'stockQty', label: 'Stock Qty', align: 'right', sortable: true, sortValue: (p) => p.stockQty, exportValue: (p) => p.stockQty, render: (p) => p.stockQty },
    { id: 'threshold', label: 'Threshold', align: 'right', exportValue: (p) => p.minStockThreshold, render: (p) => p.minStockThreshold },
    {
      id: 'alert',
      label: 'Alert',
      exportValue: (p) => (p.stockQty <= 0 ? 'OUT OF STOCK' : 'LOW STOCK'),
      render: (p) => (
        <Chip
          size="small"
          label={p.stockQty <= 0 ? 'OUT OF STOCK' : 'LOW STOCK'}
          color={p.stockQty <= 0 ? 'error' : 'warning'}
        />
      ),
    },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Inventory & IMEI Tracking"
        subtitle="Real-time stock valuation, bulk IMEI management, auditable movements, and stock alerts"
        actions={
          <>
            <Button variant="outlined" startIcon={<FileSpreadsheet size={16} />} href={exportStockUrl('xlsx')} target="_blank">
              Excel Stock
            </Button>
            <Button variant="outlined" startIcon={<Download size={16} />} href={exportStockUrl('csv')} target="_blank">
              CSV Stock
            </Button>
            <Button variant="outlined" startIcon={<QrCode size={16} />} onClick={() => setBulkImeiProductPickerOpen(true)}>
              Bulk Add IMEIs
            </Button>
            <Button variant="contained" startIcon={<SlidersHorizontal size={16} />} onClick={() => setAdjustOpen(true)}>
              Stock Adjustment (Ctrl+N)
            </Button>
          </>
        }
      />

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard label="Total Units In Stock" value={valuation?.totalUnits ?? 0} icon={<Boxes size={20} />} color="#4F46E5" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard label="Inventory Cost Value" value={`${currency}${(valuation?.totalCostValue ?? 0).toLocaleString('en-IN')}`} icon={<IndianRupee size={20} />} color="#0891B2" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard label="Potential Retail Value" value={`${currency}${(valuation?.totalRetailValue ?? 0).toLocaleString('en-IN')}`} icon={<IndianRupee size={20} />} color="#059669" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard label="Low / Out of Stock" value={(valuation?.lowStockCount ?? 0) + (valuation?.outOfStockCount ?? 0)} icon={<AlertTriangle size={20} />} color="#D97706" />
        </Grid>
      </Grid>

      <GlassCard sx={{ px: 2, pt: 1 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab label="Stock Movement Ledger" />
          <Tab label={`IMEI & Serialized Devices (${devices.length})`} />
          <Tab label={`Low & Out-of-Stock Alerts (${alertRows.length})`} />
        </Tabs>
      </GlassCard>

      {tab === 0 && (
        <DataTable
          rows={movements}
          columns={movementCols}
          getRowId={(m) => m.id}
          loading={movementsLoading}
          searchKeys={(m) => `${m.product?.name} ${m.movementType} ${m.notes || ''} ${m.serializedDevice?.imei1 || ''}`}
          searchPlaceholder="Filter movements by product, IMEI, or note..."
          exportTitle="Stock Movement Ledger"
          exportFileName="mobileshop-stock-movements"
          emptyIllustration="inventory"
          emptyTitle="No stock movements recorded yet"
          emptyDescription="Purchases, sales, and manual stock adjustments will appear here automatically."
        />
      )}

      {tab === 1 && (
        <DataTable
          rows={devices}
          columns={deviceCols}
          getRowId={(d) => d.id}
          loading={devicesLoading}
          searchInputRef={searchRef}
          searchValue={deviceSearch}
          onSearchChange={setDeviceSearch}
          searchPlaceholder="Search by IMEI or Serial Number (Ctrl+F)..."
          selectable
          selectedIds={selectedDeviceIds}
          onSelectionChange={setSelectedDeviceIds}
          isRowSelectable={(d) => d.status !== 'SOLD'}
          bulkActions={() => (
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={bulkRemoveDevicesMutation.isPending ? <CircularProgress size={14} /> : <Trash2 size={14} />}
              disabled={bulkRemoveDevicesMutation.isPending}
              onClick={() => bulkRemoveDevicesMutation.mutate()}
            >
              Remove Selected ({selectedDeviceIds.length})
            </Button>
          )}
          exportTitle="IMEI & Serialized Devices"
          exportFileName="mobileshop-imei-devices"
          emptyIllustration="products"
          emptyTitle="No IMEI or serialized devices found"
          emptyDescription="Add IMEIs via Bulk Add IMEIs, Product form, or Supplier Purchases."
          emptyActionLabel="Bulk Add IMEIs"
          onEmptyAction={() => setBulkImeiProductPickerOpen(true)}
        />
      )}

      {tab === 2 && (
        <DataTable
          rows={alertRows}
          columns={alertCols}
          getRowId={(p) => p.id}
          searchKeys={(p) => `${p.sku} ${p.name} ${p.category?.name || ''}`}
          searchPlaceholder="Search alert items..."
          exportTitle="Low Stock Alerts"
          exportFileName="mobileshop-low-stock"
          emptyIllustration="inventory"
          emptyTitle="All stock levels look healthy"
          emptyDescription="No products are currently below their minimum stock threshold."
        />
      )}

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
          <Button variant="contained" onClick={() => adjustMutation.mutate()} disabled={!adjustForm.productId || !adjustForm.notes.trim()}>
            Apply Adjustment
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};
