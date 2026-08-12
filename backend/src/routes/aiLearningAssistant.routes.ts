import { Router } from 'express';
import {
  createAiLearningAssistant,
  listAiLearningAssistants,
  getAiLearningAssistant,
  updateAiLearningAssistant,
  deleteAiLearningAssistant,
} from '../controllers/aiLearningAssistant.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAiLearningAssistants);
router.get('/:id', getAiLearningAssistant);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAiLearningAssistant);
router.patch('/:id', updateAiLearningAssistant);
router.delete('/:id', deleteAiLearningAssistant);

export const aiLearningAssistantRoutes = router;

export default router;
