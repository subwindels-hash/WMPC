import { Router } from 'express';
import * as locationController from '../controllers/location.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public hierarchical reads + Geo-IP
router.get('/countries', locationController.listCountries);
router.get('/countries/:countryId/states', locationController.listStates);
router.get('/states/:stateId/cities', locationController.listCities);
router.get('/search', locationController.search);
router.get('/detect', locationController.detect);
router.get('/geo/status', locationController.geoStatus);
router.get('/resolve', locationController.resolve);
router.get('/reverse', locationController.reverse);

// Authenticated: vendor product locations + defaults + region pricing
router.use(authenticate);
router.get('/products/:productId/display', locationController.getDisplayLocations);
router.put('/products/:productId/display', requireRoles('VENDOR', 'SUPER_ADMIN'), locationController.setDisplayLocations);
router.put('/products/:productId/shipping', requireRoles('VENDOR', 'SUPER_ADMIN'), locationController.setShippingLocations);
router.get('/defaults', locationController.getMyDefaults);
router.put('/defaults', requireRoles('VENDOR', 'SUPER_ADMIN'), locationController.updateMyDefaults);
router.post('/region-pricing', requireRoles('VENDOR', 'SUPER_ADMIN'), locationController.setRegionPricing);
router.get('/products/:productId/region-pricing', locationController.getRegionPricing);

// Admin
router.post('/admin/countries', requireRoles('ADMIN', 'SUPER_ADMIN'), locationController.adminUpsertCountry);
router.put('/admin/countries/:iso2/:field', requireRoles('ADMIN', 'SUPER_ADMIN'), locationController.adminToggleCountry);
router.get('/admin/analytics', requireRoles('ADMIN', 'SUPER_ADMIN'), locationController.analytics);

export { router as locationRoutes };
