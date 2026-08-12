// ============================================================
// WMPC — Local Prisma Client Generator (sandbox/offline fallback)
// Uses the pure-JS WASM schema parser (@prisma/internals) instead
// of the native schema-engine binary, so the client can be
// generated in environments where binaries.prisma.sh is
// unreachable (e.g. CI sandboxes with allowlisted egress).
// Usage: node scripts/generate-client.mjs
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';

// ------------------------------------------------------------
// Offline engine-download shim.
// `@prisma/internals@5.20` bundles `@prisma/fetch-engine@5.20`,
// whose `download()` has NO `skipDownload` support and will
// unconditionally hit binaries.prisma.sh — unreachable in
// sandboxes/CI with allowlisted egress. Generation never needs
// the native engines (getDMMF/getConfig are WASM; the client
// generator is pure JS), so we no-op the download and let the
// callers treat "no binary paths" as "no native engine".
// ------------------------------------------------------------
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  const mod = originalLoad.apply(this, arguments);
  if (request === '@prisma/fetch-engine' && mod && typeof mod.download === 'function') {
    // Exports are non-configurable getters (ESM interop) — shadow them with a
    // Proxy `get` trap instead of redefining.
    // Callers index the result as `result[engineType][binaryTarget]`, so the
    // no-op must return that shape with `undefined` paths (== "no engine").
    const noopDownload = async (params = {}) => {
      const out = {};
      const targets = params.binaryTargets?.length ? params.binaryTargets : ['native'];
      for (const key of Object.keys(params.binaries ?? {})) {
        out[key] = Object.fromEntries(targets.map((t) => [typeof t === 'string' ? t : t.value, undefined]));
      }
      return out;
    };
    return new Proxy(mod, {
      get(target, prop) {
        if (prop === 'download' || prop === 'downloadZip') return noopDownload;
        if (prop === 'getDownloadUrl') return async () => undefined;
        return Reflect.get(target, prop);
      },
    });
  }
  return mod;
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const schemaPath = path.join(root, 'prisma', 'schema.prisma');

const pkg = (await import('@prisma/internals')).default;

const { getDMMF, getGenerators, getConfig } = pkg;

const schema = fs.readFileSync(schemaPath, 'utf8');

console.log('📐 Parsing schema via WASM parser…');
const dmmf = await getDMMF({ datamodel: schema });
console.log(`   → ${dmmf.datamodel.models.length} models, ${dmmf.datamodel.enums.length} enums — schema valid ✅`);

const config = await getConfig({ datamodel: schema, ignoreEnvVarErrors: true });

const generators = await getGenerators({
  schemaPath,
  schema,
  dmmf,
  generatorPaths: { prismaClient: path.join(root, 'node_modules', '@prisma', 'client', 'generator-build', 'index.js') },
  cliVersion: '5.20.0',
  version: '5.20.0',
  dataProxy: false,
  noEngine: true,
  // Never download the native schema/query engines: generation is fully
  // WASM-based (getDMMF/getConfig), and the client is used either with the
  // driverAdapters preview feature (pure-JS pg adapter — no native engine
  // required at runtime) or in offline unit-test mode where no query
  // executes. CI/sandbox egress may block binaries.prisma.sh.
  skipDownload: true,
  // @ts-ignore — getGenerators accepts extra fields
  ignoreEnvVarErrors: true,
});

for (const generator of generators) {
  console.log(`⚙️  Running generator: ${generator.manifest?.prettyName ?? generator.options.generator.provider}`);
  await generator.generate();
  await generator.stop();
}

console.log('✅ Prisma client generated into node_modules/.prisma/client');
