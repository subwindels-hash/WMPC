import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/superAdmin/superAdminConfiguration.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Super Admin configuration (STEP — dashboard Configuration section)
//
// Four verbs, one screen: read the whole API configuration state, save an
// integration's fields/credentials, retire or restore a vault entry, and write a
// platform setting. Authorization is enforced in the route (SUPER_ADMIN only);
// nothing here decides who is allowed.
//
// No response ever carries a secret value. Credential writes are one-way: the
// client can set and retire them, and read back presence, activation, rotation
// state and a four-character tail.
// ============================================================

const integrationBody = z.object({
  config: z.record(z.string(), z.unknown()).optional(),
  credentials: z.record(z.string(), z.string()).optional(),
});

const secretBody = z.object({
  value: z.string().min(1, 'A secret value cannot be empty'),
  description: z.string().max(300).optional(),
  category: z.string().max(40).optional(),
  rotationDays: z.number().int().min(1).max(3650).optional(),
});

const secretStateBody = z.object({
  active: z.boolean(),
});

const settingBody = z.object({
  value: z.record(z.string(), z.unknown()),
  category: z.string().max(40).optional(),
});

function actorId(req: Request): number {
  const id = (req as { user?: { userId?: number } }).user?.userId;
  if (!id) throw createError(401, 'UNAUTHORIZED', 'Authentication is required');
  return id;
}

export async function configurationOverview(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getConfigurationOverview());
  } catch (error) {
    next(error);
  }
}

export async function updateIntegrationConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const body = integrationBody.parse(req.body ?? {});
    const result = await svc.saveIntegrationConfig(actorId(req), String(req.params.id), {
      config: body.config as Record<string, unknown> | undefined,
      credentials: body.credentials,
    });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function storeSecret(req: Request, res: Response, next: NextFunction) {
  try {
    const body = secretBody.parse(req.body ?? {});
    const result = await svc.putSecret(actorId(req), String(req.params.key), body.value, {
      description: body.description,
      category: body.category,
      rotationDays: body.rotationDays,
    });
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateSecretState(req: Request, res: Response, next: NextFunction) {
  try {
    const body = secretStateBody.parse(req.body ?? {});
    successResponse(res, await svc.reactivateSecret(actorId(req), String(req.params.key), body.active));
  } catch (error) {
    next(error);
  }
}

export async function retireSecret(req: Request, res: Response, next: NextFunction) {
  try {
    const hard = req.query.hard === 'true' || req.query.hard === '1';
    successResponse(res, await svc.retireSecret(actorId(req), String(req.params.key), { hard }));
  } catch (error) {
    next(error);
  }
}

export async function updatePlatformSetting(req: Request, res: Response, next: NextFunction) {
  try {
    const body = settingBody.parse(req.body ?? {});
    successResponse(res, await svc.putPlatformSetting(actorId(req), String(req.params.key), body.value, body.category));
  } catch (error) {
    next(error);
  }
}
