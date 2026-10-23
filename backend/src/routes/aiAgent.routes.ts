import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import * as controller from '../controllers/aiAgent.controller.js';

const router = Router();
// Website-wide read-only concierge: no session, tools, database, or private data.
router.post('/public/messages', controller.publicMessage);
router.get('/runtime/health', authenticate, controller.health);
router.get('/tools', authenticate, controller.tools);
router.get('/sessions', authenticate, controller.listSessions);
router.post('/sessions', authenticate, controller.createSession);
router.get('/sessions/:sessionId/messages', authenticate, controller.history);
router.post('/sessions/:sessionId/messages', authenticate, controller.sendMessage);
router.post('/sessions/:sessionId/messages/:messageId/approve', authenticate, controller.approve);
// The prepared-booking action advertises the /confirm endpoint; keep both
// names for the same confirmation-gated approval.
router.post('/sessions/:sessionId/messages/:messageId/confirm', authenticate, controller.approve);

export { router as aiAgentRoutes };
