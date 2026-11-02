// ============================================================
// WMPC — Local Prisma Client Generator (sandbox/offline fallback)
// Uses the pure-JS WASM schema parser (@prisma/internals) instead
// of the native schema-engine binary, so the client can be
// generated in environments where binaries.prisma.sh is
// unreachable (e.g. CI sandboxes with allowlisted egress).
// Usage: node scripts/generate-client.mjs
//
// Prisma 6 notes (upgraded 2026-08-14 from 5.20):
//   * `getGenerators` still exists, but `generatorPaths`/`providerAliases`
//     were replaced by a `registry` map of { type: 'rpc', generatorPath }.
//   * It now loads the schema itself via `loadSchemaContext(schemaPath)` and
//     computes the DMMF internally, so passing `schema`/`dmmf` is pointless.
//   * `noEngine: true` is what makes the generated client use the embedded
//     WASM query compiler (runtime/query_compiler_bg.postgresql.*) instead of
//     a downloaded native libquery_engine binary. On 5.20 that same flag
//     forced a `prisma://` URL; on 6.x with driverAdapters it is the
//     supported no-binary path.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// ------------------------------------------------------------
// Offline engine-download shim.
// `@prisma/fetch-engine` will unconditionally hit binaries.prisma.sh, which
// is unreachable in sandboxes/CI with allowlisted egress. Generation never
// needs the native engines (getDMMF/getConfig are WASM; the client generator
// is pure JS), so we no-op the download and let callers treat "no binary
// paths" as "no native engine".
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

import { getPrismaDir, loadPrismaSchemaEntries } from './prisma-schema-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const schemaPath = getPrismaDir(root);

// CommonJS require: on Prisma 6 the ESM namespace of @prisma/internals only
// exposes `default`, so a named ESM import of getGenerators silently yields
// undefined. Requiring gives the full 122-export surface.
const require = createRequire(import.meta.url);
const { getGenerators } = require('@prisma/internals');

const clientVersion = require('@prisma/client/package.json').version;
const schemaEntries = loadPrismaSchemaEntries(root);

console.log(`📐 Loading ${schemaEntries.length} Prisma schema files via single-pass WASM generator…`);

const generators = await getGenerators({
  schemaPath,
  // Prisma 6 registry API (replaces generatorPaths/providerAliases).
  registry: {
    'prisma-client-js': {
      type: 'rpc',
      generatorPath: path.join(root, 'node_modules', '@prisma', 'client', 'generator-build', 'index.js'),
      // Without this Prisma execs the file directly (/bin/sh -> "Permission
      // denied", since it has no +x bit and no shebang). isNode runs it as
      // `node <path>`, which is what a JS generator entry point needs.
      isNode: true,
    },
  },
  version: clientVersion,
  cliVersion: clientVersion,
  // Emit a client that uses the embedded WASM query compiler rather than a
  // downloaded native engine binary.
  noEngine: false,
  skipDownload: true,
  ignoreEnvVarErrors: true,
});

for (const generator of generators) {
  const dm = generator.options?.dmmf?.datamodel;
  if (dm) {
    console.log(`   → ${dm.models.length} models, ${dm.enums.length} enums — schema valid ✅`);
  }
  console.log(`⚙️  Running generator: ${generator.manifest?.prettyName ?? generator.options.generator.provider}`);
  await generator.generate();
  await generator.stop();
}

console.log('✅ Prisma client generated into node_modules/.prisma/client');
