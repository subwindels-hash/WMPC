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

import net from 'node:net';
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from './errorHandler.js';
import { CACHE_NAMESPACE, cacheKeys, remember } from '../services/cache.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Tenant reference rows change rarely (provisioning, plan/status changes) but
// this lookup used to run as a DB query on EVERY request carrying
// X-Tenant-ID — i.e. every authenticated web and mobile call. A short cache
// turns that into an in-process/Redis read. SaaS tenant mutations invalidate
// the entry explicitly (see saasTenant.service).
const TENANT_CACHE_TTL_SECONDS = 60;

type TenantReference = { id: number; slug: string; name: string; status: string };

async function findTenantById(id: number): Promise<TenantReference | null> {
  return remember(cacheKeys.tenant(id), TENANT_CACHE_TTL_SECONDS, () =>
    prisma.tenant.findUnique({
      where: { id },
      select: { id: true, slug: true, name: true, status: true },
    }),
  );
}

async function findTenantBySlug(slug: string): Promise<TenantReference | null> {
  const key = `${CACHE_NAMESPACE}:tenant-slug:${slug.trim().toLowerCase()}:v1`;
  return remember(key, TENANT_CACHE_TTL_SECONDS, () =>
    prisma.tenant.findUnique({
      where: { slug: slug.trim() },
      select: { id: true, slug: true, name: true, status: true },
    }),
  );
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
        const found = await findTenantById(parsed);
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
        const found = await findTenantBySlug(raw);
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

    // 2) Subdomain fallback — e.g. acme.windels.test → slug acme (skip IP literals like 127.0.0.1 / ::1)
    if (!tenantId && req.hostname) {
      const host = req.hostname.split(':')[0];
      if (net.isIP(host) === 0) {
        const parts = host.split('.');
        if (parts.length >= 3) {
          const candidate = parts[0];
          if (candidate && !['www', 'api', 'app', 'admin'].includes(candidate)) {
            const found = await findTenantBySlug(candidate).catch(() => null);
            if (found && found.status === 'ACTIVE') {
              tenantId = found.id;
              tenant = { id: found.id, slug: found.slug, name: found.name };
            }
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
