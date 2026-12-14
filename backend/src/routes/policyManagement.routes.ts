import { Router, type RequestHandler } from 'express';
import * as c from '../controllers/policyManagement.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
// Never pass licensing decisions through the generic caller-specified approver.
// Keep legacy subjects on their existing handlers and tenant-scope plan reviews.
const planSubject: RequestHandler = async (req, res, next) => {
  const subject = req.method === 'POST' ? req.body?.subject : req.query.subject;
  if (subject === undefined) return next();
  if (subject !== 'LICENSE_PLAN') {
    res.status(400).json({ success: false, error: { code: 'INVALID_SUBJECT' } });
    return;
  }
  try {
    const { licensePolicyReview } = await import('./licensing.routes.js');
    await licensePolicyReview(req, res, next);
  } catch (error) { next(error); }
};
const router = Router();
router.use(authenticate);
router.post('/versions', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createVersion);
router.get('/policies/:policyId/versions', planSubject, c.listVersions);
router.post('/approvals', requireRoles('ADMIN', 'SUPER_ADMIN'), planSubject, c.addApproval);
router.get('/policies/:policyId/approvals', c.listApprovals);
router.post('/enforcements', requireRoles('ADMIN', 'SUPER_ADMIN'), c.recordEnforcement);
router.get('/enforcements', c.listEnforcements);
router.post('/compliance-dashboard', requireRoles('ADMIN', 'SUPER_ADMIN'), c.upsertDashboard);
router.post('/evidence', requireRoles('ADMIN', 'SUPER_ADMIN'), c.attachEvidence);
router.get('/policies/:policyId/evidence', c.listEvidence);
export { router as policyManagementRoutes };
