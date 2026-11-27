import { readPrismaSchema } from './helpers/prismaSchema.js';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// ============================================================
// WMPC Media / Files Tenant Isolation — P3 Module (2026-08-11)
// Contract tests for product_media, product_video, product_document,
// product_360_image, product_3d_model, product_ar_asset, theme_asset,
// asset, asset_assignment, content_asset.
// Repaired 2026-08-12: __dirname-relative paths (the originals mixed
// backend-cwd and repo-root-cwd paths and could never pass), and the
// RLS assertion checks ALL migrations (content_assets is covered by
// migration 20260811000007_tenant_rls_data_platform_mesh_content, not
// by the numbered batches).
// ============================================================

const backendRoot = path.resolve(__dirname, '..');

function readService(name: string): string {
  return fs.readFileSync(path.join(backendRoot, 'src/services', name), 'utf8').replace(/\r\n?/g, '\n');
}

function allMigrationSql(): string {
  const root = path.join(backendRoot, 'prisma/migrations');
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => path.join(root, e.name, 'migration.sql'))
    .filter((f) => fs.existsSync(f))
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');
}

describe('media/files module tenant isolation contracts', () => {
  const schemaSql = readPrismaSchema();

  const mediaTables = [
    'ProductVideo', 'ProductDocument', 'Product360Image', 'Product3DModel',
    'ProductArAsset', 'ProductAiAsset', 'ThemeAsset', 'Asset', 'AssetAssignment',
    'ContentAsset',
  ];

  it('all media/file models have tenant_id in schema', () => {
    for (const table of mediaTables) {
      expect(schemaSql, `missing tenant_id for ${table}`).toContain(`model ${table}`);
      const modelMatch = schemaSql.match(new RegExp(`model ${table} \\{([\\s\\S]*?)\\n\\}`));
      expect(modelMatch, `model ${table} not found in schema`).toBeTruthy();
      if (modelMatch) {
        expect(modelMatch[1], `model ${table} missing tenant_id`).toContain('tenant_id');
      }
    }
  });

  it('media/file tables have RLS policies across the tenant RLS migrations', () => {
    const allSql = allMigrationSql();
    const mediaTableNames = [
      'product_videos', 'product_documents', 'product_360_images',
      'product_3d_models', 'product_ar_assets', 'product_ai_assets',
      'theme_assets', 'assets', 'asset_assignments', 'content_assets',
    ];
    for (const t of mediaTableNames) {
      expect(allSql, `missing RLS for ${t}`).toContain(`CREATE POLICY tenant_isolation ON "${t}"`);
    }
  });

  it('numbered batch migrations cover the media tables they own', () => {
    const root = path.join(backendRoot, 'prisma/migrations');
    const batchSql = fs.readdirSync(root)
      .filter((f) => /tenant_rls_batch_\d+$/.test(f))
      .map((f) => fs.readFileSync(path.join(root, f, 'migration.sql'), 'utf8'))
      .join('\n');
    // content_assets intentionally covered by 00007 data-platform migration instead
    for (const t of ['product_videos', 'product_documents', 'product_360_images', 'product_3d_models', 'product_ar_assets', 'product_ai_assets', 'theme_assets', 'assets', 'asset_assignments']) {
      expect(batchSql, `missing batch RLS for ${t}`).toContain(`"${t}"`);
    }
  });

  // --- Service contract tests ---
  it('productMedia.service stamps withTenantId on all create paths', () => {
    const serviceContent = readService('productMedia.service.ts');
    expect(serviceContent).toContain('withTenantId');
    // add360Images
    expect(serviceContent).toContain('product360Image.create({ data: withTenantId');
    // add3DModel
    expect(serviceContent).toContain('product3DModel.create({ data: withTenantId');
    // createCaptureSession
    expect(serviceContent).toContain('product360CaptureSession.create({\n    data: withTenantId');
  });

  it('themeStudio.service stamps withTenantId and imports database helper', () => {
    const serviceContent = readService('themeStudio.service.ts');
    expect(serviceContent).toMatch(/import \{[^}]*withTenantId/);
    expect(serviceContent).toContain('themeAsset.create({ data: withTenantId');
  });

  it('asset.service stamps withTenantId on create', () => {
    const serviceContent = readService('asset.service.ts');
    expect(serviceContent).toContain('withTenantId');
    expect(serviceContent).toContain('asset.create({');
  });

  it('assetAssignment.service stamps withTenantId on create', () => {
    const serviceContent = readService('assetAssignment.service.ts');
    expect(serviceContent).toContain('withTenantId');
    expect(serviceContent).toContain('assetAssignment.create({');
  });

  it('contentIntelligence.service stamps withTenantId on contentAsset', () => {
    const serviceContent = readService('contentIntelligence.service.ts');
    expect(serviceContent).toContain('contentAsset.create({ data: withTenantId');
  });

  // --- Migration contract ---
  it('batch migrations use ENABLE-not-FORCE (same as previous modules)', () => {
    const root = path.join(backendRoot, 'prisma/migrations');
    const batchFiles = fs.readdirSync(root)
      .filter((f) => /tenant_rls_batch_\d+$/.test(f))
      .map((f) => fs.readFileSync(path.join(root, f, 'migration.sql'), 'utf8'));
    for (const sql of batchFiles) {
      expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
      // header prose may mention FORCE — assert no FORCE *statement* exists
      expect(sql).not.toMatch(/ALTER TABLE "[^"]+" FORCE ROW LEVEL SECURITY/);
    }
  });

  it('media/file RLS policies follow idempotent DROP IF EXISTS + CREATE pattern', () => {
    const batchSql = fs.readFileSync(
      path.join(backendRoot, 'prisma/migrations/20260811011356_tenant_rls_batch_09/migration.sql'),
      'utf8',
    );
    expect(batchSql).toContain('DROP POLICY IF EXISTS tenant_isolation');
    expect(batchSql).toContain('CREATE POLICY tenant_isolation');
  });
});
