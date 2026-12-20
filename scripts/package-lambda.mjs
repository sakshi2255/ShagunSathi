import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const backendDir = path.join(repoRoot, 'backend');
const distDir = path.join(backendDir, 'dist');
const stageDir = path.join(backendDir, '.lambda-dist');

const FORBIDDEN_PATHS = [
  'localServer.js',
  'scripts',
  'src',
  'tests',
  '.data',
  'tsconfig.json',
  '.env',
  '.samignore',
  '.npmignore',
];

async function copyFiltered(src, dest) {
  const entries = await fs.readdir(src, { withFileTypes: true });
  await fs.mkdir(dest, { recursive: true });

  for (const entry of entries) {
    const relFromDist = path.relative(distDir, path.join(src, entry.name)).replace(/\\/g, '/');
    // Strictly exclude dev-only scripts, local HTTP server, and source maps
    if (relFromDist === 'localServer.js' || relFromDist === 'scripts' || relFromDist.startsWith('scripts/')) {
      continue;
    }
    if (entry.name.endsWith('.map') || entry.name.endsWith('.ts') || entry.name.startsWith('.env')) {
      continue;
    }

    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyFiltered(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function listAllFiles(dir, base = dir) {
  const out = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await listAllFiles(full, base)));
    } else {
      out.push(path.relative(base, full).replace(/\\/g, '/'));
    }
  }
  return out;
}

async function main() {
  // Verify dist exists
  await fs.access(path.join(distDir, 'handlers', 'api.js'));
  await fs.access(path.join(distDir, 'handlers', 'expiry.js'));

  // Clean staging dir completely
  await fs.rm(stageDir, { recursive: true, force: true });
  await fs.mkdir(stageDir, { recursive: true });

  // Copy ONLY compiled JS runtime files (no maps, no localServer, no scripts)
  await copyFiltered(distDir, stageDir);

  // Copy package.json (preserving "type": "module" & prod deps only, stripping devScripts/devDeps)
  const rawPkg = JSON.parse(await fs.readFile(path.join(backendDir, 'package.json'), 'utf-8'));
  const prodPkg = {
    name: rawPkg.name,
    version: rawPkg.version,
    private: true,
    type: rawPkg.type,
    engines: rawPkg.engines,
    dependencies: rawPkg.dependencies,
  };
  await fs.writeFile(path.join(stageDir, 'package.json'), JSON.stringify(prodPkg, null, 2) + '\n', 'utf-8');

  // Copy lockfile so SAM NodejsNpmBuilder performs deterministic npm ci / prod install
  await fs.copyFile(path.join(backendDir, 'package-lock.json'), path.join(stageDir, 'package-lock.json'));

  // Audit staged contents strictly
  const files = (await listAllFiles(stageDir)).sort();
  const violations = files.filter(
    (f) =>
      f.endsWith('.map') ||
      f.endsWith('.ts') ||
      f.includes('.env') ||
      f.includes('db.json') ||
      FORBIDDEN_PATHS.some((bad) => f === bad || f.startsWith(`${bad}/`)),
  );

  if (violations.length > 0) {
    throw new Error(`Forbidden files detected in Lambda staging dir: ${violations.join(', ')}`);
  }

  console.log(`Staged ${files.length} clean files into backend/.lambda-dist/:`);
  for (const f of files) {
    console.log(`  - ${f}`);
  }
}

main().catch((err) => {
  console.error('Lambda staging failed:', err);
  process.exit(1);
});
