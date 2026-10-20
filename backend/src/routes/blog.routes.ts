import { Router } from 'express';
import * as blogController from '../controllers/blog.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public reads
router.get('/categories', blogController.listCategories);
router.get('/posts', blogController.listPosts);
router.get('/posts/:slug', blogController.getPost);

// Admin management list (includes drafts the public list hides)
router.get('/admin/posts', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), blogController.adminListPosts);

// Admin/author writes
router.post('/categories', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), blogController.createCategory);
router.post('/posts', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), blogController.createPost);
router.put('/posts/:slug', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), blogController.updatePost);

export { router as blogRoutes };
