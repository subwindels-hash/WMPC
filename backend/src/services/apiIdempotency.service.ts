// ============================================================
// Idempotency-Key support for financial developer-API operations.
//
// Semantics (claim-before-execute — safe under concurrency):
//   * First request CLAIMS the key (unique row) before executing. A concurrent
//     duplicate cannot double-execute: the unique constraint rejects it.
//   * Replay with the SAME key and byte-identical body → stored response is
//     returned unchanged (including status code) with `Idempotent-Replay`.
//   * Replay with the same key and a DIFFERENT body → 422 IDEMPOTENCY_KEY_REUSE.
//   * If the executing request FAILS, the claim is released so the client may
//     retry with the same key.
//   * If a duplicate arrives while the original is still executing →
//     409 IDEMPOTENCY_IN_PROGRESS (client retries shortly).
//   * Records expire after 24h; expired rows are ignored/replaced.
//
// Storage is the authoritative database table `api_idempotency_keys` scoped by
// (api_key_id, endpoint, idem_key) — two applications can never collide on the
// same logical operation.
// ============================================================

import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { withTenantContext, getServiceContext, withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

export const IDEMPOTENCY_TTL_HOURS = 24;

export function hashRequestBody(body: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(body ?? null)).digest('hex');
}

export interface StoredIdempotentResponse {
  statusCode: number;
  body: unknown;
}

const PENDING_MARKER = '__pending__';

function ttlDate(): Date {
  return new Date(Date.now() + IDEMPOTENCY_TTL_HOURS * 60 * 60 * 1000);
}

/**
 * Claim the idempotency key before executing. Returns:
 *   'CLAIMED' — caller owns execution and must complete or release.
 *   'REPLAY'  — identical prior request finished; return the stored response.
 * Throws 422 on same-key/different-body and 409 while a duplicate is running.
 *
 * The claim INSERT runs in its OWN transaction: a unique-violation aborts
 * exactly that short transaction and nothing else ever runs on it (a failed
 * statement poisons an open Postgres tx — subsequent commands are ignored).
 * The compare-and-decide logic runs in a second, clean transaction.
 */
export async function beginIdempotent(input: {
  apiKeyId: number;
  endpoint: string;
  idemKey: string;
  requestHash: string;
}): Promise<{ kind: 'CLAIMED' } | { kind: 'REPLAY'; stored: StoredIdempotentResponse }> {
  const uniqueWhere = {
    api_key_id_endpoint_idem_key: {
      api_key_id: input.apiKeyId,
      endpoint: input.endpoint,
      idem_key: input.idemKey,
    },
  };

  // Tx A — the claim attempt only. A P2002 conflict aborts this transaction
  // and is reported as CONFLICT; no further statements run against it.
  const tryClaim = async (): Promise<'CLAIMED' | 'CONFLICT'> =>
    withTenantContext(getServiceContext('apiIdempotency'), async (db) => {
      try {
        await db.apiIdempotencyKey.create({
          data: withTenantId({
            api_key_id: input.apiKeyId,
            endpoint: input.endpoint,
            idem_key: input.idemKey,
            request_hash: input.requestHash,
            status_code: 0,
            response_body: { [PENDING_MARKER]: true } as Prisma.InputJsonValue,
            expires_at: ttlDate(),
          }),
        });
        return 'CLAIMED' as const;
      } catch (e) {
        if ((e as { code?: string }).code === 'P2002') return 'CONFLICT' as const;
        throw e;
      }
    });

  const first = await tryClaim();
  if (first === 'CLAIMED') return { kind: 'CLAIMED' };

  // Tx B — read the winning row and decide. Expired rows are cleared and the
  // claim retried in a fresh transaction.
  const decision = await withTenantContext(getServiceContext('apiIdempotency'), async (db) => {
    const row = await db.apiIdempotencyKey.findUnique({ where: uniqueWhere });
    if (!row) return { action: 'RETRY' as const };
    if (row.expires_at < new Date()) {
      await db.apiIdempotencyKey.deleteMany({ where: { id: row.id } });
      return { action: 'RETRY' as const };
    }
    if (row.request_hash !== input.requestHash) {
      return { action: 'REUSE' as const };
    }
    const body = row.response_body as Record<string, unknown>;
    if (body && body[PENDING_MARKER]) return { action: 'IN_PROGRESS' as const };
    return { action: 'REPLAY' as const, stored: { statusCode: row.status_code, body: row.response_body } };
  });

  switch (decision.action) {
    case 'RETRY': {
      const retry = await tryClaim();
      if (retry === 'CLAIMED') return { kind: 'CLAIMED' };
      throw createError(409, 'IDEMPOTENCY_IN_PROGRESS', 'A request with this Idempotency-Key is still being processed; retry shortly');
    }
    case 'REUSE':
      throw createError(422, 'IDEMPOTENCY_KEY_REUSE', 'This Idempotency-Key was already used with a different request body');
    case 'IN_PROGRESS':
      throw createError(409, 'IDEMPOTENCY_IN_PROGRESS', 'A request with this Idempotency-Key is still being processed; retry shortly');
    case 'REPLAY':
      return { kind: 'REPLAY', stored: decision.stored };
  }
}

/** Complete a claimed key with the successful response (replayable). */
export async function completeIdempotent(input: {
  apiKeyId: number;
  endpoint: string;
  idemKey: string;
  statusCode: number;
  body: unknown;
}): Promise<void> {
  await withTenantContext(getServiceContext('apiIdempotency'), async (db) => {
    await db.apiIdempotencyKey.updateMany({
      where: { api_key_id: input.apiKeyId, endpoint: input.endpoint, idem_key: input.idemKey },
      data: {
        status_code: input.statusCode,
        response_body: (input.body ?? null) as Prisma.InputJsonValue,
        expires_at: ttlDate(),
      },
    });
  });
}

/** Release a claim after execution FAILED so the client can retry. */
export async function releaseIdempotent(input: { apiKeyId: number; endpoint: string; idemKey: string }): Promise<void> {
  await withTenantContext(getServiceContext('apiIdempotency'), async (db) => {
    await db.apiIdempotencyKey.deleteMany({
      where: {
        api_key_id: input.apiKeyId,
        endpoint: input.endpoint,
        idem_key: input.idemKey,
        status_code: 0,
      },
    });
  });
}

/** Housekeeping: delete expired rows. */
export async function sweepExpiredIdempotencyKeys(): Promise<number> {
  // A request keeps its own tenant scope; an ambient-free scheduled sweep is
  // a trusted platform worker and must be able to clean every tenant.
  return withTenantContext(getServiceContext('job.apiIdempotencySweep', { platformRole: 'SUPER_ADMIN' }), async (db) => {
    const result = await db.apiIdempotencyKey.deleteMany({ where: { expires_at: { lt: new Date() } } });
    return result.count;
  });
}

/** Extract + validate the Idempotency-Key header for financial operations. */
export function requireIdempotencyKey(headers: Record<string, unknown>): string {
  const raw = String(headers['idempotency-key'] ?? '').trim();
  if (!raw) throw createError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header is required for this operation');
  if (raw.length < 8 || raw.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(raw)) {
    throw createError(400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key must be 8–128 chars of [A-Za-z0-9._:-]');
  }
  return raw;
}
