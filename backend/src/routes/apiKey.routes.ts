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

const router = Router();

// D-25 (AUTHZ-17): every API-key route requires a verified identity, including
// list and retrieval. This guard previously sat AFTER the GET routes, which left
// list/get-by-id/get-by-prefix public and returning key_hash.
router.use(authenticate);

router.get('/', listApiKeys);
router.get('/:id', getApiKey);
router.get('/prefix/:keyPrefix', getApiKeyByPrefix);
router.post('/', createApiKey);
router.patch('/:id', updateApiKey);
router.delete('/:id', deleteApiKey);

export const apiKeyRoutes = router;

export default router;
