import { Router } from 'express';
import {
  createAssessment,
  listAssessments,
  getAssessment,
  updateAssessment,
  deleteAssessment,
} from '../controllers/assessment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAssessments);
router.get('/:id', getAssessment);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAssessment);
router.patch('/:id', updateAssessment);
router.delete('/:id', deleteAssessment);

export const assessmentRoutes = router;

export default router;
