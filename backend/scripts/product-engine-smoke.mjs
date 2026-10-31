/**
 * Product Management Engine — live lifecycle smoke test.
 * Usage: node scripts/product-engine-smoke.mjs  (API on :5000, seeded DB)
 * Exercises: draft autosave, simple + variable + digital + wholesale create,
 * image pipeline, submit→approve→publish, reject-with-reason, scheduling,
 * bulk CSV import/export, concurrency-safe inventory, vendor isolation,
 * cost-price privacy on public reads.
 */
import sharp from 'sharp';

const API = process.env.API ?? 'http://127.0.0.1:5000/api/v1';
let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures++;
};

async function call(method, path, token, body, tenant = 'wmpc') {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenant, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}
const data = (r) => r.json?.data;

async function login(email, password) {
  const r = await call('POST', '/auth/login', null, { email, password });
  const token = data(r)?.accessToken ?? data(r)?.tokens?.accessToken ?? data(r)?.token;
  if (!token) throw new Error(`login failed for ${email}: ${JSON.stringify(r.json).slice(0, 300)}`);
  return token;
}

const vendor = await login('vendor@windels.com', 'Vendor@2024');
const admin = await login('superadmin@windels.com', 'SuperAdmin@2024');
const customer = await login('customer@windels.com', 'Customer@2024');
ok('logins (vendor/admin/customer)', Boolean(vendor && admin && customer));

// Categories from the 31-department catalogue
const tree = await call('GET', '/vendor-products/categories/tree', vendor);
const departments = data(tree) ?? [];
ok('category tree loads with subcategories', departments.length >= 10 && departments.some((d) => d.children?.length), `${departments.length} departments`);
const electronics = departments.find((d) => /electronic/i.test(d.name));
const categoryId = electronics?.children?.[0]?.id ?? departments[0]?.children?.[0]?.id;

// Super Admin defines a required spec for the category
if (categoryId) {
  const attr = await call('POST', '/admin-products/categories/attributes', admin, {
    categoryId, name: 'Warranty period', fieldType: 'text', isRequired: true,
  });
  ok('admin defines required category attribute', attr.status === 201 || attr.status === 200, `status ${attr.status}`);
}

// Draft autosave (database-backed)
const draft = await call('POST', '/vendor-products/drafts', vendor, { title: 'Smoke draft', step: 2, payload: { name: 'Smoke draft', price: '100' } });
ok('draft autosave persists', draft.status === 200 || draft.status === 201);
const drafts = await call('GET', '/vendor-products/drafts', vendor);
ok('draft listed for recovery', (data(drafts) ?? []).some((d) => d.id === data(draft)?.id));

// Image pipeline: real PNG → WebP variants + hash
const png = await sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 197, g: 67, b: 0 } } }).png().toBuffer();
const form = new FormData();
form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'shoe.png');
const imgRes = await fetch(`${API}/vendor-products/media/upload-image`, {
  method: 'POST', headers: { Authorization: `Bearer ${vendor}`, 'X-Tenant-ID': 'wmpc' }, body: form,
});
const img = (await imgRes.json())?.data;
ok('image upload → WebP variants + hash', imgRes.status === 201 && img?.variants?.large?.endsWith('.webp') && Boolean(img?.contentHash), JSON.stringify(img?.variants ?? {}));

// 1) Simple physical product with wholesale tiers + attributes + SEO
const simple = await call('POST', '/vendor-products', vendor, {
  name: 'Ankara Running Shoes — Smoke', shortDescription: 'Lightweight Ankara-print runners.',
  description: '<h2>Overview</h2><p>Breathable knit upper.</p><script>alert(1)</script>',
  categoryId, sku: `SMK-SHOE-${Date.now()}`, barcode: '4006381333931', price: 25000, salePrice: 21000,
  costPrice: 12000, stock: 40, lowStockThreshold: 5, tags: ['ankara', 'running'],
  media: img ? [{ url: img.url, type: 'image', isPrimary: true, alt: 'Ankara running shoes, side view', variants: img.variants, contentHash: img.contentHash, width: img.width, height: img.height }] : [],
  attributes: [{ name: 'Warranty period', value: '6 months' }, { name: 'Material', value: 'Knit cotton' }],
  pricingTiers: [
    { minQty: 1, maxQty: 9, price: 25000 }, { minQty: 10, maxQty: 49, price: 23000 },
    { minQty: 50, maxQty: 99, price: 21000 }, { minQty: 100, price: 19000 },
  ],
  shipping: { weightGrams: 800, rules: [{ zone: 'national', baseRate: 2500, freeThreshold: 100000 }] },
  seo: { seoTitle: 'Ankara Running Shoes', seoDescription: 'Buy Ankara runners in Nigeria.', metaKeywords: ['ankara shoes'] },
});
const simpleId = data(simple)?.product?.id;
ok('simple product created (stays DRAFT)', simple.status === 201 && Boolean(simpleId), `id=${simpleId} quality=${data(simple)?.quality?.score}`);
const detail = await call('GET', `/vendor-products/${simpleId}`, vendor);
ok('XSS stripped from stored description', !String(data(detail)?.product?.description ?? '').includes('<script'));
ok('pricing tiers persisted (4)', (data(detail)?.product?.pricing_rules ?? []).length === 4);
ok('cost price visible to owner', String(data(detail)?.product?.cost_price) === '12000' || Number(data(detail)?.product?.cost_price) === 12000);

// 2) Variable product via combination generator
const combos = await call('POST', '/vendor-products/variations/combinations', vendor, {
  axes: [{ name: 'Color', values: ['Black', 'White'] }, { name: 'Size', values: ['42', '43'] }],
});
ok('variation combinations generated (4)', (data(combos) ?? []).length === 4);
const variable = await call('POST', '/vendor-products', vendor, {
  name: 'Variable Smoke Shoes', categoryId, price: 30000, stock: 0, tags: [],
  media: img ? [{ url: img.url, type: 'image', isPrimary: true, alt: 'Variable shoes' }] : [],
  attributes: [{ name: 'Warranty period', value: '3 months' }],
  variations: (data(combos) ?? []).map((c, i) => ({ ...c, sku: `SMK-VAR-${Date.now()}-${i}`, regularPrice: 30000 + i * 1000, stock: 5 })),
});
const varId = data(variable)?.product?.id;
const varDetail = await call('GET', `/vendor-products/${varId}`, vendor);
ok('variable product: 4 variations, stock summed to 20', (data(varDetail)?.product?.variations ?? []).length === 4 && data(varDetail)?.product?.stock === 20);

// Duplicate-combination guard
const dupVar = await call('POST', '/vendor-products', vendor, {
  name: 'Dup combo smoke', price: 100, variations: [
    { name: 'Red', attributes: { Color: 'Red' }, stock: 1 },
    { name: 'Red again', attributes: { Color: 'Red' }, stock: 1 },
  ],
});
ok('duplicate variation combination rejected', dupVar.status === 400);

// 3) Digital product
const digital = await call('POST', '/vendor-products', vendor, {
  name: 'Digital Smoke eBook', productType: 'DIGITAL', price: 5000,
  media: img ? [{ url: img.url, type: 'image', isPrimary: true, alt: 'eBook cover' }] : [],
  digital: { fileUrl: '/uploads/smoke-ebook.pdf', maxDownloads: 3, licenseEnabled: true },
});
ok('digital product created with deliverable', digital.status === 201 && Boolean(data(digital)?.product?.id));

// Publishing workflow: submit → admin rejects with reason → resubmit → approve → publish
const submit = await call('POST', `/vendor-products/${simpleId}/publish`, vendor, { action: 'submit_review' });
ok('submit for approval', data(submit)?.product?.status === 'PENDING_REVIEW');
const queue = await call('GET', '/admin-products?status=PENDING_REVIEW', admin);
ok('admin moderation queue contains product', (data(queue) ?? []).some((r) => r.id === simpleId));
const reject = await call('POST', `/admin-products/${simpleId}/moderate`, admin, { action: 'reject', note: 'Smoke: add a size chart photo.' });
ok('admin rejects with reason', data(reject)?.product?.status === 'REJECTED');
const noReason = await call('POST', `/admin-products/${simpleId}/moderate`, admin, { action: 'suspend' });
ok('suspend without reason refused', noReason.status === 400);
await call('POST', '/vendor-products', vendor, { productId: simpleId, name: 'Ankara Running Shoes — Smoke', price: 25000, categoryId });
const backToDraft = await call('POST', `/vendor-products/${simpleId}/publish`, vendor, { action: 'save_draft' });
ok('rejected → draft for fixes', data(backToDraft)?.product?.status === 'DRAFT');
await call('POST', `/vendor-products/${simpleId}/publish`, vendor, { action: 'submit_review' });
const approve = await call('POST', `/admin-products/${simpleId}/moderate`, admin, { action: 'approve' });
ok('admin approve persists APPROVED (enum fix)', data(approve)?.product?.status === 'APPROVED', JSON.stringify(data(approve)?.product?.status));
const publish = await call('POST', `/vendor-products/${simpleId}/publish`, vendor, { action: 'publish_now' });
ok('vendor publishes approved product', data(publish)?.product?.status === 'ACTIVE');

// Public storefront sees it — WITHOUT cost price
const pub = await call('GET', `/products/${simpleId}`, null);
ok('public product page live', pub.status === 200 && data(pub)?.id === simpleId);
ok('cost_price stripped from public payload', data(pub) && !('cost_price' in data(pub)));
const pubList = await call('GET', `/products?search=Ankara%20Running%20Shoes`, null);
ok('storefront search finds product', (data(pubList) ?? []).some((p) => p.id === simpleId));

// Vendor isolation: customer token cannot read owner detail or mutate
const foreign = await call('GET', `/vendor-products/${simpleId}`, customer);
ok('non-owner blocked from owner detail', foreign.status === 403, `status ${foreign.status}`);

// Scheduling
const future = new Date(Date.now() + 3600_000).toISOString();
const scheduled = await call('POST', `/vendor-products/${varId}/publish`, vendor, { action: 'schedule', scheduledAt: future });
ok('schedule publication', data(scheduled)?.product?.status === 'SCHEDULED');

// Concurrency-safe inventory: stock 40 → two parallel OUT 30 → exactly one wins
const [out1, out2] = await Promise.all([
  call('POST', `/vendor-products/${simpleId}/inventory/adjust`, vendor, { type: 'OUT', quantity: 30 }),
  call('POST', `/vendor-products/${simpleId}/inventory/adjust`, vendor, { type: 'OUT', quantity: 30 }),
]);
const sold = [out1, out2].filter((r) => r.status === 200).length;
ok('concurrent OUT movements cannot oversell (1 of 2 succeeds)', sold === 1, `statuses ${out1.status}/${out2.status}`);
const hist = await call('GET', `/vendor-products/${simpleId}/inventory/history`, vendor);
ok('inventory movement history recorded', (data(hist) ?? []).length >= 1);

// CSV import (create) + export
const importForm = new FormData();
importForm.append('csv', `name,price,stock,sku,category\nImported Smoke Hat,4500,12,SMK-HAT-${Date.now()},Fashion\nImported Smoke Scarf,3200,8,SMK-SCF-${Date.now()},Fashion\nBad Row,notanumber,1,,`);
importForm.append('mode', 'create');
const impRes = await fetch(`${API}/vendor-products/import`, { method: 'POST', headers: { Authorization: `Bearer ${vendor}`, 'X-Tenant-ID': 'wmpc' }, body: importForm });
const job = (await impRes.json())?.data;
ok('CSV import job created', impRes.status === 201 && Boolean(job?.id), `job ${job?.id} status ${job?.status}`);
let finalJob = null;
for (let i = 0; i < 20; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const j = await call('GET', `/vendor-products/import/jobs/${job.id}`, vendor);
  finalJob = data(j);
  if (finalJob?.status === 'COMPLETED' || finalJob?.status === 'FAILED') break;
}
ok('CSV import completes: 2 created, 1 row error reported', finalJob?.status === 'COMPLETED' && finalJob?.succeeded_rows === 2 && finalJob?.failed_rows >= 1,
  `succeeded=${finalJob?.succeeded_rows} failed=${finalJob?.failed_rows} errors=${(finalJob?.errors ?? []).length}`);
const exp = await call('POST', '/vendor-products/export', vendor, { format: 'csv' });
ok('CSV export generates file', Boolean(data(exp)?.url) && data(exp)?.count >= 3, `count=${data(exp)?.count}`);

// Barcode lookup resolves the simple product
const bc = await call('GET', '/vendor-products/barcode/4006381333931', vendor);
ok('barcode lookup finds a catalogue product with that code', Boolean(data(bc)?.local?.productId) && data(bc)?.validCheckDigit === true);

// Stats aggregate
const stats = await call('GET', '/vendor-products/stats', vendor);
ok('dashboard stats aggregate', (data(stats)?.total ?? 0) >= 5, JSON.stringify(data(stats)));

// AI assist: honest behaviour (Ollama not running here → 503, never fabricated)
const ai = await call('POST', '/vendor-products/ai/assist', vendor, { task: 'improve_title', context: { name: 'Shoes' } });
ok('AI assist fails honestly when runtime offline (503) or succeeds', ai.status === 503 || ai.status === 200, `status ${ai.status}`);

console.log(failures ? `\n❌ ${failures} check(s) failed` : '\n🎉 All lifecycle checks passed');
process.exit(failures ? 1 : 0);
