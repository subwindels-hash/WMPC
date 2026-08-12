import { Router } from 'express';
import {
  createAiCommunityAssistant,
  listAiCommunityAssistants,
  getAiCommunityAssistant,
  updateAiCommunityAssistant,
  deleteAiCommunityAssistant,
  toggleAiCommunityAssistant,
} from '../controllers/aiCommunityAssistant.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAiCommunityAssistants);
router.get('/:id', getAiCommunityAssistant);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAiCommunityAssistant);
router.patch('/:id', updateAiCommunityAssistant);
router.delete('/:id', deleteAiCommunityAssistant);
router.patch('/:id/toggle', toggleAiCommunityAssistant);

export const aiCommunityAssistantRoutes = router;

export default router;
