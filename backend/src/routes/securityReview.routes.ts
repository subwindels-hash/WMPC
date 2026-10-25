// ============================================================
// Session 40 — Security & Payout Review Center, support verification,
// administrative account sessions, audit trail and staff-role assignment.
//
// Mounted at `/api/v1/security-review`. Every route is gated by
// `requireCapability`, which re-reads the role from the database on each
// request and records denials in the immutable audit trail.
//
// `requireRoles` is deliberately NOT used as the primary control here: the
// capability matrix is narrower than "is an admin" (CONTROL_ADMIN can read but
// never decide), and it is the matrix that encodes segregation of duties.
// ============================================================

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as c from '../controllers/securityReview.controller.js';
import * as pinC from '../controllers/adminPinVerification.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import {
  guardSupportSession,
  requireCapability,
  requireStepUp,
} from '../middleware/security.middleware.js';

const supportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'SUPPORT_RATE_LIMIT', message: 'Too many support verification requests' },
  },
  keyGenerator: (req) => (req.user?.userId ? `support:${req.user.userId}` : `support:${req.ip ?? 'unknown'}`),
});

const router = Router();
router.use(authenticate);

// ---- Review center (read) -------------------------------------------
router.get('/', requireCapability('security.review.view'), c.getReviewCenter);
router.get('/holds', requireCapability('security.review.view'), c.listPaymentHolds);

// ---- Immutable audit trail ------------------------------------------
router.get('/audit', requireCapability('security.audit.view'), c.listAuditTrail);
router.post('/audit/verify', requireCapability('security.audit.verify'), c.verifyAuditTrail);

// ---- Decisions (segregation of duties enforced here AND in the service) ---
router.post('/destinations/:changeUid/decision', requireCapability('security.destination.decide'), c.decideDestination);
router.post('/holds/:holdUid/decision', requireCapability('security.hold.decide'), c.decideHold);
router.post('/protection/trigger', requireCapability('security.hold.decide'), c.triggerProtection);

// ---- Support verification -------------------------------------------
router.post('/support/locate', supportLimiter, requireCapability('security.support.verify'), c.locateForSupport);
router.post('/support/challenges', supportLimiter, requireCapability('security.support.verify'), c.createChallenge);
router.post('/support/challenges/:challengeUid/verify', supportLimiter, requireCapability('security.support.verify'), c.submitChallenge);

// ---- Administrative account sessions --------------------------------
// Starting a session needs documented reason + case + a verified one-time
// challenge; a fresh re-authentication (step-up) is required as well.
router.post(
  '/support/sessions',
  supportLimiter,
  requireCapability('security.support.session.start'),
  requireStepUp('SUPPORT_SESSION_START'),
  c.startSession,
);
router.get('/support/sessions', requireCapability('security.review.view'), c.listSessions);
router.post('/support/sessions/:sessionUid/end', requireCapability('security.support.session.revoke'), c.endSession);
router.get(
  '/support/sessions/account/:area',
  requireCapability('security.review.view'),
  // Attaches the session when the header is present; every blocked action is
  // refused by the service-level allow-list below.
  guardSupportSession(),
  c.readSupportAccount,
);

// ---- Administrator Security PIN Verification (verification-only) ----
router.post('/pin/status', requireCapability('security.pin.verify'), requireStepUp('ADMIN_PIN_VERIFY'), pinC.getPinStatus);
router.post('/pin/verify', requireCapability('security.pin.verify'), requireStepUp('ADMIN_PIN_VERIFY'), pinC.verifyPin);
router.post('/pin/challenge', supportLimiter, requireCapability('security.pin.challenge'), pinC.createPinChallenge);
router.post('/pin/challenge/:challengeUid/verify', supportLimiter, requireCapability('security.pin.challenge'), pinC.verifyPinChallenge);

// ---- Staff role assignment (SUPER_ADMIN only) ------------------------
router.post('/staff/role', requireCapability('security.role.manage'), c.assignStaffRole);

export { router as securityReviewRoutes };
