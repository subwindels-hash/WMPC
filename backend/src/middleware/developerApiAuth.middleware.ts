// ============================================================
// WMPC Gift Card Public API — developer credential authentication.
//
// External integrations authenticate server-to-server with a scoped API key:
//   Authorization: Bearer wmck_…     (or  X-API-Key: wmck_…)
//   X-WMPC-Environment: sandbox | production   (optional; must not exceed
//     the credential's own environment — SANDBOX keys can never reach
//     PRODUCTION records and vice versa is not implied)
//
// Enforcement (least privilege):
//   * key hash lookup (sha256) — secrets are never stored or logged
//   * is_active (instant revocation)
//   * scope membership per route (gift_cards:read / gift_cards:write /
//     gift_cards:redeem / developers:read)
//   * PRODUCTION access requires an approved developer application
//   * per-key sliding-window rate limit (admin-configurable, default 60/min)
//   * invalid-credential throttle per client IP (brute-force prevention)
//   * security events recorded in the audit log
// ============================================================

import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { verifyApiKey, hashApiKey } from '../services/developerPlatform.service.js';
import { withTenantContext, getServiceContext, withTenantId, tenantContextStorage } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

export interface DeveloperPrincipal {
  apiKeyId: number;
  userId: number;
  name: string;
  scopes: string[];
  environment: 'SANDBOX' | 'PRODUCTION';
  rateLimitPerMin: number | null;
  quotaPerDay: number | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      developer?: DeveloperPrincipal;
    }
  }
}

export const DEFAULT_RATE_LIMIT_PER_MIN = 60;

// Sliding windows in memory (same single-instance assumption as the merchant
// auth middleware; a multi-instance deployment should back these with Redis).
const keyWindows = new Map<string, number[]>();
const badKeyWindows = new Map<string, number[]>();
const BAD_KEY_LIMIT = 10; // invalid credential attempts per IP per minute
const DAY_MS = 24 * 60 * 60 * 1000;

function pruneWindow(window: number[], now: number, spanMs: number): number[] {
  return window.filter((ts) => now - ts < spanMs);
}

function clientIp(req: Request): string {
  return (req.ip ?? req.socket.remoteAddress ?? 'unknown').replace(/^::ffff:/, '');
}

function timingSafeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

async function auditSecurity(event: Record<string, unknown>): Promise<void> {
  // Best-effort and isolated: an audit write must never poison the request tx.
  try {
    await withTenantContext(getServiceContext('developerApiAuth'), async (db) => {
      await db.auditLog.create({
        data: withTenantId({
          user_id: (event.userId as number | undefined) ?? null,
          role: 'DEVELOPER_API',
          action_type: String(event.action ?? 'developer_api_security'),
          entity_type: 'api_key',
          entity_id: event.apiKeyId as number | undefined,
          metadata: event as never,
        }),
      });
    });
  } catch {
    // Audit degradation must not fail the request path.
  }
}

function extractRawKey(req: Request): string {
  const auth = String(req.headers.authorization ?? '');
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return String(req.headers['x-api-key'] ?? '').trim();
}

/**
 * Route guard: authenticate the developer credential and require every listed
 * scope. Failure modes are intentionally uniform (401 vs 403 split only) to
 * avoid credential/enumeration oracle leaks.
 */
export function requireDeveloperApi(...requiredScopes: string[]) {
  return async function developerApiGuard(req: Request, _res: Response, next: NextFunction): Promise<void> {
    const ip = clientIp(req);
    try {
      const now = Date.now();

      // Brute-force shield for invalid credentials (per client IP).
      const bad = pruneWindow(badKeyWindows.get(ip) ?? [], now, 60_000);
      badKeyWindows.set(ip, bad);
      if (bad.length >= BAD_KEY_LIMIT) {
        throw createError(429, 'RATE_LIMITED', 'Too many failed authentication attempts. Try again later.');
      }

      const rawKey = extractRawKey(req);
      if (!rawKey || !rawKey.startsWith('wmck_')) {
        bad.push(now);
        badKeyWindows.set(ip, bad);
        throw createError(401, 'INVALID_API_KEY', 'A valid WMPC API key is required');
      }

      const key = await verifyApiKey(rawKey);
      if (!key) {
        bad.push(now);
        badKeyWindows.set(ip, bad);
        await auditSecurity({ action: 'api_key_auth_failed', ip, reason: 'unknown_or_revoked', keyPrefix: rawKey.slice(0, 12) });
        throw createError(401, 'INVALID_API_KEY', 'A valid WMPC API key is required');
      }

      // Defense in depth: the stored hash must match (guards partial lookups).
      if (!timingSafeEqual(hashApiKey(rawKey), key.key_hash)) {
        bad.push(now);
        badKeyWindows.set(ip, bad);
        throw createError(401, 'INVALID_API_KEY', 'A valid WMPC API key is required');
      }

      const environment = key.environment === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX';

      // The X-WMPC-Environment header may narrow, never widen, the credential.
      const requestedEnv = String(req.headers['x-wmpc-environment'] ?? '').toLowerCase();
      if (requestedEnv === 'production' && environment !== 'PRODUCTION') {
        throw createError(403, 'ENVIRONMENT_FORBIDDEN', 'This sandbox credential cannot access production resources');
      }

      // Production access requires an approved developer application.
      if (environment === 'PRODUCTION') {
        const account = await withTenantContext(getServiceContext('developerApiAuth'), async (db) =>
          db.developerAccount.findUnique({ where: { user_id: key.user_id } }),
        );
        if (!account?.verified) {
          await auditSecurity({ action: 'api_key_production_denied', userId: key.user_id, apiKeyId: key.id, ip });
          throw createError(403, 'PRODUCTION_ACCESS_NOT_APPROVED', 'Production API access requires an approved developer application');
        }
      }

      // Scope enforcement (least privilege).
      const granted = new Set(key.scopes ?? []);
      const missing = requiredScopes.filter((scope) => !granted.has(scope));
      if (missing.length > 0) {
        await auditSecurity({ action: 'api_key_scope_denied', userId: key.user_id, apiKeyId: key.id, ip, missing });
        throw createError(403, 'INSUFFICIENT_SCOPE', `Missing required scope(s): ${missing.join(', ')}`);
      }

      // Per-key rate limit.
      const limitPerMin = key.rate_limit_per_min ?? DEFAULT_RATE_LIMIT_PER_MIN;
      const windowKey = `key:${key.id}`;
      const window = pruneWindow(keyWindows.get(windowKey) ?? [], now, 60_000);
      if (window.length >= limitPerMin) {
        throw createError(429, 'RATE_LIMITED', `Rate limit of ${limitPerMin} requests/minute exceeded`);
      }
      window.push(now);
      keyWindows.set(windowKey, window);

      // Daily quota (if configured).
      if (key.quota_per_day != null) {
        const dayWindow = pruneWindow(keyWindows.get(`${windowKey}:day`) ?? [], now, DAY_MS);
        if (dayWindow.length >= key.quota_per_day) {
          throw createError(429, 'QUOTA_EXCEEDED', `Daily quota of ${key.quota_per_day} requests exceeded`);
        }
        dayWindow.push(now);
        keyWindows.set(`${windowKey}:day`, dayWindow);
      }

      req.developer = {
        apiKeyId: key.id,
        userId: key.user_id,
        name: key.name,
        scopes: key.scopes ?? [],
        environment,
        rateLimitPerMin: key.rate_limit_per_min,
        quotaPerDay: key.quota_per_day,
      };
      // Re-enter the request context as the credential's tenant/user so every
      // downstream service call is RLS-correct and stamps the right tenant.
      tenantContextStorage.run({
        tenantId: key.tenant_id ?? null,
        userId: key.user_id,
        platformRole: null,
        tenantRole: null,
        serviceIdentity: 'developerApi',
        requestId: (req.headers['x-request-id'] as string) || undefined,
      }, () => next());
    } catch (error) {
      next(error);
    }
  };
}

/** Assert the credential's environment covers the record being accessed. */
export function assertEnvironmentAccess(principal: DeveloperPrincipal, recordEnvironment: string | null | undefined): void {
  const target = recordEnvironment === 'SANDBOX' ? 'SANDBOX' : 'PRODUCTION';
  if (principal.environment !== target) {
    throw createError(403, 'ENVIRONMENT_FORBIDDEN', `This ${principal.environment.toLowerCase()} credential cannot access ${target.toLowerCase()} resources`);
  }
}

/** Test helper: clear in-memory rate windows between suites. */
export function resetDeveloperApiRateState(): void {
  keyWindows.clear();
  badKeyWindows.clear();
}
