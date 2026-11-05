import { Router } from 'express';
import {
  createAbTest,
  listAbTests,
  getAbTest,
  updateAbTest,
  deleteAbTest,
} from '../controllers/abTest.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAbTests);
router.get('/:id', getAbTest);

router.post('/', createAbTest);
router.patch('/:id', updateAbTest);
router.delete('/:id', deleteAbTest);

export const abTestRoutes = router;

export default router;
