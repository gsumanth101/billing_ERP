import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  getRuntimeConfig: () => ipcRenderer.invoke('app:get-runtime-config'),
  printPdfUrl: (url: string, options?: { printerName?: string; paperSize?: string; silent?: boolean }) =>
    ipcRenderer.invoke('print:pdf-url', url, options),
  listPrinters: () => ipcRenderer.invoke('print:list-printers'),
  getDbConnectionConfig: () => ipcRenderer.invoke('db:get-config'),
  getDbCredentials: () => ipcRenderer.invoke('db:get-credentials'),
  openPsqlShell: () => ipcRenderer.invoke('db:open-psql'),
  saveDbConnectionConfig: (cfg: { mode: 'local' | 'remote'; remoteUrl?: string }) =>
    ipcRenderer.invoke('db:save-config', cfg),
  selectBackupFile: () => ipcRenderer.invoke('db:select-backup-file'),
  checkForUpdates: () => ipcRenderer.invoke('app:check-updates'),
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  createRecoveryFile: () => ipcRenderer.invoke('auth:create-recovery-file'),
});
