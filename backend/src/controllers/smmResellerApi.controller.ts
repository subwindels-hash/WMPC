import { Request, Response, NextFunction } from 'express';
import { z, ZodError } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import * as smm from '../services/smmPanel.service.js';
import { isResellerAction, parseOrderIdList, toResellerStatus } from '../services/smm/smmPanelRules.js';

// ============================================================
// SMM Reseller API v2 — POST /api/v2/smm
//
// The standard SMM panel contract, so another panel can resell WMPC services
// with an integration they already have:
//
//   key=<api key>&action=services|add|status|orders|balance|refill|
//                        refill_status|cancel
//
// Deliberate contract notes:
//  • responses use the flat shape the ecosystem expects ({"order": 123},
//    {"error": "..."}), NOT the WMPC envelope — a reseller's existing client
//    must not need special-casing;
//  • errors are 200-with-error-body for the same reason, except auth (401);
//  • the key resolves to a WMPC user, so orders, wallet debits, refunds and
//    per-user pricing all flow through exactly the same paths as the UI.
// ============================================================

const addSchema = z.object({
  service: z.coerce.number().int().positive(),
  link: z.string().min(1).max(2048),
  quantity: z.coerce.number().int().positive().optional(),
  comments: z.string().max(20_000).optional(),
  runs: z.coerce.number().int().positive().optional(),
  interval: z.coerce.number().int().positive().optional(),
});

function body(req: Request): Record<string, unknown> {
  // The contract allows form-encoded or query params as well as JSON.
  return { ...(req.query as Record<string, unknown>), ...(req.body as Record<string, unknown> ?? {}) };
}

function resellerErrorMessage(error: unknown, maxLength: number): string {
  if (error instanceof ZodError) return 'Invalid request';
  if (!error || typeof error !== 'object') return 'Request failed';
  const appError = error as { statusCode?: unknown; message?: unknown };
  if (typeof appError.statusCode === 'number' && appError.statusCode >= 400 && appError.statusCode < 500 && typeof appError.message === 'string') {
    return appError.message.slice(0, maxLength);
  }
  // Database, provider and unexpected errors are deliberately opaque in the
  // SMM compatibility envelope too; they bypass the global error handler.
  return 'Request failed';
}

export async function resellerApi(req: Request, res: Response, next: NextFunction) {
  try {
    const payload = body(req);
    const action = String(payload.action ?? '');
    if (!isResellerAction(action)) {
      res.json({ error: 'Incorrect request' });
      return;
    }
    const { userId } = await smm.resolveResellerKey(String(payload.key ?? ''));

    switch (action) {
      case 'services': {
        res.json(await smm.resellerServices(userId));
        return;
      }
      case 'balance': {
        const wallet = await smm.walletBalance(userId);
        res.json({ balance: wallet.balance.toFixed(2), currency: wallet.currency });
        return;
      }
      case 'add': {
        const input = addSchema.parse(payload);
        // Deterministic key from the reseller's own request so a retried POST
        // (their timeout, our success) never creates a second order.
        const idempotencyKey = `api-${userId}-${input.service}-${Buffer.from(input.link).toString('base64url').slice(0, 40)}-${input.quantity ?? 0}-${input.runs ?? 0}`;
        const order = await smm.placeOrder(userId, {
          serviceId: input.service,
          link: input.link,
          quantity: input.quantity,
          comments: input.comments,
          ...(input.runs && input.interval ? { dripfeed: true, runs: input.runs, interval: input.interval } : {}),
          idempotencyKey: idempotencyKey.slice(0, 128),
          source: 'API',
        });
        res.json({ order: order.id });
        return;
      }
      case 'status': {
        const orderId = Number(payload.order);
        if (!Number.isInteger(orderId) || orderId <= 0) { res.json({ error: 'Incorrect order ID' }); return; }
        const statuses = await smm.resellerOrderStatuses(userId, [orderId]);
        res.json(statuses[String(orderId)]);
        return;
      }
      case 'orders': {
        const ids = parseOrderIdList(payload.orders);
        if (ids.length === 0) { res.json({ error: 'Incorrect order IDs' }); return; }
        res.json(await smm.resellerOrderStatuses(userId, ids));
        return;
      }
      case 'refill': {
        const orderId = Number(payload.order);
        if (!Number.isInteger(orderId) || orderId <= 0) { res.json({ error: 'Incorrect order ID' }); return; }
        const refilled = await smm.requestRefill(userId, orderId);
        res.json({ refill: refilled.refillStatus ?? 'REQUESTED' });
        return;
      }
      case 'refill_status': {
        const orderId = Number(payload.refill ?? payload.order);
        if (!Number.isInteger(orderId) || orderId <= 0) { res.json({ error: 'Incorrect refill ID' }); return; }
        const [order] = await smm.listMyOrders(userId, { take: 200 }).then((orders) => orders.filter((entry) => entry.id === orderId));
        res.json({ status: order?.refillStatus ?? 'Not found' });
        return;
      }
      case 'cancel': {
        const ids = parseOrderIdList(payload.orders ?? payload.order);
        if (ids.length === 0) { res.json({ error: 'Incorrect order IDs' }); return; }
        const results = [];
        for (const id of ids) {
          try {
            const canceled = await smm.requestCancel(userId, id);
            results.push({ order: id, cancel: toResellerStatus(canceled.status) });
          } catch (error) {
            results.push({ order: id, cancel: { error: resellerErrorMessage(error, 200) } });
          }
        }
        res.json(results);
        return;
      }
      default: {
        res.json({ error: 'Incorrect request' });
      }
    }
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 401) { next(error); return; }
    // Every other failure is reported in the ecosystem's error shape so a
    // reseller's client can read it without knowing WMPC conventions.
    res.json({ error: resellerErrorMessage(error, 300) });
  }
}

/** Issue a reseller key for the authenticated user (UI/dashboard call). */
export async function issueResellerKey(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const name = typeof req.body?.name === 'string' ? req.body.name : 'SMM reseller key';
    const issued = await smm.issueResellerKey(req.user.userId, name);
    res.status(201).json({
      success: true,
      data: issued,
      // Said plainly, because it is the only time the plaintext exists.
      message: 'Store this key now — it cannot be shown again.',
    });
  } catch (error) { next(error); }
}
