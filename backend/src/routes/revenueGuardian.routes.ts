import { Router } from 'express';
import * as c from '../controllers/revenueGuardian.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();
// Revenue-recovery data is back-office financial information (outstanding
// balances, at-risk customers, promises, leakage). Every endpoint is now
// administrator-only; previously any authenticated customer could register
// workforce profiles or read the platform dashboard.
router.use(authenticate);
router.use(requireRoles('ADMIN', 'SUPER_ADMIN'));
router.get('/dashboard', c.dashboard);
router.post('/workforce', requireRoles('ADMIN', 'SUPER_ADMIN'), c.registerWorkforce);
router.get('/workforce', c.listWorkforce);
router.post('/profiles', c.upsertProfile);
router.get('/profiles', c.listProfiles);
router.post('/profiles/:customerId/risk', c.updateRisk);
router.post('/cases', c.createCase);
router.get('/cases', c.listCases);
router.patch('/cases/:id', requireRoles('ADMIN', 'SUPER_ADMIN'), c.updateCase);
router.post('/promises', c.createPromise);
router.get('/promises', c.listPromises);
router.post('/promises/monitor', requireRoles('ADMIN', 'SUPER_ADMIN'), c.monitorPromises);
router.post('/activities', c.recordActivity);
router.get('/activities', c.listActivities);
router.post('/leakage', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createLeakage);
router.get('/leakage', c.listLeakage);
router.post('/leakage/:id/resolve', requireRoles('ADMIN', 'SUPER_ADMIN'), c.resolveLeakage);
router.post('/forecasts', requireRoles('ADMIN', 'SUPER_ADMIN'), c.upsertForecast);
router.get('/forecasts', c.listForecasts);
router.post('/aging', requireRoles('ADMIN', 'SUPER_ADMIN'), c.recordAging);
router.get('/aging', c.listAging);
router.post('/config', requireRoles('ADMIN', 'SUPER_ADMIN'), c.upsertConfig);
router.get('/config', c.getConfig);
router.post('/recommendations', c.createRecommendation);
router.get('/recommendations', c.listRecommendations);
router.post('/executive-summaries', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createSummary);
router.get('/executive-summaries', c.listSummaries);
export { router as revenueGuardianRoutes };
