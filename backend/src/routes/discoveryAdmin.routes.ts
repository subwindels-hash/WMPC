import { Router } from 'express';
import * as c from '../controllers/productDiscovery.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

// Step 192 — Advanced Product Discovery (Part XVI proper implementation).
// Mounted at /discovery:
//   POST /api/v1/discovery/recompute   (ADMIN/SUPER_ADMIN only)
// Rebuilds similar_products + frequently_purchased_withs from real order
// history. Protected by requireRoles('ADMIN', 'SUPER_ADMIN').

const router = Router();
router.post('/recompute', authenticate, c.recomputeGuard, c.recomputeHandler);

export { router as discoveryAdminRoutes };
