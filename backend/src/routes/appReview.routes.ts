import { Router } from 'express';
import {
  createAppReview,
  listAppReviews,
  getAppReview,
  getAppReviewByUser,
  getAverageRating,
  updateAppReview,
  deleteAppReview,
} from '../controllers/appReview.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAppReviews);
router.get('/:id', getAppReview);
router.get('/app/:appId/user/:userId', getAppReviewByUser);
router.get('/app/:appId/average-rating', getAverageRating);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAppReview);
router.patch('/:id', updateAppReview);
router.delete('/:id', deleteAppReview);

export const appReviewRoutes = router;

export default router;
