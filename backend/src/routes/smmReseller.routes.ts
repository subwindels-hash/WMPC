import { Router } from 'express';
import { resellerApi } from '../controllers/smmResellerApi.controller.js';

// ============================================================
// Mounted at /api/v2/smm — the outward reseller API (SmartPanel §52–§57).
//
// Authentication is the `key` parameter inside the request body, not a bearer
// token, because that is what every SMM panel client already sends. The key
// resolves to a WMPC user in the controller, and from there ordinary
// authorization, wallet and pricing rules apply.
//
// Both POST (the standard) and GET (convenience for probes) are accepted.
// ============================================================

const router = Router();

router.post('/', resellerApi);
router.get('/', resellerApi);

export { router as smmResellerRoutes };
export default router;
