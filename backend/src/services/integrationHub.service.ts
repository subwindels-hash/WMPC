import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

// Step 274 — Third-Party Integration Hub
export function integrationHubPlatformContext(): RequestContext {
  return { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'integrationHub.service', requestId: undefined };
}

const CONNECTOR_CATEGORIES = ['payments', 'gift_cards', 'communications', 'shipping', 'travel', 'digital_products', 'identity_verification', 'storage', 'analytics', 'fraud_prevention'] as const;
const connectors = new Map<string, { name: string; category: string; enabled: boolean; config: Record<string, unknown> }>();

export async function registerConnector(input: { code: string; name: string; category: string; config?: Record<string, unknown> }) {
  connectors.set(input.code, { name: input.name, category: input.category, enabled: false, config: input.config ?? {} });
  return { code: input.code, name: input.name, category: input.category };
}
export async function listConnectors(category?: string) {
  const all = [...connectors.entries()].map(([code, c]) => ({ code, ...c }));
  return category ? all.filter((c) => c.category === category) : all;
}
export async function updateConnectorConfig(code: string, config: Record<string, unknown>) {
  const c = connectors.get(code); if (!c) throw createError(404, 'NOT_FOUND', 'Connector not found');
  Object.assign(c.config, config); return c;
}
export async function toggleConnector(code: string, enabled: boolean) {
  const c = connectors.get(code); if (!c) throw createError(404, 'NOT_FOUND', 'Connector not found');
  c.enabled = enabled; return c;
}
export async function testConnector(code: string) {
  const c = connectors.get(code); if (!c) throw createError(404, 'NOT_FOUND', 'Connector not found');
  return { code, status: c.enabled ? 'CONNECTED' : 'DISCONNECTED', testedAt: new Date().toISOString() };
}
export function getCategories() { return CONNECTOR_CATEGORIES; }