import { Router } from 'express';
import * as controller from '../controllers/visualBuilder.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { upload } from '../middleware/upload.middleware.js';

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
router.get('/chrome', optionalAuthenticate, controller.renderChrome);
router.get('/popups', optionalAuthenticate, controller.listPopups);
// Storefront-wide document search — published documents only (B3).
router.get('/search', controller.searchStorefront);
// A visitor reporting a goal completion or submitting a storefront form is unauthenticated by nature.
router.post('/experiments/:id/convert', optionalAuthenticate, controller.recordConversion);
router.post('/forms/:id/submit', optionalAuthenticate, controller.submitPublicForm);
router.post('/newsletter/subscribe', controller.subscribeNewsletter);

router.use(authenticate);

// Editor metadata & vendor catalogue
router.get('/widgets', controller.widgetCatalog);
router.get('/catalog', controller.vendorCatalog);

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

// Whole-store design bundles (B3): one JSON bundle of every document,
// component and the theme of a storefront.
router.get('/design/export', controller.exportDesign);
router.post('/design/import', controller.importDesign);

// Media library
router.get('/media', controller.listMedia);
router.get('/media/folders', controller.listMediaFolders);
router.post('/media', upload.single('file'), controller.uploadMedia);
router.patch('/media/:id', controller.updateMedia);
router.delete('/media/:id', controller.deleteMedia);

// Visual form designer
router.get('/forms', controller.listForms);
router.put('/forms', controller.saveForm);
router.get('/forms/:id/submissions', controller.formSubmissions);

// Document A/B testing
router.get('/experiments', controller.listExperiments);
router.post('/experiments', controller.createExperiment);
router.patch('/experiments/:id', controller.setExperimentStatus);

// Reusable components + global design system
router.get('/components', controller.listComponents);
router.put('/components', controller.saveComponent);
router.delete('/components/:id', controller.deleteComponent);
router.get('/theme', controller.getTheme);
router.put('/theme', controller.saveTheme);

export { router as visualBuilderRoutes };
export default router;
