import { Router } from 'express';
import * as searchController from '../controllers/search.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// Public search
router.get('/', optionalAuthenticate, searchController.search);
router.get('/autocomplete', searchController.autocomplete);
router.get('/trending', searchController.trending);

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
