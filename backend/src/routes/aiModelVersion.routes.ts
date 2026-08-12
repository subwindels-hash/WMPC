import { Router } from 'express';
import {
  createAiModelVersion,
  listAiModelVersions,
  getAiModelVersion,
  updateAiModelVersion,
  deleteAiModelVersion,
  getLatestModelVersion,
} from '../controllers/aiModelVersion.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAiModelVersions);
router.get('/:id', getAiModelVersion);
router.get('/latest/:modelId', getLatestModelVersion);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAiModelVersion);
router.patch('/:id', updateAiModelVersion);
router.delete('/:id', deleteAiModelVersion);

export const aiModelVersionRoutes = router;

export default router;
