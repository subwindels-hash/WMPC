/** Memory-bounded production emit for constrained CI. Full typecheck remains a separate gate. */
import { build } from 'esbuild';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
function walk(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(resolve(dir,e.name)) : e.name.endsWith('.ts') && !e.name.endsWith('.d.ts') ? [resolve(dir,e.name)] : []); }
const entryPoints = walk(resolve(root,'src'));
await build({ entryPoints, outdir: resolve(root,'dist'), outbase: resolve(root,'src'), platform: 'node', format: 'esm', target: 'node22', sourcemap: true, bundle: false, logLevel: 'info' });
console.log(`Transpiled ${entryPoints.length} TypeScript files. Run typecheck separately before release.`);
