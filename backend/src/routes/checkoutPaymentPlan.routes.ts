import { Router } from 'express';
import * as controller from '../controllers/checkoutPaymentPlan.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { giftCardRedemptionLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

// §18/§19/§20/§22/§23 — one checkout quote for web, mobile, WhatsApp and
// Telegram. Read-only: no redemption, no debit, safe to call repeatedly.
//
// Rate limited with the gift-card limiter (§42). The quote accepts a gift
// card code and reports the balance it would cover, and being read-only it
// has none of the friction of a real checkout — so without a cap it is a
// cheaper brute-force oracle for codes and PINs than redemption itself.
router.post('/quote', authenticate, giftCardRedemptionLimiter, controller.quote);

export { router as checkoutRoutes };
