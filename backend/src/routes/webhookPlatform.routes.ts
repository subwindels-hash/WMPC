import { Router } from 'express';
import * as ctrl from '../controllers/webhookPlatform.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.get('/events', ctrl.getEvents);
router.use(authenticate);

router.get('/subscriptions', ctrl.listMySubs);
router.post('/subscriptions', ctrl.createSub);
router.patch('/subscriptions/:id', ctrl.updateSub);
router.delete('/subscriptions/:id', ctrl.deleteSub);
router.post('/publish', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.publishEvent);
router.get('/admin/subscriptions', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.adminList);

export { router as webhookPlatformRoutes };