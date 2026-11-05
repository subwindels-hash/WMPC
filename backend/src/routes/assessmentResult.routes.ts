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
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAssessmentResults);
router.get('/:id', getAssessmentResult);
router.get('/assessment/:assessmentId/user/:userId', getAssessmentResultByUser);

router.post('/', createAssessmentResult);
router.patch('/:id', updateAssessmentResult);
router.delete('/:id', deleteAssessmentResult);

export const assessmentResultRoutes = router;

export default router;
