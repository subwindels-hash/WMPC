import { Router } from 'express';
import * as c from '../controllers/aiWorkforce.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

// ============================================================
// WMPC Native AI Workforce — admin orchestration API
//
// Every endpoint is a real backend operation: tasks persist in
// ai_agent_tasks, approvals are attributed, audit rows are written.
// There is no simulated state and no UI-only control.
//
// Tenant scope comes from the ambient request context (X-Tenant-ID)
// and is enforced again by RLS on every table. Only platform admins
// reach this surface; the service re-reads the role from the database
// before approving or rejecting anything.
// ============================================================

const router = Router();

router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.get('/overview', c.overview);
router.get('/runtime', c.runtimeStatus);
router.get('/audit', c.auditTrail);

router.get('/tasks', c.listTasks);
router.post('/tasks', c.submitTask);
router.get('/tasks/:id', c.getTask);
router.post('/tasks/:id/approve', c.approveTask);
router.post('/tasks/:id/reject', c.rejectTask);
router.post('/tasks/:id/run', c.runTask);
router.post('/tasks/:id/cancel', c.cancelTask);
router.post('/tasks/:id/summarize', c.summarizeTask);
router.post('/tasks/:id/handoff', c.handoffTask);

router.post('/sessions/:sessionKey/resume', c.resumeSession);

export { router as aiWorkforceRoutes };
