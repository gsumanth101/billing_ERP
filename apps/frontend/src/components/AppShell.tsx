import React, { useEffect, useRef, useState } from 'react';
import {
  Avatar,
  Badge,
  Box,
  Breadcrumbs,
  Button,
  Chip,
  Divider,
  Drawer,
  IconButton,
  InputAdornment,
  Link,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Popover,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  DatabaseBackup,
  FileText,
  FolderTree,
  Keyboard,
  Landmark,
  LayoutDashboard,
  LogOut,
  Maximize2,
  Moon,
  Plus,
  Receipt,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sun,
  Truck,
  UserCheck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { hasPermission, PERMISSIONS, PermissionKey } from '@mobileshop/shared';
import { apiClient, resolveAssetUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useToast } from './ToastProvider';
import { ShortcutsHelpDialog } from './ShortcutsHelpDialog';
import { dispatchShortcutAction, isEditableElement } from '../utils/shortcuts';

export type NavKey =
  | 'dashboard'
  | 'pos'
  | 'sales'
  | 'invoices'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'purchases'
  | 'customers'
  | 'suppliers'
  | 'repairs'
  | 'payments'
  | 'expenses'
  | 'accounts'
  | 'reports'
  | 'users'
  | 'settings'
  | 'backups';

interface NavItem {
  key: NavKey;
  label: string;
  icon: React.ReactNode;
  permission?: PermissionKey | PermissionKey[];
  shortcut?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={19} />, permission: PERMISSIONS.DASHBOARD_VIEW, shortcut: 'F12' },
  { key: 'pos', label: 'Billing / POS', icon: <ShoppingCart size={19} />, permission: PERMISSIONS.POS_ACCESS, shortcut: 'F2' },
  { key: 'sales', label: 'Sales', icon: <ShoppingBag size={19} />, permission: PERMISSIONS.SALES_VIEW, shortcut: 'Ctrl+H' },
  { key: 'invoices', label: 'Invoices', icon: <FileText size={19} />, permission: PERMISSIONS.INVOICES_VIEW },
  { key: 'purchases', label: 'Purchases', icon: <Truck size={19} />, permission: PERMISSIONS.PURCHASES_VIEW, shortcut: 'F6' },
  { key: 'products', label: 'Products', icon: <Smartphone size={19} />, permission: PERMISSIONS.PRODUCTS_VIEW, shortcut: 'F3' },
  { key: 'inventory', label: 'Inventory', icon: <Boxes size={19} />, permission: PERMISSIONS.INVENTORY_VIEW },
  { key: 'categories', label: 'Categories', icon: <FolderTree size={19} />, permission: PERMISSIONS.PRODUCTS_VIEW },
  { key: 'customers', label: 'Customers', icon: <Users size={19} />, permission: PERMISSIONS.CUSTOMERS_VIEW, shortcut: 'F4' },
  { key: 'suppliers', label: 'Suppliers', icon: <UserCheck size={19} />, permission: PERMISSIONS.SUPPLIERS_VIEW },
  { key: 'repairs', label: 'Mobile Servicing', icon: <Wrench size={19} />, permission: PERMISSIONS.REPAIRS_VIEW, shortcut: 'F7' },
  { key: 'expenses', label: 'Expenses', icon: <Wallet size={19} />, permission: PERMISSIONS.EXPENSES_VIEW },
  { key: 'payments', label: 'Payments', icon: <CreditCard size={19} />, permission: PERMISSIONS.PAYMENTS_VIEW, shortcut: 'F8' },
  { key: 'accounts', label: 'Accounts', icon: <Landmark size={19} />, permission: PERMISSIONS.PAYMENTS_VIEW },
  { key: 'reports', label: 'Reports', icon: <BarChart3 size={19} />, permission: PERMISSIONS.REPORTS_VIEW },
  { key: 'users', label: 'Employees', icon: <Receipt size={19} />, permission: PERMISSIONS.USERS_VIEW },
  { key: 'settings', label: 'Settings', icon: <Settings size={19} />, permission: PERMISSIONS.SETTINGS_VIEW },
  { key: 'backups', label: 'Backup & Restore', icon: <DatabaseBackup size={19} />, permission: [PERMISSIONS.DATABASE_BACKUP, PERMISSIONS.DATABASE_RESTORE] },
];

interface AppShellProps {
  activePage: NavKey;
  recentPages?: NavKey[];
  onNavigate: (page: NavKey) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ activePage, recentPages = [], onNavigate, children }) => {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const isLight = theme.palette.mode === 'light';
  const {
    user,
    branchId,
    setBranchId,
    themeMode,
    toggleTheme,
    sidebarCollapsed,
    toggleSidebar,
    settings,
    logout,
  } = useAppStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchAnchor, setSearchAnchor] = useState<HTMLElement | null>(null);
  const [notifAnchor, setNotifAnchor] = useState<HTMLElement | null>(null);
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);
  const [quickAnchor, setQuickAnchor] = useState<HTMLElement | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const drawerWidth = sidebarCollapsed ? 74 : 244;

  const { data: branches = [] } = useQuery({
    queryKey: ['branches'],
    queryFn: async () => {
      const res = await apiClient.get('/branches');
      return res.data.data as Array<{ id: string; code: string; name: string }>;
    },
  });

  const { data: alertsData } = useQuery({
    queryKey: ['inventory-alerts-bell', branchId],
    queryFn: async () => {
      const res = await apiClient.get('/inventory/valuation');
      return res.data.data as {
        lowStockCount: number;
        outOfStockCount: number;
        lowStock: Array<{ id: string; name: string; stockQty: number }>;
        outOfStock: Array<{ id: string; name: string }>;
      };
    },
    refetchInterval: 60000,
  });

  const { data: globalSearch } = useQuery({
    queryKey: ['global-search', searchQuery],
    queryFn: async () => {
      if (searchQuery.trim().length < 2) return null;
      const res = await apiClient.get(`/search/global?q=${encodeURIComponent(searchQuery.trim())}`);
      return res.data.data;
    },
    enabled: searchQuery.trim().length >= 2,
  });

  const alertCount = (alertsData?.lowStockCount || 0) + (alertsData?.outOfStockCount || 0);
  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.permission || hasPermission(user?.permissions || [], item.permission)
  );
  const activeNavItem = NAV_ITEMS.find((i) => i.key === activePage) || NAV_ITEMS[0];

  const handleToggleFullscreen = async () => {
    try {
      if (window.electronAPI?.toggleFullscreen) {
        await window.electronAPI.toggleFullscreen();
      } else if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen API blocked
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const editable = isEditableElement(e.target);

      if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setSearchAnchor(null);
        setNotifAnchor(null);
        setProfileAnchor(null);
        setQuickAnchor(null);
        dispatchShortcutAction('escape');
        return;
      }

      if (e.key === 'F1') {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        onNavigate('pos');
        return;
      }
      if (e.key === 'F3') {
        e.preventDefault();
        if (activePage === 'pos') {
          dispatchShortcutAction('product-search');
        } else {
          onNavigate('products');
          setTimeout(() => dispatchShortcutAction('search'), 80);
        }
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        if (activePage === 'pos') {
          dispatchShortcutAction('customer-search');
        } else {
          onNavigate('customers');
          setTimeout(() => dispatchShortcutAction('search'), 80);
        }
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        void queryClient.invalidateQueries();
        showToast('Screen data refreshed', 'info');
        return;
      }
      if (e.key === 'F6') {
        e.preventDefault();
        onNavigate('purchases');
        return;
      }
      if (e.key === 'F7') {
        e.preventDefault();
        onNavigate('repairs');
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        onNavigate('payments');
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        if (activePage !== 'pos') {
          onNavigate('pos');
        } else {
          dispatchShortcutAction('complete-invoice');
        }
        return;
      }
      if (e.key === 'F10') {
        e.preventDefault();
        dispatchShortcutAction('print');
        return;
      }
      if (e.key === 'F11') {
        e.preventDefault();
        void handleToggleFullscreen();
        return;
      }
      if (e.key === 'F12') {
        e.preventDefault();
        onNavigate('dashboard');
        return;
      }

      if (e.ctrlKey && !e.altKey && !e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 'k') {
          e.preventDefault();
          searchInputRef.current?.focus();
          if (searchInputRef.current) setSearchAnchor(searchInputRef.current);
          return;
        }
        if (key === 'f') {
          e.preventDefault();
          dispatchShortcutAction('search');
          return;
        }
        if (key === 's') {
          e.preventDefault();
          dispatchShortcutAction('save');
          return;
        }
        if (key === 'p') {
          e.preventDefault();
          dispatchShortcutAction('print');
          return;
        }
        if (key === 'n') {
          e.preventDefault();
          dispatchShortcutAction('new-record');
          return;
        }
        if (editable) return;
        if (key === 'b') {
          e.preventDefault();
          onNavigate('pos');
        } else if (key === 'h') {
          e.preventDefault();
          onNavigate('sales');
        } else if (key === 'd') {
          e.preventDefault();
          onNavigate('dashboard');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePage, onNavigate, queryClient, showToast]);

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <Drawer
        variant="permanent"
        sx={{
          width: drawerWidth,
          flexShrink: 0,
          transition: 'width 200ms ease',
          '& .MuiDrawer-paper': {
            width: drawerWidth,
            boxSizing: 'border-box',
            transition: 'width 200ms ease',
            overflowX: 'hidden',
            borderRadius: 0,
            borderTop: 0,
            borderBottom: 0,
            borderLeft: 0,
            backgroundColor: isLight ? 'rgba(255,255,255,0.78)' : 'rgba(15,23,42,0.84)',
            backdropFilter: 'blur(14px)',
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: sidebarCollapsed ? 'center' : 'space-between',
            px: sidebarCollapsed ? 1 : 2,
            py: 1.75,
            minHeight: 66,
          }}
        >
          {!sidebarCollapsed && (
            <Stack direction="row" spacing={1.2} alignItems="center" sx={{ overflow: 'hidden' }}>
              {settings?.logoUrl ? (
                <Box
                  component="img"
                  src={resolveAssetUrl(settings.logoUrl)}
                  alt="Logo"
                  sx={{ width: 32, height: 32, borderRadius: 1.5, objectFit: 'cover' }}
                />
              ) : (
                <Box
                  sx={{
                    width: 34,
                    height: 34,
                    borderRadius: 2,
                    background: 'linear-gradient(135deg, #2563EB, #0EA5E9)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '0.9rem',
                    flexShrink: 0,
                  }}
                >
                  MS
                </Box>
              )}
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle2" fontWeight={700} noWrap>
                  {settings?.shopName || 'MobileShop ERP'}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap display="block">
                  POS & Service Suite
                </Typography>
              </Box>
            </Stack>
          )}
          <IconButton size="small" onClick={toggleSidebar} aria-label="Toggle sidebar">
            {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </IconButton>
        </Box>

        <Divider />

        <List sx={{ px: 1, py: 1, flex: 1, overflowY: 'auto' }}>
          {visibleNavItems.map((item) => {
            const selected = activePage === item.key;
            return (
              <Tooltip key={item.key} title={sidebarCollapsed ? item.label : ''} placement="right">
                <ListItemButton
                  selected={selected}
                  onClick={() => onNavigate(item.key)}
                  sx={{
                    borderRadius: 2,
                    mb: 0.4,
                    px: sidebarCollapsed ? 1.5 : 1.75,
                    justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                    minHeight: 40,
                    ...(selected
                      ? {
                          background: 'linear-gradient(135deg, rgba(37,99,235,0.16), rgba(14,165,233,0.14))',
                          color: 'primary.main',
                          '& .MuiListItemIcon-root': { color: 'primary.main' },
                        }
                      : {}),
                  }}
                >
                  <ListItemIcon sx={{ minWidth: sidebarCollapsed ? 0 : 34, color: 'text.secondary' }}>
                    {item.icon}
                  </ListItemIcon>
                  {!sidebarCollapsed && (
                    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ width: '100%' }}>
                      <ListItemText
                        primary={item.label}
                        primaryTypographyProps={{ fontSize: '0.86rem', fontWeight: selected ? 600 : 500 }}
                      />
                      {item.shortcut && (
                        <Typography
                          variant="caption"
                          sx={{
                            fontSize: '0.67rem',
                            px: 0.6,
                            py: 0.1,
                            borderRadius: 1,
                            bgcolor: 'rgba(148,163,184,0.16)',
                            color: 'text.secondary',
                            fontFamily: 'monospace',
                          }}
                        >
                          {item.shortcut}
                        </Typography>
                      )}
                    </Stack>
                  )}
                </ListItemButton>
              </Tooltip>
            );
          })}
        </List>
      </Drawer>

      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Top Navigation Bar */}
        <Box
          sx={{
            position: 'sticky',
            top: 0,
            zIndex: 10,
            px: 3,
            py: 1.25,
            minHeight: 66,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            borderBottom: `1px solid ${theme.palette.divider}`,
            backgroundColor: isLight ? 'rgba(255,255,255,0.72)' : 'rgba(11,17,32,0.78)',
            backdropFilter: 'blur(12px)',
          }}
        >
          {/* Global Search */}
          <TextField
            size="small"
            inputRef={searchInputRef}
            placeholder="Global Search (Ctrl+K) — products, IMEI, customers, invoices..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (!searchAnchor) setSearchAnchor(e.currentTarget);
            }}
            onFocus={(e) => setSearchAnchor(e.currentTarget)}
            sx={{ flex: 1, minWidth: 160, maxWidth: 330 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={16} />
                </InputAdornment>
              ),
            }}
          />

          <Popover
            open={Boolean(searchAnchor) && searchQuery.trim().length >= 2 && Boolean(globalSearch)}
            anchorEl={searchAnchor}
            onClose={() => setSearchAnchor(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            disableAutoFocus
            disableEnforceFocus
          >
            <Box sx={{ p: 2, width: 420, maxHeight: 420, overflowY: 'auto' }}>
              {globalSearch && (
                <Stack spacing={1.5}>
                  {globalSearch.products?.length > 0 && (
                    <Box>
                      <Typography variant="caption" fontWeight={700} color="text.secondary">PRODUCTS</Typography>
                      {globalSearch.products.map((p: any) => (
                        <MenuItem
                          key={p.id}
                          onClick={() => {
                            setSearchAnchor(null);
                            onNavigate('products');
                          }}
                        >
                          {p.name} ({p.sku}) — Stock: {p.stockQty}
                        </MenuItem>
                      ))}
                    </Box>
                  )}
                  {globalSearch.devices?.length > 0 && (
                    <Box>
                      <Typography variant="caption" fontWeight={700} color="text.secondary">IMEI / SERIAL DEVICES</Typography>
                      {globalSearch.devices.map((d: any) => (
                        <MenuItem
                          key={d.id}
                          onClick={() => {
                            setSearchAnchor(null);
                            onNavigate('inventory');
                          }}
                        >
                          {d.imei1 || d.serialNumber} — {d.product?.name} ({d.status})
                        </MenuItem>
                      ))}
                    </Box>
                  )}
                  {globalSearch.customers?.length > 0 && (
                    <Box>
                      <Typography variant="caption" fontWeight={700} color="text.secondary">CUSTOMERS</Typography>
                      {globalSearch.customers.map((c: any) => (
                        <MenuItem
                          key={c.id}
                          onClick={() => {
                            setSearchAnchor(null);
                            onNavigate('customers');
                          }}
                        >
                          {c.name} ({c.mobile})
                        </MenuItem>
                      ))}
                    </Box>
                  )}
                  {globalSearch.invoices?.length > 0 && (
                    <Box>
                      <Typography variant="caption" fontWeight={700} color="text.secondary">INVOICES</Typography>
                      {globalSearch.invoices.map((i: any) => (
                        <MenuItem
                          key={i.id}
                          onClick={() => {
                            setSearchAnchor(null);
                            onNavigate('invoices');
                          }}
                        >
                          {i.invoiceNumber} — {i.paymentStatus}
                        </MenuItem>
                      ))}
                    </Box>
                  )}
                  {globalSearch.repairs?.length > 0 && (
                    <Box>
                      <Typography variant="caption" fontWeight={700} color="text.secondary">REPAIR JOBS</Typography>
                      {globalSearch.repairs.map((r: any) => (
                        <MenuItem
                          key={r.id}
                          onClick={() => {
                            setSearchAnchor(null);
                            onNavigate('repairs');
                          }}
                        >
                          {r.jobNumber} — {r.deviceBrand} {r.deviceModel} ({r.status})
                        </MenuItem>
                      ))}
                    </Box>
                  )}
                </Stack>
              )}
            </Box>
          </Popover>

          {/* Right Quick Actions & Profile */}
          <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
            {hasPermission(user?.permissions || [], PERMISSIONS.POS_ACCESS) && (
              <Button
                size="small"
                variant="contained"
                startIcon={<ShoppingCart size={15} />}
                onClick={() => onNavigate('pos')}
                sx={{ height: 34, px: 1.5, borderRadius: 2.5, fontSize: '0.8rem', whiteSpace: 'nowrap' }}
              >
                Quick POS (F2)
              </Button>
            )}
            <Button
              size="small"
              variant="outlined"
              startIcon={<Plus size={15} />}
              onClick={(e) => setQuickAnchor(e.currentTarget)}
              sx={{ height: 34, px: 1.5, borderRadius: 2.5, fontSize: '0.8rem', whiteSpace: 'nowrap' }}
            >
              Quick Action
            </Button>
            <Menu anchorEl={quickAnchor} open={Boolean(quickAnchor)} onClose={() => setQuickAnchor(null)}>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('pos'); }}>
                New Sale / Invoice (F2)
              </MenuItem>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('purchases'); setTimeout(() => dispatchShortcutAction('new-record'), 80); }}>
                New Stock Purchase (F6)
              </MenuItem>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('repairs'); setTimeout(() => dispatchShortcutAction('new-record'), 80); }}>
                New Repair Intake (F7)
              </MenuItem>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('payments'); setTimeout(() => dispatchShortcutAction('new-record'), 80); }}>
                Collect Payment (F8)
              </MenuItem>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('products'); setTimeout(() => dispatchShortcutAction('new-record'), 80); }}>
                Add Product (F3)
              </MenuItem>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('customers'); setTimeout(() => dispatchShortcutAction('new-record'), 80); }}>
                Register Customer (F4)
              </MenuItem>
            </Menu>

            <Tooltip title="Keyboard Shortcuts (F1)">
              <IconButton onClick={() => setShortcutsOpen(true)} size="small">
                <Keyboard size={18} />
              </IconButton>
            </Tooltip>

            <Tooltip title="Toggle Full Screen (F11)">
              <IconButton onClick={handleToggleFullscreen} size="small">
                <Maximize2 size={17} />
              </IconButton>
            </Tooltip>

            {branches.length > 0 && (
              <Select
                size="small"
                value={branchId || branches[0]?.id || ''}
                onChange={(e) => setBranchId(e.target.value)}
                sx={{ minWidth: 115, maxWidth: 170, height: 34, fontSize: '0.8rem' }}
              >
                {branches.map((b) => (
                  <MenuItem key={b.id} value={b.id}>
                    {b.name}
                  </MenuItem>
                ))}
              </Select>
            )}

            <Tooltip title="Toggle Light/Dark Theme">
              <IconButton onClick={toggleTheme} size="small">
                {themeMode === 'light' ? <Moon size={18} /> : <Sun size={18} />}
              </IconButton>
            </Tooltip>

            <Tooltip title="Notifications">
              <IconButton size="small" onClick={(e) => setNotifAnchor(e.currentTarget)}>
                <Badge badgeContent={alertCount} color="error">
                  <Bell size={18} />
                </Badge>
              </IconButton>
            </Tooltip>

            <Popover
              open={Boolean(notifAnchor)}
              anchorEl={notifAnchor}
              onClose={() => setNotifAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            >
              <Box sx={{ p: 2, width: 320 }}>
                <Typography variant="subtitle2" mb={1}>
                  Stock & System Alerts
                </Typography>
                {alertCount === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    All inventory levels are healthy.
                  </Typography>
                ) : (
                  <Stack spacing={1}>
                    {alertsData?.outOfStock?.slice(0, 5).map((p) => (
                      <Chip
                        key={p.id}
                        size="small"
                        color="error"
                        variant="outlined"
                        label={`Out of stock: ${p.name}`}
                        onClick={() => {
                          setNotifAnchor(null);
                          onNavigate('inventory');
                        }}
                      />
                    ))}
                    {alertsData?.lowStock?.slice(0, 5).map((p) => (
                      <Chip
                        key={p.id}
                        size="small"
                        color="warning"
                        variant="outlined"
                        label={`Low stock (${p.stockQty}): ${p.name}`}
                        onClick={() => {
                          setNotifAnchor(null);
                          onNavigate('inventory');
                        }}
                      />
                    ))}
                  </Stack>
                )}
              </Box>
            </Popover>

            <IconButton size="small" onClick={(e) => setProfileAnchor(e.currentTarget)}>
              <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: '0.85rem' }}>
                {user?.fullName?.slice(0, 2).toUpperCase() || 'US'}
              </Avatar>
            </IconButton>

            <Menu
              anchorEl={profileAnchor}
              open={Boolean(profileAnchor)}
              onClose={() => setProfileAnchor(null)}
            >
              <Box sx={{ px: 2, py: 1 }}>
                <Typography variant="subtitle2">{user?.fullName}</Typography>
                <Typography variant="caption" color="text.secondary">
                  @{user?.username} • {user?.roleName}
                </Typography>
              </Box>
              <Divider />
              <MenuItem
                onClick={() => {
                  setProfileAnchor(null);
                  onNavigate('settings');
                }}
              >
                <ListItemIcon><Settings size={16} /></ListItemIcon>
                Settings
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setProfileAnchor(null);
                  logout();
                }}
              >
                <ListItemIcon><LogOut size={16} /></ListItemIcon>
                Sign Out
              </MenuItem>
            </Menu>
          </Stack>
        </Box>

        {/* Breadcrumb & Recently Visited Screens Strip */}
        <Box
          sx={{
            px: { xs: 2, md: 3 },
            py: 0.9,
            borderBottom: `1px solid ${theme.palette.divider}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1,
            backgroundColor: isLight ? 'rgba(248,250,252,0.72)' : 'rgba(15,23,42,0.5)',
          }}
        >
          <Breadcrumbs aria-label="breadcrumb" sx={{ fontSize: '0.82rem' }}>
            <Link
              component="button"
              underline="hover"
              color="inherit"
              onClick={() => onNavigate('dashboard')}
              sx={{ fontSize: '0.82rem', cursor: 'pointer' }}
            >
              Home
            </Link>
            <Typography color="text.primary" sx={{ fontSize: '0.82rem', fontWeight: 600 }}>
              {activeNavItem.label}
            </Typography>
          </Breadcrumbs>

          {recentPages.filter((k) => k !== activePage).length > 0 && (
            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
              <Typography variant="caption" color="text.secondary">
                Recent:
              </Typography>
              {recentPages
                .filter((k) => k !== activePage)
                .slice(0, 4)
                .map((k) => {
                  const nav = NAV_ITEMS.find((n) => n.key === k);
                  if (!nav) return null;
                  return (
                    <Chip
                      key={k}
                      size="small"
                      variant="outlined"
                      label={nav.label}
                      onClick={() => onNavigate(k)}
                      clickable
                      sx={{ height: 22, fontSize: '0.72rem' }}
                    />
                  );
                })}
            </Stack>
          )}
        </Box>

        {/* Main Workspace */}
        <Box component="main" sx={{ flex: 1, p: { xs: 2, md: 3 }, overflowX: 'hidden' }}>
          {children}
        </Box>
      </Box>
      <ShortcutsHelpDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </Box>
  );
};
