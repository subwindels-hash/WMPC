import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import * as controller from '../controllers/realtime.controller.js';

const router = Router();
router.get('/events', authenticate, controller.listEvents);

export { router as realtimeRoutes };
