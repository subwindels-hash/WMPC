// ============================================================
// WMPC — Tenant Resolution Middleware
// Extracts tenant identity from the request and populates
// `req.tenant` for downstream handlers and `withTenantContext`.
// Resolution order:
//   1. X-Tenant-ID header (browser + API clients)
//   2. Subdomain extraction (tenant.<domain> — future SaaS routing)
//   3. Authenticated user's default tenant (via UserTenantMembership — future)
//   4. null (platform-level / unauthenticated)
// The middleware NEVER trusts a `tenant_id` inside the JSON body
// for authorization — `X-Tenant-ID` is the single header authority.
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from './errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Tenant resolution cache
//
// Every request — including /health and fully public catalog reads — used to
// issue a `select … from tenants where id = $1` before the route even ran.
// That was the single largest source of fixed per-request latency (measured
// ~15 ms p50 at 8 concurrent clients) and it consumed a database connection
// per request just to repeat an answer that changes only when an operator
// edits a tenant.
//
// Tenant identity/status is platform reference data, so a short TTL is both
// safe and sufficient: a suspension takes effect within TENANT_CACHE_TTL_MS on
// every process (measured in seconds, not minutes) and RLS continues to enforce
// actual data isolation independently of this cache.
//
// Only positive lookups are cached; "not found" stays uncached so a tenant
// created later is immediately visible.
// ------------------------------------------------------------------

const TENANT_CACHE_TTL_MS = Number(process.env.TENANT_CACHE_TTL_MS) || 15_000;
const TENANT_CACHE_MAX = 500;

type CachedTenantRow = { id: number; slug: string; name: string; status: string };

const tenantCache = new Map<string, { row: CachedTenantRow; expiresAt: number }>();

function readTenantCache(key: string): CachedTenantRow | null {
  const hit = tenantCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    tenantCache.delete(key);
    return null;
  }
  return hit.row;
}

function writeTenantCache(key: string, row: CachedTenantRow): void {
  if (tenantCache.size >= TENANT_CACHE_MAX) {
    const oldest = tenantCache.keys().next().value;
    if (oldest !== undefined) tenantCache.delete(oldest);
  }
  tenantCache.set(key, { row, expiresAt: Date.now() + TENANT_CACHE_TTL_MS });
}

/** Drop cached tenant rows — call after creating/renaming/suspending a tenant. */
export function invalidateTenantCache(): void {
  tenantCache.clear();
}

export interface TenantInfo {
  id: number | null;
  slug: string | null;
  name: string | null;
}

// Augment Express Request
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      tenant?: TenantInfo | null;
      tenantId?: number | null;
    }
  }
}

const TENANT_SELECT = { id: true, slug: true, name: true, status: true } as const;

async function lookupTenant(where: { id: number } | { slug: string }): Promise<CachedTenantRow | null> {
  const cacheKey = 'id' in where ? `id:${where.id}` : `slug:${where.slug}`;
  const cachedRow = readTenantCache(cacheKey);
  if (cachedRow) return cachedRow;
  const row = await prisma.tenant.findUnique({ where, select: TENANT_SELECT });
  if (row) {
    writeTenantCache(cacheKey, row);
    // Keep both keys warm so a request that switches from slug to id does not
    // pay a second lookup.
    writeTenantCache(`id:${row.id}`, row);
    writeTenantCache(`slug:${row.slug}`, row);
  }
  return row;
}

/**
 * Resolve tenant from request.
 * Attached as `req.tenant` and `req.tenantId` for legacy callers.
 */
export async function tenantMiddleware(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    let tenantId: number | null = null;
    let tenant: TenantInfo | null = null;

    // 1) Explicit header — authoritative for browser clients
    const headerVal = req.headers['x-tenant-id'];
    if (headerVal) {
      const raw = Array.isArray(headerVal) ? headerVal[0] : headerVal;
      const parsed = Number(raw);
      if (!Number.isNaN(parsed) && Number.isInteger(parsed) && parsed > 0) {
        const found = await lookupTenant({ id: parsed });
        if (found) {
          if (found.status !== 'ACTIVE') {
            throw createError(403, 'TENANT_INACTIVE', `Tenant ${found.slug} is ${found.status}`);
          }
          tenantId = found.id;
          tenant = { id: found.id, slug: found.slug, name: found.name };
        } else {
          throw createError(404, 'TENANT_NOT_FOUND', `Tenant #${parsed} not found`);
        }
      } else if (raw && raw.trim() !== '') {
        // Allow slug in header as fallback
        const found = await lookupTenant({ slug: raw.trim() });
        if (found) {
          if (found.status !== 'ACTIVE') {
            throw createError(403, 'TENANT_INACTIVE', `Tenant ${found.slug} is ${found.status}`);
          }
          tenantId = found.id;
          tenant = { id: found.id, slug: found.slug, name: found.name };
        } else {
          throw createError(404, 'TENANT_NOT_FOUND', `Tenant '${raw}' not found`);
        }
      }
    }

    // 2) Subdomain fallback — e.g. acme.windels.test → slug acme
    if (!tenantId && req.hostname) {
      const host = req.hostname.split(':')[0];
      const parts = host.split('.');
      if (parts.length >= 3) {
        const candidate = parts[0];
        if (candidate && !['www', 'api', 'app', 'admin'].includes(candidate)) {
          const found = await lookupTenant({ slug: candidate });
          if (found && found.status === 'ACTIVE') {
            tenantId = found.id;
            tenant = { id: found.id, slug: found.slug, name: found.name };
          }
        }
      }
    }

    // 3) Authenticated user's single-tenant fallback is intentionally NOT auto-resolved here.
    //    Multi-tenant users must send X-Tenant-ID explicitly so writes are never ambiguous.
    //    A future UserTenantMembership table will allow `GET /tenants/memberships` to
    //    enumerate options; selection remains header-driven.

    req.tenant = tenant;
    req.tenantId = tenantId;
    next();
  } catch (e) {
    next(e);
  }
}

export default tenantMiddleware;
