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
// Mark-all-read had a controller and a working service method
// (`markAllNotificationsRead`) but no route, so the bulk action was
// unreachable over HTTP while its single-notification sibling below worked.
// Mirrors the existing POST /archive-all bulk convention.
router.post('/read-all', notificationController.markAllRead);
router.put('/:id/read', notificationController.markRead);
router.delete('/:id', notificationController.deleteNotification);

export { router as notificationRoutes };
