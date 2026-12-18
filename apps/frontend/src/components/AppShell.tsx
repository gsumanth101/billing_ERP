import React, { useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Badge,
  Box,
  Breadcrumbs,
  Button,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  IconButton,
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
  BookOpen,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CreditCard,
  DatabaseBackup,
  FileText,
  FolderTree,
  Keyboard,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  Maximize2,
  Moon,
  Plus,
  QrCode,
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
import { hasPermission, PERMISSIONS, PermissionKey, validatePassword } from '@mobileshop/shared';
import { apiClient, resolveAssetUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useToast } from './ToastProvider';
import { ShortcutsHelpDialog } from './ShortcutsHelpDialog';
import { CommandPalette } from './CommandPalette';
import { dispatchShortcutAction, isEditableElement } from '../utils/shortcuts';

export type NavKey =
  | 'dashboard'
  | 'pos'
  | 'sales'
  | 'invoices'
  | 'purchases'
  | 'products'
  | 'inventory'
  | 'imei'
  | 'categories'
  | 'customers'
  | 'suppliers'
  | 'repairs'
  | 'expenses'
  | 'payments'
  | 'accounts'
  | 'cashbook'
  | 'reports'
  | 'users'
  | 'settings'
  | 'backups';

export interface NavItem {
  key: NavKey;
  label: string;
  group: string;
  icon: React.ReactNode;
  permission?: PermissionKey | PermissionKey[];
  shortcut?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', group: 'Overview', label: 'Dashboard', icon: <LayoutDashboard size={18} />, permission: PERMISSIONS.DASHBOARD_VIEW, shortcut: 'F12' },
  { key: 'pos', group: 'Sales & Billing', label: 'Billing / POS', icon: <ShoppingCart size={18} />, permission: PERMISSIONS.POS_ACCESS, shortcut: 'F2' },
  { key: 'sales', group: 'Sales & Billing', label: 'Sales', icon: <ShoppingBag size={18} />, permission: PERMISSIONS.SALES_VIEW, shortcut: 'Ctrl+H' },
  { key: 'invoices', group: 'Sales & Billing', label: 'Invoices', icon: <FileText size={18} />, permission: PERMISSIONS.INVOICES_VIEW },
  { key: 'products', group: 'Catalog & Stock', label: 'Products', icon: <Smartphone size={18} />, permission: PERMISSIONS.PRODUCTS_VIEW, shortcut: 'F3' },
  { key: 'categories', group: 'Catalog & Stock', label: 'Categories & Brands', icon: <FolderTree size={18} />, permission: PERMISSIONS.PRODUCTS_VIEW },
  { key: 'inventory', group: 'Catalog & Stock', label: 'Inventory', icon: <Boxes size={18} />, permission: PERMISSIONS.INVENTORY_VIEW },
  { key: 'imei', group: 'Catalog & Stock', label: 'IMEI & Serials', icon: <QrCode size={18} />, permission: PERMISSIONS.INVENTORY_VIEW },
  { key: 'purchases', group: 'Catalog & Stock', label: 'Purchases', icon: <Truck size={18} />, permission: PERMISSIONS.PURCHASES_VIEW, shortcut: 'F6' },
  { key: 'suppliers', group: 'Catalog & Stock', label: 'Suppliers', icon: <UserCheck size={18} />, permission: PERMISSIONS.SUPPLIERS_VIEW },
  { key: 'customers', group: 'Customers & Service', label: 'Customers', icon: <Users size={18} />, permission: PERMISSIONS.CUSTOMERS_VIEW, shortcut: 'F4' },
  { key: 'repairs', group: 'Customers & Service', label: 'Mobile Servicing', icon: <Wrench size={18} />, permission: PERMISSIONS.REPAIRS_VIEW, shortcut: 'F7' },
  { key: 'payments', group: 'Finance & Reports', label: 'Payments', icon: <CreditCard size={18} />, permission: PERMISSIONS.PAYMENTS_VIEW, shortcut: 'F8' },
  { key: 'expenses', group: 'Finance & Reports', label: 'Expenses', icon: <Wallet size={18} />, permission: PERMISSIONS.EXPENSES_VIEW },
  { key: 'accounts', group: 'Finance & Reports', label: 'Financial Accounts', icon: <Landmark size={18} />, permission: PERMISSIONS.PAYMENTS_VIEW },
  { key: 'cashbook', group: 'Finance & Reports', label: 'Cashbook', icon: <BookOpen size={18} />, permission: PERMISSIONS.PAYMENTS_VIEW },
  { key: 'reports', group: 'Finance & Reports', label: 'Reports & Analytics', icon: <BarChart3 size={18} />, permission: PERMISSIONS.REPORTS_VIEW },
  { key: 'users', group: 'Administration', label: 'Employees & Users', icon: <Receipt size={18} />, permission: PERMISSIONS.USERS_VIEW },
  { key: 'settings', group: 'Administration', label: 'Settings', icon: <Settings size={18} />, permission: PERMISSIONS.SETTINGS_VIEW },
  { key: 'backups', group: 'Administration', label: 'Backup & Restore', icon: <DatabaseBackup size={18} />, permission: [PERMISSIONS.DATABASE_BACKUP, PERMISSIONS.DATABASE_RESTORE] },
];

const GROUP_ORDER = ['Overview', 'Sales & Billing', 'Catalog & Stock', 'Customers & Service', 'Finance & Reports', 'Administration'];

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
    preferences,
    logout,
  } = useAppStore();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifAnchor, setNotifAnchor] = useState<HTMLElement | null>(null);
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);
  const [quickAnchor, setQuickAnchor] = useState<HTMLElement | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [accountSecurityOpen, setAccountSecurityOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdLoading, setPwdLoading] = useState(false);
  const [generatedRecKey, setGeneratedRecKey] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const drawerWidth = sidebarCollapsed ? 74 : 254;

  const { data: branches = [] } = useQuery({
    queryKey: ['branches'],
    queryFn: async () => (await apiClient.get('/branches')).data.data as Array<{ id: string; code: string; name: string }>,
  });

  const { data: alertsData } = useQuery({
    queryKey: ['inventory-alerts-bell', branchId],
    queryFn: async () => (await apiClient.get('/inventory/valuation')).data.data,
    refetchInterval: 60000,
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
      // Ignore if fullscreen blocked
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const editable = isEditableElement(e.target);

      if (e.key === 'Escape') {
        setPaletteOpen(false);
        setShortcutsOpen(false);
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
        if (activePage === 'pos') dispatchShortcutAction('product-search');
        else {
          onNavigate('products');
          setTimeout(() => dispatchShortcutAction('search'), 80);
        }
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        if (activePage === 'pos') dispatchShortcutAction('customer-search');
        else {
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
        if (activePage !== 'pos') onNavigate('pos');
        else dispatchShortcutAction('complete-invoice');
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
          setPaletteOpen((prev) => !prev);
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

  const drawerBg =
    preferences.sidebarStyle === 'solid'
      ? isLight
        ? '#FFFFFF'
        : '#0D1322'
      : isLight
        ? 'rgba(255,255,255,0.84)'
        : 'rgba(13,19,34,0.88)';

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <Drawer
        variant="permanent"
        sx={{
          width: drawerWidth,
          flexShrink: 0,
          transition: 'width 180ms ease',
          '& .MuiDrawer-paper': {
            width: drawerWidth,
            boxSizing: 'border-box',
            transition: 'width 180ms ease',
            overflowX: 'hidden',
            borderRadius: 0,
            borderTop: 0,
            borderBottom: 0,
            borderLeft: 0,
            backgroundColor: drawerBg,
            backdropFilter: preferences.sidebarStyle === 'frosted' ? 'blur(14px)' : 'none',
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: sidebarCollapsed ? 'center' : 'space-between',
            px: sidebarCollapsed ? 1 : 2,
            py: 1.5,
            minHeight: 64,
          }}
        >
          {!sidebarCollapsed && (
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ overflow: 'hidden', minWidth: 0 }}>
              {settings?.logoUrl ? (
                <Box
                  component="img"
                  src={resolveAssetUrl(settings.logoUrl)}
                  alt="Logo"
                  sx={{ width: 32, height: 32, borderRadius: 1.5, objectFit: 'cover', flexShrink: 0 }}
                />
              ) : (
                <Box
                  sx={{
                    width: 34,
                    height: 34,
                    borderRadius: 2,
                    background: 'linear-gradient(135deg, #4F46E5, #0891B2)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '0.88rem',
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
                  v2.0 Store Suite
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
          {GROUP_ORDER.map((groupName) => {
            const groupItems = visibleNavItems.filter((i) => i.group === groupName);
            if (groupItems.length === 0) return null;
            const isGroupCollapsed = Boolean(collapsedGroups[groupName]);

            return (
              <Box key={groupName} mb={sidebarCollapsed ? 0.5 : 1.25}>
                {!sidebarCollapsed && groupName !== 'Overview' && (
                  <ListItemButton
                    onClick={() => setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }))}
                    sx={{ py: 0.4, px: 1.25, borderRadius: 1.5, mb: 0.25 }}
                  >
                    <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ fontSize: '0.68rem', letterSpacing: '0.06em', textTransform: 'uppercase', flex: 1 }}>
                      {groupName}
                    </Typography>
                    {isGroupCollapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                  </ListItemButton>
                )}

                <Collapse in={sidebarCollapsed || !isGroupCollapsed} timeout="auto">
                  {groupItems.map((item) => {
                    const selected = activePage === item.key;
                    return (
                      <Tooltip key={item.key} title={sidebarCollapsed ? item.label : ''} placement="right">
                        <ListItemButton
                          selected={selected}
                          onClick={() => onNavigate(item.key)}
                          sx={{
                            borderRadius: 2,
                            mb: 0.3,
                            px: sidebarCollapsed ? 1.5 : 1.5,
                            justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                            minHeight: 36,
                            ...(selected
                              ? {
                                  background: 'linear-gradient(135deg, rgba(79,70,229,0.14), rgba(8,145,178,0.10))',
                                  color: 'primary.main',
                                  '& .MuiListItemIcon-root': { color: 'primary.main' },
                                }
                              : {}),
                          }}
                        >
                          <ListItemIcon sx={{ minWidth: sidebarCollapsed ? 0 : 30, color: 'text.secondary' }}>
                            {item.icon}
                          </ListItemIcon>
                          {!sidebarCollapsed && (
                            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ width: '100%', minWidth: 0 }}>
                              <ListItemText
                                primary={item.label}
                                primaryTypographyProps={{ fontSize: '0.83rem', fontWeight: selected ? 600 : 500, noWrap: true }}
                              />
                              {item.shortcut && (
                                <Typography
                                  variant="caption"
                                  sx={{
                                    fontSize: '0.65rem',
                                    px: 0.55,
                                    py: 0.05,
                                    borderRadius: 1,
                                    bgcolor: 'rgba(148,163,184,0.15)',
                                    color: 'text.secondary',
                                    fontFamily: 'monospace',
                                    flexShrink: 0,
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
                </Collapse>
              </Box>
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
            px: { xs: 2, md: 3 },
            py: 1.15,
            minHeight: 62,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            borderBottom: `1px solid ${theme.palette.divider}`,
            backgroundColor: isLight ? 'rgba(255,255,255,0.82)' : 'rgba(9,13,22,0.86)',
            backdropFilter: 'blur(12px)',
          }}
        >
          {/* Command Palette Search Trigger */}
          <Button
            variant="outlined"
            color="inherit"
            onClick={() => setPaletteOpen(true)}
            startIcon={<Search size={15} />}
            sx={{
              flex: 1,
              minWidth: 160,
              maxWidth: 340,
              justifyContent: 'space-between',
              color: 'text.secondary',
              borderColor: 'divider',
              bgcolor: isLight ? 'rgba(248,250,252,0.9)' : 'rgba(255,255,255,0.03)',
              height: 36,
              px: 1.5,
              fontWeight: 400,
              overflow: 'hidden',
            }}
          >
            <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', mr: 1 }}>
              Search products, IMEI, customers, invoices...
            </Box>
            <Chip size="small" label="Ctrl+K" sx={{ height: 20, fontSize: '0.68rem', fontFamily: 'monospace', flexShrink: 0 }} />
          </Button>

          {/* Right Quick Actions & Profile */}
          <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
            {hasPermission(user?.permissions || [], PERMISSIONS.POS_ACCESS) && (
              <Button
                size="small"
                variant="contained"
                startIcon={<ShoppingCart size={15} />}
                onClick={() => onNavigate('pos')}
                sx={{ height: 34, px: 1.5 }}
              >
                New Sale (F2)
              </Button>
            )}
            <Button
              size="small"
              variant="outlined"
              startIcon={<Plus size={15} />}
              onClick={(e) => setQuickAnchor(e.currentTarget)}
              sx={{ height: 34, px: 1.5 }}
            >
              Quick Action
            </Button>
            <Menu anchorEl={quickAnchor} open={Boolean(quickAnchor)} onClose={() => setQuickAnchor(null)}>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('pos'); }}>New Sale (F2)</MenuItem>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('purchases'); setTimeout(() => dispatchShortcutAction('new-record'), 80); }}>New Purchase (F6)</MenuItem>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('products'); setTimeout(() => dispatchShortcutAction('new-record'), 80); }}>Add Product (F3)</MenuItem>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('customers'); setTimeout(() => dispatchShortcutAction('new-record'), 80); }}>Add Customer (F4)</MenuItem>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('repairs'); setTimeout(() => dispatchShortcutAction('new-record'), 80); }}>New Service Request (F7)</MenuItem>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('payments'); }}>Record Payment (F8)</MenuItem>
              <MenuItem onClick={() => { setQuickAnchor(null); onNavigate('reports'); }}>View Reports</MenuItem>
            </Menu>

            <Tooltip title="Keyboard Shortcuts (F1)">
              <IconButton onClick={() => setShortcutsOpen(true)} size="small">
                <Keyboard size={18} />
              </IconButton>
            </Tooltip>

            <Tooltip title="Toggle Full Screen (F11)">
              <IconButton onClick={handleToggleFullscreen} size="small">
                <Maximize2 size={16} />
              </IconButton>
            </Tooltip>

            {branches.length > 0 && (
              <Select
                size="small"
                value={branchId || branches[0]?.id || ''}
                onChange={(e) => setBranchId(e.target.value)}
                sx={{ minWidth: 110, maxWidth: 165, height: 34, fontSize: '0.8rem' }}
              >
                {branches.map((b) => (
                  <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>
                ))}
              </Select>
            )}

            <Tooltip title="Toggle Light/Dark Theme">
              <IconButton onClick={toggleTheme} size="small">
                {themeMode === 'light' ? <Moon size={18} /> : <Sun size={18} />}
              </IconButton>
            </Tooltip>

            <Tooltip title="Notifications & Stock Alerts">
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
                <Typography variant="subtitle2" mb={1}>Stock &amp; System Alerts</Typography>
                {alertCount === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    All inventory levels are healthy.
                  </Typography>
                ) : (
                  <Stack spacing={1}>
                    {alertsData?.outOfStock?.slice(0, 5).map((p: any) => (
                      <Chip
                        key={p.id}
                        size="small"
                        color="error"
                        variant="outlined"
                        label={`Out of stock: ${p.name}`}
                        onClick={() => { setNotifAnchor(null); onNavigate('inventory'); }}
                      />
                    ))}
                    {alertsData?.lowStock?.slice(0, 5).map((p: any) => (
                      <Chip
                        key={p.id}
                        size="small"
                        color="warning"
                        variant="outlined"
                        label={`Low stock (${p.stockQty}): ${p.name}`}
                        onClick={() => { setNotifAnchor(null); onNavigate('inventory'); }}
                      />
                    ))}
                  </Stack>
                )}
              </Box>
            </Popover>

            <IconButton size="small" onClick={(e) => setProfileAnchor(e.currentTarget)}>
              <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: '0.82rem', fontWeight: 700 }}>
                {user?.fullName?.slice(0, 2).toUpperCase() || 'US'}
              </Avatar>
            </IconButton>

            <Menu anchorEl={profileAnchor} open={Boolean(profileAnchor)} onClose={() => setProfileAnchor(null)}>
              <Box sx={{ px: 2, py: 1 }}>
                <Typography variant="subtitle2">{user?.fullName}</Typography>
                <Typography variant="caption" color="text.secondary">
                  @{user?.username} • {user?.roleName}
                </Typography>
              </Box>
              <Divider />
              <MenuItem onClick={() => { setProfileAnchor(null); onNavigate('settings'); }}>
                <ListItemIcon><Settings size={16} /></ListItemIcon>
                Settings &amp; Preferences
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setProfileAnchor(null);
                  setCurrentPwd('');
                  setNewPwd('');
                  setConfirmPwd('');
                  setGeneratedRecKey('');
                  setAccountSecurityOpen(true);
                }}
              >
                <ListItemIcon><KeyRound size={16} /></ListItemIcon>
                Change Password &amp; Recovery
              </MenuItem>
              <MenuItem onClick={() => { setProfileAnchor(null); onNavigate('backups'); }}>
                <ListItemIcon><DatabaseBackup size={16} /></ListItemIcon>
                Backup &amp; Restore
              </MenuItem>
              <MenuItem onClick={() => { setProfileAnchor(null); logout(); }}>
                <ListItemIcon><LogOut size={16} /></ListItemIcon>
                Sign Out
              </MenuItem>
            </Menu>
          </Stack>
        </Box>

        {/* Breadcrumb & Recently Visited Screens */}
        <Box
          sx={{
            px: { xs: 2, md: 3 },
            py: 0.85,
            borderBottom: `1px solid ${theme.palette.divider}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1,
            backgroundColor: isLight ? 'rgba(248,250,252,0.75)' : 'rgba(13,19,34,0.55)',
          }}
        >
          <Breadcrumbs aria-label="breadcrumb" sx={{ fontSize: '0.8rem' }}>
            <Link
              component="button"
              underline="hover"
              color="inherit"
              onClick={() => onNavigate('dashboard')}
              sx={{ fontSize: '0.8rem', cursor: 'pointer' }}
            >
              Home
            </Link>
            <Typography variant="caption" color="text.secondary">
              {activeNavItem.group}
            </Typography>
            <Typography color="text.primary" sx={{ fontSize: '0.8rem', fontWeight: 600 }}>
              {activeNavItem.label}
            </Typography>
          </Breadcrumbs>

          {recentPages.filter((k) => k !== activePage).length > 0 && (
            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
              <Typography variant="caption" color="text.secondary">Recent:</Typography>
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
        <Box component="main" sx={{ flex: 1, p: { xs: 2, md: 3 }, overflowX: 'hidden', minWidth: 0 }}>
          {children}
        </Box>
      </Box>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onNavigate={onNavigate} />
      <ShortcutsHelpDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <Dialog open={accountSecurityOpen} onClose={() => setAccountSecurityOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Account Password &amp; Recovery Key</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5}>
            <Stack spacing={1.5}>
              <Typography variant="subtitle2">Change Sign-In Password</Typography>
              <TextField
                label="Current Password"
                type="password"
                size="small"
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                fullWidth
              />
              <TextField
                label="New Password"
                type="password"
                size="small"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                error={Boolean(newPwd && validatePassword(newPwd, 6))}
                helperText="Minimum 6 characters"
                fullWidth
              />
              <TextField
                label="Confirm New Password"
                type="password"
                size="small"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                error={Boolean(confirmPwd && confirmPwd !== newPwd)}
                helperText={confirmPwd && confirmPwd !== newPwd ? 'Passwords do not match' : undefined}
                fullWidth
              />
              <Button
                variant="contained"
                size="small"
                disabled={pwdLoading || !currentPwd || newPwd.length < 6 || newPwd !== confirmPwd}
                onClick={async () => {
                  setPwdLoading(true);
                  try {
                    await apiClient.post('/auth/change-password', {
                      currentPassword: currentPwd,
                      newPassword: newPwd,
                    });
                    showToast('Password updated successfully!', 'success');
                    setCurrentPwd('');
                    setNewPwd('');
                    setConfirmPwd('');
                  } catch (err: any) {
                    showToast(err.message, 'error');
                  } finally {
                    setPwdLoading(false);
                  }
                }}
              >
                {pwdLoading ? 'Updating...' : 'Update Password'}
              </Button>
            </Stack>

            <Divider />

            <Stack spacing={1}>
              <Typography variant="subtitle2">Offline Recovery Key (If You Forget Password)</Typography>
              <Typography variant="caption" color="text.secondary">
                Generate a personal Recovery Key to reset your password offline from the Sign In screen.
              </Typography>
              <Button
                variant="outlined"
                size="small"
                onClick={async () => {
                  try {
                    const res = await apiClient.post('/auth/recovery-key', {});
                    setGeneratedRecKey(res.data.data.recoveryKey);
                    showToast('New Recovery Key generated. Save it safely!', 'success');
                  } catch (err: any) {
                    showToast(err.message, 'error');
                  }
                }}
              >
                Generate New Recovery Key
              </Button>
              {generatedRecKey && (
                <Alert severity="success">
                  Save this Recovery Key: <strong>{generatedRecKey}</strong>
                </Alert>
              )}
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAccountSecurityOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
