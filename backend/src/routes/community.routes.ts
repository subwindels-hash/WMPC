import { Router } from 'express';
import * as c from '../controllers/community.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/:productId/members', c.listMembers);
router.get('/:productId/posts', c.listPosts);

router.use(authenticate);
router.post('/:productId/join', c.join);
router.post('/:productId/posts', c.createPost);
router.post('/:productId/moderate', c.moderate);

export { router as communityRoutes };
