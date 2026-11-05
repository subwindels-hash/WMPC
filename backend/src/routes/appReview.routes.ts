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
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAppReviews);
router.get('/:id', getAppReview);
router.get('/app/:appId/user/:userId', getAppReviewByUser);
router.get('/app/:appId/average-rating', getAverageRating);

router.post('/', createAppReview);
router.patch('/:id', updateAppReview);
router.delete('/:id', deleteAppReview);

export const appReviewRoutes = router;

export default router;
