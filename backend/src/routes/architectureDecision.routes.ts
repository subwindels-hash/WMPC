import { Router } from 'express';
import {
  createArchitectureDecision,
  listArchitectureDecisions,
  getArchitectureDecision,
  updateArchitectureDecision,
  deleteArchitectureDecision,
} from '../controllers/architectureDecision.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listArchitectureDecisions);
router.get('/:id', getArchitectureDecision);

router.post('/', createArchitectureDecision);
router.patch('/:id', updateArchitectureDecision);
router.delete('/:id', deleteArchitectureDecision);

export const architectureDecisionRoutes = router;

export default router;
