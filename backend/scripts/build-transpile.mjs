/** Memory-bounded production emit for constrained CI. Full typecheck remains a separate gate. */
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = resolve(root, 'src');
const distDir = resolve(root, 'dist');
function walk(dir, keep) { return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(resolve(dir,e.name), keep) : keep(e.name) ? [resolve(dir,e.name)] : []); }
const entryPoints = walk(srcDir, name => name.endsWith('.ts') && !name.endsWith('.d.ts'));
await build({ entryPoints, outdir: distDir, outbase: srcDir, platform: 'node', format: 'esm', target: 'node22', sourcemap: true, bundle: false, logLevel: 'info' });
// esbuild does not copy non-TS assets, but the emitted ESM still imports
// them by relative path (e.g. src/data/*.json catalogues), so `node
// dist/index.js` failed with ERR_MODULE_NOT_FOUND where the `tsc` emit —
// which copies imported JSON — booted fine. Mirror every non-TS asset
// under src/ into dist/ at the same relative path.
const assets = walk(srcDir, name => !name.endsWith('.ts'));
for (const asset of assets) {
  const target = resolve(distDir, relative(srcDir, asset));
  mkdirSync(dirname(target), { recursive: true });
  cpSync(asset, target);
}
// Node ESM requires an import attribute to load JSON (`ERR_IMPORT_ATTRIBUTE_
// MISSING`); the sources omit it because tsx — and the CJS `tsc` emit the
// Docker image ships — accept a bare JSON import. This transpile emits ESM,
// so annotate the JSON imports it just wrote. Scoped to emitted `dist/`
// files only; sources and the test suite are untouched.
let annotated = 0;
for (const file of walk(distDir, name => name.endsWith('.js'))) {
  const original = readFileSync(file, 'utf8');
  const patched = original
    .replace(/^import([^;\n]*from\s*["'][^"']+\.json["'])\s*;/gm, 'import$1 with { type: \'json\' };')
    .replace(/^import(\s*["'][^"']+\.json["'])\s*;/gm, 'import$1 with { type: \'json\' };');
  if (patched !== original) {
    writeFileSync(file, patched);
    annotated += 1;
  }
}
console.log(`Transpiled ${entryPoints.length} TypeScript files, copied ${assets.length} asset(s), annotated JSON imports in ${annotated} file(s). Run typecheck separately before release.`);
