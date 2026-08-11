import { Router } from 'express';
import {
  createAppPermission,
  listAppPermissions,
  getAppPermission,
  getAppPermissionByKey,
  updateAppPermission,
  deleteAppPermission,
} from '../controllers/appPermission.controller.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAppPermissions);
router.get('/:id', getAppPermission);
router.get('/app/:appId/permission/:permission', getAppPermissionByKey);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAppPermission);
router.patch('/:id', updateAppPermission);
router.delete('/:id', deleteAppPermission);

export default router;
