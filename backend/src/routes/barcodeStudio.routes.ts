import { Router } from 'express';
import * as c from '../controllers/barcodeStudio.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { barcodeStudioLimiter } from '../middleware/rateLimit.middleware.js';

// ============================================================
// WINDELS Barcode & Label Studio — routes.
//
// Everything except the symbology catalogue sits behind
// `authenticate`: generation, rendering, bulk jobs and history
// are per-user capabilities with per-user rows. Admin policy
// reads/writes are role-gated separately (RBAC is the security
// boundary — the backend check, never the hidden UI).
// ============================================================

const router = Router();

// Public (authenticated-less) reference data: what the studio can encode.
router.get('/symbologies', c.symbologies);

router.use(authenticate);

// Caller profile convenience for the business-card generator.
router.get('/profile', c.studioProfile);

// Barcode + QR generation (rate-limited: 2D rendering is CPU work).
router.post('/barcodes/validate', barcodeStudioLimiter, c.validateBarcode);
router.post('/barcodes/generate', barcodeStudioLimiter, c.generateBarcodeHandler);
router.post('/qr/generate', barcodeStudioLimiter, c.generateQrHandler);

// Templates: built-ins + planned industry library + the caller's saved rows.
router.get('/templates', c.templates);
router.post('/templates', barcodeStudioLimiter, c.createTemplate);
router.delete('/templates/:id', c.deleteTemplateHandler);

// Label designer + business cards.
router.post('/labels/render', barcodeStudioLimiter, c.renderLabel);
router.post('/business-cards/render', barcodeStudioLimiter, c.renderBusinessCard);

// Shipping labels generated from real WMPC orders (ownership enforced in the
// controller: customer sees own orders, vendor own, admin any).
router.get('/shipping/orders', c.shippingOrders);
router.post('/shipping/label', barcodeStudioLimiter, c.createShippingLabel);

// CSV bulk generation: preview → job → process/poll.
router.post('/bulk/preview', barcodeStudioLimiter, c.bulkPreview);
router.post('/bulk/jobs', barcodeStudioLimiter, c.createBulkJob);
router.get('/bulk/jobs', c.listBulkJobsHandler);
router.get('/bulk/jobs/:id', c.getBulkJobHandler);
router.post('/bulk/jobs/:id/process', barcodeStudioLimiter, c.processBulkJobHandler);

// Generation history (own rows only).
router.get('/history', c.history);

// Super Admin studio policy (platform_settings row).
const admin = Router();
admin.use(requireRoles('ADMIN', 'SUPER_ADMIN'));
admin.get('/policy', c.getPolicy);
admin.put('/policy', requireRoles('SUPER_ADMIN'), c.putPolicy);
router.use('/admin', admin);

export { router as barcodeStudioRoutes };
