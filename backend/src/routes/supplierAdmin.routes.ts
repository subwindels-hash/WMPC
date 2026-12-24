/** Staff side of the supplier network: verification queue, documents and listing approval. */
import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import * as suppliers from '../services/supplier.service.js';
import { id, run } from './mobility.routes.js';

const documentId = (req: Request) => z.string().uuid().parse(req.params.documentId);

export const sendDocument = (asStaff: boolean) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const { doc, bytes } = await suppliers.downloadDocument({ userId, staff: asStaff ? await suppliers.staffFor(userId) : undefined }, documentId(req));
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': `attachment; filename="${doc.file_name}"` });
    res.type(doc.mime_type).send(bytes);
  } catch (err) { next(err); }
};

const staff = (req: Request) => suppliers.staffFor(req.user!.userId);
const note = z.string().max(1000).optional();

const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));
router.get('/', run(async (req) => {
  const q = z.object({
    status: z.enum(suppliers.SUPPLIER_STATUSES).optional(), type: z.enum(suppliers.SUPPLIER_TYPES).optional(),
    country: z.string().length(2).optional(), search: z.string().max(100).optional(), page: z.coerce.number().int().positive().default(1),
  }).parse(req.query);
  return suppliers.listSuppliers(await staff(req), q);
}));
router.get('/listings/pending', run(async (req) => suppliers.pendingListings(await staff(req))));
router.post('/listings/:id/review', run(async (req) => {
  const body = z.object({ approve: z.boolean(), note }).strict().parse(req.body);
  return suppliers.reviewListing(await staff(req), id(req), body.approve, body.note);
}));
router.get('/documents/:documentId/download', sendDocument(true));
router.post('/documents/:documentId/review', run(async (req) => {
  const body = z.object({ status: z.enum(['APPROVED', 'REJECTED']) }).strict().parse(req.body);
  return suppliers.reviewDocument(await staff(req), documentId(req), body.status);
}));
router.get('/:id', run(async (req) => suppliers.supplierDetail(await staff(req), id(req))));
router.post('/:id/status', run(async (req) => {
  const body = z.object({ status: z.enum(suppliers.SUPPLIER_STATUSES), reason: note }).strict().parse(req.body);
  return suppliers.setStatus(await staff(req), id(req), body.status, body.reason);
}));

export { router as supplierAdminRoutes };
