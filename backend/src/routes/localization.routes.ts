import { Router } from 'express';
import * as c from '../controllers/localization.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

router.get('/languages', c.listLanguages);
router.get('/currencies', c.listCurrencies);
router.get('/fx/convert', c.convert);
router.get('/holidays', c.holidays);
router.get('/restrictions/:country/:type', c.checkRestriction);

router.use(authenticate);
router.post('/languages', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createLanguage);
router.post('/fx', requireRoles('ADMIN', 'SUPER_ADMIN'), c.upsertFx);

export { router as localizationRoutes };
