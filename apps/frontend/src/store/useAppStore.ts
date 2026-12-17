import { create } from 'zustand';
import { EmailConfig, InvoiceTemplateConfig } from '@mobileshop/shared';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  roleId: string;
  roleName: string;
  branchId: string;
  branchName?: string;
  permissions: string[];
}

export interface ShopSettingsState {
  shopName: string;
  logoUrl?: string | null;
  address?: string | null;
  state: string;
  phone?: string | null;
  email?: string | null;
  gstin?: string | null;
  invoicePrefix: string;
  serviceInvoicePrefix: string;
  repairJobPrefix: string;
  purchasePrefix: string;
  defaultTaxMode: 'INCLUSIVE' | 'EXCLUSIVE';
  defaultSupplyType: 'INTRA_STATE' | 'INTER_STATE' | 'NON_GST';
  enableGst: boolean;
  enableImeiTracking: boolean;
  roundToNearestRupee: boolean;
  invoiceTerms: string;
  invoiceFooter: string;
  gstDisclaimer: string;
  defaultPrinterName?: string | null;
  defaultPaperSize: '58mm' | '80mm' | 'A4';
  autoBackupEnabled: boolean;
  backupFrequencyHours: number;
  backupRetentionDays: number;
  themeMode: 'light' | 'dark';
  currencySymbol: string;
  invoiceTemplateConfig?: InvoiceTemplateConfig;
  emailConfig?: EmailConfig;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'error' | 'success';
  createdAt: string;
  read: boolean;
}

interface AppState {
  token: string | null;
  user: AuthUser | null;
  branchId: string;
  themeMode: 'light' | 'dark';
  sidebarCollapsed: boolean;
  settings: ShopSettingsState | null;
  notifications: NotificationItem[];
  setAuth: (token: string, user: AuthUser) => void;
  logout: () => void;
  setBranchId: (branchId: string) => void;
  toggleTheme: () => void;
  setThemeMode: (mode: 'light' | 'dark') => void;
  toggleSidebar: () => void;
  setSettings: (settings: ShopSettingsState) => void;
  setNotifications: (items: NotificationItem[]) => void;
  markAllNotificationsRead: () => void;
}

const safeStorage = {
  getItem: (key: string): string | null => {
    try {
      if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.getItem === 'function') {
        return window.localStorage.getItem(key);
      }
    } catch {
      // ignore
    }
    return null;
  },
  setItem: (key: string, val: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.setItem === 'function') {
        window.localStorage.setItem(key, val);
      }
    } catch {
      // ignore
    }
  },
  removeItem: (key: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.removeItem === 'function') {
        window.localStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
  },
};

export const useAppStore = create<AppState>((set) => ({
  token: safeStorage.getItem('mobileshop_token'),
  user: (() => {
    try {
      const raw = safeStorage.getItem('mobileshop_user');
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  })(),
  branchId: safeStorage.getItem('mobileshop_branch_id') || '',
  themeMode: (safeStorage.getItem('mobileshop_theme') as 'light' | 'dark') || 'light',
  sidebarCollapsed: false,
  settings: null,
  notifications: [],

  setAuth: (token, user) => {
    safeStorage.setItem('mobileshop_token', token);
    safeStorage.setItem('mobileshop_user', JSON.stringify(user));
    safeStorage.setItem('mobileshop_branch_id', user.branchId);
    set({ token, user, branchId: user.branchId });
  },

  logout: () => {
    safeStorage.removeItem('mobileshop_token');
    safeStorage.removeItem('mobileshop_user');
    set({ token: null, user: null });
  },

  setBranchId: (branchId) => {
    safeStorage.setItem('mobileshop_branch_id', branchId);
    set({ branchId });
  },

  toggleTheme: () =>
    set((s) => {
      const next = s.themeMode === 'light' ? 'dark' : 'light';
      safeStorage.setItem('mobileshop_theme', next);
      return { themeMode: next };
    }),

  setThemeMode: (mode) => {
    safeStorage.setItem('mobileshop_theme', mode);
    set({ themeMode: mode });
  },

  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSettings: (settings) => set({ settings }),
  setNotifications: (notifications) => set({ notifications }),
  markAllNotificationsRead: () =>
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
    })),
}));
