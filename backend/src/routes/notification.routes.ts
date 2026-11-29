import { Router } from 'express';
import * as notificationController from '../controllers/notification.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', notificationController.getMyNotifications);
router.post('/read-all', notificationController.markAllRead);
router.post('/archive-all', notificationController.archiveAll);
router.get('/history', notificationController.history);
router.get('/preferences', notificationController.getPreferences);
router.put('/preferences', notificationController.updatePreference);
router.get('/push/public-key', notificationController.getPushPublicKey);
router.get('/push/subscriptions', notificationController.listPushSubscriptions);
router.post('/push/subscribe', notificationController.registerPushSubscription);
router.delete('/push/subscriptions/:id', notificationController.removePushSubscription);
router.post('/push/test', notificationController.sendTestPush);
router.put('/:id/read', notificationController.markRead);
router.post('/:id/read', notificationController.markRead);
router.post('/:id/archive', notificationController.archive);
router.post('/:id/unarchive', notificationController.unarchive);
router.delete('/:id', notificationController.deleteNotification);

export { router as notificationRoutes };
