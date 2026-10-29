#!/usr/bin/env node
/**
 * Live evidence collector for routes whose URL contains a record id.
 *
 * `audit-dashboards.mjs` cannot sweep these: navigating to a literal `[id]`
 * would produce a false 404. This script creates the record each editor needs
 * through the same API the UI uses, then navigates to the concrete URL and
 * records what actually happened (document status, runtime/HTTP failures,
 * overflow, and whether the page rendered a real record rather than an error
 * state). It also opens each editor with a non-existent id to prove the page
 * reports the problem instead of crashing.
 *
 * Run: node scripts/audit-dynamic-routes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const baseURL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3100';
const apiURL = process.env.E2E_API_URL || 'http://127.0.0.1:5000/api/v1';
const password = process.env.WMPC_AUDIT_PASSWORD || 'Password123!';
const output = path.join(frontend, 'test-results', 'dashboard-dynamic-routes.json');
fs.mkdirSync(path.dirname(output), { recursive: true });

const accounts = {
  CUSTOMER: 'customer@windels.test',
  VENDOR: 'vendor@windels.test',
  ADMIN: 'admin@windels.test',
  // Invoicing requires an APPROVED vendor (issueInvoice answers 403
  // VENDOR_NOT_APPROVED otherwise). `prisma/seed.ts` creates this one verified
  // profile, so the invoice fixture uses it rather than editing the database.
  INVOICE_VENDOR: 'vendor@windels.com',
};
const passwords = { INVOICE_VENDOR: 'Vendor@2024' };

async function login(role) {
  const response = await fetch(`${apiURL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': '1' },
    body: JSON.stringify({ email: accounts[role], password: passwords[role] ?? password }),
  });
  const body = await response.json();
  if (!response.ok || !body.data?.accessToken) throw new Error(`${role} login failed (${response.status})`);
  return body.data.accessToken;
}

function client(token) {
  return async (method, route, body) => {
    const response = await fetch(`${apiURL}${route}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Tenant-ID': '1',
        Authorization: `Bearer ${token}`,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    let payload = null;
    try { payload = await response.json(); } catch { /* non-JSON */ }
    return { status: response.status, body: payload };
  };
}

/** Build the fixtures each dynamic editor needs. Returns { route, role, id, expect }. */
async function fixtures(tokens) {
  const vendor = client(tokens.INVOICE_VENDOR);
  // Catalogue fixtures must be created by the SAME vendor that will open the
  // editor, otherwise the page correctly answers 403 for another vendor's
  // product and the run would fail on the fixture rather than on the product.
  const catalogueVendor = client(tokens.VENDOR);
  const customer = client(tokens.CUSTOMER);
  const admin = client(tokens.ADMIN);
  const stamp = Date.now();
  const created = [];
  const notes = [];

  // --- vendor invoice (drives /dashboard/vendor/invoices/[id] and /[id]/edit) ---
  const invoice = await vendor('POST', '/invoices', {
    customerName: 'Audit Fixture Customer',
    customerEmail: accounts.CUSTOMER,
    issueDate: new Date().toISOString(),
    dueDate: new Date(Date.now() + 14 * 864e5).toISOString(),
    currency: 'NGN',
    notes: 'Created by audit-dynamic-routes.mjs',
    items: [{ description: 'Audit line item', quantity: 2, unit_price: 15000 }],
  });
  if (invoice.status >= 400) throw new Error(`invoice create failed: ${invoice.status} ${JSON.stringify(invoice.body).slice(0, 300)}`);
  const invoiceId = invoice.body?.data?.id;
  created.push(['INVOICE_VENDOR', 'DELETE', `/invoices/${invoiceId}`]);
  notes.push(`vendor invoice ${invoiceId} created (${invoice.status})`);

  // A draft invoice is required to reach the edit form at all: the page refuses
  // to edit anything that has been issued.
  const draft = await vendor('POST', '/invoices', {
    customerName: 'Audit Draft Customer',
    customerEmail: accounts.CUSTOMER,
    issueDate: new Date().toISOString(),
    dueDate: new Date(Date.now() + 14 * 864e5).toISOString(),
    currency: 'NGN',
    notes: 'draft-created-by-audit',
    items: [{ description: 'Draft line item', quantity: 1, unit_price: 7500 }],
  });
  const draftId = draft.body?.data?.id;
  if (draftId) created.push(['INVOICE_VENDOR', 'DELETE', `/invoices/${draftId}`]);
  notes.push(`draft invoice ${draftId} created (${draft.status})`);

  // Issue it so the customer copy exists, which is what the customer detail page reads.
  const issued = await vendor('POST', `/invoices/${invoiceId}/issue`);
  notes.push(`invoice issue → ${issued.status}`);

  let customerInvoiceId = null;
  const customerList = await customer('GET', '/customer/invoices?page=1&limit=20');
  if (customerList.status === 200) {
    const rows = customerList.body?.data;
    if (Array.isArray(rows) && rows.length) customerInvoiceId = rows[0].id;
  }
  if (!customerInvoiceId) {
    // Fall back to the invoice the vendor just issued if the list is page-scoped.
    customerInvoiceId = issued.status < 400 ? invoiceId : null;
    notes.push(`customer invoice list returned ${customerList.status}; using issued invoice as fallback`);
  } else {
    notes.push(`customer invoice id ${customerInvoiceId} discovered from /customer/invoices`);
  }

  // --- store builder document (drives /dashboard/store-builder/[id]) ---
  const doc = await admin('POST', '/builder/documents', {
    kind: 'PAGE',
    title: `Audit page ${stamp}`,
    slug: `audit-page-${stamp}`,
  });
  if (doc.status >= 400) throw new Error(`builder document create failed: ${doc.status} ${JSON.stringify(doc.body).slice(0, 300)}`);
  const documentId = doc.body?.data?.id;
  created.push(['ADMIN', 'DELETE', `/builder/documents/${documentId}`]);
  notes.push(`builder document ${documentId} created (${doc.status})`);

  // --- vendor product (drives /vendor/products/[id]/edit) ---
  // A category is required before a product can exist; an empty catalog
  // (reference-only seed) has none, so create one and remove it afterwards.
  // `products:create` is granted to VENDOR, not ADMIN, in the seeded role set.
  const categoryList = await catalogueVendor('GET', '/products/categories');
  let categoryId = Array.isArray(categoryList.body?.data) ? categoryList.body.data[0]?.id : null;
  if (!categoryId) {
    const category = await catalogueVendor('POST', '/products/categories', {
      name: `Audit category ${stamp}`,
      description: 'Created by audit-dynamic-routes.mjs',
      slug: `audit-category-${stamp}`,
    });
    categoryId = category.body?.data?.id ?? null;
    if (categoryId) created.push(['VENDOR', 'DELETE', `/products/categories/${categoryId}`]);
    notes.push(`category ${categoryId} created (${category.status})`);
  }
  const product = categoryId
    ? await catalogueVendor('POST', '/products', {
        name: `Audit product ${stamp}`,
        description: 'Created by audit-dynamic-routes.mjs',
        price: 5000,
        stock: 10,
        categoryId,
      })
    : { status: 424, body: null };
  let productId = product.body?.data?.id;
  if (product.status >= 400 || !productId) {
    // Fall back to an existing vendor-owned product.
    const mine = await catalogueVendor('GET', '/unified-products?page=1&limit=5');
    const rows = Array.isArray(mine.body?.data) ? mine.body.data : (mine.body?.data?.items ?? []);
    productId = rows?.[0]?.id ?? null;
    notes.push(`product create returned ${product.status}; fell back to existing product ${productId}`);
  } else {
    created.push(['VENDOR', 'DELETE', `/products/${productId}`]);
    notes.push(`product ${productId} created (${product.status})`);
  }
  if (!productId) throw new Error('no vendor product available for /vendor/products/[id]/edit');

  return {
    notes,
    created,
    routes: [
      { route: `/dashboard/vendor/invoices/${invoiceId}`, role: 'INVOICE_VENDOR', expect: ['invoice', 'total'], label: 'vendor invoice detail' },
      { route: `/dashboard/vendor/invoices/${draftId}/edit`, role: 'INVOICE_VENDOR', expect: ['invoice', 'customer', 'save changes'], label: 'vendor invoice edit', save: { invoiceId: draftId } },
      ...(customerInvoiceId ? [{ route: `/dashboard/invoices/${customerInvoiceId}`, role: 'CUSTOMER', expect: ['invoice'], label: 'customer invoice detail' }] : []),
      { route: `/dashboard/store-builder/${documentId}`, role: 'ADMIN', expect: ['audit page', 'builder'], label: 'store builder editor' },
      { route: `/vendor/products/${productId}/edit`, role: 'VENDOR', expect: ['audit product'], label: 'vendor product edit' },
      // Error-handling probe: a record that cannot exist must be reported, not crash.
      { route: '/dashboard/vendor/invoices/999999999', role: 'VENDOR', missing: true, label: 'vendor invoice missing record' },
      { route: '/dashboard/store-builder/999999999', role: 'ADMIN', missing: true, label: 'store builder missing record' },
    ],
  };
}

const tokens = {};
for (const role of Object.keys(accounts)) tokens[role] = await login(role);
const { routes, notes, created } = await fixtures(tokens);

const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader'],
});

const results = [];
try {
  for (const role of [...new Set(routes.map((entry) => entry.role))]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    await context.addInitScript((token) => {
      if (window !== window.top) return;
      localStorage.setItem('wmpc_access_token', token);
      localStorage.setItem('wmpc_tenant_id', '1');
    }, tokens[role]);
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);

    for (const entry of routes.filter((item) => item.role === role)) {
      const record = {
        route: entry.route,
        label: entry.label,
        role,
        missing: Boolean(entry.missing),
        documentStatus: null,
        finalUrl: null,
        pageErrors: [],
        httpErrors: [],
        requestFailures: [],
        navigationError: null,
        overflow: null,
        renderedText: '',
        renderedExpected: false,
        showsErrorState: false,
        pass: false,
      };
      const onPageError = (error) => record.pageErrors.push(error.message);
      const onResponse = (response) => {
        if (response.url().startsWith(baseURL) && response.status() >= 400) {
          record.httpErrors.push({ status: response.status(), url: response.url().slice(baseURL.length) });
        }
      };
      const onFailed = (request) => {
        const errorText = request.failure()?.errorText;
        // Speculative RSC prefetches are cancelled by the router on purpose.
        if (errorText === 'net::ERR_ABORTED' && /[?&]_rsc=/.test(request.url())) return;
        record.requestFailures.push({ url: request.url(), error: errorText });
      };
      page.on('pageerror', onPageError);
      page.on('response', onResponse);
      page.on('requestfailed', onFailed);
      try {
        const response = await page.goto(`${baseURL}${entry.route}`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        record.documentStatus = response?.status() ?? null;
        await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined);
        await page.waitForTimeout(400);
        record.finalUrl = page.url().slice(baseURL.length);
        record.overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
        const bodyText = (await page.locator('body').innerText()).toLowerCase();
        record.renderedText = bodyText.slice(0, 600);
        record.renderedExpected = entry.missing
          ? true
          : (entry.expect ?? []).every((needle) => bodyText.includes(needle.toLowerCase()));
        record.showsErrorState = /not found|unable to|could not|no longer|failed|error|invalid/.test(bodyText);
        // Editing must actually save: type into the notes field, click the save
        // button, then prove the change survived by re-reading it from the API.
        // A form that renders but silently drops the write would otherwise pass.
        if (entry.save) {
          const marker = `audit-save-${Date.now()}`;
          const notes = page.locator('#invoice-notes');
          if (await notes.count()) {
            await notes.fill(marker);
            await page.getByRole('button', { name: /save changes/i }).click();
            await page.waitForTimeout(2_500);
            const reread = await client(tokens[role])('GET', `/invoices/${entry.save.invoiceId}`);
            record.save = {
              marker,
              status: reread.status,
              persisted: String(reread.body?.data?.notes ?? '').includes(marker),
            };
            // Saving routes away from the form, so re-open the editor and read
            // the field back: this is the refresh-persistence check.
            await page.goto(`${baseURL}${entry.route}`, { waitUntil: 'domcontentloaded' });
            await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined);
            await page.waitForTimeout(600);
            record.save.renderedAfterReload = (await page.locator('#invoice-notes').inputValue().catch(() => '')).includes(marker);
          } else {
            record.save = { error: 'notes field not found — editor did not render the form' };
          }
        }
        // Capture the editor's own render before any save, because saving
        // navigates away from the form (it routes to the invoice detail page).
        // A missing record must answer 404 on the record fetch and be reported
        // in the UI. Any 5xx, or a 4xx other than 404, is still a failure.
        const httpFatal = entry.missing
          ? record.httpErrors.some((error) => error.status !== 404)
          : record.httpErrors.length > 0;
        record.expected404s = entry.missing ? record.httpErrors.filter((error) => error.status === 404).length : 0;
        const fatal = record.pageErrors.length || httpFatal || record.requestFailures.length || record.navigationError;
        const overflowed = record.overflow.scrollWidth > record.overflow.innerWidth + 1;
        const saveOk = entry.save
          ? Boolean(record.save?.persisted && record.save?.renderedAfterReload)
          : true;
        record.pass = entry.missing
          ? !fatal && !overflowed && record.showsErrorState && record.documentStatus === 200
          : !fatal && !overflowed && record.renderedExpected && record.documentStatus === 200 && saveOk;
      } catch (error) {
        record.navigationError = String(error?.message || error);
        record.finalUrl = page.url().slice(baseURL.length);
      } finally {
        page.off('pageerror', onPageError);
        page.off('response', onResponse);
        page.off('requestfailed', onFailed);
      }
      results.push(record);
      console.log(`${record.pass ? 'PASS' : 'FAIL'} ${entry.label} (${entry.route})${record.pass ? '' : ` — ${JSON.stringify({ status: record.documentStatus, page: record.pageErrors, http: record.httpErrors, req: record.requestFailures, expected: record.renderedExpected, errorState: record.showsErrorState })}`}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
}

// Remove the fixtures so the database is left as it was found.
const cleanup = [];
for (const [role, method, route] of created) {
  const response = await client(tokens[role])(method, route);
  cleanup.push({ role, route, status: response.status });
}

const failed = results.filter((record) => !record.pass);
fs.writeFileSync(output, JSON.stringify({ generatedAt: new Date().toISOString(), fixtures: notes, cleanup, results }, null, 2));
console.log(`\nEvidence written to ${output}`);
console.log(JSON.stringify({ dynamicRoutes: results.length, passed: results.length - failed.length, failed: failed.length, output }, null, 2));
if (failed.length) process.exitCode = 1;
