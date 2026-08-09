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
// Session 13 Deep Batch 2 — agents, feeds, predictions, responses, profiles, reports
router.get('/agents', c.listAgents);
router.post('/agents', c.spawnAgent);
router.post('/agents/:id/heartbeat', c.heartbeatAgent);
router.post('/agents/:id/retire', c.retireAgent);
router.get('/feeds', c.listFeeds);
router.post('/feeds', c.registerFeed);
router.put('/feeds/:id/update', c.updateFeed);
router.get('/predictions', c.listPredictions);
router.post('/predictions', c.createPrediction);
router.post('/responses', c.executeResponse);
router.post('/behavior-profiles', c.upsertBehavior);
router.post('/device-profiles', c.upsertDevice);
router.get('/reports', c.listReports);
router.post('/reports', c.generateReport);
export { router as aiSOCRoutes };
