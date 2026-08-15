import { Router } from 'express';
import * as ctrl from '../controllers/advancedSearch.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// ---- Semantic / Natural-Language Search ----
router.get('/semantic', optionalAuthenticate, ctrl.semanticSearchHandler);

// ---- Similar Products ----
router.get('/similar/:productId', optionalAuthenticate, ctrl.getSimilarProducts);

// ---- Frequently Purchased Together ----
router.get('/frequently-purchased/:productId', optionalAuthenticate, ctrl.getFrequentlyPurchased);

// ---- Related Products ----
router.get('/related/:productId', optionalAuthenticate, ctrl.getRelatedProducts);
router.post('/related', authenticate, ctrl.createRelatedProduct);
router.delete('/related/:id', authenticate, ctrl.removeRelatedProduct);
router.get('/related/:productId/by-type', optionalAuthenticate, ctrl.getAllRelatedByType);

// ---- Search Metadata ----
router.get('/metadata/:productId', optionalAuthenticate, ctrl.getSearchMetadata);
router.patch('/metadata/:productId', authenticate, ctrl.updateSearchMetadata);

// ---- Personalized Search ----
router.get('/personalized', authenticate, ctrl.personalizedSearchHandler);

// ---- Background Jobs (admin only) ----
router.post('/reindex/embeddings', authenticate, requirePermission('admin', 'manage'), ctrl.reindexAllEmbeddings);
router.post('/reindex/similar', authenticate, requirePermission('admin', 'manage'), ctrl.recalcAllSimilar);
router.post('/reindex/freq-purchased', authenticate, requirePermission('admin', 'manage'), ctrl.recalcAllFreqPurchased);

export { router as advancedSearchRoutes };