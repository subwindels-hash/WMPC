import { Router } from 'express';
import * as c from '../controllers/financialEvents.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);
router.get('/', c.listEvents);
router.get('/dashboard', c.dashboard);
router.get('/consumers', c.consumers);
router.get('/:id', c.getEvent);
router.post('/:id/replay', requireRoles('ADMIN', 'SUPER_ADMIN'), c.replay);

export { router as financialEventsRoutes };
