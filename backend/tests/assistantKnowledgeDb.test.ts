import { signAccessToken } from '../src/utils/token.js';
import { expect } from 'vitest';
import { beforeAllDb, afterAllDb, describeDb, itDb, tenantPrisma, uniq, TEST_TENANT_CONTEXT } from './dbGate.js';
import { runWithTenantContext } from '../src/config/database.js';
import { retrieveKnowledge, contentReference } from '../src/services/assistantKnowledge.service.js';
import { publicAssistantTurn, assistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { history } from '../src/services/aiAgent.service.js';
import { executePlan } from '../src/services/aiAgentRuntime.service.js';

const db = tenantPrisma();
const tag = `assistant-${uniq()}`;
let customer: number, other: number, vendor: number, product: number, service: number, free: number, paid: number, topic: number, reply: number, post: number, secret: number, order: number, category: number;
const users: number[] = [];
const products: number[] = [];

describeDb('assistant real PostgreSQL retrieval and boundaries', () => {
  beforeAllDb(async () => {
    const customerRole = await db.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
    const vendorRole = await db.role.findUniqueOrThrow({ where: { name: 'VENDOR' } });
    for (const [index, role] of [customerRole, customerRole, vendorRole].entries()) {
      const user = await db.user.create({ data: { tenant_id: 1, email: `${tag}-${index}@example.test`, password_hash: 'not-a-login-hash', first_name: 'Assistant fixture', last_name: String(index), role_id: role.id, account_status: 'ACTIVE' } });
      users.push(user.id);
    }
    [customer, other, vendor] = users;
    await db.vendorProfile.create({ data: { tenant_id: 1, user_id: vendor, business_name: tag, what_are_you_selling: 'Shoes and website services', vendor_type: 'GENERAL' } });
    category = (await db.productCategory.create({ data: { tenant_id: 1, name: tag, slug: tag } })).id;
    for (const [index, price] of [40000, 75000, 10000, 0, 0].entries()) {
      const row = await db.product.create({ data: { tenant_id: 1, vendor_id: vendor, category_id: category, name: `${tag} ${index === 2 ? 'website developer' : 'shoes'}`, slug: `${tag}-${index}`, description: 'Real fixture description.', price, stock: 8, status: 'ACTIVE', product_type: index === 2 ? 'SERVICE' : index > 2 ? 'COMMUNITY' : 'PHYSICAL', images: ['/brand/wmpc-ai-agent.png'] } });
      products.push(row.id);
    }
    [product, , service, free, paid] = products;
    await db.communityProduct.create({ data: { tenant_id: 1, product_id: free, access_type: 'FREE' } });
    await db.communityProduct.create({ data: { tenant_id: 1, product_id: paid, access_type: 'PAID' } });
    post = (await db.communityPost.create({ data: { tenant_id: 1, product_id: free, author_id: customer, title: tag, body: 'Public community evidence.' } })).id;
    secret = (await db.communityPost.create({ data: { tenant_id: 1, product_id: paid, author_id: customer, title: tag, body: 'Private paid community secret.' } })).id;
    const forumCategory = await db.forumCategory.create({ data: { tenant_id: 1, name: tag, slug: tag } });
    topic = (await db.forumTopic.create({ data: { tenant_id: 1, category_id: forumCategory.id, author_id: customer, title: tag, slug: tag, body: 'A real public forum discussion.' } })).id;
    reply = (await db.forumPost.create({ data: { tenant_id: 1, topic_id: topic, author_id: customer, body: 'Exact reply evidence.' } })).id;
    await db.page.create({ data: { tenant_id: 2, slug: `${tag}-page`, title: tag, status: 'PUBLISHED', blocks: { create: { tenant_id: 2, type: 'TEXT', position: 0, config: { body: 'Published CMS source evidence.' } } } } });
    await db.page.create({ data: { tenant_id: 1, slug: `${tag}-draft`, title: tag, status: 'DRAFT' } });
    for (const [suffix, status, published_at] of [['live', 'PUBLISHED', null], ['scheduled', 'PUBLISHED', new Date('2099-01-01')], ['draft', 'DRAFT', null]] as const) {
      await db.blogPost.create({ data: { tenant_id: 1, author_id: customer, title: tag, slug: `${tag}-${suffix}`, status, published_at, body: `Blog ${suffix} source evidence.` } });
    }
    await db.helpArticle.create({ data: { tenant_id: 1, slug: tag, title: tag, body: `Published help source. fixturehelp${customer}`, is_published: true } });
    await db.faqItem.create({ data: { tenant_id: 1, question: tag, answer: `Published FAQ source. fixturefaq${customer}`, is_published: true } });
    order = (await db.order.create({ data: { tenant_id: 1, customer_id: customer, vendor_id: vendor, order_number: `WMPC-${tag}`, subtotal: 40000, total_amount: 40000, payment_method: 'WALLET', status: 'PENDING' } })).id;
  }, 30000);

  afterAllDb(async () => {
    await db.aiCopilotMessage.deleteMany({ where: { session: { user_id: { in: users } } } });
    await db.aiCopilotSession.deleteMany({ where: { user_id: { in: users } } });
    await db.order.deleteMany({ where: { id: order } });
    await db.forumCategory.deleteMany({ where: { slug: tag } });
    await db.page.deleteMany({ where: { slug: { startsWith: tag } } });
    await db.blogPost.deleteMany({ where: { slug: { startsWith: tag } } });
    await db.helpArticle.deleteMany({ where: { slug: tag } });
    await db.faqItem.deleteMany({ where: { question: tag } });
    await db.product.deleteMany({ where: { id: { in: products } } });
    await db.productCategory.deleteMany({ where: { id: category } });
    await db.user.deleteMany({ where: { id: { in: users } } });
  });

  itDb('retrieves CMS blocks across public tenants but not drafts', async () => {
    expect((await retrieveKnowledge('', { type: 'page', key: `${tag}-page` }))[0].body).toContain('Published CMS source');
    expect(await retrieveKnowledge('', { type: 'page', key: `${tag}-draft` })).toEqual([]);
  });
  itDb('enforces blog publication and scheduled date visibility', async () => {
    expect((await retrieveKnowledge('', { type: 'blog', key: `${tag}-live` }))[0].body).toContain('Blog live');
    for (const suffix of ['scheduled', 'draft']) expect(await retrieveKnowledge('', { type: 'blog', key: `${tag}-${suffix}` })).toEqual([]);
  });
  itDb('resolves exact forum topics and individual replies', async () => {
    expect((await retrieveKnowledge('', { type: 'forum', key: String(topic) }))[0].body).toContain('real public forum');
    expect((await retrieveKnowledge('', { type: 'reply', key: String(reply) }))[0].body).toBe('Exact reply evidence.');
    expect(contentReference(`/forum/${topic}#post-${reply}`)).toEqual({ type: 'reply', key: String(reply), parentKey: String(topic) });
  });
  itDb('allows free community posts, never paid/private community text', async () => {
    expect((await retrieveKnowledge('', { type: 'community', key: String(post) }))[0].body).toBe('Public community evidence.');
    expect(await retrieveKnowledge('', { type: 'community', key: String(secret) })).toEqual([]);
  });
  itDb('searches actual help and FAQ records', async () => {
    const sources = await retrieveKnowledge(tag);
    // Exact sources can be crowded out by the bounded mixed result limit;
    // separate lookup word ensures both help records are retrieved.
    expect(sources.length).toBeGreaterThan(0);
    expect((await retrieveKnowledge(`fixturehelp${customer}`)).some(row => row.type === 'help')).toBe(true);
    expect((await retrieveKnowledge(`fixturefaq${customer}`)).some(row => row.type === 'faq')).toBe(true);
  });
  itDb('retrieves actual active categories with published products', async () => {
    const result = await retrieveKnowledge('categories');
    expect(result.some(row => row.type === 'category' && row.id === category)).toBe(true);
  });
  itDb('uses actual product vendor, price, category and stock', async () => {
    const answer = await publicAssistantTurn(`Who sells this item? /products/${product}`);
    expect(answer.answer).toContain(tag);
    expect(answer.answer).toContain('40000');
    const source = (await retrieveKnowledge('', { type: 'product', key: String(product) }))[0];
    expect(source.body).toContain('Stock: 8');
  });
  itDb('applies follow-up budget to actual catalogue rows', async () => {
    const result = await publicAssistantTurn('under ₦50,000', [`Find ${tag} shoes`]);
    expect(result.grounding.source).toBe('discovery.public');
    expect(result.groups.products.some(row => row.id === product)).toBe(true);
    expect(result.groups.products.find(row => row.id === product)?.image).toBe('/brand/wmpc-ai-agent.png');
    expect(result.groups.products.every(row => Number(row.price) <= 50000)).toBe(true);
  });
  itDb('retrieves actual services without returning product cards', async () => {
    const result = await publicAssistantTurn(`Find ${tag} website developer services`);
    expect(result.groups.services.some(row => row.id === service)).toBe(true);
    expect(result.groups.products).toEqual([]);
  });
  itDb('guest cannot retrieve an order by reference', async () => {
    const result = await publicAssistantTurn(`Track my order ${order}`);
    expect(result.answer).toContain('Sign in');
    expect(result.groups.orders).toBeUndefined();
  });
  itDb('actual order tool scopes customer lookups even for another order ID', async () => {
    for (const [userId, count] of [[customer, 1], [other, 0]]) {
      const results = await executePlan({ intent: 'find_orders', confidence: 1, requiresApproval: false, steps: [{ tool: 'orders.find', args: { orderId: order } }] }, { userId, role: 'CUSTOMER' });
      expect(results[0].status).toBe('COMPLETED');
      expect(results[0].data).toHaveLength(count);
    }
  });
  itDb('refuses another customer’s conversation history and follow-up turn', async () => {
    const result = await assistantTurn({ userId: customer, roleName: 'CUSTOMER', message: 'Hello' });
    await expect(history(result.sessionId!, other)).rejects.toMatchObject({ statusCode: 404 });
    await expect(assistantTurn({ userId: other, roleName: 'CUSTOMER', sessionId: result.sessionId, message: 'under 50000' })).rejects.toMatchObject({ statusCode: 404 });
  });
  if (process.env.WMPC_RUN_HTTP_TESTS === '1') {
    const base = process.env.WMPC_TEST_API_URL ?? 'http://127.0.0.1:5000/api/v1';
    function token(userId: number) { return signAccessToken({ tokenVersion: 0, userId, email: 'synthetic@example.test', roleId: 9001, roleName: 'CUSTOMER' }); }
    async function request(path: string, userId?: number, body?: unknown) {
      return fetch(`${base}${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(userId ? { Authorization: `Bearer ${token(userId)}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    }
    itDb('HTTP guests are rejected by authenticated assistant routes', async () => {
      expect((await request('/ai/assistant/turn', undefined, { message: 'Track my order' })).status).toBe(401);
      expect((await request('/ai/assistant/sessions')).status).toBe(401);
    });
    itDb('HTTP customer receives only their actual order status', async () => {
      const owned = await request('/ai/assistant/turn', customer, { message: `Track my order ${order}` });
      expect(owned.status).toBe(200);
      const ownerData = (await owned.json()).data;
      expect(ownerData.groups.orders).toHaveLength(1);
      expect(ownerData.answer).toContain('PENDING');
      const forbidden = await request('/ai/assistant/turn', other, { message: `Track my order ${order}` });
      expect(forbidden.status).toBe(200);
      const data = (await forbidden.json()).data;
      expect(data.groups.orders ?? []).toEqual([]);
      expect(data.answer).not.toContain(`WMPC-${tag}`);
    }, 30000);
    itDb('HTTP session and message history remain owner-only', async () => {
      const response = await request('/ai/assistant/turn', customer, { message: 'Hello' });
      expect(response.status).toBe(200);
      const sessionId = (await response.json()).data.sessionId;
      expect((await request(`/ai/assistant/sessions/${sessionId}`, other)).status).toBe(404);
      expect((await request('/ai/assistant/turn', other, { sessionId, message: 'Find shoes' })).status).toBe(404);
    });
  }

  itDb('keeps tenant boundaries for private order reads', async () => {
    const results = await runWithTenantContext({ ...TEST_TENANT_CONTEXT, tenantId: 2, userId: customer }, () => executePlan({ intent: 'find_orders', confidence: 1, requiresApproval: false, steps: [{ tool: 'orders.find', args: { orderId: order } }] }, { userId: customer, role: 'CUSTOMER' }));
    expect(results[0].data).toEqual([]);
  });
});
