import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { listPrismaSchemaFiles, loadPrismaSchemaEntries, readPrismaSchema } from './helpers/prismaSchema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const { loadSchemaContext, getDMMF, getConfig, getMigrateConfigDir } = require('@prisma/internals');

describe('Session 2 — Multi-File Domain Prisma Architecture', () => {
  it('keeps base schema.prisma lean (generator + datasource only) and organizes models into domain files', () => {
    const baseText = fs.readFileSync(path.join(backendRoot, 'prisma', 'schema.prisma'), 'utf8');
    expect(baseText).toMatch(/^\s*generator\s+client\s*\{/m);
    expect(baseText).toMatch(/^\s*datasource\s+db\s*\{/m);
    expect(baseText).not.toMatch(/^\s*(model|enum)\s+\w+/m);

    const files = listPrismaSchemaFiles(backendRoot);
    expect(files.length).toBe(19); // 1 base + 18 domain files
    for (const domainFile of files.slice(1)) {
      expect(path.basename(domainFile)).toMatch(/^\d{2}_[a-z0-9_]+\.prisma$/);
      const text = fs.readFileSync(domainFile, 'utf8');
      expect(text).not.toMatch(/^\s*(generator|datasource)\s+\w+/m);
    }
  });

  it('preserves all 906 models, 115 enums, relations, and prisma/migrations resolution via Prisma 6 loadSchemaContext', async () => {
    const ctx = await loadSchemaContext({
      cwd: backendRoot,
      schemaPathFromConfig: path.join(backendRoot, 'prisma'),
      ignoreEnvVarErrors: true,
    });
    expect(ctx.schemaFiles.length).toBe(19);

    const entries = loadPrismaSchemaEntries(backendRoot);
    const dmmf = await getDMMF({ datamodel: entries });
    const cfg = await getConfig({ datamodel: entries, ignoreEnvVarErrors: true });

    // 882 -> 883 (2026-11-27): Post-purchase & push notifications adds PushSubscription.
    // 883 -> 904: 21 tenant-bound models across the licensing migrations.
    // 904 -> 906: PayoutAccountChangeVerification + PayoutDestinationChange from
    // the secure-payout / identity-security wave (5c5b215 / PR #222).
    expect(dmmf.datamodel.models.length).toBe(906);
    expect(dmmf.datamodel.enums.length).toBe(115);
    expect(path.resolve(getMigrateConfigDir(cfg))).toBe(path.resolve(backendRoot, 'prisma'));

    const combined = readPrismaSchema(backendRoot);
    expect((combined.match(/^model\s+\w+/gm) ?? []).length).toBe(906);
    expect((combined.match(/^enum\s+\w+/gm) ?? []).length).toBe(115);
  });
});
