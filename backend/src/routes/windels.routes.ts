import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import * as c from '../controllers/windels.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import {
  authenticateWindelsService,
  requireCapability,
  windelsCorrelation,
  windelsTenantUserGuard,
} from '../middleware/windels.auth.middleware.js';
import { toWindelsError } from '../services/windels/windels.errors.js';

const router = Router();

// ---- WINDELS-specific rate limits (per category) ----
const tokenLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100, standardHeaders: true, legacyHeaders: false });
const searchLimiter = rateLimit({ windowMs: 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false });
const cartLimiter = rateLimit({ windowMs: 60 * 1000, max: 90, standardHeaders: true, legacyHeaders: false });
// Financial operations get stricter protection.
const checkoutLimiter = rateLimit({ windowMs: 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });
const paymentLimiter = rateLimit({ windowMs: 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });
const giftLimiter = rateLimit({ windowMs: 60 * 1000, max: 40, standardHeaders: true, legacyHeaders: false });

// Correlation across every WINDELS request (request_id / correlation_id).
router.use(windelsCorrelation);

// ---- Public token endpoint (client_credentials grant) ----
router.post('/auth/token', tokenLimiter, c.serviceToken);

// ---- Admin / Super Admin setup ----
router.post('/admin/register', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.registerService);
router.post('/admin/webhook', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.configureWebhook);
router.get('/admin/profile', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.profile);
router.get('/admin/health', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.health);
router.post('/admin/replay', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.replayEvents);

// ---- Service-authenticated commerce endpoints ----
const svc = [authenticateWindelsService, windelsTenantUserGuard];

router.get('/catalog/search', ...svc, requireCapability('search:read'), searchLimiter, c.search);
router.get('/catalog/products/:id', ...svc, requireCapability('catalog:read'), searchLimiter, c.productDetail);
router.get('/cart', ...svc, requireCapability('cart:read'), cartLimiter, c.cart);
router.post('/cart/items', ...svc, requireCapability('cart:write'), cartLimiter, c.cartAdd);
router.patch('/cart/items/:productId', ...svc, requireCapability('cart:write'), cartLimiter, c.cartUpdate);
router.delete('/cart/items/:productId', ...svc, requireCapability('cart:write'), cartLimiter, c.cartRemove);
router.delete('/cart', ...svc, requireCapability('cart:write'), cartLimiter, c.cartClear);
router.post('/checkout', ...svc, requireCapability('checkout:create'), checkoutLimiter, c.checkoutCreate);
router.get('/checkout/:orderId', ...svc, requireCapability('checkout:read'), checkoutLimiter, c.checkoutGet);
router.get('/payment/methods', ...svc, requireCapability('payment_methods:read'), paymentLimiter, c.paymentMethods);
router.post('/payment/initiate', ...svc, requireCapability('checkout:create'), paymentLimiter, c.paymentInitiate);
router.get('/payment/status', ...svc, requireCapability('payment_status:read'), paymentLimiter, c.paymentStatus);
router.get('/gift-cards/validate', ...svc, requireCapability('giftcard:validate'), giftLimiter, c.giftValidate);
router.post('/gift-cards/apply', ...svc, requireCapability('giftcard:apply'), giftLimiter, c.giftApply);
router.get('/gift-cards/transactions', ...svc, requireCapability('giftcard:validate'), giftLimiter, c.giftTransactions);
router.get('/orders', ...svc, requireCapability('orders:read'), c.orders);
router.get('/orders/:orderId', ...svc, requireCapability('orders:read'), c.orderDetail);
router.get('/orders/:orderId/items', ...svc, requireCapability('orders:read'), c.orderItems);
router.get('/orders/:orderId/status', ...svc, requireCapability('orders:read'), c.orderStatus);
router.get('/orders/:orderId/tracking', ...svc, requireCapability('tracking:read'), c.tracking);
router.post('/refunds', ...svc, requireCapability('refund:request'), paymentLimiter, c.refundRequest);
router.get('/refunds/:orderId', ...svc, requireCapability('refund:request'), c.refundStatus);
router.get('/customer/context', ...svc, requireCapability('customer_context:read'), c.customerContext);

// ---- Standardized WINDELS error contract (includes request/correlation id) ----
router.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  const mapped = toWindelsError(err);
  res.status(mapped.statusCode).json({
    success: false,
    error: { code: mapped.code, message: mapped.message, ...(mapped.details ? { details: mapped.details } : {}) },
    meta: {
      request_id: (req as Request & { requestId?: string }).requestId,
      correlation_id: req.correlationId,
    },
  });
});

export { router as windelsRoutes };
