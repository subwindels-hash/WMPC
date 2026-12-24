import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';
import { verifiedImageUpload } from '../middleware/upload.middleware.js';
import { createError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/response.js';
import * as builder from '../services/homepageBuilder.service.js';
import { searchOptions } from '../services/homepageData.service.js';

/** `/admin/homepage-builder`. Super Admin always; Admins only when granted. */
const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));

const canEdit = requirePermission(builder.HOMEPAGE_PERMISSION, 'edit');
const canPublish = requirePermission(builder.HOMEPAGE_PERMISSION, 'publish');
const superOnly = requireRoles('SUPER_ADMIN');

const run = (fn: (req: Request) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
  try { successResponse(res, await fn(req)); } catch (error) { next(error); }
};
const actor = (req: Request) => ({ userId: req.user!.userId, role: req.user!.roleName });
const id = (req: Request) => z.coerce.number().int().positive().parse(req.params.id);
const revision = z.number().int().min(0);

router.get('/', canEdit, run(async (req) => {
  const access = await builder.adminAccess();
  const isSuper = req.user!.roleName === 'SUPER_ADMIN';
  return { ...(await builder.getState()), isSuper, canPublish: isSuper || access.publish, adminAccess: isSuper ? access : null };
}));
router.put('/draft', canEdit, run((req) => builder.saveDraft(actor(req), req.body?.layout, revision.parse(req.body?.revision))));
router.post('/preview', canEdit, run((req) => builder.preview(req.body?.layout)));
router.get('/options', canEdit, run((req) => {
  const q = z.object({ kind: z.enum(['products', 'vendors', 'categories']), q: z.string().max(100).default(''), ids: z.string().max(400).default('') }).parse(req.query);
  return searchOptions(q.kind, q.q, q.ids.split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0));
}));

router.post('/publish', canPublish, run((req) => builder.publish(actor(req), revision.parse(req.body?.revision), z.string().max(120).optional().parse(req.body?.label))));
router.post('/unpublish', canPublish, run((req) => builder.unpublish(actor(req))));
router.post('/schedule', canPublish, run((req) => {
  const body = z.object({ publishAt: z.iso.datetime(), revertAt: z.iso.datetime().nullish(), revision }).parse(req.body);
  return builder.setSchedule(actor(req), { publishAt: new Date(body.publishAt), revertAt: body.revertAt ? new Date(body.revertAt) : null, revision: body.revision });
}));
router.delete('/schedule', canPublish, run((req) => builder.cancelSchedule(actor(req))));

router.get('/versions', canEdit, run(() => builder.listVersions()));
router.post('/versions/:id/restore', canEdit, (req, res, next) => (req.body?.publish ? canPublish(req, res, next) : next()), run((req) => builder.restoreVersion(actor(req), id(req), req.body?.publish === true)));

router.get('/templates', canEdit, run(() => builder.listTemplates()));
router.post('/templates', canEdit, run((req) => builder.saveTemplate(actor(req), z.string().trim().min(1).max(80).parse(req.body?.name), req.body?.section)));
router.delete('/templates/:id', canEdit, run((req) => builder.deleteTemplate(actor(req), id(req))));

router.get('/audit', canEdit, run(() => builder.auditTrail()));
router.put('/admin-access', superOnly, run((req) => builder.setAdminAccess(actor(req), z.object({ edit: z.boolean(), publish: z.boolean() }).parse(req.body))));

// Scanning, type verification and storage all happen in the shared upload middleware.
router.post('/media', canEdit, verifiedImageUpload('file'), run(async (req) => {
  if (!req.file) throw createError(400, 'NO_FILE', 'Choose an image to upload');
  return { url: `/uploads/${req.file.filename}` };
}));

export { router as homepageBuilderRoutes };
