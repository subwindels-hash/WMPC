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

const router = Router();

// Public routes (read-only)
router.get('/', listAssetAssignments);
router.get('/:id', getAssetAssignment);
router.get('/asset/:assetId/current', getCurrentAssignment);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAssetAssignment);
router.post('/:id/return', returnAssetAssignment);
router.patch('/:id', updateAssetAssignment);
router.delete('/:id', deleteAssetAssignment);

export const assetAssignmentRoutes = router;

export default router;
