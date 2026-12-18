import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid2 as Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Download, Edit, History, Plus, QrCode, Smartphone, Trash2, TrendingUp, Upload } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts';
import {
  collapseWhitespace,
  formatHsnInput,
  formatSkuInput,
  validateHsn,
} from '@mobileshop/shared';
import { apiClient, getApiBaseUrl, resolveAssetUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { NumberField } from '../components/NumberField';
import { ImeiManagerDialog } from '../components/ImeiManagerDialog';
import { CameraBarcodeDialog } from '../components/CameraBarcodeDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/PageHeader';
import { DataColumn, DataTable } from '../components/DataTable';
import { useShortcutListener } from '../utils/shortcuts';

const emptyProduct = {
  name: '',
  sku: '',
  barcode: '',
  brandId: '',
  categoryId: '',
  model: '',
  description: '',
  unitId: '',
  purchasePrice: 0,
  sellingPrice: 0,
  mrp: 0,
  wholesalePrice: 0,
  minSellingPrice: 0,
  gstPercent: 18,
  hsnCode: '',
  stockQty: 0,
  minStockThreshold: 3,
  warrantyDays: 365,
  trackImei: false,
  storageAttr: '',
  colorAttr: '',
  status: 'ACTIVE',
  imageUrl: '' as string | null,
};

export const ProductsPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId, token } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyProduct);
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string>('');

  const [imeiModalProduct, setImeiModalProduct] = useState<any | null>(null);
  const [historyProductId, setHistoryProductId] = useState<string | null>(null);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkResult, setBulkResult] = useState<any | null>(null);
  const [barcodeCamOpen, setBarcodeCamOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteDialog, setDeleteDialog] = useState<{ mode: 'single' | 'selected' | 'all'; product?: any } | null>(null);

  const { data: products = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['products-list', branchId, q],
    queryFn: async () => (await apiClient.get(`/products?q=${encodeURIComponent(q)}`)).data.data,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await apiClient.get('/categories')).data.data,
  });

  const { data: brands = [] } = useQuery({
    queryKey: ['brands'],
    queryFn: async () => (await apiClient.get('/brands')).data.data,
  });

  const { data: units = [] } = useQuery({
    queryKey: ['units'],
    queryFn: async () => (await apiClient.get('/units')).data.data,
  });

  const { data: priceHistory = [] } = useQuery({
    queryKey: ['price-history', historyProductId],
    queryFn: async () => (await apiClient.get(`/products/${historyProductId}/price-history`)).data.data,
    enabled: Boolean(historyProductId),
  });

  const categoryChartData = useMemo(() => {
    const map = new Map<string, { category: string; units: number; value: number }>();
    for (const p of products) {
      const cat = p.category?.name || 'Other';
      const cur = map.get(cat) || { category: cat, units: 0, value: 0 };
      cur.units += Number(p.stockQty || 0);
      cur.value += Number(p.stockQty || 0) * Number(p.purchasePrice || 0);
      map.set(cat, cur);
    }
    return Array.from(map.values());
  }, [products]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const cleanName = collapseWhitespace(form.name);
      const cleanSku = formatSkuInput(form.sku);
      if (cleanName.length < 2) throw new Error('Product Name must be at least 2 characters.');
      if (!cleanSku) throw new Error('Product SKU is required.');
      if (!form.categoryId) throw new Error('Please select a Product Category.');
      const hsnErr = form.hsnCode ? validateHsn(form.hsnCode) : '';
      if (hsnErr) throw new Error(hsnErr);

      const payload = {
        name: cleanName,
        sku: cleanSku,
        barcode: form.barcode ? form.barcode.trim() : null,
        brandId: form.brandId || null,
        categoryId: form.categoryId,
        model: form.model ? collapseWhitespace(form.model) : null,
        description: form.description ? collapseWhitespace(form.description) : null,
        unitId: form.unitId || null,
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
        mrp: Number(form.mrp),
        wholesalePrice: form.wholesalePrice ? Number(form.wholesalePrice) : null,
        minSellingPrice: form.minSellingPrice ? Number(form.minSellingPrice) : null,
        gstPercent: Number(form.gstPercent),
        hsnCode: form.hsnCode ? formatHsnInput(form.hsnCode) : null,
        stockQty: Number(form.stockQty),
        minStockThreshold: Number(form.minStockThreshold),
        warrantyDays: Number(form.warrantyDays),
        trackImei: form.trackImei,
        variantAttributes:
          form.storageAttr || form.colorAttr ? { storage: form.storageAttr, color: form.colorAttr } : null,
        status: form.status,
      };

      const saved = editingId
        ? (await apiClient.put(`/products/${editingId}`, payload)).data.data
        : (await apiClient.post('/products', payload)).data.data;

      if (pendingImageFile) {
        const fd = new FormData();
        fd.append('image', pendingImageFile);
        await apiClient.post(`/products/${saved.id}/image`, fd);
      } else if (editingId && !form.imageUrl && imagePreviewUrl === '') {
        await apiClient.delete(`/products/${saved.id}/image`).catch(() => {});
      }

      return saved;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products-list'] });
      qc.invalidateQueries({ queryKey: ['products-pos'] });
      setDialogOpen(false);
      setPendingImageFile(null);
      showToast(editingId ? 'Product updated.' : 'Product created.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const bulkUploadMutation = useMutation({
    mutationFn: async () => {
      if (!bulkFile) throw new Error('Select a file first.');
      const fd = new FormData();
      fd.append('file', bulkFile);
      return (await apiClient.post('/products/bulk-upload', fd)).data.data;
    },
    onSuccess: (res) => {
      setBulkResult(res);
      qc.invalidateQueries({ queryKey: ['products-list'] });
      qc.invalidateQueries({ queryKey: ['products-pos'] });
      qc.invalidateQueries({ queryKey: ['inventory-valuation'] });
      showToast(`Imported ${res.stockUnitsAdded} stock units!`, 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const deleteProductsMutation = useMutation({
    mutationFn: async (target: { mode: 'single' | 'selected' | 'all'; product?: any }) => {
      if (target.mode === 'single' && target.product) {
        return (await apiClient.delete(`/products/${target.product.id}`)).data;
      }
      if (target.mode === 'all') {
        return (await apiClient.post('/products/bulk-delete', { deleteAll: true })).data;
      }
      return (await apiClient.post('/products/bulk-delete', { ids: selectedIds })).data;
    },
    onSuccess: (res) => {
      setDeleteDialog(null);
      setSelectedIds([]);
      qc.invalidateQueries({ queryKey: ['products-list'] });
      qc.invalidateQueries({ queryKey: ['products-pos'] });
      qc.invalidateQueries({ queryKey: ['inventory-valuation'] });
      showToast(res.message || 'Product(s) removed.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const openCreate = () => {
    setEditingId(null);
    setPendingImageFile(null);
    setImagePreviewUrl('');
    setForm({ ...emptyProduct, categoryId: categories[0]?.id || '', unitId: units[0]?.id || '' });
    setDialogOpen(true);
  };

  const openEdit = (p: any) => {
    setEditingId(p.id);
    setPendingImageFile(null);
    setImagePreviewUrl(p.imageUrl ? resolveAssetUrl(p.imageUrl) : '');
    setForm({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode || '',
      brandId: p.brandId || '',
      categoryId: p.categoryId,
      model: p.model || '',
      description: p.description || '',
      unitId: p.unitId || '',
      purchasePrice: Number(p.purchasePrice),
      sellingPrice: Number(p.sellingPrice),
      mrp: Number(p.mrp),
      wholesalePrice: Number(p.wholesalePrice || 0),
      minSellingPrice: Number(p.minSellingPrice || 0),
      gstPercent: Number(p.gstPercent),
      hsnCode: p.hsnCode || '',
      stockQty: p.stockQty,
      minStockThreshold: p.minStockThreshold,
      warrantyDays: p.warrantyDays,
      trackImei: p.trackImei,
      storageAttr: p.variantAttributes?.storage || '',
      colorAttr: p.variantAttributes?.color || '',
      status: p.status,
      imageUrl: p.imageUrl || null,
    });
    setDialogOpen(true);
  };

  useShortcutListener(
    {
      search: () => searchRef.current?.focus(),
      'new-record': openCreate,
      save: () => {
        if (dialogOpen) saveMutation.mutate();
      },
      escape: () => {
        setDialogOpen(false);
        setImeiModalProduct(null);
        setHistoryProductId(null);
        setBulkOpen(false);
      },
    },
    [dialogOpen, categories, units]
  );

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
  };

  const templateUrl = `${getApiBaseUrl()}/products/bulk-template?token=${encodeURIComponent(token || '')}`;
  const exportStockUrl = (fmt: 'xlsx' | 'csv') =>
    `${getApiBaseUrl()}/products/export?format=${fmt}&token=${encodeURIComponent(token || '')}`;

  const visibleProducts = products.filter((p: any) => {
    if (p.status === 'DISCONTINUED') return false;
    const catOk = !catFilter || p.categoryId === catFilter;
    const stockOk =
      !stockFilter ||
      (stockFilter === 'OUT'
        ? p.stockQty <= 0
        : stockFilter === 'LOW'
          ? p.stockQty > 0 && p.stockQty <= p.minStockThreshold
          : p.stockQty > p.minStockThreshold);
    return catOk && stockOk;
  });

  const columns: DataColumn<any>[] = [
    {
      id: 'name',
      label: 'Product',
      sortable: true,
      sortValue: (p) => p.name,
      exportValue: (p) => p.name,
      render: (p) => (
        <Stack direction="row" spacing={1.25} alignItems="center">
          <Avatar
            src={p.imageUrl ? resolveAssetUrl(p.imageUrl) : undefined}
            variant="rounded"
            sx={{ width: 38, height: 38, bgcolor: 'action.hover', color: 'primary.main' }}
          >
            <Smartphone size={18} />
          </Avatar>
          <Box>
            <Typography variant="body2" fontWeight={600}>{p.name}</Typography>
            {p.variantAttributes && (
              <Typography variant="caption" color="text.secondary">
                {[p.variantAttributes.storage, p.variantAttributes.color].filter(Boolean).join(' • ')}
              </Typography>
            )}
          </Box>
        </Stack>
      ),
    },
    {
      id: 'sku',
      label: 'SKU / Barcode',
      sortable: true,
      sortValue: (p) => p.sku,
      exportValue: (p) => `${p.sku} ${p.barcode || ''}`.trim(),
      render: (p) => (
        <Box>
          <Typography variant="body2">{p.sku}</Typography>
          <Typography variant="caption" color="text.secondary">{p.barcode || '-'}</Typography>
        </Box>
      ),
    },
    {
      id: 'category',
      label: 'Category',
      sortable: true,
      sortValue: (p) => p.category?.name || '',
      exportValue: (p) => p.category?.name || '-',
      render: (p) => p.category?.name || '-',
    },
    {
      id: 'cost',
      label: 'Cost',
      align: 'right',
      sortable: true,
      sortValue: (p) => Number(p.purchasePrice),
      exportValue: (p) => Number(p.purchasePrice),
      render: (p) => <span className="tabular-nums">{currency}{Number(p.purchasePrice).toFixed(2)}</span>,
    },
    {
      id: 'selling',
      label: 'Selling',
      align: 'right',
      sortable: true,
      sortValue: (p) => Number(p.sellingPrice),
      exportValue: (p) => Number(p.sellingPrice),
      render: (p) => <span className="tabular-nums">{currency}{Number(p.sellingPrice).toFixed(2)}</span>,
    },
    {
      id: 'margin',
      label: 'Margin',
      align: 'right',
      sortable: true,
      sortValue: (p) => {
        const sell = Number(p.sellingPrice);
        return sell > 0 ? ((sell - Number(p.purchasePrice)) / sell) * 100 : 0;
      },
      render: (p) => {
        const cost = Number(p.purchasePrice);
        const sell = Number(p.sellingPrice);
        const margin = sell - cost;
        const pct = sell > 0 ? ((margin / sell) * 100).toFixed(1) : '0.0';
        return (
          <Chip
            size="small"
            icon={<TrendingUp size={13} />}
            label={`${pct}%`}
            color={margin >= 0 ? 'success' : 'error'}
            variant="outlined"
          />
        );
      },
    },
    {
      id: 'gst',
      label: 'GST / HSN',
      align: 'right',
      render: (p) => `${Number(p.gstPercent)}% / ${p.hsnCode || '-'}`,
    },
    {
      id: 'stockQty',
      label: 'Stock',
      align: 'right',
      sortable: true,
      sortValue: (p) => p.stockQty,
      exportValue: (p) => p.stockQty,
      render: (p) => (
        <Chip
          size="small"
          label={p.stockQty}
          color={p.stockQty <= 0 ? 'error' : p.stockQty <= p.minStockThreshold ? 'warning' : 'success'}
        />
      ),
    },
    {
      id: 'imei',
      label: 'IMEI',
      render: (p) =>
        p.trackImei ? (
          <Chip
            size="small"
            color="primary"
            label={`Tracked (${p.serializedDevices?.length ?? 0})`}
            onClick={(e) => {
              e.stopPropagation();
              setImeiModalProduct(p);
            }}
            clickable
          />
        ) : (
          '-'
        ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (p) => (
        <Stack direction="row" spacing={0.25} justifyContent="flex-end" onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Edit Product & Photo"><IconButton size="small" onClick={() => openEdit(p)}><Edit size={16} /></IconButton></Tooltip>
          <Tooltip title="Manage Bulk IMEIs (Add / Remove)"><IconButton size="small" color="primary" onClick={() => setImeiModalProduct(p)}><QrCode size={16} /></IconButton></Tooltip>
          <Tooltip title="Price History"><IconButton size="small" onClick={() => setHistoryProductId(p.id)}><History size={16} /></IconButton></Tooltip>
          <Tooltip title="Delete Product"><IconButton size="small" color="error" onClick={() => setDeleteDialog({ mode: 'single', product: p })}><Trash2 size={16} /></IconButton></Tooltip>
        </Stack>
      ),
    },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Products, Photos & Bulk IMEI"
        subtitle="Manage catalog, product photos, bulk Excel/CSV stock uploads, and bulk IMEI/serial inventory"
        actions={
          <>
            {products.length > 0 && (
              <Button
                variant="outlined"
                color="error"
                startIcon={<Trash2 size={16} />}
                onClick={() => setDeleteDialog({ mode: 'all' })}
              >
                Remove All ({products.length})
              </Button>
            )}
            <Button
              variant="outlined"
              color="secondary"
              startIcon={<Upload size={16} />}
              onClick={() => {
                setBulkResult(null);
                setBulkFile(null);
                setBulkOpen(true);
              }}
            >
              Bulk Upload
            </Button>
            <Button variant="contained" startIcon={<Plus size={18} />} onClick={openCreate}>
              Add Product (Ctrl+N)
            </Button>
          </>
        }
      />

      {settings?.enableImeiTracking === false && (
        <Alert severity="info">
          Global IMEI Billing Enforcement is currently <strong>DISABLED</strong> in Settings. POS bills IMEI-tracked items by quantity without prompting for IMEIs.
        </Alert>
      )}

      {categoryChartData.length > 0 && (
        <GlassCard sx={{ p: 2.25 }}>
          <Typography variant="subtitle1" mb={1}>Stock Units by Category</Typography>
          <ResponsiveContainer width="100%" height={175}>
            <BarChart data={categoryChartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
              <XAxis dataKey="category" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <RechartsTooltip />
              <Bar dataKey="units" fill="#4F46E5" radius={[6, 6, 0, 0]} name="Units In Stock" />
            </BarChart>
          </ResponsiveContainer>
        </GlassCard>
      )}

      <DataTable
        rows={visibleProducts}
        columns={columns}
        getRowId={(p) => p.id}
        loading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        selectable
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        bulkActions={(ids) => (
          <Button
            size="small"
            variant="contained"
            color="error"
            startIcon={<Trash2 size={14} />}
            onClick={() => setDeleteDialog({ mode: 'selected' })}
          >
            Delete Selected ({ids.length})
          </Button>
        )}
        searchInputRef={searchRef}
        searchValue={q}
        onSearchChange={setQ}
        searchPlaceholder="Search SKU, barcode, model, or name (Ctrl+F)..."
        hasActiveFilter={Boolean(catFilter || stockFilter)}
        onResetFilters={() => { setCatFilter(''); setStockFilter(''); }}
        filters={
          <>
            <TextField select size="small" label="Category" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} sx={{ minWidth: 150 }}>
              <MenuItem value="">All Categories</MenuItem>
              {categories.map((c: any) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Stock" value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} sx={{ minWidth: 135 }}>
              <MenuItem value="">All Stock</MenuItem>
              <MenuItem value="HEALTHY">In Stock</MenuItem>
              <MenuItem value="LOW">Low Stock</MenuItem>
              <MenuItem value="OUT">Out of Stock</MenuItem>
            </TextField>
          </>
        }
        onExportExcel={() => window.open(exportStockUrl('xlsx'), '_blank')}
        onExportCsv={() => window.open(exportStockUrl('csv'), '_blank')}
        onRowClick={(p) => openEdit(p)}
        emptyIllustration="products"
        emptyTitle="Your product catalog is waiting."
        emptyDescription="Add your first product or import an Excel sheet to start managing your inventory."
        emptyActionLabel="Add Product"
        onEmptyAction={openCreate}
      />

      {/* Product Form Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editingId ? 'Edit Product' : 'New Product'}</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} mt={0.2}>
            <Grid size={{ xs: 12 }}>
              <Stack direction="row" spacing={2} alignItems="center" p={1.5} border="1px dashed" borderColor="divider" borderRadius={2}>
                <Avatar src={imagePreviewUrl || undefined} variant="rounded" sx={{ width: 64, height: 64, bgcolor: 'action.hover', color: 'primary.main' }}>
                  <Smartphone size={28} />
                </Avatar>
                <Box flex={1}>
                  <Typography variant="subtitle2">Product Image</Typography>
                  <Typography variant="caption" color="text.secondary" display="block">
                    Displayed in POS product grid and catalog table (PNG/JPG/WebP up to 5 MB)
                  </Typography>
                </Box>
                <Button component="label" size="small" variant="outlined" startIcon={<Upload size={15} />}>
                  {imagePreviewUrl ? 'Change Photo' : 'Upload Photo'}
                  <input type="file" accept="image/*" hidden onChange={handleImagePick} />
                </Button>
                {imagePreviewUrl && (
                  <IconButton
                    size="small"
                    color="error"
                    onClick={() => {
                      setPendingImageFile(null);
                      setImagePreviewUrl('');
                      setForm({ ...form, imageUrl: null });
                    }}
                    title="Remove Image"
                  >
                    <Trash2 size={16} />
                  </IconButton>
                )}
              </Stack>
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Product Name"
                placeholder="e.g. Apple iPhone 16 128GB Black"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                onBlur={() => setForm((f) => ({ ...f, name: collapseWhitespace(f.name) }))}
                fullWidth
                required
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <TextField
                label="SKU"
                placeholder="e.g. IPH16-128-BLK"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: formatSkuInput(e.target.value) })}
                fullWidth
                required
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <TextField
                label="Barcode"
                placeholder="e.g. 890100000101"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value.trim() })}
                fullWidth
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title="Scan barcode using Camera">
                        <IconButton size="small" edge="end" onClick={() => setBarcodeCamOpen(true)}>
                          <Camera size={16} />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField select label="Category" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} fullWidth required>
                {categories.map((c: any) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField select label="Brand" value={form.brandId} onChange={(e) => setForm({ ...form, brandId: e.target.value })} fullWidth>
                <MenuItem value="">None</MenuItem>
                {brands.map((b: any) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Model" placeholder="e.g. A3287 / SM-S921B" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} fullWidth />
            </Grid>

            <Grid size={{ xs: 6, sm: 3 }}><NumberField label="Purchase Price (Cost)" placeholder="0.00" value={form.purchasePrice} onValueChange={(v) => setForm({ ...form, purchasePrice: v })} fullWidth /></Grid>
            <Grid size={{ xs: 6, sm: 3 }}><NumberField label="Selling Price" placeholder="0.00" value={form.sellingPrice} onValueChange={(v) => setForm({ ...form, sellingPrice: v })} fullWidth /></Grid>
            <Grid size={{ xs: 6, sm: 3 }}><NumberField label="MRP" placeholder="0.00" value={form.mrp} onValueChange={(v) => setForm({ ...form, mrp: v })} fullWidth /></Grid>
            <Grid size={{ xs: 6, sm: 3 }}><NumberField label="Min Selling Price" placeholder="0.00" value={form.minSellingPrice} onValueChange={(v) => setForm({ ...form, minSellingPrice: v })} fullWidth /></Grid>

            <Grid size={{ xs: 6, sm: 3 }}><NumberField label="GST %" placeholder="18" value={form.gstPercent} onValueChange={(v) => setForm({ ...form, gstPercent: Math.min(28, Math.max(0, v)) })} fullWidth /></Grid>
            <Grid size={{ xs: 6, sm: 3 }}>
              <TextField
                label="HSN Code"
                placeholder="e.g. 85171300"
                value={form.hsnCode}
                onChange={(e) => setForm({ ...form, hsnCode: formatHsnInput(e.target.value) })}
                error={Boolean(form.hsnCode && validateHsn(form.hsnCode))}
                helperText={form.hsnCode ? validateHsn(form.hsnCode) || undefined : undefined}
                fullWidth
              />
            </Grid>
            <Grid size={{ xs: 6, sm: 3 }}><NumberField label="Opening Stock Qty" placeholder="0" allowDecimal={false} disabled={Boolean(editingId) || form.trackImei} value={form.stockQty} onValueChange={(v) => setForm({ ...form, stockQty: v })} fullWidth /></Grid>
            <Grid size={{ xs: 6, sm: 3 }}><NumberField label="Low Stock Alert" placeholder="3" allowDecimal={false} value={form.minStockThreshold} onValueChange={(v) => setForm({ ...form, minStockThreshold: v })} fullWidth /></Grid>

            <Grid size={{ xs: 6, sm: 4 }}><TextField label="Storage Variant" placeholder="e.g. 256GB" value={form.storageAttr} onChange={(e) => setForm({ ...form, storageAttr: e.target.value })} fullWidth /></Grid>
            <Grid size={{ xs: 6, sm: 4 }}><TextField label="Color Variant" placeholder="e.g. Titanium Black" value={form.colorAttr} onChange={(e) => setForm({ ...form, colorAttr: e.target.value })} fullWidth /></Grid>
            <Grid size={{ xs: 12, sm: 4 }}><NumberField label="Warranty (Days)" placeholder="365" allowDecimal={false} value={form.warrantyDays} onValueChange={(v) => setForm({ ...form, warrantyDays: v })} fullWidth /></Grid>

            <Grid size={{ xs: 12 }}>
              <FormControlLabel
                control={<Switch checked={form.trackImei} onChange={(e) => setForm({ ...form, trackImei: e.target.checked })} />}
                label="Track Individual IMEI / Serial Numbers for this Product"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={saveMutation.isPending ? <CircularProgress size={15} color="inherit" /> : undefined}
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? 'Saving...' : editingId ? 'Save Changes' : 'Create Product'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Bulk Stock Upload Dialog */}
      <Dialog open={bulkOpen} onClose={() => setBulkOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Bulk Stock Upload (Excel / CSV)</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Alert severity="info">
              Download the standard Excel format, fill in your products/IMEIs/stock quantities, and upload it below.
            </Alert>
            <Button variant="outlined" startIcon={<Download size={16} />} href={templateUrl} target="_blank">
              Download Bulk Upload Template (.xlsx)
            </Button>

            <Box sx={{ p: 3, border: '2px dashed', borderColor: 'primary.main', borderRadius: 2.5, textAlign: 'center', bgcolor: 'action.hover' }}>
              <Button component="label" variant="contained" startIcon={<Upload size={16} />}>
                {bulkFile ? bulkFile.name : 'Choose .xlsx or .csv File'}
                <input type="file" accept=".xlsx,.csv" hidden onChange={(e) => setBulkFile(e.target.files?.[0] || null)} />
              </Button>
              <Typography variant="caption" display="block" color="text.secondary" mt={1}>
                Supports Excel (.xlsx) and CSV (.csv) up to 15 MB
              </Typography>
            </Box>

            {bulkResult && (
              <Alert severity={bulkResult.errors?.length ? 'warning' : 'success'}>
                <Typography variant="body2" fontWeight={600}>
                  Created: {bulkResult.createdCount} | Updated: {bulkResult.updatedCount} | Stock Units Added: {bulkResult.stockUnitsAdded} | IMEIs Added: {bulkResult.imeisAdded}
                </Typography>
                {bulkResult.errors?.map((err: any, i: number) => (
                  <Typography key={i} variant="caption" display="block">
                    Row {err.row} ({err.sku}): {err.message}
                  </Typography>
                ))}
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkOpen(false)}>Close</Button>
          <Button
            variant="contained"
            startIcon={bulkUploadMutation.isPending ? <CircularProgress size={15} color="inherit" /> : <Upload size={15} />}
            disabled={!bulkFile || bulkUploadMutation.isPending}
            onClick={() => bulkUploadMutation.mutate()}
          >
            {bulkUploadMutation.isPending ? 'Uploading...' : 'Import Stock'}
          </Button>
        </DialogActions>
      </Dialog>

      <ImeiManagerDialog open={Boolean(imeiModalProduct)} product={imeiModalProduct} onClose={() => setImeiModalProduct(null)} />

      <ConfirmDialog
        open={Boolean(deleteDialog)}
        title={
          deleteDialog?.mode === 'all'
            ? `Remove All ${products.length} Products?`
            : deleteDialog?.mode === 'selected'
              ? `Delete ${selectedIds.length} Selected Product(s)?`
              : `Delete Product "${deleteDialog?.product?.name || ''}"?`
        }
        message="Unused products are removed permanently. Products linked to existing bills or purchases are safely discontinued so invoice records stay intact."
        confirmLabel="Remove"
        confirmColor="error"
        loading={deleteProductsMutation.isPending}
        onConfirm={() => deleteDialog && deleteProductsMutation.mutate(deleteDialog)}
        onClose={() => setDeleteDialog(null)}
      />

      <CameraBarcodeDialog
        open={barcodeCamOpen}
        onClose={() => setBarcodeCamOpen(false)}
        title="Scan Product Barcode / QR"
        onDetect={(code) => {
          setForm((f) => ({ ...f, barcode: code }));
          showToast(`Barcode captured: ${code}`, 'success');
        }}
      />

      <Dialog open={Boolean(historyProductId)} onClose={() => setHistoryProductId(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Price History</DialogTitle>
        <DialogContent dividers>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Date</TableCell>
                <TableCell>Old → New Cost</TableCell>
                <TableCell>Old → New Selling</TableCell>
                <TableCell>Reason</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {priceHistory.map((h: any) => (
                <TableRow key={h.id}>
                  <TableCell>{new Date(h.createdAt).toLocaleDateString('en-IN')}</TableCell>
                  <TableCell>{Number(h.oldPurchasePrice)} → {Number(h.newPurchasePrice)}</TableCell>
                  <TableCell>{Number(h.oldSellingPrice)} → {Number(h.newSellingPrice)}</TableCell>
                  <TableCell>{h.reason || '-'}</TableCell>
                </TableRow>
              ))}
              {priceHistory.length === 0 && (
                <TableRow><TableCell colSpan={4} align="center">No price changes recorded</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </DialogContent>
      </Dialog>
    </Stack>
  );
};
