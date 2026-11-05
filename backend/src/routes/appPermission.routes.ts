import { Router } from 'express';
import {
  createAppPermission,
  listAppPermissions,
  getAppPermission,
  getAppPermissionByKey,
  updateAppPermission,
  deleteAppPermission,
} from '../controllers/appPermission.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAppPermissions);
router.get('/:id', getAppPermission);
router.get('/app/:appId/permission/:permission', getAppPermissionByKey);

router.post('/', createAppPermission);
router.patch('/:id', updateAppPermission);
router.delete('/:id', deleteAppPermission);

export const appPermissionRoutes = router;

export default router;
