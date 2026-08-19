import { Router } from 'express';
import * as controller from '../controllers/visualBuilder.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';

// ============================================================
// Mounted at /api/v1/builder.
//
// Note there is NO requireRoles() gate on the editor routes: the builder's
// permission model is richer than a role list (a merchant may edit their own
// storefront but not another's, marketplace-wide documents are admin-owned,
// custom CSS is developer-only). Authorization therefore happens inside the
// service against the resolved actor — one rule set, server-side, always.
// ============================================================

const router = Router();

// Public storefront render — published documents only.
router.get('/render', optionalAuthenticate, controller.renderPublished);

router.use(authenticate);

// Editor metadata
router.get('/widgets', controller.widgetCatalog);

// Documents
router.get('/documents', controller.listDocuments);
router.post('/documents', controller.createDocument);
router.get('/documents/:id', controller.getDocument);
router.put('/documents/:id', controller.saveDraft);
router.delete('/documents/:id', controller.deleteDocument);
router.post('/documents/:id/validate', controller.validateDraft);
router.post('/documents/:id/publish', controller.publishDocument);
router.post('/documents/:id/unpublish', controller.unpublishDocument);
router.get('/documents/:id/preview', controller.previewDocument);
router.get('/documents/:id/versions', controller.listVersions);
router.post('/documents/:id/versions/:versionId/restore', controller.restoreVersion);
router.get('/documents/:id/export', controller.exportDocument);
router.post('/documents/import', controller.importDocument);

// Reusable components + global design system
router.get('/components', controller.listComponents);
router.put('/components', controller.saveComponent);
router.get('/theme', controller.getTheme);
router.put('/theme', controller.saveTheme);

export { router as visualBuilderRoutes };
export default router;
