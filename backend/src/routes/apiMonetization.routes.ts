import { Router } from 'express';
import {
  createApiMonetization,
  listApiMonetizations,
  getApiMonetization,
  getApiMonetizationByApiId,
  updateApiMonetization,
  deleteApiMonetization,
} from '../controllers/apiMonetization.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listApiMonetizations);
router.get('/:id', getApiMonetization);
router.get('/api/:apiId', getApiMonetizationByApiId);

router.post('/', createApiMonetization);
router.patch('/:id', updateApiMonetization);
router.delete('/:id', deleteApiMonetization);

export const apiMonetizationRoutes = router;

export default router;
