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

export interface DashboardWidgetPrefs {
  showKpis: boolean;
  showCharts: boolean;
  showStockMovement: boolean;
  showOperations: boolean;
  showInsights: boolean;
}

export interface UserPreferences {
  sidebarStyle: 'frosted' | 'solid';
  tableDensity: 'comfortable' | 'compact';
  defaultDateRange: 'today' | 'week' | 'month' | 'year';
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  language: 'en';
  dashboardWidgets: DashboardWidgetPrefs;
}

const DEFAULT_PREFS: UserPreferences = {
  sidebarStyle: 'frosted',
  tableDensity: 'comfortable',
  defaultDateRange: 'month',
  dateFormat: 'DD/MM/YYYY',
  language: 'en',
  dashboardWidgets: {
    showKpis: true,
    showCharts: true,
    showStockMovement: true,
    showOperations: true,
    showInsights: true,
  },
};

interface AppState {
  token: string | null;
  user: AuthUser | null;
  branchId: string;
  themeMode: 'light' | 'dark';
  sidebarCollapsed: boolean;
  settings: ShopSettingsState | null;
  notifications: NotificationItem[];
  preferences: UserPreferences;
  favoriteProductIds: string[];
  recentSearchHistory: string[];
  onboardingDismissed: boolean;
  setAuth: (token: string, user: AuthUser) => void;
  logout: () => void;
  setBranchId: (branchId: string) => void;
  toggleTheme: () => void;
  setThemeMode: (mode: 'light' | 'dark') => void;
  toggleSidebar: () => void;
  setSettings: (settings: ShopSettingsState) => void;
  setNotifications: (items: NotificationItem[]) => void;
  markAllNotificationsRead: () => void;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  toggleFavoriteProduct: (productId: string) => void;
  addSearchHistory: (query: string) => void;
  setOnboardingDismissed: (val: boolean) => void;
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
  preferences: (() => {
    try {
      const raw = safeStorage.getItem('mobileshop_prefs');
      if (!raw) return DEFAULT_PREFS;
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_PREFS,
        ...parsed,
        dashboardWidgets: { ...DEFAULT_PREFS.dashboardWidgets, ...(parsed.dashboardWidgets || {}) },
      };
    } catch {
      return DEFAULT_PREFS;
    }
  })(),
  favoriteProductIds: (() => {
    try {
      const raw = safeStorage.getItem('mobileshop_favs');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  })(),
  recentSearchHistory: (() => {
    try {
      const raw = safeStorage.getItem('mobileshop_searches');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  })(),
  onboardingDismissed: safeStorage.getItem('mobileshop_onboarding_done') === 'true',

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

  updatePreferences: (patch) =>
    set((s) => {
      const next: UserPreferences = {
        ...s.preferences,
        ...patch,
        dashboardWidgets: {
          ...s.preferences.dashboardWidgets,
          ...(patch.dashboardWidgets || {}),
        },
      };
      safeStorage.setItem('mobileshop_prefs', JSON.stringify(next));
      return { preferences: next };
    }),

  toggleFavoriteProduct: (productId) =>
    set((s) => {
      const next = s.favoriteProductIds.includes(productId)
        ? s.favoriteProductIds.filter((id) => id !== productId)
        : [productId, ...s.favoriteProductIds].slice(0, 24);
      safeStorage.setItem('mobileshop_favs', JSON.stringify(next));
      return { favoriteProductIds: next };
    }),

  addSearchHistory: (query) =>
    set((s) => {
      const clean = query.trim();
      if (clean.length < 2) return s;
      const next = [clean, ...s.recentSearchHistory.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      safeStorage.setItem('mobileshop_searches', JSON.stringify(next));
      return { recentSearchHistory: next };
    }),

  setOnboardingDismissed: (val) => {
    safeStorage.setItem('mobileshop_onboarding_done', val ? 'true' : 'false');
    set({ onboardingDismissed: val });
  },
}));
