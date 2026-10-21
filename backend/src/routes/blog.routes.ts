import { Router } from 'express';
import * as blogController from '../controllers/blog.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { upload } from '../middleware/upload.middleware.js';

const router = Router();

// Public reads — only PUBLISHED articles whose publication time has arrived
// are ever returned (enforced in blog.service.ts).
router.get('/categories', blogController.listCategories);
router.get('/posts', blogController.listPosts);
router.get('/posts/:slug', blogController.getPost);

// Admin management surface (includes drafts, scheduled and archived posts)
router.get('/admin/posts', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), blogController.adminListPosts);
router.get('/admin/posts/:slug', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), blogController.adminGetPost);

// Admin/author writes
router.post('/categories', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), blogController.createCategory);
router.post('/admin/media', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), upload.single('file'), blogController.uploadCoverImage);
router.post('/posts', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), blogController.createPost);
router.put('/posts/:slug', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), blogController.updatePost);

export { router as blogRoutes };
