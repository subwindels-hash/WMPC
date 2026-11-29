import { Router } from 'express';
import * as reviewController from '../controllers/review.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';
import { verifiedImageUpload } from '../middleware/upload.middleware.js';

const router = Router();

// Public
router.get('/product/:productId', reviewController.listProductReviews);

// Customer
router.post('/upload-photo', authenticate, verifiedImageUpload('file'), reviewController.uploadReviewPhoto);
router.post('/', authenticate, reviewController.createReview);
router.get('/me', authenticate, reviewController.listMyReviews);
router.put('/:id', authenticate, reviewController.updateReview);
router.delete('/:id', authenticate, reviewController.deleteReview);
router.post('/:id/helpful', authenticate, reviewController.toggleHelpful);

// Vendor
router.post('/:id/reply', authenticate, requirePermission('reviews', 'update'), reviewController.replyToReview);

// Admin
router.get('/admin/all', authenticate, requirePermission('admin', 'manage'), reviewController.adminListReviews);
router.put('/admin/:id/status', authenticate, requirePermission('admin', 'manage'), reviewController.adminSetReviewStatus);

export { router as reviewRoutes };
