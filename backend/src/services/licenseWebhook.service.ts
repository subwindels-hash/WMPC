import { sandbox } from '../config/licenseProfile.js';
import { createHmac, createPrivateKey, createPublicKey, randomUUID, sign } from 'node:crypto';
import { request } from 'node:https';
import { isIPv4 } from 'node:net';
import ipaddr from 'ipaddr.js';
import { z } from 'zod';
import type { LicenseHook, Prisma } from '@prisma/client';
import { withTenantId, withFreshTenantContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { audit, receipt, type Principal } from './licenseActivation.service.js';
import { ownedProduct } from './licensePlan.service.js';

type Tx = Prisma.TransactionClient;
const topics = z
  .array(z.enum(['ISSUE', 'ACTIVATE', 'DEACTIVATE', 'SUSPEND', 'REINSTATE', 'REVOKE']))
  .min(1)
  .max(6)
  .refine((v) => new Set(v).size === v.length);
const id = z.number().int().positive().max(2147483647);
const rule = z
  .object({
    tenant: id,
    seller: id,
    product: id,
    topics,
    url: z
      .string()
      .max(512)
      .regex(/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,63}\/[a-zA-Z0-9/_-]*$/),
    address: z.string().refine((v) => isIPv4(v) && ipaddr.parse(v).range() === 'unicast'),
  })
  .strict();
type Rule = z.infer<typeof rule>;
export const pilot = () => ['test', 'development'].includes(process.env.NODE_ENV ?? '');
// One immutable operator-approved receiver per tenant, product and seller. No user-supplied URLs.
export function webhookGrant(tenant: number, seller: number, product: number) {
  if (!pilot() || !/^[a-f0-9]{64}$/.test(process.env.LICENSE_WEBHOOK_ROOT_V1 ?? '')) return;
  try {
    const grants = z
      .array(rule)
      .max(100)
      .parse(JSON.parse(process.env.LICENSE_WEBHOOK_GRANTS ?? '[]'));
    const matches = grants.filter((g) => g.tenant === tenant && g.seller === seller && g.product === product);
    if (matches.length === 1) return matches[0];
  } catch {
    /* malformed grants close the channel */
  }
}
function derive(value: string) {
  return createHmac('sha256', Buffer.from(process.env.LICENSE_WEBHOOK_ROOT_V1!, 'hex'))
    .update(value)
    .digest();
}
function fingerprint(g: Rule) {
  return derive(JSON.stringify(['receiver', g.tenant, g.seller, g.product, g.url, g.address])).toString(
    'hex',
  );
}
function signer(h: LicenseHook) {
  const seed = derive(`license-webhook:v1:${h.tenant_id}:${h.id}:${h.key_version}`);
  return createPrivateKey({
    key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]),
    type: 'pkcs8',
    format: 'der',
  });
}
function authorized(h: LicenseHook, g?: Rule): g is Rule {
  return (
    !!g && fingerprint(g) === h.destination && h.topics.every((t) => g.topics.some((topic) => topic === t))
  );
}
const missing = () => createError(404, 'HOOK_UNAVAILABLE', 'No matching webhook grant');
const conflict = () => createError(409, 'HOOK_CHANGED', 'Webhook changed. Refresh and try again.');
const uuid = z.string().uuid().toLowerCase();
const existing = { subscriptionId: uuid, keyVersion: id };
export const command = z.discriminatedUnion('action', [
  z.object({ action: z.literal('SUBSCRIBE'), topics, receiver: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
  z.object({ action: z.literal('DISABLE'), ...existing }).strict(),
  z.object({ action: z.literal('ROTATE'), ...existing }).strict(),
  z.object({ action: z.literal('REDELIVER'), ...existing, deliveryId: uuid }).strict(),
]);
export const historyQuery = z.object({ before: uuid.optional(), failed: z.literal('1').optional() }).strict();
const live = { state: { not: 'DISABLED' } };
const scope = (p: Principal, product_id: number) => ({ tenant_id: p.tenant, seller_id: p.actor, product_id });
export async function overview(tx: Tx, p: Principal, product: number, query: z.infer<typeof historyQuery>) {
  if (!pilot()) throw missing();
  const digital_product_id = await ownedProduct(tx, p, product);
  const grant = webhookGrant(p.tenant, p.actor, product);
  const hook = await tx.licenseHook.findFirst({
    where: { ...scope(p, product), digital_product_id, ...live },
  });
  const approved = grant ? { url: grant.url, topics: grant.topics, receiver: fingerprint(grant) } : null;
  if (!hook) return { approved, subscription: null, items: [], nextBefore: null };
  const valid = authorized(hook, grant);
  const where = { tenant_id: p.tenant, hook_id: hook.id, ...(query.failed ? { state: 'DEAD' } : {}) };
  if (query.before && !(await tx.licenseHookDelivery.findFirst({ where: { ...where, id: query.before } })))
    throw missing();
  const rows = await tx.licenseHookDelivery.findMany({
    where,
    orderBy: [{ created_at: 'desc' }, { id: 'asc' }],
    take: 26,
    ...(query.before ? { cursor: { id: query.before }, skip: 1 } : {}),
  });
  return {
    approved,
    subscription: {
      id: hook.id,
      topics: hook.topics,
      keyVersion: hook.key_version,
      state: valid ? hook.state : 'BLOCKED',
      publicKey: valid ? createPublicKey(signer(hook)).export({ format: 'jwk' }).x : null,
    },
    items: rows
      .slice(0, 25)
      .map((d) => ({
        id: d.id,
        topic: d.topic,
        state: d.state,
        attempts: d.attempts,
        replays: d.replays,
        createdAt: d.created_at,
        dueAt: d.state === 'QUEUED' ? d.due_at : null,
        lastStatus: d.last_status,
      })),
    nextBefore: rows.length > 25 ? rows[24].id : null,
  };
}
async function disable(tx: Tx, h: LicenseHook) {
  await tx.licenseHook.update({ where: { id: h.id }, data: { state: 'DISABLED' } });
  await tx.licenseHookDelivery.updateMany({
    where: { tenant_id: h.tenant_id, hook_id: h.id, state: { in: ['QUEUED', 'SENDING'] } },
    data: { state: 'CANCELLED', lease: null },
  });
}
export async function manage(
  tx: Tx,
  p: Principal,
  product: number,
  input: z.infer<typeof command>,
  token: string,
) {
  if (!pilot()) throw missing();
  const digital_product_id = await ownedProduct(tx, p, product);
  const tenant_id = p.tenant;
  const hook_id = input.action === 'SUBSCRIBE' ? randomUUID() : input.subscriptionId;
  const prior = await receipt(tx, p, 'WEBHOOK', token, JSON.stringify([product, input]), hook_id);
  if (prior) return { subscriptionId: prior };
  await tx.$queryRaw`SELECT id FROM digital_products WHERE tenant_id=${tenant_id} AND id=${digital_product_id} FOR UPDATE`;
  const where = { ...scope(p, product), digital_product_id };
  const g = webhookGrant(tenant_id, p.actor, product);
  if (input.action === 'SUBSCRIBE') {
    if (!g || input.receiver !== fingerprint(g) || !input.topics.every((t) => g.topics.includes(t)))
      throw missing();
    if (
      !(await tx.digitalProduct.findFirst({
        where: { tenant_id, id: digital_product_id, managed_licensing: true },
      }))
    )
      throw missing();
    if (await tx.licenseHook.findFirst({ where: { ...where, ...live } })) throw conflict();
    await tx.licenseHook.create({
      data: withTenantId({ ...where, id: hook_id, destination: input.receiver, topics: input.topics }),
    });
    await tx.licenseHookDelivery.create({ data: withTenantId({ tenant_id, hook_id, topic: 'VERIFY' }) });
  } else {
    await tx.$queryRaw`SELECT id FROM license_hooks WHERE tenant_id=${tenant_id} AND id=${hook_id}::uuid FOR UPDATE`;
    const h = await tx.licenseHook.findFirst({ where: { ...where, ...live, id: hook_id } });
    if (!h || h.key_version !== input.keyVersion) throw conflict();
    if (input.action === 'DISABLE') await disable(tx, h);
    else {
      if (!authorized(h, g)) throw missing();
      if (input.action === 'ROTATE')
        await tx.licenseHook.update({ where: { id: h.id }, data: { key_version: { increment: 1 } } });
      else {
        const changed = await tx.licenseHookDelivery.updateMany({
          where: {
            tenant_id,
            hook_id,
            id: input.deliveryId,
            state: { in: h.state === 'ACTIVE' ? ['SENT', 'DEAD'] : ['DEAD'] },
            topic: h.state === 'ACTIVE' ? { not: 'VERIFY' } : 'VERIFY',
            replays: { lt: 3 },
          },
          data: {
            state: 'QUEUED',
            attempts: 0,
            replays: { increment: 1 },
            last_status: null,
            due_at: new Date(),
          },
        });
        if (!changed.count) throw conflict();
      }
    }
  }
  await audit(tx, p, `HOOK_${input.action}`, undefined, {
    product,
    subscriptionId: hook_id,
    ...(input.action === 'REDELIVER' ? { deliveryId: input.deliveryId } : {}),
  });
  return { subscriptionId: hook_id };
}

export type WebhookRequest = { target: Rule; body: string; headers: Record<string, string> };
type Send = (message: WebhookRequest) => Promise<{ status: number; echo?: string }>;
// Pin the approved public IPv4 address; TLS and Host still use the configured hostname.
// No redirects, connection pooling, response body buffering or ambient credentials.
const sendHttps: Send = async ({ target, headers, body }) =>
  new Promise((resolve, reject) => {
    const req = request(
      target.url,
      {
        method: 'POST',
        headers,
        agent: false,
        family: 4,
        rejectUnauthorized: true,
        lookup: (_host, _opts, done) => done(null, target.address, 4),
        signal: AbortSignal.timeout(5000),
      },
      (res) => {
        const echo = res.headers['x-wmpc-challenge'];
        resolve({ status: res.statusCode ?? 0, echo: typeof echo === 'string' ? echo : undefined });
        res.destroy();
      },
    );
    req.on('error', reject);
    req.end(body);
  });
const waits = [60, 300, 900, 3600];
export async function dispatchLicenseWebhooks(tenant_id: number, limit = 10, send: Send = sendHttps) {
  if (sandbox && send === sendHttps) throw new Error('Sandbox requires an in-process receiver');
  if (!pilot()) return 0;
  const context = {
    tenantId: tenant_id,
    userId: null,
    tenantRole: null,
    platformRole: null,
    serviceIdentity: 'license.webhooks',
  };
  const transaction = <T>(fn: (tx: Tx) => Promise<T>) => withFreshTenantContext(context, fn);
  let processed = 0;
  while (processed < Math.min(limit, 25)) {
    const lease = randomUUID();
    const job = await transaction(async (tx) => {
      const [row] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM license_hook_deliveries WHERE tenant_id=${tenant_id}
        AND state IN ('QUEUED','SENDING') AND due_at<=clock_timestamp() ORDER BY due_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`;
      if (!row) return;
      const d = await tx.licenseHookDelivery.findUniqueOrThrow({ where: { id: row.id } });
      if (d.attempts >= 5) {
        await tx.licenseHookDelivery.update({ where: row, data: { state: 'DEAD', lease: null } });
        return null;
      }
      return tx.licenseHookDelivery.update({
        where: row,
        data: { lease, state: 'SENDING', attempts: { increment: 1 }, due_at: new Date(Date.now() + 30000) },
      });
    });
    if (job === undefined) break;
    processed++;
    if (!job) continue;
    const claimed = { tenant_id, id: job.id, state: 'SENDING', lease };
    const verify = job.topic === 'VERIFY';
    const message = await transaction(async (tx) => {
      const hook = await tx.licenseHook.findFirst({ where: { tenant_id, id: job.hook_id, ...live } });
      const cancel = async () => {
        await tx.licenseHookDelivery.updateMany({
          where: claimed,
          data: { state: 'CANCELLED', lease: null },
        });
      };
      if (!hook) return cancel();
      const target = webhookGrant(tenant_id, hook.seller_id, hook.product_id);
      if (
        !authorized(hook, target) ||
        !(await tx.user.findFirst({
          where: {
            tenant_id,
            id: hook.seller_id,
            account_status: 'ACTIVE',
            role: { name: 'VENDOR', permissions: { some: { resource: 'licensing', action: 'publish' } } },
          },
          select: { id: true },
        })) ||
        !(await tx.tenant.findFirst({ where: { id: tenant_id, status: 'ACTIVE' } })) ||
        !(await tx.digitalProduct.findFirst({
          where: {
            id: hook.digital_product_id,
            tenant_id,
            product_id: hook.product_id,
            managed_licensing: true,
            product: { tenant_id, vendor_id: hook.seller_id, product_type: 'DIGITAL' },
          },
        }))
      ) {
        await disable(tx, hook);
        await audit(tx, { tenant: tenant_id, scope: 'ADMIN', actor: 0 }, 'HOOK_SCOPE_LOST', undefined, {
          subscriptionId: hook.id,
        });
        return;
      }
      if (verify ? hook.state !== 'PENDING' : hook.state !== 'ACTIVE' || !hook.topics.includes(job.topic))
        return cancel();
      let event;
      const challenge = verify ? randomUUID() : undefined;
      if (!verify) {
        const c = await tx.licenseChange.findFirst({
          where: { id: job.change_id!, tenant_id, kind: job.topic },
          select: { license_id: true, sequence: true, created_at: true },
        });
        if (!c) return cancel();
        const key = await tx.licenseKey.findFirst({
          where: {
            tenant_id,
            id: c.license_id,
            seller_id: hook.seller_id,
            digital_product_id: hook.digital_product_id,
            base_line_id: { not: null },
          },
          select: { public_id: true },
        });
        if (!key?.public_id) return cancel();
        event = { licenseId: key.public_id, sequence: c.sequence, occurredAt: c.created_at };
      }
      if (!(await tx.licenseHookDelivery.findFirst({ where: claimed }))) return;
      const body = JSON.stringify({
        ...(sandbox ? { sandbox: true } : {}),
        version: 1,
        subscriptionId: hook.id,
        deliveryId: job.id,
        tenantId: tenant_id,
        productId: hook.product_id,
        topic: job.topic,
        challenge,
        ...event,
      });
      const timestamp = new Date().toISOString();
      const keyVersion = String(hook.key_version);
      const signature = sign(null, Buffer.from(`${timestamp}.${keyVersion}.${body}`), signer(hook)).toString(
        'base64',
      );
      return {
        target,
        body,
        challenge,
        headers: {
          'Content-Type': 'application/json',
          'X-WMPC-Timestamp': timestamp,
          'X-WMPC-Key-Version': keyVersion,
          'X-WMPC-Signature': `ed25519=${signature}`,
        },
      };
    });
    if (!message) continue;
    let status: number | null = null,
      ok = false;
    try {
      const response = await send(message);
      status = response.status;
      ok = status >= 200 && status < 300 && (!verify || response.echo === message.challenge);
    } catch {
      /* Never store or log receiver responses or transport errors. */
    }
    await transaction(async (tx) => {
      if (verify && ok)
        await tx.$queryRaw`SELECT id FROM license_hooks WHERE tenant_id=${tenant_id} AND id=${job.hook_id}::uuid FOR UPDATE`;
      const retry = !ok && job.attempts <= waits.length;
      const result = await tx.licenseHookDelivery.updateMany({
        where: claimed,
        data: {
          lease: null,
          last_status: status,
          state: ok ? 'SENT' : retry ? 'QUEUED' : 'DEAD',
          ...(retry ? { due_at: new Date(Date.now() + waits[job.attempts - 1] * 1000) } : {}),
        },
      });
      if (result.count && verify && ok)
        await tx.licenseHook.updateMany({
          where: { tenant_id, id: job.hook_id, state: 'PENDING' },
          data: { state: 'ACTIVE' },
        });
    });
  }
  return processed;
}

// This worker does not share the internal notice queue or wait on its mail sends.
let sweeping = false;
export async function sweepLicenseWebhooks() {
  if (!pilot() || sweeping) return;
  sweeping = true;
  try {
    let after = 0;
    for (;;) {
      const tenants = await withFreshTenantContext(
        {
          tenantId: null,
          platformRole: 'SUPER_ADMIN',
          tenantRole: null,
          userId: null,
          serviceIdentity: 'license.webhooks',
        },
        (tx) =>
          tx.tenant.findMany({
            where: { id: { gt: after }, status: 'ACTIVE' },
            select: { id: true },
            orderBy: { id: 'asc' },
            take: 50,
          }),
      );
      for (const { id } of tenants) {
        try {
          await dispatchLicenseWebhooks(id);
        } catch {
          console.error('[licensing] webhook sweep failed', id);
        }
        after = id;
      }
      if (tenants.length < 50) break;
    }
  } finally {
    sweeping = false;
  }
}
