#!/usr/bin/env python3
"""
Script to generate RLS migrations for all models with tenant_id.
This script creates individual migration files for each model that needs RLS.
"""

import os
import re
from datetime import datetime

SCHEMA_FILE = '/home/user/SHOP/backend/prisma/schema.prisma'
MIGRATIONS_DIR = '/home/user/SHOP/backend/prisma/migrations'

# Models that already have RLS (from existing migrations)
EXISTING_RLS_MODELS = {
    # Foundation (29 models from 20260811000000_tenant_rls_foundation)
    "Tenant", "TenantBilling", "TenantSubscription", "TenantUsage",
    "AuditLog", "PlatformSetting", "PlatformFeature", "PlatformFeatureState", "PlatformFeatureAudit",
    "FeatureFlag", "FeatureRollout", "KillSwitch",
    "PaymentTransaction", "ProviderAccount", "GeoBillingRule", "RoutingDecision", "ReconciliationRecord", "ReconciliationCase",
    "PaymentDispute", "WebhookInboundEvent", "CurrencyRule", "BankTransferInstruction",
    "SettlementScheduleConfig", "SettlementHold", "MerchantSettlement", "ExternalChargeback",
    "FinancialDomainEvent",
    # P0 Core Commerce (10 models from 20260811000001)
    "User", "VendorProfile", "Product", "Order", "OrderItem", "Wallet", "WalletLedger", "EscrowLedger", "DigitalAsset", "ProductMedia",
    # P0 Communication (6 models from 20260811000002)
    "Conversation", "ConversationParticipant", "ChatMessage", "ChatAttachment", "Notification", "NotificationInbox",
    # P1 Analytics/BI (4 models from 20260811000003)
    "AnalyticsEvent", "BiReport", "ApiAnalytics", "ProductAnalytics",
    # P1 Affiliate/Commission (6 models from 20260811000004)
    "AffiliateProgram", "AffiliateLink", "AffiliateReferral", "AffiliatePayout", "CommissionRule", "CommissionRecord",
    # P1 Subscription/Gift Card/Payments (18 models from 20260811000005)
    "SubscriptionPlan", "UserSubscription", "SubscriptionInvoice",
    "GiftCardTemplate", "GiftCardBatch", "GiftCard", "GiftCardLifecycleEvent", "GiftCardListing",
    "GiftCardDistribution", "GiftCardRedemption", "CorporateGiftCardProgram", "GiftCardSecurityCheck",
    "AiGiftCardRecommendation", "GiftCardAnalytics", "GiftCardProvider", "ExternalGiftCardOrder", "GiftCardMerchantOnboarding",
    # P2 Customer Care/AI Workforce (17 models from 20260811000006)
    "AiAgent", "AiAgentTask", "AiAgentSession", "AiAgentMemory", "AiAgentDepartment", "AiAgentTool",
    "AiAgentPromptVersion", "AiAgentPermission", "AiAgentMetric", "AiAgentProfile",
    "SupportTicket", "ConversationReport", "InvestigationCase", "CustomerCareConversation",
    "EscalationCase", "CustomerCareAnalytics", "AgentSupervisionEvent",
    # P2 Data Platform/Mesh/Content Intelligence (18 models from 20260811000007)
    "DataCatalog", "DataClassification", "DataLineage", "KnowledgeGraphNode", "KnowledgeGraphEdge",
    "KnowledgeGraphInsight", "DigitalTwinAsset", "DigitalTwinEvent", "DigitalTwinMetric",
    "DigitalTwinSimulation", "DigitalTwinNetwork", "DataProduct", "DataContract",
    "EnterpriseReport", "RevenueForecast", "ContentAsset", "ContentTag", "ContentClassification",
    # P2 Workflow/Search Intelligence/Governance (17 models from 20260811000008)
    "Workflow", "WorkflowRun", "WorkflowVersion", "WorkflowAuditLog",
    "SearchHistory", "SearchIndex", "SearchSynonym", "SearchSuggestion", "SearchAnalytics",
    "GovernancePolicy", "ComplianceChecklist", "PolicyVersion", "PolicyApproval",
    "PolicyEnforcement", "GovernanceBody", "ComplianceDashboard", "AuditLog",
}

# Models that should NOT have RLS (system/global models)
SYSTEM_MODELS = {
    "Tenant", "TenantBilling", "TenantSubscription", "TenantUsage",
    "Role", "Permission", "Country", "State", "City",
    "Currency", "CurrencyRule", "FxRate",
    "PlatformSetting", "PlatformFeature", "PlatformFeatureState", "PlatformFeatureAudit",
    "FeatureFlag", "FeatureRollout",
    "SecretEntry", "EncryptionKey", "CertificateEntry", "RotationPolicy",
}

RLS_MIGRATION_TEMPLATE = """-- ============================================================
-- WMPC Additive Migration — Tenant RLS for {table_name_upper}
-- Session: P3 - Completing unfinished modules ONE BY ONE
--
-- FOLLOWS: baseline regeneration (tenant_id column added to
-- {table_name} table in the Prisma schema and regenerated into
-- 000000000000_baseline) THEN this additive migration applies RLS
-- infrastructure to the {table_name} table WITHOUT further baseline change.
--
-- Tables covered (1): {table_name}
--
-- Depends on helpers app_current_tenant_id() / app_is_super_admin()
-- and role wmpc_runtime created by 20260811000000_tenant_rls_foundation.
--
-- Pattern (identical to the foundation migration):
--   USING:  tenant_id = GUC OR legacy NULL rows visible only when no
--           tenant context OR super-admin bypass.
--   WITH CHECK: inserts/updates must set tenant_id = GUC unless super-admin.
--
-- Idempotent & reversible (rollback = drop policies, disable RLS).
-- ============================================================

-- Runtime role + default privileges are already established by the
-- foundation migration; re-assert grants idempotently for safety.
GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;

-- ---------- {table_name} ----------
ALTER TABLE "{table_name}" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "{table_name}";
CREATE POLICY tenant_isolation ON "{table_name}" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
"""


def get_table_name(model_name, model_content):
    """Return Prisma's real database table name; never guess pluralization."""
    mapped = re.search(r'@@map\("([^"]+)"\)', model_content)
    return mapped.group(1) if mapped else model_name


def parse_schema(filepath):
    """Return (model_name, database_table_name) for tenant-attributed models."""
    with open(filepath, 'r') as f:
        content = f.read()

    model_pattern = r'^model\s+(\w+)\s*\{(.*?)^}\s*$'
    model_matches = re.findall(model_pattern, content, re.MULTILINE | re.DOTALL)

    models_with_tenant = []
    for model_name, model_content in model_matches:
        if 'tenant_id' in model_content and '@map("tenant_id")' in model_content:
            models_with_tenant.append((model_name, get_table_name(model_name, model_content)))

    return models_with_tenant


def existing_explicit_rls_tables():
    """Read actual pre-batch migrations instead of relying on a stale model list."""
    tables = set()
    migrations = os.path.join(MIGRATIONS_DIR, '*', 'migration.sql')
    import glob
    for path in glob.glob(migrations):
        if '_tenant_rls_batch_' in path:
            continue
        with open(path, 'r') as f:
            sql = f.read()
        tables.update(re.findall(r'ALTER TABLE(?: IF EXISTS)? "([^"]+)" (?:ENABLE|FORCE) ROW LEVEL SECURITY', sql))
    return tables


def generate_migrations():
    """Generate RLS migration files for all models with tenant_id."""
    print("Parsing schema...")
    models = parse_schema(SCHEMA_FILE)
    print(f"Found {len(models)} models with tenant_id")

    # Filter by real table coverage in explicit migrations. Hard-coded model
    # lists drifted and previously produced 26 batches targeting nonexistent
    # names such as `nigerianserviceorders` instead of @@map's
    # `nigerian_service_orders`.
    existing_tables = existing_explicit_rls_tables()
    models_needing_rls = [
        (model_name, table_name)
        for model_name, table_name in models
        if model_name not in SYSTEM_MODELS and table_name not in existing_tables
    ]
    print(f"Models needing RLS migrations: {len(models_needing_rls)}")
    
    # Group models into batches of 20 per migration (to avoid too many files)
    batch_size = 20
    batches = [models_needing_rls[i:i + batch_size] for i in range(0, len(models_needing_rls), batch_size)]
    
    print(f"Will create {len(batches)} batch migration files")
    
    # Create migrations directory if it doesn't exist
    os.makedirs(MIGRATIONS_DIR, exist_ok=True)
    
    # Start from migration number 9 (after the 8 existing tenant_rls migrations)
    migration_number = 9
    
    for batch in batches:
        # Generate timestamp
        timestamp = datetime.now().strftime('%Y%m%d%H%M%S')
        
        # Create migration directory
        migration_name = f"{timestamp}_tenant_rls_batch_{migration_number:02d}"
        migration_dir = os.path.join(MIGRATIONS_DIR, migration_name)
        os.makedirs(migration_dir, exist_ok=True)
        
        # Generate migration SQL
        migration_sql = f"""-- ============================================================
-- WMPC Additive Migration — Tenant RLS Batch {migration_number:02d}
-- Session: P3 - Completing unfinished modules in batches
--
-- This migration applies RLS to {len(batch)} tables that have tenant_id
-- but don't yet have RLS policies.
--
-- Depends on helpers app_current_tenant_id() / app_is_super_admin()
-- and role wmpc_runtime created by 20260811000000_tenant_rls_foundation.
--
-- Idempotent & reversible (rollback = drop policies, disable RLS).
-- ============================================================

-- Runtime role + default privileges are already established by the
-- foundation migration; re-assert grants idempotently for safety.
GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;

"""
        
        for _model_name, table_name in batch:
            migration_sql += f"-- ---------- {table_name} ----------\n"
            migration_sql += f'ALTER TABLE "{table_name}" ENABLE ROW LEVEL SECURITY;\n'
            migration_sql += "-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),\n"
            migration_sql += "-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.\n"
            migration_sql += "-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the\n"
            migration_sql += "-- target table below as the owning service is migrated to tenant-scoped transactions.\n"
            migration_sql += f'DROP POLICY IF EXISTS tenant_isolation ON "{table_name}";\n'
            migration_sql += f'CREATE POLICY tenant_isolation ON "{table_name}" FOR ALL TO wmpc_runtime\n'
            migration_sql += "  USING (\n"
            migration_sql += '    "tenant_id"::TEXT = NULLIF(current_setting(\'app.tenant_id\', true), \'\')\n'
            migration_sql += "    OR (\"tenant_id\" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)\n"
            migration_sql += "    OR app_is_super_admin()\n"
            migration_sql += "  )\n"
            migration_sql += "  WITH CHECK (\n"
            migration_sql += '    "tenant_id"::TEXT = NULLIF(current_setting(\'app.tenant_id\', true), \'\')\n'
            migration_sql += "    OR app_is_super_admin()\n"
            migration_sql += "  );\n\n"
        
        # Write migration file
        migration_file = os.path.join(migration_dir, 'migration.sql')
        with open(migration_file, 'w') as f:
            f.write(migration_sql)
        
        # Create migration_lock.toml
        lock_file = os.path.join(migration_dir, 'migration_lock.toml')
        with open(lock_file, 'w') as f:
            f.write(f'name = "{migration_name}"\n')
        
        print(f"Created migration {migration_name} for {len(batch)} tables")
        migration_number += 1
    
    print("\nAll RLS migrations generated successfully!")
    print(f"Total batches: {len(batches)}")
    print(f"Total tables covered: {len(models_needing_rls)}")


if __name__ == '__main__':
    generate_migrations()
