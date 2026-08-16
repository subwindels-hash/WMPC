#!/usr/bin/env node
/**
 * WMPC — SBOM Generator (STEP 209 / STEP 231 artifact).
 *
 * Emits docs/sbom/wmpc-sbom.json — a CycloneDX 1.5 software bill of materials
 * DERIVED from the three committed package-lock.json files (backend, frontend,
 * mobile). Every component is a real installed dependency; nothing is
 * invented. Deterministic output (serialNumber hashed from content, no
 * timestamp) so `--check` is byte-stable.
 *
 * Usage: node scripts/generate-sbom.mjs [--check]
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..');
const BACKEND = path.resolve(__dirname, '..');
const OUT_DIR = path.join(BACKEND, 'docs', 'sbom');
const OUT_JSON = path.join(OUT_DIR, 'wmpc-sbom.json');
const OUT_MD = path.join(OUT_DIR, 'README.md');

const WORKSPACES = [
  { name: 'wmpc-backend', lock: path.join(BACKEND, 'package-lock.json') },
  { name: 'wmpc-frontend', lock: path.join(REPO, 'frontend', 'package-lock.json') },
  { name: 'wmpc-mobile', lock: path.join(REPO, 'mobile', 'package-lock.json') },
  { name: 'wmpc-ui', lock: path.join(REPO, 'packages', 'wmpc-ui', 'package-lock.json') },
];

function npmPurl(name, version) {
  const encoded = name.startsWith('@') ? `%40${name.slice(1)}` : name;
  return `pkg:npm/${encoded}@${version}`;
}

function parseLock(lockPath) {
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const components = [];
  const packages = lock.packages ?? {};
  for (const [key, meta] of Object.entries(packages)) {
    if (key === '') continue; // root package
    const name = meta.name ?? key.replace(/^node_modules\//, '').split('/node_modules/').pop();
    if (!name || !meta.version) continue;
    components.push({
      type: 'library',
      name,
      version: meta.version,
      purl: npmPurl(name, meta.version),
      ...(meta.license ? { licenses: [{ license: meta.license }] } : {}),
    });
  }
  return { lockfileVersion: lock.lockfileVersion, components };
}

const workspaces = WORKSPACES.map((w) => ({ ...w, ...parseLock(w.lock) }));
const allComponents = workspaces.flatMap((w) => w.components.map((c) => ({ ...c, group: w.name })));
allComponents.sort((a, b) => `${a.group}/${a.name}`.localeCompare(`${b.group}/${b.name}`));

const hash = createHash('sha256').update(JSON.stringify(allComponents)).digest('hex').slice(0, 12);
const bom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.5',
  version: 1,
  serialNumber: `urn:uuid:${hash}`,
  metadata: {
    component: { type: 'application', name: 'wmpc', version: '36.x', description: 'WINDELS MarketPlace Community — multi-vendor commerce platform' },
    tools: [{ vendor: 'WMPC', name: 'generate-sbom.mjs', version: '1.0' }],
  },
  components: allComponents,
};

const readme = `# WMPC Software Bill of Materials

Derived by \`node scripts/generate-sbom.mjs\` from the committed
\`package-lock.json\` files (backend/frontend/mobile) — CycloneDX 1.5,
deterministic (content-hashed serial, no timestamps). Verify currency:
\`node scripts/generate-sbom.mjs --check\`.

| Workspace | Components |
|---|---|
${workspaces.map((w) => `| ${w.name} | ${w.components.length} |`).join('\n')}

Total components: **${allComponents.length}**.
`;

const artifacts = {
  [OUT_JSON]: JSON.stringify(bom, null, 2) + '\n',
  [OUT_MD]: readme,
};

if (process.argv.includes('--check')) {
  let stale = false;
  for (const [file, content] of Object.entries(artifacts)) {
    if (!existsSync(file) || readFileSync(file, 'utf8') !== content) {
      console.error(`STALE: ${path.relative(BACKEND, file)} — run node scripts/generate-sbom.mjs`);
      stale = true;
    }
  }
  if (stale) process.exit(1);
  console.log(`✅ SBOM current: ${allComponents.length} components across ${workspaces.length} workspaces.`);
  process.exit(0);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const [file, content] of Object.entries(artifacts)) writeFileSync(file, content);
console.log(`✅ Wrote docs/sbom/ (${allComponents.length} components across ${workspaces.length} workspaces)`);
