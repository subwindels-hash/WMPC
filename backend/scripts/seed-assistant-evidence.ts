/** Local, synthetic browser fixtures only; never production marketplace data. */
import fs from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { hashPassword } from '../src/utils/hash.js';
import { withFreshTenantContext } from '../src/config/database.js';
async function main() {
const url = new URL(process.env.DATABASE_URL ?? '');
if (process.env.NODE_ENV === 'production' || url.hostname !== '127.0.0.1' || url.port !== '55433' || url.pathname !== '/wmpc_local') throw new Error('Evidence fixtures require the isolated local test database');
const password = randomBytes(24).toString('base64url');
const passwordHash = await hashPassword(password);
await withFreshTenantContext({ tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'local.assistant-evidence' }, async db => {
const role = await db.role.findUniqueOrThrow({ where: { name: 'VENDOR' } });
const vendor = await db.user.upsert({ where: { email: 'assistant-browser-evidence@example.test' }, create: { tenant_id: 1, email: 'assistant-browser-evidence@example.test', password_hash: 'not-a-login-hash', first_name: 'Synthetic', last_name: 'Vendor', role_id: role.id, account_status: 'ACTIVE' }, update: {} });
await db.vendorProfile.upsert({ where: { user_id: vendor.id }, create: { tenant_id: 1, user_id: vendor.id, business_name: 'Synthetic Evidence Store', what_are_you_selling: 'Evidence shoes and website design', vendor_type: 'GENERAL' }, update: {} });
const products: number[] = [];
for (const [index, price] of [40000, 75000, 12000].entries()) {
  const row = await db.product.upsert({ where: { slug: `assistant-browser-evidence-${index}` }, create: { tenant_id: 1, vendor_id: vendor.id, slug: `assistant-browser-evidence-${index}`, name: index === 2 ? 'Evidence website developer service' : `Evidence shoes ${index + 1}`, description: 'Synthetic assistant browser evidence fixture; not a live marketplace offer.', price, stock: 5, status: 'ACTIVE', product_type: index === 2 ? 'SERVICE' : 'PHYSICAL', images: ['/brand/wmpc-ai-agent.png'] }, update: {} });
  products.push(row.id);
}
const page = await db.page.upsert({ where: { slug: 'assistant-browser-evidence' }, create: { tenant_id: 1, slug: 'assistant-browser-evidence', title: 'Assistant evidence page', status: 'PUBLISHED', blocks: { create: { tenant_id: 1, type: 'TEXT', position: 0, config: { body: 'This published page describes the synthetic browser test. It confirms exact CMS retrieval without invented facts.' } } } }, update: {} });
const blog = await db.blogPost.upsert({ where: { slug: 'assistant-browser-evidence' }, create: { tenant_id: 1, author_id: vendor.id, title: 'Assistant evidence article', slug: 'assistant-browser-evidence', body: 'This synthetic article explains marketplace testing. Real sources must be read before an answer is produced.', status: 'PUBLISHED' }, update: {} });
const customerRole = await db.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
const customer = await db.user.upsert({ where: { email: 'assistant-browser-customer@example.test' }, create: { tenant_id: 1, email: 'assistant-browser-customer@example.test', password_hash: passwordHash, first_name: 'Synthetic', last_name: 'Customer', role_id: customerRole.id, account_status: 'ACTIVE' }, update: { password_hash: passwordHash } });
await db.user.update({ where: { id: vendor.id }, data: { password_hash: passwordHash } });
await db.wallet.upsert({ where: { user_id: customer.id }, create: { tenant_id: 1, user_id: customer.id, balance: 0 }, update: {} });
await fs.mkdir('.cache', { recursive: true });
await fs.writeFile('.cache/assistant-browser-fixtures.json', JSON.stringify({ vendor: vendor.id, products, page: page.slug, blog: blog.slug, customer: customer.id, customerEmail: customer.email, vendorEmail: vendor.email, password }));
console.log('Synthetic local browser fixtures ready; identifiers stored in .cache/assistant-browser-fixtures.json');
});
process.exit(0);

}
main().catch(error => { console.error(error); process.exit(1); });
