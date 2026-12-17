const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const desktopDir = path.resolve(__dirname, '..');
const rootDir = path.resolve(desktopDir, '..', '..');
const backendSrc = path.join(rootDir, 'apps', 'backend');
const bundleBackend = path.join(desktopDir, 'bundle', 'backend');
const rootModules = path.join(rootDir, 'node_modules');

console.log('[prepare-bundle] Staging lean production backend bundle...');

if (fs.existsSync(bundleBackend)) {
  fs.rmSync(bundleBackend, { recursive: true, force: true });
}
fs.mkdirSync(bundleBackend, { recursive: true });

fs.cpSync(path.join(backendSrc, 'dist'), path.join(bundleBackend, 'dist'), { recursive: true });
fs.cpSync(path.join(backendSrc, 'prisma'), path.join(bundleBackend, 'prisma'), { recursive: true });
fs.copyFileSync(path.join(backendSrc, 'package.json'), path.join(bundleBackend, 'package.json'));

const backendPkg = JSON.parse(fs.readFileSync(path.join(backendSrc, 'package.json'), 'utf-8'));

// Collect transitive production dependencies + prisma CLI (needed for migrate deploy)
const queue = [
  ...Object.keys(backendPkg.dependencies || {}),
  'prisma',
  '@prisma/engines',
];
const visited = new Set();
const targetModules = path.join(bundleBackend, 'node_modules');
fs.mkdirSync(targetModules, { recursive: true });

function findPackageDir(pkgName, fromDir) {
  let curr = fromDir;
  while (curr && curr.length >= rootDir.length) {
    const candidate = path.join(curr, 'node_modules', pkgName);
    if (fs.existsSync(path.join(candidate, 'package.json'))) {
      return candidate;
    }
    const parent = path.dirname(curr);
    if (parent === curr) break;
    curr = parent;
  }
  const rootCandidate = path.join(rootModules, pkgName);
  if (fs.existsSync(path.join(rootCandidate, 'package.json'))) return rootCandidate;
  return null;
}

function enqueueNestedDependencies(dir) {
  const pkgPath = path.join(dir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      for (const dep of Object.keys(pkg.dependencies || {})) queue.push(dep);
      for (const dep of Object.keys(pkg.optionalDependencies || {})) queue.push(dep);
    } catch {
      // ignore invalid package.json
    }
  }
  const nestedNm = path.join(dir, 'node_modules');
  if (!fs.existsSync(nestedNm)) return;
  for (const entry of fs.readdirSync(nestedNm)) {
    const full = path.join(nestedNm, entry);
    if (!fs.statSync(full).isDirectory()) continue;
    if (entry.startsWith('@')) {
      for (const sub of fs.readdirSync(full)) {
        const subFull = path.join(full, sub);
        if (fs.statSync(subFull).isDirectory()) enqueueNestedDependencies(subFull);
      }
    } else {
      enqueueNestedDependencies(full);
    }
  }
}

while (queue.length > 0) {
  const pkgName = queue.shift();
  if (!pkgName || visited.has(pkgName)) continue;
  visited.add(pkgName);

  if (pkgName === '@mobileshop/shared') {
    const sharedSrc = path.join(rootDir, 'packages', 'shared');
    const sharedDst = path.join(targetModules, '@mobileshop', 'shared');
    fs.mkdirSync(sharedDst, { recursive: true });
    fs.cpSync(path.join(sharedSrc, 'dist'), path.join(sharedDst, 'dist'), { recursive: true });
    fs.copyFileSync(path.join(sharedSrc, 'package.json'), path.join(sharedDst, 'package.json'));
    const sharedPkg = JSON.parse(fs.readFileSync(path.join(sharedSrc, 'package.json'), 'utf-8'));
    for (const dep of Object.keys(sharedPkg.dependencies || {})) {
      queue.push(dep);
    }
    continue;
  }

  const pkgDir = findPackageDir(pkgName, backendSrc);
  if (!pkgDir) continue;

  const dstDir = path.join(targetModules, pkgName);
  fs.mkdirSync(path.dirname(dstDir), { recursive: true });
  fs.cpSync(pkgDir, dstDir, {
    recursive: true,
    dereference: true,
    filter: (src) => {
      const base = path.basename(src);
      if (base === 'test' || base === 'tests' || base === '__tests__' || base === 'docs') return false;
      if (src.endsWith('.map') || (src.endsWith('.ts') && !src.endsWith('.d.ts'))) return false;
      return true;
    },
  });

  enqueueNestedDependencies(pkgDir);
}

// Copy generated .prisma client artifacts
const dotPrismaSrc = path.join(rootModules, '.prisma');
if (fs.existsSync(dotPrismaSrc)) {
  fs.cpSync(dotPrismaSrc, path.join(targetModules, '.prisma'), { recursive: true, dereference: true });
}

// Verify bundled pgsql exists
const pgsqlBin = path.join(desktopDir, 'resources', 'pgsql', 'bin', 'postgres.exe');
if (!fs.existsSync(pgsqlBin)) {
  console.error('[prepare-bundle] ERROR: Portable PostgreSQL not found at', pgsqlBin);
  process.exit(1);
}

// Verify the staged backend bundle can require all runtime modules cleanly in isolation!
console.log('[prepare-bundle] Verifying isolated require("./dist/app.js")...');
execFileSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(bundleBackend, 'dist', 'app.js'))})`], {
  cwd: bundleBackend,
  stdio: 'inherit',
});

console.log(`[prepare-bundle] Staged & verified ${visited.size} production packages cleanly.`);
