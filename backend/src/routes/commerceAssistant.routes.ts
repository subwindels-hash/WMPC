import { Router } from 'express';
import * as c from '../controllers/commerceAssistant.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Step 191 — AI Commerce Assistant (Part XVI proper implementation)
// All endpoints require auth; conversations are scoped to the caller
// (ownership enforced in the service layer).
router.post('/sessions', authenticate, c.createSessionHandler);
router.get('/sessions', authenticate, c.listSessionsHandler);
router.get('/sessions/:sessionKey', authenticate, c.getSessionHandler);
router.post('/sessions/:sessionKey/messages', authenticate, c.sendMessageHandler);
router.post('/sessions/:sessionKey/escalate', authenticate, c.escalateHandler);
router.post('/messages/:messageId/feedback', authenticate, c.feedbackHandler);

export { router as commerceAssistantRoutes };
