
import { Router } from 'express';
import * as c from '../controllers/notificationCenter.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/inbox', c.inbox);
router.post('/inbox/:notificationId/read', c.markRead);
router.get('/templates', c.listTemplates);
router.post('/templates', c.createTemplate);
router.get('/timeline/:entityType/:entityId', c.timeline);
router.post('/timeline/:entityType/:entityId', c.appendTimeline);
export { router as notificationCenterRoutes };
