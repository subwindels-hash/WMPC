-- ============================================================
-- Tenant RLS Backfill Audit — Data Platform / Mesh / Content Intelligence (P2-7)
-- Run BEFORE applying `20260811000007_tenant_rls_data_platform_mesh_content`.
-- Purpose: enumerate rows whose tenant_id is NULL so operators can classify
-- them (default tenant vs manual queue vs orphan holding tenant) prior to
-- RLS enforcement.
-- ============================================================

-- Per-table NULL counts
SELECT 'data_catalogs' AS table_name, COUNT(*) AS null_tenant_rows FROM "data_catalogs" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'data_classifications' AS table_name, COUNT(*) AS null_tenant_rows FROM "data_classifications" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'data_lineages' AS table_name, COUNT(*) AS null_tenant_rows FROM "data_lineages" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'knowledge_graph_nodes' AS table_name, COUNT(*) AS null_tenant_rows FROM "knowledge_graph_nodes" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'knowledge_graph_edges' AS table_name, COUNT(*) AS null_tenant_rows FROM "knowledge_graph_edges" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'knowledge_graph_insights' AS table_name, COUNT(*) AS null_tenant_rows FROM "knowledge_graph_insights" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'digital_twin_assets' AS table_name, COUNT(*) AS null_tenant_rows FROM "digital_twin_assets" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'digital_twin_events' AS table_name, COUNT(*) AS null_tenant_rows FROM "digital_twin_events" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'digital_twin_metrics' AS table_name, COUNT(*) AS null_tenant_rows FROM "digital_twin_metrics" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'digital_twin_simulations' AS table_name, COUNT(*) AS null_tenant_rows FROM "digital_twin_simulations" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'digital_twin_networks' AS table_name, COUNT(*) AS null_tenant_rows FROM "digital_twin_networks" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'data_products' AS table_name, COUNT(*) AS null_tenant_rows FROM "data_products" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'data_contracts' AS table_name, COUNT(*) AS null_tenant_rows FROM "data_contracts" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'enterprise_reports' AS table_name, COUNT(*) AS null_tenant_rows FROM "enterprise_reports" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'revenue_forecasts' AS table_name, COUNT(*) AS null_tenant_rows FROM "revenue_forecasts" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'content_assets' AS table_name, COUNT(*) AS null_tenant_rows FROM "content_assets" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'content_tags' AS table_name, COUNT(*) AS null_tenant_rows FROM "content_tags" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'content_classifications' AS table_name, COUNT(*) AS null_tenant_rows FROM "content_classifications" WHERE "tenant_id" IS NULL;

-- Inheritance probes (recommended backfill joins)
--   data_catalogs: owner string field; platform default tenant per product decision
--   data_classifications: data_catalog_id -> data_catalogs
--   data_lineages: source_id/target_id -> data_catalogs
--   knowledge_graph_nodes: platform-catalog or tenant-scoped entities via entity_id joins
--   knowledge_graph_edges: from_node_id/to_node_id -> knowledge_graph_nodes
--   knowledge_graph_insights: nodes[] references graph; derive tenant from referenced nodes
--   digital_twin_assets: platform ops assets — default tenant per product decision
--   digital_twin_events: asset_id -> digital_twin_assets
--   digital_twin_metrics: asset_id -> digital_twin_assets
--   digital_twin_simulations: asset_id -> digital_twin_assets
--   digital_twin_networks: platform ops networks — default tenant per product decision
--   data_products: owner_id -> users (tenant-scoped) or platform default
--   data_contracts: product_id -> data_products
--   enterprise_reports: created_by -> users; default tenant for platform-wide reports
--   revenue_forecasts: period-rollup; default tenant per product decision
--   content_assets: platform-wide or vendor-scoped; default tenant until services adopt tenant context
--   content_tags: asset_id -> content_assets
--   content_classifications: asset_id -> content_assets

-- Platform-catalog tables (data_catalogs, knowledge_graph_nodes, digital_twin_assets,
-- digital_twin_networks, data_products, enterprise_reports, revenue_forecasts,
-- content_assets) may be assigned to the platform default tenant per product
-- decision; child rows inherit from their parents. Operators should confirm
-- the classification strategy before running bulk updates.
