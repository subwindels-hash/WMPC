import { Router } from 'express';
import * as controller from '../controllers/vendorDiscovery.controller.js';

const router = Router();

// §8/§9 — public vendor directory and nearby-vendor filtering. Reuses the
// existing VendorProfile / Review / VendorDefaultLocation tables.
router.get('/', controller.discover);

export { router as vendorDiscoveryRoutes };
