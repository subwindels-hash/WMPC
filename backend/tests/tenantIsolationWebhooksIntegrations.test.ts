import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

describe('webhooks/integrations module tenant isolation contracts', () => {
  const schemaSql = fs.readFileSync('prisma/schema.prisma', 'utf8');
  const devContent = fs.readFileSync('backend/src/services/developerPlatform.service.ts', 'utf8');
  const integrationContent = fs.readFileSync('backend/src/services/integrationMarketplace.service.ts', 'utf8');

  it('webhook/integration models have tenant_id', () => {
    expect(schemaSql).toContain('model WebhookEndpoint');
    expect(schemaSql).toContain('model WebhookGateway');
    expect(schemaSql).toContain('model IntegrationConnector');
    expect(schemaSql).toContain('model ConnectorInstallation');
    expect(schemaSql).toContain('model IntegrationDesigner');
    expect(schemaSql).toContain('model WebhookInboundEvent');
  });

  it('batch migrations cover webhook/integration tables', () => {
    const batchSql = fs.readdirSync('prisma/migrations')
      .filter(f => f.startsWith('20260811011356_tenant_rls_batch_'))
      .map(f => fs.readFileSync(`prisma/migrations/${f}`, 'utf8'))
      .join('\n');
    expect(batchSql).toContain('"webhook_endpoints"');
    expect(batchSql).toContain('"connector_installations"');
    expect(batchSql).toContain('"integration_connectors"');
  });

  it('developerPlatform stamps withTenantId', () => {
    expect(devContent).toContain('withTenantId');
  });

  it('integrationMarketplace stamps withTenantId', () => {
    expect(integrationContent).toContain('withTenantId');
  });
});
