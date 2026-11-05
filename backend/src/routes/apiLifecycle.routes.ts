import { Router } from 'express';
import {
  createApiLifecycle,
  listApiLifecycles,
  getApiLifecycle,
  getApiLifecycleByVersion,
  updateApiLifecycle,
  deleteApiLifecycle,
} from '../controllers/apiLifecycle.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listApiLifecycles);
router.get('/:id', getApiLifecycle);
router.get('/api/:apiId/version/:version', getApiLifecycleByVersion);

router.post('/', createApiLifecycle);
router.patch('/:id', updateApiLifecycle);
router.delete('/:id', deleteApiLifecycle);

export const apiLifecycleRoutes = router;

export default router;
