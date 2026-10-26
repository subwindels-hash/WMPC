// ============================================================
// WMPC — Pharmacy & Healthcare routes
// Mounted at /api/v1/pharmacy.
//
// Ordering notes:
//   • Literal paths are registered before parameterised siblings
//     (/prescriptions/queue and /medicines/mine before /:ref and /:productId),
//     otherwise Express would route them into the parameter handlers.
//   • Public discovery is deliberately separate from owner-scoped and
//     capability-gated surfaces.
//   • Administrator routes re-read the role from the database and require a
//     named healthcare capability; VENDOR and CUSTOMER roles never satisfy them.
//   • Clinical reads (prescriptions) are never exposed on an admin route.
// ============================================================

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import * as c from '../controllers/pharmacy.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { requireHealthcareCapability, requireHealthcareFeature } from '../middleware/healthcare.middleware.js';
import { FEATURE_KEYS } from '../services/platformFeatureControl.catalog.js';

const router = Router();

// Three independent gates, none of which implies another:
//   1. FEATURE flag   — the vertical (and each regulated capability) is enabled
//                       on this platform/environment;
//   2. COUNTRY policy — healthcare_region_policies says the service is lawful
//                       and operationally ready in the destination country;
//   3. ITEM rules     — the specific provider, licence, listing, batch and
//                       prescription checks in the healthcare services.
// Public discovery stays readable when a flag is off so the UI can state
// honestly that the service is unavailable rather than showing an error.
const vertical = requireHealthcareFeature(FEATURE_KEYS.COMMERCE_PHARMACY);
const prescriptionsGate = requireHealthcareFeature(FEATURE_KEYS.COMMERCE_PHARMACY, FEATURE_KEYS.COMMERCE_PHARMACY_PRESCRIPTIONS);
const verificationGate = requireHealthcareFeature(FEATURE_KEYS.COMMERCE_PHARMACY, FEATURE_KEYS.COMMERCE_PHARMACY_PROVIDER_VERIFICATION);
const servicesGate = requireHealthcareFeature(FEATURE_KEYS.COMMERCE_PHARMACY, FEATURE_KEYS.COMMERCE_PHARMACY_SERVICES);

/** Documents are held in memory, encrypted, then written outside /uploads. */
const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

const prescriptionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: Number(process.env.HEALTHCARE_PRESCRIPTION_RATE_LIMIT_MAX) || 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'PRESCRIPTION_RATE_LIMIT', message: 'Too many prescription submissions, please try again later' },
  },
  keyGenerator: (req) => (req.user?.userId ? `rx:${req.user.userId}` : `rx:${req.ip ?? 'unknown'}`),
});

const documentLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: Number(process.env.HEALTHCARE_DOCUMENT_RATE_LIMIT_MAX) || 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'DOCUMENT_RATE_LIMIT', message: 'Too many healthcare document uploads, please try again later' },
  },
});

const incidentLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: Number(process.env.HEALTHCARE_INCIDENT_RATE_LIMIT_MAX) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'INCIDENT_RATE_LIMIT', message: 'Too many reports, please try again later' },
  },
});

// ---- Public discovery -------------------------------------------------
router.get('/', c.getHealthcareOverview);
router.get('/availability', c.getHealthcareAvailability);
router.get('/prescription-requirements', c.getPrescriptionRequirements);
router.get('/providers', c.listHealthcareProviders);
router.get('/providers/:slug', c.getHealthcareProvider);
router.get('/medicines', c.listHealthcareMedicines);
router.get('/medicines/:productId', c.getHealthcareMedicine);
router.get('/services', c.listHealthcareServices);

router.get('/education', c.listEducation);
router.get('/education/:slug', c.getEducationArticle);
router.get('/benefits', c.getBenefits);
router.get('/wellness', c.listWellnessProgrammes);
router.get('/assistant', c.healthAssistantCapabilities);
const assistantLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: Number(process.env.HEALTHCARE_ASSISTANT_RATE_LIMIT_MAX) || 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: 'ASSISTANT_RATE_LIMIT', message: 'Too many assistant messages, please try again later' } },
  keyGenerator: (req) => (req.user?.userId ? `hai:${req.user.userId}` : `hai:${req.ip ?? 'unknown'}`),
});
router.post('/assistant', authenticate, vertical, assistantLimiter, c.askHealthAssistant);
router.post('/benefits/check', authenticate, vertical, c.checkBenefits);

// Public safety reporting (no account required — a counterfeit concern must
// never be blocked by a login).
router.post('/incidents', incidentLimiter, vertical, c.reportIncident);

// ---- Authenticated: consent, prescriptions, documents -----------------
router.get('/consents', authenticate, c.getMyHealthcareConsents);
router.post('/consents', authenticate, vertical, c.setMyHealthcareConsent);

router.post('/documents', authenticate, vertical, documentLimiter, documentUpload.single('file'), c.uploadHealthcareDocument);

// Literal routes BEFORE parameterised siblings.
router.get('/prescriptions', authenticate, c.listMyPrescriptions);
router.get('/prescriptions/queue', authenticate, c.listPharmacyPrescriptionQueue);
router.post('/prescriptions', authenticate, prescriptionsGate, prescriptionLimiter, c.submitPrescription);
router.get('/prescriptions/:ref/access-log', authenticate, c.getMyPrescriptionAccess);
router.get('/prescriptions/:ref', authenticate, c.getMyPrescription);
router.post('/prescriptions/:ref/review', authenticate, prescriptionsGate, c.reviewPrescription);
router.post('/prescriptions/:ref/cancel', authenticate, vertical, c.cancelMyPrescription);
router.delete('/prescriptions/:ref', authenticate, vertical, c.deleteMyPrescription);

router.get('/pharmacy-product-flags', authenticate, c.getMyPrescriptionFlags);

// ---- Authenticated: clinical services & pharmacy orders ---------------
router.post('/services/:serviceUid/book', authenticate, servicesGate, c.bookHealthcareService);

router.get('/orders', authenticate, c.listMyPharmacyOrders);
router.get('/orders/queue', authenticate, c.listProviderPharmacyOrders);
router.get('/orders/:orderId/manifest', authenticate, c.getPharmacyOrderManifest);
router.post('/orders/:orderId/review', authenticate, vertical, c.reviewPharmacyOrder);
router.post('/orders/:orderId/cancel', authenticate, vertical, c.cancelPharmacyOrder);

router.get('/incidents/mine', authenticate, c.listMyIncidents);

// ---- Vendor / provider onboarding & catalogue -------------------------
router.get('/provider/me', authenticate, c.getMyHealthcareProvider);
router.post('/provider/apply', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), verificationGate, c.applyAsHealthcareProvider);
router.post('/provider/credentials', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), verificationGate, c.addHealthcareCredential);
router.post('/provider/submit-verification', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), verificationGate, c.submitHealthcareVerification);
router.get('/provider/staff', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), c.listHealthcareStaff);
router.post('/provider/staff', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), verificationGate, c.addHealthcareStaff);

router.get('/provider/medicines', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), c.listMyMedicines);
router.post('/provider/medicines', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), vertical, c.upsertMyMedicine);
router.get('/provider/medicines/:productId/batches', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), c.listMedicineBatches);
router.post('/provider/medicines/:productId/batches', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), vertical, c.addMedicineBatch);
router.post('/provider/medicines/:productId/submit', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), vertical, c.submitMyMedicine);

router.get('/provider/services', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), c.listMyHealthcareServices);
router.post('/provider/services', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), servicesGate, c.upsertMyHealthcareService);

// ---- Administrator review centre -------------------------------------
router.get('/admin/stats', authenticate, requireHealthcareCapability('healthcare.provider.view'), c.adminHealthcareStats);
router.get('/admin/providers', authenticate, requireHealthcareCapability('healthcare.provider.view'), c.adminListProviders);
router.post('/admin/providers/:providerId/review', authenticate, requireHealthcareCapability('healthcare.provider.decide'), vertical, c.adminReviewProvider);
router.post('/admin/credentials/:credentialId/review', authenticate, requireHealthcareCapability('healthcare.credential.decide'), vertical, c.adminReviewCredential);
router.get('/admin/medicines', authenticate, requireHealthcareCapability('healthcare.provider.view'), c.adminListMedicines);
router.post('/admin/medicines/:medicineId/review', authenticate, requireHealthcareCapability('healthcare.listing.decide'), vertical, c.adminReviewMedicine);
router.get('/admin/services', authenticate, requireHealthcareCapability('healthcare.provider.view'), c.adminListServices);
router.post('/admin/services/:serviceUid/review', authenticate, requireHealthcareCapability('healthcare.service.decide'), vertical, c.adminReviewService);

router.get('/admin/regions', authenticate, requireHealthcareCapability('healthcare.provider.view'), c.adminListRegions);
router.put('/admin/regions', authenticate, requireHealthcareCapability('healthcare.region.manage'), c.adminUpsertRegion);
router.post('/admin/regions/:countryCode/suspend', authenticate, requireHealthcareCapability('healthcare.region.manage'), c.adminSuspendRegion);

router.get('/admin/incidents', authenticate, requireHealthcareCapability('healthcare.incident.manage'), vertical, c.adminListIncidents);
router.get('/admin/incidents/stats', authenticate, requireHealthcareCapability('healthcare.incident.manage'), vertical, c.adminIncidentStats);
router.get('/admin/incidents/:ref', authenticate, requireHealthcareCapability('healthcare.incident.manage'), vertical, c.adminGetIncident);
router.post('/admin/incidents/:ref/action', authenticate, requireHealthcareCapability('healthcare.incident.manage'), vertical, c.adminActOnIncident);

router.get('/admin/audit/access', authenticate, requireHealthcareCapability('healthcare.audit.view'), c.adminAccessLogs);
router.get('/admin/audit/decisions', authenticate, requireHealthcareCapability('healthcare.audit.view'), c.adminReviewDecisions);
router.get('/admin/audit/verify', authenticate, requireHealthcareCapability('healthcare.audit.view'), c.adminVerifyAuditChain);
router.get('/admin/expiring-credentials', authenticate, requireHealthcareCapability('healthcare.provider.view'), c.adminExpiringCredentials);
router.post('/admin/sweep', authenticate, requireHealthcareCapability('healthcare.sweep.run'), vertical, c.adminRunHealthcareSweep);

export { router as pharmacyRoutes };
