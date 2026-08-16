import { Router } from 'express';
import * as c from '../controllers/productTypeEngine.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles, requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// Discovery + schema (authenticated; SuperAdmin disables are honored here)
router.get('/', authenticate, c.listTypes);

// Typed-product read (spec §1 counterpart to the typed-create below).
// `getTypedProduct` + its service existed with all nine type extensions wired
// up, but no route ever reached them — the only way to read a typed product
// was the plain catalog read, which returns none of the extensions.
//
// Declared before `GET /:type` for readability. Ordering is not load-bearing:
// `/:type` matches a single segment only, so it cannot capture
// `/products/:productId` (verified) — but keeping the literal first documents
// the intent and stays safe if the sibling ever becomes a wildcard.
router.get('/products/:productId', authenticate, c.getTypedProduct);

router.get('/:type', authenticate, c.typeSchema);

// Backend validation gate (spec §27 — never frontend-only)
router.post('/:type/validate', authenticate, c.validateType);

// Unified typed-create (spec §1) — vendor ownership enforced in service
router.post('/:type/products', authenticate, requirePermission('products', 'create'), c.createTypedProduct);

// SuperAdmin enable/disable + availability scope (spec §22) — never deletes data
router.patch('/:type/availability', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), c.setAvailability);

export { router as productTypeEngineRoutes };
