import { Router } from 'express';
import {
  createAssessmentResult,
  listAssessmentResults,
  getAssessmentResult,
  getAssessmentResultByUser,
  updateAssessmentResult,
  deleteAssessmentResult,
} from '../controllers/assessmentResult.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAssessmentResults);
router.get('/:id', getAssessmentResult);
router.get('/assessment/:assessmentId/user/:userId', getAssessmentResultByUser);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAssessmentResult);
router.patch('/:id', updateAssessmentResult);
router.delete('/:id', deleteAssessmentResult);

export const assessmentResultRoutes = router;

export default router;
