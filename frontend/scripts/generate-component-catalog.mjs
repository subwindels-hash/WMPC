#!/usr/bin/env node
/**
 * WMPC — Component Catalog Generator (STEP 211 / STEP 227 artifact).
 *
 * Derives `frontend/src/lib/component-catalog.json` from the component
 * library sources (`packages/wmpc-ui/src/components/*.tsx`):
 *   - component name (export function/const), props interface name
 *   - JSDoc description (first block comment)
 *   - every design-token reference (`--wmpc-…`) used by the component
 * Deterministic (sorted, no timestamps) so `--check` is byte-stable.
 *
 * Usage: node scripts/generate-component-catalog.mjs [--check]
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(__dirname, '..');
const COMPONENTS_DIR = path.join(FRONTEND, '..', 'packages', 'wmpc-ui', 'src', 'components');
const OUT_FILE = path.join(FRONTEND, 'src', 'lib', 'component-catalog.json');

function parseComponent(source) {
  const nameMatch = source.match(/export\s+(?:function|const)\s+([A-Za-z_][A-Za-z0-9_]*)/);
  const name = nameMatch?.[1] ?? null;
  // Description = the JSDoc block immediately preceding the export
  // declaration (prop-level JSDoc inside the interface must not win).
  let description = '';
  if (name) {
    const exportIdx = source.search(new RegExp(`export\\s+(?:function|const)\\s+${name}\\b`));
    if (exportIdx >= 0) {
      const head = source.slice(0, exportIdx);
      const lastOpen = head.lastIndexOf('/**');
      if (lastOpen >= 0) {
        const close = head.indexOf('*/', lastOpen + 3);
        if (close >= 0) {
          description = head
            .slice(lastOpen + 3, close)
            .split('\n')
            .map((l) => l.replace(/^\s*\*\s?/, '').trim())
            .filter(Boolean)
            .join(' ')
            .slice(0, 300);
        }
      }
    }
  }
  const propsMatch = source.match(/export\s+interface\s+([A-Za-z_][A-Za-z0-9_]*Props)\b/);
  const tokens = [...new Set(source.match(/--wmpc-[a-z0-9-]+/g) ?? [])].sort();
  const lines = source.split('\n').length;
  return { description, name, propsInterface: propsMatch?.[1] ?? null, tokens, lines };
}

function build() {
  const files = readdirSync(COMPONENTS_DIR)
    .filter((f) => f.endsWith('.tsx'))
    .sort();
  const components = files
    .map((f) => {
      const src = readFileSync(path.join(COMPONENTS_DIR, f), 'utf8');
      return { file: f, ...parseComponent(src) };
    })
    .filter((c) => c.name !== null)
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    generatedFrom: 'frontend/scripts/generate-component-catalog.mjs',
    package: '@wmpc/ui',
    stats: { components: components.length },
    components,
  };
}

function main() {
  const catalog = build();
  const json = JSON.stringify(catalog, null, 2) + '\n';

  if (process.argv.includes('--check')) {
    if (!existsSync(OUT_FILE)) {
      console.error('❌ CHECK FAILED — frontend/src/lib/component-catalog.json is missing. Run ui:generate.');
      process.exit(1);
    }
    if (readFileSync(OUT_FILE, 'utf8') !== json) {
      console.error('❌ CHECK FAILED — component catalog is out of date. Run ui:generate.');
      process.exit(1);
    }
    console.log(`✅ CHECK PASSED — component catalog in sync (${catalog.stats.components} components).`);
    return;
  }

  mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, json);
  console.log(`✅ Wrote frontend/src/lib/component-catalog.json (${catalog.stats.components} components)`);
  for (const c of catalog.components) {
    console.log(`   ${c.name}  [${c.tokens.length} tokens]  ${c.description.slice(0, 60)}${c.description.length > 60 ? '…' : ''}`);
  }
}

main();
