import { Router } from 'express';
import * as c from '../controllers/aiWorkforce.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { aiWorkforceLimiter } from '../middleware/rateLimit.middleware.js';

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
router.patch('/agents/:agentType', aiWorkforceLimiter, c.setAgentStatus);
router.put('/agents/:agentType/tools', aiWorkforceLimiter, c.setAgentTool);
router.get('/runtime', c.runtimeStatus);
router.get('/audit', c.auditTrail);

router.get('/tasks', c.listTasks);
router.post('/tasks', aiWorkforceLimiter, c.submitTask);
router.get('/tasks/:id', c.getTask);
router.post('/tasks/:id/approve', aiWorkforceLimiter, c.approveTask);
router.post('/tasks/:id/reject', aiWorkforceLimiter, c.rejectTask);
router.post('/tasks/:id/run', aiWorkforceLimiter, c.runTask);
router.post('/tasks/:id/cancel', aiWorkforceLimiter, c.cancelTask);
router.post('/tasks/:id/summarize', aiWorkforceLimiter, c.summarizeTask);
router.post('/tasks/:id/handoff', aiWorkforceLimiter, c.handoffTask);

router.post('/sessions/:sessionKey/resume', c.resumeSession);

// ---- AI Agent Ecosystem — Phase 2 (goals, collaboration, findings, learning, halt) ----
router.get('/autonomy', c.autonomyOverview);
router.get('/goals', c.listGoals);
router.post('/goals', aiWorkforceLimiter, c.createGoal);
router.get('/goals/:id', c.getGoal);
router.post('/goals/:id/approve', aiWorkforceLimiter, c.approveGoalPlan);
router.post('/goals/:id/reject', aiWorkforceLimiter, c.rejectGoalPlan);
router.post('/goals/:id/run', aiWorkforceLimiter, c.runGoal);
router.post('/goals/:id/cancel', aiWorkforceLimiter, c.cancelGoal);
router.get('/messages', c.listAgentMessages);
router.get('/findings', c.listFindings);
router.post('/findings/:id/resolve', aiWorkforceLimiter, c.resolveFinding);
router.get('/insights', c.learningInsights);
router.post('/sweep', aiWorkforceLimiter, c.runSweep);
router.get('/halt', c.getHalt);
router.post('/halt', aiWorkforceLimiter, c.setHalt);

export { router as aiWorkforceRoutes };
