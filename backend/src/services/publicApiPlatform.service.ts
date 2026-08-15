import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 271 — WMPC Public API Platform (Part XXI)
// External developer API platform with OAuth, scopes, rate limits,
// usage tracking, and versioned API surface.
// Extends existing apiKey & apiGateway services.
// ============================================================

export function publicApiPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'publicApiPlatform.service',
    requestId: undefined,
  };
}

// ---- API Scope Registry ----

export const API_SCOPES = {
  'products:read': { label: 'Read products', description: 'View product catalog and details' },
  'products:write': { label: 'Write products', description: 'Create, update, delete products' },
  'orders:read': { label: 'Read orders', description: 'View order details and status' },
  'orders:write': { label: 'Write orders', description: 'Create and manage orders' },
  'customers:read': { label: 'Read customers', description: 'View customer profiles' },
  'customers:write': { label: 'Write customers', description: 'Update customer profiles' },
  'vendors:read': { label: 'Read vendors', description: 'View vendor information' },
  'payments:read': { label: 'Read payments', description: 'View payment transactions' },
  'payments:write': { label: 'Write payments', description: 'Process payments and refunds' },
  'gift_cards:read': { label: 'Read gift cards', description: 'View gift card details and balance' },
  'gift_cards:write': { label: 'Write gift cards', description: 'Issue and manage gift cards' },
  'promotions:read': { label: 'Read promotions', description: 'View active promotions' },
  'subscriptions:read': { label: 'Read subscriptions', description: 'View subscription plans and status' },
  'subscriptions:write': { label: 'Write subscriptions', description: 'Create and manage subscriptions' },
  'loyalty:read': { label: 'Read loyalty', description: 'View loyalty points and rewards' },
  'webhooks:manage': { label: 'Manage webhooks', description: 'Configure webhook subscriptions' },
} as const;

export type ApiScope = keyof typeof API_SCOPES;

export function getAllScopes() {
  return Object.entries(API_SCOPES).map(([scope, info]) => ({ scope, ...info }));
}

// ---- OAuth Authorization ----

export interface OAuthAuthorizationRequest {
  clientId: string;
  redirectUri: string;
  scopes: ApiScope[];
  state?: string;
}

export interface OAuthTokenResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken?: string;
  scope: string;
}

export async function createOAuthAuthorization(
  userId: number,
  input: OAuthAuthorizationRequest
): Promise<OAuthTokenResponse> {
  return withTenantContext(getServiceContext('publicApiPlatform.service'), async (dbtx) => {
    // Find the application by client_id
    const app = await dbtx.apiKey.findFirst({
      where: { key: input.clientId },
    });
    if (!app) throw createError(404, 'APP_NOT_FOUND', 'Application not found');

    // Generate tokens
    const accessToken = `wmpc_api_${crypto.randomBytes(32).toString('hex')}`;
    const refreshToken = `wmpc_ref_${crypto.randomBytes(32).toString('hex')}`;
    const expiresIn = 3600; // 1 hour

    // Store the token
    await dbtx.apiKey.create({
      data: {
        user_id: userId,
        key: accessToken,
        description: `OAuth access token for app ${app.id}`,
        is_active: true,
        expires_at: new Date(Date.now() + expiresIn * 1000),
      } as any,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn,
      refreshToken,
      scope: input.scopes.join(' '),
    };
  });
}

// ---- API Key Management with Scopes ----

export async function createApiKeyWithScopes(input: {
  userId: number;
  name: string;
  scopes: ApiScope[];
  rateLimit?: number;
  expiresAt?: Date;
}) {
  return withTenantContext(getServiceContext('publicApiPlatform.service'), async (dbtx) => {
    const key = `wmpc_key_${crypto.randomBytes(24).toString('hex')}`;
    const prefix = key.slice(0, 12);

    return dbtx.apiKey.create({
      data: {
        user_id: input.userId,
        key,
        description: input.name,
        is_active: true,
        expires_at: input.expiresAt ?? null,
        metadata: {
          scopes: input.scopes,
          rateLimit: input.rateLimit ?? 60,
          prefix,
          version: 'v1',
        } as any,
      } as any,
    });
  });
}

// ---- API Usage Tracking ----

export async function trackApiUsage(input: {
  apiKeyId: number;
  endpoint: string;
  method: string;
  statusCode: number;
  durationMs: number;
  ipAddress?: string;
}) {
  return withTenantContext(getServiceContext('publicApiPlatform.service'), async (dbtx) => {
    // Record via existing analytics system
    await dbtx.analyticsEvent.create({
      data: {
        event_type: 'API_CALL' as any,
        metadata: {
          api_key_id: input.apiKeyId,
          endpoint: input.endpoint,
          method: input.method,
          status_code: input.statusCode,
          duration_ms: input.durationMs,
          ip: input.ipAddress,
        } as any,
        created_at: new Date(),
      } as any,
    });
  });
}

// ---- Rate Limit Checking ----

export async function checkRateLimit(apiKeyId: number): Promise<{
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}> {
  return withTenantContext(publicApiPlatformContext(), async (dbtx) => {
    const key = await dbtx.apiKey.findUnique({ where: { id: apiKeyId } });
    if (!key) throw createError(404, 'KEY_NOT_FOUND', 'API key not found');

    const rateLimit = ((key as any).metadata as any)?.rateLimit ?? 60;
    const windowStart = new Date(Date.now() - 60000); // 1 minute window

    const recentCalls = await dbtx.analyticsEvent.count({
      where: {
        event_type: 'API_CALL' as any,
        metadata: { path: ['api_key_id'], equals: apiKeyId } as any,
        created_at: { gte: windowStart },
      },
    });

    const remaining = Math.max(0, rateLimit - recentCalls);
    const resetAt = new Date(windowStart.getTime() + 60000);

    return {
      allowed: remaining > 0,
      remaining,
      resetAt,
    };
  });
}

// ---- API Version Management ----

export const API_VERSIONS = ['v1', 'v2'] as const;
export type ApiVersion = typeof API_VERSIONS[number];

export async function getApiVersions() {
  return API_VERSIONS.map((v) => ({
    version: v,
    basePath: `/api/${v}`,
    status: v === 'v1' ? 'CURRENT' : 'BETA',
    releasedAt: v === 'v1' ? '2026-01-01' : '2026-09-01',
    deprecationDate: v === 'v1' ? '2027-01-01' : null,
  }));
}

// ---- Public API Documentation Endpoint ----

export const API_ENDPOINTS = [
  { path: '/products', methods: ['GET'], scopes: ['products:read'], description: 'List products' },
  { path: '/products/:id', methods: ['GET'], scopes: ['products:read'], description: 'Get product details' },
  { path: '/products', methods: ['POST'], scopes: ['products:write'], description: 'Create product' },
  { path: '/products/:id', methods: ['PUT', 'PATCH'], scopes: ['products:write'], description: 'Update product' },
  { path: '/products/:id', methods: ['DELETE'], scopes: ['products:write'], description: 'Delete product' },
  { path: '/orders', methods: ['GET'], scopes: ['orders:read'], description: 'List orders' },
  { path: '/orders/:id', methods: ['GET'], scopes: ['orders:read'], description: 'Get order details' },
  { path: '/orders', methods: ['POST'], scopes: ['orders:write'], description: 'Create order' },
  { path: '/customers/me', methods: ['GET'], scopes: ['customers:read'], description: 'Get current customer profile' },
  { path: '/vendors/:id', methods: ['GET'], scopes: ['vendors:read'], description: 'Get vendor information' },
  { path: '/payments', methods: ['GET'], scopes: ['payments:read'], description: 'List payments' },
  { path: '/gift-cards', methods: ['GET'], scopes: ['gift_cards:read'], description: 'List gift cards' },
  { path: '/gift-cards', methods: ['POST'], scopes: ['gift_cards:write'], description: 'Issue gift card' },
  { path: '/gift-cards/:id/balance', methods: ['GET'], scopes: ['gift_cards:read'], description: 'Check gift card balance' },
  { path: '/promotions', methods: ['GET'], scopes: ['promotions:read'], description: 'List active promotions' },
  { path: '/subscriptions/plans', methods: ['GET'], scopes: ['subscriptions:read'], description: 'List subscription plans' },
  { path: '/subscriptions', methods: ['POST'], scopes: ['subscriptions:write'], description: 'Create subscription' },
  { path: '/loyalty/account', methods: ['GET'], scopes: ['loyalty:read'], description: 'Get loyalty account' },
  { path: '/webhooks', methods: ['POST'], scopes: ['webhooks:manage'], description: 'Register webhook' },
  { path: '/webhooks', methods: ['GET'], scopes: ['webhooks:manage'], description: 'List webhooks' },
  { path: '/webhooks/:id', methods: ['DELETE'], scopes: ['webhooks:manage'], description: 'Unregister webhook' },
];

export function getApiDocumentation(version: ApiVersion = 'v1') {
  return {
    api: `WMPC Public API (${version})`,
    baseUrl: `/api/${version}`,
    authentication: 'Bearer token in Authorization header',
    rateLimiting: '60 requests per minute per API key',
    scopes: getAllScopes(),
    endpoints: API_ENDPOINTS,
    versions: API_VERSIONS,
    documentation: 'https://developers.windelsmarketplace.com/docs',
  };
}

// ---- Admin: Usage Analytics ----

export async function getApiUsageAnalytics(opts: { days?: number } = {}) {
  const days = opts.days ?? 7;
  const since = new Date(Date.now() - days * 86400000);

  return withTenantContext(publicApiPlatformContext(), async (dbtx) => {
    const calls = await dbtx.analyticsEvent.findMany({
      where: { event_type: 'API_CALL' as any, created_at: { gte: since } },
      take: 5000,
    });

    const byEndpoint: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    let totalDuration = 0;

    for (const call of calls) {
      const meta = call.metadata as any;
      const endpoint = meta?.endpoint ?? 'unknown';
      const status = String(meta?.status_code ?? 0);
      byEndpoint[endpoint] = (byEndpoint[endpoint] ?? 0) + 1;
      byStatus[status] = (byStatus[status] ?? 0) + 1;
      totalDuration += meta?.duration_ms ?? 0;
    }

    return {
      periodDays: days,
      totalCalls: calls.length,
      avgDurationMs: calls.length ? Math.round(totalDuration / calls.length) : 0,
      topEndpoints: Object.entries(byEndpoint)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([endpoint, count]) => ({ endpoint, count, pct: Math.round((count / calls.length) * 10000) / 100 })),
      statusBreakdown: Object.entries(byStatus).map(([code, count]) => ({ statusCode: code, count })),
    };
  });
}