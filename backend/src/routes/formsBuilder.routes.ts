import { Router } from 'express';
import * as c from '../controllers/formsBuilder.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/templates', c.createTemplate);
router.get('/templates', c.listTemplates);
router.post('/forms/from-template', c.createFromTemplate);
export { router as formsBuilderRoutes };
