import { Router } from 'express';
import * as c from '../controllers/documentationArchitecture.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

/**
 * The 16-volume documentation library is INTERNAL. It is seeded from
 * `docs/portal/index.json`, which is generated from every committed markdown
 * file — build reports, session trackers, audits, specifications, operations
 * runbooks, the SBOM and the STRIDE threat model.
 *
 * Authentication alone is not enough here: `authenticate` accepts any signed-in
 * identity, including an ordinary shopper, which would hand the entire internal
 * engineering record to a customer with a valid session. Reads are therefore
 * restricted to administrative roles as well.
 */
// Never allow a shared cache to retain an authorized internal response.
router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});
router.use(authenticate);
router.use(requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.post('/volumes', c.createVolume);
router.get('/volumes', c.listVolumes);
router.post('/pages', c.addPage);
router.get('/volumes/:volumeId/pages', c.listPages);

export { router as documentationArchitectureRoutes };
