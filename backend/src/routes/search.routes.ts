import { Router } from 'express';
import * as searchController from '../controllers/search.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';
import { searchUploadLimiter } from '../middleware/rateLimit.middleware.js';

/**
 * Unified WMPC search — ONE router, FIVE modes.
 *
 *   1. text      GET  /search            (catalogue contract, unchanged)
 *                GET  /search/unified    (products + services + vendors)
 *                GET  /search/autocomplete · /search/trending · /search/history
 *   2. voice     POST /search/voice      (browser transcript or recorded audio)
 *   3. image     POST /search/image      (visual match + optional OCR terms)
 *   4. barcode   POST /search/barcode    (identifier → real listing)
 *                POST /search/barcode/decode (photo of a symbol → identifier)
 *                GET  /search/barcode/validate
 *   5. WMPC AI   POST /ai/assistant/turn · /ai/assistant/public/turn
 *                (mounted separately — it reuses these same search services)
 *
 * Every mode returns the SAME result schema and runs through the same catalogue
 * pipeline, so visibility, tenant isolation, regional pricing and listing
 * status behave identically no matter how the query arrived.
 *
 * `GET /search/capabilities` tells clients which modes are genuinely usable;
 * the UI renders a mode's real state instead of a decorative icon.
 */
const router = Router();

// Capability discovery (public, cacheable, contains no secrets).
router.get('/capabilities', searchController.capabilities);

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

// Mode 2 — voice search (browser transcript or recorded audio fallback)
router.post('/voice', searchUploadLimiter, optionalAuthenticate, searchController.voiceSearch);

// Mode 3 — image search (upload a photo → similar products + optional OCR text)
router.post('/image', searchUploadLimiter, optionalAuthenticate, searchController.imageSearchUpload, searchController.imageSearch);

// Mode 4 — barcode / QR search
router.post('/barcode', searchUploadLimiter, optionalAuthenticate, searchController.barcodeSearch);
router.post('/barcode/decode', searchUploadLimiter, optionalAuthenticate, searchController.barcodeImageUpload, searchController.barcodeDecode);
router.get('/barcode/validate', searchController.barcodeValidate);

// Vendor identifier management (the write side of mode 4). A vendor can only
// publish identifiers for their own products; the service enforces ownership
// and runs inside the vendor's tenant context.
router.get('/barcodes', authenticate, requirePermission('products', 'update'), searchController.listProductBarcodes);
router.put('/barcodes', authenticate, requirePermission('products', 'update'), searchController.setProductBarcodes);
router.get('/barcodes/availability', authenticate, requirePermission('products', 'update'), searchController.checkBarcodeAvailability);

// Indexing (vendor/admin)
router.post('/image/index', authenticate, requirePermission('products', 'update'), searchController.indexProductImage);
router.post('/image/reindex', authenticate, requirePermission('admin', 'manage'), searchController.reindexAllImages);

export { router as searchRoutes };
