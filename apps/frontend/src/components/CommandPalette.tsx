import React, { useEffect, useState } from 'react';
import {
  Box,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  Divider,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  CreditCard,
  FileText,
  History,
  PlusCircle,
  QrCode,
  Search,
  ShoppingCart,
  Smartphone,
  Truck,
  UserCheck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { dispatchShortcutAction } from '../utils/shortcuts';
import type { NavKey } from './AppShell';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: NavKey) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose, onNavigate }) => {
  const { recentSearchHistory, addSearchHistory, settings } = useAppStore();
  const currency = settings?.currencySymbol || '₹';
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const { data, isFetching } = useQuery({
    queryKey: ['command-palette-search', query],
    queryFn: async () => {
      const clean = query.trim();
      if (clean.length < 2) return null;
      addSearchHistory(clean);
      const res = await apiClient.get(`/search/global?q=${encodeURIComponent(clean)}`);
      return res.data.data;
    },
    enabled: open && query.trim().length >= 2,
  });

  const go = (page: NavKey, triggerNew = false) => {
    onClose();
    onNavigate(page);
    if (triggerNew) {
      setTimeout(() => dispatchShortcutAction('new-record'), 90);
    }
  };

  const quickActions: Array<{ label: string; hint: string; icon: React.ReactNode; action: () => void }> = [
    { label: 'New Sale / POS Billing', hint: 'F2', icon: <ShoppingCart size={16} />, action: () => go('pos') },
    { label: 'New Stock Purchase', hint: 'F6', icon: <Truck size={16} />, action: () => go('purchases', true) },
    { label: 'Add Product', hint: 'F3', icon: <Smartphone size={16} />, action: () => go('products', true) },
    { label: 'Add Customer', hint: 'F4', icon: <Users size={16} />, action: () => go('customers', true) },
    { label: 'New Service Request', hint: 'F7', icon: <Wrench size={16} />, action: () => go('repairs', true) },
    { label: 'Record Payment', hint: 'F8', icon: <CreditCard size={16} />, action: () => go('payments') },
    { label: 'View Business Reports', hint: 'Analytics', icon: <BarChart3 size={16} />, action: () => go('reports') },
  ];

  const hasResults =
    data &&
    (data.products?.length ||
      data.devices?.length ||
      data.customers?.length ||
      data.suppliers?.length ||
      data.invoices?.length ||
      data.purchases?.length ||
      data.repairs?.length ||
      data.transactions?.length);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth PaperProps={{ sx: { mt: -8 } }}>
      <Box sx={{ p: 2, pb: 1.5 }}>
        <TextField
          autoFocus
          fullWidth
          size="small"
          placeholder="Search products, IMEIs, customers, suppliers, invoices, purchases, repairs, payments..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                {isFetching ? <CircularProgress size={16} /> : <Search size={17} />}
              </InputAdornment>
            ),
            endAdornment: (
              <InputAdornment position="end">
                <Chip size="small" label="Esc" variant="outlined" sx={{ height: 22, fontSize: '0.7rem' }} />
              </InputAdornment>
            ),
          }}
        />
      </Box>
      <Divider />
      <DialogContent sx={{ p: 1.5, maxHeight: 460, overflowY: 'auto' }}>
        {query.trim().length < 2 ? (
          <Stack spacing={2}>
            {recentSearchHistory.length > 0 && (
              <Box px={1}>
                <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" mb={0.75}>
                  RECENT SEARCHES
                </Typography>
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                  {recentSearchHistory.map((term) => (
                    <Chip
                      key={term}
                      size="small"
                      icon={<History size={13} />}
                      label={term}
                      onClick={() => setQuery(term)}
                      clickable
                    />
                  ))}
                </Stack>
              </Box>
            )}
            <Box>
              <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ px: 1 }}>
                QUICK ACTIONS
              </Typography>
              <List dense disablePadding sx={{ mt: 0.5 }}>
                {quickActions.map((qa) => (
                  <ListItemButton key={qa.label} onClick={qa.action} sx={{ borderRadius: 2 }}>
                    <ListItemIcon sx={{ minWidth: 32, color: 'primary.main' }}>{qa.icon}</ListItemIcon>
                    <ListItemText primary={qa.label} primaryTypographyProps={{ fontSize: '0.86rem', fontWeight: 500 }} />
                    <Chip size="small" label={qa.hint} variant="outlined" sx={{ height: 21, fontSize: '0.7rem' }} />
                  </ListItemButton>
                ))}
              </List>
            </Box>
          </Stack>
        ) : !hasResults && !isFetching ? (
          <Box py={5} textAlign="center">
            <Typography variant="subtitle2">No matching records for &quot;{query}&quot;</Typography>
            <Typography variant="caption" color="text.secondary">
              Try a product name, SKU, IMEI, mobile number, invoice #, purchase #, or repair job #.
            </Typography>
          </Box>
        ) : (
          <Stack spacing={1.5}>
            {data?.products?.length > 0 && (
              <Box>
                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ px: 1 }}>PRODUCTS</Typography>
                <List dense disablePadding>
                  {data.products.map((p: any) => (
                    <ListItemButton key={p.id} onClick={() => go('products')} sx={{ borderRadius: 1.5 }}>
                      <ListItemIcon sx={{ minWidth: 30 }}><Smartphone size={15} /></ListItemIcon>
                      <ListItemText primary={p.name} secondary={`SKU: ${p.sku} • Stock: ${p.stockQty}`} />
                      <Typography variant="caption" fontWeight={700}>{currency}{Number(p.sellingPrice).toFixed(2)}</Typography>
                    </ListItemButton>
                  ))}
                </List>
              </Box>
            )}
            {data?.devices?.length > 0 && (
              <Box>
                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ px: 1 }}>IMEI / SERIAL NUMBERS</Typography>
                <List dense disablePadding>
                  {data.devices.map((d: any) => (
                    <ListItemButton key={d.id} onClick={() => go('imei')} sx={{ borderRadius: 1.5 }}>
                      <ListItemIcon sx={{ minWidth: 30 }}><QrCode size={15} /></ListItemIcon>
                      <ListItemText primary={d.imei1 || d.serialNumber} secondary={`${d.product?.name} • ${d.status}`} />
                    </ListItemButton>
                  ))}
                </List>
              </Box>
            )}
            {data?.customers?.length > 0 && (
              <Box>
                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ px: 1 }}>CUSTOMERS</Typography>
                <List dense disablePadding>
                  {data.customers.map((c: any) => (
                    <ListItemButton key={c.id} onClick={() => go('customers')} sx={{ borderRadius: 1.5 }}>
                      <ListItemIcon sx={{ minWidth: 30 }}><Users size={15} /></ListItemIcon>
                      <ListItemText primary={c.name} secondary={c.mobile} />
                    </ListItemButton>
                  ))}
                </List>
              </Box>
            )}
            {data?.suppliers?.length > 0 && (
              <Box>
                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ px: 1 }}>SUPPLIERS</Typography>
                <List dense disablePadding>
                  {data.suppliers.map((s: any) => (
                    <ListItemButton key={s.id} onClick={() => go('suppliers')} sx={{ borderRadius: 1.5 }}>
                      <ListItemIcon sx={{ minWidth: 30 }}><UserCheck size={15} /></ListItemIcon>
                      <ListItemText primary={s.name} secondary={s.mobile} />
                    </ListItemButton>
                  ))}
                </List>
              </Box>
            )}
            {data?.invoices?.length > 0 && (
              <Box>
                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ px: 1 }}>INVOICES</Typography>
                <List dense disablePadding>
                  {data.invoices.map((i: any) => (
                    <ListItemButton key={i.id} onClick={() => go('invoices')} sx={{ borderRadius: 1.5 }}>
                      <ListItemIcon sx={{ minWidth: 30 }}><FileText size={15} /></ListItemIcon>
                      <ListItemText primary={i.invoiceNumber} secondary={i.paymentStatus} />
                      <Typography variant="caption" fontWeight={700}>{currency}{Number(i.grandTotal).toFixed(2)}</Typography>
                    </ListItemButton>
                  ))}
                </List>
              </Box>
            )}
            {data?.purchases?.length > 0 && (
              <Box>
                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ px: 1 }}>PURCHASES</Typography>
                <List dense disablePadding>
                  {data.purchases.map((p: any) => (
                    <ListItemButton key={p.id} onClick={() => go('purchases')} sx={{ borderRadius: 1.5 }}>
                      <ListItemIcon sx={{ minWidth: 30 }}><PlusCircle size={15} /></ListItemIcon>
                      <ListItemText primary={p.purchaseNumber} secondary={p.supplierName || '-'} />
                      <Typography variant="caption" fontWeight={700}>{currency}{Number(p.grandTotal).toFixed(2)}</Typography>
                    </ListItemButton>
                  ))}
                </List>
              </Box>
            )}
            {data?.repairs?.length > 0 && (
              <Box>
                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ px: 1 }}>SERVICE REQUESTS</Typography>
                <List dense disablePadding>
                  {data.repairs.map((r: any) => (
                    <ListItemButton key={r.id} onClick={() => go('repairs')} sx={{ borderRadius: 1.5 }}>
                      <ListItemIcon sx={{ minWidth: 30 }}><Wrench size={15} /></ListItemIcon>
                      <ListItemText primary={r.jobNumber} secondary={`${r.deviceBrand} ${r.deviceModel} • ${r.status}`} />
                    </ListItemButton>
                  ))}
                </List>
              </Box>
            )}
            {data?.transactions?.length > 0 && (
              <Box>
                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ px: 1 }}>PAYMENTS & TRANSACTIONS</Typography>
                <List dense disablePadding>
                  {data.transactions.map((t: any) => (
                    <ListItemButton key={t.id} onClick={() => go('payments')} sx={{ borderRadius: 1.5 }}>
                      <ListItemIcon sx={{ minWidth: 30 }}><Wallet size={15} /></ListItemIcon>
                      <ListItemText primary={t.paymentNumber} secondary={`${t.party} • ${t.method}`} />
                      <Typography variant="caption" fontWeight={700}>{currency}{Number(t.amount).toFixed(2)}</Typography>
                    </ListItemButton>
                  ))}
                </List>
              </Box>
            )}
          </Stack>
        )}
      </DialogContent>
    </Dialog>
  );
};
