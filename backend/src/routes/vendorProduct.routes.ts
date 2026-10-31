import { Router } from 'express';
import multer from 'multer';
import * as c from '../controllers/vendorProduct.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';
import { upload } from '../middleware/upload.middleware.js';
import { createError } from '../middleware/errorHandler.js';
import type { RequestHandler } from 'express';

/** In-memory upload for the image pipeline / spreadsheet imports (processed, never stored raw). */
function memoryUpload(maxMb: number): RequestHandler {
  const single = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxMb * 1024 * 1024, files: 1 } }).single('file');
  return (req, res, next) => {
    single(req, res, (error: unknown) => {
      if (!error) return next();
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        return next(createError(413, 'UPLOAD_TOO_LARGE', `Files must be ${maxMb} MB or smaller.`));
      }
      return next(error instanceof Error ? createError(400, 'UPLOAD_FAILED', error.message) : error);
    });
  };
}

const router = Router();
router.use(authenticate);

// Catalogue reference data (any authenticated vendor surface)
router.get('/categories/tree', c.categories);
router.get('/categories/:categoryId/attributes', c.categoryAttributes);
router.get('/limits', c.limits);
router.get('/capabilities', c.mediaCapabilities);

// Dashboard + owner catalogue
router.get('/stats', requirePermission('products', 'read'), c.stats);
router.get('/', requirePermission('products', 'read'), c.list);
router.post('/', requirePermission('products', 'create'), c.save);
router.post('/bulk', requirePermission('products', 'update'), c.bulk);
router.get('/drafts', requirePermission('products', 'read'), c.listDrafts);
router.post('/drafts', requirePermission('products', 'create'), c.saveDraft);
router.get('/drafts/:id', requirePermission('products', 'read'), c.getDraft);
router.delete('/drafts/:id', requirePermission('products', 'delete'), c.deleteDraft);
router.post('/variations/combinations', requirePermission('products', 'create'), c.variationCombinations);

// Media
router.get('/media', requirePermission('products', 'read'), c.mediaLibrary);
router.post('/media/upload-image', requirePermission('products', 'create'), memoryUpload(25), c.uploadImage);
router.post('/media/crop-image', requirePermission('products', 'create'), memoryUpload(25), c.cropImage);
router.post('/media/remove-background', requirePermission('products', 'create'), memoryUpload(25), c.removeBg);
router.post('/media/upload-file', requirePermission('products', 'create'), upload.single('file'), c.uploadFile);
router.patch('/media/:mediaId', requirePermission('products', 'update'), c.updateMedia);
router.delete('/media/:mediaId', requirePermission('products', 'delete'), c.deleteMedia);

// Warehouses (multi-location inventory — existing warehouse engine)
router.get('/warehouses', requirePermission('products', 'read'), c.listWarehouses);
router.post('/warehouses', requirePermission('products', 'create'), c.createWarehouse);
router.get('/warehouses/stock', requirePermission('products', 'read'), c.warehouseStock);
router.post('/warehouses/stock', requirePermission('products', 'update'), c.upsertWarehouseStock);
router.get('/warehouses/transfers', requirePermission('products', 'read'), c.listTransfers);
router.post('/warehouses/transfers', requirePermission('products', 'update'), c.createTransfer);
router.post('/warehouses/transfers/:transferId/complete', requirePermission('products', 'update'), c.completeTransfer);

// Analytics, reviews, promotions
router.get('/analytics/overview', requirePermission('products', 'read'), c.analytics);
router.get('/reviews', requirePermission('products', 'read'), c.reviews);
router.post('/reviews/:reviewId/reply', requirePermission('products', 'update'), c.replyReview);
router.get('/promotions', requirePermission('products', 'read'), c.listPromotions);
router.post('/promotions', requirePermission('products', 'create'), c.createPromotion);

// Tools
router.post('/seo/suggest', requirePermission('products', 'create'), c.seoSuggest);
router.post('/ai/assist', requirePermission('products', 'create'), c.aiAssist);
router.get('/barcode/:code', requirePermission('products', 'read'), c.barcodeLookup);

// Import / export / catalogue sync
router.get('/import/template', c.importTemplate);
router.get('/import/jobs', requirePermission('products', 'read'), c.listJobs);
router.post('/import', requirePermission('products', 'create'), memoryUpload(15), c.startImport);
router.get('/import/jobs/:jobId', requirePermission('products', 'read'), c.getJob);
router.post('/import/jobs/:jobId/confirm', requirePermission('products', 'create'), c.confirmImport);
router.post('/export', requirePermission('products', 'read'), c.exportProducts);
router.post('/sync', requirePermission('products', 'create'), c.startSync);

// Single-product operations (declared last so literals above win)
router.get('/:id', requirePermission('products', 'read'), c.detail);
router.post('/:id/duplicate', requirePermission('products', 'create'), c.duplicate);
router.post('/:id/publish', requirePermission('products', 'update'), c.publish);
router.get('/:id/publish-check', requirePermission('products', 'read'), c.publishCheck);
router.post('/:id/media/reorder', requirePermission('products', 'update'), c.reorderMedia);
router.post('/:id/inventory/adjust', requirePermission('products', 'update'), c.adjustInventory);
router.get('/:id/inventory/history', requirePermission('products', 'read'), c.inventoryHistoryHandler);

export { router as vendorProductRoutes };
