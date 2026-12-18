import { app, safeStorage } from 'electron';
import { spawn, spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import net from 'net';
import path from 'path';

function runPgDetachedSafe(exe: string, args: string[], env?: NodeJS.ProcessEnv): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, {
      env: env || process.env,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 0));
  });
}

export interface StoredDesktopConfig {
  dbMode: 'local' | 'remote';
  remoteDatabaseUrl?: string;
  localDbUser: string;
  localDbPasswordEnc?: string;
  localDbPasswordPlain?: string;
  localDbName: string;
  localPgPort: number;
  jwtSecretEnc?: string;
  jwtSecretPlain?: string;
}

export function findFreePort(startPort: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => {
      resolve(findFreePort(startPort + 1));
    });
    server.listen(startPort, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : startPort;
      server.close(() => resolve(port));
    });
  });
}

export class PostgresManager {
  private readonly userDataDir: string;
  private readonly pgDataDir: string;
  private readonly pgLogPath: string;
  private readonly configPath: string;
  private readonly pgBinDir: string;
  private config: StoredDesktopConfig;
  private isLocalStarted = false;

  constructor(options?: { userDataDir?: string; pgBinDir?: string }) {
    this.userDataDir = options?.userDataDir || app.getPath('userData');
    this.pgDataDir = path.join(this.userDataDir, 'pgdata');
    this.pgLogPath = path.join(this.userDataDir, 'postgres.log');
    this.configPath = path.join(this.userDataDir, 'mobileshop-security.json');
    this.pgBinDir = options?.pgBinDir || this.resolveBundledPgBinDir();
    this.config = this.loadOrCreateConfig();
  }

  private resolveBundledPgBinDir(): string {
    const candidates = [
      path.join(process.resourcesPath || '', 'pgsql', 'bin'),
      path.resolve(__dirname, '..', 'resources', 'pgsql', 'bin'),
      path.resolve(process.cwd(), 'apps', 'desktop', 'resources', 'pgsql', 'bin'),
    ];
    for (const dir of candidates) {
      if (dir && fs.existsSync(path.join(dir, process.platform === 'win32' ? 'postgres.exe' : 'postgres'))) {
        return dir;
      }
    }
    return '';
  }

  private encryptSecret(plain: string): { enc?: string; plain?: string } {
    try {
      if (safeStorage?.isEncryptionAvailable?.()) {
        return { enc: safeStorage.encryptString(plain).toString('base64') };
      }
    } catch {
      // Fallback when safeStorage is unavailable
    }
    return { plain };
  }

  private decryptSecret(enc?: string, plain?: string): string {
    if (enc) {
      try {
        if (safeStorage?.isEncryptionAvailable?.()) {
          return safeStorage.decryptString(Buffer.from(enc, 'base64'));
        }
      } catch {
        // ignore
      }
    }
    return plain || '';
  }

  private loadOrCreateConfig(): StoredDesktopConfig {
    fs.mkdirSync(this.userDataDir, { recursive: true });
    if (fs.existsSync(this.configPath)) {
      try {
        return JSON.parse(fs.readFileSync(this.configPath, 'utf-8')) as StoredDesktopConfig;
      } catch {
        // recreate below if corrupted
      }
    }

    const dbPass = crypto.randomBytes(18).toString('hex');
    const jwtSecret = crypto.randomBytes(32).toString('hex');
    const passObj = this.encryptSecret(dbPass);
    const jwtObj = this.encryptSecret(jwtSecret);

    const cfg: StoredDesktopConfig = {
      dbMode: 'local',
      localDbUser: 'mobileshop',
      localDbPasswordEnc: passObj.enc,
      localDbPasswordPlain: passObj.plain,
      localDbName: 'mobileshop_erp',
      localPgPort: 5433,
      jwtSecretEnc: jwtObj.enc,
      jwtSecretPlain: jwtObj.plain,
    };

    fs.writeFileSync(this.configPath, JSON.stringify(cfg, null, 2), 'utf-8');
    return cfg;
  }

  public getJwtSecret(): string {
    return this.decryptSecret(this.config.jwtSecretEnc, this.config.jwtSecretPlain);
  }

  public getLocalDbPassword(): string {
    return this.decryptSecret(this.config.localDbPasswordEnc, this.config.localDbPasswordPlain);
  }

  public getPgBinDir(): string {
    return this.pgBinDir;
  }

  public getLocalCredentials() {
    const port = this.config.localPgPort || 5433;
    const password = this.getLocalDbPassword();
    return {
      host: '127.0.0.1',
      port,
      database: this.config.localDbName,
      username: this.config.localDbUser,
      password,
      dataDir: this.pgDataDir,
      pgBinDir: this.pgBinDir,
      connectionUri: `postgresql://${encodeURIComponent(this.config.localDbUser)}:${encodeURIComponent(password)}@127.0.0.1:${port}/${this.config.localDbName}`,
    };
  }

  public getConnectionInfo() {
    return {
      mode: this.config.dbMode,
      remoteUrl: this.config.remoteDatabaseUrl || '',
      pgStatus: this.isLocalStarted ? 'running' : this.config.dbMode === 'remote' ? 'remote' : 'stopped',
      pgPort: this.config.localPgPort,
    };
  }

  public saveConnectionConfig(input: { mode: 'local' | 'remote'; remoteUrl?: string }) {
    this.config.dbMode = input.mode;
    if (input.mode === 'remote' && input.remoteUrl) {
      this.config.remoteDatabaseUrl = input.remoteUrl.trim();
    }
    fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf-8');
    return { ok: true, requiresRestart: true };
  }

  private pgExe(name: string): string {
    const exe = process.platform === 'win32' ? `${name}.exe` : name;
    return this.pgBinDir ? path.join(this.pgBinDir, exe) : exe;
  }

  public async ensureDatabaseRunning(): Promise<string> {
    if (this.config.dbMode === 'remote' && this.config.remoteDatabaseUrl) {
      return this.config.remoteDatabaseUrl;
    }

    if (!this.pgBinDir) {
      throw new Error('Bundled PostgreSQL binaries were not found. Cannot start local database.');
    }

    const password = this.getLocalDbPassword();
    const pgConfPath = path.join(this.pgDataDir, 'postgresql.conf');
    const pidFile = path.join(this.pgDataDir, 'postmaster.pid');

    // Check if PostgreSQL for this data dir is already running (e.g., after crash/restart)
    let statusCheck = fs.existsSync(pidFile)
      ? spawnSync(this.pgExe('pg_ctl'), ['-D', this.pgDataDir, 'status'], {
          encoding: 'utf-8',
          windowsHide: true,
        })
      : { status: 3 };

    let port = this.config.localPgPort || 5433;
    if (statusCheck.status === 0 && fs.existsSync(pidFile)) {
      const pidLines = fs.readFileSync(pidFile, 'utf-8').split(/\r?\n/);
      const activePort = Number((pidLines[3] || '').trim());
      if (Number.isFinite(activePort) && activePort > 0) {
        port = activePort;
      }
      this.config.localPgPort = port;
      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf-8');
      this.isLocalStarted = true;
    } else {
      if (fs.existsSync(pidFile)) {
        try {
          fs.unlinkSync(pidFile);
        } catch {
          // ignore
        }
      }

      port = await findFreePort(this.config.localPgPort || 5433);
      this.config.localPgPort = port;
      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf-8');

      if (!fs.existsSync(pgConfPath)) {
        fs.mkdirSync(this.pgDataDir, { recursive: true });
        const pwFile = path.join(this.userDataDir, `.pgpw-${Date.now()}`);
        fs.writeFileSync(pwFile, `${password}\n`, 'utf-8');

        try {
          const initCode = await runPgDetachedSafe(this.pgExe('initdb'), [
            '-D',
            this.pgDataDir,
            '-U',
            this.config.localDbUser,
            `--pwfile=${pwFile}`,
            '-E',
            'UTF8',
            '--locale=C',
            '-A',
            'scram-sha-256',
          ]);
          if (initCode !== 0) {
            throw new Error(`initdb exited with code ${initCode}`);
          }
        } finally {
          if (fs.existsSync(pwFile)) fs.unlinkSync(pwFile);
        }

        fs.appendFileSync(
          pgConfPath,
          `\nlisten_addresses = '127.0.0.1'\nport = ${port}\nmax_connections = 50\n`
        );
      }

      const startCode = await runPgDetachedSafe(this.pgExe('pg_ctl'), [
        '-D',
        this.pgDataDir,
        '-l',
        this.pgLogPath,
        '-o',
        `-p ${port}`,
        '-w',
        'start',
      ]);
      if (startCode !== 0) {
        throw new Error(`pg_ctl start exited with code ${startCode}`);
      }
      this.isLocalStarted = true;
    }

    // Ensure application database exists
    const checkDb = spawnSync(
      this.pgExe('psql'),
      [
        '-h',
        '127.0.0.1',
        '-p',
        String(port),
        '-U',
        this.config.localDbUser,
        '-d',
        'postgres',
        '-tAc',
        `SELECT 1 FROM pg_database WHERE datname='${this.config.localDbName}'`,
      ],
      {
        env: { ...process.env, PGPASSWORD: password },
        encoding: 'utf-8',
        windowsHide: true,
        timeout: 15000,
      }
    );

    if (checkDb.status !== 0) {
      throw new Error(
        `psql connection check failed on port ${port} (code ${checkDb.status}): ${(checkDb.stderr || '').trim()}`
      );
    }

    if (checkDb.stdout?.trim() !== '1') {
      const createCode = await runPgDetachedSafe(
        this.pgExe('psql'),
        [
          '-h',
          '127.0.0.1',
          '-p',
          String(port),
          '-U',
          this.config.localDbUser,
          '-d',
          'postgres',
          '-c',
          `CREATE DATABASE "${this.config.localDbName}"`,
        ],
        { ...process.env, PGPASSWORD: password }
      );
      if (createCode !== 0) {
        throw new Error(`psql CREATE DATABASE exited with code ${createCode}`);
      }
    }

    return `postgresql://${encodeURIComponent(this.config.localDbUser)}:${encodeURIComponent(password)}@127.0.0.1:${port}/${this.config.localDbName}?schema=public`;
  }

  public async stopLocalDatabase(): Promise<void> {
    if (!this.isLocalStarted || !this.pgBinDir) return;
    try {
      await runPgDetachedSafe(this.pgExe('pg_ctl'), ['-D', this.pgDataDir, '-m', 'fast', '-w', 'stop']);
      this.isLocalStarted = false;
    } catch (err) {
      console.error('[PostgresManager] Stop failed:', err);
    }
  }
}
