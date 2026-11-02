import { readPrismaSchema } from './helpers/prismaSchema.js';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const backendRoot = path.resolve(__dirname, '..');

describe('webhooks/integrations module tenant isolation contracts', () => {
  const schemaSql = readPrismaSchema();
  const devContent = fs.readFileSync(path.join(backendRoot, 'src/services/developerPlatform.service.ts'), 'utf8');
  const integrationContent = fs.readFileSync(path.join(backendRoot, 'src/services/integrationMarketplace.service.ts'), 'utf8');

  it('webhook/integration models have tenant_id', () => {
    expect(schemaSql).toContain('model WebhookEndpoint');
    expect(schemaSql).toContain('model WebhookGateway');
    expect(schemaSql).toContain('model IntegrationConnector');
    expect(schemaSql).toContain('model ConnectorInstallation');
    expect(schemaSql).toContain('model IntegrationDesigner');
    expect(schemaSql).toContain('model WebhookInboundEvent');
    for (const model of ['WebhookEndpoint', 'WebhookGateway', 'IntegrationConnector', 'ConnectorInstallation', 'IntegrationDesigner', 'WebhookInboundEvent']) {
      const body = schemaSql.split(`model ${model} {`)[1]?.split('\n}')[0] ?? '';
      expect(body, `${model} must carry tenant_id`).toContain('tenant_id');
    }
  });

  it('batch migrations cover webhook/integration tables by their real @@map names', () => {
    const migrationsDir = path.join(backendRoot, 'prisma/migrations');
    const batchSql = fs.readdirSync(migrationsDir)
      .filter(f => /^20260811011356_tenant_rls_batch_\d+$/.test(f))
      .map(f => fs.readFileSync(path.join(migrationsDir, f, 'migration.sql'), 'utf8'))
      .join('\n');
    expect(batchSql).toContain('"webhook_endpoints"');
    expect(batchSql).toContain('"connector_installations"');
    expect(batchSql).toContain('"integration_connectors"');
  });

  it('batch_remaining (repaired) covers webhook_inbound_events by its real @@map name', () => {
    const sql = fs.readFileSync(
      path.join(backendRoot, 'prisma/migrations/20260811050000_tenant_rls_batch_remaining/migration.sql'),
      'utf8',
    );
    expect(sql).toContain('ALTER TABLE "webhook_inbound_events" ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('CREATE POLICY tenant_isolation ON "webhook_inbound_events"');
  });

  it('developerPlatform stamps withTenantId', () => {
    expect(devContent).toContain('withTenantId');
  });

  it('integrationMarketplace stamps withTenantId', () => {
    expect(integrationContent).toContain('withTenantId');
  });

  it('webhook inbound event writers stamp withTenantId', () => {
    const engine = fs.readFileSync(path.join(backendRoot, 'src/services/paymentIntentEngine.service.ts'), 'utf8');
    const windels = fs.readFileSync(path.join(backendRoot, 'src/services/windels/windels.events.service.ts'), 'utf8');
    expect(engine).toMatch(/webhookInboundEvent\.create\(\{\s*data:\s*withTenantId\(/);
    expect(windels).toMatch(/webhookInboundEvent\.create\(\{[\s\S]*?withTenantId\(/);
  });
});
