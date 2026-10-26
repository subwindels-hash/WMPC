import { Router } from 'express';
import * as c from '../controllers/accessibilityFramework.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();
// Admin console: listAccessibilityAudits spans tenants (platform context),
// so both routes are restricted to admins. The public /accessibility page
// tolerates 403s (its fetch fails silently for non-admins).
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));
router.post('/audits', c.createAudit);
router.get('/audits', c.listAudits);
export { router as accessibilityFrameworkRoutes };
