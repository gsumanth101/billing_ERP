import { app, BrowserWindow, dialog, ipcMain, session } from 'electron';
import { ChildProcess, execFile, spawn, spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { promisify } from 'util';
import { autoUpdater } from 'electron-updater';
import { findFreePort, PostgresManager } from './postgresManager';

const execFileAsync = promisify(execFile);

let mainWindow: BrowserWindow | null = null;
let splashWindow: BrowserWindow | null = null;
let backendProcess: ChildProcess | null = null;
let postgresManager: PostgresManager | null = null;
let apiPort = 4848;

const customUserDataArg = process.argv.find((arg) => arg.startsWith('--user-data-dir='));
if (customUserDataArg) {
  const customDir = customUserDataArg.slice('--user-data-dir='.length).trim();
  if (customDir) app.setPath('userData', customDir);
}

const allowMultiInstance =
  process.argv.includes('--allow-multi-instance') ||
  process.env.MOBILESHOP_ALLOW_MULTI_INSTANCE === '1' ||
  Boolean(customUserDataArg);

const gotLock = allowMultiInstance ? true : app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function logStartup(message: string) {
  const line = `[${new Date().toISOString()}] ${message}\n`;
  console.log(line.trim());
  try {
    const userData = app.getPath('userData');
    fs.mkdirSync(userData, { recursive: true });
    fs.appendFileSync(path.join(userData, 'startup.log'), line, 'utf-8');
  } catch {
    // Ignore logging errors before userData is ready
  }
}

function resolveResourcePath(...segments: string[]): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, ...segments);
  }
  return path.resolve(__dirname, '..', ...segments);
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 460,
    height: 310,
    frame: false,
    transparent: false,
    resizable: false,
    alwaysOnTop: true,
    center: true,
    backgroundColor: '#0F172A',
    icon: resolveResourcePath('assets', 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  splashWindow.loadFile(resolveResourcePath('assets', 'splash.html'));
}

function hasPendingMigrations(databaseUrl: string, migrationsDir: string, pgBinDir: string): boolean {
  try {
    if (!fs.existsSync(migrationsDir)) return false;
    const localMigrations = fs
      .readdirSync(migrationsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(migrationsDir, d.name, 'migration.sql')))
      .map((d) => d.name);

    if (localMigrations.length === 0) return false;

    const psqlExe = pgBinDir
      ? path.join(pgBinDir, process.platform === 'win32' ? 'psql.exe' : 'psql')
      : 'psql';
    const url = new URL(databaseUrl);
    const res = spawnSync(
      psqlExe,
      [
        '-h',
        url.hostname,
        '-p',
        url.port || '5432',
        '-U',
        decodeURIComponent(url.username),
        '-d',
        url.pathname.replace(/^\//, ''),
        '-tAc',
        "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL",
      ],
      {
        env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) },
        encoding: 'utf-8',
        windowsHide: true,
        timeout: 15000,
      }
    );

    if (res.status !== 0) return true;
    const applied = new Set(
      (res.stdout || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
    );
    return localMigrations.some((m) => !applied.has(m));
  } catch {
    return true;
  }
}

async function runPrismaMigrations(databaseUrl: string, pgBinDir: string) {
  const prismaDir = app.isPackaged
    ? path.join(process.resourcesPath, 'backend', 'prisma')
    : path.resolve(__dirname, '..', '..', 'backend', 'prisma');
  const schemaPath = path.join(prismaDir, 'schema.prisma');
  const migrationsDir = path.join(prismaDir, 'migrations');

  if (!hasPendingMigrations(databaseUrl, migrationsDir, pgBinDir)) {
    console.log('[Startup] All Prisma migrations already applied; skipping migrate deploy.');
    return;
  }

  const prismaCli = app.isPackaged
    ? path.join(process.resourcesPath, 'backend', 'node_modules', 'prisma', 'build', 'index.js')
    : path.resolve(__dirname, '..', '..', '..', 'node_modules', 'prisma', 'build', 'index.js');

  if (!fs.existsSync(prismaCli) || !fs.existsSync(schemaPath)) {
    throw new Error(`Prisma CLI or schema not found: ${prismaCli} / ${schemaPath}`);
  }

  await execFileAsync(process.execPath, [prismaCli, 'migrate', 'deploy', `--schema=${schemaPath}`], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      DATABASE_URL: databaseUrl,
    },
    windowsHide: true,
    timeout: 150000,
    maxBuffer: 1024 * 1024 * 10,
  });
}

function waitForBackendHealth(
  port: number,
  proc: ChildProcess,
  getErrBuf: () => string,
  timeoutMs = 150000
): Promise<void> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    let settled = false;

    const onEarlyExit = (code: number | null) => {
      if (settled) return;
      settled = true;
      const errText = getErrBuf().trim();
      reject(
        new Error(
          `Backend process exited early (code ${code}).\n${errText ? errText.slice(-800) : 'No stderr captured.'}`
        )
      );
    };
    proc.once('exit', onEarlyExit);

    const ping = () => {
      if (settled) return;
      const req = http.get(`http://127.0.0.1:${port}/health`, (res) => {
        if (settled) return;
        if (res.statusCode && res.statusCode < 500) {
          settled = true;
          proc.removeListener('exit', onEarlyExit);
          resolve();
        } else if (Date.now() - started > timeoutMs) {
          settled = true;
          proc.removeListener('exit', onEarlyExit);
          reject(new Error(`Backend health check timed out (${res.statusCode}).`));
        } else {
          setTimeout(ping, 250);
        }
      });
      req.on('error', () => {
        if (settled) return;
        if (Date.now() - started > timeoutMs) {
          settled = true;
          proc.removeListener('exit', onEarlyExit);
          reject(new Error('Backend failed to start within timeout.'));
        } else {
          setTimeout(ping, 250);
        }
      });
      req.end();
    };
    ping();
  });
}

async function startBackendProcess(databaseUrl: string) {
  apiPort = await findFreePort(4848);
  const dataDir = path.join(app.getPath('userData'), 'erp-data');
  fs.mkdirSync(dataDir, { recursive: true });

  const backendEntry = app.isPackaged
    ? path.join(process.resourcesPath, 'backend', 'dist', 'server.js')
    : path.resolve(__dirname, '..', '..', 'backend', 'dist', 'server.js');

  if (!fs.existsSync(backendEntry)) {
    throw new Error(`Backend entry not found at ${backendEntry}`);
  }

  let errBuffer = '';
  backendProcess = spawn(process.execPath, [backendEntry], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: app.isPackaged ? 'production' : 'development',
      HOST: '127.0.0.1',
      PORT: String(apiPort),
      DATABASE_URL: databaseUrl,
      JWT_SECRET: postgresManager!.getJwtSecret(),
      DATA_DIR: dataDir,
      UPLOAD_DIR: path.join(dataDir, 'uploads'),
      BACKUP_DIR: path.join(dataDir, 'backups'),
      PG_BIN_DIR: postgresManager!.getPgBinDir(),
    },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  backendProcess.stdout?.on('data', (d) => console.log(`[Backend] ${d.toString().trim()}`));
  backendProcess.stderr?.on('data', (d) => {
    const msg = d.toString();
    errBuffer += msg;
    console.error(`[Backend Err] ${msg.trim()}`);
  });

  await waitForBackendHealth(apiPort, backendProcess, () => errBuffer);
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    title: 'MobileShop ERP',
    icon: resolveResourcePath('assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.VITE_DEV_URL;
  const loadAppContent = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (!app.isPackaged && devUrl) {
      void mainWindow.loadURL(devUrl);
    } else {
      const indexHtml = app.isPackaged
        ? path.join(process.resourcesPath, 'frontend', 'index.html')
        : path.resolve(__dirname, '..', '..', 'frontend', 'dist', 'index.html');
      void mainWindow.loadFile(indexHtml);
    }
  };

  let failLoadRetries = 0;
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    console.error(`[MainWindow] did-fail-load (${errorCode}): ${errorDescription} url=${validatedURL}`);
    if (failLoadRetries < 2) {
      failLoadRetries += 1;
      setTimeout(() => loadAppContent(), 800);
      return;
    }
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    const recoveryHtml = `<!doctype html><html><body style="font-family:Segoe UI,sans-serif;padding:40px;background:#f8fafc;color:#0f172a">
      <h2>MobileShop ERP could not load the application screen</h2>
      <p>Error ${errorCode}: ${errorDescription}</p>
      <button onclick="location.reload()" style="padding:10px 18px;background:#0f766e;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:600">Retry Launch</button>
    </body></html>`;
    void mainWindow?.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(recoveryHtml)}`);
    mainWindow?.show();
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error(`[MainWindow] render-process-gone: ${details.reason}`);
    if (details.reason !== 'clean-exit') {
      setTimeout(() => loadAppContent(), 500);
    }
  });

  loadAppContent();

  const showMainWindowOnce = () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
    }
  };

  mainWindow.once('ready-to-show', showMainWindowOnce);
  mainWindow.webContents.once('did-finish-load', () => {
    setTimeout(showMainWindowOnce, 1200);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers() {
  ipcMain.handle('app:get-runtime-config', () => ({
    apiBaseUrl: `http://127.0.0.1:${apiPort}/api/v1`,
    apiOrigin: `http://127.0.0.1:${apiPort}`,
    isPackaged: app.isPackaged,
    appVersion: app.getVersion(),
    dbMode: postgresManager?.getConnectionInfo().mode || 'local',
  }));

  ipcMain.handle('window:toggle-fullscreen', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  ipcMain.handle('print:list-printers', async () => {
    if (!mainWindow) return [];
    const printers = await mainWindow.webContents.getPrintersAsync();
    return printers.map((p) => ({ name: p.name, isDefault: p.isDefault }));
  });

  ipcMain.handle(
    'print:pdf-url',
    async (_event, pdfUrl: string, options?: { printerName?: string; paperSize?: string; silent?: boolean }) => {
      const printWin = new BrowserWindow({
        show: false,
        webPreferences: { contextIsolation: true, nodeIntegration: false },
      });

      try {
        await printWin.loadURL(pdfUrl);
        await new Promise((r) => setTimeout(r, 600));
        return await new Promise<{ printed: boolean }>((resolve) => {
          printWin.webContents.print(
            {
              silent: Boolean(options?.silent),
              deviceName: options?.printerName || undefined,
              printBackground: true,
            },
            (success, failureReason) => {
              if (!success) console.error('[Print Error]', failureReason);
              printWin.close();
              resolve({ printed: success });
            }
          );
        });
      } catch (err) {
        printWin.close();
        throw err;
      }
    }
  );

  ipcMain.handle('db:get-config', () => postgresManager?.getConnectionInfo());

  ipcMain.handle('db:get-credentials', () => postgresManager?.getLocalCredentials());

  ipcMain.handle('db:open-psql', async () => {
    const creds = postgresManager?.getLocalCredentials();
    if (!creds || !creds.pgBinDir) {
      return { ok: false, message: 'Bundled PostgreSQL client tools were not found.' };
    }
    const psqlExe = path.join(creds.pgBinDir, process.platform === 'win32' ? 'psql.exe' : 'psql');
    if (!fs.existsSync(psqlExe)) {
      return { ok: false, message: `psql not found at ${psqlExe}` };
    }
    spawn(
      'cmd.exe',
      ['/k', `"${psqlExe}" -h ${creds.host} -p ${creds.port} -U ${creds.username} -d ${creds.database}`],
      {
        detached: true,
        stdio: 'ignore',
        env: { ...process.env, PGPASSWORD: creds.password },
      }
    ).unref();
    return { ok: true };
  });

  ipcMain.handle('db:save-config', (_event, cfg: { mode: 'local' | 'remote'; remoteUrl?: string }) =>
    postgresManager?.saveConnectionConfig(cfg)
  );

  ipcMain.handle('db:select-backup-file', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select PostgreSQL Backup File',
      filters: [{ name: 'PostgreSQL Backup', extensions: ['dump', 'sql', 'bak'] }],
      properties: ['openFile'],
    });
    return res.canceled ? null : res.filePaths[0] || null;
  });

  ipcMain.handle('app:check-updates', async () => {
    try {
      if (!app.isPackaged) {
        return { status: 'dev', message: 'Auto-updates run only in packaged releases.' };
      }
      const result = await autoUpdater.checkForUpdates();
      return {
        status: result ? 'checked' : 'none',
        version: result?.updateInfo?.version,
        message: result?.updateInfo?.version
          ? `Latest version: ${result.updateInfo.version}`
          : 'You are running the latest version.',
      };
    } catch (err: unknown) {
      return {
        status: 'offline',
        message: err instanceof Error ? err.message : 'Update check skipped (offline).',
      };
    }
  });

  ipcMain.handle('auth:create-recovery-file', async () => {
    const userDataDir = app.getPath('userData');
    const dataDir = path.join(userDataDir, 'erp-data');
    fs.mkdirSync(dataDir, { recursive: true });
    const code = `MS-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const expiresAt = Date.now() + 15 * 60 * 1000;
    fs.writeFileSync(
      path.join(dataDir, 'emergency-recovery.json'),
      JSON.stringify({ code, expiresAt }, null, 2),
      'utf-8'
    );
    const txtPath = path.join(userDataDir, 'RECOVERY-CODE.txt');
    fs.writeFileSync(
      txtPath,
      [
        'MobileShop ERP — Emergency Password Recovery Code',
        '==================================================',
        `One-Time Recovery Code : ${code}`,
        `Valid Until            : ${new Date(expiresAt).toLocaleString()}`,
        '',
        'Enter this code in the Forgot Password dialog inside MobileShop ERP.',
        'This file is deleted automatically once used.',
      ].join('\r\n'),
      'utf-8'
    );
    return { txtPath, expiresAt };
  });
}

if (gotLock) app.whenReady().then(async () => {
  try {
    session.defaultSession.setPermissionCheckHandler((_webContents, permission) => permission === 'media');
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      callback(permission === 'media');
    });
    logStartup('App ready; initializing splash screen and IPC handlers.');
    createSplashWindow();
    registerIpcHandlers();

    postgresManager = new PostgresManager();
    logStartup('Ensuring PostgreSQL database is running...');
    const databaseUrl = await postgresManager.ensureDatabaseRunning();
    logStartup('PostgreSQL ready; checking database migrations...');
    await runPrismaMigrations(databaseUrl, postgresManager.getPgBinDir());
    logStartup('Migrations ready; starting backend API server...');
    await startBackendProcess(databaseUrl);
    logStartup(`Backend API healthy on port ${apiPort}; opening main window.`);

    createMainWindow();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    logStartup(`Startup error: ${msg}`);
    console.error('[Startup Error]', err);
    if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
    dialog.showErrorBox(
      'MobileShop ERP Startup Error',
      `Failed to initialize database or backend service:\n\n${msg}`
    );
    app.quit();
  }
});

app.on('before-quit', async () => {
  if (backendProcess && !backendProcess.killed) {
    backendProcess.kill('SIGTERM');
  }
  if (postgresManager) {
    await postgresManager.stopLocalDatabase();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
