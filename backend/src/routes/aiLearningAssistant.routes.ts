import { Router } from 'express';
import {
  createAiLearningAssistant,
  listAiLearningAssistants,
  getAiLearningAssistant,
  updateAiLearningAssistant,
  deleteAiLearningAssistant,
} from '../controllers/aiLearningAssistant.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAiLearningAssistants);
router.get('/:id', getAiLearningAssistant);

router.post('/', createAiLearningAssistant);
router.patch('/:id', updateAiLearningAssistant);
router.delete('/:id', deleteAiLearningAssistant);

export const aiLearningAssistantRoutes = router;

export default router;
