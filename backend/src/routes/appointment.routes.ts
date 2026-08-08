import { Router } from 'express';
import * as c from '../controllers/appointment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);
router.get('/vendor', c.listVendor);
router.get('/vendor/:productId', c.listVendor);
router.get('/my/upcoming', c.upcoming);
router.post('/:productId/book', c.book);
router.post('/:id/reschedule', c.reschedule);
router.post('/:id/cancel', c.cancel);

export { router as appointmentRoutes };
