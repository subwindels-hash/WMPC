import { Router } from 'express';
import * as c from '../controllers/productDiscovery.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';

// Step 192 — Advanced Product Discovery (Part XVI proper implementation).
// Mounted at /products:
//   GET /api/v1/products/:id/similar
//   GET /api/v1/products/:id/frequently-bought-with
// (The recompute writer lives in discoveryAdmin.routes.ts, mounted at
// /discovery — ADMIN/SUPER_ADMIN only.)

const router = Router();
router.get('/:id/similar', optionalAuthenticate, c.similarHandler);
router.get('/:id/frequently-bought-with', optionalAuthenticate, c.frequentlyPurchasedHandler);

export { router as productDiscoveryRoutes };
