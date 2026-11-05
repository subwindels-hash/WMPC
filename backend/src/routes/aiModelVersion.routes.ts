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
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAiModelVersions);
router.get('/:id', getAiModelVersion);
router.get('/latest/:modelId', getLatestModelVersion);

router.post('/', createAiModelVersion);
router.patch('/:id', updateAiModelVersion);
router.delete('/:id', deleteAiModelVersion);

export const aiModelVersionRoutes = router;

export default router;
