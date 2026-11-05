import { Router } from 'express';
import {
  createAssessment,
  listAssessments,
  getAssessment,
  updateAssessment,
  deleteAssessment,
} from '../controllers/assessment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAssessments);
router.get('/:id', getAssessment);

router.post('/', createAssessment);
router.patch('/:id', updateAssessment);
router.delete('/:id', deleteAssessment);

export const assessmentRoutes = router;

export default router;
