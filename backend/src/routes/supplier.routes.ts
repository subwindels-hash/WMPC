import { Router, raw, type Request } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';
import { createError } from '../middleware/errorHandler.js';
import * as suppliers from '../services/supplier.service.js';
import { id, run } from './mobility.routes.js';
import { sendDocument } from './supplierAdmin.routes.js';

const router = Router();
router.use(authenticate);
const vendor = requirePermission('products', 'create');

router.get('/me', vendor, run((req) => suppliers.myProfile(req.user!.userId)));
router.put('/me', vendor, run((req) => suppliers.saveProfile(req.user!.userId, req.body)));
router.post('/me/submit', vendor, run((req) => suppliers.submit(req.user!.userId)));
router.post('/me/documents', vendor, raw({ type: ['application/pdf', 'image/jpeg', 'image/png'], limit: '8mb', inflate: false }), run((req: Request) => {
  const q = z.object({ docType: z.enum(suppliers.DOC_TYPES), fileName: z.string().min(1).max(200) }).parse(req.query);
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw createError(400, 'INVALID_DOCUMENT', 'Attach a PDF, JPEG or PNG');
  return suppliers.uploadDocument(req.user!.userId, { ...q, mime: req.get('content-type') ?? '', bytes: req.body });
}));
router.get('/me/documents/:documentId/download', vendor, sendDocument(false));
router.get('/me/listings', vendor, run((req) => suppliers.myListings(req.user!.userId)));
router.put('/me/listings/:id', vendor, run((req) => suppliers.submitListing(req.user!.userId, id(req), req.body)));

export { router as supplierRoutes };
