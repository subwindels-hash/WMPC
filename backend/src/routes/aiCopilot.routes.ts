import { Router } from 'express';
import * as c from '../controllers/aiCopilot.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);
router.get('/sessions', c.listSessions);
router.post('/sessions', c.createSession);
router.get('/sessions/:sessionId/messages', c.history);
router.post('/sessions/:sessionId/messages', c.sendMessage);

export { router as aiCopilotRoutes };
