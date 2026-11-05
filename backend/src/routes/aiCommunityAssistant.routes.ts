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
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAiCommunityAssistants);
router.get('/:id', getAiCommunityAssistant);

router.post('/', createAiCommunityAssistant);
router.patch('/:id', updateAiCommunityAssistant);
router.delete('/:id', deleteAiCommunityAssistant);
router.patch('/:id/toggle', toggleAiCommunityAssistant);

export const aiCommunityAssistantRoutes = router;

export default router;
