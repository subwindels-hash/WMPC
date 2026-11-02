/**
 * Offline Prisma client generation.
 *
 * The sandbox cannot reach binaries.prisma.sh, so the CLI's native schema
 * engine cannot be downloaded. The schema itself is still validated and
 * DMMF'd with the bundled WASM engine, then handed straight to the
 * prisma-client-js generator over its JSON-RPC protocol.
 *
 * Run with: node gen-offline.cjs
 */
const path = require('path');
const fs = require('fs');
const internals = require('@prisma/internals');
const { JsonRpcGenerator } = require('@prisma/internals/dist/Generator.js');

(async () => {
  const root = path.join(__dirname, '..');
  const schemaPath = path.join(root, 'prisma/schema.prisma');
  const domainsDir = path.join(root, 'prisma/domains');
  const entries = [[schemaPath, fs.readFileSync(schemaPath, 'utf8')]];
  if (fs.existsSync(domainsDir)) {
    for (const f of fs.readdirSync(domainsDir).filter((x) => x.endsWith('.prisma')).sort()) {
      const p = path.join(domainsDir, f);
      entries.push([p, fs.readFileSync(p, 'utf8')]);
    }
  }
  const datamodel = entries.map(([, c]) => c).join('\n\n');
  const dmmf = await internals.getDMMF({ datamodel: entries });
  const outputPath = path.join(root, 'node_modules/.prisma/client');

  // Mirror the generator block: `engineType = "client"` selects the WASM query
  // compiler instead of a downloadable native engine.
  const engineType = /engineType\s*=\s*"([^"]+)"/.exec(datamodel)?.[1] ?? 'library';
  const outputMatch = /output\s*=\s*"([^"]+)"/.exec(datamodel)?.[1];
  if (engineType !== 'client') {
    console.warn(`[prisma] engineType="${engineType}" needs a native engine; generating anyway`);
  }

  const generatorConfig = {
    name: 'client',
    provider: { fromEnvVar: null, value: 'prisma-client-js' },
    output: { value: outputPath, fromEnvVar: null },
    config: { engineType },
    binaryTargets: [],
    previewFeatures: [],
    sourceFilePath: schemaPath,
  };

  const generator = new JsonRpcGenerator(
    require.resolve('@prisma/client/generator-build/index.js'),
    generatorConfig,
    true,
  );
  await generator.init();
  generator.setOptions({
    datamodel,
    datasources: [{ name: 'db', provider: 'postgresql', activeProvider: 'postgresql', url: { fromEnvVar: 'DATABASE_URL', value: null }, sourceFilePath: schemaPath }],
    generator: generatorConfig,
    dmmf,
    otherGenerators: [],
    schemaPath,
    version: require(path.join(root, 'node_modules/@prisma/engines/package.json')).version,
    postinstall: false,
    noEngine: false,
    allowNoModels: true,
    envPaths: { rootEnvPath: null, schemaEnvPath: null },
    typedSql: false,
    binaryPaths: {},
  });
  await generator.generate();
  generator.stop();
  console.log('Generated Prisma client offline →', outputPath);
  process.exit(0);
})().catch((error) => {
  console.error('offline generate failed:', error?.stack ?? error);
  process.exit(1);
});
