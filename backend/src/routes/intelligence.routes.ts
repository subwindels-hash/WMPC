import { Router } from 'express';
import * as c from '../controllers/intelligence.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();

router.use(authenticate);
router.post('/calendar/events', c.createEvent);
router.get('/calendar/events', c.listEvents);
router.post('/forms', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createForm);
router.get('/forms', c.listForms);
router.post('/forms/:formId/submit', c.submitForm);
router.post('/secrets', requireRoles('SUPER_ADMIN'), c.storeSecret);
router.get('/secrets', requireRoles('SUPER_ADMIN'), c.listSecrets);
router.post('/adr', c.createAdr);
router.get('/adr', c.listAdrs);

export { router as intelligenceRoutes };
