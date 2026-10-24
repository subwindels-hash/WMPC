import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/giftCardPublicApi.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import {
  beginIdempotent,
  completeIdempotent,
  releaseIdempotent,
  hashRequestBody,
  requireIdempotencyKey,
} from '../services/apiIdempotency.service.js';

const issueSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().length(3).optional(),
  recipient_email: z.string().email().optional(),
  recipient_user_id: z.number().int().positive().optional(),
  expires_at: z.string().optional(),
});

const redeemSchema = z.object({
  card_id: z.number().int().positive().optional(),
  code: z.string().min(6).max(64).optional(),
  amount: z.number().positive(),
  currency: z.string().length(3).optional(),
  pin: z.string().min(4).max(8).optional(),
  customer_user_id: z.number().int().positive().optional(),
}).refine((body) => body.card_id !== undefined || body.code !== undefined, { message: 'card_id or code is required' });

const validateSchema = z.object({
  card_id: z.number().int().positive().optional(),
  card_number: z.string().min(3).max(64).optional(),
  code: z.string().min(6).max(64).optional(),
  amount: z.number().positive().optional(),
  currency: z.string().length(3).optional(),
});

const reverseSchema = z.object({
  amount: z.number().positive().optional(),
  reason: z.string().max(500).optional(),
});

const cancelSchema = z.object({ reason: z.string().max(500).optional() });

function principal(req: Request) {
  if (!req.developer) throw createError(401, 'INVALID_API_KEY', 'A valid WMPC API key is required');
  return req.developer;
}

function actorOf(req: Request): svc.ApiActor {
  const developer = principal(req);
  return { userId: developer.userId, apiKeyId: developer.apiKeyId, environment: developer.environment };
}

/**
 * Idempotency wrapper for financial operations. The claim is taken BEFORE
 * execution so concurrent duplicates can never double-execute; failed attempts
 * release the claim so the same key can be retried. `required=false` makes
 * the header optional (still honoured when sent).
 */
async function withIdempotency<T>(req: Request, res: Response, endpoint: string, statusCode: number, execute: () => Promise<T>, required = true): Promise<T | void> {
  const developer = principal(req);
  const header = req.headers['idempotency-key'];
  if (!required && (header === undefined || header === '')) {
    const result = await execute();
    successResponse(res, result, statusCode);
    return result;
  }
  const idemKey = requireIdempotencyKey(req.headers as Record<string, unknown>);
  const requestHash = hashRequestBody(req.body);
  const claim = await beginIdempotent({ apiKeyId: developer.apiKeyId, endpoint, idemKey, requestHash });
  if (claim.kind === 'REPLAY') {
    res.set('Idempotent-Replay', 'true');
    successResponse(res, claim.stored.body, claim.stored.statusCode);
    return;
  }
  try {
    const result = await execute();
    await completeIdempotent({ apiKeyId: developer.apiKeyId, endpoint, idemKey, statusCode, body: result });
    successResponse(res, result, statusCode);
    return result;
  } catch (e) {
    await releaseIdempotent({ apiKeyId: developer.apiKeyId, endpoint, idemKey }).catch(() => undefined);
    throw e;
  }
}

/* ---------------------------- cards ---------------------------- */

export async function issue(req: Request, res: Response, next: NextFunction) {
  try {
    const developer = principal(req);
    const input = issueSchema.parse(req.body);
    await withIdempotency(req, res, 'POST /gift-cards', 201, () =>
      svc.issueCard({
        userId: developer.userId,
        apiKeyId: developer.apiKeyId,
        environment: developer.environment,
        amount: input.amount,
        currency: input.currency,
        recipientEmail: input.recipient_email,
        recipientUserId: input.recipient_user_id,
        expiresAt: input.expires_at,
      }),
    );
  } catch (e) {
    next(e);
  }
}

export async function getCard(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getCard(actorOf(req), Number(req.params.id)));
  } catch (e) {
    next(e);
  }
}

export async function balance(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getCardBalanceView(actorOf(req), Number(req.params.id)));
  } catch (e) {
    next(e);
  }
}

export async function validateCard(req: Request, res: Response, next: NextFunction) {
  try {
    const input = validateSchema.parse(req.body);
    successResponse(res, await svc.validateCard(actorOf(req), {
      cardId: input.card_id,
      cardNumber: input.card_number,
      code: input.code,
      amount: input.amount,
      currency: input.currency,
    }));
  } catch (e) {
    next(e);
  }
}

export async function redeem(req: Request, res: Response, next: NextFunction) {
  try {
    const developer = principal(req);
    const input = redeemSchema.parse(req.body);
    await withIdempotency(req, res, 'POST /gift-cards/redeem', 200, () =>
      svc.redeemCardForApi({
        cardId: input.card_id,
        code: input.code,
        amount: input.amount,
        currency: input.currency,
        pin: input.pin,
        customerUserId: input.customer_user_id,
        environment: developer.environment,
        apiKeyId: developer.apiKeyId,
        actorUserId: developer.userId,
      }),
    );
  } catch (e) {
    next(e);
  }
}

export async function reverse(req: Request, res: Response, next: NextFunction) {
  try {
    const input = reverseSchema.parse(req.body ?? {});
    const reference = String(req.params.reference ?? '');
    if (!/^WGC-R-[A-Z0-9-]{6,60}$/.test(reference)) throw createError(404, 'NOT_FOUND', 'Redemption not found');
    await withIdempotency(req, res, `POST /gift-cards/redemptions/${reference}/reverse`, 200, () =>
      svc.reverseRedemption({ actor: actorOf(req), reference, amount: input.amount, reason: input.reason }),
    );
  } catch (e) {
    next(e);
  }
}

export async function transactions(req: Request, res: Response, next: NextFunction) {
  try {
    const developer = principal(req);
    const cardId = req.query.card_id ? Number(req.query.card_id) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const before = typeof req.query.before === 'string' ? req.query.before : undefined;
    const page = await svc.listTransactions({
      actorUserId: developer.userId,
      environment: developer.environment,
      cardId,
      limit,
      before,
    });
    successResponse(res, page.items, 200, { next_before: page.next_before, limit: limit ?? 50 });
  } catch (e) {
    next(e);
  }
}

export async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    const developer = principal(req);
    const input = cancelSchema.parse(req.body ?? {});
    const cardId = Number(req.params.id);
    // Cancellation can move money (unredeemed balance back to the funder), so
    // an Idempotency-Key is honoured when supplied; the row lock + lifecycle
    // rules already make a second cancellation a no-op 409.
    await withIdempotency(req, res, `POST /gift-cards/${cardId}/cancel`, 200, () =>
      svc.cancelCard({
        cardId,
        actorUserId: developer.userId,
        apiKeyId: developer.apiKeyId,
        environment: developer.environment,
        reason: input.reason,
      }), false);
  } catch (e) {
    next(e);
  }
}

export async function sandboxTestCards(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.provisionSandboxTestCards(actorOf(req)), 201);
  } catch (e) {
    next(e);
  }
}

/* --------------------------- developer --------------------------- */

export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    const developer = principal(req);
    successResponse(res, await svc.getDeveloperMe(developer.userId, {
      apiKeyId: developer.apiKeyId,
      environment: developer.environment,
      scopes: developer.scopes,
    }));
  } catch (e) {
    next(e);
  }
}

export async function meSession(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.getDeveloperMe(req.user.userId));
  } catch (e) {
    next(e);
  }
}
