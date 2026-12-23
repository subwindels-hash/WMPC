import { Router, raw, type Request, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { createError } from '../middleware/errorHandler.js';
import { verifiedImageUpload } from '../middleware/upload.middleware.js';
import { successResponse, paginationMeta } from '../utils/response.js';
import { type Actor, defaultTenantId, resolveActor } from '../services/automotive/common.js';
import * as listings from '../services/automotive/listings.service.js';
import * as orders from '../services/automotive/orders.service.js';
import * as engagement from '../services/automotive/engagement.service.js';
import { DOC_TYPES, searchSchema, sellerSchema, vehicleSchema } from '../services/automotive/validation.js';

const router = Router();

export const actorOf = (req: Request): Promise<Actor> => resolveActor(req.user!.userId, req.tenantId ?? null);
const publicTenant = async (req: Request) => (req.user ? (await actorOf(req)).tenantId : req.tenantId ?? defaultTenantId());

export function parse<T extends z.ZodTypeAny>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw createError(422, 'VALIDATION_ERROR', `${issue.path.join('.') || 'request'}: ${issue.message}`);
  }
  return result.data;
}
export const run = (fn: (req: Request) => Promise<unknown>, status = 200): RequestHandler => async (req, res, next) => {
  try { successResponse(res, await fn(req), status); } catch (err) { next(err); }
};
export const idParam = (req: Request, key = 'id') => parse(z.coerce.number().int().positive(), req.params[key]);
const note = z.string().trim().max(1000).optional();

const writeLimiter = rateLimit({
  windowMs: 60_000, max: Number(process.env.AUTOMOTIVE_WRITE_RATE_MAX) || 60, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => (req.user?.userId ? `user:${req.user.userId}` : req.ip || 'unknown'),
});
const auth: RequestHandler[] = [authenticate, writeLimiter];

// ── Public catalogue ───────────────────────────────────────────
router.get('/home', optionalAuthenticate, run(async (req) =>
  listings.home(await publicTenant(req), parse(z.string().length(2).optional(), req.query.country)?.toUpperCase())));
router.get('/vehicles', optionalAuthenticate, async (req, res, next) => {
  try {
    const q = parse(searchSchema, req.query);
    const { items, total } = await listings.search(await publicTenant(req), q);
    successResponse(res, items, 200, paginationMeta(q.page, q.limit, total));
  } catch (err) { next(err); }
});
router.get('/vehicles/:slug', optionalAuthenticate, run(async (req) => {
  const viewer = req.user ? await actorOf(req) : null;
  return listings.detail(viewer?.tenantId ?? (await publicTenant(req)), parse(z.string().max(120), req.params.slug), viewer);
}));

// ── Buyer ──────────────────────────────────────────────────────
router.post('/vehicles/:id/orders', ...auth, run(async (req) => {
  const body = parse(z.object({ mode: z.enum(['reserve', 'buy']), expectedPrice: z.number().positive() }).strict(), req.body);
  const key = parse(z.string().uuid(), req.get('idempotency-key'));
  return orders.placeOrder(await actorOf(req), idParam(req), body.mode, key, body.expectedPrice);
}, 201));
router.post('/vehicles/:id/inquiries', ...auth, run(async (req) => {
  const body = parse(z.object({ type: z.enum(['QUESTION', 'MESSAGE', 'INSPECTION']), message: z.string().trim().min(3).max(2000), preferredAt: z.coerce.date().optional() }).strict(), req.body);
  return engagement.createInquiry(await actorOf(req), idParam(req), body.type, body.message, body.preferredAt);
}, 201));
router.post('/vehicles/:id/report', ...auth, run(async (req) => {
  const body = parse(z.object({ reason: z.string().trim().min(5).max(1000) }).strict(), req.body);
  return engagement.reportVehicle(await actorOf(req), idParam(req), body.reason);
}, 201));
router.get('/me/orders', authenticate, run(async (req) => orders.listOrders(await actorOf(req), 'buyer')));
router.get('/me/inquiries', authenticate, run(async (req) => engagement.listInquiries(await actorOf(req), 'buyer')));
router.post('/orders/:id/review', ...auth, run(async (req) => {
  const body = parse(z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() }).strict(), req.body);
  return engagement.reviewPurchase(await actorOf(req), idParam(req), body.rating, body.comment);
}, 201));
router.post('/orders/:id/:action', ...auth, run(async (req) => {
  const action = parse(z.enum(['pay-balance', 'handover', 'confirm', 'cancel', 'dispute']), req.params.action);
  const body = parse(z.object({ note }).strict(), req.body ?? {});
  return orders.actOnOrder(await actorOf(req), idParam(req), action === 'pay-balance' ? 'pay_balance' : action, body.note);
}));
router.patch('/inquiries/:id', ...auth, run(async (req) => {
  const body = parse(z.object({ status: z.enum(['ANSWERED', 'SCHEDULED', 'COMPLETED', 'CANCELLED']), response: z.string().trim().max(2000).optional() }).strict(), req.body);
  return engagement.updateInquiry(await actorOf(req), idParam(req), body.status, body.response);
}));

// ── Seller dashboard ───────────────────────────────────────────
router.get('/seller', authenticate, run(async (req) => listings.mySeller(await actorOf(req))));
router.put('/seller', ...auth, run(async (req) => listings.applyAsSeller(await actorOf(req), parse(sellerSchema, req.body))));
router.get('/seller/vehicles', authenticate, run(async (req) => listings.myVehicles(await actorOf(req))));
router.post('/seller/vehicles', ...auth, run(async (req) => listings.createVehicle(await actorOf(req), parse(vehicleSchema, req.body)), 201));
router.put('/seller/vehicles/:id', ...auth, run(async (req) => listings.updateVehicle(await actorOf(req), idParam(req), parse(vehicleSchema, req.body))));
router.post('/seller/vehicles/:id/:action', ...auth, run(async (req) => {
  const action = parse(z.enum(['submit', 'archive', 'mark-sold']), req.params.action);
  return listings.setListingState(await actorOf(req), idParam(req), action === 'mark-sold' ? 'mark_sold' : action);
}));
router.get('/seller/orders', authenticate, run(async (req) => orders.listOrders(await actorOf(req), 'seller')));
router.get('/seller/inquiries', authenticate, run(async (req) => engagement.listInquiries(await actorOf(req), 'seller')));
router.post('/seller/photos', ...auth, verifiedImageUpload('file'), run(async (req) => {
  if (!req.file) throw createError(400, 'UPLOAD_FAILED', 'Choose an image');
  return { url: `/uploads/${req.file.filename}` };
}, 201));

// ── Private documents (never served from /uploads) ─────────────
router.get('/documents', authenticate, run(async (req) =>
  listings.listDocuments(await actorOf(req), parse(z.coerce.number().int().positive().optional(), req.query.sellerId))));
router.post('/documents', ...auth, raw({ type: ['application/pdf', 'image/jpeg', 'image/png'], limit: '8mb', inflate: false }), run(async (req) => {
  const q = parse(z.object({ docType: z.enum(DOC_TYPES), fileName: z.string().min(1).max(200), vehicleId: z.coerce.number().int().positive().optional() }), req.query);
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw createError(400, 'INVALID_DOCUMENT', 'Attach a PDF, JPEG or PNG');
  return listings.uploadDocument(await actorOf(req), { ...q, mime: req.get('content-type') ?? '', bytes: req.body });
}, 201));
router.get('/documents/:id/download', authenticate, async (req, res, next) => {
  try {
    const { doc, bytes } = await listings.downloadDocument(await actorOf(req), parse(z.string().uuid(), req.params.id));
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': `attachment; filename="${doc.file_name}"` });
    res.type(doc.mime_type).send(bytes);
  } catch (err) { next(err); }
});

export { router as automotiveRoutes };
