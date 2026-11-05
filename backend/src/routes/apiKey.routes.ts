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

// D-25 (AUTHZ-17) found list/get-by-id/get-by-prefix public and returning
// key_hash because the guard sat after the GETs. Internal operations surface:
// every route is authenticated AND administrator-only (F-03), so a customer or
// vendor token cannot enumerate another tenant's key metadata.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listApiKeys);
router.get('/:id', getApiKey);
router.get('/prefix/:keyPrefix', getApiKeyByPrefix);

router.post('/', createApiKey);
router.patch('/:id', updateApiKey);
router.delete('/:id', deleteApiKey);

export const apiKeyRoutes = router;

export default router;
