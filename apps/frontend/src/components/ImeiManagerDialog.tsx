import React, { useMemo, useState } from 'react';
import {
  Alert,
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
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Plus, Trash2 } from 'lucide-react';
import { formatImeiInput } from '@mobileshop/shared';
import { apiClient } from '../api/client';
import { useToast } from './ToastProvider';
import { CameraBarcodeDialog } from './CameraBarcodeDialog';

interface ImeiManagerDialogProps {
  open: boolean;
  product: { id: string; name: string; sku: string; model?: string | null } | null;
  onClose: () => void;
}

export const ImeiManagerDialog: React.FC<ImeiManagerDialogProps> = ({ open, product, onClose }) => {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [tab, setTab] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [bulkText, setBulkText] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [color, setColor] = useState('');
  const [storage, setStorage] = useState('');
  const [modelNumber, setModelNumber] = useState('');

  const { data: devices = [], isLoading } = useQuery({
    queryKey: ['product-devices', product?.id, search, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (product?.id) params.set('productId', product.id);
      if (search.trim()) params.set('q', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      return (await apiClient.get(`/devices?${params.toString()}`)).data.data;
    },
    enabled: Boolean(open && product?.id),
  });

  const parsedImeis = useMemo(() => {
    const tokens = bulkText
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(tokens));
  }, [bulkText]);

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['product-devices'] });
    qc.invalidateQueries({ queryKey: ['devices-list'] });
    qc.invalidateQueries({ queryKey: ['products-list'] });
    qc.invalidateQueries({ queryKey: ['products-pos'] });
    qc.invalidateQueries({ queryKey: ['inventory-valuation'] });
    qc.invalidateQueries({ queryKey: ['stock-movements'] });
  };

  const bulkAddMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/devices/bulk', {
          productId: product!.id,
          imeis: parsedImeis,
          color: color.trim() || null,
          storage: storage.trim() || null,
          modelNumber: modelNumber.trim() || product?.model || null,
        })
      ).data.data,
    onSuccess: (res) => {
      invalidateAll();
      setBulkText('');
      setTab(0);
      const skippedMsg = res.skippedDuplicates?.length
        ? ` (${res.skippedDuplicates.length} duplicate(s) skipped)`
        : '';
      showToast(`Added ${res.addedCount} IMEI(s) to stock${skippedMsg}.`, 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const bulkRemoveMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/devices/bulk-remove', {
          deviceIds: selectedIds,
          reason: `Removed via IMEI Manager for ${product?.sku}`,
        })
      ).data.data,
    onSuccess: (res) => {
      invalidateAll();
      setSelectedIds([]);
      showToast(`Removed ${res.removedCount} IMEI(s) from stock.`, 'info');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'IN_STOCK' | 'DEFECTIVE' | 'RETURNED' }) =>
      (await apiClient.patch(`/devices/${id}/status`, { status })).data.data,
    onSuccess: () => {
      invalidateAll();
      showToast('Device status updated.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  if (!product) return null;

  const selectableDevices = devices.filter((d: any) => d.status !== 'SOLD');
  const allSelected =
    selectableDevices.length > 0 && selectableDevices.every((d: any) => selectedIds.includes(d.id));

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        IMEI / Serial Bulk Manager — {product.name} ({product.sku})
      </DialogTitle>
      <DialogContent dividers>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
          <Tab label={`Registered IMEIs (${devices.length})`} />
          <Tab label="Bulk Add IMEIs" />
        </Tabs>

        {tab === 0 && (
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="space-between" alignItems={{ sm: 'center' }}>
              <Stack direction="row" spacing={1.5}>
                <TextField
                  size="small"
                  placeholder="Search IMEI or Serial..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <TextField
                  select
                  size="small"
                  label="Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  sx={{ minWidth: 140 }}
                >
                  <MenuItem value="ALL">All</MenuItem>
                  <MenuItem value="IN_STOCK">In Stock</MenuItem>
                  <MenuItem value="SOLD">Sold</MenuItem>
                  <MenuItem value="DEFECTIVE">Defective</MenuItem>
                  <MenuItem value="RETURNED">Returned</MenuItem>
                </TextField>
              </Stack>

              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  startIcon={bulkRemoveMutation.isPending ? <CircularProgress size={14} /> : <Trash2 size={15} />}
                  disabled={selectedIds.length === 0 || bulkRemoveMutation.isPending}
                  onClick={() => bulkRemoveMutation.mutate()}
                >
                  Remove Selected ({selectedIds.length})
                </Button>
                <Button size="small" variant="contained" startIcon={<Plus size={15} />} onClick={() => setTab(1)}>
                  Bulk Add
                </Button>
              </Stack>
            </Stack>

            <TableContainer sx={{ maxHeight: 360, overflow: 'auto' }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={allSelected}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? selectableDevices.map((d: any) => d.id) : [])
                        }
                      />
                    </TableCell>
                    <TableCell>IMEI / Serial</TableCell>
                    <TableCell>Variant</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Invoice / Customer</TableCell>
                    <TableCell align="right">Quick Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={6} align="center">Loading IMEIs...</TableCell>
                    </TableRow>
                  ) : devices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} align="center">No IMEI / Serial devices found.</TableCell>
                    </TableRow>
                  ) : (
                    devices.map((d: any) => {
                      const isSold = d.status === 'SOLD';
                      const checked = selectedIds.includes(d.id);
                      return (
                        <TableRow key={d.id} hover>
                          <TableCell padding="checkbox">
                            <Checkbox
                              size="small"
                              disabled={isSold}
                              checked={checked}
                              onChange={(e) =>
                                setSelectedIds((prev) =>
                                  e.target.checked ? [...prev, d.id] : prev.filter((id) => id !== d.id)
                                )
                              }
                            />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>{d.imei1 || d.serialNumber}</TableCell>
                          <TableCell>{[d.storage, d.color].filter(Boolean).join(' • ') || '-'}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={d.status}
                              color={
                                d.status === 'IN_STOCK'
                                  ? 'success'
                                  : d.status === 'SOLD'
                                    ? 'primary'
                                    : d.status === 'DEFECTIVE'
                                      ? 'error'
                                      : 'warning'
                              }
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
                                  statusMutation.mutate({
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
                    })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Stack>
        )}

        {tab === 1 && (
          <Stack spacing={2}>
            <Alert severity="info">
              Scan boxes with your barcode scanner device, use your webcam/camera, or paste multiple IMEI / Serial numbers below (one per line or comma-separated). Stock quantity updates automatically!
            </Alert>
            <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
              <Typography variant="caption" color="text.secondary">
                Supports continuous multi-IMEI camera scanning and USB barcode readers
              </Typography>
              <Button
                size="small"
                variant="outlined"
                startIcon={<Camera size={15} />}
                onClick={() => setCameraOpen(true)}
              >
                Scan IMEIs with Camera
              </Button>
            </Stack>
            <TextField
              label="IMEI / Serial Numbers"
              placeholder={'356938035643801\n356938035643802\n356938035643803'}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              multiline
              rows={6}
              fullWidth
              autoFocus
            />
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField label="Color (Optional)" placeholder="e.g. Titanium Black" value={color} onChange={(e) => setColor(e.target.value)} fullWidth size="small" />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField label="Storage (Optional)" placeholder="e.g. 256GB" value={storage} onChange={(e) => setStorage(e.target.value)} fullWidth size="small" />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField label="Model No (Optional)" placeholder="e.g. A3287" value={modelNumber} onChange={(e) => setModelNumber(e.target.value)} fullWidth size="small" />
              </Grid>
            </Grid>
            <Box display="flex" justifyContent="space-between" alignItems="center">
              <Chip color="primary" label={`${parsedImeis.length} unique IMEI(s) ready to add`} />
              <Button
                variant="contained"
                startIcon={bulkAddMutation.isPending ? <CircularProgress size={15} color="inherit" /> : <Plus size={16} />}
                disabled={parsedImeis.length === 0 || bulkAddMutation.isPending}
                onClick={() => bulkAddMutation.mutate()}
              >
                {bulkAddMutation.isPending ? 'Adding...' : `Add ${parsedImeis.length} IMEI(s) to Stock`}
              </Button>
            </Box>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>

      <CameraBarcodeDialog
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        defaultContinuous
        title={`Scan IMEI / Serial — ${product.name}`}
        onDetect={(raw) => {
          const clean = formatImeiInput(raw);
          if (!clean) return;
          setBulkText((prev) => {
            const existing = prev
              .split(/[\r\n,;]+/)
              .map((s) => s.trim().toUpperCase())
              .filter(Boolean);
            if (existing.includes(clean)) {
              showToast(`IMEI ${clean} is already in the list.`, 'warning');
              return prev;
            }
            showToast(`Captured IMEI: ${clean}`, 'success');
            return prev.trim() ? `${prev.trim()}\n${clean}` : clean;
          });
        }}
      />
    </Dialog>
  );
};
