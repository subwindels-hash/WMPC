import { Router } from 'express';
import * as c from '../controllers/aiSOC.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));
router.get('/dashboard', c.dashboard);
router.get('/events', c.listEvents);
router.post('/events', c.createEvent);
router.post('/incidents', c.createIncident);
router.put('/incidents/:id/resolve', c.resolveIncident);
router.get('/risk/users/:userId', c.userRisk);
export { router as aiSOCRoutes };
