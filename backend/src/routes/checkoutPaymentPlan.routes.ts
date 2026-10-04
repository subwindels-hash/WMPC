import { Router } from 'express';
import * as controller from '../controllers/checkoutPaymentPlan.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// §18/§19/§20/§22/§23 — one checkout quote for web, mobile, WhatsApp and
// Telegram. Read-only: no redemption, no debit, safe to call repeatedly.
router.post('/quote', authenticate, controller.quote);

export { router as checkoutRoutes };
