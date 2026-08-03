import { Router } from 'express';
import * as c from '../controllers/operations.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();

router.use(authenticate);
// Tax (admin)
router.post('/tax/rules', requireRoles('ADMIN', 'SUPER_ADMIN'), c.upsertTax);
router.get('/tax/rules', c.listTax);
// Compliance (admin)
router.post('/compliance/checks', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createCheck);
router.get('/compliance/checks', requireRoles('ADMIN', 'SUPER_ADMIN'), c.listChecks);
router.put('/compliance/checks/:id/resolve', requireRoles('ADMIN', 'SUPER_ADMIN'), c.resolveCheck);
// Procurement
router.post('/suppliers', c.createSupplier);
router.get('/suppliers', c.listSuppliers);
router.post('/procurement', c.createProcurement);
router.get('/procurement', c.listProcurement);
// Certification
router.post('/certification/programs', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createProgram);
router.get('/certification/programs', c.listPrograms);
router.post('/certification/issue', requireRoles('ADMIN', 'SUPER_ADMIN'), c.issueCert);
router.get('/certification/mine', c.myCerts);

export { router as operationsRoutes };
