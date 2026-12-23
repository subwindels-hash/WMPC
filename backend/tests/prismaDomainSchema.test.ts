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
    expect(files.length).toBe(22); // 1 base + 21 domain files (20th automotive, 21st mobility parts, 2026-12-23)
    for (const domainFile of files.slice(1)) {
      expect(path.basename(domainFile)).toMatch(/^\d{2}_[a-z0-9_]+\.prisma$/);
      const text = fs.readFileSync(domainFile, 'utf8');
      expect(text).not.toMatch(/^\s*(generator|datasource)\s+\w+/m);
    }
  });

  it('preserves all 926 models, 129 enums, relations, and prisma/migrations resolution via Prisma 6 loadSchemaContext', async () => {
    const ctx = await loadSchemaContext({
      cwd: backendRoot,
      schemaPathFromConfig: path.join(backendRoot, 'prisma'),
      ignoreEnvVarErrors: true,
    });
    expect(ctx.schemaFiles.length).toBe(22);

    const entries = loadPrismaSchemaEntries(backendRoot);
    const dmmf = await getDMMF({ datamodel: entries });
    const cfg = await getConfig({ datamodel: entries, ignoreEnvVarErrors: true });

    // 882 -> 883 (2026-11-27): Post-purchase & push notifications adds PushSubscription.
    // 883 -> 904: 21 tenant-bound models across the licensing migrations.
    // 904 -> 906 (2026-12-18): secure payout account changes add
    // VendorPayoutAccount and PayoutAccountChangeVerification.
    // 910 -> 926 models / 119 -> 129 enums (2026-12-23): Government
    // Services Slice 3 payment lifecycle (4 models / 2 enums).
    // 906 -> 910 models / 115 -> 119 enums (2026-12-22): Government
    // Services & Payments Slice 1 catalogue (FF-2026-12-22-government-services).
    expect(dmmf.datamodel.models.length).toBe(926);
    expect(dmmf.datamodel.enums.length).toBe(129);
    expect(path.resolve(getMigrateConfigDir(cfg))).toBe(path.resolve(backendRoot, 'prisma'));

    const combined = readPrismaSchema(backendRoot);
    expect((combined.match(/^model\s+\w+/gm) ?? []).length).toBe(926);
    expect((combined.match(/^enum\s+\w+/gm) ?? []).length).toBe(129);
  });
});
