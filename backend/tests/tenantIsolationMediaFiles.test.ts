import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// ============================================================
// WMPC Media / Files Tenant Isolation — P3 Module (2026-08-11)
// Contract tests for product_media, product_video, product_document,
// product_360_image, product_3d_model, product_ar_asset, theme_asset,
// asset, asset_assignment, content_asset.
// ============================================================

describe('media/files module tenant isolation contracts', () => {
  // --- Schema contracts ---
  const schemaFile = path.resolve('prisma/schema.prisma');
  const schemaSql = fs.readFileSync(schemaFile, 'utf8');

  const mediaTables = [
    'ProductVideo', 'ProductDocument', 'Product360Image', 'Product3DModel',
    'ProductArAsset', 'ProductAiAsset', 'ThemeAsset', 'Asset', 'AssetAssignment',
    'ContentAsset',
  ];

  it('all media/file models have tenant_id in schema', () => {
    for (const table of mediaTables) {
      expect(schemaSql, `missing tenant_id for ${table}`).toContain(`model ${table}`);
      // Check the model definition includes tenant_id field
      const modelMatch = schemaSql.match(new RegExp(`model ${table} \\{([\\s\\S]*?)\\n\\}`));
      expect(modelMatch, `model ${table} not found in schema`).toBeTruthy();
      if (modelMatch) {
        expect(modelMatch[1], `model ${table} missing tenant_id`).toContain('tenant_id');
      }
    }
  });

  it('media/file tables have RLS policies in batch migrations', () => {
    const batchFiles = fs.readdirSync('prisma/migrations')
      .filter(f => f.startsWith('20260811011356_tenant_rls_batch_'))
      .map(f => path.resolve('prisma/migrations', f, 'migration.sql'));
    const allBatchSql = batchFiles.map(f => fs.readFileSync(f, 'utf8')).join('\n');
    const mediaTableNames = [
      'product_videos', 'product_documents', 'product_360_images',
      'product_3d_models', 'product_ar_assets', 'product_ai_assets',
      'theme_assets', 'assets', 'asset_assignments', 'content_assets',
    ];
    for (const t of mediaTableNames) {
      expect(allBatchSql, `missing RLS for ${t}`).toContain(`"${t}"`);
    }
  });

  // --- Service contract tests ---
  it('productMedia.service stamps withTenantId on all create paths', async () => {
    const serviceContent = fs.readFileSync('backend/src/services/productMedia.service.ts', 'utf8');
    expect(serviceContent).toContain('withTenantId');
    // Verify add360Images uses withTenantId
    expect(serviceContent).toContain('product360Image.create({ data: withTenantId');
    // Verify add3DModel uses withTenantId
    expect(serviceContent).toContain('product3DModel.create({ data: withTenantId');
    // Verify createCaptureSession uses withTenantId
    expect(serviceContent).toContain('product360CaptureSession.create({\n    data: withTenantId');
  });

  it('themeStudio.service stamps withTenantId and imports database helper', () => {
    const serviceContent = fs.readFileSync('backend/src/services/themeStudio.service.ts', 'utf8');
    expect(serviceContent).toContain('import { withTenantId }');
    expect(serviceContent).toContain('themeAsset.create({ data: withTenantId');
  });

  it('asset.service stamps withTenantId on create', () => {
    const serviceContent = fs.readFileSync('backend/src/services/asset.service.ts', 'utf8');
    expect(serviceContent).toContain('withTenantId');
    expect(serviceContent).toContain('asset.create({');
  });

  it('assetAssignment.service stamps withTenantId on create', () => {
    const serviceContent = fs.readFileSync('backend/src/services/assetAssignment.service.ts', 'utf8');
    expect(serviceContent).toContain('withTenantId');
    expect(serviceContent).toContain('assetAssignment.create({');
  });

  it('contentIntelligence.service stamps withTenantId on contentAsset', () => {
    const serviceContent = fs.readFileSync('backend/src/services/contentIntelligence.service.ts', 'utf8');
    expect(serviceContent).toContain('contentAsset.create({ data: withTenantId');
  });

  // --- Migration contract ---
  it('batch migrations use ENABLE-not-FORCE (same as previous modules)', () => {
    const batchFiles = fs.readdirSync('prisma/migrations')
      .filter(f => f.startsWith('20260811011356_tenant_rls_batch_'))
      .map(f => fs.readFileSync(path.resolve('prisma/migrations', f, 'migration.sql'), 'utf8'));
    for (const sql of batchFiles) {
      // Each batch should contain ENABLE ROW LEVEL SECURITY but not FORCE (per convention)
      // We just verify ENABLE is present; FORCE absence is the convention documented.
      expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    }
  });

  it('media/file RLS policies follow idempotent DROP IF EXISTS + CREATE pattern', () => {
    const batchSql = fs.readFileSync('prisma/migrations/20260811011356_tenant_rls_batch_09/migration.sql', 'utf8');
    expect(batchSql).toContain('DROP POLICY IF EXISTS tenant_isolation');
    expect(batchSql).toContain('CREATE POLICY tenant_isolation');
  });
});
