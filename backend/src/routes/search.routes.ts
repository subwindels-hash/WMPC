import { Router } from 'express';
import * as searchController from '../controllers/search.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public, mixed product/service/vendor discovery reuses the catalog search service.
router.get('/unified', optionalAuthenticate, searchController.unifiedSearch);

// Public search (existing response contract retained)
router.get('/', optionalAuthenticate, searchController.search);
router.get('/autocomplete', searchController.autocomplete);
router.get('/trending', searchController.trending);
router.post('/click', optionalAuthenticate, searchController.recordClick);
router.get('/measurement', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), searchController.measurementSummary);

// Session 6 — search history (authenticated)
router.get('/history', authenticate, searchController.recentSearches);
router.delete('/history', authenticate, searchController.clearSearchHistory);

// AI voice search
router.post('/voice', optionalAuthenticate, searchController.voiceSearch);

// AI image search (upload a photo → similar products)
router.post('/image', optionalAuthenticate, searchController.imageSearchUpload, searchController.imageSearch);

// Indexing (vendor/admin)
router.post('/image/index', authenticate, requirePermission('products', 'update'), searchController.indexProductImage);
router.post('/image/reindex', authenticate, requirePermission('admin', 'manage'), searchController.reindexAllImages);

export { router as searchRoutes };
