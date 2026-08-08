
import { Router } from 'express';
import * as c from '../controllers/customer360.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/profiles/:userId', c.getProfile);
router.get('/profiles/:userId/timeline', c.timeline);
router.post('/support-tickets', c.createTicket);
router.post('/churn/:userId', c.churn);
export { router as customer360Routes };
