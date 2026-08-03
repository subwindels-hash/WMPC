import { Router } from 'express';
import * as productController from '../controllers/product.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// Public
router.get('/', productController.listProducts);
router.get('/categories', productController.listCategories);
router.get('/:id', productController.getProduct);

// Vendor (product management)
router.post('/', authenticate, requirePermission('products', 'create'), productController.createProduct);
router.post('/bulk-csv', authenticate, requirePermission('products', 'create'), productController.bulkUploadCsv);
router.put('/:id', authenticate, requirePermission('products', 'update'), productController.updateProduct);
router.delete('/:id', authenticate, requirePermission('products', 'delete'), productController.deleteProduct);

// Admin (categories)
router.post('/categories', authenticate, requirePermission('products', 'create'), productController.createCategory);

export { router as productRoutes };
