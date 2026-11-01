import { Router } from 'express';
import { publicServices } from '../controllers/tripgic.controller.js';

/** Secret-free customer availability; never a supplier request proxy. */
const router = Router();
router.get('/services', publicServices);
export { router as tripgicRoutes };
