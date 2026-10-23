import { Router } from 'express';
import * as c from '../controllers/giftCardPublicApi.controller.js';
import { requireDeveloperApi } from '../middleware/developerApiAuth.middleware.js';
import { giftCardRedemptionLimiter } from '../middleware/rateLimit.middleware.js';

// ============================================================
// Gift Card Public API (external developers, API-key authenticated).
//
// Mounted at /gift-cards BEFORE the session-authenticated platform router so
// API-key traffic never trips that router's blanket `authenticate`. Literal
// paths (/transactions, /validate, /redeem) are registered before /:id.
// ============================================================
const router = Router();

/**
 * Non-numeric single-segment paths (…/mine, …/policy, …/cards) belong to the
 * session-authenticated platform router mounted after this one — next('route')
 * hands them over instead of treating them as card ids.
 */
function numericIdOnly(req: { params: { id?: string } }, _res: unknown, next: (arg?: unknown) => void): void {
  if (!/^\d+$/.test(req.params.id ?? '')) return next('route');
  next();
}

router.post('/', requireDeveloperApi('gift_cards:write'), c.issue);
router.get('/transactions', requireDeveloperApi('gift_cards:read'), c.transactions);
router.post('/validate', requireDeveloperApi('gift_cards:read'), c.validateCard);
router.post('/redeem', requireDeveloperApi('gift_cards:redeem'), giftCardRedemptionLimiter, c.redeem);
// :id is guarded by numericIdOnly so platform router literals (/mine, /policy,
// /cards, /templates, …) fall through to the session-authenticated router.
router.get('/:id', numericIdOnly, requireDeveloperApi('gift_cards:read'), c.getCard);
router.get('/:id/balance', numericIdOnly, requireDeveloperApi('gift_cards:read'), c.balance);
router.post('/:id/cancel', numericIdOnly, requireDeveloperApi('gift_cards:write'), c.cancel);

export { router as giftCardPublicApiRoutes };
