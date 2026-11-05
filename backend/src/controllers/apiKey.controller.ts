import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/apiKey.service.js';
import { successResponse } from '../utils/response.js';

/**
 * D-25 (AUTHZ-17): explicit allow-list for API-key responses. The key_hash
 * column, and any column not listed here, is never returned. Allow-list rather
 * than deny-list, so a column added later stays hidden until reviewed.
 */
const PUBLIC_API_KEY_FIELDS = [
  'id',
  'tenant_id',
  'user_id',
  'name',
  'key_prefix',
  'scopes',
  'is_active',
  'environment',
  'rate_limit_per_min',
  'quota_per_day',
  'rotated_at',
  'last_used_at',
  'created_at',
  'updated_at',
] as const;

type ApiKeyRow = Record<string, unknown>;

function toPublicApiKey(row: ApiKeyRow): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of PUBLIC_API_KEY_FIELDS) out[field] = row[field];
  return out;
}

/** Applies the allow-list to a single row, an array of rows, or a missing row (null). */
function toPublicApiKeyResult(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map((row) => toPublicApiKey(row as ApiKeyRow));
  return toPublicApiKey(value as ApiKeyRow);
}

export async function createApiKey(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      userId: z.number(),
      name: z.string(),
      keyHash: z.string(),
      keyPrefix: z.string().min(8).max(8),
      scopes: z.array(z.string()).optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, toPublicApiKeyResult(await svc.createApiKey(data)), 201);
  } catch (e) { next(e); }
}

export async function listApiKeys(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const isActive = req.query.isActive === 'true' ? true : req.query.isActive === 'false' ? false : undefined;
    successResponse(res, toPublicApiKeyResult(await svc.listApiKeys(userId, isActive)));
  } catch (e) { next(e); }
}

export async function getApiKey(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, toPublicApiKeyResult(await svc.getApiKey(id)));
  } catch (e) { next(e); }
}

export async function getApiKeyByPrefix(req: Request, res: Response, next: NextFunction) {
  try {
    const keyPrefix = z.string().parse(req.params.keyPrefix);
    successResponse(res, toPublicApiKeyResult(await svc.getApiKeyByPrefix(keyPrefix)));
  } catch (e) { next(e); }
}

export async function updateApiKey(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      name: z.string().optional(),
      scopes: z.array(z.string()).optional(),
      isActive: z.boolean().optional(),
      lastUsedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, toPublicApiKeyResult(await svc.updateApiKey(id, data)));
  } catch (e) { next(e); }
}

export async function deleteApiKey(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, toPublicApiKeyResult(await svc.deleteApiKey(id)));
  } catch (e) { next(e); }
}
