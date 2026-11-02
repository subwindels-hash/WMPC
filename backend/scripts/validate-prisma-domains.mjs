#!/usr/bin/env node
/**
 * WMPC — Multi-File Domain Prisma Schema Validator (Session 2).
 *
 * Verifies:
 *   1. `backend/prisma/schema.prisma` holds ONLY generator + datasource blocks
 *      (zero model/enum definitions — preventing monolith regression).
 *   2. Domain files live in `backend/prisma/domains/NN_<domain>.prisma`.
 *   3. `@prisma/internals` `loadSchemaContext` + `getDMMF` + `getConfig` load
 *      the full directory cleanly with zero duplicate models/enums.
 *   4. `getMigrateConfigDir` resolves to `backend/prisma`, preserving all
 *      existing migration history under `backend/prisma/migrations/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { getPrismaDir, getPrismaDomainsDir, listPrismaSchemaFiles, loadPrismaSchemaEntries } from './prisma-schema-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const { loadSchemaContext, getDMMF, getConfig, getMigrateConfigDir } = require('@prisma/internals');

const prismaDir = getPrismaDir(backendDir);
const domainsDir = getPrismaDomainsDir(backendDir);
const baseSchemaPath = path.join(prismaDir, 'schema.prisma');

const failures = [];

if (!fs.existsSync(baseSchemaPath)) {
  failures.push('Missing backend/prisma/schema.prisma base configuration file.');
} else {
  const baseText = fs.readFileSync(baseSchemaPath, 'utf8');
  if (/^\s*(model|enum)\s+\w+/m.test(baseText)) {
    failures.push('backend/prisma/schema.prisma must contain only generator/datasource configuration; move models and enums into backend/prisma/domains/*.prisma.');
  }
  if (!/^\s*generator\s+client\s*\{/m.test(baseText) || !/^\s*datasource\s+db\s*\{/m.test(baseText)) {
    failures.push('backend/prisma/schema.prisma must declare both `generator client` and `datasource db`.');
  }
}

if (!fs.existsSync(domainsDir) || !fs.statSync(domainsDir).isDirectory()) {
  failures.push('Missing backend/prisma/domains directory.');
} else {
  const domainFiles = fs.readdirSync(domainsDir).filter((f) => f.endsWith('.prisma')).sort();
  if (domainFiles.length < 10) {
    failures.push(`Expected domain-organized schema files in backend/prisma/domains/, found ${domainFiles.length}.`);
  }
  for (const f of domainFiles) {
    if (!/^\d{2}_[a-z0-9_]+\.prisma$/.test(f)) {
      failures.push(`Domain schema file "${f}" must follow NN_<domain_name>.prisma naming.`);
    }
    const content = fs.readFileSync(path.join(domainsDir, f), 'utf8');
    if (/^\s*(generator|datasource)\s+\w+/m.test(content)) {
      failures.push(`Domain schema file "${f}" must not redeclare generator or datasource blocks.`);
    }
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(backendDir, 'package.json'), 'utf8'));
if (pkg?.prisma?.schema !== 'prisma') {
  failures.push(`backend/package.json prisma.schema must be "prisma" (found ${JSON.stringify(pkg?.prisma?.schema)}).`);
}

const ctx = await loadSchemaContext({ cwd: backendDir, schemaPathFromConfig: prismaDir, ignoreEnvVarErrors: true });
const entries = loadPrismaSchemaEntries(backendDir);
const dmmf = await getDMMF({ datamodel: entries });
const cfg = await getConfig({ datamodel: entries, ignoreEnvVarErrors: true });
const migrateDir = path.resolve(getMigrateConfigDir(cfg));

if (migrateDir !== path.resolve(prismaDir)) {
  failures.push(`Migration config directory resolved to "${migrateDir}" instead of "${path.resolve(prismaDir)}".`);
}

if (ctx.schemaFiles.length !== listPrismaSchemaFiles(backendDir).length) {
  failures.push(`Prisma loadSchemaContext loaded ${ctx.schemaFiles.length} files, expected ${listPrismaSchemaFiles(backendDir).length}.`);
}

if (failures.length > 0) {
  console.error('❌ Prisma domain schema validation failed:');
  for (const f of failures) console.error(`   • ${f}`);
  process.exit(1);
}

console.log(
  `✅ Prisma domain schema valid — ${ctx.schemaFiles.length} files (1 base + ${ctx.schemaFiles.length - 1} domain modules) · ${dmmf.datamodel.models.length} models · ${dmmf.datamodel.enums.length} enums · migrations dir preserved (${path.relative(backendDir, path.join(migrateDir, 'migrations'))})`,
);
