import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { productRoutes } from '../src/routes/product.routes.js';
import { showLoveRoutes } from '../src/routes/showLove.routes.js';
import { storefrontRoutes } from '../src/routes/storefront.routes.js';
import { tenantMiddleware } from '../src/middleware/tenant.middleware.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { runWithTenantContext, withFreshTenantContext } from '../src/config/database.js';
import { closeSharedPgPools, registerPoolQueryHook } from '../src/config/prismaAdapter.js';
import { signAccessToken } from '../src/utils/token.js';
import { getProductReactions, setProductReaction } from '../src/services/productReaction.service.js';
import { productLikeCount } from '../src/services/showLove.service.js';
import { describeDb, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';

// Real PostgreSQL + the actual API auth/tenant middleware. No mocked persistence,
// no auth bypass, no relaxed RLS. Runs with WMPC_RUN_DB_TESTS=1.
describeDb('product reactions — PostgreSQL / HTTP / RLS', () => {
  let server: http.Server;
  let baseUrl = '';
  const tenants: number[] = [];
  const users: Array<{ id: number; tenant_id: number | null; email: string; role_id: number }> = [];
  const products: number[] = [];
  const token = (index = 0) => signAccessToken({ tokenVersion: 0, userId: users[index].id, email: users[index].email, roleId: users[index].role_id, roleName: 'CUSTOMER' });
  async function call(method: string, url: string, options: { token?: string; body?: unknown; headers?: Record<string, string> } = {}) {
    const res = await fetch(`${baseUrl}${url}`, {
      method,
      headers: { 'content-type': 'application/json', ...(options.token ? { authorization: `Bearer ${options.token}` } : {}), ...options.headers },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    return { status: res.status, body: await res.json() as any, cacheControl: res.headers.get('cache-control') };
  }
  const put = (reaction: 'LIKE' | 'UNLIKE' | null, user = 0, product = 0) => call('PUT', `/products/${products[product]}/reaction`, { token: token(user), body: { reaction } });
  const rows = () => withFreshTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.productLike.findMany({ where: { product_id: { in: products } } }));

  beforeAll(async () => {
    await withFreshTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const suffix = uniq();
      const role = await tx.role.upsert({ where: { name: 'CUSTOMER' }, create: { name: 'CUSTOMER' }, update: {} });
      for (const label of ['buyer', 'seller']) {
        const tenant = await tx.tenant.create({ data: { name: `Reactions ${label}`, slug: `reactions-${label}-${suffix}` } });
        tenants.push(tenant.id);
      }
      for (let index = 0; index < 4; index++) {
        users.push(await tx.user.create({ data: {
          email: `reaction-${index}-${suffix}@example.test`, password_hash: 'test-only', first_name: 'Reaction', last_name: `User ${index}`,
          role_id: role.id, tenant_id: index === 2 ? null : tenants[index === 1 || index === 3 ? 1 : 0],
          email_verified: true,
        } }));
      }
      for (let index = 0; index < 3; index++) {
        const product = await tx.product.create({ data: {
          tenant_id: tenants[1], vendor_id: users[3].id, name: `Reaction product ${index} ${suffix}`, slug: `reaction-product-${index}-${suffix}`,
          price: 15000, stock: 10, status: index === 2 ? 'DRAFT' : 'ACTIVE',
        } });
        products.push(product.id);
      }
    });
    const app = express();
    app.use(express.json()); app.use(tenantMiddleware); app.use(databaseContextMiddleware);
    app.use('/products', productRoutes); app.use('/show-love', showLoveRoutes); app.use('/storefront', storefrontRoutes);
    app.use(globalErrorHandler);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  }, 30000);

  beforeEach(async () => {
    await withFreshTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.productLike.deleteMany({ where: { product_id: { in: products } } }));
  });

  afterAll(async () => {
    registerPoolQueryHook(null);
    if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await withFreshTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await tx.productLike.deleteMany({ where: { product_id: { in: products } } });
      await tx.product.deleteMany({ where: { id: { in: products } } });
      await tx.user.deleteMany({ where: { id: { in: users.map((user) => user.id) } } });
      await tx.tenant.deleteMany({ where: { id: { in: tenants } } });
    });
    await closeSharedPgPools();
  });

  it.each([
    [null, 'LIKE'], [null, 'UNLIKE'], ['LIKE', null], ['UNLIKE', null], ['LIKE', 'UNLIKE'], ['UNLIKE', 'LIKE'],
  ] as const)('persists %s → %s with exact totals from other users across tenants', async (from, to) => {
    expect((await put('LIKE', 1)).status).toBe(200);
    expect((await put('UNLIKE', 2)).status).toBe(200);
    if (from) expect((await put(from)).status).toBe(200);
    const result = await put(to);
    expect(result.status).toBe(200);
    expect(result.body.data).toEqual({
      product_id: products[0], like_count: 1 + Number(to === 'LIKE'), unlike_count: 1 + Number(to === 'UNLIKE'),
      user_reaction: to, viewer_id: users[0].id,
    });
    const persisted = await rows();
    expect(persisted.filter((row) => row.reaction === 'LIKE')).toHaveLength(result.body.data.like_count);
    expect(persisted.filter((row) => row.reaction === 'UNLIKE')).toHaveLength(result.body.data.unlike_count);
    expect(persisted.find((row) => row.user_id === users[0].id)?.reaction ?? null).toBe(to);
    expect(result.cacheControl).toBe('private, no-store');
  });

  it('survives reload/new-token reads, returning only each verified viewer’s selection', async () => {
    await put('LIKE'); await put('UNLIKE', 1);
    const publicRead = await call('GET', `/products/${products[0]}/reactions`);
    expect(publicRead.body.data).toMatchObject({ like_count: 1, unlike_count: 1, user_reaction: null, viewer_id: null });
    const newSession = await call('GET', `/products/${products[0]}/reactions`, { token: token() });
    expect(newSession.body.data).toMatchObject({ like_count: 1, unlike_count: 1, user_reaction: 'LIKE', viewer_id: users[0].id });
    const anotherDevice = await call('GET', `/products/${products[0]}/reactions`, { token: token(1) });
    expect(anotherDevice.body.data).toMatchObject({ user_reaction: 'UNLIKE', viewer_id: users[1].id });
    expect(Object.keys(anotherDevice.body.data).sort()).toEqual(['like_count', 'product_id', 'unlike_count', 'user_reaction', 'viewer_id']);
  });

  it('serializes duplicate and opposing requests for one user/product without duplicate rows or drift', async () => {
    const duplicateLikes = await Promise.all(Array.from({ length: 16 }, () => put('LIKE')));
    expect(duplicateLikes.every((result) => result.status === 200)).toBe(true);
    expect(await rows()).toHaveLength(1);
    await Promise.all(Array.from({ length: 18 }, (_, index) => put(index % 3 === 0 ? null : index % 2 ? 'LIKE' : 'UNLIKE')));
    // A final absolute set establishes a deterministic last write.
    await put('UNLIKE');
    expect(await rows()).toHaveLength(1);
    expect((await call('GET', `/products/${products[0]}/reactions`)).body.data).toMatchObject({ like_count: 0, unlike_count: 1 });
    await put(null); await put(null);
    expect(await rows()).toHaveLength(0);
    expect((await call('GET', `/products/${products[0]}/reactions`)).body.data).toMatchObject({ like_count: 0, unlike_count: 0 });
  });

  it('counts many concurrent distinct users correctly and keeps another product isolated', async () => {
    const results = await Promise.all([put('LIKE', 0), put('LIKE', 1), put('UNLIKE', 2), put('UNLIKE', 0, 1)]);
    expect(results.every((result) => result.status === 200)).toBe(true);
    const batch = await call('GET', `/products/reactions?ids=${products[0]},${products[1]},${products[0]}`, { token: token() });
    expect(batch.status).toBe(200); // Literal /reactions cannot be swallowed by /:id.
    expect(batch.body.data).toHaveLength(2);
    expect(batch.body.data).toEqual(expect.arrayContaining([
      expect.objectContaining({ product_id: products[0], like_count: 2, unlike_count: 1, user_reaction: 'LIKE' }),
      expect.objectContaining({ product_id: products[1], like_count: 0, unlike_count: 1, user_reaction: 'UNLIKE' }),
    ]));
  });

  it('enforces uniqueness at the database boundary even when bypassing the API', async () => {
    await put('LIKE');
    await expect(withFreshTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.productLike.create({ data: {
      user_id: users[0].id, product_id: products[0], tenant_id: tenants[0], reaction: 'UNLIKE',
    } }))).rejects.toMatchObject({ code: 'P2002' });
    expect(await rows()).toHaveLength(1);
  });

  it('reuses the legacy like endpoints without counting unlikes as likes or deleting an unlike', async () => {
    const url = `/show-love/products/${products[0]}/like`;
    expect((await call('POST', url, { token: token() })).status).toBe(201);
    expect(await productLikeCount(products[0])).toBe(1);
    await put('UNLIKE');
    expect(await productLikeCount(products[0])).toBe(0);
    await call('DELETE', url, { token: token() });
    expect((await rows())[0].reaction).toBe('UNLIKE');
    await call('POST', url, { token: token() });
    await call('DELETE', url, { token: token() });
    expect(await rows()).toHaveLength(0);
  });

  it('uses one aggregate query for a whole listing, after the shared catalog cache, with no viewer leakage', async () => {
    const url = `/products?vendorId=${users[3].id}`;
    const before = await call('GET', url);
    expect(before.status).toBe(200);
    expect(before.body.data).toHaveLength(2);
    await put('LIKE');
    const statements: string[] = [];
    registerPoolQueryHook((_duration, sql) => { statements.push(sql); });
    const after = await call('GET', url, { token: token() });
    registerPoolQueryHook(null);
    expect(after.body.data.find((product: any) => product.id === products[0]).reactions).toMatchObject({ like_count: 1, user_reaction: 'LIKE' });
    expect(statements.filter((sql) => /LEFT JOIN product_likes/.test(sql))).toHaveLength(1);
    const guest = await call('GET', url);
    expect(guest.body.data.find((product: any) => product.id === products[0]).reactions).toMatchObject({ like_count: 1, user_reaction: null, viewer_id: null });
    const detailUrl = `/products/${products[0]}`;
    const detail = await call('GET', detailUrl);
    expect(detail.body.data.reactions).toMatchObject({ like_count: 1, unlike_count: 0 });
    await put('UNLIKE');
    const updatedDetail = await call('GET', detailUrl);
    expect(updatedDetail.body.data.reactions).toMatchObject({ like_count: 0, unlike_count: 1 });
    const recommendations = await call('GET', `/storefront/products/${products[1]}/also-viewed`, { token: token() });
    expect(recommendations.status).toBe(200);
    expect(recommendations.body.data.find((product: any) => product.id === products[0]).reactions).toMatchObject({ like_count: 0, unlike_count: 1, user_reaction: 'UNLIKE' });
  });

  it('rejects guests, bad tokens, impersonation fields, mismatched tenants and non-public products', async () => {
    const url = `/products/${products[0]}/reaction`;
    expect((await call('PUT', url, { body: { reaction: 'LIKE' } })).status).toBe(401);
    expect((await call('PUT', url, { token: 'forged-token', body: { reaction: 'LIKE' } })).status).toBe(401);
    expect((await call('PUT', url, { token: token(), body: { reaction: 'LIKE', userId: users[1].id } })).status).toBe(400);
    expect((await call('PUT', url, { token: token(), body: { reaction: 'LIKE' }, headers: { 'x-tenant-id': String(tenants[1]) } })).status).toBe(403);
    expect((await put('LIKE', 0, 2)).status).toBe(404);
    expect((await call('GET', `/products/${products[2]}/reactions`)).status).toBe(404);
    expect((await call('PUT', '/products/2147483647/reaction', { token: token(), body: { reaction: 'LIKE' } })).status).toBe(404);
    expect(await rows()).toHaveLength(0);
  });

  it('scopes writes to the account’s stored tenant and does not expose other tenants’ reaction rows', async () => {
    await put('LIKE'); await put('UNLIKE', 1);
    const persisted = await rows();
    expect(persisted.find((row) => row.user_id === users[0].id)?.tenant_id).toBe(tenants[0]);
    const ownContext = { ...TEST_SUPER_CONTEXT, tenantId: tenants[0], userId: users[0].id, platformRole: 'CUSTOMER' };
    const visible = await withFreshTenantContext(ownContext, (tx) => tx.productLike.findMany({ where: { product_id: products[0] } }));
    expect(visible.map((row) => row.user_id)).toEqual([users[0].id]);
    await expect(runWithTenantContext(ownContext, () => setProductReaction(users[1].id, products[0], 'LIKE'))).rejects.toMatchObject({ statusCode: 403 });
    // Public aggregate totals deliberately include both tenants, even nested
    // inside a tenant transaction (fresh explicit read context).
    const global = await withFreshTenantContext(ownContext, () => getProductReactions([products[0]], users[0].id));
    expect(global[0]).toMatchObject({ like_count: 1, unlike_count: 1 });
  });

  it('upgrades a like-only table without losing likes and rolls back without turning unlikes into likes', async () => {
    const { default: pg } = await import('pg');
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    const schema = `reaction_migration_${uniq().replaceAll('-', '_')}`;
    const migration = fs.readFileSync(path.resolve(__dirname, '../prisma/migrations/20261027120000_product_reactions/migration.sql'), 'utf8');
    const rollback = fs.readFileSync(path.resolve(__dirname, '../scripts/rollback-product-reactions.sql'), 'utf8');
    await client.connect();
    try {
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET search_path TO "${schema}"`);
      await client.query('CREATE TABLE product_likes (user_id integer NOT NULL, product_id integer NOT NULL, UNIQUE (user_id, product_id))');
      await client.query('INSERT INTO product_likes (user_id, product_id) VALUES (1, 7), (2, 7)');
      await client.query(migration); await client.query(migration);
      expect((await client.query('SELECT reaction FROM product_likes')).rows).toEqual([{ reaction: 'LIKE' }, { reaction: 'LIKE' }]);
      await client.query("UPDATE product_likes SET reaction = 'UNLIKE' WHERE user_id = 2");
      await client.query(rollback);
      expect((await client.query('SELECT * FROM product_likes')).rows).toEqual([{ user_id: 1, product_id: 7 }]);
      // Both the migration and rollback are safe to rerun.
      await client.query(rollback); await client.query(migration);
      expect((await client.query('SELECT reaction FROM product_likes')).rows).toEqual([{ reaction: 'LIKE' }]);
    } finally {
      await client.query('SET search_path TO public');
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await client.end();
    }
  });

  it('defaults historical likes to LIKE and the additive migration can be applied repeatedly', async () => {
    await withFreshTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.productLike.create({ data: {
      user_id: users[0].id, product_id: products[0], tenant_id: tenants[0],
    } }));
    const migration = fs.readFileSync(path.resolve(__dirname, '../prisma/migrations/20261027120000_product_reactions/migration.sql'), 'utf8');
    // Use the application owner connection for DDL (not the runtime role).
    const { default: pg } = await import('pg');
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try { await client.query(migration); await client.query(migration); }
    finally { await client.end(); }
    expect((await rows())[0].reaction).toBe('LIKE');
    expect((await call('GET', `/products/${products[0]}/reactions`)).body.data).toMatchObject({ like_count: 1, unlike_count: 0 });
  });
});
