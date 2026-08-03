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
import { fileURLToPath } from 'node:url';
import pkg from '@prisma/internals';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const schemaPath = path.join(root, 'prisma', 'schema.prisma');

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
  // @ts-ignore — getGenerators accepts extra fields
  ignoreEnvVarErrors: true,
});

for (const generator of generators) {
  console.log(`⚙️  Running generator: ${generator.manifest?.prettyName ?? generator.options.generator.provider}`);
  await generator.generate();
  await generator.stop();
}

console.log('✅ Prisma client generated into node_modules/.prisma/client');
