/**
 * Homepage Builder on a real database: drafts stay private, publishing changes
 * the public homepage, versions restore, schedules run and only permitted
 * staff can change anything.
 */
import { afterAll, expect, it } from 'vitest';
import type { Server } from 'node:http';
import express from 'express';
import { beforeAllDb, describeDb, tenantPrisma } from './dbGate.js';
import { signAccessToken } from '../src/utils/token.js';

describeDb('homepage builder on a real database', () => {
  const prisma = tenantPrisma();
  const tag = `hb${Date.now()}`;
  const tokens: Record<string, string> = {};
  const ids: Record<string, number> = {};
  let server: Server;
  let url = '';
  let clearCache: () => void;
  let runSchedule: (now?: Date) => Promise<{ published: boolean; reverted: boolean }>;

  beforeAllDb(async () => {
    const tenant = await prisma.tenant.upsert({ where: { slug: 'wmpc' }, update: {}, create: { name: 'WMPC', slug: 'wmpc', domain: 'localhost', status: 'ACTIVE' } });
    for (const roleName of ['SUPER_ADMIN', 'ADMIN', 'VENDOR', 'CUSTOMER']) {
      const role = await prisma.role.upsert({ where: { name: roleName }, update: {}, create: { name: roleName } });
      const user = await prisma.user.create({ data: { email: `${roleName}-${tag}@home.test`, first_name: 'Home', last_name: roleName, password_hash: 'x', role_id: role.id, tenant_id: tenant.id, email_verified: true } });
      ids[roleName] = user.id;
      tokens[roleName] = signAccessToken({ userId: user.id, email: user.email, roleId: role.id, roleName, tokenVersion: 0 });
    }
    await prisma.permission.deleteMany({ where: { resource: 'homepage' } });
    await prisma.builderDocument.deleteMany({ where: { vendor_id: null, OR: [{ kind: 'HOME', slug: 'wmpc-homepage' }, { slug: { startsWith: 'page:' } }, { slug: { startsWith: 'slider:' } }] } });
    await prisma.builderComponent.deleteMany({ where: { category: 'homepage-section' } });
    if (!(await prisma.homepage.findFirst({ where: { template: 'MARKETPLACE' } }))) {
      await prisma.homepage.create({ data: { name: `Marketplace ${tag}`, template: 'MARKETPLACE', is_default: true } });
    }
    await prisma.product.create({ data: { vendor_id: ids.VENDOR!, tenant_id: tenant.id, name: `Real lamp ${tag}`, slug: `real-lamp-${tag}`, price: 5000, stock: 3, status: 'ACTIVE', is_featured: true } });
    await prisma.product.create({ data: { vendor_id: ids.VENDOR!, tenant_id: tenant.id, name: `Draft lamp ${tag}`, slug: `draft-lamp-${tag}`, price: 5000, stock: 3, status: 'DRAFT', is_featured: true } });

    const service = await import('../src/services/homepageBuilder.service.js');
    clearCache = service.clearPublicLayoutCache;
    runSchedule = service.runHomepageSchedule;
    const app = express();
    app.use(express.json());
    app.use((await import('../src/middleware/tenant.middleware.js')).tenantMiddleware);
    app.use((await import('../src/middleware/databaseContext.middleware.js')).databaseContextMiddleware);
    app.use('/api/v1', (await import('../src/routes/index.js')).router);
    app.use((await import('../src/middleware/errorHandler.js')).globalErrorHandler);
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/v1`;
  }, 120_000);
  afterAll(() => { server?.close(); });

  const api = async (who: string | null, method: string, path: string, body?: unknown) => {
    const res = await fetch(url + path, {
      method, headers: { 'content-type': 'application/json', 'x-tenant-id': 'wmpc', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    const json = JSON.parse(text) as { data?: any; error?: { code?: string }; code?: string };
    return { status: res.status, data: json.data, code: json.error?.code ?? json.code, text };
  };
  const base = '/admin/homepage-builder';
  const publicHome = async () => { clearCache(); return (await api(null, 'GET', '/storefront/homepage')).data; };
  const titles = async () => ((await publicHome()).layout?.sections ?? []).map((s: { settings: { title?: string } }) => s.settings.title).filter(Boolean);
  const text = (id: string, title: string, extra: object = {}) => ({ id, type: 'text', settings: { title }, ...extra });

  it('keeps drafts private, publishes, restores, schedules and enforces permissions', async () => {
    for (const who of ['VENDOR', 'CUSTOMER', 'ADMIN']) expect((await api(who, 'GET', base)).status).toBe(403);
    expect((await api(null, 'GET', base)).status).toBe(401);

    // The first draft mirrors the current homepage.
    const start = await api('SUPER_ADMIN', 'GET', base);
    expect(start.status, start.text).toBe(200);
    expect(start.data.published).toBe(false);
    expect(start.data.draft.sections.map((s: { type: string }) => s.type)).toEqual(expect.arrayContaining(['hero', 'trust', 'topVendors']));

    const save = (revision: number, sections: object[], who = 'SUPER_ADMIN') => api(who, 'PUT', `${base}/draft`, { revision, layout: { version: 1, sections, theme: { font: 'serif', brandColor: '#1a4f8b' }, page: { seo: { title: `Home ${tag}` } } } });
    for (const bad of [
      { id: 'x', type: 'text', settings: { buttonUrl: 'javascript:alert(1)' } },
      { id: 'x', type: 'text', settings: { buttonUrl: '//evil.test' } },
      { id: 'x', type: 'banners', settings: { items: [{ imageUrl: 'data:image/svg+xml,x' }] } },
      { id: 'x', type: 'text', style: { background: 'red;}body{' } },
      { id: 'x', type: 'html' },
    ]) expect((await save(0, [bad])).code).toBe('INVALID_LAYOUT');

    const products = { id: 'picks', type: 'productList', settings: { title: 'Picks', source: 'featured', limit: 24 } };
    expect((await save(0, [text('a', `First ${tag}`), products, text('h', 'Hidden', { hidden: true }), text('later', 'Later', { startsAt: '2099-01-01T00:00:00.000Z' })])).status).toBe(200);
    expect((await save(0, [])).code).toBe('DRAFT_CHANGED');
    expect((await publicHome()).layout).toBeUndefined();
    // Saved drafts are read back from the database.
    expect((await api('SUPER_ADMIN', 'GET', base)).data.draft.sections[0].settings.title).toBe(`First ${tag}`);
    const preview = await api('SUPER_ADMIN', 'POST', `${base}/preview`, { layout: (await api('SUPER_ADMIN', 'GET', base)).data.draft });
    const names = preview.data.data.picks.map((p: { name: string }) => p.name);
    expect(names).toContain(`Real lamp ${tag}`);
    expect(names).not.toContain(`Draft lamp ${tag}`);

    // White menu text must stay readable on a custom bar colour.
    const light = await api('SUPER_ADMIN', 'PUT', `${base}/draft`, { revision: 1, layout: { version: 1, header: { navBackground: '#ffffff' }, sections: [] } });
    expect(light.status).toBeGreaterThanOrEqual(400);
    // The site style takes listed values only, and a colour white text can be read on.
    for (const theme of [{ brandColor: '#ffee00' }, { brandColor: 'red;}' }, { font: 'comic' }]) {
      expect((await api('SUPER_ADMIN', 'PUT', `${base}/draft`, { revision: 1, layout: { version: 1, theme, sections: [] } })).code).toBe('INVALID_LAYOUT');
    }
    const first = await api('SUPER_ADMIN', 'POST', `${base}/publish`, { revision: 1 });
    expect(first.status, first.text).toBe(200);
    expect(await titles()).toEqual([`First ${tag}`, 'Picks']);
    expect((await publicHome()).layout.page.seo.title).toBe(`Home ${tag}`);
    // Published for every page along with the header and footer.
    expect((await publicHome()).chrome.theme).toMatchObject({ font: 'serif', brandColor: '#1a4f8b' });

    // An Admin can do only what the Super Admin grants.
    expect((await api('ADMIN', 'PUT', `${base}/admin-access`, { edit: true, publish: true })).status).toBe(403);
    expect((await api('SUPER_ADMIN', 'PUT', `${base}/admin-access`, { edit: true, publish: false })).status).toBe(200);
    expect((await save(1, [text('a', `Second ${tag}`)], 'ADMIN')).status).toBe(200);
    expect((await api('ADMIN', 'POST', `${base}/publish`, { revision: 2 })).status).toBe(403);
    expect((await publicHome()).chrome.header).toMatchObject({ searchPosition: 'inline', showCart: true, showAccount: true });
    const marketplace = await prisma.homepage.findFirstOrThrow({ where: { template: 'MARKETPLACE' } });
    expect((await api('ADMIN', 'PUT', `/storefront/homepages/${marketplace.id}/activate`)).status).toBe(403);
    expect(await titles()).toEqual([`First ${tag}`, 'Picks']);
    // The general document routes cannot reach the homepage layout.
    const doc = await prisma.builderDocument.findFirstOrThrow({ where: { kind: 'HOME', slug: 'wmpc-homepage' } });
    expect((await api('ADMIN', 'GET', `/builder/documents/${doc.id}`)).status).toBe(404);
    expect((await api('ADMIN', 'POST', `/builder/documents/${doc.id}/publish`)).status).toBe(404);

    expect((await api('SUPER_ADMIN', 'POST', `${base}/publish`, { revision: 2 })).status).toBe(200);
    expect(await titles()).toEqual([`Second ${tag}`]);
    const versions = (await api('SUPER_ADMIN', 'GET', `${base}/versions`)).data;
    expect(versions.map((v: { version: number }) => v.version)).toEqual([2, 1]);
    expect((await api('ADMIN', 'POST', `${base}/versions/${versions[1].id}/restore`, { publish: true })).status).toBe(403);
    expect((await api('SUPER_ADMIN', 'POST', `${base}/versions/${versions[1].id}/restore`, { publish: true })).status).toBe(200);
    expect(await titles()).toEqual([`First ${tag}`, 'Picks']);

    // Schedule: publishes the saved copy on time, then switches back.
    const revision = (await api('SUPER_ADMIN', 'GET', base)).data.revision;
    expect((await save(revision, [text('a', `Sale ${tag}`)])).status).toBe(200);
    const publishAt = new Date(Date.now() + 60_000);
    const revertAt = new Date(Date.now() + 120_000);
    expect((await api('SUPER_ADMIN', 'POST', `${base}/schedule`, { revision: revision + 1, publishAt: new Date(Date.now() - 1000).toISOString() })).code).toBe('INVALID_SCHEDULE');
    expect((await api('SUPER_ADMIN', 'POST', `${base}/schedule`, { revision: revision + 1, publishAt: publishAt.toISOString(), revertAt: revertAt.toISOString() })).status).toBe(200);
    expect(await runSchedule()).toEqual({ published: false, reverted: false });
    const [one, two] = await Promise.all([runSchedule(publishAt), runSchedule(publishAt)]);
    expect([one.published, two.published].filter(Boolean)).toHaveLength(1);
    expect(await titles()).toEqual([`Sale ${tag}`]);
    expect((await runSchedule(revertAt)).reverted).toBe(true);
    expect(await titles()).toEqual([`First ${tag}`, 'Picks']);

    // Every data-backed section type runs against the real schema.
    const host = await prisma.user.findUniqueOrThrow({ where: { id: ids.VENDOR } });
    const stream = await prisma.liveStream.create({ data: { vendor_id: host.id, tenant_id: host.tenant_id, title: `Live ${tag}`, status: 'SCHEDULED', scheduled_at: new Date(Date.now() + 3_600_000) } });
    const event = await prisma.event.create({ data: { vendor_id: host.id, tenant_id: host.tenant_id, title: `Event ${tag}`, slug: `event-${tag}`, status: 'PUBLISHED', start_time: new Date(Date.now() + 3_600_000), end_time: new Date(Date.now() + 7_200_000) } });
    const sources = ['manual', 'featured', 'newest', 'trending', 'bestSelling', 'flash', 'deals', 'digital', 'automotive', 'services', 'courses', 'communities'];
    const all = await api('SUPER_ADMIN', 'POST', `${base}/preview`, { layout: { version: 1, sections: [
      ...sources.map((source) => ({ id: source, type: 'productList', settings: { source, limit: 24 } })),
      { id: 'vendors', type: 'vendorList' }, { id: 'categories', type: 'categoryList' },
      { id: 'streams', type: 'liveStreams', settings: { limit: 24 } }, { id: 'events', type: 'eventList', settings: { limit: 24 } },
    ] } });
    expect(all.status, all.text).toBe(200);
    expect(all.data.data.streams.map((s: { id: number }) => s.id)).toContain(stream.id);
    expect(all.data.data.events.map((e: { id: number }) => e.id)).toContain(event.id);

    // Homepage templates are out of reach of the general component routes.
    const own = await api('SUPER_ADMIN', 'POST', `${base}/templates`, { name: 'Guarded', section: text('g', 'Guarded') });
    expect((await api('ADMIN', 'DELETE', `/builder/components/${own.data.id}`)).status).not.toBe(200);
    expect(await prisma.builderComponent.count({ where: { id: own.data.id } })).toBe(1);
    expect((await api('ADMIN', 'GET', '/builder/components')).text).not.toContain('Guarded');

    // Reusable section templates.
    const saved = await api('SUPER_ADMIN', 'POST', `${base}/templates`, { name: 'Promo', section: text('t', 'Promo block', { hidden: true }) });
    expect(saved.data.section.hidden).toBe(false);
    expect((await api('SUPER_ADMIN', 'POST', `${base}/templates`, { name: 'Promo', section: text('t', 'x') })).code).toBe('TEMPLATE_EXISTS');
    expect((await api('SUPER_ADMIN', 'DELETE', `${base}/templates/${saved.data.id}`)).status).toBe(200);

    expect((await api('SUPER_ADMIN', 'POST', `${base}/unpublish`)).status).toBe(200);
    expect((await publicHome()).layout).toBeUndefined();
    const audit = (await api('SUPER_ADMIN', 'GET', `${base}/audit`)).data.map((a: { action: string }) => a.action);
    expect(audit).toEqual(expect.arrayContaining(['homepage_draft_saved', 'homepage_published', 'homepage_version_restored_live', 'homepage_scheduled_publish', 'homepage_scheduled_end', 'homepage_unpublished', 'homepage_admin_access_changed']));
  }, 180_000);

  it('fills every product section from non-demo listings and links to real pages', async () => {
    const seller = await prisma.user.findUniqueOrThrow({ where: { id: ids.VENDOR } });
    const profile = await prisma.vendorProfile.create({ data: { user_id: seller.id, tenant_id: seller.tenant_id, business_name: `Shop ${tag}`, what_are_you_selling: 'Lamps', is_verified: true } });
    const made: Record<string, number> = {};
    const listing = async (key: string, extra: object = {}) => {
      made[key] = (await prisma.product.create({ data: { vendor_id: seller.id, tenant_id: seller.tenant_id, name: `${key} ${tag}`, slug: `${key}-${tag}`, price: 9000, stock: 4, status: 'ACTIVE', published_at: new Date(), ...extra } })).id;
    };
    await listing('featured', { is_featured: true });
    await listing('demo', { is_featured: true, is_demo: true });
    await listing('trending');
    await listing('bestSelling');
    await listing('flash');
    await listing('deals', { sale_price: 7000 });
    await listing('endedDeal', { sale_price: 7000, promotion_ends_at: new Date(Date.now() - 1000) });
    await listing('digital', { product_type: 'DIGITAL' });
    await listing('services', { product_type: 'SERVICE' });
    await listing('courses', { product_type: 'COURSE' });
    await listing('communities', { product_type: 'COMMUNITY' });
    await listing('automotive');
    await listing('newest');
    await prisma.productView.createMany({ data: Array.from({ length: 40 }, () => ({ product_id: made.trending!, tenant_id: seller.tenant_id })) });
    await prisma.flashSale.create({ data: { product_id: made.flash!, tenant_id: seller.tenant_id, sale_price: 6000, original_price: 9000, starts_at: new Date(Date.now() - 60_000), ends_at: new Date(Date.now() + 3_600_000) } });
    await prisma.order.create({ data: {
      order_number: `T-${tag}`, customer_id: ids.CUSTOMER!, vendor_id: seller.id, tenant_id: seller.tenant_id, subtotal: 900_000, total_amount: 900_000, payment_method: 'WALLET', status: 'PAID',
      items: { create: [{ product_id: made.bestSelling!, tenant_id: seller.tenant_id, product_name: 'sold', quantity: 100, unit_price: 9000, total_price: 900_000 }] },
    } });
    await prisma.mobilityListing.create({ data: { product_id: made.automotive!, tenant_id: seller.tenant_id, listing_type: 'AUTOMOTIVE_PART', delivery_location: 'Lagos' } });

    const sources = ['featured', 'newest', 'trending', 'bestSelling', 'flash', 'deals', 'digital', 'services', 'courses', 'communities', 'automotive'];
    const res = await api('SUPER_ADMIN', 'POST', `${base}/preview`, { layout: { version: 1, sections: [
      ...sources.map((source) => ({ id: source, type: 'productList', settings: { source, limit: 24 } })),
      { id: 'manual', type: 'productList', settings: { source: 'manual', ids: [made.digital, made.demo, made.featured] } },
      { id: 'vendors', type: 'vendorList', settings: { source: 'manual', ids: [profile.id] } },
    ] } });
    expect(res.status, res.text).toBe(200);
    const data = res.data.data as Record<string, Array<{ id: number; url: string; price: number; wasPrice: number | null }>>;
    const has = (section: string, key: string) => data[section]!.some((card) => card.id === made[key]);
    for (const source of sources) {
      expect(has(source, source), source).toBe(true);
      expect(has(source, 'demo'), source).toBe(false);
    }
    expect(has('deals', 'endedDeal')).toBe(false);
    expect(data.manual!.map((card) => card.id)).toEqual([made.digital, made.featured]);
    expect(data.flash!.find((card) => card.id === made.flash)).toMatchObject({ price: 6000, wasPrice: 9000, url: `/products/${made.flash}` });
    // The store page is addressed by the seller's user id, not the profile id.
    expect(data.vendors![0]!.url).toBe(`/stores/${seller.id}`);
  }, 120_000);

  it('manages reusable sliders: assignment, scheduling, restore and permissions', async () => {
    const slide = (id: string, extra: object = {}) => ({ id, heading: `${id} ${tag}`, imageUrl: '/a.jpg', mobileImageUrl: '/a-phone.jpg', url: '/deals', ...extra });
    const key = 'slider:promo';
    const at = (path: string) => `${base}${path}?page=${key}`;
    const save = (revision: number, layout: object, who = 'SUPER_ADMIN', page = key) => api(who, 'PUT', `${base}/draft?page=${page}`, { revision, layout: { version: 1, name: 'Promo', ...layout } });
    const shown = async (address: string) => { clearCache(); return (await api(null, 'GET', `/storefront/homepage?sliders=${encodeURIComponent(address)}`)).data.sliders as Array<{ key: string; position: string; slides: Array<{ id: string; url: string; mobileImageUrl: string }> }>; };
    const pageBefore = await prisma.builderDocument.findMany({ where: { OR: [{ slug: 'wmpc-homepage' }, { slug: { startsWith: 'page:' } }] }, orderBy: { id: 'asc' } });

    await prisma.permission.deleteMany({ where: { resource: 'homepage' } });
    for (const who of ['VENDOR', 'CUSTOMER', 'ADMIN']) {
      expect((await api(who, 'GET', `${base}?list=sliders`)).status).toBe(403);
      expect((await save(0, { slides: [] }, who)).status).toBe(403);
    }
    for (const bad of [
      { slides: [slide('x', { url: 'javascript:alert(1)' })] },
      { slides: [slide('x', { headingColor: 'red;}' })] },
      { slides: [slide('x'), slide('x')] },
      { slides: [], placements: [{ page: '/dashboard/admin' }] },
      { slides: [], name: '' },
    ]) expect((await save(0, bad)).code).toBe('INVALID_LAYOUT');

    const slides = [
      slide('first', { campaign: { source: 'site', name: 'xmas sale' } }),
      slide('urgent', { priority: 5 }),
      slide('later', { startsAt: '2099-01-01T00:00:00.000Z' }),
      slide('over', { endsAt: '2001-01-01T00:00:00.000Z' }),
      slide('wip', { status: 'draft' }),
      slide('paused', { active: false }),
    ];
    expect((await save(0, { slides, placements: [{ page: '/about' }, { page: '/products?category=fashion', position: 'bottom' }, { page: '/stores/[vendorId]' }] })).status).toBe(200);
    expect(await shown('/about')).toEqual([]);
    expect((await api('SUPER_ADMIN', 'POST', at('/publish'), { revision: 1 })).status).toBe(200);

    // Only live slides, highest priority first, with tracking added to the link.
    const [about] = await shown('/about');
    expect(about!.slides.map((s) => s.id)).toEqual(['urgent', 'first']);
    expect(about!.slides[1]!.url).toBe('/deals?utm_source=site&utm_campaign=xmas%20sale');
    expect(about!.slides[0]!.mobileImageUrl).toBe('/a-phone.jpg');
    expect(JSON.stringify(about)).not.toContain(`wip ${tag}`);
    // Assignment by exact page, category and page type.
    expect(await shown('/contact')).toEqual([]);
    expect(await shown('/products')).toEqual([]);
    expect((await shown('/products?category=fashion'))[0]!.position).toBe('bottom');
    expect(await shown('/stores/12')).toHaveLength(1);
    // The slider is not readable as a page, or through the general document routes.
    expect((await api(null, 'GET', `/storefront/homepage?page=${key}`)).status).toBe(400);
    const doc = await prisma.builderDocument.findFirstOrThrow({ where: { slug: key } });
    expect((await api('SUPER_ADMIN', 'GET', `/builder/documents/${doc.id}`)).status).toBe(404);

    // A second slider on every page, alongside the first.
    expect((await save(0, { name: 'Everywhere', slides: [slide('global')], placements: [{ page: '*' }] }, 'SUPER_ADMIN', 'slider:global')).status).toBe(200);
    expect((await api('SUPER_ADMIN', 'POST', `${base}/publish?page=slider:global`, { revision: 1 })).status).toBe(200);
    expect((await shown('/about')).map((s) => s.key)).toEqual([key, 'slider:global']);
    expect((await shown('/')).map((s) => s.key)).toEqual(['slider:global']);
    expect(await shown('/checkout')).toEqual([]);
    expect(await shown('/dashboard/admin')).toEqual([]);

    // The same saved slider placed inside a page layout.
    const placed = { version: 1, sections: [{ id: 's1', type: 'slider', settings: { sliderKey: key } }], page: {} };
    const contact = await api('SUPER_ADMIN', 'POST', `${base}/preview?page=/contact`, { layout: placed });
    expect(contact.data.data.s1[0].slides).toHaveLength(2);

    // Grants apply to sliders as they do to pages.
    expect((await api('SUPER_ADMIN', 'PUT', `${base}/admin-access`, { edit: true, publish: false })).status).toBe(200);
    expect((await save(1, { slides: [slide('second')], placements: [{ page: '/about' }] }, 'ADMIN')).status).toBe(200);
    expect((await api('ADMIN', 'POST', at('/publish'), { revision: 2 })).status).toBe(403);
    expect((await api('ADMIN', 'POST', at('/unpublish'), { remove: true })).status).toBe(403);
    expect((await shown('/about'))[0]!.slides).toHaveLength(2);

    // Publish, restore the first version, then a scheduled change that ends.
    expect((await api('SUPER_ADMIN', 'POST', at('/publish'), { revision: 2 })).status).toBe(200);
    expect((await shown('/about'))[0]!.slides.map((s) => s.id)).toEqual(['second']);
    const versions = (await api('SUPER_ADMIN', 'GET', at('/versions'))).data;
    expect((await api('SUPER_ADMIN', 'POST', `${base}/versions/${versions[1].id}/restore?page=${key}`, { publish: true })).status).toBe(200);
    expect((await shown('/about'))[0]!.slides.map((s) => s.id)).toEqual(['urgent', 'first']);
    const revision = (await api('SUPER_ADMIN', 'GET', at(''))).data.revision;
    expect((await save(revision, { slides: [slide('timed')], placements: [{ page: '/about' }] })).status).toBe(200);
    const publishAt = new Date(Date.now() + 3_600_000);
    const revertAt = new Date(Date.now() + 7_200_000);
    expect((await api('SUPER_ADMIN', 'POST', at('/schedule'), { revision: revision + 1, publishAt: publishAt.toISOString(), revertAt: revertAt.toISOString() })).status).toBe(200);
    await runSchedule(new Date(publishAt.getTime() + 1000));
    expect((await shown('/about'))[0]!.slides.map((s) => s.id)).toEqual(['timed']);
    await runSchedule(new Date(revertAt.getTime() + 1000));
    expect((await shown('/about'))[0]!.slides.map((s) => s.id)).toEqual(['urgent', 'first']);

    // Listed, deleted, and gone from the site.
    const list = (await api('SUPER_ADMIN', 'GET', `${base}?list=sliders`)).data;
    expect(list.map((s: { name: string }) => s.name).sort()).toEqual(['Everywhere', 'Promo']);
    expect((await api('SUPER_ADMIN', 'POST', at('/unpublish'), { remove: true })).status).toBe(200);
    expect((await shown('/about')).map((s) => s.key)).toEqual(['slider:global']);
    expect((await api('SUPER_ADMIN', 'GET', at(''))).status).toBe(404);
    expect((await save(0, { slides: [] })).status).toBe(404);
    expect((await api('SUPER_ADMIN', 'POST', `${base}/unpublish?page=/about`, { remove: true })).code).toBe('INVALID_SLIDER');

    // No page layout was touched by any of this.
    expect(await prisma.builderDocument.findMany({ where: { OR: [{ slug: 'wmpc-homepage' }, { slug: { startsWith: 'page:' } }] }, orderBy: { id: 'asc' } })).toEqual(pageBefore);
  }, 60_000);

  it('edits other pages independently of the homepage and each other', async () => {
    const at = (path: string, page: string) => `${base}${path}?page=${encodeURIComponent(page)}`;
    const publicPage = async (page: string) => { clearCache(); return (await api(null, 'GET', `/storefront/homepage?page=${encodeURIComponent(page)}`)).data.layout; };
    const save = (page: string, revision: number, layout: object) => api('SUPER_ADMIN', 'PUT', at('/draft', page), { revision, layout: { version: 1, sections: [], page: {}, ...layout } });
    const publish = (page: string, revision: number) => api('SUPER_ADMIN', 'POST', at('/publish', page), { revision });
    const landing = `/pages/${tag}`;
    const homeBefore = (await api('SUPER_ADMIN', 'GET', base)).data;

    for (const bad of ['/dashboard/admin', '/vendor/products', '//evil.test', '/../x', 'about']) {
      expect((await api('SUPER_ADMIN', 'GET', at('', bad))).code, bad).toBe('INVALID_PAGE');
    }
    for (const who of ['VENDOR', 'CUSTOMER']) expect((await api(who, 'PUT', at('/draft', '/about'), {})).status).toBe(403);
    // Reading a page does not create anything for it.
    expect((await api('SUPER_ADMIN', 'GET', at('', '/shipping'))).data).toMatchObject({ revision: 0, published: false, canReplace: true });
    expect((await save('/checkout', 0, { page: { mode: 'replace' } })).code).toBe('INVALID_LAYOUT');
    expect((await save('/about', 0, { sections: [{ id: 'h', type: 'hero' }] })).code).toBe('INVALID_LAYOUT');
    // A shared title would replace every product's own; script addresses never save.
    expect((await save('/products/[id]', 0, { page: { seo: { title: 'One title' } } })).code).toBe('INVALID_LAYOUT');
    expect((await save('/shop', 0, { page: { seo: { image: 'javascript:alert(1)' } } })).status).toBe(400);

    expect((await save('/about', 0, { sections: [{ ...text('a', `About ${tag}`), placement: 'before' }] })).status).toBe(200);
    expect((await save(landing, 0, { page: { mode: 'replace', background: '#101010', hideFooter: true, seo: { title: 'Landing title' } }, sections: [text('l', `Landing ${tag}`)] })).status).toBe(200);
    expect(await publicPage('/about')).toBeNull();
    expect((await publish('/about', 1)).status).toBe(200);
    expect((await publish(landing, 1)).status).toBe(200);
    expect((await publicPage('/about')).sections[0]).toMatchObject({ placement: 'before', settings: { title: `About ${tag}` } });
    expect((await publicPage(landing)).page).toEqual({ mode: 'replace', background: '#101010', hideHeader: false, hideFooter: true, seo: { title: 'Landing title', description: '', image: '', noindex: false } });
    expect(await publicPage('/terms')).toBeNull();
    const homeAfter = (await api('SUPER_ADMIN', 'GET', base)).data;
    expect([homeAfter.revision, homeAfter.published]).toEqual([homeBefore.revision, homeBefore.published]);

    // History and versions belong to one page, and versions cannot cross pages.
    const versions = (await api('SUPER_ADMIN', 'GET', at('/versions', '/about'))).data;
    expect(versions.map((v: { version: number }) => v.version)).toEqual([1]);
    expect((await api('SUPER_ADMIN', 'POST', at(`/versions/${versions[0].id}/restore`, landing), { publish: true })).status).toBe(404);
    expect((await api('SUPER_ADMIN', 'GET', at('/audit', '/about'))).data.every((a: { changes: { page: string } }) => a.changes.page === '/about')).toBe(true);

    expect((await save('/about', 1, { sections: [text('a', `Sale ${tag}`)] })).status).toBe(200);
    const publishAt = new Date(Date.now() + 60_000);
    expect((await api('SUPER_ADMIN', 'POST', at('/schedule', '/about'), { revision: 2, publishAt: publishAt.toISOString() })).status).toBe(200);
    expect((await runSchedule(publishAt)).published).toBe(true);
    expect((await publicPage('/about')).sections[0].settings.title).toBe(`Sale ${tag}`);
    expect((await publicPage(landing)).sections[0].settings.title).toBe(`Landing ${tag}`);

    expect((await api('SUPER_ADMIN', 'POST', at('/unpublish', '/about'))).status).toBe(200);
    expect(await publicPage('/about')).toBeNull();
    expect((await publicPage(landing)).sections).toHaveLength(1);
    const listed = (await api('SUPER_ADMIN', 'GET', `${base}?list=pages`)).data;
    expect(listed.find((row: { page: string }) => row.page === landing)).toMatchObject({ published: true });

    // The general document routes cannot reach page layouts.
    const doc = await prisma.builderDocument.findFirstOrThrow({ where: { kind: 'PAGE', slug: `page:${landing}` } });
    expect((await api('ADMIN', 'GET', `/builder/documents/${doc.id}`)).status).toBe(404);
  }, 180_000);
});
