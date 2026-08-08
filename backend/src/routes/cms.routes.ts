import { Router } from 'express';
import * as c from '../controllers/cms.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/landing-pages', c.listLanding);
router.get('/faq', c.listFaq);

router.use(authenticate);
router.post('/landing-pages', c.createLanding);
router.post('/landing-pages/:id/publish', c.publishLanding);
router.post('/faq', c.createFaq);
router.post('/ab-tests', c.createAbTest);

export { router as cmsRoutes };
