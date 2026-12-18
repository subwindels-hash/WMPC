// ============================================================
// Session 40 — customer identity, Security PIN and payout-destination routes.
//
// Mounted at `/api/v1/account-security`. Every handler is owner-scoped (no
// target user id is ever accepted) and the high-risk ones require a
// purpose-bound step-up token obtained from `POST /step-up`.
// ============================================================

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as c from '../controllers/accountSecurity.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

/** PIN/PIN-reveal limiter: a 4-digit factor must never be brute-forceable. */
const pinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.SECURITY_PIN_RATE_LIMIT_MAX) || 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'SECURITY_PIN_RATE_LIMIT', message: 'Too many Security PIN attempts, please try again later' },
  },
  keyGenerator: (req) => (req.user?.userId ? `pin:${req.user.userId}` : `pin:${req.ip ?? 'unknown'}`),
});

const stepUpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.SECURITY_STEP_UP_RATE_LIMIT_MAX) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'STEP_UP_RATE_LIMIT', message: 'Too many re-authentication attempts, please try again later' },
  },
  keyGenerator: (req) => (req.user?.userId ? `stepup:${req.user.userId}` : `stepup:${req.ip ?? 'unknown'}`),
});

const previousAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.PREVIOUS_ACCOUNT_RATE_LIMIT_MAX) || 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'PREVIOUS_ACCOUNT_RATE_LIMIT', message: 'Too many verification attempts. Please try again later.' },
  },
  keyGenerator: (req) => (req.user?.userId ? `previous-account:${req.user.userId}` : `previous-account:${req.ip ?? 'unknown'}`),
});

const router = Router();
router.use(authenticate);

// Identity — Customer ID + username.
router.get('/me', c.myIdentity);
router.post('/username', c.changeMyUsername);
router.get('/status', c.mySecurityStatus);

// Re-authentication for high-risk actions.
router.post('/step-up', stepUpLimiter, c.issueStepUp);

// Security PIN — an additional factor, never standalone authentication.
router.get('/pin', pinLimiter, c.myPinStatus);
router.post('/pin/reveal', pinLimiter, c.revealMyPin);
router.post('/pin/verify', pinLimiter, c.verifyMyPin);

// Previous destination is revealed only as a masked hint. The full value is
// accepted by this single endpoint for protected, server-side comparison.
router.get('/previous-payout-account', c.myPreviousPayoutAccount);
router.post('/previous-payout-account/verify', previousAccountLimiter, c.verifyMyPreviousPayoutAccount);

// Payout destination verification (owner side).
router.get('/payout-destinations', c.myDestinationChanges);
router.get('/payout-destinations/:changeUid', c.myDestinationChange);
router.post('/payout-destinations/:changeUid/verify-identity', c.verifyDestinationIdentity);
router.post('/payout-destinations/:changeUid/verify-ownership', c.verifyDestinationOwnership);

export { router as accountSecurityRoutes };
