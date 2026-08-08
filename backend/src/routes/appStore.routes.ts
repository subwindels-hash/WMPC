
import { Router } from 'express';
import * as c from '../controllers/appStore.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/apps', c.listApps);
router.post('/apps', c.createApp);
router.post('/apps/:id/versions', c.createVersion);
router.post('/apps/:id/install', c.installApp);
router.post('/apps/:id/reviews', c.addReview);
export { router as appStoreRoutes };
