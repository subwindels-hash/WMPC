import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';
import { integrationCtrl, tenantCtrl, agentCtrl, globalCtrl, fraudCtrl, biCtrl, certCtrl } from '../controllers/enterprisePlatform.controller.js';

const router = Router();
router.use(authenticate);

// Step 274 — Integration Hub
router.get('/integrations', rbac(['ADMIN', 'SUPER_ADMIN']), integrationCtrl.list);
router.post('/integrations', rbac(['ADMIN', 'SUPER_ADMIN']), integrationCtrl.register);
router.patch('/integrations/:code/toggle', rbac(['ADMIN', 'SUPER_ADMIN']), integrationCtrl.toggle);
router.post('/integrations/:code/test', rbac(['ADMIN', 'SUPER_ADMIN']), integrationCtrl.test);
router.get('/integration-categories', integrationCtrl.categories);

// Step 275 — Multi-Tenant
router.post('/organizations', rbac(['ADMIN', 'SUPER_ADMIN']), tenantCtrl.createOrg);
router.get('/organizations', rbac(['ADMIN', 'SUPER_ADMIN']), tenantCtrl.listOrgs);
router.post('/organizations/:orgId/branches', rbac(['ADMIN', 'SUPER_ADMIN']), tenantCtrl.createBranch);
router.post('/organizations/:orgId/members', rbac(['ADMIN', 'SUPER_ADMIN']), tenantCtrl.addMember);

// Step 276 — AI Commerce Agent Ecosystem
router.get('/agent-roles', agentCtrl.roles);
router.post('/agents', rbac(['ADMIN', 'SUPER_ADMIN']), agentCtrl.register);
router.get('/agents', agentCtrl.list);
router.patch('/agents/:id/toggle', rbac(['ADMIN', 'SUPER_ADMIN']), agentCtrl.toggle);

// Step 277 — Global Commerce & Multi-Currency
router.get('/exchange-rates', globalCtrl.rates);
router.post('/currency/convert', globalCtrl.convert);
router.get('/currencies', globalCtrl.currencies);

// Step 278 — Fraud & Risk
router.get('/risk-signals', rbac(['ADMIN', 'SUPER_ADMIN']), fraudCtrl.signals);
router.post('/risk/evaluate', rbac(['ADMIN', 'SUPER_ADMIN']), fraudCtrl.evaluate);

// Step 279 — Business Intelligence
router.get('/bi/executive', rbac(['ADMIN', 'SUPER_ADMIN']), biCtrl.executive);
router.get('/bi/vendor', biCtrl.vendor);

// Step 280 — Certification & DR
router.get('/certification/checklist', rbac(['ADMIN', 'SUPER_ADMIN']), certCtrl.checklist);
router.post('/certification/test/:area', rbac(['ADMIN', 'SUPER_ADMIN']), certCtrl.runTest);
router.get('/disaster-recovery', rbac(['ADMIN', 'SUPER_ADMIN']), certCtrl.drStatus);

export { router as enterprisePlatformRoutes };