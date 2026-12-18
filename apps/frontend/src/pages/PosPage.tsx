import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
  Grid2 as Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Barcode,
  Camera,
  CheckCircle2,
  Clock,
  Flame,
  ListPlus,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  Receipt,
  ScanBarcode,
  Search,
  Smartphone,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { calculateInvoiceTotals, hasPermission, PERMISSIONS } from '@mobileshop/shared';
import { apiClient, resolveAssetUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { usePosStore } from '../store/usePosStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { InvoicePreviewDialog } from '../components/InvoicePreviewDialog';
import { CameraBarcodeDialog } from '../components/CameraBarcodeDialog';
import { NumberField } from '../components/NumberField';
import { TableSkeleton } from '../components/LoadingState';
import { EmptyState } from '../components/EmptyState';
import { isEditableElement, useShortcutListener } from '../utils/shortcuts';

export const PosPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { user, settings, setSettings, branchId, favoriteProductIds, toggleFavoriteProduct } = useAppStore();
  const cart = usePosStore();
  const currency = settings?.currencySymbol || '₹';
  const imeiBillingEnabled = settings?.enableImeiTracking !== false;
  const canManageSettings = hasPermission(user?.permissions || [], PERMISSIONS.SETTINGS_MANAGE);

  const canCustomPrice = hasPermission(user?.permissions || [], PERMISSIONS.POS_CUSTOM_PRICE);
  const canDiscount = hasPermission(user?.permissions || [], PERMISSIONS.POS_DISCOUNT);

  const [search, setSearch] = useState('');
  const [scanInput, setScanInput] = useState('');
  const productSearchRef = useRef<HTMLInputElement | null>(null);
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const customerPhoneRef = useRef<HTMLInputElement | null>(null);
  const [scanning, setScanning] = useState(false);
  const [multiScanMode, setMultiScanMode] = useState(false);
  const [cameraScanOpen, setCameraScanOpen] = useState(false);
  const [scannerWedgeEnabled, setScannerWedgeEnabled] = useState(true);
  const [bulkScanOpen, setBulkScanOpen] = useState(false);
  const [bulkScanText, setBulkScanText] = useState('');
  const [scannedQueue, setScannedQueue] = useState<
    Array<{
      id: string;
      code: string;
      status: 'READY' | 'OUT_OF_STOCK' | 'NOT_FOUND';
      product?: any;
      device?: any;
      selectedDeviceId?: string;
      quantity: number;
      error?: string;
    }>
  >([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('ALL');
  const [quickFilter, setQuickFilter] = useState<'ALL' | 'FAVORITES' | 'RECENT' | 'FREQUENT'>('ALL');

  const [imeiPickerProduct, setImeiPickerProduct] = useState<any | null>(null);
  const [heldBillsOpen, setHeldBillsOpen] = useState(false);
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', mobile: '', email: '', state: settings?.state || 'Karnataka', gstin: '' });

  // Inline customer quick-search / direct entry
  const [inlinePhone, setInlinePhone] = useState('');
  const [inlineName, setInlineName] = useState('');
  const [inlineEmail, setInlineEmail] = useState('');

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [payments, setPayments] = useState<Array<{ paymentMethod: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'OTHER'; amount: number; referenceNo: string }>>([
    { paymentMethod: 'CASH', amount: 0, referenceNo: '' },
  ]);
  const [completedInvoice, setCompletedInvoice] = useState<any | null>(null);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await apiClient.get('/categories')).data.data,
  });

  const { data: products = [], isLoading: productsLoading } = useQuery({
    queryKey: ['products-pos', branchId],
    queryFn: async () => (await apiClient.get('/products?status=ACTIVE')).data.data,
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-pos', branchId],
    queryFn: async () => (await apiClient.get('/customers')).data.data,
  });

  const { data: heldBills = [] } = useQuery({
    queryKey: ['held-bills', branchId],
    queryFn: async () => (await apiClient.get('/held-bills')).data.data,
  });

  const { data: posHighlights } = useQuery({
    queryKey: ['pos-highlights', branchId],
    queryFn: async () => (await apiClient.get('/pos/highlights')).data.data as { recentlySoldIds: string[]; frequentlySoldIds: string[] },
  });

  useEffect(() => {
    if (!cart.customerId && !inlinePhone && !inlineName && customers.length > 0) {
      const walkIn = customers.find((c: any) => c.isWalkIn) || customers[0];
      if (walkIn) cart.setCustomer(walkIn.id, walkIn.name, walkIn.mobile, walkIn.email || '');
    }
  }, [customers]);

  const matchingCustomers = useMemo(() => {
    const pq = inlinePhone.trim().toLowerCase();
    const nq = inlineName.trim().toLowerCase();
    if (!pq && !nq) return [];
    return customers
      .filter((c: any) => !c.isWalkIn)
      .filter((c: any) => {
        const mobileMatch = pq && c.mobile?.toLowerCase().includes(pq);
        const nameMatch = nq && c.name?.toLowerCase().includes(nq);
        return mobileMatch || nameMatch;
      })
      .slice(0, 4);
  }, [customers, inlinePhone, inlineName]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p: any) => {
      const catMatch = selectedCategoryId === 'ALL' || p.categoryId === selectedCategoryId;
      const textMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        (p.model && p.model.toLowerCase().includes(q));
      const quickMatch =
        quickFilter === 'ALL'
          ? true
          : quickFilter === 'FAVORITES'
            ? favoriteProductIds.includes(p.id)
            : quickFilter === 'RECENT'
              ? (posHighlights?.recentlySoldIds || []).includes(p.id)
              : (posHighlights?.frequentlySoldIds || []).includes(p.id);
      return catMatch && textMatch && quickMatch;
    });
  }, [products, selectedCategoryId, search, quickFilter, favoriteProductIds, posHighlights]);

  const totals = useMemo(() => {
    return calculateInvoiceTotals({
      items: cart.items.map((i) => ({
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discountAmount: i.discountAmount,
        gstPercent: i.gstPercent,
        taxMode: cart.taxMode,
      })),
      supplyType: cart.isGst ? cart.supplyType : 'NON_GST',
      invoiceDiscountAmount: cart.invoiceDiscountAmount,
      roundToNearestRupee: settings?.roundToNearestRupee ?? true,
    });
  }, [cart.items, cart.isGst, cart.supplyType, cart.taxMode, cart.invoiceDiscountAmount, settings]);

  const enqueueScannedCodes = async (rawCodes: string[]) => {
    const codes = rawCodes.map((c) => c.trim()).filter(Boolean);
    if (codes.length === 0) return;
    setScanning(true);
    try {
      const res = await apiClient.post('/products/scan-batch', { codes });
      const results: Array<any> = res.data.data || [];
      setScannedQueue((prev) => {
        const next = [...prev];
        for (const r of results) {
          if (!r.found) {
            next.push({
              id: `nf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              code: r.code,
              status: 'NOT_FOUND',
              quantity: 1,
              error: r.error || 'Not found',
            });
            continue;
          }
          const prod = r.product;
          if (prod.stockQty <= 0) {
            next.push({
              id: `oos-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              code: r.code,
              status: 'OUT_OF_STOCK',
              product: prod,
              device: r.device,
              quantity: 0,
              error: 'Out of stock',
            });
            continue;
          }
          if (r.type === 'SERIALIZED_DEVICE' && r.device) {
            if (!next.some((item) => item.device?.id === r.device.id)) {
              next.push({
                id: `dev-${r.device.id}`,
                code: r.code,
                status: 'READY',
                product: prod,
                device: r.device,
                selectedDeviceId: r.device.id,
                quantity: 1,
              });
            }
            continue;
          }
          // Non-serialized or generic barcode match: merge & increment quantity dynamically
          const existingIdx = next.findIndex(
            (item) => item.status === 'READY' && item.product?.id === prod.id && !item.device && !(imeiBillingEnabled && prod.trackImei)
          );
          if (existingIdx >= 0) {
            const cur = next[existingIdx];
            const updatedQty = Math.min(prod.stockQty, cur.quantity + 1);
            if (cur.quantity >= prod.stockQty) {
              showToast(`Maximum available stock (${prod.stockQty}) reached for ${prod.name}`, 'warning');
            }
            next[existingIdx] = { ...cur, quantity: updatedQty };
          } else {
            const defaultDevId =
              imeiBillingEnabled && prod.trackImei ? prod.serializedDevices?.[0]?.id || '' : undefined;
            next.push({
              id: `prod-${prod.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              code: r.code,
              status: 'READY',
              product: prod,
              device: null,
              selectedDeviceId: defaultDevId,
              quantity: 1,
            });
          }
        }
        return next;
      });
    } catch (err: any) {
      showToast(err.message || 'Batch scan failed', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleAddQueueToCart = () => {
    const readyItems = scannedQueue.filter((q) => q.status === 'READY' && q.product);
    if (readyItems.length === 0) {
      showToast('No valid scanned items to add.', 'warning');
      return;
    }

    let addedCount = 0;
    for (const entry of readyItems) {
      const prod = entry.product;
      const needsImei = imeiBillingEnabled && prod.trackImei;
      if (entry.device) {
        cart.addItem({
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          hsnSacCode: prod.hsnCode,
          quantity: 1,
          unitPrice: Number(entry.device.sellingPrice || prod.sellingPrice),
          originalPrice: Number(entry.device.sellingPrice || prod.sellingPrice),
          discountPercent: 0,
          discountAmount: 0,
          gstPercent: Number(prod.gstPercent),
          trackImei: true,
          serializedDeviceId: entry.device.id,
          imeiLabel: entry.device.imei1 || entry.device.serialNumber,
          maxStock: 1,
        });
        addedCount += 1;
      } else if (needsImei) {
        const chosenDev = (prod.serializedDevices || []).find((d: any) => d.id === entry.selectedDeviceId);
        if (!chosenDev) {
          showToast(`Select an IMEI for "${prod.name}" before adding.`, 'warning');
          continue;
        }
        cart.addItem({
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          hsnSacCode: prod.hsnCode,
          quantity: 1,
          unitPrice: Number(chosenDev.sellingPrice || prod.sellingPrice),
          originalPrice: Number(chosenDev.sellingPrice || prod.sellingPrice),
          discountPercent: 0,
          discountAmount: 0,
          gstPercent: Number(prod.gstPercent),
          trackImei: true,
          serializedDeviceId: chosenDev.id,
          imeiLabel: chosenDev.imei1 || chosenDev.serialNumber,
          maxStock: 1,
        });
        addedCount += 1;
      } else {
        for (let i = 0; i < entry.quantity; i++) {
          cart.addItem({
            productId: prod.id,
            name: prod.name,
            sku: prod.sku,
            hsnSacCode: prod.hsnCode,
            quantity: 1,
            unitPrice: Number(prod.sellingPrice),
            originalPrice: Number(prod.sellingPrice),
            discountPercent: 0,
            discountAmount: 0,
            gstPercent: Number(prod.gstPercent),
            trackImei: false,
            maxStock: prod.stockQty,
          });
        }
        addedCount += entry.quantity;
      }
    }

    if (addedCount > 0) {
      setScannedQueue((prev) => prev.filter((q) => q.status !== 'READY'));
      showToast(`Added ${addedCount} unit(s) from barcode list to bill!`, 'success');
    }
  };

  const processScannedCode = async (rawCode: string, forceQueue = false) => {
    const raw = rawCode.trim();
    if (!raw) return;

    const parts = raw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    if (forceQueue || multiScanMode || parts.length > 1) {
      if (!multiScanMode) setMultiScanMode(true);
      await enqueueScannedCodes(parts);
      return;
    }

    setScanning(true);
    try {
      const res = await apiClient.get(`/products/scan/${encodeURIComponent(raw)}`);
      const { type, product, device } = res.data.data;
      if (type === 'SERIALIZED_DEVICE' && device) {
        cart.addItem({
          productId: product.id,
          name: product.name,
          sku: product.sku,
          hsnSacCode: product.hsnCode,
          quantity: 1,
          unitPrice: Number(device.sellingPrice || product.sellingPrice),
          originalPrice: Number(device.sellingPrice || product.sellingPrice),
          discountPercent: 0,
          discountAmount: 0,
          gstPercent: Number(product.gstPercent),
          trackImei: true,
          serializedDeviceId: device.id,
          imeiLabel: device.imei1 || device.serialNumber,
          maxStock: 1,
        });
        showToast(`Added ${product.name} (${device.imei1 || device.serialNumber})`, 'success');
      } else {
        handleProductClick(product);
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleScan = async (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || !scanInput.trim()) return;
    e.preventDefault();
    const raw = scanInput.trim();
    setScanInput('');
    await processScannedCode(raw);
  };

  // Global USB / Bluetooth HID Barcode Scanner Device listener (works even when scanner box isn't focused)
  useEffect(() => {
    if (!scannerWedgeEnabled) return;
    if (cameraScanOpen || bulkScanOpen || checkoutOpen || quickCustomerOpen || heldBillsOpen || Boolean(imeiPickerProduct)) {
      return;
    }

    let buffer = '';
    let lastKeyTime = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (isEditableElement(e.target)) return;

      const now = Date.now();
      if (now - lastKeyTime > 75) {
        buffer = '';
      }

      if (e.key === 'Enter' || e.key === 'Tab') {
        if (buffer.length >= 4) {
          e.preventDefault();
          const code = buffer;
          buffer = '';
          void processScannedCode(code);
        } else {
          buffer = '';
        }
        return;
      }

      if (e.key.length === 1) {
        buffer += e.key;
        lastKeyTime = now;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleProductClick = (product: any) => {
    if (product.stockQty <= 0) {
      showToast(`${product.name} is out of stock.`, 'warning');
      return;
    }
    if (imeiBillingEnabled && product.trackImei) {
      setImeiPickerProduct(product);
      return;
    }
    cart.addItem({
      productId: product.id,
      name: product.name,
      sku: product.sku,
      hsnSacCode: product.hsnCode,
      quantity: 1,
      unitPrice: Number(product.sellingPrice),
      originalPrice: Number(product.sellingPrice),
      discountPercent: 0,
      discountAmount: 0,
      gstPercent: Number(product.gstPercent),
      trackImei: false,
      maxStock: product.stockQty,
    });
  };

  const createCustomerMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/customers', newCustomer)).data.data,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ['customers-pos'] });
      cart.setCustomer(created.id, created.name, created.mobile, created.email || '');
      setInlineName(created.name);
      setInlinePhone(created.mobile);
      setInlineEmail(created.email || '');
      setQuickCustomerOpen(false);
      setNewCustomer({ name: '', mobile: '', email: '', state: settings?.state || 'Karnataka', gstin: '' });
      showToast('Customer registered & selected.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const holdBillMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/held-bills', {
          customerId: cart.customerId || null,
          cartData: {
            items: cart.items,
            customerId: cart.customerId,
            customerName: inlineName || cart.customerName,
            invoiceDiscountAmount: cart.invoiceDiscountAmount,
            notes: cart.notes,
          },
          notes: `${cart.items.length} items — ${inlineName || cart.customerName}`,
        })
      ).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['held-bills'] });
      const walkIn = customers.find((c: any) => c.isWalkIn);
      cart.resetCart(walkIn?.id);
      setInlineName('');
      setInlinePhone('');
      setInlineEmail('');
      showToast('Bill placed on hold.', 'info');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      const usingInline = !cart.customerId && (inlinePhone.trim() || inlineName.trim());
      const res = await apiClient.post('/invoices', {
        idempotencyKey,
        customerId: cart.customerId || undefined,
        customerInline: usingInline
          ? { name: inlineName.trim(), mobile: inlinePhone.trim(), email: inlineEmail.trim() }
          : undefined,
        isGst: cart.isGst,
        supplyType: cart.isGst ? cart.supplyType : 'NON_GST',
        taxMode: cart.taxMode,
        invoiceDiscountAmount: cart.invoiceDiscountAmount,
        items: cart.items.map((i) => ({
          productId: i.productId,
          itemName: i.name,
          hsnSacCode: i.hsnSacCode,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          discountAmount: i.discountAmount,
          gstPercent: i.gstPercent,
          serializedDeviceId: i.serializedDeviceId,
        })),
        payments: payments.filter((p) => p.amount > 0),
        notes: cart.notes,
      });
      return res.data.data;
    },
    onSuccess: (invoice) => {
      qc.invalidateQueries({ queryKey: ['products-pos'] });
      qc.invalidateQueries({ queryKey: ['customers-pos'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
      setCheckoutOpen(false);
      const walkIn = customers.find((c: any) => c.isWalkIn);
      cart.resetCart(walkIn?.id);
      setInlineName('');
      setInlinePhone('');
      setInlineEmail('');
      setCompletedInvoice(invoice);
      showToast(`Invoice ${invoice.invoiceNumber} finalized!`, 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const openCheckout = () => {
    if (cart.items.length === 0) {
      showToast('Add at least one item to the cart.', 'warning');
      return;
    }
    setIdempotencyKey(`pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setPayments([{ paymentMethod: 'CASH', amount: totals.grandTotal, referenceNo: '' }]);
    setCheckoutOpen(true);
  };

  const totalEnteredPayment = payments.reduce((s, p) => s + Number(p.amount || 0), 0);

  useShortcutListener(
    {
      'product-search': () => productSearchRef.current?.focus(),
      search: () => productSearchRef.current?.focus(),
      'customer-search': () => customerPhoneRef.current?.focus(),
      'complete-invoice': () => {
        if (checkoutOpen) {
          if (!checkoutMutation.isPending) checkoutMutation.mutate();
        } else {
          openCheckout();
        }
      },
      save: () => {
        if (checkoutOpen) {
          if (!checkoutMutation.isPending) checkoutMutation.mutate();
        } else if (cart.items.length > 0) {
          openCheckout();
        }
      },
      print: () => {
        if (!completedInvoice) {
          showToast('Finalize an invoice first to print.', 'info');
        }
      },
      escape: () => {
        setImeiPickerProduct(null);
        setHeldBillsOpen(false);
        setQuickCustomerOpen(false);
        setCheckoutOpen(false);
        setBulkScanOpen(false);
        setCameraScanOpen(false);
      },
    },
    [checkoutOpen, cart.items.length, completedInvoice, checkoutMutation.isPending]
  );

  return (
    <Grid container spacing={2.5} sx={{ alignItems: 'flex-start' }}>
      {/* Left: Catalog & Scanner */}
      <Grid size={{ xs: 12, lg: 7 }} sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <GlassCard sx={{ p: 2 }}>
          <Grid container spacing={1.25}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                size="small"
                inputRef={scanInputRef}
                placeholder={
                  multiScanMode
                    ? 'Multi-Scan: scan barcodes one by one...'
                    : 'Scan Barcode / IMEI & press Enter...'
                }
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                onKeyDown={handleScan}
                fullWidth
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      {scanning ? <CircularProgress size={16} /> : <Barcode size={18} />}
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title="Scan Barcode / QR using Camera">
                        <IconButton size="small" onClick={() => setCameraScanOpen(true)} edge="end">
                          <Camera size={17} />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                size="small"
                inputRef={productSearchRef}
                placeholder="Search products by name or SKU (F3)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                fullWidth
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search size={18} />
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
          </Grid>

          <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap mt={1.25}>
            <Chip
              size="small"
              label="All Products"
              color={quickFilter === 'ALL' ? 'primary' : 'default'}
              onClick={() => setQuickFilter('ALL')}
              clickable
            />
            <Chip
              size="small"
              icon={<Star size={13} />}
              label={`Favorites (${favoriteProductIds.length})`}
              color={quickFilter === 'FAVORITES' ? 'warning' : 'default'}
              onClick={() => setQuickFilter('FAVORITES')}
              clickable
            />
            <Chip
              size="small"
              icon={<Clock size={13} />}
              label="Recently Sold"
              color={quickFilter === 'RECENT' ? 'primary' : 'default'}
              onClick={() => setQuickFilter('RECENT')}
              clickable
            />
            <Chip
              size="small"
              icon={<Flame size={13} />}
              label="Top Sellers"
              color={quickFilter === 'FREQUENT' ? 'secondary' : 'default'}
              onClick={() => setQuickFilter('FREQUENT')}
              clickable
            />
          </Stack>

          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap mt={1.25}>
            <Button
              size="small"
              variant="outlined"
              color="primary"
              startIcon={<Camera size={15} />}
              onClick={() => setCameraScanOpen(true)}
            >
              Camera Scan
            </Button>
            <Button
              size="small"
              variant={multiScanMode || scannedQueue.length > 0 ? 'contained' : 'outlined'}
              color={multiScanMode || scannedQueue.length > 0 ? 'primary' : 'inherit'}
              startIcon={<ListPlus size={15} />}
              onClick={() => {
                setMultiScanMode((m) => !m);
                setTimeout(() => scanInputRef.current?.focus(), 40);
              }}
            >
              Multi-Scan{scannedQueue.length > 0 ? ` (${scannedQueue.length})` : ''}
            </Button>
            <Button size="small" variant="outlined" onClick={() => setBulkScanOpen(true)}>
              Paste Barcodes
            </Button>
            <Tooltip title="USB/Bluetooth barcode scanners work anytime even when the barcode input is unfocused">
              <Chip
                size="small"
                icon={<ScanBarcode size={13} />}
                label={scannerWedgeEnabled ? 'Barcode Device: Ready' : 'Barcode Device: Manual'}
                color={scannerWedgeEnabled ? 'success' : 'default'}
                variant="outlined"
                onClick={() => setScannerWedgeEnabled((v) => !v)}
                clickable
              />
            </Tooltip>
            <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
            <Chip
              size="small"
              label="All Categories"
              color={selectedCategoryId === 'ALL' ? 'primary' : 'default'}
              onClick={() => setSelectedCategoryId('ALL')}
              clickable
            />
            {categories.map((cat: any) => (
              <Chip
                size="small"
                key={cat.id}
                label={cat.name}
                color={selectedCategoryId === cat.id ? 'primary' : 'default'}
                onClick={() => setSelectedCategoryId(cat.id)}
                clickable
              />
            ))}
          </Stack>

          {(multiScanMode || scannedQueue.length > 0) && (
            <Box mt={1.5} p={1.5} borderRadius={2} border="1px solid" borderColor="primary.light" bgcolor="action.hover">
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1} flexWrap="wrap" gap={1}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography variant="subtitle2" fontWeight={700}>
                    Dynamic Barcode Scan Queue ({scannedQueue.filter((q) => q.status === 'READY').reduce((s, q) => s + q.quantity, 0)} units ready)
                  </Typography>
                  <Chip size="small" label="Keep scanning to append" variant="outlined" />
                </Stack>
                <Stack direction="row" spacing={1}>
                  <Button
                    size="small"
                    color="inherit"
                    disabled={scannedQueue.length === 0}
                    onClick={() => setScannedQueue([])}
                  >
                    Clear List
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<CheckCircle2 size={15} />}
                    disabled={scannedQueue.filter((q) => q.status === 'READY').length === 0}
                    onClick={handleAddQueueToCart}
                  >
                    Add All to Bill
                  </Button>
                </Stack>
              </Stack>

              {scannedQueue.length === 0 ? (
                <Typography variant="caption" color="text.secondary">
                  Scan barcodes repeatedly with your barcode reader (auto-Enter) or click &quot;Paste List&quot; to build a dynamic multi-product batch before adding to the bill.
                </Typography>
              ) : (
                <TableContainer sx={{ maxHeight: 220, overflowY: 'auto' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Code</TableCell>
                        <TableCell>Product</TableCell>
                        <TableCell align="right">Price</TableCell>
                        <TableCell align="center">Qty / IMEI</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell align="right">Remove</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {scannedQueue.map((entry) => (
                        <TableRow key={entry.id}>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.78rem' }}>{entry.code}</TableCell>
                          <TableCell>
                            {entry.product ? (
                              <Typography variant="body2" fontWeight={600}>
                                {entry.product.name}
                              </Typography>
                            ) : (
                              <Typography variant="caption" color="error.main">
                                {entry.error || 'Not found'}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="right" className="tabular-nums">
                            {entry.product ? `${currency}${Number(entry.device?.sellingPrice || entry.product.sellingPrice).toFixed(2)}` : '-'}
                          </TableCell>
                          <TableCell align="center">
                            {entry.status === 'READY' && entry.product ? (
                              entry.device ? (
                                <Chip size="small" label={entry.device.imei1 || entry.device.serialNumber} />
                              ) : imeiBillingEnabled && entry.product.trackImei ? (
                                <TextField
                                  select
                                  size="small"
                                  value={entry.selectedDeviceId || ''}
                                  onChange={(e) =>
                                    setScannedQueue((prev) =>
                                      prev.map((q) => (q.id === entry.id ? { ...q, selectedDeviceId: e.target.value } : q))
                                    )
                                  }
                                  sx={{ minWidth: 145 }}
                                >
                                  {(entry.product.serializedDevices || []).map((d: any) => (
                                    <MenuItem key={d.id} value={d.id}>
                                      {d.imei1 || d.serialNumber}
                                    </MenuItem>
                                  ))}
                                </TextField>
                              ) : (
                                <Stack direction="row" spacing={0.5} justifyContent="center" alignItems="center">
                                  <IconButton
                                    size="small"
                                    onClick={() =>
                                      setScannedQueue((prev) =>
                                        prev.map((q) => (q.id === entry.id ? { ...q, quantity: Math.max(1, q.quantity - 1) } : q))
                                      )
                                    }
                                  >
                                    <Minus size={13} />
                                  </IconButton>
                                  <Typography variant="body2" fontWeight={700} className="tabular-nums" sx={{ minWidth: 20 }}>
                                    {entry.quantity}
                                  </Typography>
                                  <IconButton
                                    size="small"
                                    onClick={() =>
                                      setScannedQueue((prev) =>
                                        prev.map((q) =>
                                          q.id === entry.id
                                            ? { ...q, quantity: Math.min(entry.product.stockQty, q.quantity + 1) }
                                            : q
                                        )
                                      )
                                    }
                                  >
                                    <Plus size={13} />
                                  </IconButton>
                                </Stack>
                              )
                            ) : (
                              '-'
                            )}
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={entry.status === 'READY' ? 'Ready' : entry.status === 'OUT_OF_STOCK' ? 'Out of Stock' : 'Not Found'}
                              color={entry.status === 'READY' ? 'success' : entry.status === 'OUT_OF_STOCK' ? 'warning' : 'error'}
                            />
                          </TableCell>
                          <TableCell align="right">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => setScannedQueue((prev) => prev.filter((q) => q.id !== entry.id))}
                            >
                              <Trash2 size={14} />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          )}
        </GlassCard>

        <Box sx={{ maxHeight: { lg: 'calc(100vh - 340px)' }, overflowY: 'auto', pr: 0.5 }}>
          {productsLoading ? (
            <GlassCard><TableSkeleton rows={5} /></GlassCard>
          ) : filteredProducts.length === 0 ? (
            <GlassCard>
              <EmptyState
                reason={search ? 'no-search' : 'no-records'}
                illustration="products"
                title={search ? `No products match "${search}"` : 'No matching products'}
                description={
                  quickFilter === 'FAVORITES'
                    ? 'Star your fast-moving products using the ★ icon on any product card.'
                    : 'Try clearing your category filter or search term.'
                }
                actionLabel="Show All Products"
                onAction={() => {
                  setSearch('');
                  setSelectedCategoryId('ALL');
                  setQuickFilter('ALL');
                }}
                compact
              />
            </GlassCard>
          ) : (
            <Grid container spacing={1.5}>
              {filteredProducts.map((p: any) => {
                const outOfStock = p.stockQty <= 0;
                const isFav = favoriteProductIds.includes(p.id);
                return (
                  <Grid key={p.id} size={{ xs: 6, sm: 4, md: 4, xl: 3 }}>
                    <GlassCard
                      onClick={() => handleProductClick(p)}
                      sx={{
                        p: 1.5,
                        position: 'relative',
                        cursor: outOfStock ? 'not-allowed' : 'pointer',
                        opacity: outOfStock ? 0.55 : 1,
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        transition: 'transform 150ms ease, border-color 150ms ease',
                        '&:hover': outOfStock ? {} : { transform: 'translateY(-2px)', borderColor: 'primary.main' },
                      }}
                    >
                      <IconButton
                        size="small"
                        aria-label="Toggle favorite"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavoriteProduct(p.id);
                        }}
                        sx={{
                          position: 'absolute',
                          top: 6,
                          right: 6,
                          bgcolor: 'background.paper',
                          boxShadow: 1,
                          zIndex: 2,
                          color: isFav ? '#F59E0B' : 'text.secondary',
                        }}
                      >
                        <Star size={13} fill={isFav ? '#F59E0B' : 'none'} />
                      </IconButton>
                      <Box>
                        {p.imageUrl ? (
                          <Box
                            component="img"
                            src={resolveAssetUrl(p.imageUrl)}
                            alt={p.name}
                            sx={{ width: '100%', height: 76, objectFit: 'cover', borderRadius: 2, mb: 1 }}
                          />
                        ) : (
                          <Box
                            sx={{
                              height: 60,
                              borderRadius: 2,
                              bgcolor: 'action.hover',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              mb: 1,
                              color: 'primary.main',
                            }}
                          >
                            <Smartphone size={24} />
                          </Box>
                        )}
                        <Typography variant="body2" fontWeight={600} sx={{ lineHeight: 1.25, mb: 0.5 }}>
                          {p.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          {p.sku}
                        </Typography>
                      </Box>

                      <Stack direction="row" justifyContent="space-between" alignItems="center" mt={1}>
                        <Typography variant="subtitle2" color="primary.main" className="tabular-nums">
                          {currency}{Number(p.sellingPrice).toLocaleString('en-IN')}
                        </Typography>
                        <Chip
                          size="small"
                          label={outOfStock ? 'Out' : `${p.stockQty}`}
                          color={outOfStock ? 'error' : p.stockQty <= p.minStockThreshold ? 'warning' : 'success'}
                        />
                      </Stack>
                    </GlassCard>
                  </Grid>
                );
              })}
            </Grid>
          )}
        </Box>
      </Grid>

      {/* Right: Cart & Inline Customer Billing Summary */}
      <Grid size={{ xs: 12, lg: 5 }} sx={{ minWidth: 0 }}>
        <GlassCard sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" useFlexGap gap={1}>
            <Typography variant="h6">Current Bill</Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Button
                size="small"
                variant="outlined"
                startIcon={<PlayCircle size={15} />}
                onClick={() => setHeldBillsOpen(true)}
              >
                Held ({heldBills.length})
              </Button>
              <Button
                size="small"
                variant="outlined"
                startIcon={holdBillMutation.isPending ? <CircularProgress size={14} /> : <PauseCircle size={15} />}
                disabled={cart.items.length === 0 || holdBillMutation.isPending}
                onClick={() => holdBillMutation.mutate()}
              >
                Hold
              </Button>
            </Stack>
          </Stack>

          {/* Inline Customer Search / Direct Add (Phone + Name right in billing) */}
          <Box sx={{ p: 1.25, borderRadius: 2, bgcolor: 'action.hover' }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
              <TextField
                size="small"
                inputRef={customerPhoneRef}
                label="Mobile (F4)"
                placeholder="Search / mobile..."
                value={inlinePhone}
                onChange={(e) => {
                  const val = e.target.value;
                  setInlinePhone(val);
                  cart.setInlineCustomer(inlineName, val, inlineEmail);
                }}
                fullWidth
              />
              <TextField
                size="small"
                label="Customer Name"
                placeholder="Walk-in / Name..."
                value={inlineName}
                onChange={(e) => {
                  const val = e.target.value;
                  setInlineName(val);
                  cart.setInlineCustomer(val, inlinePhone, inlineEmail);
                }}
                fullWidth
              />
              <IconButton color="primary" onClick={() => setQuickCustomerOpen(true)} title="Full Customer Form" sx={{ flexShrink: 0 }}>
                <UserPlus size={19} />
              </IconButton>
            </Stack>

            {cart.customerId && (
              <Stack direction="row" justifyContent="space-between" alignItems="center" mt={0.75}>
                <Chip
                  size="small"
                  color="primary"
                  variant="outlined"
                  icon={<UserCheck size={13} />}
                  label={`Selected: ${cart.customerName}${cart.customerMobile && cart.customerMobile !== '0000000000' ? ` (${cart.customerMobile})` : ''}`}
                />
                {!customers.find((c: any) => c.id === cart.customerId)?.isWalkIn && (
                  <Button
                    size="small"
                    onClick={() => {
                      const walkIn = customers.find((c: any) => c.isWalkIn);
                      if (walkIn) cart.setCustomer(walkIn.id, walkIn.name, walkIn.mobile, '');
                      setInlineName('');
                      setInlinePhone('');
                      setInlineEmail('');
                    }}
                  >
                    Reset Walk-in
                  </Button>
                )}
              </Stack>
            )}

            {!cart.customerId && (inlinePhone.trim() || inlineName.trim()) && (
              <Typography variant="caption" color="primary.main" display="block" mt={0.5}>
                {matchingCustomers.length > 0
                  ? 'Click an existing customer below or continue to create new on checkout:'
                  : 'New customer will be auto-saved with this bill on checkout.'}
              </Typography>
            )}

            {matchingCustomers.length > 0 && !cart.customerId && (
              <Stack direction="row" spacing={0.75} flexWrap="wrap" mt={0.75}>
                {matchingCustomers.map((c: any) => (
                  <Chip
                    key={c.id}
                    size="small"
                    color="success"
                    clickable
                    label={`${c.name} (${c.mobile})`}
                    onClick={() => {
                      cart.setCustomer(c.id, c.name, c.mobile, c.email || '');
                      setInlineName(c.name);
                      setInlinePhone(c.mobile);
                      setInlineEmail(c.email || '');
                    }}
                  />
                ))}
              </Stack>
            )}
          </Box>

          {/* Tax & IMEI Billing Controls */}
          <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <FormControlLabel
                control={<Switch size="small" checked={cart.isGst} onChange={(e) => cart.setIsGst(e.target.checked)} />}
                label={<Typography variant="caption" fontWeight={600}>GST Bill</Typography>}
              />
              <Chip
                size="small"
                variant={imeiBillingEnabled ? 'filled' : 'outlined'}
                color={imeiBillingEnabled ? 'primary' : 'default'}
                label={imeiBillingEnabled ? 'IMEI Billing: ON' : 'IMEI Billing: OFF'}
                clickable={canManageSettings}
                onClick={async () => {
                  if (!canManageSettings) return;
                  try {
                    const res = await apiClient.put('/settings', { enableImeiTracking: !imeiBillingEnabled });
                    setSettings(res.data.data);
                    showToast(`IMEI billing enforcement ${!imeiBillingEnabled ? 'enabled' : 'disabled'}.`, 'info');
                  } catch (err: any) {
                    showToast(err.message, 'error');
                  }
                }}
              />
            </Stack>
            {cart.isGst && (
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <TextField
                  select
                  size="small"
                  value={cart.supplyType}
                  onChange={(e) => cart.setSupplyType(e.target.value as any)}
                  sx={{ minWidth: 118 }}
                >
                  <MenuItem value="INTRA_STATE">CGST+SGST</MenuItem>
                  <MenuItem value="INTER_STATE">IGST</MenuItem>
                </TextField>
                <TextField
                  select
                  size="small"
                  value={cart.taxMode}
                  onChange={(e) => cart.setTaxMode(e.target.value as any)}
                  sx={{ minWidth: 110 }}
                >
                  <MenuItem value="INCLUSIVE">Inclusive</MenuItem>
                  <MenuItem value="EXCLUSIVE">Exclusive</MenuItem>
                </TextField>
              </Stack>
            )}
          </Stack>

          <Divider />

          {/* Cart Items */}
          <Box sx={{ maxHeight: 310, overflowY: 'auto', minHeight: 120 }}>
            {cart.items.length === 0 ? (
              <EmptyState
                illustration="pos"
                title="Ready to start billing"
                description="Scan a barcode, search an IMEI, or tap any product card on the left."
                compact
              />
            ) : (
              <Stack spacing={1}>
                {cart.items.map((item) => (
                  <Box
                    key={item.key}
                    sx={{
                      p: 1.25,
                      borderRadius: 2,
                      border: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                      <Box sx={{ minWidth: 0, pr: 1 }}>
                        <Typography variant="body2" fontWeight={600} noWrap>
                          {item.name}
                        </Typography>
                        {item.imeiLabel && (
                          <Typography variant="caption" color="primary.main" display="block">
                            IMEI/SN: {item.imeiLabel}
                          </Typography>
                        )}
                      </Box>
                      <IconButton size="small" color="error" onClick={() => cart.removeItem(item.key)}>
                        <Trash2 size={15} />
                      </IconButton>
                    </Stack>

                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap mt={1}>
                      <NumberField
                        size="small"
                        label="Qty"
                        allowDecimal={false}
                        min={1}
                        disabled={item.trackImei}
                        value={item.quantity}
                        onValueChange={(v) => cart.updateQty(item.key, Math.max(1, v))}
                        sx={{ width: 64 }}
                      />
                      <NumberField
                        size="small"
                        label="Price"
                        disabled={!canCustomPrice}
                        value={item.unitPrice}
                        onValueChange={(v) => cart.updatePrice(item.key, v)}
                        sx={{ width: 98 }}
                      />
                      {canDiscount && (
                        <NumberField
                          size="small"
                          label="Disc"
                          value={item.discountAmount}
                          onValueChange={(v) => cart.updateDiscount(item.key, v)}
                          sx={{ width: 78 }}
                        />
                      )}
                      <Box sx={{ flex: 1, minWidth: 75, textAlign: 'right' }}>
                        <Typography variant="subtitle2" className="tabular-nums">
                          {currency}{(item.quantity * item.unitPrice - item.discountAmount).toFixed(2)}
                        </Typography>
                      </Box>
                    </Stack>
                  </Box>
                ))}
              </Stack>
            )}
          </Box>

          <Divider />

          {/* Summary */}
          <Stack spacing={0.75}>
            {canDiscount && (
              <NumberField
                size="small"
                label="Invoice Discount"
                placeholder="0"
                value={cart.invoiceDiscountAmount}
                onValueChange={(v) => cart.setInvoiceDiscountAmount(v)}
              />
            )}
            <Stack direction="row" justifyContent="space-between">
              <Typography variant="body2" color="text.secondary">Subtotal</Typography>
              <Typography variant="body2" className="tabular-nums">{currency}{totals.subtotal.toFixed(2)}</Typography>
            </Stack>
            {totals.totalDiscount > 0 && (
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="success.main">Discount</Typography>
                <Typography variant="body2" color="success.main" className="tabular-nums">-{currency}{totals.totalDiscount.toFixed(2)}</Typography>
              </Stack>
            )}
            {cart.isGst && (
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  GST ({cart.supplyType === 'INTER_STATE' ? 'IGST' : 'CGST+SGST'})
                </Typography>
                <Typography variant="body2" className="tabular-nums">{currency}{totals.taxTotal.toFixed(2)}</Typography>
              </Stack>
            )}
            <Stack direction="row" justifyContent="space-between" alignItems="center" pt={0.5}>
              <Typography variant="h6">Grand Total</Typography>
              <Typography variant="h5" color="primary.main" className="tabular-nums">
                {currency}{totals.grandTotal.toFixed(2)}
              </Typography>
            </Stack>
            <Button
              variant="contained"
              size="large"
              startIcon={<Receipt size={18} />}
              disabled={cart.items.length === 0}
              onClick={openCheckout}
              fullWidth
            >
              Checkout & Generate Bill (F9)
            </Button>
          </Stack>
        </GlassCard>
      </Grid>

      {/* IMEI Picker Dialog */}
      <Dialog open={Boolean(imeiPickerProduct)} onClose={() => setImeiPickerProduct(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Select Available IMEI / Serial — {imeiPickerProduct?.name}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1}>
            {(imeiPickerProduct?.serializedDevices || []).length === 0 ? (
              <Typography color="text.secondary">No in-stock IMEI devices registered for this product.</Typography>
            ) : (
              imeiPickerProduct?.serializedDevices.map((dev: any) => (
                <Button
                  key={dev.id}
                  variant="outlined"
                  sx={{ justifyContent: 'space-between', textAlign: 'left', py: 1.25 }}
                  onClick={() => {
                    cart.addItem({
                      productId: imeiPickerProduct.id,
                      name: imeiPickerProduct.name,
                      sku: imeiPickerProduct.sku,
                      hsnSacCode: imeiPickerProduct.hsnCode,
                      quantity: 1,
                      unitPrice: Number(imeiPickerProduct.sellingPrice),
                      originalPrice: Number(imeiPickerProduct.sellingPrice),
                      discountPercent: 0,
                      discountAmount: 0,
                      gstPercent: Number(imeiPickerProduct.gstPercent),
                      trackImei: true,
                      serializedDeviceId: dev.id,
                      imeiLabel: dev.imei1 || dev.serialNumber,
                      maxStock: 1,
                    });
                    setImeiPickerProduct(null);
                  }}
                >
                  <span>IMEI: {dev.imei1 || '-'} | SN: {dev.serialNumber || '-'}</span>
                  <Chip size="small" label={dev.status} color="success" />
                </Button>
              ))
            )}
          </Stack>
        </DialogContent>
      </Dialog>

      {/* Held Bills Dialog */}
      <Dialog open={heldBillsOpen} onClose={() => setHeldBillsOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Held Bills</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.25}>
            {heldBills.length === 0 ? (
              <Typography color="text.secondary">No held bills.</Typography>
            ) : (
              heldBills.map((hb: any) => (
                <Stack key={hb.id} direction="row" justifyContent="space-between" alignItems="center" p={1.5} border="1px solid" borderColor="divider" borderRadius={2}>
                  <Box>
                    <Typography variant="subtitle2">{hb.billNumber}</Typography>
                    <Typography variant="caption" color="text.secondary">{hb.notes}</Typography>
                  </Box>
                  <Button
                    variant="contained"
                    size="small"
                    onClick={async () => {
                      cart.loadCartState(hb.cartData);
                      await apiClient.delete(`/held-bills/${hb.id}`);
                      qc.invalidateQueries({ queryKey: ['held-bills'] });
                      setHeldBillsOpen(false);
                    }}
                  >
                    Resume
                  </Button>
                </Stack>
              ))
            )}
          </Stack>
        </DialogContent>
      </Dialog>

      {/* Quick Customer Dialog */}
      <Dialog open={quickCustomerOpen} onClose={() => setQuickCustomerOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Register Customer</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField
              label="Customer Name"
              placeholder="Full name"
              value={newCustomer.name}
              onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
              required
            />
            <TextField
              label="Mobile Number"
              placeholder="10-digit mobile"
              value={newCustomer.mobile}
              onChange={(e) => setNewCustomer({ ...newCustomer, mobile: e.target.value })}
              required
            />
            <TextField
              label="Email (Optional)"
              placeholder="For emailing invoices"
              value={newCustomer.email}
              onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
            />
            <TextField
              label="State"
              value={newCustomer.state}
              onChange={(e) => setNewCustomer({ ...newCustomer, state: e.target.value })}
            />
            <TextField
              label="GSTIN (Optional)"
              value={newCustomer.gstin}
              onChange={(e) => setNewCustomer({ ...newCustomer, gstin: e.target.value.toUpperCase() })}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setQuickCustomerOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={createCustomerMutation.isPending ? <CircularProgress size={14} color="inherit" /> : undefined}
            onClick={() => createCustomerMutation.mutate()}
            disabled={createCustomerMutation.isPending}
          >
            Save & Select
          </Button>
        </DialogActions>
      </Dialog>

      {/* Checkout Split/Partial Payment Dialog */}
      <Dialog open={checkoutOpen} onClose={() => setCheckoutOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Finalize Payment — {currency}{totals.grandTotal.toFixed(2)}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {payments.map((p, idx) => (
              <Stack key={idx} direction="row" spacing={1} alignItems="center">
                <TextField
                  select
                  size="small"
                  label="Method"
                  value={p.paymentMethod}
                  onChange={(e) => {
                    const copy = [...payments];
                    copy[idx].paymentMethod = e.target.value as any;
                    setPayments(copy);
                  }}
                  sx={{ width: 150 }}
                >
                  <MenuItem value="CASH">Cash</MenuItem>
                  <MenuItem value="UPI">UPI</MenuItem>
                  <MenuItem value="CARD">Card</MenuItem>
                  <MenuItem value="BANK_TRANSFER">Bank Transfer</MenuItem>
                  <MenuItem value="OTHER">Other</MenuItem>
                </TextField>
                <NumberField
                  size="small"
                  label="Amount"
                  value={p.amount}
                  onValueChange={(v) => {
                    const copy = [...payments];
                    copy[idx].amount = v;
                    setPayments(copy);
                  }}
                  sx={{ width: 130 }}
                />
                <TextField
                  size="small"
                  label="Ref / UTR No"
                  value={p.referenceNo}
                  onChange={(e) => {
                    const copy = [...payments];
                    copy[idx].referenceNo = e.target.value;
                    setPayments(copy);
                  }}
                  fullWidth
                />
                {payments.length > 1 && (
                  <IconButton size="small" color="error" onClick={() => setPayments(payments.filter((_, i) => i !== idx))}>
                    <Trash2 size={16} />
                  </IconButton>
                )}
              </Stack>
            ))}

            <Button
              size="small"
              startIcon={<Plus size={15} />}
              onClick={() =>
                setPayments([
                  ...payments,
                  {
                    paymentMethod: 'UPI',
                    amount: Math.max(0, totals.grandTotal - totalEnteredPayment),
                    referenceNo: '',
                  },
                ])
              }
              sx={{ alignSelf: 'flex-start' }}
            >
              Add Split Payment
            </Button>

            <Divider />

            <Stack direction="row" justifyContent="space-between">
              <Typography>Total Paying Now:</Typography>
              <Typography fontWeight={700} className="tabular-nums">
                {currency}{totalEnteredPayment.toFixed(2)}
              </Typography>
            </Stack>
            <Stack direction="row" justifyContent="space-between">
              <Typography>Balance Due:</Typography>
              <Typography fontWeight={700} color={totals.grandTotal - totalEnteredPayment > 0 ? 'warning.main' : 'success.main'} className="tabular-nums">
                {currency}{Math.max(0, totals.grandTotal - totalEnteredPayment).toFixed(2)}
              </Typography>
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setCheckoutOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={checkoutMutation.isPending ? <CircularProgress size={16} color="inherit" /> : undefined}
            disabled={checkoutMutation.isPending}
            onClick={() => checkoutMutation.mutate()}
          >
            {checkoutMutation.isPending ? 'Finalizing...' : 'Complete Sale'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={bulkScanOpen} onClose={() => setBulkScanOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Batch Barcode / IMEI Reader Input</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" mb={1.5}>
            Scan multiple barcodes or IMEIs rapidly (one per line, or separated by commas/spaces). All valid items will appear in the dynamic scan list where you can review quantities and add them together to the bill.
          </Typography>
          <TextField
            autoFocus
            multiline
            rows={7}
            fullWidth
            label="Scanned Barcodes / SKUs / IMEIs"
            placeholder={'890111222333\n890444555666\n359888111222333'}
            value={bulkScanText}
            onChange={(e) => setBulkScanText(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkScanOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!bulkScanText.trim() || scanning}
            onClick={async () => {
              const codes = bulkScanText
                .split(/[\r\n,;\s]+/)
                .map((s) => s.trim())
                .filter(Boolean);
              setBulkScanOpen(false);
              setBulkScanText('');
              setMultiScanMode(true);
              await enqueueScannedCodes(codes);
            }}
          >
            Resolve Barcodes into List
          </Button>
        </DialogActions>
      </Dialog>

      <InvoicePreviewDialog
        open={Boolean(completedInvoice)}
        invoice={completedInvoice}
        onClose={() => setCompletedInvoice(null)}
      />

      <CameraBarcodeDialog
        open={cameraScanOpen}
        onClose={() => setCameraScanOpen(false)}
        defaultContinuous={multiScanMode}
        onDetect={(code) => {
          void processScannedCode(code, multiScanMode);
        }}
      />
    </Grid>
  );
};
