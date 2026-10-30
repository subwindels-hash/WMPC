import { Router } from 'express';
import * as controller from '../controllers/aiAssistant.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { assistantTurnLimiter } from '../middleware/rateLimit.middleware.js';

/**
 * WMPC platform assistant — the single AI entry point shared by web and mobile.
 *
 * It is grounded on the same search/business services the UI calls, keeps
 * per-user history only for authenticated users, and executes consequential
 * actions only through the explicit confirmation endpoint below.
 */
const router = Router();

router.get('/health', controller.health);
router.get('/capabilities', controller.capabilities);

// Guests: read-only discovery answers, never persisted, never account data.
router.post('/public/turn', assistantTurnLimiter, controller.publicTurn);
// Voice / image / barcode intake → the same grounded pipeline (read-only).
router.post('/public/multimodal/turn', assistantTurnLimiter, controller.multimodalTurn);

// Authenticated: grounded answers + synced history for authorized users.
router.post('/turn', assistantTurnLimiter, authenticate, controller.turn);
router.get('/sessions', authenticate, controller.sessions);
router.get('/sessions/:id', authenticate, controller.sessionHistory);
router.post('/sessions/:id/messages/:messageId/confirm', authenticate, controller.confirm);
router.get('/preferences', authenticate, controller.preferences);
router.post('/preferences', authenticate, controller.setPreferences);
router.delete('/history', authenticate, controller.clearHistory);

// Retention enforcement (ops/admin).
router.post('/retention/purge', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), controller.retentionPurge);

export { router as aiAssistantRoutes };
