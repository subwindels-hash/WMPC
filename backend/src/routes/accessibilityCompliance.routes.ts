import { Router } from 'express';
import {
  createAccessibilityCompliance,
  listAccessibilityCompliance,
  getAccessibilityCompliance,
  updateAccessibilityCompliance,
  deleteAccessibilityCompliance,
} from '../controllers/accessibilityCompliance.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAccessibilityCompliance);
router.get('/:id', getAccessibilityCompliance);

router.post('/', createAccessibilityCompliance);
router.patch('/:id', updateAccessibilityCompliance);
router.delete('/:id', deleteAccessibilityCompliance);

export const accessibilityComplianceRoutes = router;

export default router;
