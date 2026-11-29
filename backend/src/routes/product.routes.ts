import { Router } from 'express';
import * as productController from '../controllers/product.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import * as productReactions from '../controllers/productReaction.controller.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';
import { upload } from '../middleware/upload.middleware.js';

const router = Router();

// Public
router.get('/', optionalAuthenticate, productController.listProducts);
router.get('/categories', productController.listCategories);
router.get('/categories/manage', authenticate, requireRoles('SUPER_ADMIN'), productController.listManagedCategories);
router.get('/compare', productController.compareProducts);
router.get('/compare/saved', authenticate, productController.getSavedComparison);
router.post('/compare/saved', authenticate, productController.addSavedComparison);
router.delete('/compare/saved/:productId', authenticate, productController.removeSavedComparison);
router.get('/reactions', optionalAuthenticate, productReactions.listReactions);
router.get('/:id/reactions', optionalAuthenticate, productReactions.getReactions);
// Other sellers offering the same product (verified GTIN or brand + model match).
router.get('/:id/offers', productController.getProductOffers);
router.get('/:id/questions', productController.listProductQuestions);
router.post('/:id/questions', authenticate, productController.askProductQuestion);
router.post('/:id/questions/:questionId/answers', authenticate, productController.answerProductQuestion);
router.put('/:id/reaction', authenticate, productReactions.setReaction);
router.get('/:id', optionalAuthenticate, productController.getProduct);

// Vendor (product management)
router.post('/', authenticate, requirePermission('products', 'create'), productController.createProduct);
router.post('/bulk-csv', authenticate, requirePermission('products', 'create'), productController.bulkUploadCsv);
// One image or video file for a product being posted; returns its URL to add to the product's media.
router.post('/media-upload', authenticate, requirePermission('products', 'create'), upload.single('file'), productController.uploadProductMedia);
router.put('/:id', authenticate, requirePermission('products', 'update'), productController.updateProduct);
router.delete('/:id', authenticate, requirePermission('products', 'delete'), productController.deleteProduct);

// Admin (categories)
router.post('/categories', authenticate, requireRoles('SUPER_ADMIN'), productController.createCategory);
router.patch('/categories/:id', authenticate, requireRoles('SUPER_ADMIN'), productController.updateCategory);

export { router as productRoutes };
