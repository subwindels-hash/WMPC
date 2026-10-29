import { Router } from 'express';
import * as c from '../controllers/community.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/:productId/members', authenticate, c.listMembers);
router.get('/:productId/posts', optionalAuthenticate, c.listPosts);

router.use(authenticate);
router.post('/:productId/join', c.join);
router.post('/:productId/posts', c.createPost);
router.post('/:productId/moderate', c.moderate);

export { router as communityRoutes };
