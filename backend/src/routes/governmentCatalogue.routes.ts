import express, { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware.js';
import { captureRawBody } from '../middleware/rawBody.middleware.js';
import {
  governmentInitiateLimiter,
  governmentReceiptResendLimiter,
  governmentVerifyLimiter,
  governmentWebhookLimiter,
  publicCatalogLimiter,
} from '../middleware/rateLimit.middleware.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import * as catalogue from '../services/governmentCatalogue.service.js';
import * as lifecycle from '../services/government/paymentLifecycle.service.js';
import * as verification from '../services/government/paymentVerification.service.js';
import * as notificationService from '../services/government/paymentNotification.service.js';
import * as receipts from '../services/government/paymentReceipt.service.js';

/**
 * Government Services & Payments — public catalogue (issue #225, Slice 1).
 *
 * Read-only discovery: categories, agencies, services, and service detail
 * with provider-defined fields. Public like the rest of Other Services and
 * rate-limited with the shared public-catalogue limiter.
 *
 * Slice 3 addendum (2026-12-23): the payment lifecycle routes below
 * (initiate / read / recheck / verification history + the public
 * provider-notification webhook) live on this same router — the freeze
 * budget for the slice allows zero new route files. Payment actions
 * are authenticated and payer-scoped; the webhook is signature-
 * verified. Browser return never settles a payment: status comes
 * only from server-side provider checks or verified notifications.
 *
 * Slice 4 addendum (2026-12-23): customer completion on the same
 * router — enriched payment history, retrieval by provider
 * reference (RRR), the WMPC confirmation receipt, and receipt
 * email resend. Receipts are WMPC confirmations, never official
 * agency receipts.
 */
const router = Router();
router.use(publicCatalogLimiter);

const listQuerySchema = z
  .object({
    level: z.enum(['FEDERAL', 'STATE', 'FCT', 'LOCAL']).optional(),
    state: z.string().trim().min(1).max(80).optional(),
    lga: z.string().trim().min(1).max(120).optional(),
    agencyId: z.coerce.number().int().positive().optional(),
    q: z.string().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(24),
  })
  .strict();

const agencyQuerySchema = listQuerySchema
  .pick({ level: true, state: true, lga: true, q: true })
  .strict();

function wrap(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

router.get(
  '/categories',
  wrap(async (_req, res) => {
    successResponse(res, await catalogue.listGovernmentCategories());
  }),
);

router.get(
  '/agencies',
  wrap(async (req, res) => {
    const q = agencyQuerySchema.parse(req.query);
    successResponse(
      res,
      await catalogue.listGovernmentAgencies({
        level: q.level ?? null,
        state: q.state ?? null,
        lga: q.lga ?? null,
        query: q.q ?? null,
      }),
    );
  }),
);

router.get(
  '/services',
  wrap(async (req, res) => {
    const q = listQuerySchema.parse(req.query);
    successResponse(
      res,
      await catalogue.listGovernmentServices({
        level: q.level ?? null,
        state: q.state ?? null,
        lga: q.lga ?? null,
        agencyId: q.agencyId ?? null,
        query: q.q ?? null,
        page: q.page,
        limit: q.limit,
      }),
    );
  }),
);

router.get(
  '/services/:id',
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      throw createError(404, 'GOVERNMENT_SERVICE_NOT_FOUND', 'Government service not found');
    }
    const detail = await catalogue.getGovernmentService(id);
    if (!detail) {
      throw createError(404, 'GOVERNMENT_SERVICE_NOT_FOUND', 'Government service not found');
    }
    successResponse(res, detail);
  }),
);

/* ------------------------------------------------------------------ */
/* Slice 3 — payment lifecycle (authenticated, payer-scoped)           */
/* ------------------------------------------------------------------ */

function payerId(req: Request): number {
  const id = req.user?.userId;
  if (!id) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return id;
}

function paymentIdParam(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    throw createError(404, 'GOVERNMENT_PAYMENT_NOT_FOUND', 'Government payment not found');
  }
  return id;
}

const initiatePaymentSchema = z
  .object({
    serviceId: z.number().int().positive(),
    amount: z
      .string()
      .trim()
      .regex(/^\d+(\.\d{1,2})?$/, 'amount must be a decimal string')
      .optional(),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{3}$/, 'currency must be a 3-letter code')
      .optional(),
    payer: z
      .object({
        name: z.string().trim().min(1).max(200),
        email: z.string().trim().email().max(254).optional(),
        phone: z.string().trim().min(7).max(32).optional(),
      })
      .strict(),
    customFields: z
      .record(z.string(), z.string().trim().min(1).max(512))
      .refine((value) => Object.keys(value).length <= 50, 'too many custom fields')
      .optional(),
    idempotencyKey: z.string().trim().min(8).max(128),
  })
  .strict();

const paymentListQuerySchema = z
  .object({
    status: z.enum(['CREATED', 'PENDING', 'PAID', 'FAILED', 'EXPIRED']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const verificationListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

router.post(
  '/payments/initiate',
  authenticate,
  governmentInitiateLimiter,
  wrap(async (req, res) => {
    const input = initiatePaymentSchema.parse(req.body);
    const view = await lifecycle.initiateGovernmentPayment(payerId(req), {
      serviceId: input.serviceId,
      amount: input.amount ?? null,
      currency: input.currency ?? null,
      payer: { name: input.payer.name, email: input.payer.email ?? null, phone: input.payer.phone ?? null },
      customFields: input.customFields ?? null,
      idempotencyKey: input.idempotencyKey,
    });
    successResponse(res, view, view.replayed ? 200 : 201);
  }),
);

router.get('/payments', authenticate, wrap(async (req, res) => {
  const q = paymentListQuerySchema.parse(req.query);
  const result = await lifecycle.listMyGovernmentPayments(payerId(req), {
    status: q.status ?? null,
    page: q.page,
    limit: q.limit,
  });
  successResponse(res, result.items, 200, {
    pagination: {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  });
}));

/* ------------------------------------------------------------------ */
/* Slice 4 — customer completion: history, RRR retrieval, receipts     */
/* (registered BEFORE /payments/:id so literal segments win)           */
/* ------------------------------------------------------------------ */

router.get('/payments/history', authenticate, wrap(async (req, res) => {
  const q = paymentListQuerySchema.parse(req.query);
  const result = await receipts.listGovernmentPaymentHistory(payerId(req), {
    status: q.status ?? null,
    page: q.page,
    limit: q.limit,
  });
  successResponse(res, result.items, 200, {
    pagination: {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  });
}));

router.get('/payments/by-reference/:reference', authenticate, wrap(async (req, res) => {
  const reference = String(req.params.reference ?? '').trim();
  if (!reference || reference.length > 200) {
    throw createError(404, 'GOVERNMENT_PAYMENT_NOT_FOUND', 'Government payment not found');
  }
  successResponse(res, await receipts.getGovernmentPaymentByReference(payerId(req), reference));
}));

router.get('/payments/:id/receipt', authenticate, wrap(async (req, res) => {
  successResponse(res, await receipts.getGovernmentReceipt(payerId(req), paymentIdParam(req)));
}));

router.post(
  '/payments/:id/receipt/resend',
  authenticate,
  governmentReceiptResendLimiter,
  wrap(async (req, res) => {
    successResponse(res, await receipts.resendGovernmentReceipt(payerId(req), paymentIdParam(req)));
  }),
);

router.get('/payments/:id', authenticate, wrap(async (req, res) => {
  successResponse(res, await lifecycle.getGovernmentPayment(payerId(req), paymentIdParam(req)));
}));

// Server-side recheck — the only client-triggerable path to a status
// change, and it re-fetches provider state instead of trusting the
// browser's return parameters.
router.post(
  '/payments/:id/verify',
  authenticate,
  governmentVerifyLimiter,
  wrap(async (req, res) => {
    successResponse(res, await verification.recheckGovernmentPayment(payerId(req), paymentIdParam(req)));
  }),
);

router.get('/payments/:id/verifications', authenticate, wrap(async (req, res) => {
  const q = verificationListQuerySchema.parse(req.query);
  const result = await verification.listGovernmentPaymentVerifications(payerId(req), paymentIdParam(req), {
    page: q.page,
    limit: q.limit,
  });
  successResponse(res, result.items, 200, {
    pagination: {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  });
}));

// Provider notifications — public, signature-verified, exact raw bytes
// retained for the adapter's verify-before-parse check.
router.post(
  '/notifications/:provider',
  governmentWebhookLimiter,
  express.raw({ type: '*/*', limit: '1mb' }),
  captureRawBody,
  wrap(async (req, res) => {
    const rawBody =
      req.rawBody ?? (Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '');
    const result = await notificationService.handleGovernmentNotification({
      providerId: String(req.params.provider ?? ''),
      rawBody,
      headers: req.headers,
    });
    successResponse(res, result);
  }),
);

export { router as governmentCatalogueRoutes };
