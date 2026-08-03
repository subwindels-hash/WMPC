import { Router } from 'express';
import * as legalController from '../controllers/legal.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public reads
router.get('/documents', legalController.listPublicDocuments);
router.get('/documents/:type', legalController.getActiveDocument);

// Authenticated user acceptance + GDPR
router.use(authenticate);
router.get('/acceptance', legalController.getAcceptanceStatus);
router.post('/accept/:documentId', legalController.acceptDocument);
router.post('/data-requests', legalController.createDataRequest);
router.get('/data-requests', legalController.listMyDataRequests);
router.get('/export-my-data', legalController.exportMyData);

// Admin: publish docs + manage data requests
router.get('/admin/documents', requireRoles('ADMIN', 'SUPER_ADMIN'), legalController.listAllDocuments);
router.post('/admin/documents', requireRoles('ADMIN', 'SUPER_ADMIN'), legalController.publishDocument);
router.get('/admin/data-requests', requireRoles('ADMIN', 'SUPER_ADMIN'), legalController.listAllDataRequests);
router.put('/admin/data-requests/:id/fulfill', requireRoles('ADMIN', 'SUPER_ADMIN'), legalController.fulfillDataRequest);

export { router as legalRoutes };
