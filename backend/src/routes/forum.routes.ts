import { Router } from 'express';
import * as forumController from '../controllers/forum.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public reads
router.get('/categories', forumController.listCategories);
router.get('/topics', forumController.listTopics);
router.get('/topics/:id', forumController.getTopic);
router.get('/topics/:topicId/posts', forumController.listPosts);

// Authenticated writes
router.post('/topics', authenticate, forumController.createTopic);
router.post('/topics/:topicId/posts', authenticate, forumController.createPost);

// Admin-only category management
router.post('/categories', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), forumController.createCategory);

export { router as forumRoutes };
