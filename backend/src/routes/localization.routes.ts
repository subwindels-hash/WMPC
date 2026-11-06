import { Router } from 'express';
import * as c from '../controllers/localization.controller.js';
import * as display from '../controllers/displayLocalization.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { localizationPriceLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

// ---- Automatic country / display-currency localization --------------------
// Public: the storefront must know how to price a page before anyone signs in.
// `/context` and `/prices` are per-visitor responses (private, no-store);
// `/countries` and `/display-currencies` are static reference lists.
router.get('/context', display.context);
router.get('/countries', display.countries);
router.get('/display-currencies', display.displayCurrencies);
router.post('/prices', localizationPriceLimiter, display.prices);
router.get('/rates/health', display.ratesHealth);

router.get('/languages', c.listLanguages);
router.get('/currencies', c.listCurrencies);
router.get('/fx/convert', c.convert);
router.get('/holidays', c.holidays);
router.get('/restrictions/:country/:type', c.checkRestriction);

router.use(authenticate);
router.post('/languages', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createLanguage);
router.post('/fx', requireRoles('ADMIN', 'SUPER_ADMIN'), c.upsertFx);

export { router as localizationRoutes };
