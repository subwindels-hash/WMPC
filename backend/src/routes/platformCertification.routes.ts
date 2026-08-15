import { Router } from 'express';
import * as ctrl from '../controllers/platformCertification.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// Certification checklist & tests
router.get('/checklist', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getChecklist);
router.post('/test/:area', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.runTest);

// Disaster recovery status
router.get('/disaster-recovery', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getDrStatus);

export { router as platformCertificationRoutes };