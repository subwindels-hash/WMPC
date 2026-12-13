import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { canTransitionSupportTicket, createSupportTicket } from './customer360.service.js';
import { audit, change, licenseState, receipt, type Principal } from './licenseActivation.service.js';
import { rightWindow, term } from './licensing.service.js';

type Tx = Prisma.TransactionClient;
const missing = () => createError(404, 'NOT_FOUND', 'Product support case not found');
const expired = () => createError(422, 'SUPPORT_INACTIVE', 'Active technical support is required');
const uuid = z.string().uuid().toLowerCase();
export const technicalTicket = z.object({
  category: z.literal('PRODUCT_TECHNICAL'), licenseId: uuid,
  subject: z.string().trim().min(3).max(200), description: z.string().trim().min(10).max(5000),
  priority: z.enum(['LOW','MEDIUM','HIGH','CRITICAL']).optional(),
}).strict();
export const extension = z.object({
  reason: z.string().trim().min(3).max(500), term: term.refine(t => t.mode !== 'NONE'),
}).strict();

export async function extendSupport(tx: Tx, p: Principal, id: string, input: z.infer<typeof extension>, revision: number, token: string) {
  if (p.scope !== 'VENDOR' && p.scope !== 'ADMIN') throw missing();
  const state = await licenseState(tx,p,{ publicId: id });
  const previous = await receipt(tx,p,'EXTEND_SUPPORT',token,JSON.stringify([id,input,revision]),id);
  if (previous) return state.decision;
  if (revision !== state.decision.revision) throw createError(412,'STALE_REVISION','Refresh this license before extending support');
  if (!state.standing) throw createError(422,'LICENSE_BLOCKED','License is not eligible for extensions');
  const where = { ...state.base, kind: 'SUPPORT' };
  const old = await tx.licenseRight.findFirstOrThrow({ where });
  if (old.mode === 'PERPETUAL') throw createError(409,'ALREADY_PERPETUAL','This license already includes lifetime support');
  const now = state.decision.asOf;
  const active = old.ends_at && old.ends_at > now;
  const window = rightWindow(active ? old.ends_at! : now, input.term);
  const updated = await tx.licenseRight.update({ where: { id: old.id }, data: { ...window, starts_at: active ? old.starts_at : now } });
  await change(tx,p,state,'EXTEND_SUPPORT',token,input.reason);
  await audit(tx,p,'SUPPORT_PERIOD',state.key.id,{ previousEnd: old.ends_at?.toISOString() ?? null,
    previousMode: old.mode, mode: updated.mode, endsAt: updated.ends_at?.toISOString() ?? null, grant: input.term });
  return (await licenseState(tx,p,{ publicId: id })).decision;
}

export async function openTechnical(tx: Tx, p: Principal, input: z.infer<typeof technicalTicket>, token: string) {
  if (p.scope !== 'OWNER') throw missing();
  const state = await licenseState(tx,p,{ publicId: input.licenseId });
  const id = randomUUID();
  const prior = await receipt(tx,p,'OPEN_TICKET',token,JSON.stringify(input),id);
  if (!prior) {
    if (!state.decision.support.allowed) throw expired();
    // createSupportTicket joins the current tenant transaction via ALS.
    await createSupportTicket(p.actor,input.subject,input.description,input.priority,{
      public_id: id, license_id: state.key.id, opening_revision: state.decision.revision,
    });
    await audit(tx,p,'TICKET_OPENED',state.key.id,{ ticketId: id, revision: state.decision.revision });
  }
  return { ticketId: prior ?? id, licenseId: input.licenseId, responsePolicy: state.terms.responsePolicy ?? null };
}

const query = z.object({ productId: z.coerce.number().int().positive().optional(), licenseId: uuid.optional(), status: z.enum(['OPEN','IN_PROGRESS','RESOLVED','CLOSED']).optional(),
  before: z.coerce.number().int().positive().optional() }).strict();
export async function tickets(tx: Tx, p: Principal, filters: unknown) {
  if (!['OWNER','VENDOR'].includes(p.scope)) throw missing();
  const { productId, licenseId, status, before } = query.parse(filters);
  // Keep the list bounded without enumerating every license owned by the actor.
  const rows = await tx.$queryRaw<Array<{ id: number; ticketId: string; licenseId: string; status: string; subject: string; createdAt: Date }>>`
    SELECT t.id, t.public_id AS "ticketId", k.public_id AS "licenseId", t.status, t.subject, t.created_at AS "createdAt"
    FROM support_tickets t JOIN license_keys k ON k.id=t.license_id AND k.tenant_id=t.tenant_id
    JOIN license_ownership_history h ON h.tenant_id=k.tenant_id AND h.license_id=k.id AND h.effective_until IS NULL
    JOIN digital_products d ON d.id=k.digital_product_id AND d.tenant_id=k.tenant_id
    JOIN products pr ON pr.id=d.product_id AND pr.tenant_id=k.tenant_id
    WHERE t.tenant_id=${p.tenant} AND t.user_id=h.operator_id AND h.operator_active
    ${p.scope === 'OWNER' ? Prisma.sql`AND t.user_id=${p.actor}` : Prisma.sql`AND k.seller_id=${p.actor} AND pr.vendor_id=${p.actor}`}
    ${productId ? Prisma.sql`AND pr.id=${productId}` : Prisma.empty}
    ${licenseId ? Prisma.sql`AND k.public_id=${licenseId}::uuid` : Prisma.empty}
    ${status ? Prisma.sql`AND t.status=${status}` : Prisma.empty}
    ${before ? Prisma.sql`AND t.id<${before}` : Prisma.empty}
    ORDER BY t.id DESC LIMIT 26`;
  return { items: rows.slice(0,25).map(r => ({ ticketId: r.ticketId, licenseId: r.licenseId, subject: r.subject, status: r.status, createdAt: r.createdAt })),
    nextBefore: rows.length > 25 ? rows[24].id : null };
}

async function caseContext(tx: Tx, p: Principal, id: string) {
  if (!['OWNER','VENDOR'].includes(p.scope)) throw missing();
  const where = { tenant_id: p.tenant, public_id: id };
  const ref = await tx.supportTicket.findFirst({ where, select: { license_id: true } });
  if (!ref?.license_id) throw missing();
  const state = await licenseState(tx,p,{ unit: ref.license_id });
  await tx.$queryRaw`SELECT id FROM support_tickets WHERE tenant_id=${p.tenant} AND public_id=${id}::uuid FOR UPDATE`;
  const ticket = await tx.supportTicket.findFirst({ where });
  if (!ticket || ticket.user_id !== state.ownership.operatorId) throw missing();
  return { ticket, state };
}

export async function thread(tx: Tx, p: Principal, id: string, cursor?: string) {
  const { ticket, state } = await caseContext(tx,p,id);
  const where = { tenant_id: p.tenant, ticket_id: id };
  if (cursor && !await tx.ticketReply.findFirst({ where: { ...where, id: cursor } })) throw missing();
  const replies = await tx.ticketReply.findMany({ where, orderBy: [{ created_at: 'asc' },{ id: 'asc' }], take: 51,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
  const files = await tx.ticketAttachment.findMany({ where: { ...where, reply_id: { in: replies.map(r => r.id) } },
    select: { reply_id: true, id: true, mime_type: true, size: true } });
  return { ticketId: id, licenseId: state.decision.licenseId, productId: state.decision.productId,
    sellerId: state.line.seller_id, orderId: state.line.order_id, status: ticket.status, subject: ticket.subject,
    ...(p.scope==='OWNER'?{feedback:await feedback(tx,p,{ticket,state})}:{}),
    description: ticket.description, createdAt: ticket.created_at, support: state.decision.support,
    responsePolicy: state.terms.responsePolicy ?? null, nextCursor: replies.length > 50 ? replies[49].id : null,
    replies: replies.slice(0,50).map(r => ({ id: r.id, author: r.author_id === ticket.user_id ? 'CUSTOMER' : 'VENDOR', message: r.message, createdAt: r.created_at,
      attachments: files.filter(f => f.reply_id === r.id).map(f => ({ attachmentId: f.id, contentType: f.mime_type, size: f.size })) })) };
}

export async function reply(tx: Tx, p: Principal, id: string, message: string, token: string, attachmentIds: string[]) {
  const { ticket, state } = await caseContext(tx,p,id);
  const replyId = randomUUID();
  const previous = await receipt(tx,p,'REPLY',token,JSON.stringify([id,message,attachmentIds]),replyId);
  if (previous) return { replyId: previous };
  if (!['OPEN','IN_PROGRESS'].includes(ticket.status)) throw createError(409,'TICKET_INACTIVE','Reopen the ticket before replying');
  // An accepted case may continue after normal support expiry, not a financial block.
  if (!state.standing) throw createError(422,'LICENSE_BLOCKED','Technical case is on hold');
  await tx.ticketReply.create({ data: { id: replyId, tenant_id: p.tenant, ticket_id: id, author_id: p.actor, message } });
  if (attachmentIds.length) {
    const bound = await tx.ticketAttachment.updateMany({ where: { tenant_id: p.tenant, ticket_id: id, author_id: p.actor,
      reply_id: null, id: { in: attachmentIds }, created_at: { gt: new Date(+state.decision.asOf - 86400000) } }, data: { reply_id: replyId } });
    if (bound.count !== attachmentIds.length) throw missing();
  }
  if (ticket.status === 'OPEN' && p.scope === 'VENDOR') {
    await tx.supportTicket.update({ where: { id: ticket.id }, data: { status: 'IN_PROGRESS' } });
  }
  await audit(tx,p,'TICKET_REPLY',state.key.id,{ ticketId: id, replyId });
  return { replyId };
}

export async function setTicketStatus(tx: Tx, p: Principal, id: string, status: string, reason: string, token: string) {
  if (p.scope !== 'VENDOR') throw missing();
  const { ticket, state } = await caseContext(tx,p,id);
  const previous = await receipt(tx,p,'TICKET_STATUS',token,JSON.stringify([id,status,reason]),id);
  if (previous) return { ticketId: id, status: ticket.status };
  if (ticket.assigned_to != null) throw createError(409,'CRM_ASSIGNED','Windels staff are managing this case');
  if (!canTransitionSupportTicket(ticket.status,status)) throw createError(409,'INVALID_TICKET_TRANSITION','Invalid case transition');
  if (ticket.status === 'RESOLVED' && status === 'IN_PROGRESS' && !state.decision.support.allowed) throw expired();
  await tx.supportTicket.update({ where: { id: ticket.id }, data: { status, resolved_at: status === 'IN_PROGRESS' ? null : state.decision.asOf } });
  await audit(tx,p,'TICKET_STATUS',state.key.id,{ ticketId: id, from: ticket.status, status, reason });
  return { ticketId: id, status };
}

export async function authorizeAttachment(tx: Tx,p: Principal,id: string) {
  const { ticket,state } = await caseContext(tx,p,id);
  if (!['OPEN','IN_PROGRESS'].includes(ticket.status) || !state.standing) {
    throw createError(409,'TICKET_INACTIVE','This case cannot accept uploads');
  }
  return state.key.id;
}
export async function attach(tx: Tx,p: Principal,id: string,token: string,file: { mime_type: string; sha256: string; size: number; scan_state: string }) {
  const unit = await authorizeAttachment(tx,p,id);
  const attachmentId = randomUUID();
  const prior = await receipt(tx,p,'ATTACH',token,JSON.stringify([id,file]),attachmentId);
  if (!prior) {
    await tx.ticketAttachment.create({ data: { id: attachmentId, tenant_id: p.tenant, ticket_id: id, author_id: p.actor, ...file } });
    await audit(tx,p,'TICKET_UPLOAD',unit,{ ticketId: id, attachmentId });
  }
  return { attachmentId: prior ?? attachmentId };
}
export async function attachment(tx: Tx,p: Principal,id: string,attachmentId: string) {
  const { state } = await caseContext(tx,p,id);
  const file = await tx.ticketAttachment.findFirst({ where: { tenant_id: p.tenant, ticket_id: id, id: attachmentId, reply_id: { not: null } } });
  if (!file || (file.scan_state !== 'CLEAN' && process.env.NODE_ENV !== 'test')) throw missing();
  await audit(tx,p,'TICKET_ATTACHMENT_ACCESS',state.key.id,{ ticketId: id, attachmentId });
  return file;
}

// One vote per verified case. A seller can neither inspect individual votes nor
// invalidate a low score by reopening the case or suspending the license.
const score=z.number().int().min(1).max(5);
export const ratingInput=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('RATE'),response:score,resolution:score,knowledge:score,experience:score,
    note:z.string().trim().min(1).max(500).optional()}),
  z.strictObject({action:z.literal('APPEAL')})
]);
const staleRating=()=>createError(409,'RATING_CHANGED','Refresh the ticket before updating this rating');
const deadline=(created:Date)=>new Date(created.getTime()+48*3600000);
type Case=Awaited<ReturnType<typeof caseContext>>;
function eligible({ticket,state}:Case){
  return (ticket.status==='RESOLVED'||(ticket.status==='CLOSED'&&ticket.was_resolved)) &&
    ticket.user_id!==state.line.seller_id && state.standing;
}
async function firstResponse(tx:Tx,c:Case){
  const first=await tx.ticketReply.findFirst({where:{tenant_id:c.state.line.tenant_id,ticket_id:c.ticket.public_id!,author_id:c.state.line.seller_id},orderBy:{created_at:'asc'},select:{created_at:true}});
  return first?Math.max(0,Math.floor((+first.created_at - +c.ticket.created_at)/1000)):null;
}
async function feedback(tx:Tx,p:Principal,c:Case){
  const r=await tx.supportRating.findFirst({where:{tenant_id:p.tenant,ticket_id:c.ticket.public_id!,customer_id:p.actor}});
  if(!r&&!eligible(c))return null;
  return {responseSeconds:r?r.response_seconds:await firstResponse(tx,c),
    editable:eligible(c)&&(!r||deadline(r.created_at)>c.state.decision.asOf),
    rating:r?{response:r.response,resolution:r.resolution,knowledge:r.knowledge,experience:r.experience,
      note:r.note,review:r.review,revision:r.revision,editUntil:deadline(r.created_at)}:null};
}
async function lockRating(tx:Tx,tenant:number,id:string){
  await tx.$queryRaw`SELECT id FROM support_ratings WHERE tenant_id=${tenant} AND ticket_id=${id}::uuid FOR UPDATE`;
  return tx.supportRating.findUnique({where:{tenant_id_ticket_id:{tenant_id:tenant,ticket_id:id}}});
}
export async function rate(tx:Tx,p:Principal,id:string,input:z.infer<typeof ratingInput>,revision:number|undefined,token:string){
  if(p.scope!=='OWNER')throw missing();
  const c=await caseContext(tx,p,id);
  if(c.ticket.user_id!==p.actor||p.actor===c.state.line.seller_id)throw missing();
  if(await receipt(tx,p,'RATE_SUPPORT',token,JSON.stringify([id,input,revision]),id))return {saved:true};
  const row=await lockRating(tx,p.tenant,id);
  if(row?.revision!==revision)throw staleRating();
  if(input.action==='APPEAL'){
    if(!row||row.review!=='DECLINED')throw staleRating();
    await tx.supportRating.update({where:{id:row.id},data:{review:'APPEALED',revision:{increment:1}}});
  }else{
    if(!eligible(c))throw createError(422,'RATING_INELIGIBLE','Only a verified resolved support case can be rated');
    const {response,resolution,knowledge,experience}=input;
    const note=input.note??null;
    const values={response,resolution,knowledge,experience};
    const comment={note,review:note?'PENDING':'NONE',reviewer:null};
    if(!row){
      await tx.supportRating.create({data:{...values,...comment,tenant_id:p.tenant,ticket_id:id,customer_id:p.actor,
        seller_id:c.state.line.seller_id,digital_product_id:c.state.line.digital_product_id,response_seconds:await firstResponse(tx,c)}});
    }else{
      if(deadline(row.created_at)<=c.state.decision.asOf)throw createError(409,'EDIT_EXPIRED','The 48-hour edit window has ended');
      if(note!==row.note&&['APPEALED','FINAL'].includes(row.review))throw staleRating();
      await tx.supportRating.update({where:{id:row.id},data:{...values,...(note!==row.note?comment:{}),revision:{increment:1}}});
    }
  }
  await audit(tx,p,`SUPPORT_${input.action}`,undefined,{ticketId:id,revision:(revision??0)+1});
  return {saved:true};
}

// No user-selected slices, raw counts for small cohorts, comments or identifiers.
export async function ratingSummary(tx:Tx,tenant:number,productId:number){
  const dp=await tx.digitalProduct.findFirst({where:{tenant_id:tenant,managed_licensing:true,product_id:productId,
    product:{tenant_id:tenant,status:'ACTIVE',product_type:'DIGITAL'}},select:{id:true,product:{select:{vendor_id:true}}}});
  if(!dp||!await tx.tenant.findFirst({where:{id:tenant,status:'ACTIVE'}}))throw missing();
  const [summary]=await tx.$queryRaw<Array<{count:number;response:number;resolution:number;knowledge:number;experience:number;meanSeconds:number|null}>>`
    SELECT count(*)::int AS count,round(avg(response),1)::float8 AS response, round(avg(resolution),1)::float8 AS resolution,
      round(avg(knowledge),1)::float8 AS knowledge,round(avg(experience),1)::float8 AS experience,
      CASE WHEN count(DISTINCT customer_id) FILTER(WHERE response_seconds IS NOT NULL)>=5
        THEN round(avg(response_seconds))::int END AS "meanSeconds"
    FROM support_ratings WHERE tenant_id=${tenant} AND digital_product_id=${dp.id} AND seller_id=${dp.product.vendor_id}
    HAVING count(DISTINCT customer_id)>=5`;
  return {summary:summary??null};
}
export async function reviewQueue(tx:Tx,p:Principal,reason:string,before?:number){
  if(p.scope!=='ADMIN')throw missing();
  const rows=await tx.supportRating.findMany({where:{tenant_id:p.tenant,id:{lt:before},review:{in:['PENDING','APPEALED']},
    customer_id:{not:p.actor},seller_id:{not:p.actor},OR:[{reviewer:null},{reviewer:{not:p.actor}}]},orderBy:{id:'desc'},take:21,
    select:{id:true,ticket_id:true,revision:true,note:true,review:true}});
  await audit(tx,p,'RATING_QUEUE',undefined,{reason,ids:rows.slice(0,20).map(r=>r.id)});
  return {items:rows.slice(0,20).map(r=>({ticketId:r.ticket_id,revision:r.revision,note:r.note,review:r.review})),nextBefore:rows.length>20?rows[19].id:null};
}
export async function reviewNote(tx:Tx,p:Principal,id:string,accept:boolean,reason:string,revision:number,token:string){
  if(p.scope!=='ADMIN')throw missing();
  const row=await lockRating(tx,p.tenant,id);
  if(!row||row.customer_id===p.actor||row.seller_id===p.actor)throw missing();
  if(await receipt(tx,p,'REVIEW_NOTE',token,JSON.stringify([id,accept,reason,revision]),id))return {saved:true};
  if(row.reviewer===p.actor||row.revision!==revision||!['PENDING','APPEALED'].includes(row.review))throw staleRating();
  const review=accept?'ACCEPTED':row.review==='APPEALED'?'FINAL':'DECLINED';
  await tx.supportRating.update({where:{id:row.id},data:{revision:{increment:1},review,reviewer:p.actor}});
  await audit(tx,p,'NOTE_REVIEW',undefined,{ticketId:id,reason,from:row.review,review,revision:revision+1});
  return {saved:true};
}
