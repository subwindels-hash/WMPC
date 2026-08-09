import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as featureControl from '../services/platformFeatureControl.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Platform Feature Control System — Super Admin control plane
// Uses the existing WMPC API architecture (auth + RBAC + zod
// validation + successResponse envelope). No new framework.
// ============================================================

const envSchema = z.enum(['development', 'staging', 'production']);

function envOf(req: Request): featureControl.Environment {
  const raw = (req.body?.environment ?? req.query.environment ?? undefined) as string | undefined;
  if (raw === undefined) return featureControl.currentEnvironment();
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    throw createError(400, 'INVALID_ENVIRONMENT', 'environment must be one of: development, staging, production');
  }
  return parsed.data;
}

/** RBAC: production-environment mutations require platform_features:override (§26). */
export function productionOverrideRequired(req: Request, res: Response, next: NextFunction): void {
  const raw = (req.body?.environment ?? req.query.environment ?? undefined) as string | undefined;
  if (raw === 'production') {
    // Lazy import cycle-safe: use the RBAC middleware directly
    import('../middleware/rbac.middleware.js')
      .then((rbac) => rbac.requirePermission('platform_features', 'override')(req, res, next))
      .catch(next);
    return;
  }
  next();
}

function ctxOf(req: Request): featureControl.ControlContext {
  const user = req.user as { userId?: number; email?: string } | undefined;
  return {
    adminId: user?.userId ?? null,
    adminName: (req.body?.adminName as string | undefined) ?? user?.email ?? `admin:${user?.userId ?? 'unknown'}`,
    reason: req.body?.reason ?? null,
    notes: req.body?.notes ?? null,
    ip: req.ip ?? null,
    device: (req.headers['user-agent'] as string | undefined) ?? null,
    ticket: req.body?.ticketRef ?? req.body?.ticket ?? null,
    confirmation: req.body?.confirmation === true,
    confirmDependents: req.body?.confirmDependents === true,
    source: 'admin_ui',
  };
}

const statusBody = z.object({
  environment: envSchema.optional(),
  reason: z.string().max(500).optional(),
  notes: z.string().max(1000).optional(),
  ticketRef: z.string().max(100).optional(),
  confirmation: z.boolean().optional(),
  confirmDependents: z.boolean().optional(),
  status: z.enum(['ENABLED', 'DISABLED', 'SUSPENDED', 'MAINTENANCE', 'BETA', 'COMING_SOON']).optional(),
});

const scheduleBody = z.object({
  environment: envSchema.optional(),
  enableAt: z.string().datetime({ offset: true }).optional(),
  disableAt: z.string().datetime({ offset: true }).optional(),
  reason: z.string().max(500).optional(),
  notes: z.string().max(1000).optional(),
  ticketRef: z.string().max(100).optional(),
  confirmation: z.boolean().optional(),
  confirmDependents: z.boolean().optional(),
});

// ---- Reads ----

export async function listFeatures(req: Request, res: Response, next: NextFunction) {
  try {
    const env = envOf(req);
    const { module, status, q } = req.query as { module?: string; status?: string; q?: string };
    const features = await featureControl.listFeatures(env, { module, status, q });
    successResponse(res, { environment: env, modules: featureControl.listModules(), features });
  } catch (error) {
    next(error);
  }
}

export async function getFeature(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await featureControl.getFeature(req.params.key, envOf(req)));
  } catch (error) {
    next(error);
  }
}

export async function featureAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 100;
    successResponse(res, await featureControl.auditForFeature(req.params.key, envOf(req), limit));
  } catch (error) {
    next(error);
  }
}

export async function globalAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 200;
    successResponse(res, await featureControl.auditFeed(envOf(req), limit));
  } catch (error) {
    next(error);
  }
}

// ---- Writes ----

async function setStatus(req: Request, res: Response, next: NextFunction, status: string) {
  try {
    statusBody.parse(req.body ?? {});
    successResponse(res, await featureControl.setFeatureStatus(req.params.key, envOf(req), status, ctxOf(req)));
  } catch (error) {
    next(error);
  }
}

export const enableFeature = (req: Request, res: Response, next: NextFunction) => setStatus(req, res, next, 'ENABLED');
export const disableFeature = (req: Request, res: Response, next: NextFunction) => setStatus(req, res, next, 'DISABLED');
export const suspendFeature = (req: Request, res: Response, next: NextFunction) => setStatus(req, res, next, 'SUSPENDED');
export const maintenanceFeature = (req: Request, res: Response, next: NextFunction) => setStatus(req, res, next, 'MAINTENANCE');
export const betaFeature = (req: Request, res: Response, next: NextFunction) => setStatus(req, res, next, 'BETA');

export async function scheduleFeature(req: Request, res: Response, next: NextFunction) {
  try {
    const body = scheduleBody.parse(req.body ?? {});
    successResponse(
      res,
      await featureControl.scheduleFeature(
        req.params.key,
        envOf(req),
        { enableAt: body.enableAt ? new Date(body.enableAt) : null, disableAt: body.disableAt ? new Date(body.disableAt) : null },
        ctxOf(req)
      )
    );
  } catch (error) {
    next(error);
  }
}

export async function restoreFeature(req: Request, res: Response, next: NextFunction) {
  try {
    statusBody.parse(req.body ?? {});
    successResponse(res, await featureControl.restoreFeature(req.params.key, envOf(req), ctxOf(req)));
  } catch (error) {
    next(error);
  }
}

/** Force the scheduler to materialize due windows now (also runs on the boot interval). */
export async function runScheduler(_req: Request, res: Response, next: NextFunction) {
  try {
    const processed = await featureControl.materializeScheduledFeatures();
    successResponse(res, { processed });
  } catch (error) {
    next(error);
  }
}

/** Re-sync the registry from the typed catalog (idempotent). */
export async function syncRegistry(_req: Request, res: Response, next: NextFunction) {
  try {
    const result = await featureControl.seedFeatureRegistry();
    featureControl.clearFeatureControlCache();
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}
