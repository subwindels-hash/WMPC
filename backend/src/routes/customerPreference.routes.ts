import { Router } from 'express';
import * as preferenceController from '../controllers/customerPreference.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// §35 — selectable currencies/languages come from platform configuration.
router.get('/options', preferenceController.getOptions);

router.get('/', authenticate, preferenceController.getMyPreferences);
router.put('/', authenticate, preferenceController.updateMyPreferences);

export { router as customerPreferenceRoutes };
