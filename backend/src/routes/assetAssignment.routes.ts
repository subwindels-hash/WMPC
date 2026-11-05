import { Router } from 'express';
import {
  createAssetAssignment,
  listAssetAssignments,
  getAssetAssignment,
  getCurrentAssignment,
  returnAssetAssignment,
  updateAssetAssignment,
  deleteAssetAssignment,
} from '../controllers/assetAssignment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAssetAssignments);
router.get('/:id', getAssetAssignment);
router.get('/asset/:assetId/current', getCurrentAssignment);

router.post('/', createAssetAssignment);
router.post('/:id/return', returnAssetAssignment);
router.patch('/:id', updateAssetAssignment);
router.delete('/:id', deleteAssetAssignment);

export const assetAssignmentRoutes = router;

export default router;
