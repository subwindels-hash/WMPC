import { Router } from 'express';
import * as notificationController from '../controllers/notification.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', notificationController.getMyNotifications);
router.get('/history', notificationController.history);
router.post('/archive-all', notificationController.archiveAll);
router.put('/:id/archive', notificationController.archive);
router.put('/:id/unarchive', notificationController.unarchive);
router.get('/preferences', notificationController.getPreferences);
router.put('/preferences', notificationController.updatePreference);
router.put('/:id/read', notificationController.markRead);
router.delete('/:id', notificationController.deleteNotification);

export { router as notificationRoutes };
