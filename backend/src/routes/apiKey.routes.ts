import { Router } from 'express';
import {
  createApiKey,
  listApiKeys,
  getApiKey,
  getApiKeyByPrefix,
  updateApiKey,
  deleteApiKey,
} from '../controllers/apiKey.controller.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

// Public routes (read-only)
router.get('/', listApiKeys);
router.get('/:id', getApiKey);
router.get('/prefix/:keyPrefix', getApiKeyByPrefix);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createApiKey);
router.patch('/:id', updateApiKey);
router.delete('/:id', deleteApiKey);

export default router;
