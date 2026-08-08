
import { Router } from 'express';
import * as c from '../controllers/communityPlatform.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/groups', c.createGroup);
router.post('/events', c.createEvent);
export { router as communityPlatformRoutes };
