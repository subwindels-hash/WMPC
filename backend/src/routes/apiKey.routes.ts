import { Router } from 'express';
import {
  createApiKey,
  listApiKeys,
  getApiKey,
  getApiKeyByPrefix,
  updateApiKey,
  deleteApiKey,
} from '../controllers/apiKey.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listApiKeys);
router.get('/:id', getApiKey);
router.get('/prefix/:keyPrefix', getApiKeyByPrefix);

router.post('/', createApiKey);
router.patch('/:id', updateApiKey);
router.delete('/:id', deleteApiKey);

export const apiKeyRoutes = router;

export default router;
