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
        const found = await prisma.tenant.findUnique({
          where: { id: parsed },
          select: { id: true, slug: true, name: true, status: true },
        });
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
        const found = await prisma.tenant.findUnique({
          where: { slug: raw.trim() },
          select: { id: true, slug: true, name: true, status: true },
        });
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
          const found = await prisma.tenant.findUnique({
            where: { slug: candidate },
            select: { id: true, slug: true, name: true, status: true },
          });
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
