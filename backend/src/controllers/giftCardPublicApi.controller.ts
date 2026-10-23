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
  card_id: z.number().int().positive(),
  amount: z.number().positive(),
  pin: z.string().min(4).max(8).optional(),
  customer_user_id: z.number().int().positive().optional(),
});

const validateSchema = z.object({
  card_id: z.number().int().positive().optional(),
  card_number: z.string().min(3).max(64).optional(),
  amount: z.number().positive().optional(),
  currency: z.string().length(3).optional(),
});

const cancelSchema = z.object({ reason: z.string().max(500).optional() });

function principal(req: Request) {
  if (!req.developer) throw createError(401, 'INVALID_API_KEY', 'A valid WMPC API key is required');
  return req.developer;
}

/**
 * Idempotency wrapper for financial operations. The claim is taken BEFORE
 * execution so concurrent duplicates can never double-execute; failed attempts
 * release the claim so the same key can be retried.
 */
async function withIdempotency<T>(req: Request, res: Response, endpoint: string, statusCode: number, execute: () => Promise<T>): Promise<T | void> {
  const developer = principal(req);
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
    const developer = principal(req);
    successResponse(res, await svc.getCard(Number(req.params.id), developer.environment));
  } catch (e) {
    next(e);
  }
}

export async function balance(req: Request, res: Response, next: NextFunction) {
  try {
    const developer = principal(req);
    successResponse(res, await svc.getCardBalanceView(Number(req.params.id), developer.environment));
  } catch (e) {
    next(e);
  }
}

export async function validateCard(req: Request, res: Response, next: NextFunction) {
  try {
    const developer = principal(req);
    const input = validateSchema.parse(req.body);
    successResponse(res, await svc.validateCard({
      cardId: input.card_id,
      cardNumber: input.card_number,
      amount: input.amount,
      currency: input.currency,
      environment: developer.environment,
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
        amount: input.amount,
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

export async function transactions(req: Request, res: Response, next: NextFunction) {
  try {
    const developer = principal(req);
    const cardId = req.query.card_id ? Number(req.query.card_id) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    successResponse(res, await svc.listTransactions({
      actorUserId: developer.userId,
      environment: developer.environment,
      cardId,
      limit,
    }));
  } catch (e) {
    next(e);
  }
}

export async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    const developer = principal(req);
    const input = cancelSchema.parse(req.body ?? {});
    successResponse(res, await svc.cancelCard({
      cardId: Number(req.params.id),
      actorUserId: developer.userId,
      apiKeyId: developer.apiKeyId,
      environment: developer.environment,
      reason: input.reason,
    }));
  } catch (e) {
    next(e);
  }
}

/* --------------------------- developer --------------------------- */

export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    const developer = principal(req);
    successResponse(res, await svc.getDeveloperMe(developer.userId));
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
