import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 272 — Developer Portal & App Marketplace (Part XXI)
// Third-party developers create accounts, register applications,
// generate API credentials, manage webhooks, test APIs.
// ============================================================

export function developerPortalPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'developerPortal.service',
    requestId: undefined,
  };
}

// ---- Developer Registration ----

export async function registerDeveloper(userId: number, companyName?: string) {
  return withTenantContext(getServiceContext('developerPortal.service'), async (dbtx) => {
    const existing = await dbtx.apiKey.findFirst({ where: { user_id: userId } });
    return {
      developerId: userId,
      status: existing ? 'ALREADY_REGISTERED' : 'REGISTERED',
      message: 'Developer account ready. Create an application to generate API credentials.',
    };
  });
}

// ---- Application Management ----

export async function createApplication(input: {
  userId: number;
  name: string;
  description?: string;
  redirectUris?: string[];
  scopes: string[];
}) {
  return withTenantContext(getServiceContext('developerPortal.service'), async (dbtx) => {
    const clientId = `wmpc_app_${crypto.randomBytes(16).toString('hex')}`;
    const clientSecret = `wmpc_secret_${crypto.randomBytes(24).toString('hex')}`;

    const app = await dbtx.apiKey.create({
      data: {
        user_id: input.userId,
        key: clientId,
        description: input.name,
        is_active: true,
        metadata: {
          type: 'APPLICATION',
          name: input.name,
          description: input.description,
          clientSecret,
          redirectUris: input.redirectUris ?? [],
          scopes: input.scopes,
          status: 'PENDING',
        } as any,
      } as any,
    });

    // Return secret only once
    return {
      id: app.id,
      clientId,
      clientSecret,
      name: input.name,
      scopes: input.scopes,
      status: 'PENDING',
    };
  });
}

export async function listMyApplications(userId: number) {
  return withTenantContext(developerPortalPlatformContext(), async (dbtx) => {
    const keys = await dbtx.apiKey.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
    });
    return keys.map((k) => ({
      id: k.id,
      name: ((k as any).metadata as any)?.name ?? k.description,
      status: ((k as any).metadata as any)?.status ?? 'ACTIVE',
      clientId: k.key.slice(0, 16) + '...',
      createdAt: k.created_at,
      isActive: k.is_active,
    }));
  });
}

// ---- Credential Rotation ----

export async function rotateCredentials(applicationId: number, userId: number) {
  return withTenantContext(getServiceContext('developerPortal.service'), async (dbtx) => {
    const app = await dbtx.apiKey.findFirst({ where: { id: applicationId, user_id: userId } });
    if (!app) throw createError(404, 'APP_NOT_FOUND', 'Application not found');

    const newSecret = `wmpc_secret_${crypto.randomBytes(24).toString('hex')}`;
    await dbtx.apiKey.update({
      where: { id: applicationId },
      data: {
        metadata: {
          ...((app as any).metadata as any),
          clientSecret: newSecret,
          lastRotated: new Date().toISOString(),
        } as any,
      },
    });

    return { newSecret };
  });
}

// ---- Admin: Approve Application ----

export async function adminApproveApplication(applicationId: number) {
  return withTenantContext(getServiceContext('developerPortal.service'), async (dbtx) => {
    const app = await dbtx.apiKey.findUnique({ where: { id: applicationId } });
    if (!app) throw createError(404, 'NOT_FOUND', 'Application not found');

    await dbtx.apiKey.update({
      where: { id: applicationId },
      data: {
        is_active: true,
        metadata: { ...((app as any).metadata as any), status: 'ACTIVE' } as any,
      },
    });
    return { approved: true, applicationId };
  });
}

export async function adminListApplications(query: { page?: number; limit?: number; status?: string }) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  return withTenantContext(developerPortalPlatformContext(), async (dbtx) => {
    const [items, total] = await Promise.all([
      dbtx.apiKey.findMany({
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        select: {
          id: true,
          user_id: true,
          description: true,
          is_active: true,
          created_at: true,
          metadata: true,
        },
      }),
      dbtx.apiKey.count(),
    ]);

    return {
      items: items.map((i: any) => ({
        id: i.id,
        name: i.metadata?.name ?? i.description,
        userId: i.user_id,
        status: i.metadata?.status ?? (i.is_active ? 'ACTIVE' : 'INACTIVE'),
        createdAt: i.created_at,
      })),
      total,
      page,
      limit,
    };
  });
}

// ---- API Key Health ----

export async function checkKeyHealth(apiKeyId: number) {
  return withTenantContext(developerPortalPlatformContext(), async (dbtx) => {
    const key = await dbtx.apiKey.findUnique({
      where: { id: apiKeyId },
      select: { id: true, is_active: true, expires_at: true, created_at: true },
    });
    if (!key) throw createError(404, 'KEY_NOT_FOUND', 'API key not found');

    const now = new Date();
    if (!key.is_active) return { status: 'REVOKED', keyId: key.id };
    if (key.expires_at && key.expires_at < now) return { status: 'EXPIRED', keyId: key.id };
    return { status: 'ACTIVE', keyId: key.id, created_at: key.created_at, expires_at: key.expires_at };
  });
}