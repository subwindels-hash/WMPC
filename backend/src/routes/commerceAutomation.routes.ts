import { Router } from 'express';
import * as ctrl from '../controllers/commerceAutomation.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// Discovery endpoints (available triggers, actions, templates)
router.get('/triggers', ctrl.getTriggers);
router.get('/actions', ctrl.getActions);
router.get('/templates', ctrl.getTemplates);

// Automation rules CRUD
router.get('/rules', ctrl.listRules);
router.post('/rules', rbac(['ADMIN', 'SUPER_ADMIN', 'VENDOR']), ctrl.createRule);
router.patch('/rules/:id/toggle', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.toggleRule);
router.post('/rules/from-template', rbac(['ADMIN', 'SUPER_ADMIN', 'VENDOR']), ctrl.createFromTemplate);

// Execution runs
router.get('/runs', ctrl.listRuns);
router.post('/runs/:id/retry', ctrl.retryRun);

// Logs
router.get('/workflows/:workflowId/logs', ctrl.getLogs);

export { router as commerceAutomationRoutes };