import * as activity from '../services/licenseActivity.service.js';
import * as usage from '../services/licenseCompliance.service.js';
import * as brands from '../services/licenseBrand.service.js';
import { transferInput, transfer, showTransfers, transferInbox } from '../services/licenseTransfer.service.js';
import { agreements, agreementChannel, ownerDecision, vendorDecision } from '../services/licenseAgreement.service.js';
import { teamInput, teamPools, teamSeats } from '../services/licenseTeam.service.js';
import { createHash } from 'node:crypto';
import { raw, Router, type Request, type RequestHandler, type Response } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requireStepUp } from '../middleware/security.middleware.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';
import { createError, type AppError } from '../middleware/errorHandler.js';
import { licenseBudget, verifyInstallationProof } from '../middleware/installationProof.middleware.js';
import { withFreshTenantContext, withFreshCommerceContext, getServiceContext } from '../config/database.js';
import { audit, history, libraryQuery, listOwned, rotateOwned, revealOwned, licenseState, moderate, pair, pairing, redeem, redemption, release, verification, type Principal } from '../services/licenseActivation.service.js';
import { successResponse } from '../utils/response.js';
import { verifyPublicLicense } from '../services/publicLicenseVerification.service.js';

import { canExport, report } from '../services/licenseReport.service.js';
import * as staff from '../services/adminLicensing.service.js';
import * as mandates from '../services/licenseMandate.service.js';
import * as renewals from '../services/licenseRenewal.service.js';
import * as downloads from '../services/licenseDownload.service.js';
import * as hooks from '../services/licenseWebhook.service.js';
import * as vendor from '../services/vendorLicensing.service.js';
import * as guides from '../services/productGuide.service.js';
import * as plans from '../services/licensePlan.service.js';
import * as support from '../services/licenseSupport.service.js';
import * as releases from '../services/productVersion.service.js';
import { storePrivateFile, readPrivateFile, verifyImageBuffer, MAX_VERIFIED_IMAGE_BYTES } from '../middleware/upload.middleware.js';

const router = Router();
const uuid = z.string().uuid().toLowerCase();
const reason = z.string().trim().min(3).max(500);
const actionBody = z.object({ action: z.enum(['SUSPEND','REINSTATE','REVOKE']), reason }).strict();
export const releaseBody = z.object({ reason }).strict();
export const checkBody = z.object({ activationId: uuid, productId: z.number().int().positive(), installedVersion: z.string().min(1).max(80).optional() }).strict();
type Handler<T=unknown> = (tx: Prisma.TransactionClient, p: Principal, req: Request, token: string) => Promise<T>;

function run<T>(scope: Principal['scope'], operation: string, fn: Handler<T>,
  afterCommit?: (result:T,p:Principal,req:Request,res:Response)=>Promise<void>): RequestHandler {
  return async (req, res, next) => {
    res.set('Cache-Control','private, no-store');
    const tenant = req.tenantId;
    if (!tenant || (scope !== 'INSTALLATION' && !req.user)) return next(createError(403, 'TENANT_REQUIRED', 'A valid tenant is required'));
    if(scope==='ADMIN' && (!req.tenant || String(tenant)!==req.get('x-tenant-id')))
      return next(createError(403,'TENANT_REQUIRED','Select a numeric tenant ID for staff access'));
    const p: Principal = { scope, tenant, actor: req.user?.userId ?? 0 };
    const ctx = { ...getServiceContext('licensing'), tenantId: tenant, platformRole: null, userId: p.actor || null };
    const exporting = operation === 'REPORT' && req.query.format === 'json';
    try {
      if(scope==='ADMIN') {
        const note=req.method==='GET'?req.get('x-case-reason'):req.body?.reason;
        reason.refine(v=>!/[\p{Cc}]|WIND-|[a-f0-9]{64}/iu.test(v),'Provide a case reference without credentials').parse(note);
      }
      const write = req.method !== 'GET' && !['VERIFY','REVEAL'].includes(operation);
      const token = write ? uuid.parse(req.get('idempotency-key')) : '';
      await licenseBudget(`${tenant}:ip:${req.ip}:${operation}`, operation === 'CHECK' ? 300 : req.method === 'GET' ? 120 : 30);
      if (p.actor) await licenseBudget(`${tenant}:user:${p.actor}:${operation}`, req.method === 'GET' ? 60 : operation === 'REVEAL' ? 5 : 10);
      if (operation === 'PLAN_POLICY' && !(await usage.reviewer(p, 'review_policy')))
        throw createError(403, 'FORBIDDEN', 'Independent policy review permission required');
      // Resolve optional review authority before opening the unit transaction:
      // no second pool connection while holding the license lock.
      if (scope==='ADMIN' && ['HISTORY','INVENTORY','USAGE_REVIEW'].includes(operation) && usage.enabled(tenant))
        p.reviewUsage=await usage.reviewer(p);
      if(scope==='ADMIN'&&['HISTORY','INVENTORY','ACTIVITY_REVIEW'].includes(operation)&&activity.products(tenant).length)
        p.reviewActivity=await usage.reviewer(p,'review_activity');
      if (operation === 'REPORT') {
        if (exporting) await licenseBudget(`${tenant}:user:${p.actor}:REPORT_EXPORT`, 5);
        p.exportReports = await canExport(p, req.query.productId);
      }
      const transaction = ["SUPPORT_MANDATE","PAID_CHANGE","RENEWAL_OPTIONS","AGREEMENT_RESPONSE"].includes(operation) ? withFreshCommerceContext : withFreshTenantContext;
      const result = await transaction(ctx, tx => fn(tx, p, req, token));
      if(afterCommit) return await afterCommit(result,p,req,res);
      successResponse(res, result, ['PAIR','ACTIVATE','OPEN_TICKET','REPLY','PREPARE_VERSION','PLAN_DRAFT'].includes(operation) ? 201 : 200);
    } catch (error) {
      const status = (error as AppError).statusCode;
      if (status === 429) res.set('Retry-After','60');
      // A denied transaction rolls back. Keep its sanitized outcome separately.
      if (status && (status < 500 || operation.startsWith('DOWNLOAD')) && status !== 429) {
        try {
          await withFreshTenantContext(ctx, tx => audit(tx, p, exporting ? 'REPORT_EXPORT_DENIED' : `${operation}_DENIED`, p.verifiedUnit, { code: (error as AppError).code ?? 'DENIED' }));
        } catch { return next(createError(503, 'DECISION_UNAVAILABLE', 'Unable to record licensing decision')); }
      }
      next(error);
    }
  };
}

export const verifyOwnedLicense = run('OWNER','VERIFY', async (tx,p,req) => {
  const input = verification.parse(req.body);
  const state = await licenseState(tx,p,input);
  await audit(tx,p,'VERIFY',state.key.id,{ status: state.decision.status });
  return state.decision;
});
router.post('/verify', authenticate, verifyOwnedLicense);
router.post('/public/verify', async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  try {
    await licenseBudget(`public-verify:${req.ip}`, 20);
    successResponse(res, await verifyPublicLicense(req.body));
  } catch (error) { next(error); }
});
router.get('/me/licenses', authenticate, run('OWNER','LIST', async (tx,p,req) => {
  const library = { ...await listOwned(tx,p,libraryQuery.parse(req.query)),
    ...(await showTransfers(tx,p)?{personalTransfers:true}:{}),
    ...(agreementChannel(p) ? { enterpriseAgreements: true } : {}) };
  const [pool] = await teamPools(tx,p.tenant);
  if (!pool) return library;
  const membership = await tx.organizationMember.findFirst({
    where: { tenant_id: p.tenant, org_id: pool.org, user_id: p.actor }, select: { id: true },
  });
  return membership ? { ...library, teamSeats: true } : library;
}));
router.get('/me/transfers',authenticate,run('TRANSFER','TRANSFER_INBOX',(tx,p)=>transferInbox(tx,p)));
router.post('/me/transfers',authenticate,(req,res,next)=>['OFFER','ACCEPT'].includes(req.body?.action)?requireStepUp('LICENSE_TRANSFER')(req,res,next):next(),
  run('TRANSFER','TRANSFER_DECISION',(tx,p,req,token)=>transfer(tx,p,transferInput.parse(req.body),token,req.stepUp)));
router.get('/me/team-seats', authenticate, run('TEAM','TEAM_STATUS', (tx,p) => teamSeats(tx,p)));
router.post('/me/team-seats', authenticate, (req,res,next)=>req.body?.scope==='SUCCESSOR'?requireStepUp('LICENSE_SUCCESSION')(req,res,next):next(), run('TEAM','TEAM_SEAT', (tx,p,req,token) =>
  teamSeats(tx,p,teamInput.parse(req.body),token,req.stepUp)));
router.post('/me/licenses/:id/reveal', authenticate, requireStepUp('REVEAL_LICENSE_KEY'), run('OWNER','REVEAL', (tx,p,req) =>
  revealOwned(tx,p,uuid.parse(req.params.id),req.stepUp!.reauthenticatedAt)));
router.post('/me/licenses/:id/rotate', authenticate, requireStepUp('ROTATE_LICENSE_KEY'), run('OWNER','ROTATE_KEY',(tx,p,req,token)=>{
  z.object({confirmDisconnect:z.literal(true)}).strict().parse(req.body);
  return rotateOwned(tx,p,uuid.parse(req.params.id),ifMatch(req),token,req.stepUp!);
}));
router.post('/me/licenses/:id/pairings', authenticate, run('OWNER','PAIR', (tx,p,req,token) =>
  pair(tx,p,uuid.parse(req.params.id),pairing.parse(req.body),token)));
router.get('/me/licenses/:id/activations', authenticate, run('OWNER','HISTORY', (tx,p,req) =>
  history(tx,p,uuid.parse(req.params.id),uuid.optional().parse(req.query.cursor))));
const signedRelease = run('INSTALLATION','RELEASE', async (tx,p,req,token) => {
  const id = uuid.parse(req.params.activationId);
  const input = releaseBody.parse(req.body);
  await prove(tx,p,req,id);
  return release(tx,p,id,input.reason,token);
});
const releaseWithProof: RequestHandler = (req,res,next) => {
  if (req.get('signature')) return signedRelease(req,res,next);
  next();
};
router.post('/activations/:activationId/deactivate', releaseWithProof, authenticate, run('OWNER','RELEASE', (tx,p,req,token) =>
  release(tx,p,uuid.parse(req.params.activationId),releaseBody.parse(req.body).reason,token)));

const inspect: Handler = async (tx,p,req) => {
  const id = uuid.parse(req.params.id);
  const caseReason = p.scope === 'ADMIN' ? reason.parse(req.get('x-case-reason')) : 'Vendor license management';
  const data = await history(tx,p,id,uuid.optional().parse(req.query.cursor));
  await audit(tx,p,'INSPECT',p.verifiedUnit,{ licenseId: id, reason: caseReason });
  return data;
};
router.get('/vendor/licenses/:id/activations', authenticate, requireRoles('VENDOR'), requirePermission('licensing','read'), run('VENDOR','HISTORY',inspect));
function reportRoute(scope:'ADMIN'|'VENDOR'){
  return run(scope,'REPORT',(tx,p,req)=>report(tx,p,req.query,scope==='ADMIN'?reason.parse(req.get('x-case-reason')):undefined),
    async(result,_p,_req,res)=>{
      if(!result.attachment){successResponse(res,result.view);return;}
      const {exportId,bytes}=result.attachment;
      res.set('Content-Disposition',`attachment; filename="license-report-${exportId}.json"`)
        .set('X-Content-Type-Options','nosniff').type('application/json').send(bytes);
    });
}
router.get('/admin/reports',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','report'),reportRoute('ADMIN'));
router.get('/vendor/reports',authenticate,requireRoles('VENDOR'),requirePermission('licensing','report'),reportRoute('VENDOR'));
router.get('/admin/licenses',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','read'),run('ADMIN','INVENTORY',(tx,p,req)=>
  staff.inventory(tx,p,req.query,reason.parse(req.get('x-case-reason')),req.user!.roleId,req.user!.roleName==='SUPER_ADMIN')));
router.get('/admin/licenses/:id/events',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','audit'),run('ADMIN','EVENTS',(tx,p,req)=>
  staff.events(tx,p,uuid.parse(req.params.id),reason.parse(req.get('x-case-reason')),staff.page.parse(req.query).before)));
router.get('/admin/licenses/:id/payments',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','reconcile'),run('ADMIN','PAYMENTS',async(tx,p,req)=>{
  const canReview=req.user!.roleName==='SUPER_ADMIN'||!!await tx.permission.findFirst({where:{role_id:req.user!.roleId,resource:'licensing',action:'review_recovery'},select:{id:true}});
  return staff.payments(tx,p,uuid.parse(req.params.id),reason.parse(req.get('x-case-reason')),staff.page.parse(req.query).before,canReview);
}));
router.post('/admin/licenses/:id/payments',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','reconcile'),requirePermission('licensing','allocate_refund'),
  run('ADMIN','ALLOCATE_REFUND',(tx,p,req,token)=>staff.allocateRefund(tx,p,uuid.parse(req.params.id),staff.allocation.parse(req.body),ifMatch(req),token)));
router.post('/admin/licenses/:id/activations/:activationId/reset',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','reset'),run('ADMIN','RESET',(tx,p,req,token)=>{
  const revision=z.string().regex(/^"[1-9]\d*"$/).parse(req.get('if-match'));
  return staff.reset(tx,p,uuid.parse(req.params.id),uuid.parse(req.params.activationId),z.object({reason}).strict().parse(req.body).reason,Number(revision.slice(1,-1)),token);
}));
router.get('/admin/licenses/:id/activations', authenticate, requireRoles('ADMIN','SUPER_ADMIN'), requirePermission('licensing','read'), run('ADMIN','HISTORY',inspect));

// Installation calls use delegated proof, not an account session. A valid
// signature alone never authorizes an expired pairing or a closed binding.
async function prove(tx: Prisma.TransactionClient, p: Principal, req: Request, id: string) {
  const row = await tx.licenseActivation.findUnique({ where: { id, tenant_id: p.tenant } });
  if (!row || row.closed_at) throw createError(401,'INVALID_PROOF','Invalid installation proof');
  await verifyInstallationProof(req, id, row.public_key);
  p.verifiedUnit = row.license_id;
  await licenseBudget(`${p.tenant}:installation:${id}`,60);
  return row;
}
router.post('/activations', run('INSTALLATION','ACTIVATE', async (tx,p,req,token) => {
  const input = redemption.parse(req.body);
  const row = await prove(tx,p,req,input.pairingId);
  return redeem(tx,p,row.license_id,input,token);
}));
router.post('/installations/check', run('INSTALLATION','CHECK', async (tx,p,req) => {
  const input = checkBody.parse(req.body);
  const row = await prove(tx,p,req,input.activationId);
  const state = await licenseState(tx,p,{ unit: row.license_id, productId: input.productId });
  // Re-read under the unit lock: a concurrent deactivation may have won.
  const current = await tx.licenseActivation.findFirst({ where: { ...state.open, id: row.id } });
  if (!current) throw createError(401,'INVALID_PROOF','Invalid installation proof');
  if (input.installedVersion && input.installedVersion !== current.installed_version && state.decision.use.allowed) {
    await tx.licenseActivation.update({ where: { id: row.id }, data: { installed_version: input.installedVersion } });
  }
  await audit(tx,p,'CHECK',row.license_id,{ activationId: row.id, status: state.decision.status });
  const graceHours = state.terms.offlineGraceHours ?? 0;
  if (!graceHours || !state.decision.use.allowed || !state.standing) return state.decision;
  const deadlines = [+state.decision.asOf + graceHours * 3600000];
  for (const right of [state.decision.use, state.decision.support, state.decision.updates]) {
    if (right.allowed && right.endsAt) deadlines.push(+right.endsAt);
  }
  const offlineUntil = new Date(Math.min(...deadlines));
  if (offlineUntil <= state.decision.asOf) return state.decision;
  const offlineLease = releases.signOfflineLease({
    version: 1, tenantId: p.tenant, productId: input.productId, licenseId: state.decision.licenseId,
    activationId: row.id, issuedAt: state.decision.asOf.toISOString(), expiresAt: offlineUntil.toISOString(),
    decision: { use: 'allow', support: state.decision.support.allowed, updates: state.decision.updates.allowed },
  });
  return { ...state.decision, offlineLease: { ...offlineLease, expiresAt: offlineUntil.toISOString() } };
}));

const authorizeAction: RequestHandler = (req,res,next) => {
  const body = actionBody.safeParse(req.body);
  if (!body.success) return next(body.error);
  return requirePermission('licensing',body.data.action.toLowerCase())(req,res,next);
};
const manage: Handler = (tx,p,req,token) => {
  const input = actionBody.parse(req.body);
  const revision = z.string().regex(/^"[1-9]\d*"$/).parse(req.get('if-match'));
  return moderate(tx,p,uuid.parse(req.params.id),input.action,input.reason,Number(revision.slice(1,-1)),token);
};
router.post('/vendor/licenses/:id/actions', authenticate, requireRoles('VENDOR'), authorizeAction, run('VENDOR','MODERATE',manage));
const adminAction:RequestHandler=(req,res,next)=>{
  const dispute=staff.disputeAction.safeParse(req.body);
  const recovery=staff.recoveryAction.safeParse(req.body);
  if(!dispute.success&&!recovery.success)return authorizeAction(req,res,next);
  return requirePermission('licensing','reconcile')(req,res,err=>{
    if(err)return next(err);
    return requirePermission('licensing',recovery.success?'review_recovery':'manage_disputes')(req,res,next);
  });
};
router.post('/admin/licenses/:id/actions', authenticate, requireRoles('ADMIN','SUPER_ADMIN'), adminAction,
  run('ADMIN','MODERATE',(tx,p,req,token)=>{
    const dispute=staff.disputeAction.safeParse(req.body);
    const recovery=staff.recoveryAction.safeParse(req.body);
    if(recovery.success)return staff.reviewPurchase(tx,p,uuid.parse(req.params.id),recovery.data,ifMatch(req),token);
    return dispute.success?staff.decideDispute(tx,p,uuid.parse(req.params.id),dispute.data,ifMatch(req),token):manage(tx,p,req,token);
  }));

// The existing CRM endpoint dispatches only explicitly linked cases here.
export const technicalCase = run('OWNER','OPEN_TICKET',(tx,p,req,token) =>
  support.openTechnical(tx,p,support.technicalTicket.parse(req.body),token));
const listCases: Handler = (tx,p,req) => support.tickets(tx,p,req.query);
const readCase: Handler = (tx,p,req) => support.thread(tx,p,uuid.parse(req.params.ticketId),uuid.optional().parse(req.query.cursor));
const replyCase: Handler = (tx,p,req,token) => {
  const body = z.object({ message: z.string().trim().min(1).max(5000), attachmentIds: z.array(uuid).max(5).default([]) }).strict().parse(req.body);
  return support.reply(tx,p,uuid.parse(req.params.ticketId),body.message,token,body.attachmentIds);
};
router.get('/tickets', authenticate, run('OWNER','TICKETS',listCases));
router.get('/tickets/:ticketId', authenticate, run('OWNER','THREAD',readCase));
router.post('/tickets/:ticketId/replies', authenticate, run('OWNER','REPLY',replyCase));
router.get('/vendor/tickets', authenticate, requireRoles('VENDOR'), requirePermission('licensing','support'), run('VENDOR','TICKETS',listCases));
router.get('/vendor/tickets/:ticketId', authenticate, requireRoles('VENDOR'), requirePermission('licensing','support'), run('VENDOR','THREAD',readCase));
router.post('/vendor/tickets/:ticketId/replies', authenticate, requireRoles('VENDOR'), requirePermission('licensing','support'), run('VENDOR','REPLY',replyCase));
router.patch('/vendor/tickets/:ticketId', authenticate, requireRoles('VENDOR'), requirePermission('licensing','support'), run('VENDOR','TICKET_STATUS', (tx,p,req,token) => {
  const body = z.object({ status: z.enum(['IN_PROGRESS','RESOLVED','CLOSED']), reason }).strict().parse(req.body);
  return support.setTicketStatus(tx,p,uuid.parse(req.params.ticketId),body.status,body.reason,token);
}));
const extend: Handler = (tx,p,req,token) => {
  const revision = z.string().regex(/^"[1-9]\d*"$/).parse(req.get('if-match'));
  return support.extendSupport(tx,p,uuid.parse(req.params.id),support.extension.parse(req.body),Number(revision.slice(1,-1)),token);
};
router.post('/vendor/licenses/:id/extensions', authenticate, requireRoles('VENDOR'), requirePermission('licensing','extend_support'), run('VENDOR','EXTEND_SUPPORT',extend));
router.post('/admin/licenses/:id/extensions', authenticate, requireRoles('ADMIN','SUPER_ADMIN'), requirePermission('licensing','extend_support'), run('ADMIN','EXTEND_SUPPORT',extend));

router.post('/vendor/products/:productId/versions', authenticate, requireRoles('VENDOR'), requirePermission('licensing','release'), run('VENDOR','PREPARE_VERSION', (tx,p,req,token) =>
  releases.prepare(tx,p,z.coerce.number().int().positive().parse(req.params.productId),releases.versionInput.parse(req.body),token)));
// Authenticate and verify the draft before buffering. No database transaction is
// held while the client streams the package, during scan, or during storage I/O.
const authorizeUpload: RequestHandler = async (req,res,next) => {
  res.set('Cache-Control','private, no-store');
  try {
    if (!req.tenantId || !req.user) throw createError(403,'TENANT_REQUIRED','A valid tenant is required');
    const p: Principal = { tenant: req.tenantId, actor: req.user.userId, scope: 'VENDOR' };
    const id = uuid.parse(req.params.versionId);
    await licenseBudget(`${p.tenant}:vendor:${p.actor}:upload`,10);
    const { row } = await withFreshTenantContext(getServiceContext('licensing'),tx => releases.ownedVersion(tx,p,id));
    if (row.published_at) throw createError(409,'RELEASE_IMMUTABLE','Version already published');
    if (!req.is('application/octet-stream') || Number(req.get('content-length')) !== row.size) {
      throw createError(422,'PACKAGE_MISMATCH','Provide the declared package bytes and length');
    }
    res.locals.release = row;
    next();
  } catch (err) { next(err); }
};
const storeUpload: RequestHandler = async (req,res,next) => {
  try {
    const row = res.locals.release;
    if (!Buffer.isBuffer(req.body) || req.body.length !== row.size) throw createError(422,'PACKAGE_MISMATCH','Unexpected package length');
    const scan = await storePrivateFile(req.body,row.tenant_id,row.id,row.sha256,'releases');
    const p: Principal = { tenant: row.tenant_id, actor: req.user!.userId, scope: 'VENDOR' };
    const result = await withFreshTenantContext(getServiceContext('licensing'),tx => releases.markUploaded(tx,p,row.id,scan));
    successResponse(res,result);
  } catch (err) { next(err); }
};
router.put('/vendor/versions/:versionId/package', authenticate, requireRoles('VENDOR'), requirePermission('licensing','release'), authorizeUpload, raw({ type: 'application/octet-stream', limit: '16mb', inflate: false }), storeUpload);
router.post('/vendor/versions/:versionId/publish', authenticate, requireRoles('VENDOR'), requirePermission('licensing','release'), run('VENDOR','PUBLISH_VERSION', (tx,p,req,token) =>
  releases.publish(tx,p,uuid.parse(req.params.versionId),releases.publishInput.parse(req.body),token)));
router.post('/vendor/versions/:versionId/withdraw', authenticate, requireRoles('VENDOR'), requirePermission('licensing','release'), run('VENDOR','WITHDRAW_VERSION', (tx,p,req,token) =>
  releases.withdraw(tx,p,uuid.parse(req.params.versionId),z.object({ reason }).strict().parse(req.body).reason,token)));
router.post('/vendor/versions/:versionId/restore', authenticate, requireRoles('VENDOR'), requirePermission('licensing','release'), run('VENDOR','RESTORE_VERSION', (tx,p,req,token) =>
  releases.restore(tx,p,uuid.parse(req.params.versionId),z.object({ reason }).strict().parse(req.body).reason,token)));
router.get('/me/licenses/:id/versions', authenticate, run('OWNER','VERSIONS', (tx,p,req) =>
  releases.versions(tx,p,uuid.parse(req.params.id),releases.versionsQuery.parse(req.query))));
router.post('/updates/check', run('INSTALLATION','CHECK', async (tx,p,req) => {
  const input = releases.updateCheck.parse(req.body);
  const row = await prove(tx,p,req,input.activationId);
  return releases.checkUpdate(tx,p,row.license_id,input);
}));

const itemId = z.coerce.number().int().positive();
const ifMatch = (req: Request) => Number(z.string().regex(/^"[1-9]\d{0,8}"$/).parse(req.get('if-match')).slice(1,-1));
router.post('/me/licenses/:id/activity-review',authenticate,run('OWNER','ACTIVITY_REVIEW',(tx,p,req,token)=>
  activity.record(tx,p,uuid.parse(req.params.id),activity.appeal.parse(req.body),ifMatch(req),token)));
router.post('/admin/licenses/:id/activity-review',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','read'),requirePermission('licensing','review_activity'),run('ADMIN','ACTIVITY_REVIEW',(tx,p,req,token)=>
  activity.record(tx,p,uuid.parse(req.params.id),activity.decision.parse(req.body),ifMatch(req),token)));
router.post('/me/licenses/:id/compliance',authenticate,run('OWNER','USAGE_REVIEW',(tx,p,req,token)=>
  usage.record(tx,p,uuid.parse(req.params.id),usage.declaration.parse(req.body),ifMatch(req),token)));
router.post('/admin/licenses/:id/compliance',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','read'),requirePermission('licensing','review_compliance'),run('ADMIN','USAGE_REVIEW',(tx,p,req,token)=>
  usage.record(tx,p,uuid.parse(req.params.id),usage.review.parse(req.body),ifMatch(req),token)));
router.get('/me/agreements', authenticate, run('OWNER','AGREEMENTS', (tx,p,req) =>
  agreements(tx,p,undefined,itemId.optional().parse(req.query.before))));
router.post('/me/agreements', authenticate, run('OWNER','AGREEMENT_RESPONSE', (tx,p,req,token) =>
  agreements(tx,p,undefined,undefined,ownerDecision.parse(req.body),token)));
router.get('/vendor/products/:productId/branding',authenticate,requireRoles('VENDOR'),requirePermission('licensing','publish'),run('VENDOR','BRAND_HISTORY',(tx,p,req)=>
  brands.history(tx,p,itemId.max(2147483647).parse(req.params.productId),guides.pageQuery.parse(req.query).before)));
router.post('/vendor/products/:productId/branding',authenticate,requireRoles('VENDOR'),requirePermission('licensing','publish'),run('VENDOR','BRAND_MANAGE',(tx,p,req,token)=>
  brands.manage(tx,p,itemId.max(2147483647).parse(req.params.productId),brands.input.parse(req.body),token)));
router.get('/admin/branding',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','review_brand'),run('ADMIN','BRAND_QUEUE',(tx,p,req)=>
  brands.queue(tx,p,reason.parse(req.get('x-case-reason')),guides.pageQuery.parse(req.query).before)));
router.post('/admin/branding/:id',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','review_brand'),run('ADMIN','BRAND_REVIEW',(tx,p,req,token)=>
  brands.review(tx,p,itemId.max(2147483647).parse(req.params.id),{...brands.decision.parse(req.body),version:ifMatch(req)},token)));
router.get('/vendor/products/:productId/webhooks', authenticate, requireRoles('VENDOR'), requirePermission('licensing','publish'), run('VENDOR','WEBHOOK_HISTORY', (tx,p,req) =>
  hooks.overview(tx,p,itemId.parse(req.params.productId),hooks.historyQuery.parse(req.query))));
router.post('/vendor/products/:productId/webhooks', authenticate, requireRoles('VENDOR'), requirePermission('licensing','publish'), run('VENDOR','WEBHOOK_MANAGE', (tx,p,req,token) =>
  hooks.manage(tx,p,itemId.parse(req.params.productId),hooks.command.parse(req.body),token)));
router.get('/vendor/products/:productId/agreements', authenticate, requireRoles('VENDOR'), requirePermission('licensing','publish'), run('VENDOR','AGREEMENTS', (tx,p,req) =>
  agreements(tx,p,itemId.parse(req.params.productId),itemId.optional().parse(req.query.before))));
router.post('/vendor/products/:productId/agreements', authenticate, requireRoles('VENDOR'), requirePermission('licensing','publish'), run('VENDOR','AGREEMENT_OFFER', (tx,p,req,token) =>
  agreements(tx,p,itemId.parse(req.params.productId),undefined,vendorDecision.parse(req.body),token)));
// Mounted only by the governance router for the explicit LICENSE_PLAN subject.
export const licensePolicyReview = run('ADMIN', 'PLAN_POLICY', async (tx, p, req, token) => {
  if (req.method !== 'POST') {
    z.strictObject({ subject: z.literal('LICENSE_PLAN') }).parse(req.query);
    return plans.reviewPolicy(tx, p, itemId.max(2147483647).parse(req.params.policyId), reason.parse(req.get('x-case-reason')));
  }
  const input = plans.policyDecision.parse(req.body);
  return plans.reviewPolicy(tx, p, input.policyId, input.reason, { input, token, revision: ifMatch(req) });
});
router.get('/vendor/products/:productId/plans', authenticate, requireRoles('VENDOR'), requirePermission('licensing','read'), run('VENDOR','PLANS', async (tx,p,req) => {
  const product = itemId.parse(req.params.productId);
  return { ...await plans.plans(tx,p,product,itemId.optional().parse(req.query.before)),
    ...(agreementChannel(p,product) ? { enterpriseAgreements: true } : {}) };
}));
router.post('/vendor/products/:productId/plans', authenticate, requireRoles('VENDOR'), requirePermission('licensing','manage'), run('VENDOR','PLAN_DRAFT', (tx,p,req,token) =>
  plans.draft(tx,p,{ productId: itemId.parse(req.params.productId) },plans.planInput.parse(req.body),token)));
router.post('/vendor/plans/:planId/revisions', authenticate, requireRoles('VENDOR'), requirePermission('licensing','manage'), run('VENDOR','PLAN_DRAFT', (tx,p,req,token) =>
  plans.draft(tx,p,{ planId: uuid.parse(req.params.planId), revision: ifMatch(req) },plans.planInput.parse(req.body),token)));
router.post('/vendor/plans/:planId/revisions/:revision/state', authenticate, requireRoles('VENDOR'), requirePermission('licensing','publish'), run('VENDOR','PLAN_STATE', (tx,p,req,token) => {
  const revision = itemId.parse(req.params.revision);
  if (revision !== ifMatch(req)) throw createError(412,'STALE_REVISION','Revision mismatch');
  return plans.transition(tx,p,uuid.parse(req.params.planId),revision,plans.transitionInput.parse(req.body),token);
}));


// Attachments remain private and unavailable until bound to an authorized reply.
function fileHandler(scope: 'OWNER'|'VENDOR', upload: boolean): RequestHandler {
  return async (req,res,next) => {
    res.set('Cache-Control','private, no-store');
    try {
      if (!req.tenantId || !req.user) throw createError(403,'TENANT_REQUIRED','A valid tenant is required');
      const p: Principal = { tenant: req.tenantId, actor: req.user.userId, scope };
      const id = uuid.parse(req.params.ticketId);
      const ctx = { ...getServiceContext('licensing'), tenantId: p.tenant, platformRole: null, userId: p.actor };
      await licenseBudget(`${p.tenant}:${p.actor}:support-files:${upload}`,upload ? 10 : 60);
      if (upload) {
        const token = uuid.parse(req.get('idempotency-key'));
        const mime = z.enum(['image/jpeg','image/png','image/webp','image/avif']).parse(req.get('content-type'));
        if (!Buffer.isBuffer(req.body) || !req.body.length) throw createError(400,'INVALID_ATTACHMENT','Image bytes required');
        await withFreshTenantContext(ctx, tx => support.authorizeAttachment(tx,p,id));
        await verifyImageBuffer(req.body,mime);
        const sha256 = createHash('sha256').update(req.body).digest('hex');
        const scan = await storePrivateFile(req.body,p.tenant,id,sha256,'support');
        const file = { sha256, scan_state: scan, size: req.body.length, mime_type: mime };
        const result = await withFreshTenantContext(ctx,tx => support.attach(tx,p,id,token,file));
        successResponse(res,result,201);
      } else {
        const attachmentId = uuid.parse(req.params.attachmentId);
        const file = await withFreshTenantContext(ctx, tx => support.attachment(tx,p,id,attachmentId));
        const bytes = await readPrivateFile(p.tenant,id,file.sha256,file.size,'support');
        res.set('X-Content-Type-Options','nosniff');
        res.set('Content-Disposition',`attachment; filename="support-${attachmentId}.${file.mime_type.slice(6)}"`);
        res.type(file.mime_type).send(bytes);
      }
    } catch (err) { next(err); }
  };
}
const image = raw({ type: 'image/*', limit: MAX_VERIFIED_IMAGE_BYTES, inflate: false });
router.post('/tickets/:ticketId/attachments', authenticate, image, fileHandler('OWNER',true));
router.post('/tickets/:ticketId/attachments/:attachmentId/access', authenticate, fileHandler('OWNER',false));
router.post('/vendor/tickets/:ticketId/attachments', authenticate, requireRoles('VENDOR'), requirePermission('licensing','support'), image, fileHandler('VENDOR',true));
router.post('/vendor/tickets/:ticketId/attachments/:attachmentId/access', authenticate, requireRoles('VENDOR'), requirePermission('licensing','support'), fileHandler('VENDOR',false));
router.get('/vendor/products', authenticate, requireRoles('VENDOR'), requirePermission('licensing','read'), run('VENDOR','WORKSPACE',(tx,p,req) =>
  vendor.workspace(tx,p,req.query)));
router.get('/vendor/licenses', authenticate, requireRoles('VENDOR'), requirePermission('licensing','read'), run('VENDOR','LICENSES',(tx,p,req) =>
  vendor.issued(tx,p,req.query)));
router.get('/vendor/products/:productId/versions', authenticate, requireRoles('VENDOR'), requirePermission('licensing','read'), run('VENDOR','VERSIONS',(tx,p,req) =>
  vendor.versionList(tx,p,itemId.parse(req.params.productId),uuid.optional().parse(req.query.cursor))));
router.get('/vendor/licenses/:id/events', authenticate, requireRoles('VENDOR'), requirePermission('licensing','read'), run('VENDOR','EVENTS',(tx,p,req) =>
  vendor.events(tx,p,uuid.parse(req.params.id),itemId.optional().parse(req.query.before))));
router.get('/me/managed-products', authenticate, run('OWNER','MANAGED_PRODUCTS',async (tx,p,req)=>{
  const ids=z.array(itemId.max(2147483647)).min(1).max(100).parse(z.string().parse(req.query.ids).split(','));
  const products=await tx.digitalProduct.findMany({where:{tenant_id:p.tenant,product_id:{in:ids},managed_licensing:true,
    product:{tenant_id:p.tenant,product_type:'DIGITAL',status:'ACTIVE'}},select:{product_id:true}});
  return products.map(row=>row.product_id);
}));
function catalog(kind:'plans'|'guides'|'ratings'):RequestHandler {return async (req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  try {
    const productId=itemId.max(2147483647).parse(req.params.productId);
    const {before}=guides.pageQuery.parse(kind==='ratings'?z.strictObject({}).parse(req.query):kind==='guides'?req.query:{before:req.query.before});
    await licenseBudget(`catalog:${req.ip}`,120);
    const {catalogPlatformContext}=await import('../services/storefront.service.js');
    const product=await withFreshTenantContext(catalogPlatformContext(),tx=>tx.product.findFirst({
      where:{id:productId,status:'ACTIVE',product_type:'DIGITAL',tenant_id:req.tenantId??undefined},select:{tenant_id:true}}));
    if(!product?.tenant_id)throw createError(404,'NOT_FOUND','Digital product not found');
    const tenant=product.tenant_id;
    const data=await withFreshTenantContext({...getServiceContext('licensing.catalog'),tenantId:tenant,platformRole:null,userId:null},
      async tx=>kind==='ratings'?support.ratingSummary(tx,tenant,productId):kind==='guides'?guides.publicGuides(tx,tenant,productId,before):plans.catalogPlans(tx,tenant,productId,before));
    successResponse(res,data);
  }catch(err){next(err);}
 };}
router.get('/products/:productId/support-ratings',catalog('ratings'));
router.post('/tickets/:ticketId/rating',authenticate,run('OWNER','RATE_SUPPORT',(tx,p,req,token)=>
  support.rate(tx,p,uuid.parse(req.params.ticketId),support.ratingInput.parse(req.body),req.get('if-match')===undefined?undefined:ifMatch(req),token)));
router.get('/admin/support-ratings',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','review_feedback'),run('ADMIN','RATING_QUEUE',(tx,p,req)=>
  support.reviewQueue(tx,p,reason.parse(req.get('x-case-reason')),guides.pageQuery.parse(req.query).before)));
router.post('/admin/support-ratings/:ticketId',authenticate,requireRoles('ADMIN','SUPER_ADMIN'),requirePermission('licensing','review_feedback'),run('ADMIN','REVIEW_NOTE',(tx,p,req,token)=>{
  const body=z.strictObject({accept:z.boolean(),reason}).parse(req.body);
  return support.reviewNote(tx,p,uuid.parse(req.params.ticketId),body.accept,body.reason,ifMatch(req),token);
}));
router.get('/products/:productId/plans',catalog('plans'));
router.get('/products/:productId/guides',catalog('guides'));
router.get('/me/products/:productId/guides',authenticate,run('OWNER','READ_GUIDES',(tx,p,req)=>
  guides.buyerGuides(tx,p,itemId.max(2147483647).parse(req.params.productId),guides.buyerQuery.parse(req.query))));
router.get('/vendor/products/:productId/guides',authenticate,requireRoles('VENDOR'),requirePermission('licensing','read'),run('VENDOR','LIST_GUIDES',(tx,p,req)=>
  guides.sellerList(tx,p,itemId.max(2147483647).parse(req.params.productId),guides.pageQuery.parse(req.query).before)));
const guidePermission:RequestHandler=(req,res,next)=>requirePermission('licensing',req.body?.action==='DRAFT'?'manage':'publish')(req,res,next);
router.post('/vendor/products/:productId/guides',authenticate,requireRoles('VENDOR'),guidePermission,run('VENDOR','WRITE_GUIDE',(tx,p,req,token)=>
  guides.writeGuide(tx,p,itemId.max(2147483647).parse(req.params.productId),guides.guideInput.parse(req.body),token)));
router.post('/me/licenses/:id/support-mandate',authenticate,(req,res,next)=>req.body?.action==='START'?requireStepUp('LICENSE_SUPPORT_MANDATE')(req,res,next):next(),
  run('OWNER','SUPPORT_MANDATE',(tx,p,req,token)=>mandates.change(tx,p,uuid.parse(req.params.id),mandates.input.parse(req.body),token,req.stepUp)));
router.get('/me/licenses/:id/renewals',authenticate,run('OWNER','RENEWAL_OPTIONS',(tx,p,req)=>
  renewals.options(tx,p,uuid.parse(req.params.id),z.coerce.number().int().positive().optional().parse(req.query.before))));
router.post('/me/licenses/:id/renewals',authenticate,run('OWNER','PAID_CHANGE',(tx,p,req,token)=>
  renewals.purchase(tx,p,uuid.parse(req.params.id),renewals.acceptance.parse(req.body),token)));
router.get('/me/licenses/:id/downloads', authenticate, run('OWNER','DOWNLOAD_HISTORY',(tx,p,req)=>
  downloads.history(tx,p,uuid.parse(req.params.id),uuid.optional().parse(req.query.cursor))));

function grant(scope:'OWNER'|'INSTALLATION') {
  return run(scope,'DOWNLOAD_GRANT',async(tx,p,req,token)=>{
    const input=downloads.grantInput.parse(req.body);
    if(scope==='INSTALLATION')await prove(tx,p,req,uuid.parse(input.activationId));
    return downloads.issue(tx,p,input,token);
  });
}

// Hold a bounded per-process slot through socket completion (not just storage
// I/O). Packages are at most 16 MiB; don't hold a transaction over network I/O.
const reserveDelivery = downloads.deliverySlots();
function consume(scope:'OWNER'|'INSTALLATION') {
  return run(scope,'DOWNLOAD_CONSUME',async(tx,p,req,token)=>{
    if(req.get('range'))throw createError(416,'FULL_DOWNLOAD_REQUIRED','Partial downloads are not supported');
    const input=downloads.consumeInput.parse(req.body);
    if(scope==='INSTALLATION')await prove(tx,p,req,uuid.parse(input.activationId));
    return {file:await downloads.exchange(tx,p,input),input,token};
  },async({file,input,token},p,req,res)=>{
    if(res.destroyed)return;
    const free = reserveDelivery(p.tenant, file.recordId);
    try {
      const bytes=await readPrivateFile(p.tenant,file.id,file.sha256,file.size,'releases')
        .catch(()=>{throw createError(503,'FILE_UNAVAILABLE','Unable to verify private package');});
      if(res.destroyed){free();return;}
      const ctx={...getServiceContext('licensing'),tenantId:p.tenant,platformRole:null,userId:p.actor||null};
      await withFreshTenantContext(ctx,tx=>downloads.exchange(tx,p,input,token));
      if(res.destroyed){free();return;}
      res.once('finish',free);res.once('close',free);
      res.set('Cache-Control','private, no-store, no-transform');
      res.set('Content-Disposition',`attachment; filename="windels-${file.version}.bin"`);
      res.set('X-Content-Type-Options','nosniff');
      res.set('Content-Digest',`sha-256=:${Buffer.from(file.sha256,'hex').toString('base64')}:`);
      res.type('application/octet-stream').set('Content-Length',String(bytes.length));
      res.end(bytes);
    } catch(error){free();throw error;}
  });
}
const signed=(handler:RequestHandler):RequestHandler=>(req,res,next)=>req.get('signature')?handler(req,res,next):next();
router.post('/downloads',signed(grant('INSTALLATION')),authenticate,grant('OWNER'));
router.post('/downloads/consume',signed(consume('INSTALLATION')),authenticate,consume('OWNER'));

export { router as licensingRoutes };
