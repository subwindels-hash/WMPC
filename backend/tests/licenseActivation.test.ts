import { sandbox } from '../src/config/licenseProfile.js';
import { Client } from 'pg';
import { databaseCheck, health, readiness } from '../scripts/license-check.js';
import {sweep, supportDocument} from '../src/services/licenseMandate.service.js';
import { verifyLicenseWebhook } from '../../sdk/typescript/src/webhook';
import {dispatchLicenseWebhooks,type WebhookRequest} from '../src/services/licenseWebhook.service.js';
import { reconcileRefunds } from '../src/services/adminLicensing.service.js';
import express from 'express';
import {startReplica,burst,interruptDelivery} from './fixtures/licenseRaces.js';
import {writeFile} from 'node:fs/promises';
import * as privateStorage from '../src/middleware/upload.middleware.js';
import {storePrivateFile} from '../src/middleware/upload.middleware.js';
import {dispatchLicenseNotices} from '../src/services/licenseNotice.service.js';
import {listInbox} from '../src/services/notificationCenter.service.js';
import * as versions from '../src/services/productVersion.service.js';
import {myLibrary,resolveDownload} from '../src/services/digitalProduct.service.js';
import { createDecipheriv, createHash, generateKeyPairSync, randomBytes, randomUUID, sign, verify as verifySignature } from 'node:crypto';
import { once } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import {acceptance,purchase} from '../src/services/licenseRenewal.service.js';
import { getServiceContext, withTenantContext, withFreshTenantContext, withFreshCommerceContext } from '../src/config/database.js';
import { tenantMiddleware } from '../src/middleware/tenant.middleware.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { customer360Routes } from '../src/routes/customer360.routes.js';
import { policyManagementRoutes } from '../src/routes/policyManagement.routes.js';
import { licensingRoutes } from '../src/routes/licensing.routes.js';
import { creatorRoutes } from '../src/routes/creator.routes.js';
import { enterpriseOfferText, agreementDigest, packageDigest as quoteDigest, bindLicenseLines, checkLicenseReplay, issuePaidLicenses, termsDigest } from '../src/services/licensing.service.js';
import { canonicalTarget } from '../src/services/licenseActivation.service.js';
import { signStepUpToken } from '../src/services/identitySecurity/stepUp.service.js';
import { signAccessToken } from '../src/utils/token.js';

it('canonicalizes IDNA and enforces distinct localhost policy', () => {
  const input = { installationId: randomUUID(), environment: 'PRODUCTION' as const };
  expect(canonicalTarget({ ...input, host: 'BÜCHER.example.' },true)).toBe('xn--bcher-kva.example');
  for (const host of ['localhost', 'https://example.org', 'example.org:443', '127.0.0.1', 'a..com', 'example.org/path', undefined]) {
    expect(() => canonicalTarget({ ...input, host },true)).toThrow();
  }
  expect(canonicalTarget({ ...input, host: 'localhost', environment: 'LOCALHOST' },true)).toBe('localhost');
});

const enterpriseSource = sandbox && process.env.WMPC_ENTERPRISE_PHASE === 'source';
const ordinaryOrigin = 'https://licensing.example.org';
const sandboxOrigin = 'https://sandbox.windels.invalid';
const origin = sandbox ? sandboxOrigin : ordinaryOrigin;
const prefix = '/api/v1/licensing';
const context = (tenantId: number) => getServiceContext('activation.test', { tenantId });
const packageBytes=Buffer.from('Private base release');
const packageDigest=createHash('sha256').update(packageBytes).digest('hex');
async function fixture(limit: number, encryption: Buffer, downloads?:number, ageDays=0, additional=0, quantity=1, fixed=false,deliveryDays=1, consoleDays?: number, mixed=false) {
  const suffix = randomUUID();
  const tenant = await withTenantContext(getServiceContext('activation.setup', { platformRole: 'SUPER_ADMIN' }), tx =>
    tx.tenant.create({ data: { name: suffix, slug: suffix } }));
  const tenant_id = tenant.id;
  return withTenantContext(context(tenant_id), async tx => {
    const user = async (name: 'CUSTOMER'|'VENDOR'|'SUPER_ADMIN'|'ADMIN') => {
      const role = await tx.role.upsert({ where: { name }, update: {}, create: { name } });
      if(name==='ADMIN')await tx.permission.createMany({data:[{role_id:role.id,resource:'licensing',action:'read'}],skipDuplicates:true});
      if (name === 'VENDOR') await tx.permission.createMany({ data: ['read','suspend','reinstate','revoke','support','extend_support','release','manage','publish','report'].map(action => ({ resource: 'licensing', action, role_id: role.id })), skipDuplicates: true });
      const u = await tx.user.create({ data: { tenant_id, role_id: role.id, email: `${randomUUID()}@example.test`, first_name: 'Test', last_name: name, password_hash: 'disabled', email_verified: true } });
      return { id: u.id, token: signAccessToken({ userId: u.id, email: u.email, roleId: role.id, roleName: name, tokenVersion: u.auth_token_version }) };
    };
    const buyer = await user('CUSTOMER');
    const other = await user('CUSTOMER');
    const vendor = await user('VENDOR');
    const outsider = await user('VENDOR');
    const admin = await user('SUPER_ADMIN');
    const secondAdmin=await user('SUPER_ADMIN');
    const reviewer=await user('ADMIN');
    const vendor_id = vendor.id;
    const product = await tx.product.create({ data: { tenant_id, vendor_id, name: 'Licensed software', slug: suffix, price: 49, product_type: 'DIGITAL' } });
    vi.stubEnv('LICENSE_SALES_ALLOWLIST',`${tenant_id}:${product.id}:WALLET,${tenant_id}:${product.id}:PAYSTACK,${tenant_id}:${product.id}:CHANGE`);
    const dp = await tx.digitalProduct.create({ data: { tenant_id, product_id: product.id, file_url: 'private', managed_licensing: true } });
    let baseVersion='';
    if(downloads){
      const p={scope:'VENDOR' as const,tenant:tenant_id,actor:vendor_id};
      const draft=await versions.prepare(tx,p,product.id,{version:'1.0.0',channel:'stable',kind:'FEATURE',changelog:'Original',size:packageBytes.length,
        sha256:packageDigest,contentType:'application/octet-stream'},randomUUID());
      baseVersion=draft.versionId;
      // The cold database drill does not create or restore private object storage.
      const scan = enterpriseSource ? 'TEST_ONLY' as const
        : await storePrivateFile(packageBytes, tenant_id, baseVersion, packageDigest, 'releases');
      await versions.markUploaded(tx,p,baseVersion,scan);
      await versions.publish(tx,p,baseVersion,{},randomUUID());
      await tx.digitalAccess.create({data:{tenant_id,user_id:buyer.id,digital_product_id:dp.id}});
    }
    const terms = {
      ...(downloads?{delivery:{days:deliveryDays,maxDownloads:downloads}}:{}),
      ...(fixed?{name:'Basic',addOns:[{kind:'ADD_SEATS',amount:'5.00',count:2},{kind:'RENEW_SUPPORT',amount:'7.00',count:12,unit:'MONTH'}]}:{}),
      offer: 'BASE', type: limit === 1 ? 'SINGLE_SITE' : 'MULTI_SITE', activation: { ...(fixed?{required:true}:{}), limit, unlimited: false, environments: ['PRODUCTION','STAGING','LOCALHOST'] },
      terms: sandbox ? 'SANDBOX · Test license only' : 'Licensed', refundPolicy: 'Marketplace', price: { currency: 'NGN', amount: '49.00' },
      use: consoleDays ? { mode: 'FINITE', unit: 'DAY', count: consoleDays } : { mode: 'PERPETUAL' },
      support: { mode: 'FINITE', unit: 'MONTH', count: 12 }, updates: { mode: 'NONE' },
      ...(consoleDays ? { addOns: ['USE','SUPPORT','UPDATE'].map(right => ({
        kind: `RENEW_${right}`, amount: '5.00', unit: 'DAY', count: 30,
      })) } : {}),
    };
    const plan = await tx.licensePlanRevision.create({ data: { tenant_id, digital_product_id: dp.id, seller_id: vendor_id, plan_id: randomUUID(), revision: 1, terms } });
    if(fixed)vi.stubEnv('LICENSE_PACKAGE_ALLOWLIST',`${tenant_id}:${product.id}`);
    const digest=fixed?quoteDigest(product.id,plan.id,terms,null):termsDigest(terms);
    const unrelated = mixed ? await tx.product.create({ data: {
      tenant_id, vendor_id, name: 'Printed guide', slug: randomUUID(), price: 20, product_type: 'PHYSICAL',
    } }) : null;
    const total = 49 * quantity + (unrelated ? 20 : 0);
    const buy=async(buyer:{id:number})=>{
      const order = await tx.order.create({ data: {
        tenant_id, vendor_id, customer_id: buyer.id, payment_method: 'WALLET', order_number: randomUUID(), subtotal: total, total_amount: total,
        items: { create: [{ tenant_id, product_id: product.id, product_name: product.name, ...(fixed?{license_revision_id:plan.id,license_quote_digest:digest}:{}), quantity, unit_price: 49, total_price: 49*quantity },
          ...(unrelated ? [{ tenant_id, product_id: unrelated.id, product_name: unrelated.name, quantity: 1, unit_price: 20, total_price: 20 }] : []),
        ] },
      }, include: { items: true } });
      await bindLicenseLines(tx, order, [{ productId: product.id, licenseRevisionId: plan.id, licenseAcceptance: 'PERSONAL_V1', quantity, acceptedTermsDigest: digest }, ...(unrelated ? [{ productId: unrelated.id, quantity: 1 }] : [])]);
      const wallet = await tx.wallet.create({ data: { tenant_id, user_id: buyer.id } });
      const debit = await tx.walletLedger.create({ data: { tenant_id, wallet_id: wallet.id, type: 'DEBIT', category: 'PURCHASE', amount: total, balance_before: total, balance_after: 0,
        related_entity: 'order', related_entity_id: order.id, status: 'COMPLETED' } });
      await tx.order.update({ where: { id: order.id }, data: { status: 'PAID', paid_at: new Date(Date.now()-ageDays*86400000) } });
      await issuePaidLicenses(tx, order.id, { kind: 'wallet', id: debit.id });
      const key = await tx.licenseKey.findFirstOrThrow({ where: { assigned_to_user_id: buyer.id } });
      return {key,order};
    };
    const {key,order}=await buy(buyer);
    function revealFixtureKey(key:Awaited<ReturnType<typeof buy>>['key']){
      const sealed = Buffer.from(key.key_envelope!, 'base64');
      const decipher = createDecipheriv('aes-256-gcm', encryption, sealed.subarray(0,12));
      decipher.setAuthTag(sealed.subarray(12,28));
      decipher.setAAD(Buffer.from(`license:1:${tenant_id}:${key.public_id}`));
      return Buffer.concat([decipher.update(sealed.subarray(28)),decipher.final()]).toString();
    }
    const extra=[];
    for(let i=0;i<additional;i++){
      const person=await user('CUSTOMER');
      const purchase=await buy(person);
      extra.push({...person,licenseId:purchase.key.public_id!,key:revealFixtureKey(purchase.key)});
    }
    return { key: revealFixtureKey(key), licenseId: key.public_id!, unit: key.id,
      secondAdmin,extra, tenant: tenant_id, productId: product.id, planId:plan.plan_id, baseVersion, dp:dp.id, buyer, other, vendor, outsider, admin, reviewer, orderId: order.id };
  });
}

// Committed fixtures are necessary to exercise separate database connections.
// Deliberately refuse to run against the developer storefront or production DB.
async function monitor(tenant: number, product?: number) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query('SET LOCAL search_path = pg_catalog, public');
    if (product) return await readiness(client, String(tenant), String(product), '/nonexistent');
    return await health(client, String(tenant));
  } finally { await client.end(); }
}

describe.skipIf(process.env.WMPC_ACTIVATION_DB_TESTS !== '1')('activation API on disposable PostgreSQL and Redis', () => {
  async function setup(limit: number, downloads?:number, ageDays=0, additional=0, quantity=1, fixed=false,deliveryDays=1, consoleDays?: number, mixed=false) {
    expect(new URL(process.env.DATABASE_URL!).hostname).toBe('127.0.0.1');
    expect(new URL(process.env.DATABASE_URL!).pathname).toBe(sandbox ? '/wmpc_license_sandbox' : '/wmpc_license_test');
    const encryption = randomBytes(32);
    vi.stubEnv('LICENSE_ENCRYPTION_KEY_V1', encryption.toString('hex'));
    vi.stubEnv('LICENSE_LOOKUP_KEY', randomBytes(32).toString('hex'));
    vi.stubEnv('LICENSE_PUBLIC_ORIGIN', origin);
    const app = express();
    app.use(express.json({ verify: (req, _res, bytes) => { (req as express.Request).rawBody = bytes.toString(); } }));
    if (sandbox) app.use((_req, res, next) => {
      res.setHeader('X-Windels-Environment', 'SANDBOX');
      next();
    });
    app.use(tenantMiddleware, databaseContextMiddleware);
    app.use(prefix, licensingRoutes);
    app.use('/api/v1/creator', creatorRoutes);
    app.use('/api/v1/policies', policyManagementRoutes);
    app.use('/api/v1/crm', customer360Routes);
    app.use(globalErrorHandler);
    const server = app.listen(0,'127.0.0.1');
    try {
      await once(server,'listening');
      const address = server.address();
      if (!address || typeof address === 'string') throw Error('No port');
      if(downloads)vi.stubEnv('LICENSE_MANIFEST_KEY_V1',generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'der'}).toString('base64'));
      const f = await fixture(limit,encryption,downloads,ageDays,additional,quantity,fixed,deliveryDays,consoleDays,mixed);
      let replicaPort=0,number=0;
      const call = async (path: string, body: unknown, token?: string, extra: Record<string,string> = {}, method = body ? 'POST' : 'GET') => {
        const multipart = typeof FormData !== 'undefined' && body instanceof FormData;
        const response = await fetch(`http://127.0.0.1:${replicaPort&&number++%2?replicaPort:address.port}${path.startsWith('/api/v1/') ? '' : prefix}${path}`, {
          method, body: multipart ? body : Buffer.isBuffer(body) ? body : JSON.stringify(body), headers: {
            ...(!multipart ? { 'content-type': 'application/json' } : {}), 'x-tenant-id': String(f.tenant), 'idempotency-key': randomUUID(),
            ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra,
          },
        });
        if (sandbox) expect(response.headers.get('x-windels-environment')).toBe('SANDBOX');
        if(response.headers.get('content-type')?.startsWith('application/octet-stream')){
          expect(response.headers.get('cache-control')).toContain('no-store');
          return {status:response.status,data:Buffer.from(await response.arrayBuffer()),error:undefined};
        }
        if (response.headers.get('content-type')?.startsWith('image/')) {
          return { status: response.status, data: Buffer.from(await response.arrayBuffer()), error: undefined };
        }
        if(response.headers.get('content-disposition')?.startsWith('attachment; filename="license-report-')){
          expect(response.headers.get('cache-control')).toContain('no-store');
          expect(response.headers.get('x-content-type-options')).toBe('nosniff');
          const raw=await response.text();
          return {status:response.status,raw,data:JSON.parse(raw)};
        }
        const result = await response.json();
        if (response.status >= 500 && !['FILE_UNAVAILABLE','DELIVERY_BUSY'].includes(result.error?.code)) throw Error(JSON.stringify(result));
        return { status: response.status, ...result };
      };
      const credentials = { productId: f.productId, key: f.key };
      const verify = () => call('/verify', credentials, f.buyer.token);
      const base = `/me/licenses/${f.licenseId}`;
      const pairDevice = async (i: number, host?:string, account=f.buyer, key=f.key, licenseId=f.licenseId, installedVersion?:string, replacesActivationId?:string) => {
        const keys = generateKeyPairSync('ed25519');
        const installationId = randomUUID();
        const descriptor = { ...credentials, key, installedVersion, replacesActivationId, installationId, publicKey: keys.publicKey.export({ format: 'jwk' }).x,
          host: host??(i === 0 ? 'localhost' : `site${i}.example.org`), environment: i === 0 ? 'LOCALHOST' : i === 1 ? 'STAGING' : 'PRODUCTION' };
        const result = await call(`/me/licenses/${licenseId}/pairings`, descriptor, account.token);
        if (result.status !== 201) return { failure: { status: result.status, error: result.error } };
        const { pairingId, challenge } = result.data;
        const signed = (path: string, body: unknown, token = randomUUID(), signingOrigin = origin) => {
          const created = Math.floor(Date.now()/1000);
          const params = `("@method" "@target-uri" "content-digest" "x-tenant-id" "idempotency-key");created=${created};expires=${created+60};nonce="${randomBytes(16).toString('base64url')}";keyid="${pairingId}";alg="ed25519"`;
          const digest = `sha-256=:${createHash('sha256').update(JSON.stringify(body)).digest('base64')}:`;
          const message = `"@method": POST\n"@target-uri": ${signingOrigin}${prefix}${path}\n"content-digest": ${digest}\n"x-tenant-id": ${f.tenant}\n"idempotency-key": ${token}\n"@signature-params": ${params}`;
          const signature = sign(null,Buffer.from(message),keys.privateKey).toString('base64');
          const headers = { 'signature-input': `sig1=${params}`, signature: `sig1=:${signature}:`, 'content-digest': digest, 'idempotency-key': token };
          return () => call(path,body,undefined,headers);
        };
        const payload = { pairingId, challenge, installationId, productId: f.productId, ...(result.data.replacement ? { replacement: result.data.replacement } : {}) };
        const request = randomUUID();
        return { id: pairingId, payload, signed, activate: () => signed('/activations', payload, request)(),
          release: () => signed(`/activations/${pairingId}/deactivate`, { reason: 'Retire site' })(),
          updates: (installedVersion: string) => signed('/updates/check',{ activationId: pairingId, productId: f.productId, installedVersion })(),
          check: () => signed('/installations/check', { activationId: pairingId, productId: f.productId }) };
      };
      const device = async (...args: Parameters<typeof pairDevice>) => {
        const client = await pairDevice(...args);
        if ('failure' in client) throw Error('Pairing failed: ' + client.failure?.status);
        return client;
      };
      return { f, call, credentials, verify, base, device, pairDevice, server, distribute:(port:number)=>{replicaPort=port;} };
    } catch (err) { server.close(); vi.unstubAllEnvs(); throw err; }
  }

  async function sandboxApp(limit: number, days: number) {
    const app = await setup(limit, undefined, 0, 0, 1, true, 1, days);
    return {
      ...app,
      device: async (index: number) => {
        const client = await app.pairDevice(index);
        return client.failure ?? client;
      },
      verifyLicenseWebhook,
      close: async () => {
        await new Promise<void>(resolve => app.server.close(() => resolve()));
        vi.unstubAllEnvs();
      },
    };
  }

  if (sandbox && process.env.WMPC_REGISTRY_LAB === 'disposable') it('rehearses the isolated application registry', async () => {
    const { rehearse } = await import('./fixtures/applicationRegistry.js');
    try {
      const encryption = randomBytes(32);
      vi.stubEnv('LICENSE_ENCRYPTION_KEY_V1', encryption.toString('hex'));
      vi.stubEnv('LICENSE_LOOKUP_KEY', randomBytes(32).toString('hex'));
      const neighbor = await fixture(1, encryption);
      const app = await sandboxApp(1,10);
      try { await rehearse(app, neighbor); } finally { await app.close(); }
    } finally { vi.unstubAllEnvs(); }
  }, 60000);

  if (sandbox && process.env.WMPC_REGISTRY_LAB === 'disposable' && process.env.WMPC_RECOVERY_STAGE) it('recovers the disposable registry', async () => {
    const { recoverRegistry } = await import('./fixtures/registryRecovery.js');
    try {
      const encryption = randomBytes(32);
      vi.stubEnv('LICENSE_ENCRYPTION_KEY_V1', encryption.toString('hex'));
      vi.stubEnv('LICENSE_LOOKUP_KEY', randomBytes(32).toString('hex'));
      const neighbor = await fixture(1, encryption);
      const app = await sandboxApp(1,10);
      try { await recoverRegistry(app, neighbor); } finally { await app.close(); }
    } finally { vi.unstubAllEnvs(); }
  }, 60000);

  if (sandbox && process.env.WMPC_REGISTRY_LAB === 'disposable' && process.env.WMPC_DISASTER_PHASE) it('rebuilds the isolated registry', async () => {
    const { source, target } = await import('./fixtures/registryDisaster.js');
    if (process.env.WMPC_DISASTER_PHASE === 'target') return target();
    expect(process.env.WMPC_DISASTER_PHASE).toBe('source');
    try {
      const encryption = randomBytes(32);
      vi.stubEnv('LICENSE_ENCRYPTION_KEY_V1', encryption.toString('hex'));
      vi.stubEnv('LICENSE_LOOKUP_KEY', randomBytes(32).toString('hex'));
      const neighbor = await fixture(1, encryption);
      const app = await sandboxApp(1,10);
      try { await source(app, neighbor); } finally { await app.close(); }
    } finally { vi.unstubAllEnvs(); }
  }, 60000);

  if (sandbox && process.env.WMPC_REGISTRY_LAB === 'disposable' && process.env.WMPC_FOLLOWER_PORT) it('switches the streaming registry', async () => {
    const { switchRegistry } = await import('./fixtures/registryContinuity.js');
    try {
      const encryption = randomBytes(32);
      vi.stubEnv('LICENSE_ENCRYPTION_KEY_V1', encryption.toString('hex'));
      vi.stubEnv('LICENSE_LOOKUP_KEY', randomBytes(32).toString('hex'));
      const neighbor = await fixture(1, encryption);
      const app = await sandboxApp(1,10);
      try { await switchRegistry(app, neighbor); } finally { await app.close(); }
    } finally { vi.unstubAllEnvs(); }
  }, 90000);

  if (sandbox && process.env.WMPC_ENTERPRISE_PHASE === 'restored')
    it('checks restored enterprise access', async () => {
      const { verifyRestored } = await import('./fixtures/enterpriseRestore.js');
      await verifyRestored();
    }, 30000);
  if (enterpriseSource)
    it('reserves paid enterprise recovery seats', async () => {
      const { f, call, server } = await setup(2, 3);
      try {
        const { channel, send, pay } = await acceptedAgreement(f, call);
        const members = await withTenantContext(context(f.tenant), async (tx) => {
          await tx.wallet.update({ where: { user_id: f.buyer.id }, data: { balance: 100 } });
          const add = async (user_id: number, role: string) => {
            await tx.user.update({ where: { id: user_id }, data: { email_verified: true } });
            return tx.organizationMember.create({
              data: { tenant_id: f.tenant, org_id: channel.org, user_id, role },
            });
          };
          return [
            await add(f.other.id, 'ADMIN'),
            await add(f.reviewer.id, 'ADMIN'),
            await add(f.admin.id, 'MEMBER'),
          ];
        });
        expect((await send('PAY_WALLET', pay)).status).toBe(200);
        vi.stubEnv('LICENSE_TEAM_STEWARD_TENANTS', String(f.tenant));
        vi.stubEnv('LICENSE_TEAM_BILLING_TENANTS', String(f.tenant));
        const path = '/me/team-seats';
        const read = async (token: string) => (await call(path, undefined, token)).data.team;
        const act = async (token: string, params: object) => {
          const { contract, revision } = await read(token);
          expect((await call(path, { contract, revision, ...params }, token)).status).toBe(200);
        };
        for (const [i, scope] of ['SEAT_STEWARD', 'BILLING_REVIEW'].entries()) {
          await act(f.buyer.token, { action: 'INVITE', memberId: members[i].id, scope });
          const token = [f.other, f.reviewer][i].token;
          await act(token, { action: 'ACCEPT', inviteId: (await read(token)).inviteId, scope });
          expect((await read(token)).role).toBe(scope);
        }
        await act(f.other.token, { action: 'INVITE', memberId: members[2].id });
        expect(await read(f.buyer.token)).toMatchObject({ orgUsed: 3, capacity: 12 });
        if (process.env.WMPC_ENTERPRISE_PITR === '1') {
          const seat = (await read(f.buyer.token)).seats.find(
            (item: { scope: string | null }) => item.scope === 'BILLING_REVIEW',
          );
          await act(f.buyer.token, { action: 'REVOKE', inviteId: seat.inviteId });
          expect(await read(f.reviewer.token)).toBeNull();
          expect(await read(f.buyer.token)).toMatchObject({ orgUsed: 2 });
        }
        await writeFile(`${process.env.HOME}/delegation`, String(f.tenant), { mode: 0o600, flag: 'wx' });
      } finally {
        server.close();
        vi.unstubAllEnvs();
      }
    }, 45000);
  if (sandbox && process.env.WMPC_SANDBOX_SOCKET) it('hosts the disposable licensing console', async () => {
    const { runConsole } = await import('./fixtures/licenseConsole.js');
    await runConsole(sandboxApp);
  }, 315000);

  if (sandbox) for (const language of ['typescript', 'python', 'php', 'wordpress', 'multisite', 'recovery', 'java', 'dotnet'] as const) {
    const scenarios = [`exercises official ${language} installation client`];
    if (!['wordpress', 'multisite', 'recovery'].includes(language)) scenarios.push(`checks default HTTPS ${language} installation client`);
    for (const scenario of scenarios) it(scenario, async () => {
      const { runSdk } = await import('./fixtures/licenseSdk.js');
      const app = await sandboxApp(language === 'recovery' ? 2 : 1, 10);
      try {
        const address = app.server.address();
        if (!address || typeof address === 'string' || address.address !== '127.0.0.1') throw Error('Not loopback');
        await runSdk(language, app, address.port, scenario.startsWith('checks default HTTPS'));
      } finally { await app.close(); }
    }, 60000);
  }

  it('allows only one linked replacement under a race even with spare slots', async () => {
    const { f, call, base, device, server } = await setup(3);
    try {
      vi.stubEnv('LICENSE_INSTALLATION_RECOVERY_V1', `${f.tenant}:${f.productId}`);
      const source = await device(1);
      expect((await source.activate()).status).toBe(201);
      expect((await source.release()).status).toBe(200);
      const candidates = await Promise.all([2, 3].map(i =>
        device(i, undefined, f.buyer, f.key, f.licenseId, undefined, source.id)));
      const first = candidates[0];
      for (const replacement of [undefined, { activationId: source.id, environment: 'STAGING' },
        { activationId: randomUUID(), environment: 'PRODUCTION' }]) {
        expect((await first.signed('/activations', { ...first.payload, replacement })()).status).toBe(410);
      }
      vi.stubEnv('LICENSE_INSTALLATION_RECOVERY_V1', '');
      expect((await first.activate()).status).toBe(404);
      vi.stubEnv('LICENSE_INSTALLATION_RECOVERY_V1', `${f.tenant}:${f.productId}`);
      const results = await Promise.all(candidates.map(candidate => candidate.activate()));
      expect(results.map(result => result.status).sort()).toEqual([201, 409]);
      const winner = candidates[results.findIndex(result => result.status === 201)];
      expect((await winner.activate()).data.activationId).toBe(winner.id);
      const history = (await call(`${base}/activations`, undefined, f.buyer.token)).data;
      expect(history.decision.activation.used).toBe(1);
      expect(history.items).toMatchObject([{ activationId: winner.id }, { activationId: source.id, replacedBy: winner.id }]);
      const seller = (await call(`/vendor/licenses/${f.licenseId}/activations`, undefined, f.vendor.token)).data;
      expect(seller.items[1]).not.toHaveProperty('replacedBy');
    } finally { server.close(); vi.unstubAllEnvs(); }
  });

  it('checks licensing profile isolation and signed lifecycle', async () => {
    const { f, call, credentials, verify, device, server } = await setup(1);
    try {
      expect(f.key.split('-').length).toBe(sandbox ? 10 : 9);
      if (sandbox) expect(f.key.startsWith('WIND-TEST-')).toBe(true);
      const foreign = sandbox ? f.key.replace('WIND-TEST-', 'WIND-') : f.key.replace('WIND-', 'WIND-TEST-');
      expect((await call('/verify', { ...credentials, key: foreign }, f.buyer.token,
        { 'x-windels-environment': sandbox ? 'PRODUCTION' : 'SANDBOX' })).status).toBe(400);
      expect((await verify()).data.status).toBe('PENDING_ACTIVATION');
      const client = await device(1);
      const wrong = client.signed('/activations', client.payload, randomUUID(), sandbox ? ordinaryOrigin : sandboxOrigin);
      expect((await wrong()).status).toBe(401);
      expect((await client.activate()).status).toBe(201);
      expect((await client.check()()).data.activation.bindingValid).toBe(true);
      expect((await client.release()).data.used).toBe(0);
      expect((await client.check()()).status).toBe(401);
      expect(await databaseCheck('contracts', String(f.tenant))).toMatchObject({
        ok: true, reconciliation: { issuance: { matched: 1 } }, productionAuthorized: false,
      });
    } finally { server.close(); vi.unstubAllEnvs(); }
  });

  it('requires independent, digest-bound policy approval and preserves the purchased policy across revisions', async () => {
    const { f, call, server } = await setup(1);
    const tenant_id = f.tenant;
    const ctx = context(tenant_id);
    const path = `/vendor/products/${f.productId}/plans`;
    const policy = {
      version: 1, commercialUse: 'OWN_BUSINESS', redistribution: 'PROHIBITED', resale: 'PROHIBITED',
      transfer: 'PROHIBITED', enterprise: 'NOT_INCLUDED', termination: 'Material breach after written notice',
      noticeDays: 30, cureDays: 14, changeSummary: 'Initial commercial terms',
    };
    const terms = { name: 'Business', type: 'SINGLE_SITE', offer: 'BASE', price: { currency: 'NGN', amount: '49.00' },
      activation: { required: true, limit: 1, unlimited: false, environments: ['PRODUCTION'] },
      use: { mode: 'PERPETUAL' }, support: { mode: 'NONE' }, updates: { mode: 'NONE' },
      terms: 'One installation', refundPolicy: 'Marketplace', legalPolicy: policy };
    const headers = { 'x-case-reason': 'Legal review case 195' };
    const catalog = async () => (await call(`/products/${f.productId}/plans`, undefined)).data.items;
    const inspect = (id: number, token = f.admin.token) => call(`/api/v1/policies/policies/${id}/versions?subject=LICENSE_PLAN`, undefined, token, headers);
    const decide = (id: number, revision: number, digest: string, decision = 'APPROVED', key = randomUUID(), token = f.admin.token) =>
      call('/api/v1/policies/approvals', { subject: 'LICENSE_PLAN', policyId: id, digest, decision, reason: 'Review case 195' },
        token, { 'if-match': `"${revision}"`, 'idempotency-key': key });
    try {
      await withTenantContext(ctx, async tx => {
        await tx.product.update({ where: { id: f.productId }, data: { status: 'ACTIVE' } });
        await tx.wallet.update({ where: { user_id: f.buyer.id }, data: { balance: 500 } });
      });
      expect((await call(path, terms, f.vendor.token)).status).toBe(409);
      const legacy = (await call(path, { ...terms, name: 'Legacy', legalPolicy: undefined }, f.vendor.token)).data;
      expect((await call(`/vendor/plans/${legacy.planId}/revisions/1/state`,
        { state: 'PUBLISHED', reason: 'Pre-enrollment plan' }, f.vendor.token, { 'if-match': '"1"' })).status).toBe(200);
      expect((await catalog()).some((row: { licenseRevisionId: number }) => row.licenseRevisionId === legacy.licenseRevisionId)).toBe(true);
      vi.stubEnv('LICENSE_POLICY_V1', `${tenant_id}:${f.productId}`);
      expect((await call(path, { ...terms, legalPolicy: undefined }, f.vendor.token)).status).toBe(409);
      for (const patch of [{ cureDays: 31 }, { enterprise: 'NAMED_MEMBERS' }, { resale: 'ALLOWED' }, { redistribution: 'EMBEDDED_ONLY' }]) {
        expect((await call(path, { ...terms, legalPolicy: { ...policy, ...patch } }, f.vendor.token)).status).toBe(400);
      }
      const draft = (await call(path, terms, f.vendor.token)).data;
      const id = draft.licenseRevisionId;
      const revisions = `/vendor/plans/${draft.planId}/revisions`;
      const publish = (revision: number) => call(`${revisions}/${revision}/state`,
        { state: 'PUBLISHED', reason: 'Publish reviewed terms' }, f.vendor.token, { 'if-match': `"${revision}"` });
      expect((await publish(1)).error.code).toBe('POLICY_REVIEW_REQUIRED');
      expect(await catalog()).toEqual([]);
      expect((await inspect(id, f.vendor.token)).status).toBe(403);
      expect((await inspect(id, f.reviewer.token)).status).toBe(403);
      const otherTenant = await withTenantContext(getServiceContext('activation.setup', { platformRole: 'SUPER_ADMIN' }), tx =>
        tx.tenant.create({ data: { name: randomUUID(), slug: randomUUID() } }));
      const foreign = await call(`/api/v1/policies/policies/${id}/versions?subject=LICENSE_PLAN`, undefined, f.admin.token,
        { ...headers, 'x-tenant-id': String(otherTenant.id) });
      expect([403, 404]).toContain(foreign.status);
      expect(foreign.data?.terms).toBeUndefined();
      expect((await inspect(id)).data.terms.legalPolicy).toEqual(policy);
      expect((await decide(id, 1, '0'.repeat(64))).status).toBe(412);
      const key = randomUUID();
      const approve = () => decide(id, 1, draft.termsDigest, 'APPROVED', key);
      expect((await approve()).data.policyDecision).toBe('APPROVED');
      expect((await approve()).data.policyDecision).toBe('APPROVED');
      expect((await decide(id, 1, draft.termsDigest, 'REJECTED')).status).toBe(412);
      expect(await catalog()).toEqual([]);
      expect((await publish(1)).status).toBe(200);
      const [offer] = await catalog();
      expect(offer.terms.legalPolicy).toEqual(policy);
      expect(offer.policyDecision).toBeUndefined();
      expect(offer.agreement).toMatchObject({ locale: 'en', format: 'TEXT_V1',
        sha256: createHash('sha256').update(offer.agreement.text).digest('hex') });
      expect(offer.agreement.text).toContain('Commercial use: own business only.');
      expect(offer.agreement.text).toContain('Refund policy\nMarketplace');
      const { createOrder, payOrderWithWallet } = await import('../src/services/order.service.js');
      const input = { customerId: f.buyer.id, vendorId: f.vendor.id, paymentMethod: 'WALLET',
        items: [{ productId: f.productId, productName: 'Business', unitPrice: 49, quantity: 1,
          licenseRevisionId: id, acceptedTermsDigest: offer.termsDigest, licenseAcceptance: 'PERSONAL_V1' as const }] };
      const buy = (acceptedAgreementDigest: string | undefined, idempotencyKey = randomUUID()) =>
        withFreshCommerceContext(ctx, () => createOrder({ ...input, idempotencyKey,
          items: [{ ...input.items[0], acceptedAgreementDigest }] }));
      await expect(buy(undefined)).rejects.toMatchObject({ code: 'REQUOTE_REQUIRED' });
      await expect(buy('0'.repeat(64))).rejects.toMatchObject({ code: 'REQUOTE_REQUIRED' });
      const orderKey = randomUUID();
      const order = await buy(offer.agreement.sha256, orderKey);
      await expect(buy(undefined, orderKey)).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_CONFLICT' });
      await withFreshCommerceContext(ctx, () => payOrderWithWallet({ ...input, orderId: order.id, amount: Number(order.total_amount) }));
      const unit = await withTenantContext(ctx, async tx => {
        const line = await tx.licenseLine.findFirstOrThrow({ where: { tenant_id, order_id: order.id } });
        return tx.licenseKey.findFirstOrThrow({ where: { tenant_id, base_line_id: line.id } });
      });
      const next = (await call(revisions, { ...terms, legalPolicy: { ...policy, commercialUse: 'PROHIBITED', changeSummary: 'Personal use only' } },
        f.vendor.token, { 'if-match': '"1"' })).data;
      expect((await inspect(next.licenseRevisionId)).data.previous.terms.legalPolicy).toEqual(policy);
      expect((await publish(2)).status).toBe(409);
      expect((await catalog())[0].licenseRevisionId).toBe(id);
      expect((await decide(next.licenseRevisionId, 2, draft.termsDigest)).status).toBe(412);
      expect((await decide(next.licenseRevisionId, 2, next.termsDigest)).status).toBe(200);
      expect((await publish(2)).status).toBe(200);
      await expect(buy(offer.agreement.sha256)).rejects.toMatchObject({ code: 'REQUOTE_REQUIRED' });
      expect((await buy(offer.agreement.sha256, orderKey)).id).toBe(order.id);
      expect((await catalog())[0].agreement.sha256).not.toBe(offer.agreement.sha256);
      expect((await catalog())[0].terms.legalPolicy.commercialUse).toBe('PROHIBITED');
      const third = (await call(revisions, terms, f.vendor.token, { 'if-match': '"2"' })).data;
      const race = await Promise.all([f.admin, f.secondAdmin].map(actor =>
        decide(third.licenseRevisionId, 3, third.termsDigest, 'REJECTED', randomUUID(), actor.token)));
      expect(race.map((v: { status: number }) => v.status).sort()).toEqual([200, 412]);
      expect((await publish(3)).error.code).toBe('POLICY_REVIEW_REQUIRED');
      expect((await catalog())[0].licenseRevisionId).toBe(next.licenseRevisionId);
      await expect(withTenantContext(ctx, tx => tx.licensePlanRevision.update({
        where: { id: third.licenseRevisionId }, data: { policy_decision: 'APPROVED' },
      }))).rejects.toThrow(/Immutable plan revision/);
      const events = await withTenantContext(ctx, tx => tx.auditLog.count({
        where: { tenant_id, action_type: 'licensing.POLICY_APPROVED' },
      }));
      expect(events).toBe(2);
      vi.stubEnv('LICENSE_POLICY_V1', '');
      expect((await inspect(id)).status).toBe(404);
      expect(await catalog()).toEqual([]);
      vi.stubEnv('LICENSE_PACKAGE_ALLOWLIST', `${tenant_id}:${f.productId}`);
      expect(await catalog()).toEqual([]);
      vi.stubEnv('LICENSE_POLICY_V1', `${tenant_id}:${f.productId}`);
      expect((await catalog()).map((row: { licenseRevisionId: number }) => row.licenseRevisionId)).toEqual([next.licenseRevisionId]);
      const [pack] = await catalog();
      const packageOrder = (acceptedAgreementDigest: string) => withFreshCommerceContext(ctx, () => createOrder({
        ...input, idempotencyKey: randomUUID(), items: [{ ...input.items[0], licenseRevisionId: pack.licenseRevisionId,
          acceptedTermsDigest: pack.termsDigest, acceptedAgreementDigest }],
      }));
      await expect(packageOrder(offer.agreement.sha256)).rejects.toMatchObject({ code: 'REQUOTE_REQUIRED' });
      const pending = await packageOrder(pack.agreement.sha256);
      const packageLine = await withTenantContext(ctx, tx => tx.licenseLine.findFirstOrThrow({ where: { tenant_id, order_id: pending.id } }));
      expect(packageLine.agreement_en_v1).toBe(pack.agreement.text);
      vi.stubEnv('LICENSE_POLICY_V1', '');
      const history = await call(`/me/licenses/${unit.public_id}/activations`, undefined, f.buyer.token);
      expect(history.data.purchaseRecord.agreement).toEqual(offer.agreement);
      // Resolve a purchase-record challenge against revision 1, not the current publication.
      vi.stubEnv('LICENSE_USAGE_REVIEW_V1', `${tenant_id}:${f.productId}`);
      const me = `/me/licenses/${unit.public_id}`;
      const staff = `/admin/licenses/${unit.public_id}`;
      const review = async (token: string) => (await call(`${staff}/activations`, undefined, token, headers)).data.compliance;
      const post = (body: object, n: number, token: string) => call(
        `${token === f.buyer.token ? me : staff}/compliance`, body, token, { 'if-match': `"${n}"` });
      const before = (await call(`${me}/activations`, undefined, f.buyer.token)).data;
      expect((await post({ action: 'DECLARE', confirm: true, usage: { installations: 2, environments: ['PRODUCTION'] },
        acceptedDigest: offer.termsDigest, licenseRevision: before.compliance.licenseRevision }, 1, f.buyer.token)).status).toBe(200);
      expect((await post({ action: 'FINDING', reason: 'Check site count' }, 2, f.admin.token)).status).toBe(200);
      expect((await post({ action: 'APPEAL', grounds: 'PURCHASE_RECORD' }, 3, f.buyer.token)).status).toBe(200);
      expect((await review(f.admin.token)).agreement).toBeUndefined();
      expect(await review(f.reviewer.token)).toBeUndefined();
      expect((await review(f.secondAdmin.token)).agreement).toEqual(offer.agreement);
      const decision = { action: 'OVERTURN', reason: 'Internal case 196' };
      expect((await post(decision, 4, f.secondAdmin.token)).status).toBe(409);
      expect((await post({ ...decision, agreementSha256: '0'.repeat(64) }, 4, f.secondAdmin.token)).status).toBe(409);
      const resolution = { ...decision, agreementSha256: offer.agreement.sha256 };
      expect((await post(resolution, 4, f.admin.token)).status).toBe(409);
      expect((await post(resolution, 4, f.secondAdmin.token)).status).toBe(200);
      expect((await review(f.secondAdmin.token)).agreement).toBeUndefined();
      const after = (await call(`${me}/activations`, undefined, f.buyer.token)).data;
      expect(after.compliance.items[0]).toMatchObject({ action: 'OVERTURN', agreementSha256: offer.agreement.sha256 });
      expect(after.compliance.items[0].reason).toBeUndefined();
      expect(after.decision.revision).toBe(before.decision.revision);
      expect(after.decision.use.allowed).toBe(true);
      expect(after.purchaseRecord).toEqual(before.purchaseRecord);
      expect((await call(`/me/licenses/${unit.public_id}/activations`, undefined, f.other.token)).status).toBe(404);
      await expect(withTenantContext(ctx, tx => tx.licenseLine.update({ where: { id: unit.base_line_id! },
        data: { agreement_en_v1: 'replacement' } }))).rejects.toThrow(/immutable/i);
      expect(history.data.terms.legalPolicy).toEqual(policy);
      expect(history.data.purchaseRecord).toMatchObject({ status: 'PERSONAL_V1', terms: { legalPolicy: policy } });
      expect(history.data.decision.use.allowed).toBe(true);
      expect((await databaseCheck('contracts', String(tenant_id))).ok).toBe(true);
    } finally { server.close(); vi.unstubAllEnvs(); }
  }, 45000);
  it('reconciles retired contracts without changing receipts, rights or hiding missing lines', async () => {
    const { f, call, base, server } = await setup(2, undefined, 0, 0, 2, true);
    const tenant_id = f.tenant;
    const scan = () => databaseCheck('contracts', String(tenant_id));
    try {
      const original = await scan();
      expect(original).toMatchObject({ ok: true, reconciliation: { issuance: { matched: 1 }, discrepancies: 0 }, lines: 1, units: 2, termsOnly: 0, counts: { personalAccepted: 1 }, orderUnitMismatches: 0 });
      await withTenantContext(context(tenant_id), async (tx) => {
        const plan = await tx.licensePlanRevision.findFirstOrThrow({ where: { tenant_id, plan_id: f.planId } });
        await tx.licensePlanRevision.update({ where: { id: plan.id }, data: { retired_at: new Date() } });
        await tx.licensePlanRevision.create({ data: {
          tenant_id, plan_id: f.planId, seller_id: f.vendor.id, digital_product_id: f.dp, revision: 2,
          terms: { ...(plan.terms as object), terms: 'New customers only' },
        } });
      });
      expect(await scan()).toEqual(original);
      const history = await call(`${base}/activations`, undefined, f.buyer.token);
      expect(history.data).toMatchObject({ revision: 1, terms: { terms: 'Licensed' }, purchaseRecord: {
        status: 'PERSONAL_V1', units: 2, revision: 1, terms: { terms: 'Licensed', refundPolicy: 'Marketplace' },
        digest: expect.stringMatching(/^[a-f0-9]{64}$/), acceptedAt: expect.any(String),
      } });
      await expect(withTenantContext(context(tenant_id), (tx) =>
        tx.licenseLine.updateMany({ where: { tenant_id }, data: { acceptance_v1: '0'.repeat(64) } }),
      )).rejects.toThrow(/Immutable licensing history/);
      expect((await call(`${base}/activations`, undefined, f.other.token)).status).toBe(404);
      const incomplete = await withTenantContext(context(tenant_id), (tx) => tx.order.create({ data: {
        tenant_id, customer_id: f.buyer.id, vendor_id: f.vendor.id, order_number: randomUUID(),
        payment_method: 'WALLET', managed_units: 1, subtotal: 49, total_amount: 49,
      } }));
      try {
        expect(await scan()).toMatchObject({ ok: false, lines: 1, orderUnitMismatches: 1 });
      } finally {
        await withTenantContext(context(tenant_id), (tx) => tx.order.delete({ where: { id: incomplete.id } }));
      }
      expect(await scan()).toEqual(original);
      const orphan = await withTenantContext(context(tenant_id), tx => tx.order.create({ data: {
        tenant_id, customer_id: f.buyer.id, vendor_id: f.vendor.id, order_number: randomUUID(),
        payment_method: 'WALLET', paid_at: new Date(), status: 'PAID', subtotal: 10, total_amount: 10,
        status_history: { create: { tenant_id, changed_by: f.buyer.id, status: 'PENDING', note: 'License amendment' } },
      } }));
      try {
        expect(await scan()).toMatchObject({ ok: false, reconciliation: { missingAmendments: 1, discrepancies: 1 } });
      } finally {
        await withTenantContext(context(tenant_id), tx => tx.order.delete({ where: { id: orphan.id } }));
      }
      expect(await scan()).toEqual(original);
      const slug = randomUUID();
      const empty = await withTenantContext(getServiceContext('contracts.setup', { platformRole: 'SUPER_ADMIN' }),
        (tx) => tx.tenant.create({ data: { name: slug, slug } }));
      expect(await databaseCheck('contracts', String(empty.id))).toMatchObject({ ok: false, lines: 0, units: 0 });
      expect(await databaseCheck('contracts', '2147483647')).toEqual({ ok: false, issue: 'tenant_not_visible' });
    } finally { server.close(); vi.unstubAllEnvs(); }
  });

  it('delivers scoped licensing webhooks, fences retries and cancels on grant loss', async () => {
    const { f, call, device, server } = await setup(2);
    try {
      if (sandbox) await expect(dispatchLicenseWebhooks(f.tenant)).rejects.toThrow('in-process receiver');
      const path = `/vendor/products/${f.productId}/webhooks`;
      const get = async () => (await call(path, undefined, f.vendor.token)).data;
      const post = (body: unknown, token = randomUUID()) =>
        call(path, body, f.vendor.token, { 'idempotency-key': token });
      const grant = {
        tenant: f.tenant,
        product: f.productId,
        seller: f.vendor.id,
        topics: ['ACTIVATE', 'DEACTIVATE'],
        url: 'https://receiver.example.org/events',
        address: '93.184.216.34',
      };
      vi.stubEnv('LICENSE_WEBHOOK_ROOT_V1', randomBytes(32).toString('hex'));
      const set = (value: unknown) => vi.stubEnv('LICENSE_WEBHOOK_GRANTS', JSON.stringify([value]));
      set(grant);
      expect((await call(path, undefined, f.outsider.token)).status).toBe(404);
      expect((await call(path, undefined, f.buyer.token)).status).toBe(403);
      const { receiver } = (await get()).approved;
      const subscribe = { action: 'SUBSCRIBE', receiver, topics: grant.topics };
      expect((await post({ ...subscribe, topics: ['ISSUE'] })).status).toBe(404);
      const token = randomUUID();
      const response = await post(subscribe, token);
      expect(response.status).toBe(200);
      expect((await post(subscribe, token)).data).toEqual(response.data);
      const { subscriptionId } = response.data;
      const action = { subscriptionId, keyVersion: 1 };
      const initial = await get();
      expect(initial.subscription.state).toBe('PENDING');
      const force = () =>
        withFreshTenantContext(context(f.tenant), (tx) =>
          tx.licenseHookDelivery.updateMany({
            where: { hook_id: subscriptionId, state: 'QUEUED' },
            data: { due_at: new Date(0) },
          }),
        );
      const messages: WebhookRequest[] = [];
      const send = async (message: WebhookRequest) => {
        messages.push(message);
        return { status: 200, echo: JSON.parse(message.body).challenge };
      };
      const run = () => dispatchLicenseWebhooks(f.tenant, 5, send);
      await dispatchLicenseWebhooks(f.tenant, 1, async () => ({ status: 200 }));
      expect((await get()).subscription.state).toBe('PENDING');
      await force();
      expect(await monitor(f.tenant)).toMatchObject({ok:false,dueHooks:1,expiredHookLeases:0,deadHooks:0});
      await run();
      expect((await get()).subscription.state).toBe('ACTIVE');
      const d = await device(1);
      expect((await d.activate()).status).toBe(201);
      expect((await d.release()).status).toBe(200);
      const failed = await dispatchLicenseWebhooks(f.tenant, 1, async () => ({ status: 503 }));
      expect(failed).toBe(1);
      await Promise.all([run(), run()]);
      expect(messages).toHaveLength(2);
      expect(JSON.parse(messages[1].body).topic).toBe('DEACTIVATE');
      await force();
      await run();
      expect(messages).toHaveLength(3);
      const event = JSON.parse(messages[2].body);
      const expected = {
        publicKey: initial.subscription.publicKey,
        keyVersion: 1,
        subscriptionId,
        tenantId: f.tenant,
        productId: f.productId,
        topics: grant.topics,
      };
      const check = (scope = expected) =>
        verifyLicenseWebhook(messages[2].body, new Headers(messages[2].headers), scope);
      expect(await check()).toBe(true);
      expect(await check({ ...expected, tenantId: f.tenant + 1 })).toBe(false);
      expect(await check({ ...expected, topics: ['ISSUE'] })).toBe(false);
      const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 301000);
      try {
        expect(await check()).toBe(false);
      } finally {
        clock.mockRestore();
      }
      expect(event).toMatchObject({
        licenseId: f.licenseId,
        tenantId: f.tenant,
        productId: f.productId,
        subscriptionId,
        topic: 'ACTIVATE',
      });
      expect(event.sequence).toBeLessThan(JSON.parse(messages[1].body).sequence);
      if (sandbox) expect(event.sandbox).toBe(true);
      expect(Object.keys(event).sort()).toEqual([
        'deliveryId',
        'licenseId',
        'occurredAt',
        'productId',
        ...(sandbox ? ['sandbox'] : []),
        'sequence',
        'subscriptionId',
        'tenantId',
        'topic',
        'version',
      ]);
      const authentic = (msg: WebhookRequest, pub: string) => {
        const h = msg.headers;
        return verifySignature(
          null,
          Buffer.from(`${h['X-WMPC-Timestamp']}.${h['X-WMPC-Key-Version']}.${msg.body}`),
          { key: { kty: 'OKP', crv: 'Ed25519', x: pub }, format: 'jwk' },
          Buffer.from(h['X-WMPC-Signature'].slice(8), 'base64'),
        );
      };
      expect(authentic(messages[2], initial.subscription.publicKey)).toBe(true);
      expect(authentic({ ...messages[2], body: messages[2].body + ' ' }, initial.subscription.publicKey)).toBe(
        false,
      );
      expect((await post({ ...action, action: 'ROTATE' })).status).toBe(200);
      const next = (await get()).subscription;
      expect(next.publicKey).not.toBe(initial.subscription.publicKey);
      const replay = { action: 'REDELIVER', subscriptionId, keyVersion: 2, deliveryId: event.deliveryId };
      expect((await post(replay)).status).toBe(200);
      await run();
      expect(messages[3].body).toBe(messages[2].body);
      expect(authentic(messages[3], next.publicKey)).toBe(true);
      expect(authentic(messages[3], initial.subscription.publicKey)).toBe(false);
      expect((await post(replay)).status).toBe(200);
      for (let i = 0; i < 5; i++) {
        await force();
        await dispatchLicenseWebhooks(f.tenant, 1, async () => {
          throw Error('do not store receiver details');
        });
      }
      const failures = (await call(path + '?failed=1', undefined, f.vendor.token)).data;
      expect(await monitor(f.tenant)).toMatchObject({ok:false,dueHooks:0,deadHooks:1});
      expect(failures.items).toMatchObject([{ state: 'DEAD', attempts: 5, replays: 2 }]);
      expect(await run()).toBe(0);
      expect((await post(replay)).status).toBe(200);
      set({ ...grant, topics: ['DEACTIVATE'] });
      await run();
      expect(messages).toHaveLength(4);
      expect((await get()).subscription).toBeNull();
      const history = await withFreshTenantContext(context(f.tenant), (tx) =>
        tx.auditLog.count({ where: { tenant_id: f.tenant, action_type: 'licensing.HOOK_REDELIVER' } }),
      );
      expect(history).toBe(3);
    } finally {
      server.close();
      vi.unstubAllEnvs();
    }
  });

  it('does not resurrect a disabled webhook on a late verification or expose it across tenants', async () => {
    const { f, call, server } = await setup(1);
    try {
      const path = `/vendor/products/${f.productId}/webhooks`;
      vi.stubEnv('LICENSE_WEBHOOK_ROOT_V1', randomBytes(32).toString('hex'));
      vi.stubEnv(
        'LICENSE_WEBHOOK_GRANTS',
        JSON.stringify([
          {
            tenant: f.tenant,
            seller: f.vendor.id,
            product: f.productId,
            topics: ['ISSUE'],
            url: 'https://receiver.example.org/events',
            address: '93.184.216.34',
          },
        ]),
      );
      const overview = async () => (await call(path, undefined, f.vendor.token)).data;
      const { receiver } = (await overview()).approved;
      const input = { action: 'SUBSCRIBE', receiver, topics: ['ISSUE'] };
      const { subscriptionId } = (await call(path, input, f.vendor.token)).data;
      expect((await call(path, input, f.vendor.token)).status).toBe(409);
      const other = await withFreshTenantContext(context(f.tenant + 1), (tx) =>
        tx.licenseHook.findFirst({ where: { id: subscriptionId } }),
      );
      expect(other).toBeNull();
      await dispatchLicenseWebhooks(f.tenant, 1, async (msg) => {
        expect(
          (await call(path, { action: 'DISABLE', subscriptionId, keyVersion: 1 }, f.vendor.token)).status,
        ).toBe(200);
        return { status: 200, echo: JSON.parse(msg.body).challenge };
      });
      expect((await overview()).subscription).toBeNull();
      expect(
        await withFreshTenantContext(context(f.tenant), (tx) =>
          tx.licenseHookDelivery.findFirst({ where: { hook_id: subscriptionId } }),
        ),
      ).toMatchObject({ state: 'CANCELLED', lease: null });
    } finally {
      server.close();
      vi.unstubAllEnvs();
    }
  });

  it.each([1,5])('enforces %i seats across simultaneous HTTP transactions', async limit => {
    const { f, call, credentials, verify, base, device, server } = await setup(limit);
    try {
      expect((await call('/verify',credentials)).status).toBe(401);
      expect((await call('/verify',credentials,f.other.token)).status).toBe(404);
      expect((await call('/verify',{ ...credentials, productId: f.productId + 1 },f.buyer.token)).status).toBe(404);
      expect((await call('/verify',{ ...credentials, key: 'WIND-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA' },f.buyer.token)).status).toBe(404);
      const verified = await verify();
      expect(verified.data.status).toBe('PENDING_ACTIVATION');
      expect(JSON.stringify(verified)).not.toContain(f.key);
      const list = await call('/me/licenses', undefined, f.buyer.token);
      expect(list.data.items[0].licenseId).toBe(f.licenseId);
      expect(JSON.stringify(list)).not.toContain(f.key);
      expect(list.data.items[0]).toMatchObject({orderId:f.orderId,productName:'Licensed software',status:'PENDING_ACTIVATION'});
      expect((await call(`/me/licenses?q=software&orderId=${f.orderId}`,undefined,f.buyer.token)).data.items).toHaveLength(1);
      expect((await call(`/me/licenses?cursor=${f.licenseId}`,undefined,f.buyer.token)).data.items).toHaveLength(0);
      expect((await call(`/me/licenses?cursor=${f.licenseId}`,undefined,f.other.token)).status).toBe(404);
      expect((await call('/me/licenses', undefined, f.other.token)).data.items).toHaveLength(0);
      expect((await call(`${base}/reveal`,{},f.buyer.token)).status).toBe(401);
      const step = { 'x-step-up-token': signStepUpToken({ userId: f.buyer.id, purpose: 'REVEAL_LICENSE_KEY', reauthenticatedAt: new Date().toISOString() }) };
      expect((await call(`${base}/reveal`,{},f.other.token,step)).status).toBe(401);
      expect((await call(`${base}/reveal`,{},f.buyer.token,step)).data.key).toBe(f.key);
      const devices = await Promise.all(Array.from({ length: 7 },(_,i) => device(i)));
      expect((await call('/activations',devices[0].payload)).status).toBe(401);
      const responses = await Promise.all(devices.map(d => d.activate()));
      expect(responses.filter(r => r.status === 201)).toHaveLength(limit);
      expect(responses.filter(r => r.error?.code === 'ACTIVATION_LIMIT')).toHaveLength(devices.length-limit);
      const winner = devices[responses.findIndex(r => r.status === 201)];
      expect((await winner.activate()).data.activationId).toBe(winner.id);
      const check = winner.check();
      expect((await check()).data.activation.bindingValid).toBe(true);
      expect((await check()).error.code).toBe('REPLAY');
      const history = () => call(`${base}/activations`, undefined, f.buyer.token);
      expect((await history()).data.items).toHaveLength(limit);
      const release = `/activations/${winner.id}/deactivate`;
      expect((await call(release,{ reason: 'Retire site' },f.other.token)).status).toBe(404);
      const released = limit === 1 ? await call(release,{ reason: 'Retire site' },f.buyer.token) : await winner.release();
      expect(released.data.used).toBe(limit-1);
      expect((await winner.check()()).status).toBe(401);
      const replacement = await device(10);
      expect((await replacement.activate()).status).toBe(201);
      expect((await history()).data.items).toHaveLength(limit+1);
      await withTenantContext(context(f.tenant), tx => tx.licenseRight.updateMany({ where: { license_id: f.unit, kind: 'USE' },
        data: { mode: 'FINITE', starts_at: new Date(0), ends_at: new Date(1000) } }));
      const expired = (await replacement.check()()).data;
      expect(expired.status).toBe('EXPIRED');
      expect(expired.support.allowed).toBe(true);
      expect(expired.activation.bindingValid).toBe(false);
      await withTenantContext(context(f.tenant), tx => tx.licenseRight.updateMany({ where: { license_id: f.unit, kind: 'USE' }, data: { mode: 'PERPETUAL', ends_at: null } }));
      const products = await call('/vendor/products',undefined,f.vendor.token);
      expect(products.data,JSON.stringify(products.error)).toMatchObject({selected:{productId:f.productId,price:'49.00'},counts:{issued:1,installations:limit},permissions:expect.arrayContaining(['read'])});
      const listing = `/vendor/licenses?productId=${f.productId}`;
      const issued = await call(listing,undefined,f.vendor.token);
      expect(issued.data,JSON.stringify(issued.error)).toMatchObject({items:[{licenseId:f.licenseId,customer:'Test CUSTOMER',used:limit}]});
      expect(JSON.stringify(issued.data)).not.toMatch(/key_|WIND-|@example/);
      expect((await call(`${listing}&before=${issued.data.items[0].id}`,undefined,f.vendor.token)).data.items).toHaveLength(0);
      expect((await call(`${listing}&q=customer`,undefined,f.vendor.token)).data.items).toHaveLength(1);
      expect((await call(listing,undefined,f.outsider.token)).status).toBe(404);
      expect((await call(listing,undefined,f.buyer.token)).status).toBe(403);
      const eventPath = `/vendor/licenses/${f.licenseId}/events`;
      expect((await call(eventPath,undefined,f.vendor.token)).data.items).toContainEqual(expect.objectContaining({code:'ACTIVATION_LIMIT'}));
      expect((await call(eventPath,undefined,f.outsider.token)).status).toBe(404);
      const records = `/vendor/licenses/${f.licenseId}/activations`;
      expect((await call(records,undefined,f.outsider.token)).status).toBe(404);
      expect((await call(records,undefined,f.vendor.token)).data.items).toHaveLength(limit+1);
      await withTenantContext(context(f.tenant),tx => tx.order.update({ where: { id: f.orderId }, data: { status: 'REFUNDED' } }));
      expect((await replacement.check()()).data.use.allowed).toBe(false);
      await withTenantContext(context(f.tenant),tx => tx.order.update({ where: { id: f.orderId }, data: { status: 'PAID' } }));
      const moderate = async (action: string, actor = f.vendor, admin = false) => call(`/${admin ? 'admin' : 'vendor'}/licenses/${f.licenseId}/actions`,
        { action, reason: 'Test case' },actor.token, { 'if-match': `"${(await history()).data.decision.revision}"` });
      expect((await moderate('SUSPEND',f.outsider)).status).toBe(404);
      expect((await moderate('SUSPEND',f.admin,true)).data.status).toBe('SUSPENDED');
      expect((await replacement.check()()).data.use.allowed).toBe(false);
      expect((await moderate('REINSTATE')).status).toBe(422);
      expect((await moderate('REINSTATE',f.admin,true)).data.status).toBe('ACTIVE');
      expect((await moderate('REVOKE')).data.status).toBe('REVOKED');
      expect((await replacement.check()()).status).toBe(401);
      expect((await moderate('REINSTATE')).status).toBe(422);
      expect((await verify()).data.activation.used).toBe(0);
      const events = await withTenantContext(context(f.tenant), tx => tx.licenseChange.findMany({ where: { license_id: f.unit } }));
      const denied = await withTenantContext(context(f.tenant),tx => tx.auditLog.findMany({ where: {
        entity_id: f.unit, entity_type: 'license', action_type: 'licensing.ACTIVATE_DENIED',
      } }));
      expect(denied).toHaveLength(devices.length-limit);
      expect(JSON.stringify(denied)).not.toContain(f.key);
      expect(events.filter(e => e.kind === 'ACTIVATE')).toHaveLength(limit+1);
      expect(await withTenantContext(context(f.tenant+1),tx => tx.licenseActivation.count({ where: { license_id: f.unit } }))).toBe(0);
      for (let i=0; i<6; i++) expect((await verify()).status).toBe(200);
      expect((await verify()).status).toBe(429);
    } finally { server.close(); vi.unstubAllEnvs(); }
  }, 45000);

  it('publishes independent seller terms without changing earlier purchases', async () => {
    const { f, call, server, verify } = await setup(1);
    try {
      const path = `/vendor/products/${f.productId}/plans`;
      const terms = {
        name: 'Studio', type: 'LIFETIME', offer: 'BASE', price: { currency: 'NGN', amount: '49.00' },
        activation: { required: true, limit: 5, unlimited: false, environments: ['PRODUCTION'] },
        use: { mode: 'PERPETUAL' }, support: { mode: 'FINITE', count: 30, unit: 'DAY' }, updates: { mode: 'PERPETUAL' },
        responsePolicy: 'Within two business days', terms: 'Five installs', refundPolicy: 'Marketplace policy',
      };
      const before = (await verify()).data;
      expect((await call(path,terms,f.outsider.token)).status).toBe(404);
      expect((await call(path,{ ...terms, support: { mode: 'FINITE', count: 0, unit: 'MONTH' } },f.vendor.token)).status).toBe(400);
      const draft = (await call(path,terms,f.vendor.token)).data;
      expect(draft.state).toBe('DRAFT');
      const catalog=`/products/${f.productId}/plans`;
      await withTenantContext(context(f.tenant),tx=>tx.product.update({where:{id:f.productId},data:{status:'ACTIVE'}}));
      expect((await call(`/me/managed-products?ids=${f.productId}`,undefined,f.buyer.token)).data).toEqual([f.productId]);
      expect((await call(catalog,undefined)).data.items).toHaveLength(0);
      const revisions = `/vendor/plans/${draft.planId}/revisions`;
      const publish = (revision: number) => call(`${revisions}/${revision}/state`, { state: 'PUBLISHED', reason: 'Approve offer' }, f.vendor.token, { 'if-match': `"${revision}"` });
      expect((await publish(1)).data.state).toBe('PUBLISHED');
      const rules=process.env.LICENSE_SALES_ALLOWLIST;
      vi.stubEnv('LICENSE_SALES_ALLOWLIST','');
      expect((await call(catalog,undefined)).data.items).toEqual([]);
      expect((await call(`/me/managed-products?ids=${f.productId}`,undefined,f.buyer.token)).data).toEqual([f.productId]);
      vi.stubEnv('LICENSE_SALES_ALLOWLIST',rules);
      const published=(await call(catalog,undefined)).data.items;
      expect((await call(catalog,undefined,undefined,{'x-tenant-id':''})).data.items).toEqual(published);
      const otherTenant=await withTenantContext(getServiceContext('activation.setup',{platformRole:'SUPER_ADMIN'}),tx=>
        tx.tenant.create({data:{name:randomUUID(),slug:randomUUID()}}));
      expect((await call(catalog,undefined,undefined,{'x-tenant-id':String(otherTenant.id)})).status).toBe(404);
      expect(published).toMatchObject([{licenseRevisionId:draft.licenseRevisionId,termsDigest:draft.termsDigest,terms}]);
      expect(JSON.stringify(published)).not.toMatch(/file_url|key_envelope|key_digest/);
      const updated = { ...terms, support: { mode: 'NONE' }, updates: { mode: 'FINITE', unit: 'MONTH', count: 12 } };
      const next = (await call(revisions,updated,f.vendor.token,{ 'if-match': '"1"' })).data;
      expect(next.revision).toBe(2);
      expect((await publish(2)).data.terms.support.mode).toBe('NONE');
      expect((await call(catalog,undefined)).data.items).toMatchObject([{licenseRevisionId:next.licenseRevisionId}]);
      const detail=await call(`/me/licenses/${f.licenseId}/activations`,undefined,f.buyer.token);
      expect(detail.data.terms.activation.limit).toBe(1);
      expect(detail.data.terms.support.count).toBe(12);
      expect((await call(`/me/licenses/${f.licenseId}/activations`,undefined,f.other.token)).status).toBe(404);
      const all = (await call(path,undefined,f.vendor.token)).data.items;
      expect(all.find((r: {licenseRevisionId: number}) => r.licenseRevisionId === draft.licenseRevisionId).state).toBe('RETIRED');
      const after = (await verify()).data;
      expect(after.support).toEqual(before.support);
      expect(after.updates).toEqual(before.updates);
      expect(after.activation.limit).toBe(1);
    } finally { server.close(); vi.unstubAllEnvs(); }
  },45000);

  it('serializes support ratings and isolates private feedback, appeals and reopening',async()=>{
    const {f,call,server}=await setup(1);
    try{
      const open=async()=> (await call('/api/v1/crm/support-tickets',{subject:'Private subject',description:'Never copy this thread',licenseId:f.licenseId,category:'PRODUCT_TECHNICAL'},f.buyer.token)).data.ticketId;
      const id=await open(),path=`/tickets/${id}`,vendor='/vendor'+path,queue='/admin/support-ratings';
      const vote={action:'RATE',response:1,resolution:2,knowledge:5,experience:3,note:'Private feedback'};
      const rate=(input:unknown,headers={})=>call(path+'/rating',input,f.buyer.token,headers);
      const status=(status:string)=>call(vendor,{status,reason:'Case review'},f.vendor.token,{},'PATCH');
      const thread=async()=> (await call(path,undefined,f.buyer.token)).data.feedback;
      expect((await rate(vote)).status).toBe(422);
      expect((await call(path+'/rating',vote,f.other.token)).status).toBe(404);
      expect((await call(path+'/rating',vote,f.vendor.token)).status).toBe(404);
      await call(vendor+'/replies',{message:'First answer'},f.vendor.token);
      expect((await status('RESOLVED')).status).toBe(200);
      expect((await rate({...vote,response:0})).status).toBe(400);
      expect((await rate({...vote,sellerId:f.vendor.id})).status).toBe(400);
      const keys=[randomUUID(),randomUUID()];
      const race=await Promise.all(keys.map(key=>rate(vote,{'idempotency-key':key})));
      expect(race.map(r=>r.status).sort()).toEqual([200,409]);
      expect((await rate(vote,{'idempotency-key':keys[race.findIndex(r=>r.status===200)]})).status).toBe(200);
      expect(await thread()).toMatchObject({responseSeconds:expect.any(Number),rating:{revision:1,review:'PENDING'}});
      expect((await call(vendor,undefined,f.vendor.token)).data).not.toHaveProperty('feedback');
      expect((await status('IN_PROGRESS')).status).toBe(200);
      expect((await thread()).editable).toBe(false);
      expect((await status('RESOLVED')).status).toBe(200);
      expect((await status('CLOSED')).status).toBe(200);
      expect((await rate(vote)).status).toBe(409);
      expect((await rate({...vote,experience:4},{'if-match':'"1"'})).status).toBe(200);
      const h={'x-case-reason':'CASE-52'};
      expect((await call(queue,undefined,f.reviewer.token,h)).status).toBe(403);
      const notes=(await call(queue,undefined,f.admin.token,h)).data;
      expect(notes.items).toEqual([{ticketId:id,note:vote.note,revision:2,review:'PENDING'}]);
      const decision={reason:'CASE-52',accept:false};
      expect((await call(queue+'/'+id,decision,f.admin.token,{'if-match':'"1"'})).status).toBe(409);
      expect((await call(queue+'/'+id,decision,f.admin.token,{'if-match':'"2"'})).status).toBe(200);
      expect((await rate({action:'APPEAL'},{'if-match':'"3"'})).status).toBe(200);
      expect((await call(queue+'/'+id,decision,f.admin.token,{'if-match':'"4"'})).status).toBe(409);

      // SUPER_ADMIN still has to supply the selected tenant and case reference.
      expect((await call(queue+'/'+id,{...decision,accept:true},f.secondAdmin.token,{'if-match':'"4"'})).status).toBe(200);
      expect((await thread()).rating).toMatchObject({review:'ACCEPTED',response:1,experience:4,revision:5});
      const ctx=context(f.tenant);
      const log=await withTenantContext(ctx,tx=>tx.auditLog.findMany({where:{tenant_id:f.tenant,action_type:'licensing.NOTE_REVIEW'}}));
      expect(log).toHaveLength(2);expect(JSON.stringify(log)).not.toContain(vote.note);
      await expect(withTenantContext(ctx,tx=>tx.supportRating.deleteMany({where:{tenant_id:f.tenant}}))).rejects.toThrow();
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);

  it('suppresses small cohorts and separates response duration from the four scores',async()=>{
    const {f,call,server}=await setup(1,undefined,0,4);
    try{
      const summary=`/products/${f.productId}/support-ratings`;
      await withTenantContext(context(f.tenant),tx=>tx.product.update({where:{id:f.productId},data:{status:'ACTIVE'}}));
      const open=async(licenseId:string,token:string)=>'/tickets/'+(await call('/api/v1/crm/support-tickets',{subject:'Private subject',description:'Sensitive case',licenseId,category:'PRODUCT_TECHNICAL'},token)).data.ticketId;
      const status=(path:string,status:string)=>call('/vendor'+path,{status,reason:'Case review'},f.vendor.token,{},'PATCH');
      const vote={action:'RATE',response:3,resolution:4,knowledge:5,experience:1};
      const closed=await open(f.licenseId,f.buyer.token);
      await status(closed,'CLOSED');
      expect((await call(closed+'/rating',vote,f.buyer.token)).status).toBe(422);
      expect((await call(summary+'?before=1',undefined)).status).toBe(400);
      for(const [i,person] of [{token:f.buyer.token,licenseId:f.licenseId},...f.extra].entries()){
        const path=await open(person.licenseId,person.token);
        expect((await call('/vendor'+path+'/replies',{message:'Answer'},f.vendor.token)).status).toBe(201);
        expect((await status(path,'RESOLVED')).status).toBe(200);
        expect((await call(path+'/rating',{...vote,experience:i+1},person.token)).status).toBe(200);
        if(i<4)expect((await call(summary,undefined)).data).toEqual({summary:null});
      }
      vi.stubEnv('LICENSE_HISTORY_V1',`${f.tenant}:${f.productId}`);
      const day=new Date().toISOString().slice(0,10);
      const insights=async()=> (await call(`/vendor/reports?from=${day}&to=${day}&productId=${f.productId}`,undefined,f.vendor.token)).data.insights;
      expect((await insights()).support).toMatchObject({tickets:6,resolved:5,answered:5,averageHours:expect.any(Number)});
      const end=new Date(Date.parse(day));
      const notified_at=new Date(+end-10*86400000);
      const units=await withTenantContext(context(f.tenant),tx=>tx.licenseKey.findMany({where:{digital_product_id:f.dp}}));
      for(const [i,key] of units.entries()){
        await withTenantContext(context(f.tenant),tx=>tx.licenseSupportCycle.create({data:{id:randomUUID(),tenant_id:f.tenant,license_id:key.id,owner_id:key.assigned_to_user_id!,consent:{},mandate_id:randomUUID(),cycle:1,accepted_at:notified_at,notified_at,coverage_end:end,due_at:new Date(+end-86400000),state:i===0?'REVIEW':i===1?'CANCELLED':'EXPIRED'}}));
        if(i===3)expect((await insights()).cohorts).toEqual([]);
      }
      expect((await insights()).cohorts).toEqual([{month:day.slice(0,7),units:5,buyers:5,deadlines:5,cancelled:1,lapsed:3,unresolved:1,renewed:0}]);
      expect((await call(summary,undefined)).data).toEqual({summary:{count:5,response:3,resolution:4,knowledge:5,experience:3,meanSeconds:expect.any(Number)}});
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('keeps the edit deadline fixed and denies new votes after payment reversal',async()=>{
    const {f,call,server}=await setup(1);
    try{
      const ctx=context(f.tenant);
      const resolve=async()=>{
        const {ticketId:id}=(await call('/api/v1/crm/support-tickets',{subject:'Setup',description:'Help with configuration',licenseId:f.licenseId,category:'PRODUCT_TECHNICAL'},f.buyer.token)).data;
        for(const status of ['IN_PROGRESS','RESOLVED'])expect((await call('/vendor/tickets/'+id,{status,reason:'Follow-up'},f.vendor.token,{},'PATCH')).status).toBe(200);
        return id;
      };
      const old=await resolve(),fresh=await resolve();
      const scores={response:1,resolution:1,knowledge:1,experience:1};
      const body={action:'RATE',...scores,experience:4};
      await withTenantContext(ctx,tx=>tx.supportRating.create({data:{...scores,tenant_id:f.tenant,ticket_id:old,customer_id:f.buyer.id,seller_id:f.vendor.id,digital_product_id:f.dp,created_at:new Date(Date.now()-49*3600000)}}));
      expect((await call('/tickets/'+old,undefined,f.buyer.token)).data.feedback).toMatchObject({editable:false,responseSeconds:null});
      expect((await call('/tickets/'+old+'/rating',body,f.buyer.token,{'if-match':'"1"'})).error.code).toBe('EDIT_EXPIRED');
      await expect(withTenantContext(ctx,tx=>tx.supportRating.updateMany({where:{ticket_id:old},data:{experience:4,revision:2}}))).rejects.toThrow();
      await withTenantContext(ctx,tx=>tx.order.update({where:{id:f.orderId},data:{status:'REFUNDED'}}));
      expect((await call('/tickets/'+fresh+'/rating',body,f.buyer.token)).status).toBe(422);
      expect((await call('/tickets/'+fresh,undefined,f.buyer.token)).data.feedback).toBeNull();
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('limits a dispute hold to one unit and requires a separate reviewer to release it',async()=>{
    const {f,server,call,verify,device,base}=await setup(2,3,0,0,2);
    const ctx=context(f.tenant);
    try{
      const live=await device(1);
      await live.activate();
      await device(2);
      const request={licenseId:f.licenseId,versionId:f.baseVersion};
      const grant=(await call('/downloads',request,f.buyer.token)).data.grant;
      const dispute=await withTenantContext(ctx,tx=>tx.dispute.create({data:{tenant_id:f.tenant,order_id:f.orderId,opened_by:f.vendor.id,reason:'Private dispute evidence'}}));
      expect((await verify()).data.use.allowed).toBe(true);
      const root=`/admin/licenses/${f.licenseId}`;
      const info=async()=> (await call(root+'/payments',undefined,f.admin.token,{'x-case-reason':'Case review'})).data;
      const before=await info();
      expect(before.items[0]).toMatchObject({disputeId:dispute.id,holdState:'NONE',verified:true});
      const put=(action:string,revision:number,actor=f.admin,key=randomUUID(),disputeId=dispute.id)=>call(root+'/actions',{action,reason:'Case review',disputeId},actor.token,{'if-match':`"${revision}"`,'idempotency-key':key});
      const hold='DISPUTE_HOLD',release='DISPUTE_RELEASE';
      vi.stubEnv('LICENSE_DISPUTE_TENANTS',`${f.tenant},bad`);
      expect((await put(hold,before.revision)).error.code).toBe('DISPUTE_WRITES_PAUSED');
      vi.stubEnv('LICENSE_DISPUTE_TENANTS',String(f.tenant));
      expect((await put(hold,before.revision,f.reviewer)).status).toBe(403);
      expect((await put(hold,before.revision,f.vendor)).status).toBe(403);
      expect((await put(hold,before.revision,f.admin,randomUUID(),dispute.id+99999)).status).toBe(404);
      const keys=[randomUUID(),randomUUID()];
      const race=await Promise.all(keys.map(k=>put(hold,before.revision,f.admin,k)));
      expect(race.map(r=>r.status).sort()).toEqual([200,412]);
      const token=keys[race.findIndex(r=>r.status===200)];
      vi.stubEnv('LICENSE_DISPUTE_TENANTS','');
      expect((await put(hold,before.revision,f.admin,token)).status).toBe(200);
      const held=await info();
      expect(held).toMatchObject({validPayment:true,disputeWrites:false,items:[{holdState:'HELD',heldByMe:true,verified:true}]});
      const disputed=await call('/admin/licenses?status=DISPUTED',undefined,f.admin.token,{'x-case-reason':'Dispute queue'});
      expect(disputed.data.items).toMatchObject([{licenseId:f.licenseId,standing:'ON_HOLD'}]);
      expect((await call(`/vendor/licenses/${f.licenseId}/actions`,{action:hold,reason:'Vendor hold',disputeId:dispute.id},f.vendor.token,{'if-match':'"1"'})).status).toBe(400);
      const history=(await call(base+'/activations',undefined,f.buyer.token)).data;
      expect(history).toMatchObject({paymentHold:false,disputeHold:true,decision:{status:'SUSPENDED',support:{allowed:false},use:{allowed:false}}});
      expect(JSON.stringify(history)).not.toMatch(/Private dispute evidence|disputeId|Case review/);
      const siblings=(await call('/me/licenses',undefined,f.buyer.token)).data.items;
      expect(siblings.filter((k:{status:string})=>k.status==='SUSPENDED')).toHaveLength(1);
      expect((await live.check()()).data.use.allowed).toBe(false);
      expect((await call('/downloads',request,f.buyer.token)).error.code).toBe('LICENSE_BLOCKED');
      expect((await call(`/me/products/${f.productId}/guides?licenseId=${f.licenseId}`,undefined,f.buyer.token)).status).toBe(404);
      const date=new Date().toISOString().slice(0,10);
      const report=(await call(`/vendor/reports?from=${date}&to=${date}`,undefined,f.vendor.token)).data;
      expect(report.balances).toMatchObject({units:2,usable:1,holds:0,disputeHolds:1});
      vi.stubEnv('LICENSE_DISPUTE_TENANTS',String(f.tenant));
      expect((await put(release,held.revision,f.secondAdmin)).status).toBe(409);
      await withTenantContext(ctx,tx=>tx.dispute.update({where:{id:dispute.id},data:{status:'RESOLVED',resolved_by:f.admin.id}}));
      expect((await verify()).data.use.allowed).toBe(false);
      expect((await put(release,held.revision)).error.code).toBe('SECOND_REVIEW_REQUIRED');
      const released=await put(release,held.revision,f.secondAdmin);
      expect(released.data).toMatchObject({status:'ACTIVE',activation:{used:1},use:{allowed:true}});
      expect((await put(release,released.data.revision,f.secondAdmin)).status).toBe(409);
      expect((await call('/downloads/consume',{grant},f.buyer.token)).status).toBe(410);
      expect((await call(base+'/downloads',undefined,f.buyer.token)).data.quota.consumed).toBe(0);
      expect((await live.check()()).data.use.allowed).toBe(true);
      await withTenantContext(ctx,async tx=>{
        expect(await tx.licenseActivation.count({where:{license_id:f.unit,opened_at:null}})).toBe(0);
        expect(await tx.licenseChange.count({where:{license_id:f.unit,dispute_id:dispute.id}})).toBe(2);
        expect(await tx.licenseNotice.count({where:{license_id:f.unit,kind:{in:[hold,release]}}})).toBe(4);
      });
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);

  it.each(['refund','suspension'])('releases a dispute without undoing a separate %s',async block=>{
    const {f,server,call,verify}=await setup(1);
    const ctx=context(f.tenant);
    try{
      vi.stubEnv('LICENSE_DISPUTE_TENANTS',String(f.tenant));
      const dispute=await withTenantContext(ctx,tx=>tx.dispute.create({data:{tenant_id:f.tenant,order_id:f.orderId,opened_by:f.buyer.id,reason:'Case'}}));
      const path=`/admin/licenses/${f.licenseId}/actions`;
      const apply=(action:string,revision:number,actor=f.admin)=>call(path,{action,reason:'Investigate case',...(action.startsWith('DISPUTE')?{disputeId:dispute.id}:{})},actor.token,{'if-match':`"${revision}"`});
      expect((await apply('DISPUTE_HOLD',1)).status).toBe(200);
      if(block==='suspension')expect((await apply('SUSPEND',2)).status).toBe(200);
      else await withTenantContext(ctx,tx=>tx.order.update({where:{id:f.orderId},data:{status:'REFUNDED'}}));
      await withTenantContext(ctx,tx=>tx.dispute.update({where:{id:dispute.id},data:{status:'CLOSED'}}));
      expect((await apply('DISPUTE_RELEASE',block==='refund'?2:3,f.secondAdmin)).data.use.allowed).toBe(false);
      expect((await verify()).data.status).toBe('SUSPENDED');
      const detail=(await call(`/admin/licenses/${f.licenseId}/activations`,undefined,f.admin.token,{'x-case-reason':'Review outcome'})).data;
      expect(detail).toMatchObject({disputeHold:false,validPayment:block!=='refund',suspendedBy:block==='refund'?null:'ADMIN'});
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('reconciles a real whole escrow refund once per unit without refunding again',async()=>{
    const {f,verify,server,device,call}=await setup(2,undefined,0,0,2);
    const ctx=context(f.tenant);
    try{
      const live=await device(1);
      expect((await live.activate()).status).toBe(201);
      await device(2);
      vi.stubEnv('LICENSE_DISPUTE_TENANTS',String(f.tenant));
      const dispute=await withTenantContext(ctx,tx=>tx.dispute.create({data:{tenant_id:f.tenant,order_id:f.orderId,opened_by:f.buyer.id,reason:'Request return'}}));
      const decide=async(action:string,actor=f.admin)=>call(`/admin/licenses/${f.licenseId}/actions`,{action,disputeId:dispute.id,reason:'Finance return'},actor.token,{'if-match':`"${(await verify()).data.revision}"`});
      expect((await decide('DISPUTE_HOLD')).status).toBe(200);
      const {requestRefund,approveRefund}=await import('../src/services/refund.service.js');
      await withFreshCommerceContext(ctx,async tx=>{
        await tx.escrowLedger.create({data:{tenant_id:f.tenant,order_id:f.orderId,amount_held:98}});
        const refund=await requestRefund(f.buyer.id,f.orderId,'Return software');
        await approveRefund(refund.id,f.admin.id);
      });
      expect((await verify()).data.use.allowed).toBe(false);
      vi.stubEnv('LICENSE_REFUND_TENANTS',`${f.tenant},bad`);
      expect(await reconcileRefunds(f.tenant)).toBe(0);
      vi.stubEnv('LICENSE_REFUND_TENANTS',String(f.tenant));
      const counts=await Promise.all([reconcileRefunds(f.tenant),reconcileRefunds(f.tenant)]);
      expect(counts[0]+counts[1]).toBe(2);
      expect(await reconcileRefunds(f.tenant)).toBe(0);
      await withTenantContext(ctx,tx=>tx.dispute.update({where:{id:dispute.id},data:{status:'CLOSED'}}));
      expect((await decide('DISPUTE_RELEASE',f.secondAdmin)).data.status).toBe('REVOKED');
      expect((await verify()).data.status).toBe('REVOKED');
      await withTenantContext(ctx,async tx=>{
        const scope={tenant_id:f.tenant,kind:'ORDER_REFUND'};
        expect(await tx.licenseChange.count({where:scope})).toBe(2);
        expect(await tx.licenseNotice.count({where:scope})).toBe(4);
        expect(await tx.licenseActivation.count({where:{license_id:f.unit,closed_at:null}})).toBe(0);
        expect((await tx.licenseActivation.findUniqueOrThrow({where:{id:live.id}})).close_reason).toBe('ORDER_REFUND');
        expect(await tx.walletLedger.count({where:{related_entity_id:f.orderId,category:'REFUND'}})).toBe(1);
        expect(Number((await tx.wallet.findUniqueOrThrow({where:{user_id:f.buyer.id}})).balance)).toBe(98);
        await tx.order.update({where:{id:f.orderId},data:{status:'PAID'}});
      });
      expect((await verify()).data.use.allowed).toBe(false);
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);

  it.each([false,true])('keeps a partial credit on hold until staff allocate it to exactly one purchased unit (mixed: %s)',async(mixed)=>{
    const {f,call,server}=await setup(1,undefined,0,0,2,false,1,undefined,mixed);
    const ctx=context(f.tenant);
    try{
      vi.stubEnv('LICENSE_HISTORY_V1',`${f.tenant}:${f.productId}`);
      const day=new Date().toISOString().slice(0,10);
      const insights=async()=> (await call(`/vendor/reports?from=${day}&to=${day}&productId=${f.productId}`,undefined,f.vendor.token)).data.insights;
      await (await import('../src/services/licenseReport.service.js')).captureDaily();
      expect(await insights()).toMatchObject({daily:[{units:2,holders:1,active:null,reporting:null,adopted:null}],unallocated:mixed?1:0,sales:mixed?[]:[{orders:1,gross:'98.00'}]});
      const {keys,creditId}=await withTenantContext(ctx,async tx=>{
        const wallet=await tx.wallet.findUniqueOrThrow({where:{user_id:f.buyer.id}});
        const credit=await tx.walletLedger.create({data:{tenant_id:f.tenant,wallet_id:wallet.id,type:'CREDIT',category:'REFUND',amount:49,balance_before:0,balance_after:49,
          related_entity:'order',related_entity_id:f.orderId,status:'COMPLETED'}});
        return {creditId:credit.id,keys:await tx.licenseKey.findMany({where:{assigned_to_user_id:f.buyer.id},orderBy:{unit_ordinal:'asc'}})};
      });
      const list=async()=> (await call('/me/licenses',undefined,f.buyer.token)).data.items;
      expect(await list()).toMatchObject([{status:'SUSPENDED'},{status:'SUSPENDED'}]);
      const path=(i:number)=>`/admin/licenses/${keys[i].public_id}/payments`;
      const info=async(i:number)=>(await call(path(i),undefined,f.admin.token,{'x-case-reason':'Refund investigation'})).data.refund;
      const {orderItemId}=await info(0);
      const body=(i:number)=>({creditId,orderItemId,unit:i+1,reason:'Confirmed matching unit'});
      const headers={'if-match':'"1"'};
      expect((await call(path(0),body(0),f.admin.token,headers)).error.code).toBe('REFUND_WRITES_PAUSED');
      vi.stubEnv('LICENSE_REFUND_TENANTS',String(f.tenant));
      expect((await info(1))).toMatchObject({enabled:true,state:'PARTIAL_REFUND',unit:2,credits:[{id:creditId,currency:'NGN',amount:'49.00'}]});
      expect((await call(path(0),body(0),f.vendor.token,headers)).status).toBe(403);
      expect((await call(path(0),body(0),f.reviewer.token,headers)).status).toBe(403);
      expect((await call(path(0),body(1),f.admin.token,headers)).status).toBe(409);
      expect((await call(path(0),{...body(0),orderItemId:orderItemId+1},f.admin.token,headers)).status).toBe(409);
      expect((await call(path(0),body(0),f.admin.token,{'if-match':'"2"'})).status).toBe(412);
      const tokens=[randomUUID(),randomUUID()];
      const submit=(i:number)=>call(path(i),body(i),f.admin.token,{...headers,'idempotency-key':tokens[i]});
      const race=await Promise.all([submit(0),submit(1)]);
      expect(race.map(r=>r.status).sort()).toEqual([200,409]);
      const index=race.findIndex(r=>r.status===200);
      vi.stubEnv('LICENSE_REFUND_TENANTS','');
      expect((await submit(index)).status).toBe(200);
      expect((await info(index)).state).toBe('UNIT_REFUND');
      expect(await insights()).toMatchObject({unallocated:1,sales:[],reconciliation:[]});
      expect((await info(1-index)).state).toBeNull();
      expect(await list()).toEqual(expect.arrayContaining([
        expect.objectContaining({licenseId:keys[index].public_id,status:'REVOKED'}),
        expect.objectContaining({licenseId:keys[1-index].public_id,status:'PENDING_ACTIVATION'})]));
      expect((await call('/me/licenses/'+keys[1-index].public_id+'/activations',undefined,f.buyer.token)).data.decision.use.allowed).toBe(true);
      await withTenantContext(ctx,async tx=>{
        expect(await tx.licenseChange.count({where:{refund_credit_id:creditId}})).toBe(1);
        if (mixed) {
          if (enterpriseSource) await writeFile(`${process.env.HOME}/basket`, String(f.tenant), { mode: 0o600, flag: 'wx' });
          const order = await tx.order.findUniqueOrThrow({ where: { id: f.orderId }, include: { items: true } });
          expect(order.total_amount.toFixed(2)).toBe('118.00');
          expect(order.items).toHaveLength(2);
          const other = order.items.find(item => item.product_id !== f.productId)!;
          expect(other).toMatchObject({ product_name: 'Printed guide', quantity: 1, license_revision_id: null });
          expect(other.total_price.toFixed(2)).toBe('20.00');
          const ledger = await tx.walletLedger.findMany({ where: { tenant_id: f.tenant, related_entity: 'order', related_entity_id: f.orderId } });
          expect(ledger.map(row => `${row.type}:${row.amount.toFixed(2)}`).sort()).toEqual(['CREDIT:49.00','DEBIT:118.00']);
        }
        expect((await tx.order.findUniqueOrThrow({where:{id:f.orderId}})).status).toBe('PAID');
      });
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);

  it('cancels only the paid order in scope and retains an independent staff suspension',async()=>{
    const {f,server,verify,call}=await setup(1,undefined,0,1);
    const ctx=context(f.tenant);
    try{
      const path=`/admin/licenses/${f.licenseId}/actions`;
      expect((await call(path,{action:'SUSPEND',reason:'Independent policy hold'},f.admin.token,{'if-match':'"1"'})).status).toBe(200);
      await withTenantContext(ctx,tx=>tx.order.update({where:{id:f.orderId},data:{status:'CANCELLED',cancelled_at:new Date()}}));
      vi.stubEnv('LICENSE_REFUND_TENANTS',String(f.tenant+1));
      expect(await reconcileRefunds(f.tenant)).toBe(0);
      vi.stubEnv('LICENSE_REFUND_TENANTS',String(f.tenant));
      expect(await reconcileRefunds(f.tenant)).toBe(1);
      expect((await verify()).data).toMatchObject({status:'REVOKED',revision:3});
      expect((await call(path,{action:'REINSTATE',reason:'Remove policy hold'},f.admin.token,{'if-match':'"3"'})).status).toBe(422);
      expect((await call(`/me/licenses/${f.extra[0].licenseId}/activations`,undefined,f.extra[0].token)).data.decision.use.allowed).toBe(true);
      await withTenantContext(ctx,async tx=>{
        expect((await tx.licenseKey.findUniqueOrThrow({where:{id:f.unit}})).suspended_by).toBe('ADMIN');
        expect(await tx.licenseChange.count({where:{license_id:f.unit,kind:'ORDER_CANCELLED'}})).toBe(1);
        expect(await tx.walletLedger.count({where:{tenant_id:f.tenant,category:'REFUND'}})).toBe(0);
      });
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);

  it('does not infer full reimbursement from terminal status or a partial escrow credit',async()=>{
    const {f,server,verify}=await setup(1);
    const ctx=context(f.tenant);
    try{
      vi.stubEnv('LICENSE_REFUND_TENANTS',String(f.tenant));
      await withTenantContext(ctx,async tx=>{
        await tx.order.update({where:{id:f.orderId},data:{status:'REFUNDED'}});
        const wallet=await tx.wallet.findUniqueOrThrow({where:{user_id:f.buyer.id}});
        await tx.walletLedger.create({data:{tenant_id:f.tenant,wallet_id:wallet.id,type:'CREDIT',category:'REFUND',amount:24,balance_before:0,balance_after:24,related_entity:'order',related_entity_id:f.orderId,status:'COMPLETED'}});
      });
      expect(await reconcileRefunds(f.tenant)).toBe(0);
      expect((await verify()).data.status).toBe('SUSPENDED');
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('opens CRM cases on SUPPORT alone, retains accepted threads and extends only that clock', async () => {
    const { f, call, server, verify } = await setup(1);
    try {
      const crm = '/api/v1/crm/support-tickets';
      const text = { subject: 'Theme setup', description: 'How do I customize my template?' };
      const body = { ...text, licenseId: f.licenseId, category: 'PRODUCT_TECHNICAL' };
      await withTenantContext(context(f.tenant),tx => tx.licenseRight.updateMany({ where: { license_id: f.unit, kind: 'USE' },
        data: { mode: 'FINITE', starts_at: new Date(0), ends_at: new Date(1000) } }));
      expect((await call(crm,body,f.other.token)).status).toBe(404);
      const headers = { 'idempotency-key': randomUUID() };
      const opened = await call(crm,body,f.buyer.token,headers);
      expect(opened.status).toBe(201);
      const id = opened.data.ticketId;
      expect((await call(crm,body,f.buyer.token,headers)).data.ticketId).toBe(id);
      const path = `/tickets/${id}`;
      expect((await call(`/vendor${path}`,undefined,f.outsider.token)).status).toBe(404);
      expect((await call(path,undefined,f.other.token)).status).toBe(404);
      expect((await call(path,undefined,f.buyer.token)).data.orderId).toBe(f.orderId);
      expect((await call(`/vendor/tickets?productId=${f.productId}`,undefined,f.vendor.token)).data.items).toHaveLength(1);
      expect((await call(`/vendor/tickets?productId=${f.productId+1}`,undefined,f.vendor.token)).data.items).toHaveLength(0);
      expect((await call('/vendor/products',undefined,f.vendor.token)).data.counts.tickets).toBe(1);
      const deadline = new Date(1000);
      await withTenantContext(context(f.tenant),tx => tx.licenseRight.updateMany({ where: { license_id: f.unit, kind: 'SUPPORT' },
        data: { starts_at: new Date(0), ends_at: deadline } }));
      expect((await call(crm,body,f.buyer.token)).error.code).toBe('SUPPORT_INACTIVE');
      expect((await call(crm,text,f.buyer.token)).status).toBe(201);
      expect((await call('/vendor/tickets',undefined,f.vendor.token)).data.items).toHaveLength(1);
      expect((await call(`/vendor${path}/replies`,{ message: 'Open the settings panel.' },f.vendor.token)).status).toBe(201);
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1kAAAAASUVORK5CYII=', 'base64');
      const mime = { 'content-type': 'image/png' };
      expect((await call(`${path}/attachments`,png,f.other.token,mime)).status).toBe(404);
      expect((await call(`${path}/attachments`,Buffer.from('invalid'),f.buyer.token,mime)).status).toBe(415);
      const attachment = (await call(`${path}/attachments`,png,f.buyer.token,mime)).data.attachmentId;
      const download = `/vendor${path}/attachments/${attachment}/access`;
      expect((await call(download,{},f.vendor.token)).status).toBe(404);
      const reply = { message: 'Thanks!', attachmentIds: [attachment] };
      expect((await call(`/vendor${path}/replies`,reply,f.vendor.token)).status).toBe(404);
      expect((await call(`${path}/replies`,reply,f.buyer.token)).status).toBe(201);
      expect((await call(download,{},f.outsider.token)).status).toBe(404);
      expect((await call(download,{},f.vendor.token)).data).toEqual(png);
      const read = await call(path,undefined,f.buyer.token);
      expect(read.data.replies.map((r: {author: string}) => r.author)).toEqual(['VENDOR','CUSTOMER']);
      const status = (value: string) => call(`/vendor${path}`, { status: value, reason: 'Follow-up' },f.vendor.token,{},'PATCH');
      expect((await status('RESOLVED')).status).toBe(200);
      expect((await status('IN_PROGRESS')).error.code).toBe('SUPPORT_INACTIVE');
      const before = (await verify()).data;
      const extend = `/vendor/licenses/${f.licenseId}/extensions`;
      const input = { term: { mode: 'FINITE', count: 12, unit: 'MONTH' }, reason: 'Complimentary extension' };
      const grant = { 'if-match': `"${before.revision}"`, 'idempotency-key': randomUUID() };
      expect((await call(extend,input,f.outsider.token,grant)).status).toBe(404);
      const after = (await call(extend,input,f.vendor.token,grant)).data;
      expect(after.support.allowed).toBe(true);
      expect(after.support.daysRemaining).toBeGreaterThanOrEqual(365);
      expect(after.use).toEqual(before.use);
      expect(after.updates).toEqual(before.updates);
      expect((await call(extend,input,f.vendor.token,grant)).data.support.endsAt).toBe(after.support.endsAt);
      expect((await call(extend,input,f.vendor.token,{ 'if-match': grant['if-match'] })).status).toBe(412);
      expect((await status('IN_PROGRESS')).status).toBe(200);
      expect((await call(crm,body,f.buyer.token)).status).toBe(201);
    } finally { server.close(); vi.unstubAllEnvs(); }
  },45000);

  it('publishes private immutable releases, signs compatible updates, withholds expired manifests', async () => {
    const { f, call, server, base, device } = await setup(1);
    const signer = generateKeyPairSync('ed25519');
    vi.stubEnv('LICENSE_MANIFEST_KEY_V1',signer.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'));
    try {
      const client = await device(1);
      await client.activate();
      const bytes = Buffer.from('Windels release integration fixture');
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      const prepare = `/vendor/products/${f.productId}/versions`;
      const metadata = { version: '1.2.0', minimumVersion: '1.0.0', changelog: 'Improve setup', kind: 'FEATURE',
        sha256, size: bytes.length, contentType: 'application/octet-stream' };
      expect((await call(prepare,metadata,f.outsider.token)).status).toBe(404);
      const draft = (await call(prepare,metadata,f.vendor.token)).data;
      const publish = `/vendor/versions/${draft.versionId}/publish`;
      expect((await call(publish,{},f.vendor.token)).error.code).toBe('SCAN_REQUIRED');
      const upload = (path: string,buffer: Buffer) => call(path,buffer,f.vendor.token,{ 'content-type': 'application/octet-stream' },'PUT');
      expect((await upload(draft.uploadPath,Buffer.alloc(bytes.length))).status).toBe(422);
      expect((await upload(draft.uploadPath,bytes)).status).toBe(200);
      expect((await call(publish,{},f.vendor.token)).data.sequence).toBe(1);
      expect((await upload(draft.uploadPath,bytes)).status).toBe(409);
      expect((await call(prepare,metadata,f.vendor.token)).status).toBe(409);
      const compatibility={rules:[{kind:'PHP',min:'8.2',before:'9',status:'TESTED'}],memoryMiB:512};
      const second = (await call(prepare,{ ...metadata,compatibility,version: '1.10.0', kind: 'SECURITY' },f.vendor.token)).data;
      await upload(second.uploadPath,bytes);
      expect((await call(`/vendor/versions/${second.versionId}/publish`,{},f.vendor.token)).data.sequence).toBe(2);
      expect((await call(`${base}/versions`,undefined,f.other.token)).status).toBe(404);
      const history = (await call(`${base}/versions`,undefined,f.buyer.token)).data;
      expect(history.items.map((r: {version: string}) => r.version)).toEqual(['1.10.0','1.2.0']);
      expect((await client.updates('1.2.0')).data.manifest).toBeUndefined();
      const updateRight = (end: number) => withTenantContext(context(f.tenant),tx => tx.licenseRight.updateMany({
        where: { license_id: f.unit, kind: 'UPDATE' }, data: { mode: 'FINITE', starts_at: new Date(0), ends_at: new Date(end) } }));
      const newer={licenseId:f.licenseId,versionId:second.versionId};
      expect((await call('/downloads',newer,f.buyer.token)).error.code).toBe('UPDATE_INACTIVE');
      await updateRight(Date.now()+60000);
      const ticket=(await call('/downloads',newer,f.buyer.token)).data;
      const firstTicket=(await call('/downloads',{...newer,versionId:draft.versionId},f.buyer.token)).data;
      expect((await call('/downloads/consume',{grant:firstTicket.grant},f.buyer.token)).data).toEqual(bytes);
      expect((await client.updates('0.9.9')).data.compatible).toBe(false);
      const authorized = (await client.updates('1.2.0')).data;
      expect(authorized.available).toBe(true);
      expect(verifySignature(null,Buffer.from(authorized.manifest),signer.publicKey,Buffer.from(authorized.signature,'base64'))).toBe(true);
      expect(JSON.parse(authorized.manifest)).toMatchObject({ version: '1.10.0', productId: f.productId, sha256,compatibilitySha256:termsDigest(compatibility) });
      expect(authorized.latest.compatibility).toEqual(compatibility);
      const signedRow=await withTenantContext(context(f.tenant),tx=>tx.productVersion.findUniqueOrThrow({where:{id:second.versionId}}));
      expect(()=>versions.verifyRelease({...signedRow,compatibility:{...compatibility,memoryMiB:256}},f.productId)).toThrow();
      await expect(withTenantContext(context(f.tenant),tx=>tx.productVersion.update({where:{id:second.versionId},data:{compatibility:{rules:[]}}}))).rejects.toThrow();
      await updateRight(1000);
      expect((await call('/downloads/consume',{grant:ticket.grant},f.buyer.token)).error.code).toBe('UPDATE_INACTIVE');
      await updateRight(Date.now()+60000);
      const pending=(await call('/downloads',newer,f.buyer.token)).data;
      await updateRight(1000);
      const denied = (await client.updates('1.2.0')).data;
      expect(denied.eligible).toBe(false);
      expect(denied.manifest).toBeUndefined();
      expect((await client.check()()).data.use.allowed).toBe(true);
      const releases = (await call(prepare,undefined,f.vendor.token)).data;
      expect(releases.items).toHaveLength(2);
      expect(JSON.stringify(releases)).not.toMatch(/storage|manifest|private/);
      expect((await call(prepare,undefined,f.outsider.token)).status).toBe(404);
      const withdraw = `/vendor/versions/${second.versionId}/withdraw`;
      expect((await call(withdraw,{ reason: 'Replace package' },f.outsider.token)).status).toBe(404);
      expect((await call(withdraw,{ reason: 'Replace package' },f.vendor.token)).status).toBe(200);
      await updateRight(Date.now()+60000);
      expect((await call('/downloads/consume',{grant:pending.grant},f.buyer.token)).status).toBe(404);
      await withTenantContext(context(f.tenant),tx=>tx.licenseNotice.create({data:{tenant_id:f.tenant,audience:'BUYER',license_id:f.unit,version_id:draft.versionId,kind:'RELEASE',event_key:randomUUID()}}));
      await dispatchLicenseNotices(f.tenant);
      const announcements=await withTenantContext(context(f.tenant),tx=>tx.notification.findMany({where:{user_id:f.buyer.id,title:{contains:'published'}}}));
      expect(announcements.map(n=>n.title)).toEqual(['Software update 1.2.0 published']);
      const withdrawn = (await call(`${base}/versions`,undefined,f.buyer.token)).data;
      expect(withdrawn.latest.version).toBe('1.2.0');
      expect(withdrawn.items[0].withdrawn).toBe(true);
    } finally { server.close(); vi.unstubAllEnvs(); }
  },45000);
  it('preserves the exact purchased version after seller deactivation without extending update access', async () => {
    const { f, call, server } = await setup(1, 1);
    const ctx = context(f.tenant);
    try {
      const newerBytes = Buffer.from('Seller replacement release');
      const sha256 = createHash('sha256').update(newerBytes).digest('hex');
      const draft = (await call(`/vendor/products/${f.productId}/versions`, {
        version: '2.0.0', kind: 'BUGFIX', changelog: 'Follow-up', sha256,
        size: newerBytes.length, contentType: 'application/octet-stream',
      }, f.vendor.token)).data;
      expect((await call(draft.uploadPath, newerBytes, f.vendor.token,
        { 'content-type': 'application/octet-stream' }, 'PUT')).status).toBe(200);
      expect((await call(`/vendor/versions/${draft.versionId}/publish`, {}, f.vendor.token)).status).toBe(200);

      await withTenantContext(ctx, (tx) => tx.user.update({
        where: { id: f.vendor.id }, data: { account_status: 'DEACTIVATED', auth_token_version: { increment: 1 } },
      }));

      const original = await call('/downloads', {
        licenseId: f.licenseId, versionId: f.baseVersion,
      }, f.buyer.token);
      expect(original.status).toBe(200);
      expect(original.data.version).toBe('1.0.0');
      expect((await call('/downloads/consume', { grant: original.data.grant }, f.buyer.token)).data.toString())
        .toBe('Private base release');
      expect((await call('/downloads', {
        licenseId: f.licenseId, versionId: draft.versionId,
      }, f.buyer.token)).error.code).toBe('UPDATE_INACTIVE');
    } finally { server.close(); vi.unstubAllEnvs(); }
  }, 45000);

  it('audits the exact scoped aggregate export and rechecks grants, ownership and permission',async()=>{
    const {f,server,call}=await setup(1);
    const ctx=context(f.tenant);
    const today=new Date().toISOString().slice(0,10);
    const range=`from=${today}&to=${today}`;
    const path=`/reports?${range}&productId=${f.productId}`;
    const download=(token=f.vendor.token)=>call('/vendor'+path+'&format=json',undefined,token);
    const grant=`${f.tenant}:${f.productId}`;
    const permission={resource:'licensing',action:'export_report',role_id:(await withTenantContext(ctx,tx=>tx.role.findUniqueOrThrow({where:{name:'VENDOR'}}))).id};
    const prior=await withTenantContext(ctx,tx=>tx.permission.findFirst({where:permission}));
    const revoke=()=>withTenantContext(ctx,tx=>tx.permission.deleteMany({where:permission}));
    try{
      await revoke();
      vi.stubEnv('LICENSE_HISTORY_V1',grant);
      vi.stubEnv('LICENSE_REPORT_EXPORT_V1',grant);
      expect((await call('/vendor'+path,undefined,f.vendor.token)).data.canExport).toBe(false);
      expect((await download()).status).toBe(403);
      await withTenantContext(ctx,tx=>tx.permission.create({data:permission}));
      expect((await download(f.outsider.token)).status).toBe(404);
      expect((await call('/vendor'+path,undefined,f.vendor.token)).data.canExport).toBe(true);
      const result=await download();
      expect(result.data.filters).toMatchObject({sellerId:f.vendor.id,productId:f.productId});
      expect(result.data.data.insights.support).toBeNull();
      await revoke();
      expect((await download()).status).toBe(403);
      const staff=()=>call('/admin'+path+'&format=json',undefined,f.admin.token,{'x-case-reason':'Finance review 84'});
      expect((await call(`/admin/reports?${range}&format=json`,undefined,f.admin.token,{'x-case-reason':'Finance review 84'})).status).toBe(403);
      expect((await call('/admin'+path+'&format=json',undefined,f.admin.token)).status).toBe(400);
      const exported=await staff();
      expect(exported.data.schema).toBe('license-report.v1');
      expect(exported.raw).not.toContain('Finance review 84');
      expect(exported.raw).not.toContain(f.licenseId);
      expect(exported.raw).not.toContain(f.key);
      const events=await withTenantContext(ctx,tx=>tx.auditLog.findMany({where:{tenant_id:f.tenant,action_type:'licensing.REPORT_EXPORT'},orderBy:{id:'asc'}}));
      expect(events).toHaveLength(2);
      expect(await withTenantContext(ctx,tx=>tx.auditLog.count({where:{tenant_id:f.tenant,user_id:f.vendor.id,action_type:'licensing.REPORT_EXPORT_DENIED'}}))).toBe(2);
      expect(events[1]).toMatchObject({user_id:f.admin.id,metadata:{reason:'Finance review 84',exportId:exported.data.exportId,bytes:Buffer.byteLength(exported.raw),sha256:createHash('sha256').update(exported.raw).digest('hex')}});
      vi.stubEnv('LICENSE_REPORT_EXPORT_V1','');
      expect((await staff()).status).toBe(403);
      vi.stubEnv('LICENSE_REPORT_EXPORT_V1',grant);
      vi.stubEnv('LICENSE_HISTORY_V1','');
      expect((await staff()).status).toBe(403);
      vi.stubEnv('LICENSE_HISTORY_V1',grant);
      expect((await staff()).status).toBe(200);
      expect((await staff()).status).toBe(429);
    }finally{
      server.close();vi.unstubAllEnvs();await revoke();
      if(prior)await withTenantContext(ctx,tx=>tx.permission.create({data:prior}));
    }
  });
  it('requires one matching settlement, transfer and seller ledger debit without multiplying sales',async()=>{
    const {f,server,call}=await setup(1,undefined,0,0,2);
    const ctx=context(f.tenant),tenant_id=f.tenant,vendor_id=f.vendor.id;
    const today=new Date().toISOString().slice(0,10);
    const read=async()=>{
      const {data}=await call(`/vendor/reports?from=${today}&to=${today}&productId=${f.productId}`,undefined,f.vendor.token);
      expect(data.insights.sales).toMatchObject([{orders:1,gross:'98.00'}]);
      return data.insights.reconciliation[0];
    };
    try{
      vi.stubEnv('LICENSE_HISTORY_V1',`${tenant_id}:${f.productId}`);
      expect(await read()).toMatchObject({missing:1,matched:0});
      const create=()=>withTenantContext(ctx,tx=>tx.vendorSettlement.create({data:{tenant_id,vendor_id,settlement_ref:randomUUID(),order_id:f.orderId,vendor_category:'DIGITAL',gross_amount:98,wmpc_fee:8,net_amount:90}}));
      const {id}=await create();
      expect(await read()).toMatchObject({pending:1,missing:0});
      const transfer_ref=randomUUID();
      await withTenantContext(ctx,async tx=>{
        await tx.vendorSettlement.update({where:{id},data:{status:'COMPLETED',paid_at:new Date()}});
        await tx.bankTransferInstruction.create({data:{tenant_id,vendor_id,settlement_id:id,transfer_ref,idempotency_key:randomUUID(),provider:'TEST',amount:90,status:'COMPLETED',completed_at:new Date()}});
      });
      expect(await read()).toMatchObject({review:1,matched:0});
      await withTenantContext(ctx,async tx=>{
        const wallet=await tx.wallet.create({data:{tenant_id,user_id:vendor_id}});
        await tx.walletLedger.create({data:{tenant_id,wallet_id:wallet.id,type:'DEBIT',category:'MERCHANT_SETTLEMENT',amount:90,balance_before:90,balance_after:0,related_entity:'vendor_settlement',related_entity_id:id,reference:`PAY-${transfer_ref}`}});
      });
      expect(await read()).toEqual({currency:'NGN',orders:1,matched:1,matchedPayout:'90.00',refunded:0,missing:0,pending:0,review:0});
      await withTenantContext(ctx,tx=>tx.bankTransferInstruction.update({where:{transfer_ref},data:{status:'REVERSED'}}));
      expect(await read()).toMatchObject({review:1,matchedPayout:'0'});
      await withTenantContext(ctx,tx=>tx.bankTransferInstruction.update({where:{transfer_ref},data:{status:'COMPLETED'}}));
      await withTenantContext(ctx,tx=>tx.vendorSettlement.update({where:{id},data:{wmpc_fee:7}}));
      expect(await read()).toMatchObject({review:1,matchedPayout:'0'});
      await withTenantContext(ctx,tx=>tx.vendorSettlement.update({where:{id},data:{wmpc_fee:8}}));
      await create();
      expect(await read()).toMatchObject({orders:1,review:1,matched:0});
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('counts self-reported stable versions only after five distinct holders report',async()=>{
    const {f,call,server,device}=await setup(1,3,0,4);
    try{
      vi.stubEnv('LICENSE_HISTORY_V1',`${f.tenant}:${f.productId}`);
      const owners=[{...f.buyer,key:f.key,licenseId:f.licenseId},...f.extra];
      for(const [i,person] of owners.entries()){
        const client=await device(i+2,undefined,person,person.key,person.licenseId,i===0?'0.9.9':'1.0.0');
        expect((await client.activate()).status).toBe(201);
      }
      expect(await (await import('../src/services/licenseReport.service.js')).captureDaily()).toBe(1);
      const today=new Date().toISOString().slice(0,10);
      const {data}=await call(`/vendor/reports?from=${today}&to=${today}&productId=${f.productId}`,undefined,f.vendor.token);
      expect(data.activity.downloads).toBe(0);
      expect(data.insights.daily[0]).toMatchObject({active:5,reporting:5,release:'1.0.0',adopted:4});
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('daily observations serialize capture, scope history and distinguish live balances from past adoption',async()=>{
    const {f,call,server,device}=await setup(2,3,0,4);
    try{
      const today=new Date().toISOString().slice(0,10);
      const params=`from=${today}&to=${today}&productId=${f.productId}`;
      const read=async()=> (await call('/vendor/reports?'+params,undefined,f.vendor.token)).data;
      expect((await read()).insights).toBeNull();
      vi.stubEnv('LICENSE_HISTORY_V1',`${f.tenant}:${f.productId}`);
      const live=await device(2);await live.activate();
      const another=await device(3);await another.activate();
      const {captureDaily}=await import('../src/services/licenseReport.service.js');
      expect((await Promise.all([captureDaily(),captureDaily()])).sort()).toEqual([0,1]);
      const result=await read();
      expect(result.insights.daily).toHaveLength(1);
      expect(result.insights.daily[0]).toMatchObject({day:today,units:5,holders:5,usable:5,active:1,reporting:0,release:'1.0.0',adopted:null});
      expect(result.insights.support).toBeNull();
      expect(result.insights.sales).toEqual([{currency:'NGN',kind:'BASE',orders:5,gross:'245.00',refunded:'0',net:'245.00'}]);
      await live.release();await another.release();
      expect(await captureDaily()).toBe(0);
      const after=await read();expect(after.balances.installations).toBe(0);expect(after.insights.daily).toEqual(result.insights.daily);
      expect((await call('/vendor/reports?'+params,undefined,f.outsider.token)).status).toBe(404);
      expect((await call('/admin/reports?'+params,undefined,f.admin.token,{'x-case-reason':'Review totals'})).data.insights).toEqual(after.insights);
      expect(await withFreshTenantContext(context(f.tenant+1),tx=>tx.licenseDailyObservation.count({where:{product_id:f.productId}}))).toBe(0);
      await expect(withFreshTenantContext(context(f.tenant),tx=>tx.licenseDailyObservation.deleteMany({where:{product_id:f.productId}}))).rejects.toThrow();
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('activity review excludes staging, preserves appeals and never changes access or shares evidence with sellers',async()=>{
    const {f,server,call,base,device,verify}=await setup(2);
    try{
      const staff=`/admin/licenses/${f.licenseId}`,h={'x-case-reason':'Activity check'};
      const inspect=async(who=f.admin)=>(await call(staff+'/activations',undefined,who.token,h)).data.activityReview;
      const mine=async()=>(await call(base+'/activations',undefined,f.buyer.token)).data.activityReview;
      const post=(body:unknown,n:number,who=f.admin,key=randomUUID())=>call((who===f.buyer?base:staff)+'/activity-review',body,who.token,{'if-match':`"${n}"`,'idempotency-key':key});
      expect(await inspect()).toBeUndefined();
      vi.stubEnv('LICENSE_ACTIVITY_REVIEW_V1',`${f.tenant}:${f.productId}`);
      const staging=await device(1);await staging.activate();await staging.release();
      const one=await device(2);await one.activate();await one.release();
      const two=await device(3);await two.activate();await two.release();
      expect((await inspect()).preview.snapshot).toMatchObject({opens:2,distinct:2,active:0,resets:0,signals:[]});
      const three=await device(4);await three.activate();const four=await device(5);await four.activate();
      const preview=(await inspect()).preview;
      expect(preview.snapshot).toMatchObject({opens:4,active:2,distinct:4,signals:['CONCURRENT_CHANGE']});
      expect(JSON.stringify(preview.snapshot)).not.toMatch(/example.org|target|installationId|publicKey/i);
      expect(await mine()).toBeUndefined();
      expect(await inspect(f.reviewer)).toBeUndefined();
      const body={action:'ESCALATE',reason:'UNEXPLAINED',digest:preview.digest};
      expect((await post(body,1,f.reviewer)).status).toBe(403);
      await three.release();
      expect((await post(body,1)).status).toBe(409);
      const five=await device(6);await five.activate();
      const before=(await verify()).data;
      body.digest=(await inspect()).preview.digest;
      const key=randomUUID();
      const saved=await post(body,1,f.admin,key);
      expect(saved.status,JSON.stringify(saved.error)).toBe(200);
      expect((await post(body,1,f.admin,key)).data).toEqual(saved.data);
      expect((await post(body,1)).status).toBe(409);
      const owner=await mine();expect(owner.actions).toEqual(['APPEAL']);
      expect(JSON.stringify(owner)).not.toMatch(/actorId|digest|example.org/i);
      expect((await call(`/vendor/licenses/${f.licenseId}/activations`,undefined,f.vendor.token)).data.activityReview).toBeUndefined();
      const appeal={action:'APPEAL',reason:'MIGRATION'};
      expect((await call(base+'/activity-review',appeal,f.other.token,{'if-match':'"2"'})).status).toBe(404);
      expect((await post(appeal,2,f.buyer)).status).toBe(200);
      const queue=async()=> (await call('/admin/licenses?pendingActivity=1',undefined,f.secondAdmin.token,h)).data.items;
      expect(await queue()).toHaveLength(1);
      expect((await inspect()).actions).toEqual([]);
      const overturn={action:'OVERTURN',reason:'EXPECTED_USE'};
      expect((await post(overturn,3)).status).toBe(409);
      const race=await Promise.all([post(overturn,3,f.secondAdmin),post({action:'UPHOLD',reason:'REVIEWED'},3,f.secondAdmin)]);
      expect(race.map(r=>r.status).sort()).toEqual([200,409]);
      expect(await queue()).toHaveLength(0);
      const final=await inspect();expect(final.items).toHaveLength(3);
      expect(final.items[0].snapshot).toEqual(owner.items[0].snapshot);
      expect(final.preview.snapshot.signals).toEqual([]);
      expect((await verify()).data).toMatchObject({revision:before.revision,status:before.status,activation:before.activation});
      expect(await withFreshTenantContext(context(f.tenant+1),tx=>tx.licenseActivityReview.count({where:{license_id:f.unit}}))).toBe(0);
      await expect(withFreshTenantContext(context(f.tenant),tx=>tx.licenseActivityReview.deleteMany({where:{license_id:f.unit}}))).rejects.toThrow();
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('activity review verifies reset facts and lets reviewers dismiss legitimate migration without notifying the owner',async()=>{
    const {f,server,call,base,device}=await setup(1);
    try{
      vi.stubEnv('LICENSE_ACTIVITY_REVIEW_V1',`${f.tenant}:${f.productId}`);
      const staff=`/admin/licenses/${f.licenseId}`;
      const inspect=async()=> (await call(staff+'/activations',undefined,f.admin.token,{'x-case-reason':'Inspect resets'})).data;
      const first=await device(2);await first.activate();
      expect((await call(`/activations/${first.id}/deactivate`,{reason:'ADMIN_RESET'},f.buyer.token)).status).toBe(200);
      expect((await inspect()).activityReview.preview.snapshot.resets).toBe(0);
      for(const i of [3,4]){
        const d=await device(i);await d.activate();const {decision}=await inspect();
        expect((await call(`${staff}/activations/${d.id}/reset`,{reason:'Migration support'},f.admin.token,{'if-match':`"${decision.revision}"`})).status).toBe(200);
      }
      const {preview}= (await inspect()).activityReview;
      expect(preview.snapshot).toMatchObject({resets:2,signals:['RESETS']});
      const dismiss={action:'DISMISS',reason:'MIGRATION',digest:preview.digest};
      expect((await call(staff+'/activity-review',dismiss,f.admin.token,{'if-match':'"1"'})).status).toBe(200);
      expect((await inspect()).activityReview.actions).toEqual([]);
      expect((await call(base+'/activations',undefined,f.buyer.token)).data.activityReview).toBeUndefined();
      expect(await withTenantContext(context(f.tenant),tx=>tx.notification.count({where:{user_id:f.buyer.id,title:'License activity review'}}))).toBe(0);
      vi.stubEnv('LICENSE_ACTIVITY_REVIEW_V1','');expect((await inspect()).activityReview).toBeUndefined();
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('usage review pins checkout terms and separates findings, independent appeals and corrections from rights',async()=>{
    const {f,call,server,base,verify}=await setup(1);
    try{
      const owner=async()=> (await call(base+'/activations',undefined,f.buyer.token)).data.compliance;
      const admin=`/admin/licenses/${f.licenseId}`;
      const staff=async(who=f.admin)=> (await call(admin+'/activations',undefined,who.token,{'x-case-reason':'Case usage'})).data.compliance;
      const post=(body:unknown,n:number,actor=f.buyer,key=randomUUID())=>call((actor===f.buyer?base:admin)+'/compliance',body,actor.token,{'if-match':`"${n}"`,'idempotency-key':key});
      const adjudicate=(action:string,n:number,actor=f.admin)=>post({action,reason:'Internal case 51'},n,actor);
      expect(await owner()).toBeUndefined();
      vi.stubEnv('LICENSE_USAGE_REVIEW_V1',`${f.tenant}:${f.productId}`);
      const data=await owner(),original=(await verify()).data;
      expect(data.policy).toMatchObject({planRevision:1,terms:'Licensed',originalLimit:1});
      const declare={action:'DECLARE',usage:{installations:2,environments:['DEVELOPMENT']},licenseRevision:data.licenseRevision,acceptedDigest:data.policy.acceptedDigest,confirm:true};
      expect((await post({...declare,acceptedDigest:'0'.repeat(64)},1)).status).toBe(409);
      expect((await call(base+'/compliance',declare,f.other.token,{'if-match':'"1"'})).status).toBe(404);
      const key=randomUUID();
      const saved=await post(declare,1,f.buyer,key);
      expect(saved.status,JSON.stringify(saved.error)).toBe(200);
      expect((await post(declare,1,f.buyer,key)).data).toEqual(saved.data);
      expect((await owner()).items).toHaveLength(1);
      const pending=async(who=f.admin)=>call('/admin/licenses?pendingUsage=1',undefined,who.token,{'x-case-reason':'Review declarations'});
      expect((await pending(f.reviewer)).status).toBe(404);
      expect((await pending()).data.items.map((r:{licenseId:string})=>r.licenseId)).toEqual([f.licenseId]);
      expect((await call(`/vendor/licenses/${f.licenseId}/activations`,undefined,f.vendor.token)).data.compliance).toBeUndefined();
      expect(await staff(f.reviewer)).toBeUndefined();
      expect((await adjudicate('FINDING',2,f.reviewer)).status).toBe(403);
      expect((await adjudicate('CLEAR',2)).status).toBe(409);
      // Publishing a more permissive policy must not rewrite the purchase or declaration.
      const revision=`/vendor/plans/${f.planId}/revisions`;
      const draft={name:'New plan',type:'MULTI_SITE',offer:'BASE',price:{currency:'NGN',amount:'49.00'},activation:{required:true,limit:5,unlimited:false,environments:['DEVELOPMENT']},use:{mode:'PERPETUAL'},support:{mode:'NONE'},updates:{mode:'NONE'},terms:'New policy',refundPolicy:'Marketplace'};
      expect((await call(revision,draft,f.vendor.token,{'if-match':'"1"'})).status).toBe(201);
      expect((await call(revision+'/2/state',{state:'PUBLISHED',reason:'Updated plan'},f.vendor.token,{'if-match':'"2"'})).status).toBe(200);
      expect((await staff()).policy).toEqual(data.policy);
      expect((await staff()).items[0].snapshot.issues).toEqual(['LIMIT','ENVIRONMENT']);
      const race=await Promise.all([adjudicate('FINDING',2),adjudicate('FINDING',2)]);
      expect(race.map(r=>r.status).sort()).toEqual([200,409]);
      expect((await staff()).items[0].reason).toBe('Internal case 51');
      expect(JSON.stringify(await owner())).not.toMatch(/Internal case|actorId/);
      expect((await post({action:'APPEAL',grounds:'PURCHASE_RECORD'},3)).status).toBe(200);
      expect((await post(declare,4)).status).toBe(409);
      expect((await adjudicate('UPHOLD',4)).status).toBe(409);
      expect((await adjudicate('UPHOLD',4,f.secondAdmin)).status).toBe(200);
      const corrected={...declare,usage:{installations:1,environments:['PRODUCTION']}};
      expect((await post(corrected,5)).status).toBe(200);
      expect((await adjudicate('CLEAR',6)).status).toBe(200);
      expect((await owner()).status).toBe('CLEAR');
      expect((await pending()).data.items).toEqual([]);
      expect((await verify()).data).toMatchObject({revision:original.revision,activation:original.activation,use:original.use});
      const where={license_id:f.unit};
      expect(await withFreshTenantContext(context(f.tenant+1),tx=>tx.licenseComplianceEvent.count({where}))).toBe(0);
      await expect(withFreshTenantContext(context(f.tenant),tx=>tx.licenseComplianceEvent.deleteMany({where}))).rejects.toThrow();
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('usage review records a temporary exception without granting extra capacity and closes on pilot withdrawal',async()=>{
    const {f,call,server,base,verify}=await setup(1);
    try{
      vi.stubEnv('LICENSE_USAGE_REVIEW_V1',`${f.tenant}:${f.productId}`);
      const read=async()=> (await call(base+'/activations',undefined,f.buyer.token)).data.compliance;
      const current=await read();
      const body={action:'DECLARE',usage:{installations:3,environments:['PRODUCTION']},acceptedDigest:current.policy.acceptedDigest,licenseRevision:current.licenseRevision,confirm:true};
      expect((await call(base+'/compliance',body,f.buyer.token,{'if-match':'"1"'})).status).toBe(200);
      const decide=(days:number)=>call(`/admin/licenses/${f.licenseId}/compliance`,{action:'EXCEPTION',reason:'Migration window',days},f.admin.token,{'if-match':'"2"'});
      expect((await decide(31)).status).toBe(400);
      expect((await decide(7)).status).toBe(200);
      const next=await read();expect(next.status).toBe('EXCEPTION');
      const [event]=next.items;
      expect(Date.parse(event.expiresAt)-Date.parse(event.createdAt)).toBe(7*86400000);
      expect((await verify()).data.activation.limit).toBe(1);
      vi.stubEnv('LICENSE_USAGE_REVIEW_V1','');
      expect(await read()).toBeUndefined();
      expect((await call(base+'/compliance',body,f.buyer.token,{'if-match':'"3"'})).status).toBe(404);
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('isolates enterprise branding, serializes review, publication and rollback without changing rights',async()=>{
    const {f,call,server,verify}=await setup(1,2);
    try{
      const path=`/vendor/products/${f.productId}/branding`,queue='/admin/branding';
      const buyer=`/me/products/${f.productId}/guides?licenseId=${f.licenseId}`;
      const ctx=context(f.tenant);
      await withTenantContext(ctx,tx=>tx.product.update({where:{id:f.productId},data:{status:'ACTIVE'}}));
      const grant={tenant:f.tenant,seller:f.vendor.id,product:f.productId,host:'docs.example.org'};
      const enable=()=>vi.stubEnv('LICENSE_ENTERPRISE_BRANDS_V1',JSON.stringify([grant]));
      const read=async()=> (await call(buyer,undefined,f.buyer.token)).data.brand;
      const catalog=async()=> (await call(path,undefined,f.vendor.token)).data;
      const write=(body:unknown,key=randomUUID())=>call(path,body,f.vendor.token,{'idempotency-key':key});
      const logo=(await (await import('sharp')).default({create:{width:12,height:12,channels:3,background:'#123456'}}).png().toBuffer()).toString('base64');
      const content={logo,name:'Stone Studio',color:'#123456',docsUrl:'https://docs.example.org/setup',helpUrl:'https://docs.example.org/help',labels:[{locale:'en',docs:'Install',help:'Get help'}]};
      const submit={action:'SUBMIT',content};
      const original=(await verify()).data;
      expect((await write(submit)).status).toBe(404);
      enable();
      expect((await call(path,submit,f.outsider.token)).status).toBe(404);
      expect((await call(path,submit,f.buyer.token)).status).toBe(403);
      // Keep the HTTP lifecycle within the seller write budget.
      const brand=await import('../src/services/licenseBrand.service.js');
      for(const patch of [{docsUrl:'https://docs.example.org.evil.test/help'},{logo:'iVBORw0KGgoAAAAA'}]){
        const body=brand.input.parse({...submit,content:{...content,...patch}});
        await expect(withFreshTenantContext(ctx,tx=>brand.manage(tx,{scope:'VENDOR',actor:f.vendor.id,tenant:f.tenant},f.productId,body,randomUUID()))).rejects.toMatchObject({code:'BRAND_INVALID'});
      }
      const key=randomUUID();
      const saved=await write(submit,key);
      expect(saved.status,JSON.stringify(saved.error)).toBe(200);
      expect((await write(submit,key)).data).toEqual(saved.data);
      expect(await read()).toBeNull();
      const history=await catalog();
      expect(history.items).toHaveLength(1);
      const first=history.items[0];
      expect(first.content.logo).not.toBe(logo);
      const change=(action:string,r:typeof first,live?:typeof first)=>({action,id:r.id,version:r.version,liveId:live?.id??null,liveVersion:live?.version??null});
      expect((await write(change('PUBLISH',first))).status).toBe(409);
      const h={'x-case-reason':'Branding review'};
      expect((await call(queue,undefined,f.reviewer.token,h)).status).toBe(403);
      expect((await call(queue,undefined,f.admin.token,h)).data.items[0].content).toEqual(first.content);
      const approve=(id:number)=>call(queue+'/'+id,{action:'APPROVE',reason:'Reviewed labels and destinations'},f.admin.token,{'if-match':'"1"'});
      expect((await Promise.all([approve(first.id),approve(first.id)])).map(x=>x.status).sort()).toEqual([200,409]);
      expect(await read()).toBeNull();
      expect((await write(change('PUBLISH',(await catalog()).items[0]))).status).toBe(200);
      expect(await read()).toEqual(first.content);
      const live=(await catalog()).live;
      expect((await write({...submit,content:{...content,name:'Cedar Press'}})).status).toBe(200);
      expect((await approve((await catalog()).items[0].id)).status).toBe(200);
      const second=(await catalog()).items[0];
      expect((await write(change('PUBLISH',second,live))).status).toBe(200);
      expect((await read()).name).toBe('Cedar Press');
      const current=await catalog();
      expect((await write(change('ROLLBACK',current.items[1],current.live))).status).toBe(200);
      expect((await write(change('RESET',live,live))).status).toBe(409);
      expect(await read()).toEqual(first.content);
      vi.stubEnv('LICENSE_ENTERPRISE_BRANDS_V1',JSON.stringify([{...grant,tenant:f.tenant+1}]));
      expect(await read()).toBeNull();
      enable();
      expect(await withFreshTenantContext(context(f.tenant+1),tx=>tx.licenseBrandRevision.findFirst({where:{id:first.id}}))).toBeNull();
      await expect(withFreshTenantContext(ctx,tx=>tx.licenseBrandRevision.update({where:{id:first.id},data:{content:{}}}))).rejects.toThrow(/Invalid branding/);
      const back=(await catalog()).live;
      expect((await write(change('RESET',back,back))).status).toBe(200);
      expect(await read()).toBeNull();
      expect((await verify()).data).toMatchObject({revision:original.revision,support:original.support,use:original.use});
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('protects draft and buyer guides and keeps instructions independent of support',async()=>{
    const {f,call,server}=await setup(1,2);
    const ctx=context(f.tenant);
    try{
      const suffix=`/products/${f.productId}/guides`,seller='/vendor'+suffix,buyer='/me'+suffix+'?licenseId='+f.licenseId;
      await withTenantContext(ctx,async tx=>{
        await tx.product.update({where:{id:f.productId},data:{status:'ACTIVE'}});
        await tx.licenseRight.updateMany({where:{license_id:f.unit,kind:'SUPPORT'},data:{mode:'FINITE',starts_at:new Date(0),ends_at:new Date(1000)}});
      });
      const list=async()=> (await call(seller,undefined,f.vendor.token)).data.items;
      const draft={action:'DRAFT',locale:'en-ng',audience:'BUYER',fromVersion:'1.0.0',beforeVersion:'1.10.0',content:{kind:'INSTALLATION',title:'Setup',body:'Buyer installation steps'}};
      const write=(body:unknown,key=randomUUID())=>call(seller,body,f.vendor.token,{'idempotency-key':key});
      expect((await call(seller,draft,f.outsider.token)).status).toBe(404);
      expect((await call(seller,draft,f.buyer.token)).status).toBe(403);
      const idempotency=randomUUID();
      expect((await write(draft,idempotency)).status).toBe(200);
      expect((await write(draft,idempotency)).status).toBe(200);
      const rows=await list();expect(rows).toHaveLength(1);
      const id=rows[0].id;
      expect((await call(buyer,undefined,f.buyer.token)).data.items).toEqual([]);
      expect((await call(suffix,undefined)).data.items).toEqual([]);
      expect((await write({action:'PUBLISH',id})).status).toBe(200);
      expect((await call(buyer,undefined,f.buyer.token)).data.items).toMatchObject([{locale:'en-NG',content:draft.content}]);
      expect((await call(buyer+'&edition=latest',undefined,f.buyer.token)).status).toBe(404);
      expect((await call('/me'+suffix,undefined,f.buyer.token)).status).toBe(404);
      expect((await call(buyer,undefined,f.other.token)).status).toBe(404);
      expect((await call(buyer,undefined,f.buyer.token,{'x-tenant-id':String(f.tenant+1)})).status).not.toBe(200);
      expect((await call(suffix,undefined)).data.items).toEqual([]);
      expect((await call(suffix+'?audience=BUYER',undefined)).status).toBe(400);
      const revise={...draft,previousId:id,audience:'PUBLIC',content:{kind:'CONFIGURATION',title:'Setup',body:'Public configuration'}};
      const race=await Promise.all([write(revise),write(revise)]);
      expect(race.map(r=>r.status).sort()).toEqual([200,409]);
      expect((await call(buyer,undefined,f.buyer.token)).data.items[0].content).toEqual(draft.content);
      const next=(await list())[0];
      expect((await write({action:'PUBLISH',id:next.id})).status).toBe(200);
      expect((await call(suffix,undefined)).data.items).toMatchObject([{revision:2,content:revise.content}]);
      await expect(withTenantContext(ctx,tx=>tx.productGuideRevision.update({where:{id},data:{content:{body:'edit'}}}))).rejects.toThrow();
      expect((await write({action:'RETIRE',id:next.id})).status).toBe(200);
      expect((await call(suffix,undefined)).data.items).toEqual([]);
      await withTenantContext(ctx,tx=>tx.order.update({where:{id:f.orderId},data:{status:'REFUNDED'}}));
      expect((await call(buyer,undefined,f.buyer.token)).status).toBe(404);
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('checks legacy access and serves the historical edition after retirement without charging a download',async()=>{
    const {f,call,server}=await setup(1);
    const ctx=context(f.tenant);
    try{
      const dp=await withTenantContext(ctx,async tx=>{
        const product=await tx.product.create({data:{tenant_id:f.tenant,vendor_id:f.vendor.id,product_type:'DIGITAL',slug:randomUUID(),name:'Legacy',price:49,status:'ACTIVE'}});
        return tx.digitalProduct.create({data:{tenant_id:f.tenant,product_id:product.id,file_url:'private',version:'1.10'}});
      });
      const path=`/products/${dp.product_id}/guides`,seller='/vendor'+path,buyer='/me'+path;
      const draft={action:'DRAFT',audience:'BUYER',locale:'fr',content:{kind:'VIDEO',title:'Installation',body:'Transcription',videoUrl:'https://vimeo.com/123456789',captionsConfirmed:true}};
      const publish=async(body:unknown)=>{
        expect((await call(seller,body,f.vendor.token)).status).toBe(200);
        const id=(await call(seller,undefined,f.vendor.token)).data.items[0].id;
        expect((await call(seller,{action:'PUBLISH',id},f.vendor.token)).status).toBe(200);return id;
      };
      const id=await publish(draft);
      await publish({...draft,audience:'PUBLIC',beforeVersion:'1.10.0'});
      expect((await call(path,undefined)).data.items).toEqual([]);
      expect((await call(buyer,undefined,f.buyer.token)).status).toBe(404);
      const access=await withTenantContext(ctx,tx=>tx.digitalAccess.create({data:{tenant_id:f.tenant,digital_product_id:dp.id,user_id:f.buyer.id}}));
      expect((await call(buyer,undefined,f.buyer.token)).data.items).toMatchObject([{content:draft.content}]);
      expect((await call(seller,{action:'RETIRE',id},f.vendor.token)).status).toBe(200);
      expect((await call(buyer,undefined,f.buyer.token)).data.items).toEqual([]);
      const archived=buyer+'?edition=original';
      expect((await call(archived,undefined,f.buyer.token)).data.items).toMatchObject([{id}]);
      const revoked=await withTenantContext(ctx,tx=>tx.digitalAccess.update({where:{id:access.id},data:{revoked:true}}));
      expect(revoked.downloads_used).toBe(0);
      expect((await call(archived,undefined,f.buyer.token)).status).toBe(404);
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('prices two fixed packages independently, rejects stale selections and replays retired purchases',async()=>{
    const {f,call,server}=await setup(1);
    const ctx=context(f.tenant);
    try{
      const {createOrder,payOrderWithWallet}=await import('../src/services/order.service.js');
      vi.stubEnv('LICENSE_PACKAGE_ALLOWLIST',`${f.tenant}:${f.productId}`);
      await withTenantContext(ctx,async tx=>{
        await tx.product.update({where:{id:f.productId},data:{status:'ACTIVE'}});
        await tx.wallet.update({where:{user_id:f.buyer.id},data:{balance:1000}});
      });
      const publish=async(name:string,amount:string,limit:number)=>{
        const plan=(await call(`/vendor/products/${f.productId}/plans`,{name,type:'LIFETIME',offer:'BASE',price:{currency:'NGN',amount},
          activation:{required:true,limit,unlimited:false,environments:['PRODUCTION']},
          use:{mode:'PERPETUAL'},support:{mode:'NONE'},updates:{mode:'PERPETUAL'},terms:'Test',refundPolicy:'Policy'},f.vendor.token)).data;
        const path=`/vendor/plans/${plan.planId}/revisions/1/state`;
        expect(await call(path,{state:'PUBLISHED',reason:'Publish package'},f.vendor.token,{'if-match':'"1"'})).toMatchObject({status:200});
        return path;
      };
      await publish('Basic','49.00',1);
      const pro=await publish('Professional','79.50',5);
      const catalog=(await call(`/products/${f.productId}/plans`,undefined)).data;
      expect(catalog.packages).toBe(true);
      expect(catalog.items).toHaveLength(2);
      const items=catalog.items.map((o:{licenseRevisionId:number;termsDigest:string;terms:{price:{amount:string}}},i:number)=>({
        productId:f.productId,licenseRevisionId:o.licenseRevisionId,licenseAcceptance:'PERSONAL_V1' as const,acceptedTermsDigest:o.termsDigest,quantity:i+1,unitPrice:Number(o.terms.price.amount),productName:'Untrusted'}));
      const input={items,customerId:f.buyer.id,vendorId:f.vendor.id,paymentMethod:'WALLET',idempotencyKey:randomUUID()};
      const buy = (changes: Partial<Parameters<typeof createOrder>[0]> = {}) =>
        withFreshCommerceContext(ctx, () => createOrder({ ...input, ...changes }));
      for(const changes of [{currency:'USD'},{items:[items[0],items[0]]},{items:[{...items[1],unitPrice:49}]},{items:[{...items[1],acceptedTermsDigest:items[0].acceptedTermsDigest}]}]){
        await expect(buy(changes)).rejects.toMatchObject({code:'REQUOTE_REQUIRED'});
      }
      const noConsent = [items[0], { ...items[1], licenseAcceptance: undefined }];
      await expect(buy({ items: noConsent })).rejects.toMatchObject({ code: 'REQUOTE_REQUIRED' });
      expect(await withTenantContext(ctx, tx => tx.licenseLine.count({ where: { tenant_id: f.tenant } }))).toBe(1);
      const order=await buy();
      await expect(buy({ items: noConsent })).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_CONFLICT' });
      expect(Number(order.subtotal)).toBe(208);
      await expect(buy({currency:'USD'})).rejects.toMatchObject({code:'IDEMPOTENCY_KEY_CONFLICT'});
      await expect(buy({items:[items[0],{...items[1],unitPrice:49}]})).rejects.toMatchObject({code:'IDEMPOTENCY_KEY_CONFLICT'});
      expect(order.items.map(i=>Number(i.total_price)).sort((a,b)=>a-b)).toEqual([49,159]);
      await withFreshCommerceContext(ctx,()=>payOrderWithWallet({...input,orderId:order.id,amount:Number(order.total_amount)}));
      await withTenantContext(ctx,async tx=>{
        const lines=await tx.licenseLine.findMany({where:{order_id:order.id}});
        expect(lines).toHaveLength(2);
        for(const line of lines){
          expect(line.acceptance_v1).toMatch(/^[a-f0-9]{64}$/);
          expect(order.items.find(i=>i.id===line.order_item_id)?.license_revision_id).toBe(line.revision_id);
          expect(await tx.licenseKey.count({where:{base_line_id:line.id}})).toBe(line.units);
        }
      });
      // A listing edit after cart selection must not leave an unavailable floor advertised.
      const setPrice=(price:number)=>withTenantContext(ctx,tx=>tx.product.update({where:{id:f.productId},data:{price}}));
      await setPrice(39);
      expect((await call(`/products/${f.productId}/plans`,undefined)).data.items).toEqual([]);
      await expect(buy({idempotencyKey:randomUUID()})).rejects.toMatchObject({code:'REQUOTE_REQUIRED'});
      await setPrice(49);
      expect((await call(pro,{state:'RETIRED',reason:'Price change'},f.vendor.token,{'if-match':'"1"'})).status).toBe(200);
      await expect(buy({idempotencyKey:randomUUID()})).rejects.toMatchObject({code:'REQUOTE_REQUIRED'});
      vi.stubEnv('LICENSE_PACKAGE_ALLOWLIST','');
      expect((await buy()).id).toBe(order.id);
      vi.stubEnv('LICENSE_REFUND_TENANTS',String(f.tenant));
      const targets=await withTenantContext(ctx,async tx=>{
        const wallet=await tx.wallet.findUniqueOrThrow({where:{user_id:f.buyer.id}});
        const credit=await tx.walletLedger.create({data:{tenant_id:f.tenant,wallet_id:wallet.id,type:'CREDIT',category:'REFUND',amount:79.50,
          balance_before:wallet.balance,balance_after:wallet.balance.plus(79.50),related_entity:'order',related_entity_id:order.id,status:'COMPLETED'}});
        const lines=await tx.licenseLine.findMany({where:{order_id:order.id},orderBy:{units:'asc'}});
        const targets=[];
        for(const line of lines){
          const key=await tx.licenseKey.findFirstOrThrow({where:{base_line_id:line.id,unit_ordinal:line.units}});
          targets.push({path:`/admin/licenses/${key.public_id}/payments`,body:{orderItemId:line.order_item_id,unit:line.units,creditId:credit.id,reason:'Package refund'}});
        }
        return targets;
      });
      const allocate=(i:number)=>call(targets[i].path,targets[i].body,f.admin.token,{'if-match':'"1"'});
      expect((await allocate(0)).status).toBe(409);
      expect(await allocate(1)).toMatchObject({status:200});
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('pins compatibility to the stable purchase, rejects stale checkout and preserves original replay',async()=>{
    const {f,call,server,base}=await setup(1,3);
    const ctx=context(f.tenant);
    try{
      const planPath=`/vendor/products/${f.productId}/plans`;
      const terms={name:'Studio',type:'LIFETIME',offer:'BASE',price:{currency:'NGN',amount:'49.00'},
        activation:{required:true,limit:5,unlimited:false,environments:['PRODUCTION']},
        use:{mode:'PERPETUAL'},support:{mode:'NONE'},updates:{mode:'PERPETUAL'},terms:'Test',refundPolicy:'Policy'};
      await withTenantContext(ctx,tx=>tx.product.update({where:{id:f.productId},data:{status:'ACTIVE'}}));
      const plan=(await call(planPath,terms,f.vendor.token)).data;
      expect((await call(`/vendor/plans/${plan.planId}/revisions/1/state`,{state:'PUBLISHED',reason:'Test plan'},f.vendor.token,{'if-match':'"1"'})).status).toBe(200);
      const catalog=async()=> (await call(`/products/${f.productId}/plans`,undefined)).data;
      const old=(await catalog()).items[0];
      const compatibility={rules:[{kind:'WORDPRESS',min:'6.5',status:'TESTED'}],storageMiB:90};
      const path=`/vendor/products/${f.productId}/versions`;
      const metadata={version:'1.2.0',compatibility,kind:'FEATURE',changelog:'Upgrade',sha256:packageDigest,size:packageBytes.length,contentType:'application/octet-stream'};
      expect((await call(path,{...metadata,compatibility:{rules:[]}},f.vendor.token)).status).toBe(400);
      const draft=(await call(path,metadata,f.vendor.token)).data;
      expect((await catalog()).stable.compatibility).toBeNull();
      expect((await call(draft.uploadPath,packageBytes,f.vendor.token,{'content-type':'application/octet-stream'},'PUT')).status).toBe(200);
      expect((await call(`/vendor/versions/${draft.versionId}/publish`,{},f.vendor.token)).status).toBe(200);
      const current=await catalog();
      expect(current.stable).toEqual({version:'1.2.0',compatibility});
      expect((await call(path,undefined,f.vendor.token)).data.stable.compatibility).toEqual(compatibility);
      expect((await call('/me/licenses?view=updates',undefined,f.buyer.token)).data.items[0].release.compatibility).toEqual(compatibility);
      expect((await call(base+'/versions',undefined,f.buyer.token)).data.items.map((r:{compatibility:unknown})=>r.compatibility)).toEqual([compatibility,null]);
      const selection={productId:f.productId,licenseRevisionId:plan.licenseRevisionId,licenseAcceptance:'PERSONAL_V1' as const,acceptedTermsDigest:current.items[0].termsDigest,quantity:1};
      expect(selection.acceptedTermsDigest).not.toBe(old.termsDigest);
      const order=await withTenantContext(ctx,async tx=>{
        const o=await tx.order.create({data:{tenant_id:f.tenant,vendor_id:f.vendor.id,customer_id:f.buyer.id,order_number:randomUUID(),subtotal:49,total_amount:49,payment_method:'WALLET',
          items:{create:{tenant_id:f.tenant,product_id:f.productId,quantity:1,unit_price:49,total_price:49,product_name:'Studio'}}},include:{items:true}});
        await expect(bindLicenseLines(tx,o,[{...selection,acceptedTermsDigest:old.termsDigest}])).rejects.toMatchObject({code:'REQUOTE_REQUIRED'});
        await bindLicenseLines(tx,o,[selection]);return o;
      });
      expect((await call(`/vendor/versions/${draft.versionId}/withdraw`,{reason:'Revert release'},f.vendor.token)).status).toBe(200);
      expect((await catalog()).stable.compatibility).toBeNull();
      await withTenantContext(ctx,tx=>checkLicenseReplay(tx,order,[selection]));
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('isolates Update Center metadata, excludes future, beta and withdrawn versions, and never grants access', async () => {
    const { f, call, server } = await setup(1, 2);
    try {
      const index = '/me/licenses?view=';
      const list = async (filter: string) => (await call(index + filter, undefined, f.buyer.token)).data.items;
      expect((await call(index+'updates',undefined)).status).toBe(401);
      expect((await call(index+'draft',undefined,f.buyer.token)).status).toBe(400);
      expect((await call('/me/licenses',undefined,f.buyer.token)).data.items[0]).not.toHaveProperty('release');
      expect(await list('updates')).toMatchObject([{licenseId:f.licenseId,release:{version:'1.0.0',purchasedVersion:'1.0.0',newer:false}}]);
      expect(await list('newer')).toEqual([]);
      const publish = (version:string,channel:'stable'|'beta',releaseAt?:string) => withTenantContext(context(f.tenant),async tx=>{
        const p={scope:'VENDOR' as const,tenant:f.tenant,actor:f.vendor.id};
        const draft=await versions.prepare(tx,p,f.productId,{version,channel,kind:'SECURITY',changelog:'Update setup',minimumVersion:'1.0.0',
          size:packageBytes.length,sha256:packageDigest,contentType:'application/octet-stream'},randomUUID());
        const scan=await storePrivateFile(packageBytes,f.tenant,draft.versionId,packageDigest,'releases');
        await versions.markUploaded(tx,p,draft.versionId,scan);
        return versions.publish(tx,p,draft.versionId,{releaseAt},randomUUID());
      });
      const release=await publish('1.10.0','stable');
      await publish('2.0.0','beta');
      await publish('3.0.0','stable',new Date(Date.now()+86400000).toISOString());
      const rows=await list(`security&orderId=${f.orderId}&q=Licensed`);
      expect(rows).toMatchObject([{release:{version:'1.10.0',kind:'SECURITY',newer:true,coverage:'NOT_INCLUDED',minimumVersion:'1.0.0'}}]);
      expect(JSON.stringify(rows)).not.toMatch(/manifest|signature|sha256|storage|grant|WIND-/i);
      expect(await list('newer')).toEqual(rows);
      expect(await list('updates&q=nomatch')).toEqual([]);
      expect((await call(index+'updates',undefined,f.other.token)).data.items).toEqual([]);
      expect((await call(index+'updates&cursor='+f.licenseId,undefined,f.other.token)).status).toBe(404);
      expect((await call(index+'updates',undefined,f.buyer.token,{'x-tenant-id':String(f.tenant+1)})).status).not.toBe(200);
      const request={licenseId:f.licenseId,versionId:release.versionId};
      expect((await call('/downloads',request,f.buyer.token)).error.code).toBe('UPDATE_INACTIVE');
      await withTenantContext(context(f.tenant),tx=>tx.order.update({where:{id:f.orderId},data:{status:'REFUNDED'}}));
      expect((await list('updates'))[0].status).toBe('SUSPENDED');
      expect((await call('/downloads',request,f.buyer.token)).error.code).toBe('LICENSE_BLOCKED');
      await withTenantContext(context(f.tenant),tx=>versions.withdraw(tx,{scope:'VENDOR',tenant:f.tenant,actor:f.vendor.id},release.versionId,'Withdraw release',randomUUID()));
      expect(await list('security')).toEqual([]);
      expect((await list('updates'))[0].release.version).toBe('1.0.0');
    } finally { server.close(); vi.unstubAllEnvs(); }
  },45000);
  it('admits four distinct grants, rejects a duplicate before storage and releases capacity after failed reads',async()=>{
    const {f,call,server,base}=await setup(1,1);
    let unblock!:()=>void;
    const barrier=new Promise<void>(resolve=>{unblock=resolve;});
    const storage=vi.spyOn(privateStorage,'readPrivateFile').mockImplementation(async()=>{
      await barrier;
      throw Error('simulated failure');
    });
    try{
      const grants=[];
      for(let i=0;i<5;i++){
        grants.push((await call('/downloads',{licenseId:f.licenseId,versionId:f.baseVersion},f.buyer.token)).data.grant);
      }
      const consume=(grant:string)=>call('/downloads/consume',{grant},f.buyer.token);
      const pending=Promise.all(grants.slice(0,4).map(consume));
      await vi.waitFor(()=>expect(storage).toHaveBeenCalledTimes(4),{timeout:5000});
      expect(await consume(grants[0])).toMatchObject({status:409,error:{code:'GRANT_IN_PROGRESS'}});
      expect(await consume(grants[4])).toMatchObject({status:503,error:{code:'DELIVERY_BUSY'}});
      expect(storage).toHaveBeenCalledTimes(4);
      unblock();
      expect((await pending).map(r=>r.error.code)).toEqual(Array(4).fill('FILE_UNAVAILABLE'));
      storage.mockRestore();
      expect((await call(base+'/downloads',undefined,f.buyer.token)).data.quota.consumed).toBe(0);
      expect((await consume(grants[0])).data).toEqual(packageBytes);
      expect((await call(base+'/downloads',undefined,f.buyer.token)).data.quota.consumed).toBe(1);
      expect(await monitor(f.tenant,2147483647)).toMatchObject({ok:false,productionAuthorized:false,
        blockers:expect.arrayContaining(['health','issued_product','evidence.licensing-run'])});
      expect(await monitor(f.tenant)).toMatchObject({ok:false,grantConflicts15m:1,downloadStarts15m:1,deliveryBusy15m:1,fileUnavailable15m:4});
    }finally{unblock();storage.mockRestore();server.close();vi.unstubAllEnvs();}
  });
  it('delivers a pinned base without updates, never charges failed storage or a second concurrent transfer',async()=>{
    const {f,call,server,base}=await setup(1,1);
    try{
      const body={licenseId:f.licenseId,versionId:f.baseVersion};
      const grant=(headers={})=>call('/downloads',body,f.buyer.token,headers);
      const consume=(value:string,actor=f.buyer)=>call('/downloads/consume',{grant:value},actor.token);
      expect((await call('/downloads',body,f.other.token)).status).toBe(404);
      expect((await call('/downloads',body,f.vendor.token)).status).toBe(404);
      expect((await call(`${base}/downloads`,undefined,f.other.token)).status).toBe(404);
      await withTenantContext(context(f.tenant),async tx=>{
        await tx.licenseRight.updateMany({where:{license_id:f.unit,kind:'USE'},data:{mode:'FINITE',starts_at:new Date(0),ends_at:new Date(1000)}});
        expect(await myLibrary(f.buyer.id)).toHaveLength(0);
        await expect(resolveDownload(f.buyer.id,f.dp)).rejects.toMatchObject({code:'MANAGED_LICENSE'});
      });
      const headers={'idempotency-key':randomUUID()};
      const first=(await grant(headers)).data;
      expect(first.sha256).toBe(packageDigest);
      expect((await grant(headers)).data).toEqual(first);
      expect((await consume(first.grant,f.other)).status).toBe(404);
      const file=`uploads-private/releases/${f.tenant}/${f.baseVersion}/${packageDigest}`;
      await writeFile(file,Buffer.alloc(packageBytes.length));
      expect((await consume(first.grant)).error.code).toBe('FILE_UNAVAILABLE');
      await writeFile(file,packageBytes);
      const second=(await grant()).data;
      // Simulate an abandoned ticket issued two minutes ago without weakening
      // the database's immutable history trigger or sleeping in the test.
      const stale=randomBytes(32).toString('hex');
      await withTenantContext(context(f.tenant),tx=>tx.productDownloadRecord.create({data:{
        id:randomUUID(),tenant_id:f.tenant,license_id:f.unit,customer_id:f.buyer.id,digital_product_id:f.dp,
        seller_id:f.vendor.id,version_id:f.baseVersion,grant_digest:createHash('sha256').update(stale).digest('hex'),
        created_at:new Date(Date.now()-120000),expires_at:new Date(Date.now()-61000)}}));
      expect((await consume(stale)).error.code).toBe('GRANT_EXPIRED');
      const records=()=>call(`${base}/downloads`,undefined,f.buyer.token);
      expect((await records()).data.quota.remaining).toBe(1);
      const race=await Promise.all([consume(first.grant),consume(second.grant),consume(first.grant)]);
      expect(race.filter(r=>r.status===200).map(r=>r.data)).toEqual([packageBytes]);
      const winner=race[1].status===200?second:first;
      expect((await consume(winner.grant)).error.code).toBe('GRANT_USED');
      expect((await grant()).error.code).toBe('DOWNLOAD_LIMIT');
      const history=(await records()).data;
      expect(history.quota).toMatchObject({remaining:0,limit:1,consumed:1});
      expect(history.items).toHaveLength(3);
      expect(history.items[2].status).toBe('EXPIRED');
      expect(JSON.stringify(history)).not.toContain(winner.grant);
      const row=await withTenantContext(context(f.tenant),tx=>tx.productDownloadRecord.findFirstOrThrow({where:{license_id:f.unit,consumed_at:{not:null}}}));
      expect(row.grant_digest).toBe(createHash('sha256').update(winner.grant).digest('hex'));
      await expect(withTenantContext(context(f.tenant),tx=>tx.productDownloadRecord.update({where:{id:row.id},data:{consumed_at:null}}))).rejects.toThrow();
      expect(await withTenantContext(context(f.tenant+1),tx=>tx.productDownloadRecord.count({where:{id:row.id}}))).toBe(0);
    } finally{server.close();vi.unstubAllEnvs();}
  },45000);

  it('binds installation downloads to their signing activation and rechecks deactivation and refunds',async()=>{
    const {f,server,device,call}=await setup(2,5);
    try{
      const client=await device(1),other=await device(2);
      await client.activate();await other.activate();
      const body={licenseId:f.licenseId,versionId:f.baseVersion};
      const ticket=async()=> (await client.signed('/downloads',{...body,activationId:client.id})()).data.grant;
      const access=(grant:string)=>client.signed('/downloads/consume',{grant,activationId:client.id})();
      const grant=await ticket();
      expect((await other.signed('/downloads/consume',{grant,activationId:other.id})()).status).toBe(404);
      expect((await call('/downloads/consume',{grant},f.buyer.token)).status).toBe(404);
      expect((await access(grant)).data).toEqual(packageBytes);
      const pending=await ticket();await client.release();
      expect((await access(pending)).status).toBe(401);
      const account=await call('/downloads',body,f.buyer.token);
      await withTenantContext(context(f.tenant),tx=>tx.order.update({where:{id:f.orderId},data:{status:'REFUNDED'}}));
      expect((await call('/downloads/consume',{grant:account.data.grant},f.buyer.token)).error.code).toBe('LICENSE_BLOCKED');
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);

  it('expires the delivery window separately from perpetual use',async()=>{
    const {f,base,verify,call,server}=await setup(1,2,2);
    try{
      expect((await verify()).data.use.allowed).toBe(true);
      expect((await call('/downloads',{licenseId:f.licenseId,versionId:f.baseVersion},f.buyer.token)).error.code).toBe('DELIVERY_EXPIRED');
      expect((await call(`${base}/downloads`,undefined,f.buyer.token)).data.quota.consumed).toBe(0);
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it.each(['race','expiry','refund'])('requires current owner evidence and independent purchase review without granting account access: %s',async scenario=>{
    const {f,base,server,verify,call}=await setup(1);
    const ctx=context(f.tenant);
    try{
      const reason='LIC-'+randomUUID().slice(0,8).toUpperCase();
      const path='/admin/licenses/'+f.licenseId;
      const read=async(actor=f.admin,ref=reason)=>(await call(path+'/payments',undefined,actor.token,{'x-case-reason':ref})).data.recovery;
      const write=(data:object,actor=f.admin,revision=1,key=randomUUID())=>call(path+'/actions',data,actor.token,{'if-match':`"${revision}"`,'idempotency-key':key});
      const order=await withTenantContext(ctx,async tx=>{
        await tx.user.updateMany({
          where:{id:{in:[f.buyer.id,f.other.id,f.vendor.id,f.outsider.id,f.admin.id,f.secondAdmin.id,f.reviewer.id]}},
          data:{email_verified:true},
        });
        return tx.order.findUniqueOrThrow({where:{id:f.orderId}});
      });
      const open={action:'RECOVERY_OPEN',reason,orderNumber:order.order_number,paidDate:order.paid_at!.toISOString().slice(0,10),currency:'NGN',total:'49.00',reviewed:true};
      const evidence=(buyer:number,delay:number)=>withTenantContext(ctx,tx=>tx.supportVerificationChallenge.create({data:{
        tenant_id:f.tenant,challenge_uid:randomUUID(),requested_by:f.admin.id,user_id:buyer,case_ref:reason,
        status:'VERIFIED',verified_at:new Date(Date.now()-120000),expires_at:new Date(Date.now()+delay),destination_masked:'test',code_hmac:'fixture',
      }}));
      expect((await write(open)).error.code).toBe('RECOVERY_PAUSED');
      vi.stubEnv('LICENSE_RECOVERY_TENANTS',String(f.tenant));
      expect((await write(open,f.vendor)).status).toBe(403);
      expect((await write(open,f.reviewer)).status).toBe(403);
      await evidence(f.other.id,120000);await evidence(f.buyer.id,-60000);
      expect((await write(open)).error.code).toBe('REVIEW_UNAVAILABLE');
      const verified=await evidence(f.buyer.id,120000);
      expect((await write({...open,total:'50.00'})).error.code).toBe('REVIEW_UNAVAILABLE');
      expect(await read()).toMatchObject({status:'NEW',enabled:true});
      const key=randomUUID();
      expect(await write(open,f.admin,1,key)).toMatchObject({status:200,data:{recorded:true,revision:2}});
      expect((await write(open,f.admin,1,key)).status).toBe(200);
      expect(await read()).toMatchObject({status:'PENDING',openedByMe:true});
      expect(await read(f.secondAdmin)).toMatchObject({status:'PENDING',openedByMe:false});
      expect(await read(f.admin,'LIC-OTHER123')).toMatchObject({status:'COOLDOWN'});
      const confirm={...open,action:'RECOVERY_CONFIRM'};
      expect((await write(confirm,f.admin,2)).error.code).toBe('SECOND_REVIEW_REQUIRED');
      if(scenario!=='race'){
        await withTenantContext(ctx,async tx=>{
          if(scenario==='expiry')await tx.supportVerificationChallenge.update({where:{id:verified.id},data:{expires_at:new Date(Date.now()-1000)}});
          else await tx.order.update({where:{id:f.orderId},data:{status:'REFUNDED'}});
        });
        expect((await write(confirm,f.secondAdmin,2)).error.code).toBe('REVIEW_UNAVAILABLE');
        expect(await read(f.secondAdmin)).toMatchObject(scenario==='expiry'?{status:'EXPIRED'}:{eligible:false});
        expect(await withTenantContext(ctx,tx=>tx.licenseChange.count({where:{license_id:f.unit,kind:'RECOVERY_CONFIRM'}}))).toBe(0);
        return;
      }
      const requests=[confirm,{action:'RECOVERY_DECLINE',reviewed:true,reason}];
      const keys=[randomUUID(),randomUUID()];
      const race=await Promise.all(requests.map((input,i)=>write(input,f.secondAdmin,2,keys[i])));
      expect(race.map(r=>r.status).sort()).toEqual([200,412]);
      const winner=race.findIndex(r=>r.status===200);
      expect((await read()).status).toBe(winner===0?'CONFIRMED':'DECLINED');
      vi.stubEnv('LICENSE_RECOVERY_TENANTS','');
      expect((await write(requests[winner],f.secondAdmin,2,keys[winner])).data).toEqual(race[winner].data);
      expect((await verify()).data).toMatchObject({revision:3,use:{allowed:true}});
      expect((await call(base+'/activations',undefined,f.other.token)).status).toBe(404);
      await withTenantContext(ctx,async tx=>{
        expect(await tx.licenseChange.count({where:{license_id:f.unit,recovery_proof_id:{not:null}}})).toBe(2);
        expect(await tx.licenseNotice.count({where:{license_id:f.unit,kind:{startsWith:'RECOVERY_'},audience:'BUYER'}})).toBe(2);
      });
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('transfers a personal unit once, retires prior access and preserves quota and original payment', async () => {
    const { f, call, server, base, device, verify } = await setup(1, 3, 31, 0, 1, false, 60);
    const ctx = context(f.tenant),
      path = '/me/transfers',
      licenseId = f.licenseId;
    try {
      const { customerId, email, revisionId } = await withTenantContext(ctx, async (tx) => {
        await tx.user.updateMany({ where: { id: { in: [f.buyer.id, f.other.id] } }, data: { email_verified: true } });
        const u = await tx.user.update({
          where: { id: f.other.id },
          data: { customer_id: String(100000 + (f.other.id % 900000)) },
        });
        const line = await tx.licenseLine.findFirstOrThrow({ where: { order_id: f.orderId } });
        return { customerId: u.customer_id!, email: u.email, revisionId: line.revision_id };
      });
      const details = async (who = f.buyer) => (await call(base + '/activations', undefined, who.token)).data;
      expect((await details()).transfer).toBeUndefined();
      vi.stubEnv('LICENSE_TRANSFER_V1', `${f.tenant}:${revisionId}`);
      vi.stubEnv('LICENSE_ROTATION_TENANTS', String(f.tenant));
      const live = await device(1);
      await live.activate();
      const grant = async (who = f.buyer) =>
        (await call('/downloads', { licenseId, versionId: f.baseVersion }, who.token)).data.grant;
      const outstanding = await grant();
      const d = await details();
      expect(d.transfer.canOffer).toBe(true);
      const headers = (who = f.buyer, token: string = randomUUID(), id = licenseId) => ({
        'idempotency-key': token,
        'x-step-up-token': signStepUpToken({
          purpose: 'LICENSE_TRANSFER',
          licenseId: id,
          userId: who.id,
          reauthenticatedAt: new Date().toISOString(),
        }),
      });
      const offer = { action: 'OFFER', licenseId, customerId, email, revision: d.decision.revision, confirm: true };
      expect((await call(path, offer, f.buyer.token)).status).toBe(401);
      expect((await call(path, offer, f.buyer.token, headers(f.buyer, randomUUID(), randomUUID()))).status).toBe(401);
      expect((await call(path, { ...offer, email: 'different@example.test' }, f.buyer.token, headers())).status).toBe(
        404,
      );
      const inbox = async (who = f.other) => (await call(path, undefined, who.token)).data.items;
      expect((await call(path, offer, f.buyer.token, headers())).status).toBe(200);
      const [first] = await inbox();
      expect(first.licenseId).toBe(licenseId);
      expect(await inbox(f.outsider)).toHaveLength(0);
      expect(
        (
          await call(
            path,
            { action: 'DECLINE', licenseId, offerId: first.offerId, revision: first.revision },
            f.other.token,
          )
        ).status,
      ).toBe(200);
      expect(await inbox()).toHaveLength(0);
      const send = async () =>
        call(path, { ...offer, revision: (await details()).decision.revision }, f.buyer.token, headers());
      await send();
      const [second] = await inbox();
      expect(
        (
          await call(
            path,
            { action: 'CANCEL', licenseId, offerId: second.offerId, revision: second.revision },
            f.buyer.token,
          )
        ).status,
      ).toBe(200);
      await send();
      const [third] = await inbox();
      const accept = {
        action: 'ACCEPT',
        licenseId,
        revision: third.revision,
        offerId: third.offerId,
        confirm: true,
        consumed: 0,
      };
      expect((await call('/downloads/consume', { grant: await grant() }, f.buyer.token)).status).toBe(200);
      expect((await call(path, accept, f.other.token, headers(f.other))).status).toBe(409);
      expect((await verify()).status).toBe(200);
      const keys = [randomUUID(), randomUUID()];
      const submit = (key: string) => call(path, { ...accept, consumed: 1 }, f.other.token, headers(f.other, key));
      const results = await Promise.all(keys.map(submit));
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect((await submit(keys[results.findIndex((r) => r.status === 200)])).status).toBe(200);
      expect(await inbox()).toHaveLength(0);
      expect((await verify()).status).toBe(404);
      expect((await call(base + '/activations', undefined, f.buyer.token)).status).toBe(404);
      expect((await live.check()()).status).not.toBe(200);
      expect((await call('/downloads/consume', { grant: outstanding }, f.buyer.token)).status).toBe(404);
      const mine = await details(f.other);
      expect(mine.purchaseRecord).toBeUndefined();
      expect(mine.ownership).toMatchObject({ cause: 'TRANSFER', isHolder: true, isPurchaser: false });
      expect(mine.transfer).toBeUndefined();
      expect(mine.items).toHaveLength(0);
      expect(mine.decision.activation.used).toBe(0);
      expect(mine.decision.support.endsAt).toBe(d.decision.support.endsAt);
      const history = (await call(base + '/downloads', undefined, f.other.token)).data;
      expect(history.quota).toMatchObject({ consumed: 1, remaining: 2 });
      expect(history.items).toHaveLength(0);
      expect(await grant(f.other)).toBeTruthy();
      const fresh = await call(base + '/reveal', {}, f.other.token, {
        'x-step-up-token': signStepUpToken({
          userId: f.other.id,
          purpose: 'REVEAL_LICENSE_KEY',
          reauthenticatedAt: new Date().toISOString(),
        }),
      });
      expect(fresh.data.key).not.toBe(f.key);
      expect(mine.decision.status).toBe('PENDING_ACTIVATION');
      const next = await device(1, undefined, f.other, fresh.data.key);
      expect((await next.activate()).status).toBe(201);
      expect((await next.check()()).status).toBe(200);
      expect((await details(f.other)).items).toHaveLength(1);
      expect((await call('/me/licenses', undefined, f.other.token)).data.items[0]).toMatchObject({
        licenseId,
        orderId: null,
        orderNumber: null,
      });
      await withTenantContext(ctx, async (tx) => {
        const rows = await tx.$queryRaw<
          { holder_id: number; payer_id: number; effective_from: Date; effective_until: Date | null }[]
        >`SELECT * FROM license_ownership_history WHERE license_id=${f.unit} ORDER BY epoch`;
        expect(rows).toHaveLength(2);
        expect(rows[0].effective_until).toEqual(rows[1].effective_from);
        expect(rows[1]).toMatchObject({ holder_id: f.other.id, payer_id: f.buyer.id, effective_until: null });
        await tx.order.update({ where: { id: f.orderId }, data: { status: 'REFUNDED' } });
      });
      expect((await details(f.other)).decision.use.allowed).toBe(false);
    } finally {
      vi.unstubAllEnvs();
      server.close();
    }
  }, 45000);
  it.each([1, 31])(
    'checks personal transfer age and serializes withdrawal against acceptance at day %i',
    async (age) => {
      const { f, call, server, base } = await setup(1, undefined, age);
      const path = '/me/transfers',
        licenseId = f.licenseId;
      try {
        const { customerId, email, revisionId } = await withTenantContext(context(f.tenant), async (tx) => {
          await tx.user.updateMany({ where: { id: { in: [f.buyer.id, f.other.id] } }, data: { email_verified: true } });
          const u = await tx.user.update({
            where: { id: f.other.id },
            data: { customer_id: String(100000 + (f.other.id % 900000)) },
          });
          const line = await tx.licenseLine.findFirstOrThrow({ where: { order_id: f.orderId } });
          return { customerId: u.customer_id!, email: u.email, revisionId: line.revision_id };
        });
        vi.stubEnv('LICENSE_TRANSFER_V1', `${f.tenant}:${revisionId}`);
        vi.stubEnv('LICENSE_ROTATION_TENANTS', String(f.tenant));
        const auth = (userId: number) => ({
          'x-step-up-token': signStepUpToken({
            purpose: 'LICENSE_TRANSFER',
            userId,
            licenseId,
            reauthenticatedAt: new Date().toISOString(),
          }),
        });
        const owner = (await call(base + '/activations', undefined, f.buyer.token)).data;
        const offered = await call(
          path,
          { action: 'OFFER', licenseId, customerId, email, revision: owner.decision.revision, confirm: true },
          f.buyer.token,
          auth(f.buyer.id),
        );
        if (age < 30) {
          expect(owner.transfer).toBeUndefined();
          expect(offered.status).toBe(409);
          return;
        }
        expect(offered.status).toBe(200);
        const [invitation] = (await call(path, undefined, f.other.token)).data.items;
        const ref = { offerId: offered.data.offerId, licenseId, revision: invitation.revision };
        const accept = () =>
          call(path, { ...ref, action: 'ACCEPT', confirm: true, consumed: 0 }, f.other.token, auth(f.other.id));
        vi.stubEnv('LICENSE_TRANSFER_V1', '');
        expect((await accept()).status).toBe(409);
        vi.stubEnv('LICENSE_TRANSFER_V1', `${f.tenant}:${revisionId}`);
        const [cancel, accepted] = await Promise.all([
          call(path, { ...ref, action: 'CANCEL' }, f.buyer.token),
          accept(),
        ]);
        expect([cancel.status, accepted.status].sort()).toEqual([200, 409]);
        const current = accepted.status === 200 ? f.other : f.buyer;
        expect((await call(base + '/activations', undefined, current.token)).data.ownership.isHolder).toBe(true);
        expect((await call(path, undefined, f.other.token)).data.items).toHaveLength(0);
      } finally {
        server.close();
        vi.unstubAllEnvs();
      }
    },
    45000,
  );
  async function enterpriseFixture(f: Awaited<ReturnType<typeof fixture>>) {
    return withTenantContext(context(f.tenant), async (tx) => {
      const tenant_id = f.tenant;
      const org = await tx.organization.create({ data: { tenant_id, name: 'Example Company' } });
      const m = await tx.organizationMember.create({
        data: { tenant_id, org_id: org.id, user_id: f.buyer.id, role: 'OWNER' },
      });
      await tx.user.update({ where: { id: f.buyer.id }, data: { email_verified: true } });
      await tx.product.update({ where: { id: f.productId }, data: { status: 'ACTIVE' } });
      const original = await tx.licensePlanRevision.findFirstOrThrow({ where: { plan_id: f.planId } });
      const plan = await tx.licensePlanRevision.create({
        data: {
          tenant_id,
          seller_id: f.vendor.id,
          digital_product_id: f.dp,
          plan_id: randomUUID(),
          revision: 1,
          terms: {
            ...(original.terms as object),
            name: 'Enterprise',
            type: 'ENTERPRISE',
            activation: { required: true, limit: 8, unlimited: false, environments: ['PRODUCTION'] },
          },
        },
      });
      return {
        channel: {
          tenant: tenant_id,
          org: org.id,
          ownerMember: m.id,
          owner: f.buyer.id,
          seller: f.vendor.id,
          product: f.productId,
        },
        plan,
      };
    });
  }
  async function acceptedAgreement(
    f: Awaited<ReturnType<typeof fixture>>,
    call: Awaited<ReturnType<typeof setup>>['call'],
    source?: { channel: Awaited<ReturnType<typeof enterpriseFixture>>['channel']; plan: { id: number } },
  ) {
    const owner = '/me/agreements',
      vendor = `/vendor/products/${f.productId}/agreements`;
    const { channel, plan } = source ?? await enterpriseFixture(f);
    vi.stubEnv('LICENSE_AGREEMENT_CHANNELS', JSON.stringify([channel]));
    const list = async () => (await call(owner, undefined, f.buyer.token)).data.items;
    const catalog = await call(vendor, undefined, f.vendor.token);
    expect(
      (
        await call(
          vendor,
          {
            action: 'OFFER',
            channel: catalog.data.channel,
            revisionId: plan.id,
            amount: '37.50',
            seats: 12,
            validDays: 7,
          },
          f.vendor.token,
        )
      ).status,
    ).toBe(200);
    const { agreementId, digest, document } = (await list())[0];
    const ref = { agreementId, digest };
    const send = (action: string, data: object = {}, token = randomUUID()) =>
      call(owner, { action, ...ref, ...data }, f.buyer.token, { 'idempotency-key': token });
    expect((await send('ACCEPT', { offerSha256: document.sha256 })).status).toBe(200);
    expect((await list())[0].canCheckout).toBeUndefined();
    vi.stubEnv('LICENSE_AGREEMENT_WALLET_TENANTS', String(f.tenant));
    const preview = await send('REVIEW_TOTAL');
    expect(preview.status).toBe(200);
    const q = preview.data;
    expect(q.amount).toBe('37.50');
    expect(Number(q.total)).toBeCloseTo(37.5 + Number(q.tax));
    const pay = { checkoutDigest: q.checkoutDigest, expiresAt: q.expiresAt, confirm: true };
    return { channel, send, pay, list, q, ref };
  }
  it('hands organization operation to a verified co-owner once without moving the payer or order', async () => {
    const { f, call, server } = await setup(2, 3);
    const ctx = context(f.tenant);
    try {
      const { channel, send, pay } = await acceptedAgreement(f, call);
      const member = await withTenantContext(ctx, async (tx) => {
        await tx.wallet.update({ where: { user_id: f.buyer.id }, data: { balance: 100 } });
        await tx.user.update({ where: { id: f.other.id }, data: { email_verified: true } });
        return tx.organizationMember.create({
          data: { tenant_id: f.tenant, org_id: channel.org, user_id: f.other.id, role: 'OWNER' },
        });
      });
      const orderId = (await send('PAY_WALLET', pay)).data.orderId;
      const path = '/me/team-seats';
      const team = async (who = f.buyer) => (await call(path, undefined, who.token)).data.team;
      expect((await team()).licenseId).toBeUndefined();
      vi.stubEnv('LICENSE_SUCCESSION_TENANTS', String(f.tenant));
      vi.stubEnv('LICENSE_ROTATION_TENANTS', String(f.tenant));
      const unit = await team();
      expect(unit.candidates[0].canSucceed).toBe(true);
      const licenseId = unit.licenseId;
      const base = `/me/licenses/${licenseId}`;
      const reveal = (who: typeof f.buyer) =>
        call(base + '/reveal', {}, who.token, {
          'x-step-up-token': signStepUpToken({
            userId: who.id,
            purpose: 'REVEAL_LICENSE_KEY',
            reauthenticatedAt: new Date().toISOString(),
          }),
        });
      const original = (await reveal(f.buyer)).data.key;
      const headers = (who: typeof f.buyer, id = licenseId) => ({
        'x-step-up-token': signStepUpToken({
          userId: who.id,
          purpose: 'LICENSE_SUCCESSION',
          licenseId: id,
          reauthenticatedAt: new Date().toISOString(),
        }),
      });
      const invite = {
        action: 'INVITE',
        contract: unit.contract,
        revision: unit.revision,
        memberId: member.id,
        scope: 'SUCCESSOR',
        confirm: true,
      };
      expect((await call(path, invite, f.buyer.token)).status).toBe(401);
      expect((await call(path, invite, f.buyer.token, headers(f.buyer, randomUUID()))).status).toBe(401);
      expect((await call(path, invite, f.buyer.token, headers(f.buyer))).status).toBe(200);
      const cancelled = await team(f.other);
      expect(
        (
          await call(
            path,
            {
              action: 'REVOKE',
              contract: cancelled.contract,
              revision: cancelled.revision,
              inviteId: cancelled.inviteId,
            },
            f.buyer.token,
          )
        ).status,
      ).toBe(200);
      expect(await team(f.other)).toBeNull();
      expect(
        (await call(path, { ...invite, revision: (await team()).revision }, f.buyer.token, headers(f.buyer))).status,
      ).toBe(200);
      const offer = await team(f.other);
      expect(offer.scope).toBe('SUCCESSOR');
      expect((await reveal(f.other)).status).toBe(404);
      const accept = {
        contract: offer.contract,
        revision: offer.revision,
        inviteId: offer.inviteId,
        action: 'ACCEPT',
        scope: 'SUCCESSOR',
        confirm: true,
      };
      const submit = (token = randomUUID()) =>
        call(path, accept, f.other.token, { ...headers(f.other), 'idempotency-key': token });
      await withTenantContext(ctx, (tx) => tx.order.update({ where: { id: orderId }, data: { status: 'REFUNDED' } }));
      expect((await submit()).status).toBe(409);
      await withTenantContext(ctx, (tx) => tx.order.update({ where: { id: orderId }, data: { status: 'PAID' } }));
      expect((await reveal(f.buyer)).data.key).toBe(original);
      const keys = [randomUUID(), randomUUID()];
      const race = await Promise.all(keys.map((key) => submit(key)));
      expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
      expect((await submit(keys[race.findIndex((r) => r.status === 200)])).status).toBe(200);
      expect((await reveal(f.buyer)).status).toBe(404);
      expect((await reveal(f.other)).data.key).not.toBe(original);
      const library = await call('/me/licenses', undefined, f.other.token);
      expect(library.data.items[0]).toMatchObject({ licenseId, orderNumber: null, orderId: null });
      expect((await call(`/me/licenses?orderId=${orderId}`, undefined, f.other.token)).data.items).toHaveLength(0);
      expect(await team(f.other)).toMatchObject({ role: 'OWNER', orgUsed: 0, capacity: 12 });
      expect(await team()).toBeNull();
      await withTenantContext(ctx, (tx) =>
        tx.organizationMember.update({ where: { id: channel.ownerMember }, data: { role: 'MEMBER' } }),
      );
      const history = await call(base + '/activations', undefined, f.other.token);
      expect(history.data.ownership).toMatchObject({
        isPurchaser: false,
        holderType: 'ORGANIZATION',
        operatorChangedAt: expect.any(String),
      });
      expect(history.data.decision.use.allowed).toBe(true);
      const download = { licenseId, versionId: f.baseVersion };
      expect((await call('/downloads', download, f.buyer.token)).status).toBe(404);
      expect((await call('/downloads', download, f.other.token)).status).toBe(200);
      const opened = await call(
        '/api/v1/crm/support-tickets',
        {
          licenseId,
          subject: 'Organization setup',
          description: 'Install for the team',
          category: 'PRODUCT_TECHNICAL',
        },
        f.other.token,
      );
      expect(opened.status).toBe(201);
      expect((await call(`/tickets/${opened.data.ticketId}`, undefined, f.buyer.token)).status).toBe(404);
      const staff = await call(`/admin/licenses/${licenseId}/activations`, undefined, f.admin.token, {
        'x-case-reason': 'Review succession record',
      });
      expect(staff.data.ownership).toMatchObject({
        operatorId: f.other.id,
        payerId: f.buyer.id,
        holderId: channel.org,
      });
      if (enterpriseSource) await writeFile(`${process.env.HOME}/succession`, String(f.tenant), { mode: 0o600, flag: 'wx' });
    } finally {
      server.close();
      vi.unstubAllEnvs();
    }
  }, 45000);
  it('archives the negotiated price and policy, including after a replacement and a paid retry', async () => {
    const { f, call, server } = await setup(2, 3);
    const ctx = context(f.tenant);
    try {
      const fixture = await enterpriseFixture(f);
      vi.stubEnv('LICENSE_POLICY_V1', `${f.tenant}:${f.productId}`);
      const path = `/vendor/products/${f.productId}/plans`;
      const policy = { version: 1, commercialUse: 'OWN_BUSINESS', redistribution: 'PROHIBITED', resale: 'PROHIBITED',
        enterprise: 'NAMED_MEMBERS', transfer: 'PROHIBITED', termination: 'Material breach with written notice',
        noticeDays: 30, cureDays: 14, changeSummary: 'Initial named member policy' };
      const terms = { ...(fixture.plan.terms as object), terms: 'Acme · original scope ₦', legalPolicy: policy };
      const first = (await call(path, terms, f.vendor.token)).data;
      const revisions = `/vendor/plans/${first.planId}/revisions`;
      const publish = async (draft: { licenseRevisionId: number; revision: number; termsDigest: string }) => {
        const headers = { 'if-match': `"${draft.revision}"` };
        expect((await call('/api/v1/policies/approvals', { subject: 'LICENSE_PLAN', policyId: draft.licenseRevisionId,
          digest: draft.termsDigest, decision: 'APPROVED', reason: 'Review enterprise policy' }, f.admin.token, headers)).status).toBe(200);
        expect((await call(`${revisions}/${draft.revision}/state`, { state: 'PUBLISHED', reason: 'Reviewed offer' },
          f.vendor.token, headers)).status).toBe(200);
      };
      await publish(first);
      const { send, pay, list, channel } = await acceptedAgreement(f, call,
        { channel: fixture.channel, plan: { id: first.licenseRevisionId } });
      const [accepted] = await list();
      const document = accepted.document;
      expect(document.sha256).toBe(createHash('sha256').update(document.text).digest('hex'));
      expect(document.text).toContain('Acme · original scope ₦');
      expect(document.text).toContain('Named organization members only');
      expect(document.text).toContain('NGN 37.50 before tax');
      expect(document.text).toContain('Team seats: 12. Activation slots: 8.');
      expect(document.text).not.toContain('"amount":"49.00"');
      expect((await call('/me/agreements', undefined, f.other.token)).status).toBe(404);
      await withTenantContext(ctx, tx => tx.wallet.update({ where: { user_id: f.buyer.id }, data: { balance: 100 } }));
      const key = randomUUID();
      const paid = await send('PAY_WALLET', pay, key);
      expect(paid.status).toBe(200);
      const next = await call(revisions, { ...terms, terms: 'Replacement scope', legalPolicy: {
        ...policy, noticeDays: 60, changeSummary: 'Change notice period' } }, f.vendor.token, { 'if-match': '"1"' });
      await publish(next.data);
      await withTenantContext(ctx, tx => tx.organization.update({ where: { id: channel.org }, data: { name: 'Renamed Company' } }));
      const [original] = await list();
      expect(original.document).toEqual(document);
      expect(original.document.text).toContain('Example Company');
      expect(original.redeemed).toBe(true);
      expect((await send('PAY_WALLET', pay, key)).data).toEqual(paid.data);
      expect((await send('PAY_WALLET', pay)).status).toBe(409);
      expect((await send('PAY_WALLET', { ...pay, checkoutDigest: '0'.repeat(64) }, key)).status).toBe(409);
      expect((await send('REVIEW_TOTAL')).status).toBe(409);
      await expect(withTenantContext(ctx, tx => tx.licenseAgreement.update({
        where: { public_id: accepted.agreementId }, data: { offer_en_v1: 'Changed' },
      }))).rejects.toThrow(/Invalid agreement change/);
      expect(await databaseCheck('contracts', String(f.tenant))).toMatchObject({ ok: true, counts: { enterpriseAccepted: 1 } });
      expect(await withTenantContext(ctx, tx => tx.walletLedger.count({ where: {
        tenant_id: f.tenant, related_entity: 'order', related_entity_id: paid.data.orderId, type: 'DEBIT',
      } }))).toBe(1);
    } finally { server.close(); vi.unstubAllEnvs(); }
  }, 45000);
  it('redeems a negotiated agreement once and separates organization authority from its payer', async () => {
    const { f, call, server } = await setup(2, 3);
    const ctx = context(f.tenant),
      owner = '/me/agreements',
      vendor = `/vendor/products/${f.productId}/agreements`;
    try {
      const { channel, send, pay, list, q, ref } = await acceptedAgreement(f, call);
      expect((await send('PAY_WALLET', { ...pay, expiresAt: new Date(0).toISOString() })).status).toBe(409);
      expect((await send('PAY_WALLET', { ...pay, confirm: false })).status).toBe(400);
      expect((await call(owner, { action: 'PAY_WALLET', ...ref, ...pay }, f.other.token)).status).toBe(404);
      expect((await send('PAY_WALLET', { ...pay, checkoutDigest: '0'.repeat(64) })).status).toBe(409);
      expect((await send('PAY_WALLET', pay)).error.code).toBe('INSUFFICIENT_BALANCE');
      await withTenantContext(ctx, async (tx) => {
        expect(await tx.order.count({ where: { tenant_id: f.tenant } })).toBe(1);
        await tx.wallet.update({ where: { user_id: f.buyer.id }, data: { balance: 100 } });
      });
      const keys = [randomUUID(), randomUUID()];
      const race = await Promise.all(keys.map((key) => send('PAY_WALLET', pay, key)));
      expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
      const won = race.findIndex((r) => r.status === 200);
      const orderId = race[won].data.orderId;
      expect((await send('PAY_WALLET', pay, keys[won])).data.orderId).toBe(orderId);
      expect((await list())[0]).toMatchObject({ redeemed: true, orderId });
      expect(await databaseCheck('contracts', String(f.tenant))).toMatchObject({
        ok: true, reconciliation: { issuance: { matched: 2 } }, lines: 2, units: 2, termsOnly: 0, unresolved: 0, productionAuthorized: false,
        counts: { revisionOnly: 0, enterpriseAccepted: 1, personalAccepted: 1, packageMatched: 0 },
      });
      const unit = await withTenantContext(ctx, async (tx) => {
        const tenant_id = f.tenant;
        expect(await tx.order.count({ where: { tenant_id } })).toBe(2);
        expect(
          await tx.walletLedger.count({
            where: { tenant_id, related_entity: 'order', related_entity_id: orderId, type: 'DEBIT' },
          }),
        ).toBe(1);
        const line = await tx.licenseLine.findFirstOrThrow({ where: { tenant_id, order_id: orderId } });
        expect(line.agreement_id).not.toBeNull();
        expect(line.checkout_digest).toBe(pay.checkoutDigest);
        return tx.licenseKey.findFirstOrThrow({ where: { tenant_id, base_line_id: line.id } });
      });
      const path = `/me/licenses/${unit.public_id}/activations`;
      const history = await call(path, undefined, f.buyer.token);
      expect(history.data.ownership).toMatchObject({
        holderType: 'ORGANIZATION',
        isPurchaser: true,
        isHolder: false,
        teamSeats: 12,
      });
      expect(history.data.purchaseRecord).toBeUndefined();
      expect(history.data.terms.price.amount).toBe('37.50');
      expect((await call(`/me/licenses/${unit.public_id}/renewals`, undefined, f.buyer.token)).data.offers).toEqual([]);
      const staff = await call(`/admin/licenses/${unit.public_id}/activations`, undefined, f.admin.token, {
        'x-case-reason': 'Review organization purchase',
      });
      expect(staff.data.ownership).toMatchObject({
        holderType: 'ORGANIZATION',
        holderId: channel.org,
        payerId: f.buyer.id,
      });
      await withTenantContext(ctx, (tx) => tx.order.update({ where: { id: orderId }, data: { status: 'REFUNDED' } }));
      expect((await call(path, undefined, f.buyer.token)).data.decision.use.allowed).toBe(false);
      expect((await call('/me/team-seats', undefined, f.buyer.token)).data.team.eligible).toBe(false);
      await withTenantContext(ctx, (tx) => tx.order.update({ where: { id: orderId }, data: { status: 'PAID' } }));
      expect((await call('/me/team-seats', undefined, f.buyer.token)).data.team).toMatchObject({
        role: 'OWNER',
        capacity: 12,
      });
      const [admin, reader] = await withTenantContext(ctx, async (tx) => {
        const add = async (user_id: number, role: string) => {
          await tx.user.update({ where: { id: user_id }, data: { email_verified: true } });
          return tx.organizationMember.create({ data: { tenant_id: f.tenant, org_id: channel.org, user_id, role } });
        };
        return [await add(f.other.id, 'ADMIN'), await add(f.admin.id, 'MEMBER')];
      });
      const teamPath = '/me/team-seats';
      const team = async (who = f.buyer) => (await call(teamPath, undefined, who.token)).data.team;
      const act = (t: { contract: string; revision: number }, who: typeof f.buyer, params: object) =>
        call(teamPath, { contract: t.contract, revision: t.revision, ...params }, who.token);
      const nominate = { action: 'INVITE', scope: 'SEAT_STEWARD', memberId: admin.id };
      const inventory = await team();
      expect((await act(inventory, f.buyer, nominate)).status).toBe(404);
      vi.stubEnv('LICENSE_TEAM_STEWARD_TENANTS', String(f.tenant));
      expect((await act(inventory, f.buyer, nominate)).status).toBe(200);
      const offer = await team(f.other);
      expect(offer).toMatchObject({ role: 'INVITED', scope: 'SEAT_STEWARD' });
      const accept = { action: 'ACCEPT', inviteId: offer.inviteId };
      expect((await act(offer, f.other, accept)).status).toBe(404);
      expect((await act(offer, f.other, { ...accept, scope: offer.scope })).status).toBe(200);
      const delegated = await team(f.other);
      expect(delegated).toMatchObject({
        role: 'SEAT_STEWARD',
        reserved: 1,
        seats: [],
        candidates: [{ id: reader.id }],
      });
      for (const k of ['orgUsed', 'price', 'installations', 'bindings', 'orderId'])
        expect(delegated).not.toHaveProperty(k);
      expect((await act(delegated, f.other, { action: 'REVOKE', inviteId: offer.inviteId })).status).toBe(404);
      const invite = { action: 'INVITE', memberId: reader.id };
      expect((await act(delegated, f.other, { ...invite, scope: 'TEST_ADMIN' })).status).toBe(404);
      expect((await act(delegated, f.other, invite)).status).toBe(200);
      const roster = await team(f.other);
      expect(roster.seats).toHaveLength(1);
      vi.stubEnv('LICENSE_TEAM_STEWARD_TENANTS', '');
      expect(await team(f.other)).toBeNull();
      vi.stubEnv('LICENSE_TEAM_STEWARD_TENANTS', String(f.tenant));
      const release = { action: 'REVOKE', inviteId: roster.seats[0].inviteId };
      expect((await act(roster, f.buyer, { action: 'REVOKE', inviteId: offer.inviteId })).status).toBe(200);
      expect(await team(f.other)).toBeNull();
      expect((await act(await team(), f.other, release)).status).toBe(404);
      expect((await team()).seats).toHaveLength(1);
      expect((await act(await team(), f.buyer, release)).status).toBe(200);
      await withTenantContext(ctx, (tx) =>
        tx.organizationMember.update({ where: { id: channel.ownerMember }, data: { role: 'MEMBER' } }),
      );
      expect((await call(path, undefined, f.buyer.token)).status).toBe(404);
      expect((await call('/me/licenses', undefined, f.buyer.token)).data.items).toHaveLength(1);
    } finally {
      server.close();
      vi.unstubAllEnvs();
    }
  }, 45000);
  it('pins private enterprise quotes to the verified owner and serializes withdrawal against acceptance without checkout', async () => {
    const { f, call, server } = await setup(2);
    const ctx = context(f.tenant),
      vendor = `/vendor/products/${f.productId}/agreements`,
      owner = '/me/agreements';
    try {
      const { channel, plan } = await enterpriseFixture(f);
      const list = (path = owner, who = f.buyer) => call(path, undefined, who.token);
      expect((await list()).status).toBe(404);
      vi.stubEnv('LICENSE_AGREEMENT_CHANNELS', JSON.stringify([channel]));
      expect((await list(owner, f.other)).status).toBe(404);
      expect((await list(vendor, f.outsider)).status).toBe(404);
      const catalog = await list(vendor, f.vendor);
      expect(catalog.status).toBe(200);
      expect(catalog.data.available).toHaveLength(1);
      const offer = {
        action: 'OFFER',
        channel: catalog.data.channel,
        revisionId: plan.id,
        amount: '37.50',
        seats: 12,
        validDays: 7,
      };
      const key = randomUUID();
      const send = (body: object, token = randomUUID()) =>
        call(vendor, body, f.vendor.token, { 'idempotency-key': token });
      expect((await send({ ...offer, amount: '0.00' })).status).toBe(400);
      expect((await send({ ...offer, validDays: 31 })).status).toBe(400);
      const first = await send(offer, key);
      expect(first.status).toBe(200);
      expect((await send(offer, key)).data).toEqual(first.data);
      expect((await send({ ...offer, seats: 13 }, key)).status).toBe(409);
      const inbox = (await list()).data;
      expect(inbox.available).toBeUndefined();
      expect(inbox.items).toHaveLength(1);
      const quote = inbox.items[0];
      expect(quote).toMatchObject({
        state: 'OFFERED',
        seats: 12,
        terms: { price: { amount: '37.50' }, activation: { limit: 8 } },
      });
      const accept = { action: 'ACCEPT', agreementId: quote.agreementId, digest: quote.digest };
      expect((await call(owner, accept, f.buyer.token)).status).toBe(409);
      expect((await call(owner, { ...accept, offerSha256: '0'.repeat(64) }, f.buyer.token)).status).toBe(409);
      expect((await call(owner, { ...accept, digest: '0'.repeat(64) }, f.buyer.token)).status).toBe(409);
      const race = await Promise.all([call(owner, { ...accept, offerSha256: quote.document.sha256 }, f.buyer.token), send({ ...accept, action: 'WITHDRAW' })]);
      expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
      expect((await list()).data.items[0].state).toBe(race[0].status === 200 ? 'ACCEPTED' : 'WITHDRAWN');
      expect((await send(offer)).status).toBe(200);
      const second = (await list()).data.items[0];
      const response = { ...accept, agreementId: second.agreementId, digest: second.digest, offerSha256: second.document.sha256 };
      for (let i = 0; i < 2; i++)
        expect((await call(owner, response, f.buyer.token, { 'idempotency-key': key })).status).toBe(200);
      expect((await list()).data.items[0].state).toBe('ACCEPTED');
      await expect(
        withTenantContext(
          ctx,
          (tx) => tx.$executeRaw`UPDATE license_agreements SET seats=80 WHERE public_id=${second.agreementId}::uuid`,
        ),
      ).rejects.toMatchObject({ code: 'P2010' });
      await withTenantContext(ctx, async (tx) => {
        expect(await tx.order.count({ where: { tenant_id: f.tenant } })).toBe(1);
        expect(await tx.licenseKey.count({ where: { tenant_id: f.tenant } })).toBe(1);
        await tx.$queryRaw`SELECT set_config('app.tenant_id','',true)`;
        expect(await tx.$queryRaw`SELECT id FROM license_agreements WHERE tenant_id=${f.tenant}`).toEqual([]);
      });
      // Close to expiry, using the real database clock and a valid signed-off revision.
      const expiring = await withTenantContext(ctx, async (tx) => {
        const { id, ...row } = await tx.licenseAgreement.findFirstOrThrow({ where: { public_id: second.agreementId } });
        const public_id = randomUUID();
        const expires_at = new Date(Date.now() + 500);
        const offered_at = new Date(+expires_at - 86400000);
        const offer = { ...row, public_id, offered_at, expires_at, decision: null, decided_at: null };
        offer.offer_en_v1 = enterpriseOfferText(offer, plan, 'Example Company', 'Licensed software');
        const digest = agreementDigest(offer, catalog.data.channel, plan.terms);
        await tx.licenseAgreement.create({ data: { ...offer, digest } });
        return { agreementId: public_id, digest };
      });
      await new Promise((resolve) => setTimeout(resolve, 550));
      expect((await list()).data.items[0].state).toBe('EXPIRED');
      expect((await call(owner, { ...expiring, action: 'ACCEPT' }, f.buyer.token)).status).toBe(409);
      expect((await send(offer)).status).toBe(200);
      const last = (await list()).data.items[0];
      await withTenantContext(ctx, (tx) =>
        tx.licensePlanRevision.update({ where: { id: plan.id }, data: { retired_at: new Date() } }),
      );
      expect((await list()).data.items[0].state).toBe('UNAVAILABLE');
      const review = { agreementId: last.agreementId, digest: last.digest };
      expect((await call(owner, { ...review, action: 'ACCEPT' }, f.buyer.token)).status).toBe(409);
      expect((await call(owner, { ...review, action: 'DECLINE' }, f.buyer.token)).status).toBe(200);
      await withTenantContext(ctx, (tx) =>
        tx.organizationMember.update({ where: { id: channel.ownerMember }, data: { role: 'MEMBER' } }),
      );
      expect((await list()).status).toBe(404);
      vi.stubEnv('LICENSE_AGREEMENT_CHANNELS', '');
      expect((await list()).status).toBe(404);
    } finally {
      server.close();
      vi.unstubAllEnvs();
    }
  }, 45000);
  it('shares the last organization seat across units and isolates billing from installs and payment authority', async () => {
    const { f, call, server, base } = await setup(2, undefined, 0, 0, 2, true);
    const ctx = context(f.tenant);
    const path = '/me/team-seats';
    try {
      expect(await databaseCheck('contracts', String(f.tenant))).toMatchObject({
        ok: true, reconciliation: { issuance: { matched: 1 }, discrepancies: 0 }, lines: 1, units: 2, termsOnly: 0, unresolved: 0,
        counts: { revisionOnly: 0, enterpriseAccepted: 0, personalAccepted: 1, packageMatched: 0 },
      });
      const { owner, member, units } = await withTenantContext(ctx, async (tx) => {
        const tenant_id = f.tenant;
        const org = await tx.organization.create({ data: { tenant_id, name: 'Studio' } });
        const add = async (user_id: number, role: string) => {
          await tx.user.update({ where: { id: user_id }, data: { email_verified: true } });
          return tx.organizationMember.create({ data: { tenant_id, org_id: org.id, user_id, role } });
        };
        await tx.product.update({ where: { id: f.productId }, data: { status: 'ACTIVE' } });
        await tx.wallet.update({ where: { user_id: f.buyer.id }, data: { balance: 100 } });
        return {
          owner: await add(f.buyer.id, 'OWNER'),
          member: await add(f.other.id, 'ADMIN'),
          units: await tx.licenseKey.findMany({
            where: { tenant_id, assigned_to_user_id: f.buyer.id },
            orderBy: { unit_ordinal: 'asc' },
          }),
        };
      });
      const pools = units.map((u) => ({
        tenant: f.tenant,
        ownerMember: owner.id,
        org: owner.org_id,
        license: u.public_id,
        orgLimit: 1,
        unitLimit: 2,
        until: new Date(Date.now() + 86400000).toISOString(),
      }));
      vi.stubEnv('LICENSE_TEAM_POOLS', JSON.stringify([pools[0], { ...pools[1], orgLimit: 2 }]));
      expect((await call(path, undefined, f.buyer.token)).status).toBe(404);
      vi.stubEnv('LICENSE_TEAM_POOLS', JSON.stringify(pools));
      const get = async (who = f.buyer) => (await call(path, undefined, who.token)).data;
      type Info = { contract: string; revision: number };
      const send = (who: typeof f.other, t: Info, action: string, fields: object) =>
        call(path, { action, contract: t.contract, revision: t.revision, ...fields }, who.token);
      const grant = { memberId: member.id, scope: 'BILLING_REVIEW' };
      const initial = await get();
      expect(initial.teams).toMatchObject([
        { unitOrdinal: 1, orgLimit: 1 },
        { unitOrdinal: 2, orgLimit: 1 },
      ]);
      expect((await send(f.buyer, initial.team, 'INVITE', grant)).status).toBe(404);
      vi.stubEnv('LICENSE_TEAM_BILLING_TENANTS', String(f.tenant));
      const race = await Promise.all(initial.teams.map((t: Info) => send(f.buyer, t, 'INVITE', grant)));
      expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
      const recipient = await get(f.other);
      expect(recipient.teams).toBeUndefined();
      expect(recipient.team.price).toBeUndefined();
      const ref = { inviteId: recipient.team.inviteId };
      expect((await send(f.other, recipient.team, 'ACCEPT', ref)).status).toBe(404);
      expect((await send(f.other, recipient.team, 'ACCEPT', { ...ref, scope: 'BILLING_REVIEW' })).status).toBe(200);
      const winner = race[0].status === 200 ? 0 : 1;
      const url = `/me/licenses/${units[winner].public_id}/renewals`;
      const q = (await call(url, undefined, f.buyer.token)).data.offers.find(
        (v: { offer: { kind: string } }) => v.offer.kind === 'ADD_SEATS',
      );
      const request = {
        kind: q.offer.kind,
        quoteId: q.quoteId,
        expiresAt: q.expiresAt,
        acceptedTermsDigest: q.termsDigest,
        acceptedAgreementDigest: q.document.sha256,
      };
      expect((await call(url, request, f.buyer.token)).status).toBe(200);
      const bill = (await get(f.other)).team;
      expect(q.total).toMatch(/^\d+\.\d{2}$/);
      expect(bill).toMatchObject({
        role: 'BILLING_REVIEW',
        price: { amount: '49.00', currency: 'NGN' },
        changes: [{ kind: 'ADD_SEATS', count: 1, total: q.total, currency: 'NGN' }],
      });
      for (const field of [
        'bindings',
        'installations',
        'orderId',
        'payerId',
        'candidates',
        'seats',
        'licenseId',
        'key',
      ])
        expect(bill).not.toHaveProperty(field);
      expect((await call(url, undefined, f.other.token)).status).toBe(404);
      expect(
        (await send(f.other, bill, 'DISCONNECT', { ...ref, activationId: randomUUID(), confirm: true })).status,
      ).toBe(404);
      expect((await call(base + '/activations', undefined, f.other.token)).status).toBe(404);
      vi.stubEnv('LICENSE_TEAM_BILLING_TENANTS', '');
      expect((await get(f.other)).team).toBeNull();
      expect((await send(f.buyer, bill, 'REVOKE', ref)).status).toBe(200);
      expect((await send(f.buyer, initial.teams[1 - winner], 'INVITE', { memberId: member.id })).status).toBe(200);
    } finally {
      server.close();
      vi.unstubAllEnvs();
    }
  }, 45000);
  it('delegates only test disconnects with explicit acceptance and current directory authority', async () => {
    const { f, call, server, device } = await setup(4);
    const ctx = context(f.tenant);
    const path = '/me/team-seats';
    try {
      const { owner, member } = await withTenantContext(ctx, async (tx) => {
        const tenant_id = f.tenant;
        const org = await tx.organization.create({ data: { tenant_id, name: 'Engineering' } });
        const add = async (user_id: number, role: string) => {
          await tx.user.update({ where: { id: user_id }, data: { email_verified: true } });
          return tx.organizationMember.create({ data: { tenant_id, org_id: org.id, user_id, role } });
        };
        return { owner: await add(f.buyer.id, 'OWNER'), member: await add(f.other.id, 'DELEGATED_ADMIN') };
      });
      const pool = {
        tenant: f.tenant,
        ownerMember: owner.id,
        org: owner.org_id,
        license: f.licenseId,
        orgLimit: 1,
        unitLimit: 2,
        until: new Date(Date.now() + 86400000).toISOString(),
      };
      vi.stubEnv('LICENSE_TEAM_POOLS', JSON.stringify([pool]));
      const get = async (who = f.other) => (await call(path, undefined, who.token)).data.team;
      const send = (
        who: typeof f.other,
        t: { contract: string; revision: number },
        action: string,
        fields: object,
        key = randomUUID(),
      ) =>
        call(path, { contract: t.contract, revision: t.revision, action, ...fields }, who.token, {
          'idempotency-key': key,
        });
      const staging = await device(1),
        prod = await device(2),
        local = await device(0);
      for (const d of [staging, prod, local]) expect((await d.activate()).status).toBe(201);
      const pending = await device(3);
      const grant = { memberId: member.id, scope: 'TEST_ADMIN' };
      expect((await send(f.buyer, await get(f.buyer), 'INVITE', grant)).status).toBe(404);
      vi.stubEnv('LICENSE_TEAM_ADMIN_TENANTS', String(f.tenant));
      expect((await send(f.buyer, await get(f.buyer), 'INVITE', grant)).status).toBe(200);
      const invite = await get();
      expect(invite.scope).toBe('TEST_ADMIN');
      expect(invite.bindings).toBeUndefined();
      const ref = { inviteId: invite.inviteId };
      // Old status-only clients cannot implicitly accept a technical grant.
      await expect(withTenantContext(ctx, (tx) => tx.$executeRaw`
        INSERT INTO license_changes(tenant_id,license_id,sequence,kind,source_fact_id,
          seat_contract,seat_member_id,seat_user_id,seat_actor_id,seat_until)
        SELECT tenant_id,license_id,sequence+1,'SEAT_ACCEPT',source_fact_id,
          seat_contract,seat_member_id,seat_user_id,seat_user_id,seat_until
        FROM license_changes WHERE tenant_id=${f.tenant} AND license_id=${f.unit}
          AND source_fact_id=${invite.inviteId} AND kind='SEAT_INVITE'`)).rejects.toMatchObject({code:'P2010'});
      expect((await send(f.other, invite, 'ACCEPT', ref)).status).toBe(404);
      expect((await send(f.other, invite, 'ACCEPT', { ...ref, scope: 'TEST_ADMIN' })).status).toBe(200);
      const team = await get();
      expect(team.role).toBe('TEST_ADMIN');
      expect(team.bindings.map((b: { activationId: string }) => b.activationId).sort()).toEqual(
        [local.id, staging.id].sort(),
      );
      expect(Object.keys(team.bindings[0]).sort()).toEqual(['activationId', 'environment', 'openedAt']);
      const args = { ...ref, activationId: staging.id, confirm: true };
      expect((await send(f.other, team, 'DISCONNECT', { ...args, activationId: prod.id })).status).toBe(404);
      expect((await send(f.other, team, 'DISCONNECT', { ...args, confirm: false })).status).toBe(400);
      const role = (role: string) =>
        withTenantContext(ctx, (tx) => tx.organizationMember.update({ where: { id: member.id }, data: { role } }));
      vi.stubEnv('LICENSE_TEAM_ADMIN_TENANTS', '');
      expect(await get()).toBeNull();
      expect((await get(f.buyer)).seats[0].paused).toBe(true);
      expect((await send(f.other, team, 'DISCONNECT', args)).status).toBe(404);
      vi.stubEnv('LICENSE_TEAM_ADMIN_TENANTS', String(f.tenant));
      await role('MEMBER');
      expect(await get()).toBeNull();
      expect((await send(f.other, team, 'DISCONNECT', args)).status).toBe(404);
      await role('ADMIN');
      const key = randomUUID();
      for (let i = 0; i < 2; i++) expect((await send(f.other, team, 'DISCONNECT', args, key)).status).toBe(200);
      expect((await staging.check()()).status).toBe(401);
      expect((await prod.check()()).status).toBe(200);
      expect((await pending.activate()).status).toBe(201);
      const refreshed = await get();
      expect(refreshed.bindings).toHaveLength(1);
      expect((await send(f.buyer, refreshed, 'REVOKE', ref)).status).toBe(200);
      expect((await send(f.other, refreshed, 'DISCONNECT', { ...args, activationId: local.id })).status).toBe(404);
      expect((await local.check()()).status).toBe(200);
    } finally {
      server.close();
      vi.unstubAllEnvs();
    }
  }, 45000);
  it('reserves one team status seat across competing invites and enforces acceptance and withdrawal', async () => {
    const { f, call, server, base } = await setup(3);
    const ctx = context(f.tenant);
    const path = '/me/team-seats';
    const read = (who = f.buyer) => call(path, undefined, who.token);
    try {
      expect((await read()).status).toBe(404);
      const { org, owner, a, b } = await withTenantContext(ctx, async (tx) => {
        const tenant_id = f.tenant;
        const org = await tx.organization.create({ data: { name: 'Test org', tenant_id } });
        const member = async (user_id: number, role = 'MEMBER') => {
          await tx.user.update({ where: { id: user_id }, data: { email_verified: true } });
          return tx.organizationMember.create({ data: { tenant_id, org_id: org.id, user_id, role } });
        };
        return {
          org,
          owner: await member(f.buyer.id, 'OWNER'),
          a: await member(f.other.id),
          b: await member(f.vendor.id, 'ADMIN'),
        };
      });
      const pool = {
        tenant: f.tenant,
        ownerMember: owner.id,
        org: org.id,
        license: f.licenseId,
        orgLimit: 2,
        unitLimit: 1,
        until: new Date(Date.now() + 86400000 * 30).toISOString(),
      };
      vi.stubEnv('LICENSE_TEAM_POOLS', JSON.stringify([pool, pool]));
      expect((await read()).status).toBe(404);
      vi.stubEnv('LICENSE_TEAM_POOLS', JSON.stringify([pool]));
      expect((await read(f.admin)).status).toBe(404);
      const team = async (who = f.buyer) => (await read(who)).data.team;
      expect((await call('/me/licenses', undefined, f.other.token)).data.teamSeats).toBe(true);
      expect((await call('/me/licenses', undefined, f.admin.token)).data.teamSeats).toBeUndefined();
      const initial = await team();
      expect(initial).toMatchObject({ capacity: 1, role: 'OWNER', seats: [] });
      const write = (
        t: { contract: string; revision: number },
        who: typeof f.buyer,
        action: string,
        fields: object,
        key = randomUUID(),
      ) =>
        call(path, { contract: t.contract, revision: t.revision, action, ...fields }, who.token, {
          'idempotency-key': key,
        });
      // Simulate a previous invitation that expired without a worker running.
      const expiredId = randomUUID();
      await withTenantContext(ctx, (tx) =>
        tx.licenseChange.create({
          data: {
            tenant_id: f.tenant,
            license_id: f.unit,
            kind: 'SEAT_INVITE',
            sequence: initial.revision + 1,
            source_fact_id: expiredId,
            seat_contract: initial.contract,
            seat_member_id: a.id,
            seat_actor_id: f.buyer.id,
            seat_user_id: f.other.id,
            created_at: new Date(Date.now() - 8 * 86400000),
            seat_until: new Date(Date.now() - 86400000),
          },
        }),
      );
      const available = await team();
      expect(available.seats).toHaveLength(0);
      expect((await write(available, f.other, 'ACCEPT', { inviteId: expiredId })).status).toBe(404);
      const race = await Promise.all([a, b].map((m) => write(available, f.buyer, 'INVITE', { memberId: m.id })));
      expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
      const winner = race[0].status === 200 ? f.other : f.vendor;
      const loser = winner === f.other ? f.vendor : f.other;
      const pending = await team(winner);
      expect(pending.role).toBe('INVITED');
      expect(pending).not.toHaveProperty('installations');
      expect(await team(loser)).toBeNull();
      const invite = { inviteId: pending.inviteId };
      expect((await write(pending, loser, 'ACCEPT', invite)).status).toBe(404);
      expect((await write(pending, f.buyer, 'INVITE', { memberId: loser === f.other ? a.id : b.id })).status).toBe(409);
      const key = randomUUID();
      for (let i = 0; i < 2; i++) expect((await write(pending, winner, 'ACCEPT', invite, key)).status).toBe(200);
      const reader = await team(winner);
      expect(reader).toMatchObject({ role: 'READER', installations: 0, limit: 3 });
      for (const field of ['seats', 'candidates', 'licenseId', 'key', 'orderId', 'payerId'])
        expect(reader).not.toHaveProperty(field);
      expect((await call(base + '/activations', undefined, winner.token)).status).toBe(404);
      expect((await write(reader, winner, 'REVOKE', invite)).status).toBe(404);
      vi.stubEnv('LICENSE_TEAM_POOLS', '');
      expect((await read(winner)).status).toBe(404);
      vi.stubEnv('LICENSE_TEAM_POOLS', JSON.stringify([pool]));
      await withTenantContext(ctx, (tx) => tx.order.update({ where: { id: f.orderId }, data: { status: 'REFUNDED' } }));
      expect(await team(winner)).toBeNull();
      expect((await team()).eligible).toBe(false);
      await withTenantContext(ctx, (tx) => tx.order.update({ where: { id: f.orderId }, data: { status: 'PAID' } }));
      await withTenantContext(ctx, (tx) =>
        tx.organizationMember.delete({ where: { id: winner === f.other ? a.id : b.id } }),
      );
      expect((await read(winner)).status).toBe(404);
      const roster = await team();
      expect(roster.seats[0].name).toBeNull();
      expect((await write(roster, f.buyer, 'REVOKE', invite)).status).toBe(200);
      expect((await write(await team(), f.buyer, 'INVITE', { memberId: loser === f.other ? a.id : b.id })).status).toBe(
        200,
      );
      const next = await team(loser);
      expect((await write(next, loser, 'DECLINE', { inviteId: next.inviteId })).status).toBe(200);
      expect((await team()).seats).toHaveLength(0);
      const target = { memberId: loser === f.other ? a.id : b.id };
      expect((await write(await team(), f.buyer, 'INVITE', target)).status).toBe(200);
      const last = await team(loser);
      const ref = { inviteId: last.inviteId };
      expect((await write(last, loser, 'ACCEPT', ref)).status).toBe(200);
      expect((await team(loser)).role).toBe('READER');
      expect((await write(await team(), f.buyer, 'REVOKE', ref)).status).toBe(200);
      expect(await team(loser)).toBeNull();
      expect((await call(base + '/activations', undefined, f.buyer.token)).data.ownership.epoch).toBe(1);
    } finally {
      server.close();
      vi.unstubAllEnvs();
    }
  }, 45000);
  it('pins authority to the issue epoch and limits ownership details to the owner and authorized staff', async () => {
    const { f, call, base, device, server } = await setup(1, 2);
    const ctx = context(f.tenant);
    try {
      const history = async () => (await call(base + '/activations', undefined, f.buyer.token)).data;
      const first = await history();
      expect(first.ownership).toMatchObject({
        epoch: 1,
        unitOrdinal: 1,
        cause: 'ISSUE',
        holderType: 'USER',
        isPurchaser: true,
        isHolder: true,
      });
      expect(first.ownership).not.toHaveProperty('payerId');
      expect(first.ownership).not.toHaveProperty('holderId');
      const staff = await call(`/admin/licenses/${f.licenseId}/activations`, undefined, f.admin.token, {
        'x-case-reason': 'Check ownership',
      });
      expect(staff.data.ownership).toMatchObject({ epoch: 1, payerId: f.buyer.id, holderId: f.buyer.id });
      const vendor = await call(`/vendor/licenses/${f.licenseId}/activations`, undefined, f.vendor.token);
      expect(vendor.status).toBe(200);
      expect(vendor.data).not.toHaveProperty('ownership');
      expect((await call(base + '/activations', undefined, f.other.token)).status).toBe(404);
      const active = await device(1);
      expect((await active.activate()).status).toBe(201);
      const grant = await call('/downloads', { licenseId: f.licenseId, versionId: f.baseVersion }, f.buyer.token);
      expect(grant.status).toBe(200);
      expect((await history()).ownership).toEqual(first.ownership);
      await withTenantContext(ctx, async (tx) => {
        const pins = await tx.licenseRequest.findMany({
          where: { tenant_id: f.tenant, license_id: f.unit },
          select: { operation: true, ownership_epoch: true },
        });
        expect(pins).toEqual(
          expect.arrayContaining(
            ['PAIR', `ACTIVATE:${active.id}`, 'DOWNLOAD:owner'].map((operation) => ({ operation, ownership_epoch: 1 })),
          ),
        );
        expect(await tx.productDownloadRecord.count({ where: { license_id: f.unit, ownership_epoch: 1 } })).toBe(1);
        expect(await tx.licenseActivation.count({ where: { license_id: f.unit, ownership_epoch: 1 } })).toBe(1);
      });
      await expect(
        withTenantContext(
          ctx,
          (tx) =>
            tx.$executeRaw`UPDATE license_ownership_history SET holder_id=${f.other.id} WHERE license_id=${f.unit}`,
        ),
      ).rejects.toMatchObject({ code: 'P2010' });
      await expect(
        withTenantContext(
          ctx,
          (tx) =>
            tx.$executeRaw`UPDATE license_requests SET ownership_epoch=2 WHERE tenant_id=${f.tenant} AND license_id=${f.unit}`,
        ),
      ).rejects.toMatchObject({ code: 'P2010' });
      await withTenantContext(ctx, (tx) => tx.order.update({ where: { id: f.orderId }, data: { status: 'REFUNDED' } }));
      const held = await history();
      expect(held.decision.use.allowed).toBe(false);
      expect(held.ownership).toEqual(first.ownership);
    } finally {
      server.close();
      vi.unstubAllEnvs();
    }
  }, 45000);
  it('rotates a compromised key once, retires all prior authority and preserves the unit and quota',async()=>{
    const {f,base,call,device,verify,server}=await setup(2,3);
    const ctx=context(f.tenant);
    try{
      const active=await device(1);
      expect((await active.activate()).status).toBe(201);
      const pending=await device(2);
      const grantBody={licenseId:f.licenseId,versionId:f.baseVersion};
      const grant=async(token=randomUUID())=>call('/downloads',grantBody,f.buyer.token,{'idempotency-key':token});
      const consume=(ticket:string)=>call('/downloads/consume',{grant:ticket},f.buyer.token);
      expect((await consume((await grant()).data.grant)).status).toBe(200);
      const grantToken=randomUUID();
      const outstanding=(await grant(grantToken)).data.grant;
      const before=(await verify()).data;
      const step=(purpose:'ROTATE_LICENSE_KEY'|'REVEAL_LICENSE_KEY',owner=f.buyer,licenseId=f.licenseId,age=0)=>signStepUpToken({userId:owner.id,purpose,licenseId,reauthenticatedAt:new Date(Date.now()-age).toISOString()});
      const oldReveal=step('REVEAL_LICENSE_KEY');
      const proof=step('ROTATE_LICENSE_KEY');
      const rotate=(token:string,grant=proof,revision=before.revision,owner=f.buyer)=>call(base+'/rotate',{confirmDisconnect:true},owner.token,{
        'x-step-up-token':grant,'if-match':`"${revision}"`,'idempotency-key':token});
      const history=async()=> (await call(base+'/activations',undefined,f.buyer.token)).data;
      expect((await history()).rotation).toBeNull();
      vi.stubEnv('LICENSE_ROTATION_TENANTS',String(f.tenant));
      expect((await history()).rotation.verified).toBe(false);
      expect((await rotate(randomUUID())).status).toBe(404);
      await withTenantContext(ctx,tx=>tx.user.update({where:{id:f.buyer.id},data:{email_verified:true}}));
      expect((await rotate(randomUUID(),oldReveal)).status).toBe(401);
      expect((await rotate(randomUUID(),step('ROTATE_LICENSE_KEY',f.other),before.revision,f.other)).status).toBe(404);
      expect((await rotate(randomUUID(),step('ROTATE_LICENSE_KEY',f.buyer,randomUUID()))).status).toBe(401);
      expect((await rotate(randomUUID(),step('ROTATE_LICENSE_KEY',f.buyer,f.licenseId,360000))).status).toBe(401);
      expect((await rotate(randomUUID(),proof,1)).status).toBe(412);
      vi.stubEnv('LICENSE_SALES_ALLOWLIST','');
      const {rotateOwned}=await import('../src/services/licenseActivation.service.js');
      await expect(withTenantContext(ctx,async tx=>{
        await rotateOwned(tx,{actor:f.buyer.id,tenant:f.tenant,scope:'OWNER'},f.licenseId,before.revision,randomUUID(),{
          userId:f.buyer.id,purpose:'ROTATE_LICENSE_KEY',licenseId:f.licenseId,reauthenticatedAt:new Date().toISOString(),
        });
        throw Error('rollback rotation');
      })).rejects.toThrow('rollback rotation');
      expect((await verify()).data.revision).toBe(before.revision);
      expect((await active.check()()).status).toBe(200);
      const keys=[randomUUID(),randomUUID()];
      const race=await Promise.all(keys.map(k=>rotate(k)));
      expect(race.map(r=>r.status).sort()).toEqual([200,412]);
      const index=race.findIndex(r=>r.status===200);
      const receipt=race[index].data;
      expect(receipt).toEqual({rotated:true,revision:before.revision+1});
      expect((await rotate(randomUUID(),step('ROTATE_LICENSE_KEY'),receipt.revision)).error.code).toBe('ROTATION_COOLDOWN');
      expect((await history()).rotation.availableAt).toBeTruthy();
      vi.stubEnv('LICENSE_ROTATION_TENANTS','');
      expect((await rotate(keys[index])).data).toEqual(receipt);
      expect((await rotate(randomUUID(),proof,receipt.revision)).error.code).toBe('ROTATION_PAUSED');
      expect((await verify()).status).toBe(404);
      expect((await active.check()()).status).toBe(401);
      expect((await pending.activate()).status).toBe(401);
      expect((await consume(outstanding)).status).toBe(410);
      expect((await grant(grantToken)).status).toBe(410);
      const reveal=(token:string)=>call(base+'/reveal',{},f.buyer.token,{'x-step-up-token':token});
      expect((await reveal(oldReveal)).status).toBe(401);
      const next=(await reveal(step('REVEAL_LICENSE_KEY'))).data.key;
      expect(next!==f.key).toBe(true);
      const state=await call('/verify',{key:next,productId:f.productId},f.buyer.token);
      expect(state.data).toMatchObject({licenseId:f.licenseId,revision:receipt.revision,activation:{used:0,limit:2},support:{endsAt:before.support.endsAt}});
      expect((await call(base+'/downloads',undefined,f.buyer.token)).data.quota.consumed).toBe(1);
      expect((await consume((await grant()).data.grant)).status).toBe(200);
      await withTenantContext(ctx,async tx=>{
        expect(await tx.licenseKey.count({where:{assigned_to_user_id:f.buyer.id}})).toBe(1);
        expect(await tx.licenseChange.count({where:{license_id:f.unit,kind:'KEY_ROTATED'}})).toBe(1);
        expect(await tx.licenseNotice.count({where:{license_id:f.unit,kind:'KEY_ROTATED',audience:'BUYER'}})).toBe(1);
        const log=await tx.auditLog.findMany({where:{tenant_id:f.tenant,entity_type:'license',entity_id:f.unit}});
        expect(JSON.stringify(log).includes('WIND-')).toBe(false);
      });
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('upgrades one paid package atomically without replacing the original unit or installations',async()=>{
    const {f,call,server,base,verify,device}=await setup(1,undefined,0,0,1,true);
    const ctx=context(f.tenant);
    try{
      const gate=`${f.tenant}:${f.productId}`;
      vi.stubEnv('LICENSE_UPGRADE_ALLOWLIST',gate);
      const source=await withTenantContext(ctx,async tx=>{
        await tx.product.update({where:{id:f.productId},data:{status:'ACTIVE'}});
        await tx.wallet.update({where:{user_id:f.buyer.id},data:{balance:100}});
        return tx.licensePlanRevision.findFirstOrThrow({where:{plan_id:f.planId}});
      });
      const deviceA=await device(1);
      expect((await deviceA.activate()).status).toBe(201);
      const terms={...source.terms as object,name:'Studio',type:'MULTI_SITE',price:{amount:'79.50',currency:'NGN'},
        activation:{required:true,limit:5,unlimited:false,environments:['PRODUCTION','STAGING','LOCALHOST']},
        support:{mode:'FINITE',unit:'MONTH',count:18},updates:{mode:'PERPETUAL'},upgradeFromRevisionId:source.id,
        addOns:[{kind:'ADD_SEATS',amount:'5.00',count:1}]};
      const publish=async(data:unknown)=>{
        const draft=await call(`/vendor/products/${f.productId}/plans`,data,f.vendor.token);
        expect(draft.status).toBe(201);
        return call(`/vendor/plans/${draft.data.planId}/revisions/1/state`,{state:'PUBLISHED',reason:'Upgrade path'},f.vendor.token,{'if-match':'"1"'});
      };
      expect((await publish({...terms,support:{mode:'NONE'}})).error.code).toBe('INVALID_UPGRADE');
      const target=await publish(terms);
      expect(target.status).toBe(200);
      const url=base+'/renewals';
      const list=async()=> (await call(url,undefined,f.buyer.token)).data;
      const upgrade=async()=> (await list()).offers.find((o:{offer:{kind:string}})=>o.offer.kind==='UPGRADE');
      const q=await upgrade();
      expect(q).toMatchObject({offer:{kind:'UPGRADE',source:'Basic',target:'Studio',amount:'30.50'},preview:{before:1,after:5}});
      const body={kind:q.offer.kind,quoteId:q.quoteId,expiresAt:q.expiresAt,acceptedTermsDigest:q.termsDigest,acceptedAgreementDigest:q.document.sha256};
      const buy=(token:string,request=body)=>call(url,request,f.buyer.token,{'idempotency-key':token});
      expect((await buy(randomUUID(),{...body,acceptedTermsDigest:'0'.repeat(64)})).status).toBe(409);
      vi.stubEnv('LICENSE_UPGRADE_ALLOWLIST','');
      expect(await upgrade()).toBeUndefined();
      expect((await buy(randomUUID())).status).toBe(409);
      vi.stubEnv('LICENSE_UPGRADE_ALLOWLIST',gate);
      for(const kind of ['ADD_SEATS','RENEW_SUPPORT']){
        const current=(await list()).offers.find((o:{offer:{kind:string}})=>o.offer.kind===kind);
        const request={kind,quoteId:current.quoteId,expiresAt:current.expiresAt,acceptedTermsDigest:current.termsDigest,acceptedAgreementDigest:current.document.sha256};
        await withFreshCommerceContext(ctx,tx=>purchase(tx,{tenant:f.tenant,scope:'OWNER',actor:f.buyer.id},f.licenseId,acceptance.parse(request),randomUUID()));
      }
      expect((await buy(randomUUID())).status).toBe(409);
      const earlier=await upgrade();
      const revision=`/vendor/plans/${target.data.planId}/revisions`;
      const replaced=await call(revision,{...terms,price:{currency:'NGN',amount:'80.00'}},f.vendor.token,{'if-match':'"1"'});
      expect(replaced.data.revision).toBe(2);
      expect((await call(`${revision}/2/state`,{state:'PUBLISHED',reason:'New price'},f.vendor.token,{'if-match':'"2"'})).status).toBe(200);
      const changed={...body,quoteId:earlier.quoteId,expiresAt:earlier.expiresAt};
      await expect(withFreshCommerceContext(ctx,tx=>purchase(tx,{tenant:f.tenant,scope:'OWNER',actor:f.buyer.id},f.licenseId,acceptance.parse(changed),randomUUID()))).rejects.toMatchObject({code:'REQUOTE_REQUIRED'});
      const updated=await upgrade();
      expect(updated.offer.amount).toBe('31.00');
      expect(updated.preview).toMatchObject({before:3,after:7});
      const support=(await verify()).data.support.endsAt;
      expect(updated.offer.coverage[0]).toMatchObject({before:support,after:support});
      const accepted={...body,quoteId:updated.quoteId,expiresAt:updated.expiresAt,acceptedTermsDigest:updated.termsDigest,acceptedAgreementDigest:updated.document.sha256};
      const keys=[randomUUID(),randomUUID()];
      const race=await Promise.all(keys.map(k=>buy(k,accepted)));
      expect(race.map(r=>r.status).sort()).toEqual([200,409]);
      const index=race.findIndex(r=>r.status===200);
      const receipt=race[index].data;
      expect(receipt.document).toEqual(updated.document);
      expect(receipt.document.text).toContain('80.00 less 49.00 credit');
      expect(receipt.document.text).toContain('Activation slots: 3 → 7');
      vi.stubEnv('LICENSE_UPGRADE_ALLOWLIST','');
      expect((await buy(keys[index],accepted)).data).toEqual(receipt);
      expect((await list()).offers).toMatchObject([{offer:{kind:'ADD_SEATS'}}]);
      expect((await call(`${revision}/2/state`,{state:'RETIRED',reason:'End offer'},f.vendor.token,{'if-match':'"2"'})).status).toBe(200);
      const state=(await verify()).data;
      expect(state).toMatchObject({activation:{used:1,limit:7},updates:{mode:'PERPETUAL',allowed:true},support:{endsAt:support}});
      expect((await deviceA.check()()).data.use.allowed).toBe(true);
      expect((await list()).offers).toEqual([]);
      expect((await list()).items[0].document).toEqual(updated.document);
      expect(await databaseCheck('contracts', String(f.tenant))).toMatchObject({
        ok: true, reconciliation: { amendments: { archived: 3 }, discrepancies: 0 },
      });
      expect((await call('/me/licenses',undefined,f.buyer.token)).data.items[0].plan).toBe('Studio');
      expect((await call(base + '/activations', undefined, f.buyer.token)).data).toMatchObject({
        terms: { name: 'Studio' },
        purchaseRecord: { status: 'PERSONAL_V1', terms: { name: 'Basic', price: { amount: '49.00' } } },
      });
      await withTenantContext(ctx,async tx=>{
        expect(await tx.licenseKey.count({where:{assigned_to_user_id:f.buyer.id}})).toBe(1);
        expect(await tx.licenseLine.count({where:{revision_id:source.id}})).toBe(1);
        expect(await tx.licenseChange.count({where:{license_id:f.unit,kind:'UPGRADE'}})).toBe(1);
        expect(await tx.walletLedger.count({where:{category:'PURCHASE',type:'DEBIT',related_entity:'order',related_entity_id:receipt.orderId}})).toBe(1);
        await tx.order.update({where:{id:receipt.orderId},data:{status:'REFUNDED'}});
      });
      expect(await databaseCheck('contracts', String(f.tenant))).toMatchObject({
        ok: false, reconciliation: { amendments: { paymentReview: 1 }, discrepancies: 1 },
      });
      expect((await verify()).data.use.allowed).toBe(false);
      expect((await list()).offers).toEqual([]);
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  async function monthly(){
    const app=await setup(1);
    const {f,base,call}=app;
    const ctx=context(f.tenant);
    const revision=`/vendor/plans/${f.planId}/revisions`;
    const publish=async (n:number,amount:string)=>{
      const draft=await call(revision,{name:'Licensed',type:'SINGLE_SITE',offer:'BASE',price:{currency:'NGN',amount:'49.00'},
        activation:{required:true,limit:1,unlimited:false,environments:['PRODUCTION']},use:{mode:'PERPETUAL'},support:{mode:'NONE'},updates:{mode:'NONE'},
        terms:'Original rights retained',refundPolicy:'Marketplace',addOns:[{kind:'RENEW_SUPPORT',unit:'MONTH',count:1,amount}]},f.vendor.token,{'if-match':`"${n-1}"`});
      expect(draft.data).toMatchObject({revision:n});
      expect((await call(`${revision}/${n}/state`,{state:'PUBLISHED',reason:'Test offer'},f.vendor.token,{'if-match':`"${n}"`})).status).toBe(200);
    };
    await withTenantContext(ctx,async tx=>{
      await tx.product.update({where:{id:f.productId},data:{status:'ACTIVE'}});
      await tx.user.update({where:{id:f.buyer.id},data:{email_verified:true}});
    });
    await publish(2,'10.00');
    const list=async()=> (await call(base+'/renewals',undefined,f.buyer.token)).data;
    expect((await list()).supportRenewal).toBeNull();
    vi.stubEnv('LICENSE_SUPPORT_MONTHLY_V1',`${f.tenant}:${f.productId}`);
    const offer=(await list()).supportRenewal.offer;
    const path=base+'/support-mandate';
    const stop=(mandateId:string)=>call(path,{action:'STOP',mandateId},f.buyer.token,{'idempotency-key':randomUUID()});
    // Simulate the passage of the notice window without editing a saved consent or faking the payment clock.
    const due=async(balance:number,attempts=0,days=3,mode: 'archive' | 'legacy' | 'damaged' = 'archive')=>withTenantContext(ctx,async tx=>{
      const end=new Date(Date.now()+days*86400000-10000);
      const start=new Date(end);start.setUTCFullYear(start.getUTCFullYear()-1,0,end.getUTCDate());
      await tx.wallet.update({where:{user_id:f.buyer.id},data:{balance}});
      await tx.licenseRight.updateMany({where:{license_id:f.unit,kind:'SUPPORT'},data:{starts_at:start,ends_at:end}});
      const notified_at=new Date(+end-11*86400000);
      const consent={...offer.consent,anchorDay:end.getUTCDate()};
      const document=supportDocument(f.licenseId,consent,new Date(+end-3*86400000),end);
      if(mode==='damaged') document.text+='changed';
      return tx.licenseSupportCycle.create({data:{id:randomUUID(),tenant_id:f.tenant,license_id:f.unit,owner_id:f.buyer.id,
        consent:mode==='legacy'?consent:{...consent,version:2,document,acceptedAgreementDigest:document.sha256},mandate_id:randomUUID(),cycle:1,attempts,accepted_at:notified_at,notified_at,coverage_end:end,due_at:new Date(+end-3*86400000)}});
    });
    return {...app,ctx,path,list,offer,stop,due,publish};
  }
  it('monthly support requires fresh scoped consent; replay, withdrawal and disabled sales never charge',async()=>{
    const {f,call,list,offer,path,stop,server}=await monthly();
    try{
      expect(offer.document.text).toContain('recurring monthly wallet payments');
      const body={action:'START',authorization:offer.authorization,expiresAt:offer.expiresAt,confirm:true,acceptedAgreementDigest:offer.document.sha256};
      const headers=(licenseId=f.licenseId)=>({'idempotency-key':randomUUID(),'x-step-up-token':signStepUpToken({purpose:'LICENSE_SUPPORT_MANDATE',licenseId,userId:f.buyer.id,reauthenticatedAt:new Date().toISOString()})});
      expect((await call(path,body,f.buyer.token)).status).toBe(401);
      expect((await call(path,body,f.buyer.token,headers(randomUUID()))).status).toBe(401);
      expect((await call(path,{...body,authorization:'a'.repeat(64)},f.buyer.token,headers())).status).toBe(409);
      expect((await call(path,{...body,acceptedAgreementDigest:undefined},f.buyer.token,headers())).status).toBe(409);
      expect((await call(path,{...body,acceptedAgreementDigest:'0'.repeat(64)},f.buyer.token,headers())).status).toBe(409);
      const h=headers();const a=await call(path,body,f.buyer.token,h);
      expect(a.status,JSON.stringify(a.error)).toBe(200);
      expect((await call(path,body,f.buyer.token,h)).data).toEqual(a.data);
      expect((await call(path,body,f.buyer.token,headers())).status).toBe(409);
      await sweep();
      expect((await list()).supportRenewal.last.state).toBe('SCHEDULED');
      vi.stubEnv('LICENSE_SUPPORT_MONTHLY_V1','');
      expect((await stop(a.data.mandateId)).status).toBe(200);
      const cancelled=(await list()).supportRenewal;
      expect(cancelled.last.state).toBe('CANCELLED');
      expect(cancelled.history[0].stoppedAt).toBeTruthy();
      expect(cancelled.history[0]).toMatchObject({ state:'CANCELLED', mandateId:a.data.mandateId, document:offer.document, cycle:1 });
      vi.stubEnv('LICENSE_SUPPORT_MONTHLY_V1',`${f.tenant}:${f.productId}`);
      expect((await call(path,body,f.buyer.token,headers())).status).toBe(409);
      expect((await list()).items).toHaveLength(0);
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('monthly support preserves legacy schedules without creating new consent',async()=>{
    const {f,list,due,server,stop}=await monthly();
    try {
      const old=await due(100,0,3,'legacy');
      await sweep();
      const paid=await list();
      expect(paid.items[0].mandateId).toBe(old.mandate_id);
      expect(paid.items[0].document).toBeUndefined();
      expect((await stop(old.mandate_id)).status).toBe(200);
      expect(await databaseCheck('contracts', String(f.tenant))).toMatchObject({
        ok: true, reconciliation: { amendments: { legacy: 1 }, support: { legacy: 2, archived: 0 } },
      });
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('monthly support stops on damaged documents without a debit',async()=>{
    const {f,list,due,server}=await monthly();
    try {
      await due(100,0,2,'damaged');
      await sweep();
      const data=await list();
      expect(data.items).toHaveLength(0);
      expect(data.supportRenewal.last).toMatchObject({state:'REVIEW',evidenceUnavailable:true});
      expect(data.supportRenewal.last.document).toBeUndefined();
      const report = await databaseCheck('contracts', String(f.tenant));
      expect(report).toMatchObject({ ok: false, productionAuthorized: false, reconciliation: {
        support: { invalidConsent: 1, stoppedForReview: 1 }, discrepancies: 1,
      } });
      expect(JSON.stringify(report)).not.toContain(data.supportRenewal.last.mandateId);
      expect((await list()).supportRenewal.last).toEqual(data.supportRenewal.last);
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('monthly support rejects forged payment, edited consent and cross-tenant lookup',async()=>{
    const {ctx,f,due,server}=await monthly();
    try{
      const {id}=await due(100);
      expect(await withFreshCommerceContext(context(f.tenant+1),tx=>tx.licenseSupportCycle.findFirst({where:{id}}))).toBeNull();
      await expect(withFreshCommerceContext(ctx,tx=>tx.licenseSupportCycle.update({where:{id},data:{state:'PAID',paid_order_id:f.orderId}}))).rejects.toThrow(/Missing support settlement/);
      await expect(withFreshCommerceContext(ctx,tx=>tx.licenseSupportCycle.update({where:{id},data:{consent:{total:'123'}}}))).rejects.toThrow(/Immutable support mandate/);
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('monthly support cancellation racing payment leaves no collectible successor',async()=>{
    const {list,due,stop,server}=await monthly();
    try{
      const c=await due(100);
      const [result]=await Promise.all([stop(c.mandate_id),sweep(),sweep()]);
      expect(result.status).toBe(200);
      await sweep();
      const data=await list();
      expect(data.supportRenewal.last.state).toBe('CANCELLED');
      expect(data.items.length).toBe(data.supportRenewal.last.cycle-1);
      expect(data.items.length).toBeLessThanOrEqual(1);
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('monthly support races two workers, verifies one debit, cancels successor and honors a later refund',async()=>{
    const {f,ctx,list,due,stop,server}=await monthly();
    try{
      const c=await due(100);
      await Promise.all([sweep(),sweep()]);
      const data=await list();
      expect(data.items).toHaveLength(1);
      expect(data.items[0]).toMatchObject({mandateId:c.mandate_id,cycle:1,total:'10.00',applied:{right:'SUPPORT',before:c.coverage_end.toISOString()}});
      expect(data.supportRenewal.last).toMatchObject({cycle:2,state:'SCHEDULED',end:data.items[0].applied.after});
      expect(data.items[0].document).toEqual(data.supportRenewal.last.document);
      expect(data.items[0].acceptedAt).toBe(c.accepted_at.toISOString());
      expect(data.items[0].document.text).toContain('monthly support authorization');
      expect(await databaseCheck('contracts', String(f.tenant))).toMatchObject({
        ok: true, reconciliation: { amendments: { archived: 1 }, support: { archived: 2 } },
      });
      // A truncated grant must be reported, not repaired or used to charge again.
      const setEnd = (ends_at: Date) => withTenantContext(ctx, tx => tx.licenseRight.updateMany({
        where: { license_id: f.unit, kind: 'SUPPORT' }, data: { ends_at },
      }));
      await setEnd(c.coverage_end);
      try {
        expect(await databaseCheck('contracts', String(f.tenant))).toMatchObject({
          ok: false, reconciliation: { amendments: { rightsReview: 1 }, discrepancies: 1 },
        });
        expect((await list()).supportRenewal.last.state).toBe('SCHEDULED');
      } finally {
        await setEnd(new Date(data.items[0].applied.after));
      }
      expect((await stop(c.mandate_id)).status).toBe(200);
      await withTenantContext(ctx,async tx=>{
        expect(Number((await tx.wallet.findUniqueOrThrow({where:{user_id:f.buyer.id}})).balance)).toBe(90);
        expect(await tx.licenseSupportCycle.count({where:{mandate_id:c.mandate_id,state:'PAID'}})).toBe(1);
      });
      const {requestRefund,approveRefund}=await import('../src/services/refund.service.js');
      const refund=await withFreshCommerceContext(ctx,()=>requestRefund(f.buyer.id,data.items[0].orderId,'Return support'));
      await withFreshCommerceContext(ctx,()=>approveRefund(refund.id,f.admin.id));
      expect((await list()).offers).toEqual([]);
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('monthly support stops on a new price and retries insufficient balances without extending rights',async()=>{
    const {f,list,due,stop,publish,server,verify}=await monthly();
    try{
      const c=await due(0);
      expect(await monitor(f.tenant)).toMatchObject({dueSupportCycles:1,supportReviews:0});
      await Promise.all([sweep(),sweep()]);
      expect((await list()).supportRenewal.last.state).toBe('RETRY');
      expect((await verify()).data.support.endsAt).toBe(c.coverage_end.toISOString());
      await stop(c.mandate_id);
      await due(0,2);await sweep();
      expect((await list()).supportRenewal.last.state).toBe('UNFUNDED');
      await due(100,0,0);await sweep();
      expect((await verify()).data.use.allowed).toBe(true);
      await due(100);await publish(3,'12.00');await sweep();
      expect(await monitor(f.tenant)).toMatchObject({dueSupportCycles:0,supportReviews:1});
      const changed=await list();
      expect(changed.supportRenewal.last.state).toBe('REVIEW');
      expect(changed.supportRenewal.last.document.text).toContain('NGN 10.00 per month');
      expect(changed.supportRenewal.history[0].document).toEqual(changed.supportRenewal.last.document);
      expect(changed.items).toHaveLength(0);
    }finally{server.close();vi.unstubAllEnvs();}
  });
  it('prices amendments from the current plan and commits wallet, escrow and the existing unit exactly once',async()=>{
    const {f,call,server,base,verify}=await setup(1);
    try{
      const revision=`/vendor/plans/${f.planId}/revisions`;
      const addOns=[{kind:'RENEW_SUPPORT',unit:'MONTH',count:1,amount:'10.00'},
        {kind:'RENEW_UPDATE',unit:'DAY',count:30,amount:'15.00'},
        {kind:'RENEW_USE',unit:'DAY',count:60,amount:'20.00'},
        {kind:'ADD_SEATS',count:2,amount:'25.00'}];
      const draft=(offers:unknown)=>call(revision,{name:'Licensed',type:'SINGLE_SITE',offer:'BASE',price:{currency:'NGN',amount:'49.00'},
        activation:{required:true,limit:1,unlimited:false,environments:['PRODUCTION']},use:{mode:'PERPETUAL'},support:{mode:'NONE'},updates:{mode:'NONE'},
        terms:'Original rights retained',refundPolicy:'Marketplace',addOns:offers},f.vendor.token,{'if-match':'"1"'});
      expect((await draft([addOns[0],addOns[0]])).status).toBe(400);
      expect((await draft([{...addOns[3],amount:'0.00'}])).status).toBe(400);
      const saved=await draft(addOns);
      expect(saved.data,JSON.stringify(saved.error)).toMatchObject({revision:2});
      const transition=(state:string)=>call(`${revision}/2/state`,{state,reason:'Test offer'},f.vendor.token,{'if-match':'"2"'});
      await withTenantContext(context(f.tenant),tx=>tx.product.update({where:{id:f.productId},data:{status:'ACTIVE'}}));
      const url=base+'/renewals';
      const list=async()=> (await call(url,undefined,f.buyer.token)).data;
      expect((await list()).offers).toHaveLength(0);
      expect((await transition('PUBLISHED')).status).toBe(200);
      expect((await call(url,undefined,f.other.token)).status).toBe(404);
      const offers=(await list()).offers;
      expect(offers.map((v:{offer:{kind:string}})=>v.offer.kind)).toEqual(['RENEW_SUPPORT','RENEW_UPDATE','ADD_SEATS']);
      const accept=(q:typeof offers[number])=>({kind:q.offer.kind,quoteId:q.quoteId,expiresAt:q.expiresAt,acceptedTermsDigest:q.termsDigest,acceptedAgreementDigest:q.document.sha256});
      const buy=(body:unknown,key=randomUUID())=>call(url,body,f.buyer.token,{'idempotency-key':key});
      const first=accept(offers[0]);
      const attempt=(acceptedAgreementDigest?:string)=>withFreshCommerceContext(context(f.tenant),tx=>
        purchase(tx,{tenant:f.tenant,scope:'OWNER',actor:f.buyer.id},f.licenseId,{...first,acceptedAgreementDigest},randomUUID()));
      await expect(attempt()).rejects.toMatchObject({code:'REQUOTE_REQUIRED'});
      await expect(attempt('0'.repeat(64))).rejects.toMatchObject({code:'REQUOTE_REQUIRED'});
      expect((await buy({...first,acceptedTermsDigest:'a'.repeat(64)})).status).toBe(409);
      expect((await buy(first)).error.code).toBe('INSUFFICIENT_BALANCE');
      await withTenantContext(context(f.tenant),async tx=>{
        expect(await tx.order.count({where:{customer_id:f.buyer.id}})).toBe(1);
        await tx.wallet.update({where:{user_id:f.buyer.id},data:{balance:100}});
      });
      const key=randomUUID();
      await expect(withFreshCommerceContext(context(f.tenant),async tx=>{
        await purchase(tx,{tenant:f.tenant,scope:'OWNER',actor:f.buyer.id},f.licenseId,first,key);
        throw Error('simulate rollback after debit');
      })).rejects.toThrow('simulate rollback after debit');
      const race=await Promise.all([buy(first,key),buy(first,key)]);
      expect(race.map(r=>r.status)).toEqual([200,200]);
      expect((await buy(first)).status).toBe(409);
      expect(race.map(r=>r.status).sort()).toContain(200);
      const receipt=race.find(r=>r.status===200)!.data;
      const validBeforePause=accept((await list()).offers[1]);
      const rules=process.env.LICENSE_SALES_ALLOWLIST;
      vi.stubEnv('LICENSE_SALES_ALLOWLIST','');
      expect((await list()).offers).toEqual([]);
      // Keep the HTTP lifecycle within the ten-write buyer budget. Exercise
      // these extra pause checks through the same scoped commerce transaction.
      const paused=(input:typeof first, token:string)=>withFreshCommerceContext(context(f.tenant),tx=>
        purchase(tx,{tenant:f.tenant,scope:'OWNER',actor:f.buyer.id},f.licenseId,acceptance.parse(input),token));
      expect(await paused(first,key)).toEqual(receipt);
      await expect(paused(validBeforePause,randomUUID())).rejects.toMatchObject({code:'REQUOTE_REQUIRED'});
      vi.stubEnv('LICENSE_SALES_ALLOWLIST',rules);
      expect(new Set(race.filter(r=>r.status===200).map(r=>r.data.orderId)).size).toBe(1);
      expect(receipt.document).toEqual(offers[0].document);
      expect(receipt.acceptedAgreementDigest).toBe(offers[0].document.sha256);
      await expect(paused({...first,acceptedAgreementDigest:offers[1].document.sha256},key)).rejects.toMatchObject({code:'IDEMPOTENCY_CONFLICT'});
      expect(receipt.applied).toMatchObject({right:'SUPPORT',before:offers[0].preview.before,after:offers[0].preview.after});
      expect((await buy(accept(offers[1]))).status).toBe(409);
      const updated=await buy(accept((await list()).offers[1]));
      expect(updated.data.applied.right).toBe('UPDATE');
      expect(Date.parse(updated.data.applied.after)-Date.parse(updated.data.paidAt)).toBe(30*86400000);
      await withTenantContext(context(f.tenant),tx=>tx.licenseRight.updateMany({where:{license_id:f.unit,kind:'USE'},data:{mode:'FINITE',starts_at:new Date(0),ends_at:new Date(1000)}}));
      const expired=(await list()).offers;
      const seats=await buy(accept(expired[3]));
      expect(seats.data.applied).toEqual({before:1,after:3,right:'SEATS'});
      expect((await verify()).data.use.allowed).toBe(false);
      const renewed=await buy(accept((await list()).offers[2]));
      expect(Date.parse(renewed.data.applied.after)-Date.parse(renewed.data.paidAt)).toBe(60*86400000);
      expect((await verify()).data.use.allowed).toBe(true);
      const records=(await list()).items;
      expect(records).toHaveLength(4);
      for(const item of records){
        expect(item.document.sha256).toBe(createHash('sha256').update(item.document.text).digest('hex'));
        expect(item.document.text.startsWith('SANDBOX')).toBe(sandbox);
        expect(item.document.text).toContain('authorize this one-time wallet payment');
        expect(item.document.text).toContain('Original rights retained');
      }
      expect(records[0].document.text).toContain('USE: extend by 60 days');
      expect(records[1].document.text).toContain('Activation slots: 1 → 3');
      expect(records[2].document.text).toContain('UPDATE: extend by 30 days');
      await expect(withTenantContext(context(f.tenant), tx => tx.licenseChange.updateMany({
        where: { tenant_id: f.tenant, license_id: f.unit, change_order_id: receipt.orderId },
        data: { purchase: { document: 'Replaced terms' } },
      }))).rejects.toThrow(/Immutable licensing history|permission denied/);
      expect((await list()).items[3].document).toEqual(receipt.document);
      const current=(await verify()).data;
      expect(current.activation.limit).toBe(3);
      expect(current.use.allowed).toBe(true);
      expect(current.support.endsAt).toBe(receipt.applied.after);
      // A base and amendment dispute can independently constrain the same unit.
      vi.stubEnv('LICENSE_DISPUTE_TENANTS',String(f.tenant));
      const disputes=await withTenantContext(context(f.tenant),async tx=>{
        const ids=[];
        for(const order_id of [f.orderId,seats.data.orderId])ids.push((await tx.dispute.create({data:{tenant_id:f.tenant,order_id,opened_by:f.buyer.id,reason:'Amendment review'}})).id);
        return ids;
      });
      let rev=current.revision;
      const decide=async(disputeId:number,release=false)=>{
        const result=await call(`/admin/licenses/${f.licenseId}/actions`,{action:release?'DISPUTE_RELEASE':'DISPUTE_HOLD',disputeId,reason:'Financial review'},release?f.secondAdmin.token:f.admin.token,{'if-match':`"${rev}"`});
        expect(result.status).toBe(200);rev=result.data.revision;return result.data.use.allowed;
      };
      expect(await decide(disputes[0])).toBe(false);
      expect(await decide(disputes[1])).toBe(false);
      expect((await list()).offers).toEqual([]);
      await withTenantContext(context(f.tenant),tx=>tx.dispute.updateMany({where:{id:{in:disputes}},data:{status:'RESOLVED'}}));
      expect(await decide(disputes[0],true)).toBe(false);
      expect(await decide(disputes[1],true)).toBe(true);
      current.revision=rev;
      const history=await list();
      expect(history.items).toHaveLength(4);

      await withTenantContext(context(f.tenant),async tx=>{
        expect(await tx.licenseKey.count({where:{assigned_to_user_id:f.buyer.id}})).toBe(1);
        const wallet=await tx.wallet.findUniqueOrThrow({where:{user_id:f.buyer.id}});
        expect(Number(wallet.balance)).toBe(30);
        expect(await tx.commissionRecord.count({where:{tenant_id:f.tenant}})).toBe(4);
        expect(await tx.escrowLedger.count({where:{tenant_id:f.tenant}})).toBe(4);

      });
      const {requestRefund,approveRefund}=await import('../src/services/refund.service.js');
      const ctx=context(f.tenant);
      const refund=await withFreshCommerceContext(ctx,()=>requestRefund(f.buyer.id,seats.data.orderId,'Return extra slots'));
      // The refund owns the wallet but hasn't committed yet. Wait for actual
      // PostgreSQL lock contention rather than relying on a timer or request order.
      let renewal:Promise<string>|undefined;
      await withFreshCommerceContext(ctx,async tx=>{
        await approveRefund(refund.id,f.admin.id);
        const [{pid}]=await tx.$queryRaw<{pid:number}[]>`SELECT pg_backend_pid() pid`;
        renewal=withFreshCommerceContext(ctx,async other=>{
          await purchase(other,{tenant:f.tenant,scope:'OWNER',actor:f.buyer.id},f.licenseId,accept(history.offers[0]),randomUUID());
          return 'PAID';
        }).catch(err=>err.code);
        const until=Date.now()+5000;
        while(Date.now()<until){
          const [block]=await tx.$queryRaw<{waiting:boolean}[]>`SELECT EXISTS(SELECT FROM pg_stat_activity WHERE datname=current_database() AND ${pid}::int=ANY(pg_blocking_pids(pid))) waiting`;
          if(block.waiting)return;
        }
        throw Error('Renewal did not reach the refund lock');
      });
      expect(await renewal).toBe('REQUOTE_REQUIRED');
      expect(await databaseCheck('contracts', String(f.tenant))).toMatchObject({
        ok: true, reconciliation: { amendments: { archived: 3, refunded: 1 } },
      });
      await expect(withFreshCommerceContext(ctx,()=>approveRefund(refund.id,f.admin.id))).rejects.toMatchObject({code:'INVALID_STATUS'});
      await withTenantContext(ctx,async tx=>{
        expect(await tx.walletLedger.count({where:{tenant_id:f.tenant,category:'REFUND',related_entity_id:seats.data.orderId}})).toBe(1);
        expect(Number((await tx.wallet.findUniqueOrThrow({where:{user_id:f.buyer.id}})).balance)).toBe(55);
        expect(await tx.licenseChange.count({where:{license_id:f.unit,change_order_id:{not:null}}})).toBe(4);
      });
      expect((await transition('RETIRED')).status).toBe(200);
      expect((await buy(accept(history.offers[0]))).status).toBe(409);
      expect((await verify()).data.status).toBe('SUSPENDED');
      const headers={'x-case-reason':'Reconcile refund'};
      const range=`from=${new Date(Date.now()-86400000).toISOString().slice(0,10)}&to=${new Date().toISOString().slice(0,10)}`;
      const analytics=(await call('/admin/reports?'+range,undefined,f.admin.token,headers)).data;
      expect(analytics.activity).toMatchObject({issued:1,buyers:1,changes:4});
      vi.stubEnv('LICENSE_HISTORY_V1',`${f.tenant}:${f.productId}`);
      const historyReport=(await call(`/vendor/reports?${range}&productId=${f.productId}`,undefined,f.vendor.token)).data.insights;
      expect(historyReport.reconciliation).toMatchObject([{orders:5,refunded:1,matched:0}]);
      await withTenantContext(ctx,tx=>tx.vendorSettlement.updateMany({where:{tenant_id:f.tenant,order_id:seats.data.orderId},data:{net_amount:1}}));
      const inconsistent=(await call(`/vendor/reports?${range}&productId=${f.productId}`,undefined,f.vendor.token)).data.insights;
      expect(inconsistent.reconciliation[0].refunded).toBe(0);
      expect(inconsistent.reconciliation[0].review).toBe(historyReport.reconciliation[0].review+1);
      expect(inconsistent.sales).toEqual(historyReport.sales);
      expect(historyReport.sales).toContainEqual({currency:'NGN',kind:'CHANGE',orders:4,gross:'70.00',refunded:'25.00',net:'45.00'});
      expect(analytics.balances).toMatchObject({units:1,usable:0,holds:1});
      expect(analytics.revenue).toContainEqual(expect.objectContaining({currency:'NGN',kind:'ADD_SEATS',excluded:'25.00',verified:'0'}));
      expect(analytics.revenue).toContainEqual(expect.objectContaining({kind:'RENEW_UPDATE',verified:'15.00'}));
      expect((await call('/admin/reports?'+range,undefined,f.reviewer.token,headers)).status).toBe(403);
      expect((await call('/vendor/reports?'+range,undefined,f.vendor.token)).data.revenue).toEqual(analytics.revenue);
      expect((await call('/vendor/reports?'+range,undefined,f.outsider.token)).data.balances.units).toBe(0);
      expect((await call(`/vendor/reports?${range}&productId=${f.productId}`,undefined,f.outsider.token)).status).toBe(404);
      expect((await call('/vendor/reports?from=2026-02-30&to=2026-03-01',undefined,f.vendor.token)).status).toBe(400);
      expect(JSON.stringify(analytics)).not.toMatch(/WIND-|licenseId|customerId|orderNumber|@example/);
      const held=await call(`/admin/licenses?status=ON_HOLD&q=${seats.data.orderNumber}`,undefined,f.admin.token,headers);
      expect(held.data.items).toMatchObject([{licenseId:f.licenseId}]);
      const evidence=(await call(`/admin/licenses/${f.licenseId}/payments`,undefined,f.admin.token,headers)).data;
      expect(evidence.validPayment).toBe(false);
      expect(evidence.items.filter((item:{verified:boolean})=>!item.verified)).toMatchObject([{kind:'ADD_SEATS',status:'REFUNDED'}]);
      expect((await call(`/admin/licenses/${f.licenseId}/actions`,{action:'REINSTATE',reason:'Review refund'},f.admin.token,{'if-match':`"${current.revision}"`})).status).toBe(422);
      expect((await call(`/me/licenses?orderId=${seats.data.orderId}`,undefined,f.buyer.token)).data.items).toMatchObject([{status:'SUSPENDED',licenseId:f.licenseId}]);
      expect((await call(`/vendor/licenses?productId=${f.productId}`,undefined,f.vendor.token)).data.items).toMatchObject([{standing:'ON_HOLD'}]);
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('requires explicit tenant, case reason and staff permissions; resets only the selected seat and audits access',async()=>{
    const {f,call,server,device}=await setup(2);
    try{
      const list='/admin/licenses',path=`${list}/${f.licenseId}`;
      const headers={'x-case-reason':'Case LIC-224'};
      const read=(url:string,actor=f.admin)=>call(url,undefined,actor.token,headers);
      expect((await read(list,f.vendor)).status).toBe(403);
      expect((await read(list,f.buyer)).status).toBe(403);
      expect((await call(list,undefined,f.admin.token)).status).toBe(400);
      expect((await call(list,undefined,f.admin.token,{...headers,'x-tenant-id':''})).status).toBe(403);
      const foreign=await withTenantContext(getServiceContext('activation.setup',{platformRole:'SUPER_ADMIN'}),tx=>tx.tenant.create({data:{name:randomUUID(),slug:randomUUID()}}));
      expect((await call(path+'/payments',undefined,f.admin.token,{...headers,'x-tenant-id':String(foreign.id)})).status).toBe(404);
      expect((await call(list,undefined,f.reviewer.token,{...headers,'x-tenant-id':String(foreign.id)})).status).toBe(403);
      const result=await read(`${list}?q=Licensed&sellerId=${f.vendor.id}&customerId=${f.buyer.id}&productId=${f.productId}`,f.reviewer);
      expect(result.data.permissions).toEqual(['read']);
      expect(result.data.items).toMatchObject([{licenseId:f.licenseId,standing:'ASSIGNED'}]);
      expect((await read(`${list}?before=${result.data.items[0].id}`)).data.items).toHaveLength(0);
      expect((await read(path+'/payments',f.reviewer)).status).toBe(403);
      expect((await read(path+'/events',f.reviewer)).status).toBe(403);
      const a=await device(1),b=await device(2);await a.activate();await b.activate();
      const detail=(await read(path+'/activations',f.reviewer)).data;
      expect(detail.items).toHaveLength(2);
      expect(detail.validPayment).toBe(true);
      const reset=`${path}/activations/${a.id}/reset`;
      const body={reason:'Reset verified device LIC-224'};
      const h={'if-match':`"${detail.decision.revision}"`,'idempotency-key':randomUUID()};
      expect((await call(reset,body,f.reviewer.token,h)).status).toBe(403);
      expect((await call(reset,body,f.admin.token,{'if-match':'"1"'})).status).toBe(412);
      const done=await call(reset,body,f.admin.token,h);
      expect(done.data.activation.used).toBe(1);
      expect((await call(reset,body,f.admin.token,h)).data.revision).toBe(done.data.revision);
      expect((await a.check()()).status).toBe(401);
      expect((await b.check()()).status).toBe(200);
      const ext={reason:'Support outage LIC-224',term:{mode:'FINITE',unit:'DAY',count:7}};
      const extension=await call(path+'/extensions',ext,f.admin.token,{'if-match':`"${done.data.revision}"`});
      expect(Date.parse(extension.data.support.endsAt)-Date.parse(detail.decision.support.endsAt)).toBe(7*86400000);
      expect(extension.data.activation.used).toBe(1);
      const events=(await read(path+'/events')).data.items;
      expect(events.filter((r:{action:string})=>r.action==='ADMIN_RESET')).toMatchObject([{actorId:f.admin.id,reason:body.reason}]);
      const payments=(await read(path+'/payments')).data;
      expect(payments.items).toMatchObject([{verified:true,method:'WALLET',kind:'ISSUE'}]);
      expect(JSON.stringify([events,detail,result.data,payments])).not.toMatch(/WIND-|key_digest|@example|installationId|challenge|wallet_ledger|gateway_reference/);
      expect((await call(path+'/actions',{action:'SUSPEND',reason:'Ticket review'},f.reviewer.token,h)).status).toBe(403);
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  it('deduplicates notice workers, retries email without duplicating inbox and skips stale deadlines',async()=>{
    const {f,server,device}=await setup(1);
    try{
      vi.stubEnv('LICENSE_EMAIL_ENABLED','true');
      const ctx=context(f.tenant);
      const mail=vi.fn(async()=>true).mockResolvedValueOnce(false);
      await withTenantContext(ctx,async tx=>{
        await tx.user.update({where:{id:f.buyer.id},data:{email_verified:true}});
        await tx.notificationPreference.create({data:{user_id:f.vendor.id,tenant_id:f.tenant,channel:'IN_APP',in_app_enabled:false}});
        expect(await tx.licenseNotice.count({where:{license_id:f.unit,deadline:{not:null}}})).toBe(4);
      });
      await Promise.all([dispatchLicenseNotices(f.tenant,5,mail),dispatchLicenseNotices(f.tenant,5,mail)]);
      expect(mail).toHaveBeenCalledTimes(1);
      await withTenantContext(ctx,async tx=>{
        const row=await tx.licenseNotice.findFirstOrThrow({where:{license_id:f.unit,kind:'ISSUE'}});
        expect(row).toMatchObject({attempts:1,inbox_done:true,outcome:null});
        await tx.licenseNotice.update({where:{id:row.id},data:{due_at:new Date(0)}});
      });
      const client=await device(1);await client.activate();
      await dispatchLicenseNotices(f.tenant,10,mail);
      expect(mail).toHaveBeenCalledTimes(3);
      const inbox=await listInbox(f.buyer.id);
      expect(inbox).toHaveLength(2);
      expect(inbox).toContainEqual(expect.objectContaining({title:'License issued'}));
      expect(JSON.stringify(inbox)).not.toMatch(/WIND-|challenge|site1|@example/);
      expect(await listInbox(f.vendor.id)).toHaveLength(0);
      const deadline=new Date(Date.now()+86400000-60000);
      await withTenantContext(ctx,async tx=>{
        await tx.licenseRight.updateMany({where:{license_id:f.unit,kind:'SUPPORT'},data:{ends_at:deadline}});
        const rows=[{kind:'EXPIRY_1',deadline},{kind:'EXPIRY_7',deadline:new Date(Date.now()+7*86400000-60000)}];
        for(const r of rows)await tx.licenseNotice.create({data:{...r,tenant_id:f.tenant,license_id:f.unit,audience:'BUYER',right_kind:'SUPPORT',event_key:randomUUID()}});
      });
      await dispatchLicenseNotices(f.tenant,10,mail);
      expect(await listInbox(f.buyer.id)).toHaveLength(3);
      await withTenantContext(ctx,async tx=>{
        const end=new Date(Date.now()-5000);
        await tx.licenseRight.updateMany({where:{license_id:f.unit,kind:'SUPPORT'},data:{starts_at:new Date(0),ends_at:end}});
        await tx.licenseNotice.create({data:{tenant_id:f.tenant,license_id:f.unit,audience:'BUYER',right_kind:'SUPPORT',kind:'EXPIRY_0',deadline:end,event_key:randomUUID()}});
      });
      await dispatchLicenseNotices(f.tenant,10,mail);
      expect(await listInbox(f.buyer.id)).toContainEqual(expect.objectContaining({title:expect.stringMatching(/^Support expired/)}));
      expect(await dispatchLicenseNotices(f.tenant,10,mail)).toBe(0);
      expect(await withTenantContext(context(f.tenant+1),tx=>tx.licenseNotice.count({where:{license_id:f.unit}}))).toBe(0);
    }finally{server.close();vi.unstubAllEnvs();}
  },45000);
  describe.skipIf(process.env.WMPC_LICENSE_RACES!=='1')('two-process contention',()=>{
    it.each([1,5])('holds exactly %i seats and charges one download during simultaneous HTTP bursts',async limit=>{
      const {f,device,server,distribute,call,base}=await setup(limit,1);
      const ctx=context(f.tenant);
      try{
        const replica=await startReplica();
        try{
          distribute(replica.port);
          const devices=await Promise.all(Array.from({length:10},(_,i)=>device(i+1)));
          // Distinct request IDs exercise the one-shot pairing rule. Keep the
          // shared rate limits on, and mix both processes for each pairing.
          const responses=await burst(`activate-${limit}`,i=>{
            const d=devices[(i+Math.floor(i/10))%10];
            return d.signed('/activations',d.payload)();
          });
          expect(responses.filter(r=>r.status===201)).toHaveLength(limit);
          expect(responses.filter(r=>r.status===429)).toHaveLength(70);
          expect(responses.filter(r=>r.status===409).every(r=>['REPLAY','ACTIVATION_LIMIT'].includes(r.error.code))).toBe(true);
          expect(responses.every(r=>[201,409,429].includes(r.status))).toBe(true);
          const winner=devices.find(d=>responses.some(r=>r.data?.activationId===d.id))!;
          const same=winner.check();
          const checks=await Promise.all([same(),same()]);
          expect(checks.map(r=>r.status).sort()).toEqual([200,409]);
          const grant=await call('/downloads',{licenseId:f.licenseId,versionId:f.baseVersion},f.buyer.token);
          expect(grant.status).toBe(200);
          const downloads=await burst(`download-${limit}`,()=>call('/downloads/consume',{grant:grant.data.grant},f.buyer.token));
          expect(downloads.filter(r=>r.status===200).map(r=>r.data)).toEqual([packageBytes]);
          expect(downloads.filter(r=>r.status===429)).toHaveLength(90);
          expect(downloads.filter(r=>r.status===409 && ['GRANT_IN_PROGRESS','GRANT_USED'].includes(r.error.code))).toHaveLength(9);
          expect((await call(`${base}/downloads`,undefined,f.buyer.token)).data.quota.remaining).toBe(0);
          await withTenantContext(ctx,async tx=>{
            const where={tenant_id:f.tenant,license_id:f.unit};
            const seats=await tx.licenseActivation.findMany({where:{...where,opened_at:{not:null},closed_at:null}});
            expect(new Set(seats.map(s=>s.target_digest)).size).toBe(limit);
            expect(seats).toHaveLength(limit);
            expect(await tx.licenseChange.count({where:{...where,kind:'ACTIVATE'}})).toBe(limit);
            expect(await tx.productDownloadRecord.count({where:{...where,consumed_at:{not:null}}})).toBe(1);
            expect(await tx.licenseNotice.count({where:{...where,kind:'ACTIVATE'}})).toBe(2*limit);
          });
        }finally{await replica.close();}
      }finally{server.close();vi.unstubAllEnvs();}
    },90000);
    it('serializes matching targets and activation against a concurrent revocation',async()=>{
      const {f,device,server,distribute,call,verify}=await setup(5);
      try{
        const replica=await startReplica();
        try{
          distribute(replica.port);
          const a=await device(2,'example.org'),b=await device(3,'EXAMPLE.ORG');
          const same=await Promise.all([a.activate(),b.activate()]);
          expect(same.map(r=>r.status).sort()).toEqual([201,409]);
          expect(same.find(r=>r.status===409)?.error.code).toBe('BINDING_CONFLICT');
          const revision=(await verify()).data.revision;
          const c=await device(4);
          const revoke=(rev:number)=>call(`/admin/licenses/${f.licenseId}/actions`,{action:'REVOKE',reason:'LIC-12 revocation race'},f.admin.token,{'if-match':`"${rev}"`});
          const [activation,decision]=await Promise.all([c.activate(),revoke(revision)]);
          if(decision.status===412){
            expect(activation.status).toBe(201);
            expect((await revoke((await verify()).data.revision)).status).toBe(200);
          }else{
            expect(decision.status).toBe(200);
            expect([401,404,422]).toContain(activation.status);
          }
          expect((await verify()).data).toMatchObject({status:'REVOKED',activation:{used:0}});
          await withTenantContext(context(f.tenant),async tx=>{
            const where={license_id:f.unit,tenant_id:f.tenant};
            expect(await tx.licenseActivation.count({where:{...where,closed_at:null}})).toBe(0);
            const events=await tx.licenseChange.findMany({where,orderBy:{sequence:'asc'}});
            expect(events.at(-1)?.kind).toBe('REVOKE');
            expect(events.map(e=>e.sequence)).toEqual(events.map((_,i)=>i+1));
          });
        }finally{await replica.close();}
      }finally{server.close();vi.unstubAllEnvs();}
    },45000);

    it.each(['WALLET','PAYSTACK'] as const)('settles concurrent %s retries with one financial effect',async payment_method=>{
      const {f,server}=await setup(1);
      try{
        const ctx=context(f.tenant),reference=randomUUID();
        const {id,lineId}=await withTenantContext(ctx,async tx=>{
          const tenant_id=f.tenant,customer_id=f.buyer.id,vendor_id=f.vendor.id;
          const plan=await tx.licensePlanRevision.findFirstOrThrow({where:{tenant_id,plan_id:f.planId}});
          const order=await tx.order.create({data:{tenant_id,customer_id,vendor_id,payment_method,order_number:randomUUID(),subtotal:98,total_amount:98,
            items:{create:{tenant_id,product_id:f.productId,quantity:2,unit_price:49,total_price:98,product_name:'Repeat purchase'}}},include:{items:true}});
          await bindLicenseLines(tx,order,[{productId:f.productId,licenseRevisionId:plan.id,quantity:order.items[0].quantity,licenseAcceptance:'PERSONAL_V1',acceptedTermsDigest:termsDigest(plan.terms)}]);
          if(payment_method==='PAYSTACK')await tx.paymentTransaction.create({data:{tenant_id,user_id:customer_id,order_id:order.id,gateway:payment_method,gateway_reference:reference,amount:98}});
          else await tx.wallet.update({where:{user_id:customer_id},data:{balance:300}});
          const line=await tx.licenseLine.findFirstOrThrow({where:{order_id:order.id}});
          return {id:order.id,lineId:line.id};
        });
        const {payOrderWithWallet}=await import('../src/services/order.service.js');
        const {settleGatewayPaymentSuccess}=await import('../src/services/paymentGateway.service.js');
        const attempts=await Promise.allSettled(Array.from({length:6},()=>withFreshCommerceContext(ctx,async()=>{
          if(payment_method==='WALLET')await payOrderWithWallet({customerId:f.buyer.id,vendorId:f.vendor.id,orderId:id,amount:98});
          else await settleGatewayPaymentSuccess(f.buyer.id,payment_method,reference,{status:'SUCCESS',amount:98,currency:'NGN',reference});
        })));
        const failed=attempts.filter(a=>a.status==='rejected').map(a=>a.reason.code);
        expect(failed).toEqual(payment_method==='WALLET'?Array(5).fill('ORDER_STATE_CHANGED'):[]);
        await withTenantContext(ctx,async tx=>{
          const keys=await tx.licenseKey.findMany({where:{base_line_id:lineId},select:{id:true}});
          expect(keys).toHaveLength(2);
          const where={license_id:{in:keys.map(k=>k.id)}};
          expect(await tx.licenseChange.count({where:{...where,kind:'ISSUE'}})).toBe(2);
          expect(await tx.licenseRight.count({where})).toBe(6);
          expect(await tx.licenseNotice.count({where:{...where,kind:'ISSUE'}})).toBe(2);
          expect(await tx.escrowLedger.count({where:{order_id:id}})).toBe(1);
          expect(await tx.orderStatusHistory.count({where:{order_id:id,status:'PAID'}})).toBe(1);
          expect(await tx.digitalAccess.count({where:{digital_product_id:f.dp}})).toBe(0);
          if(payment_method==='WALLET'){
            expect(await tx.walletLedger.count({where:{related_entity:'order',related_entity_id:id,type:'DEBIT'}})).toBe(1);
            expect(Number((await tx.wallet.findUniqueOrThrow({where:{user_id:f.buyer.id}})).balance)).toBe(202);
          }
        });
      }finally{server.close();vi.unstubAllEnvs();}
    },45000);

    it('publicly verifies managed license status without returning the key or owner identity', async () => {
      const { f, call, server } = await setup(1);
      try {
        const valid = await call('/public/verify', { key: f.key });
        expect(valid.status).toBe(200);
        expect(valid.data).toMatchObject({ verified: true, status: 'PENDING_ACTIVATION', productName: 'Licensed software' });
        expect(JSON.stringify(valid.data)).not.toContain(f.key);
        expect(valid.data).not.toHaveProperty('owner');
        expect(valid.data).not.toHaveProperty('licenseId');
        const invalid = await call('/public/verify', { key: 'WIND-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA' });
        expect(invalid.status).toBe(200);
        expect(invalid.data).toMatchObject({ verified: false, status: 'NOT_VERIFIED' });
        expect(Object.keys(invalid.data).sort()).toEqual(['checkedAt', 'status', 'verified']);
      } finally { server.close(); vi.unstubAllEnvs(); }
    }, 45000);

    it('creates and serves a private digital artifact only to entitled buyers and enforces the byte-download cap', async () => {
      const { f, call, server } = await setup(1);
      const bytes = Buffer.from('future private digital artifact');
      let privateReference: string | undefined;
      try {
        const product = await withTenantContext(context(f.tenant), tx => tx.product.create({
          data: { tenant_id: f.tenant, vendor_id: f.vendor.id, name: 'Private digital test', slug: randomUUID(), price: 1, product_type: 'DIGITAL' },
        }));
        const form = new FormData();
        form.set('productId', String(product.id));
        form.set('licenseEnabled', 'false');
        form.set('maxDownloads', '1');
        form.set('file', new Blob([bytes], { type: 'application/octet-stream' }), 'artifact.bin');
        const created = await call('/api/v1/creator/digital/private', form, f.vendor.token);
        expect(created.status).toBe(201);
        privateReference = created.data.file_url;
        expect(privateReference).toMatch(/^wmpc-private-digital:\/\//);
        expect(privateReference).not.toContain('/uploads/');
        const digital = await withTenantContext(context(f.tenant), tx => tx.digitalProduct.findUniqueOrThrow({ where: { product_id: product.id } }));
        await withTenantContext(context(f.tenant), tx => tx.digitalAccess.create({
          data: { tenant_id: f.tenant, user_id: f.buyer.id, digital_product_id: digital.id },
        }));

        const downloadPath = `/api/v1/creator/library/${digital.id}/content`;
        expect((await call(downloadPath, undefined, undefined, {}, 'GET')).status).toBe(401);
        expect((await call(downloadPath, undefined, f.other.token, {}, 'GET')).status).toBe(403);
        const ticket = await call(`/api/v1/creator/library/${digital.id}/download`, {}, f.buyer.token);
        expect(ticket.status).toBe(200);
        expect(ticket.data.fileUrl).toBe(`/creator/library/${digital.id}/content`);
        expect(ticket.data.downloadsRemaining).toBe(1);
        const first = await call(downloadPath, undefined, f.buyer.token, {}, 'GET');
        expect(first.status).toBe(200);
        expect(first.data).toEqual(bytes);
        expect((await call(downloadPath, undefined, f.buyer.token, {}, 'GET')).status).toBe(403);
        expect(await withTenantContext(context(f.tenant), tx => tx.digitalAccess.findUnique({
          where: { user_id_digital_product_id: { user_id: f.buyer.id, digital_product_id: digital.id } },
        }))).toMatchObject({ downloads_used: 1 });
      } finally {
        if (privateReference) {
          const match = /^wmpc-private-digital:\/\/([0-9a-f-]{36})\/([a-f0-9]{64})\/(\d+)$/.exec(privateReference);
          if (match) await privateStorage.deletePrivateFile(f.tenant, match[1], match[2], 'digital').catch(() => undefined);
        }
        server.close();
        vi.unstubAllEnvs();
      }
    }, 45000);

    it('recovers after an interrupted worker without duplicating an inbox entry',async()=>{
      const {f,server}=await setup(1);
      try{
        vi.stubEnv('LICENSE_EMAIL_ENABLED','true');
        const ctx=context(f.tenant);
        const where={tenant_id:f.tenant,license_id:f.unit,kind:'ISSUE'};
        await withTenantContext(ctx,tx=>tx.user.update({where:{id:f.buyer.id},data:{email_verified:true}}));
        await interruptDelivery(f.tenant);
        const send=vi.fn(async()=>true);
        expect(await monitor(f.tenant)).toMatchObject({dueNotices:0,expiredNoticeLeases:0});
        expect(await dispatchLicenseNotices(f.tenant,1,send)).toBe(0);
        await withTenantContext(ctx,async tx=>{
          const row=await tx.licenseNotice.findFirstOrThrow({where});
          expect(row).toMatchObject({inbox_done:true,outcome:null,attempts:1});
          expect(row.lease).toBeTruthy();
          // Advance only this isolated lease instead of waiting ten minutes.
          await tx.licenseNotice.update({where:{id:row.id},data:{lease_until:new Date(0)}});
        });
        expect(await monitor(f.tenant)).toMatchObject({expiredNoticeLeases:1});
        await Promise.all([dispatchLicenseNotices(f.tenant,1,send),dispatchLicenseNotices(f.tenant,1,send)]);
        expect(send).toHaveBeenCalledTimes(1);
        expect(await listInbox(f.buyer.id)).toHaveLength(1);
        expect(await withTenantContext(ctx,tx=>tx.licenseNotice.findFirstOrThrow({where}))).toMatchObject({attempts:2,outcome:'EMAILED',lease:null});
      }finally{server.close();vi.unstubAllEnvs();}
    },45000);
  });
});
