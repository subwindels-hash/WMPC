import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';
import { verifiedImageUpload } from '../middleware/upload.middleware.js';
import * as categoryAdminController from '../controllers/categoryAdmin.controller.js';

/**
 * Category management (mounted at `/api/v1/admin/categories`).
 *
 * Kept in its own router rather than appended to `admin.routes.ts` so the
 * category authority — the same `product_categories` table the storefront
 * reads — has one obvious write surface. Reads use the products permission
 * (an ADMIN running the catalog needs them); re-applying the canonical
 * catalogue is a platform-wide data operation and stays SUPER_ADMIN only.
 */
const router = Router();

router.use(authenticate);

// Management list: every tier, retired rows included, with product/child counts.
router.get('/', requirePermission('products', 'read'), categoryAdminController.listCategoriesForAdmin);

// The canonical 31-department catalogue as declared in code (diff/preview).
router.get('/catalogue', requirePermission('products', 'read'), categoryAdminController.getDeclaredCatalogue);

// Create a department, subcategory or child category (unlimited depth).
router.post('/', requirePermission('products', 'create'), categoryAdminController.createCategory);

// Persist a new display order in one call.
router.post('/reorder', requirePermission('products', 'update'), categoryAdminController.reorderCategories);

// Re-apply the canonical catalogue (fill = non-destructive, force = rewrite).
router.post('/sync', requireRoles('SUPER_ADMIN'), categoryAdminController.syncCatalogue);

// Rename, re-parent, re-order, (de)activate, replace artwork or edit SEO copy.
router.put('/:id', requirePermission('products', 'update'), categoryAdminController.updateCategory);

// Replacement artwork: ?kind=banner for the landing hero, card by default.
router.post('/:id/image', requirePermission('products', 'update'), verifiedImageUpload('file'), categoryAdminController.uploadCategoryArtwork);

// Soft delete — retires the row and re-parents its children.
router.delete('/:id', requirePermission('products', 'delete'), categoryAdminController.deactivateCategory);

export { router as categoryAdminRoutes };
