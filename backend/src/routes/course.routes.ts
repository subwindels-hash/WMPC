import { Router } from 'express';
import * as c from '../controllers/course.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/:productId/chapters', c.listChapters);
router.get('/:productId/enrollment', authenticate, c.getEnrollment);

router.use(authenticate);
router.post('/:productId/chapters', c.createChapter);
router.post('/:productId/lessons', c.createLesson);
router.post('/:productId/enroll', c.enroll);
router.post('/:productId/progress', c.updateProgress);

export { router as courseRoutes };
