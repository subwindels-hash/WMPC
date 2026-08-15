import { Router } from 'express';
import * as ctrl from '../controllers/aiAgentEcosystem.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// Agent Registry
router.get('/roles', ctrl.listAgentRoles);
router.post('/agents', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.register);
router.get('/agents', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.list);
router.patch('/agents/:id', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.toggleAgent);

// Agent Tools
router.post('/agents/:agentId/tools', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.addTool);
router.get('/agents/:agentId/tools', ctrl.listTools);

// Agent Memory
router.post('/agents/:agentId/memory/:key', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.saveMemory);
router.get('/agents/:agentId/memory/:key', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getMemory);

// Agent Sessions
router.post('/sessions', ctrl.createSession);
router.get('/sessions', ctrl.listSessions);

// Agent Actions
router.post('/actions', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.recordAction);

// Human Approval
router.post('/approvals', ctrl.requestApproval);
router.get('/approvals', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.listApprovalRequests);
router.patch('/approvals/:id/resolve', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.resolveApproval);

export { router as aiAgentEcosystemRoutes };