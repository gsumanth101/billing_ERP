import axios from 'axios';

export interface ElectronRuntimeConfig {
  apiBaseUrl: string;
  apiOrigin: string;
  isPackaged: boolean;
  appVersion: string;
  dbMode: 'local' | 'remote';
}

declare global {
  interface Window {
    electronAPI?: {
      getRuntimeConfig: () => Promise<ElectronRuntimeConfig>;
      printPdfUrl: (url: string, options?: { printerName?: string; paperSize?: string; silent?: boolean }) => Promise<{ printed: boolean }>;
      listPrinters: () => Promise<Array<{ name: string; isDefault: boolean }>>;
      saveDbConnectionConfig: (config: { mode: 'local' | 'remote'; remoteUrl?: string }) => Promise<{ ok: boolean; requiresRestart: boolean }>;
      getDbConnectionConfig: () => Promise<{ mode: 'local' | 'remote'; remoteUrl?: string; pgStatus: string; pgPort: number }>;
      getDbCredentials?: () => Promise<{
        host: string;
        port: number;
        database: string;
        username: string;
        password: string;
        dataDir: string;
        pgBinDir: string;
        connectionUri: string;
      }>;
      openPsqlShell?: () => Promise<{ ok: boolean; message?: string }>;
      selectBackupFile: () => Promise<string | null>;
      checkForUpdates: () => Promise<{ status: string; version?: string; message?: string }>;
      toggleFullscreen?: () => Promise<boolean>;
      createRecoveryFile?: () => Promise<{ txtPath: string; expiresAt: number }>;
    };
  }
}

let cachedApiBaseUrl: string = import.meta.env.VITE_API_URL || '/api/v1';
let cachedApiOrigin: string = import.meta.env.VITE_API_ORIGIN || '';

export async function initApiRuntime(): Promise<void> {
  if (window.electronAPI) {
    try {
      const cfg = await window.electronAPI.getRuntimeConfig();
      if (cfg?.apiBaseUrl) {
        cachedApiBaseUrl = cfg.apiBaseUrl;
        cachedApiOrigin = cfg.apiOrigin || '';
        apiClient.defaults.baseURL = cachedApiBaseUrl;
      }
    } catch {
      // Fallback to relative / env config
    }
  }
}

export function getApiBaseUrl(): string {
  return cachedApiBaseUrl;
}

export function resolveAssetUrl(relativePath: string | null | undefined): string {
  if (!relativePath) return '';
  if (relativePath.startsWith('http://') || relativePath.startsWith('https://')) return relativePath;
  return `${cachedApiOrigin}${relativePath}`;
}

export const apiClient = axios.create({
  baseURL: cachedApiBaseUrl,
  timeout: 120000,
});

apiClient.interceptors.request.use((cfg) => {
  const ls = typeof window !== 'undefined' ? window.localStorage : undefined;
  const token = ls && typeof ls.getItem === 'function' ? ls.getItem('mobileshop_token') : null;
  const branchId = ls && typeof ls.getItem === 'function' ? ls.getItem('mobileshop_branch_id') : null;
  if (token) {
    cfg.headers.Authorization = `Bearer ${token}`;
  }
  if (branchId) {
    cfg.headers['x-branch-id'] = branchId;
  }
  return cfg;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error?.response?.data?.error?.message ||
      error?.message ||
      'Request failed. Please check your connection.';
    if (error?.response?.status === 401 && !error?.config?.url?.includes('/auth/login')) {
      const ls = typeof window !== 'undefined' ? window.localStorage : undefined;
      if (ls && typeof ls.removeItem === 'function') ls.removeItem('mobileshop_token');
      window.dispatchEvent(new Event('mobileshop:unauthorized'));
    }
    return Promise.reject(new Error(message));
  }
);
