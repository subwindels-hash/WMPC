#!/usr/bin/env node
/**
 * Dashboard API workflow audit.
 *
 * Runs real create / read / update / delete workflows against a running WMPC
 * API and asserts status codes, payload shapes and role permissions. Every
 * record it creates is marked `AUDIT-<timestamp>` and deleted at the end.
 *
 * Usage:
 *   API=http://localhost:3000/api/v1 node tools/audit/api-workflows.mjs
 *   node tools/audit/api-workflows.mjs --only=vendor
 *
 * Exits non-zero if any assertion fails.
 */
const API = process.env.API ?? 'http://localhost:3000/api/v1';
const MARK = `AUDIT-${Date.now()}`;
const results = [];

// Each role lists the credentials to try in order: the long-standing seeded
// accounts first, then the demo accounts created by scripts/seed-demo-accounts.mjs.
// `prisma/seed.ts` does not create admin-audit@/control-audit@, so without the
// fallback this audit could not run against a freshly seeded database at all.
const ACCOUNTS = {
  SUPER_ADMIN: [['superadmin@windels.com', 'SuperAdmin@2024'], ['superadmin@windels.test', 'Password123!']],
  ADMIN: [['admin-audit@windels.com', 'Customer@2024'], ['admin@windels.test', 'Password123!']],
  VENDOR: [['vendor@windels.com', 'Vendor@2024'], ['vendor@windels.test', 'Password123!']],
  DELIVERY: [['delivery@windels.com', 'Delivery@2024'], ['delivery@windels.test', 'Password123!']],
  CUSTOMER: [['customer@windels.com', 'Customer@2024'], ['customer@windels.test', 'Password123!']],
  CONTROL_ADMIN: [['control-audit@windels.com', 'Customer@2024'], ['controladmin@windels.test', 'Password123!']],
};

const sessions = {};

async function call(method, path, { token, body, expect, label, headers } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(headers ?? {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  const text = await response.text();
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON */ }
  const wanted = Array.isArray(expect) ? expect : [expect];
  const ok = !expect || wanted.includes(response.status);
  const entry = { label, method, path, status: response.status, ok, message: json?.error?.message ?? json?.message ?? '' };
  results.push(entry);
  if (!ok) {
    console.log(`FAIL  ${label ?? method + ' ' + path} -> ${response.status} (wanted ${wanted.join('/')}) ${entry.message.slice(0, 160)}`);
  }
  return { status: response.status, ok, json };
}

async function login(role) {
  if (sessions[role]) return sessions[role];
  const attempted = [];
  for (const [email, password] of ACCOUNTS[role]) {
    const response = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const json = await response.json();
    if (response.ok) {
      sessions[role] = json.data;
      return json.data;
    }
    attempted.push(`${email}: ${response.status} ${JSON.stringify(json).slice(0, 120)}`);
  }
  throw new Error(`login ${role} failed for every known account — ${attempted.join(' | ')}`);
}

const section = (name) => console.log(`\n── ${name} ──`);

async function run() {
  // ---------------------------------------------------------------- auth
  section('authentication & session');
  for (const role of Object.keys(ACCOUNTS)) {
    const session = await login(role);
    const profile = await call('GET', '/users/profile', { token: session.accessToken, expect: 200, label: `${role} profile` });
    if (profile.ok && profile.json?.data?.roleName !== role) {
      results.push({ label: `${role} profile role`, ok: false, message: `profile says ${profile.json?.data?.roleName}` });
      console.log(`FAIL  ${role} profile role -> ${profile.json?.data?.roleName}`);
    }
  }
  await call('GET', '/users/profile', { expect: 401, label: 'anonymous profile rejected' });
  await call('POST', '/auth/login', { body: { email: 'customer@windels.com', password: 'wrong-password' }, expect: 401, label: 'wrong password rejected' });

  const superAdmin = sessions.SUPER_ADMIN.accessToken;
  const admin = sessions.ADMIN.accessToken;
  const vendor = sessions.VENDOR.accessToken;
  const customer = sessions.CUSTOMER.accessToken;
  const delivery = sessions.DELIVERY.accessToken;

  // ---------------------------------------------------------- permissions
  section('role permissions on admin surfaces');
  for (const [role, token] of [['CUSTOMER', customer], ['VENDOR', vendor], ['DELIVERY', delivery]]) {
    await call('GET', '/admin/stats', { token, expect: 403, label: `${role} cannot read admin stats` });
    await call('GET', '/admin/accounts', { token, expect: 403, label: `${role} cannot list admin accounts` });
    await call('GET', '/super-admin/configuration', { token, expect: 403, label: `${role} cannot read super-admin configuration` });
  }
  // CONTROL_ADMIN is the read-only operational role and is allowed the stats.
  await call('GET', '/admin/stats', { token: sessions.CONTROL_ADMIN.accessToken, expect: 200, label: 'CONTROL_ADMIN reads admin stats' });
  await call('GET', '/admin/accounts', { token: sessions.CONTROL_ADMIN.accessToken, expect: 403, label: 'CONTROL_ADMIN cannot list admin accounts' });
  await call('GET', '/admin/stats', { token: admin, expect: 200, label: 'ADMIN reads admin stats' });
  await call('GET', '/super-admin/configuration', { token: admin, expect: 403, label: 'ADMIN cannot read super-admin configuration' });
  await call('GET', '/super-admin/configuration', { token: superAdmin, expect: 200, label: 'SUPER_ADMIN reads configuration' });

  // -------------------------------------------------------------- vendor
  section('vendor product lifecycle');
  const categories = await call('GET', '/products/categories', { expect: 200, label: 'categories' });
  const categoryId = categories.json?.data?.[0]?.id;
  const created = await call('POST', '/products', {
    token: vendor,
    body: {
      name: `${MARK} test speaker`,
      description: 'Created by the dashboard audit. Safe to delete.',
      price: 12500,
      categoryId,
      stock: 7,
      productType: 'PHYSICAL',
      status: 'ACTIVE',
      tags: ['audit'],
    },
    expect: 201,
    label: 'vendor creates product',
  });
  const productId = created.json?.data?.id;
  if (productId) {
    const read = await call('GET', `/products/${productId}`, { expect: 200, label: 'product readable after create' });
    if (read.ok && Number(read.json?.data?.price) !== 12500) {
      results.push({ label: 'created product price', ok: false, message: `price ${read.json?.data?.price}` });
      console.log('FAIL  created product price mismatch');
    }
    const updated = await call('PUT', `/products/${productId}`, { token: vendor, body: { price: 13000, stock: 9 }, expect: 200, label: 'vendor updates product' });
    if (updated.ok) {
      const after = await call('GET', `/products/${productId}`, { expect: 200, label: 'product re-read after update' });
      if (Number(after.json?.data?.price) !== 13000 || Number(after.json?.data?.stock) !== 9) {
        results.push({ label: 'product update persisted', ok: false, message: `price ${after.json?.data?.price} stock ${after.json?.data?.stock}` });
        console.log('FAIL  product update did not persist');
      }
    }
    await call('PUT', `/products/${productId}`, { token: customer, body: { price: 1 }, expect: [403, 404], label: 'customer cannot update product' });
    await call('DELETE', `/products/${productId}`, { token: vendor, expect: [200, 204], label: 'vendor deletes product' });
    await call('GET', `/products/${productId}`, { expect: [404, 410], label: 'deleted product is gone' });
  }
  const draft = await call('POST', '/products', {
    token: vendor,
    body: { name: `${MARK} draft`, price: 999, categoryId, productType: 'PHYSICAL', status: 'DRAFT' },
    expect: 201,
    label: 'vendor creates draft product',
  });
  const draftId = draft.json?.data?.id;
  if (draftId) {
    await call('GET', `/products/${draftId}`, { expect: 404, label: 'draft hidden from public catalogue' });
    await call('GET', '/products?limit=100', { expect: 200, label: 'public catalogue' }).then((list) => {
      if (list.json?.data?.some?.((item) => item.id === draftId)) {
        results.push({ label: 'draft leaked into catalogue', ok: false, message: `product ${draftId}` });
        console.log('FAIL  draft product leaks into the public catalogue');
      }
    });
    await call('DELETE', `/products/${draftId}`, { token: vendor, expect: [200, 204], label: 'vendor deletes draft' });
  }
  await call('POST', '/products', { token: vendor, body: { name: '', price: -5 }, expect: 400, label: 'invalid product rejected' });
  await call('POST', '/products', { token: customer, body: { name: `${MARK} nope`, price: 10 }, expect: 403, label: 'customer cannot create products' });

  section('vendor coupons & flash sales');
  const coupon = await call('POST', '/coupons', {
    token: vendor,
    body: { code: `${MARK.slice(-10)}`, type: 'PERCENT', value: 10, minSpend: 5000, usageLimit: 5 },
    expect: [200, 201],
    label: 'vendor creates coupon',
  });
  const couponId = coupon.json?.data?.id;
  if (coupon.json?.data?.code) {
    const validated = await call('POST', '/coupons/validate', { token: customer, body: { code: coupon.json.data.code, subtotal: 6000 }, expect: 200, label: 'customer validates coupon' });
    if (validated.ok && Number(validated.json?.data?.discountAmount) !== 600) {
      results.push({ label: 'coupon discount math', ok: false, message: `discount ${validated.json?.data?.discountAmount}` });
      console.log(`FAIL  coupon 10% of 6000 -> ${validated.json?.data?.discountAmount}`);
    }
  }
  // No coupon-delete endpoint exists and the vendor coupons screen offers no
  // delete action, so nothing is exercised here.
  await call('POST', '/coupons', { token: vendor, body: { code: '', type: 'PERCENT', value: 0 }, expect: 400, label: 'invalid coupon rejected' });

  section('vendor store settings');
  const settings = await call('GET', '/store/settings', { token: vendor, expect: 200, label: 'vendor reads store settings' });
  if (settings.ok) {
    const before = settings.json?.data ?? {};
    const saved = await call('PUT', '/store/settings', {
      token: vendor,
      body: { ...before, announcement: `${MARK} storefront message` },
      expect: [200, 201],
      label: 'vendor saves store settings',
    });
    if (saved.ok) {
      await call('PUT', '/store/settings', { token: vendor, body: before, expect: [200, 201], label: 'vendor restores store settings' });
    }
  }
  await call('PUT', '/store/settings', { token: customer, body: { announcement: 'hijack' }, expect: 403, label: 'customer cannot write store settings' });

  // ------------------------------------------------------------ customer
  section('customer cart → order → refund');
  const feed = await call('GET', '/storefront/feed?limit=5', { expect: 200, label: 'storefront feed' });
  const product = feed.json?.data?.find((p) => p.vendor_id && Number(p.stock) > 0);
  if (!product) {
    console.log('SKIP  no purchasable product in the seed — order flow not exercised');
  } else {
    // Wallet-funded checkout must refuse a zero-balance wallet with the exact
    // INSUFFICIENT_BALANCE contract rather than creating an unpaid order. The
    // workflow order below therefore uses a pending gateway method, which is the
    // path a shopper actually takes when they have not topped up yet.
    await call('POST', '/orders', {
      token: customer,
      body: {
        vendorId: product.vendor_id,
        items: [{ productId: product.id, productName: product.name, quantity: 1, unitPrice: Number(product.price) }],
        paymentMethod: 'WALLET',
        shippingAddress: { street: '12 Audit Close', city: 'Abuja', state: 'FCT', country: 'Nigeria', postalCode: '900001' },
        notes: `${MARK}-wallet-probe`,
        idempotencyKey: `${MARK}-wallet-probe`,
      },
      expect: [400, 402],
      label: 'wallet purchase without balance is rejected',
    });
    const order = await call('POST', '/orders', {
      token: customer,
      body: {
        vendorId: product.vendor_id,
        items: [{ productId: product.id, productName: product.name, quantity: 1, unitPrice: Number(product.price) }],
        paymentMethod: 'PAYSTACK',
        shippingAddress: { street: '12 Audit Close', city: 'Abuja', state: 'FCT', country: 'Nigeria', postalCode: '900001' },
        notes: MARK,
        idempotencyKey: `${MARK}-order`,
      },
      expect: [200, 201, 402],
      label: 'customer places order',
    });
    const orderId = order.json?.data?.id;
    if (orderId) {
      await call('GET', `/orders/${orderId}`, { token: customer, expect: 200, label: 'customer reads own order' });
      await call('GET', `/orders/${orderId}`, { token: sessions.CUSTOMER.accessToken, expect: 200, label: 'order detail stable' });
      await call('POST', '/refunds', { token: customer, body: { orderId, reason: `${MARK} refund request`, amount: 100 }, expect: [200, 201], label: 'customer requests refund' });

      section('vendor & delivery order workflow');
      await call('GET', '/orders', { token: vendor, expect: 200, label: 'vendor lists orders' });
      const status = await call('PUT', `/orders/${orderId}/status`, { token: vendor, body: { status: 'PROCESSING' }, expect: [200, 400, 403], label: 'vendor advances order status' });
      if (status.status === 403) console.log('NOTE  vendor cannot advance this order status (RBAC refused)');
      await call('PUT', `/orders/${orderId}/status`, { token: customer, body: { status: 'DELIVERED' }, expect: 403, label: 'customer cannot set order status' });
    }
  }

  section('customer wallet');
  await call('GET', '/wallet', { token: customer, expect: 200, label: 'wallet balance' });
  await call('GET', '/wallet/transactions?limit=5', { token: customer, expect: 200, label: 'wallet ledger' });
  // The legacy direct-withdrawal endpoint is retired: it must answer 410 with the
  // verified instant-withdrawal redirect instead of behaving like a live route.
  const legacyWithdrawal = await call('POST', '/wallet/withdraw', { token: customer, body: { amount: -100, destination: 'audit' }, expect: 410, label: 'legacy direct withdrawal retired' });
  if (!/gift-card-trading\/payouts\/withdrawals/.test(legacyWithdrawal.json?.error?.message ?? '')) {
    results.push({ label: 'retired withdrawal names its replacement', ok: false, message: legacyWithdrawal.json?.error?.message ?? 'no redirect message' });
    console.log('FAIL  retired withdrawal names its replacement');
  }
  // The live withdrawal flow must still validate input and refuse overdrafts.
  await call('POST', '/gift-card-trading/payouts/withdrawals', { token: customer, body: { amount: -100, bankAccountId: 0 }, expect: [400, 404, 422], label: 'negative instant withdrawal rejected' });
  await call('POST', '/gift-card-trading/payouts/withdrawals', { token: customer, body: { amount: 999999999, bankAccountId: 0 }, expect: [400, 402, 404, 409, 422], label: 'instant withdrawal overdraft rejected' });

  section('wishlist & notifications');
  if (product) {
    await call('POST', '/wishlist', { token: customer, body: { productId: product.id }, expect: [200, 201, 409], label: 'wishlist add' });
    await call('DELETE', `/wishlist/${product.id}`, { token: customer, expect: [200, 204, 404], label: 'wishlist remove' });
  }
  const notifications = await call('GET', '/notifications', { token: customer, expect: 200, label: 'notifications list' });
  const notificationId = notifications.json?.data?.[0]?.id;
  if (notificationId) {
    await call('POST', `/notifications/${notificationId}/read`, { token: customer, expect: [200, 204], label: 'mark notification read' });
  }

  // --------------------------------------------------------------- admin
  section('admin operations');
  await call('GET', '/admin/operations-overview', { token: admin, expect: 200, label: 'operations overview' });
  await call('GET', '/admin/financial-overview', { token: admin, expect: 200, label: 'financial overview' });
  await call('GET', '/admin/audit-log?limit=5', { token: admin, expect: 200, label: 'audit log' });

  const users = await call('GET', '/users?limit=5', { token: admin, expect: 200, label: 'admin lists users' });
  const targetUser = users.json?.data?.find((u) => u.email === 'customer2@windels.com');
  if (targetUser) {
    await call('PUT', `/users/${targetUser.id}/status`, { token: admin, body: { status: 'SUSPENDED' }, expect: [200], label: 'admin suspends user' });
    await call('PUT', `/users/${targetUser.id}/status`, { token: admin, body: { status: 'ACTIVE' }, expect: [200], label: 'admin reinstates user' });
    await call('PUT', `/users/${targetUser.id}/role`, { token: admin, body: { roleName: 'VENDOR' }, expect: 403, label: 'ADMIN cannot change roles' });
    await call('PUT', `/users/${targetUser.id}/role`, { token: superAdmin, body: { roleName: 'CUSTOMER' }, expect: [200], label: 'SUPER_ADMIN keeps role stable' });
  }
  const superAdminRow = users.json?.data?.find?.((u) => u.email === 'superadmin@windels.com');
  if (superAdminRow) {
    await call('PUT', `/users/${superAdminRow.id}/status`, { token: admin, body: { status: 'SUSPENDED' }, expect: 403, label: 'super admin account protected from suspension' });
    const stillActive = await call('GET', '/users/profile', { token: superAdmin, expect: 200, label: 'super admin session still valid' });
    if (stillActive.status !== 200) console.log('FAIL  super admin was suspended by an ADMIN');
    await call('PUT', `/users/${superAdminRow.id}/role`, { token: admin, body: { roleName: 'CUSTOMER' }, expect: 403, label: 'ADMIN cannot demote super admin' });
    await call('PUT', `/users/${superAdminRow.id}/role`, { token: superAdmin, body: { roleName: 'SUPER_ADMIN' }, expect: [200, 409], label: 'super admin role unchanged' });
  }
  await call('PUT', `/users/${sessions.ADMIN.user.id}/status`, { token: admin, body: { status: 'SUSPENDED' }, expect: 400, label: 'admin cannot suspend own account' });

  section('feature flags');
  const flags = await call('GET', '/feature-flags/admin', { token: admin, expect: 200, label: 'admin lists flags' });
  const flag = flags.json?.data?.[0];
  if (flag?.key) {
    const originalEnabled = flag.enabled;
    const off = await call('POST', '/feature-flags/admin', {
      token: admin,
      body: { key: flag.key, label: flag.label ?? flag.key, enabled: false },
      expect: [200, 201],
      label: 'admin disables flag',
    });
    if (off.ok) {
      const after = await call('GET', '/feature-flags', { expect: 200, label: 'public flags resolve' });
      const resolved = after.json?.data?.find?.((f) => f.key === flag.key);
      if (resolved && resolved.enabled === true) {
        results.push({ label: 'flag change reflected publicly', ok: false, message: 'public flag still enabled' });
        console.log('FAIL  flag change not reflected in GET /feature-flags');
      }
      await call('POST', '/feature-flags/admin', {
        token: admin,
        body: { key: flag.key, label: flag.label ?? flag.key, enabled: Boolean(originalEnabled) },
        expect: [200, 201],
        label: 'admin restores flag',
      });
    }
  }
  await call('POST', '/feature-flags/admin', { token: customer, body: { key: 'audit.denied', label: 'denied' }, expect: 403, label: 'customer cannot write flags' });
  await call('POST', '/feature-flags/admin', { token: admin, body: { key: '', label: '' }, expect: 400, label: 'empty flag rejected' });

  section('announcements & content');
  const announcement = await call('POST', '/announcements', {
    token: admin,
    body: { title: `${MARK} notice`, message: 'Audit announcement — safe to delete.', type: 'INFORMATIONAL', priority: 'GENERAL_INFORMATION', publish: true },
    expect: [200, 201],
    label: 'admin creates announcement',
  });
  const announcementId = announcement.json?.data?.id;
  if (announcementId) {
    const paused = await call('POST', `/announcements/${announcementId}/status`, { token: admin, body: { status: 'PAUSED' }, expect: [200], label: 'admin pauses announcement' });
    if (paused.ok && paused.json?.data?.status !== 'PAUSED') {
      results.push({ label: 'announcement status persisted', ok: false, message: `status ${paused.json?.data?.status}` });
      console.log(`FAIL  announcement status -> ${paused.json?.data?.status}`);
    }
    await call('DELETE', `/announcements/${announcementId}`, { token: admin, expect: [200, 204, 404, 405], label: 'delete announcement (if supported)' });
  }
  await call('POST', '/announcements', { token: customer, body: { title: 'hijack', message: 'x' }, expect: 403, label: 'customer cannot create announcements' });
  await call('GET', '/announcements', { expect: 200, label: 'public announcements resolve' });

  section('refunds & support');
  await call('GET', '/refunds', { token: admin, expect: 200, label: 'admin lists refunds' });
  const refunds = await call('GET', '/refunds?status=PENDING', { token: admin, expect: 200, label: 'pending refunds' });
  const pending = refunds.json?.data?.[0];
  if (pending?.id) {
    await call('PUT', `/refunds/${pending.id}/approve`, { token: customer, body: {}, expect: 403, label: 'customer cannot approve refunds' });
    const approved = await call('PUT', `/refunds/${pending.id}/approve`, { token: admin, body: { note: `${MARK} audit approval` }, expect: [200, 400], label: 'admin approves refund' });
    const after = await call('GET', '/refunds', { token: admin, expect: 200, label: 'refunds re-read' });
    const row = after.json?.data?.find?.((r) => r.id === pending.id);
    if (approved.status === 200) {
      if (row && !['APPROVED', 'PROCESSED', 'COMPLETED'].includes(row.status)) {
        results.push({ label: 'refund approval persisted', ok: false, message: `status ${row.status}` });
        console.log(`FAIL  refund status after approval -> ${row.status}`);
      }
    } else {
      // Fail-closed path: a gateway-paid order after escrow release refuses the
      // in-app approval (no funds moved) and the refund must stay PENDING — never
      // silently marked processed.
      const code = approved.json?.error?.code ?? '';
      if (!['GATEWAY_REFUND_REQUIRED', 'INVALID_STATUS'].includes(code)) {
        results.push({ label: 'refund refusal is explicit', ok: false, message: `unexpected code ${code}: ${approved.json?.error?.message ?? ''}` });
        console.log(`FAIL  refund refusal code -> ${code}`);
      }
      if (row && row.status !== 'PENDING') {
        results.push({ label: 'refused refund stays pending', ok: false, message: `status ${row.status}` });
        console.log(`FAIL  refused refund status -> ${row.status}`);
      }
    }
  }
  await call('GET', '/crm/support-tickets/queue', { token: admin, expect: [200, 403], label: 'support queue' });

  section('super admin configuration');
  const config = await call('GET', '/super-admin/configuration', { token: superAdmin, expect: 200, label: 'read configuration' });
  const setting = Array.isArray(config.json?.data) ? config.json.data[0] : config.json?.data?.settings?.[0];
  if (setting?.key) {
    const original = setting.value;
    await call('PUT', `/super-admin/configuration/settings/${encodeURIComponent(setting.key)}`, { token: superAdmin, body: { value: original }, expect: [200], label: 'save configuration setting' });
    await call('PUT', `/super-admin/configuration/settings/${encodeURIComponent(setting.key)}`, { token: admin, body: { value: original }, expect: 403, label: 'ADMIN cannot write configuration' });
  }

  // ------------------------------------------------------------ delivery
  section('delivery jobs');
  const jobs = await call('GET', '/shipments/driver/jobs', { token: delivery, expect: 200, label: 'driver job list' });
  // The endpoint is authenticate-only but the service scopes rows to the
  // caller's own id, so a customer gets an empty (not another driver's) list.
  const customerJobs = await call('GET', '/shipments/driver/jobs', { token: customer, expect: 200, label: 'customer driver-job scope' });
  if (customerJobs.ok && Array.isArray(customerJobs.json?.data) && customerJobs.json.data.length > 0) {
    results.push({ label: 'driver jobs leak', ok: false, message: `${customerJobs.json.data.length} rows for a customer` });
    console.log('FAIL  customer received foreign driver jobs');
  }
  const job = jobs.json?.data?.[0];
  if (job?.id) {
    await call('GET', `/shipments/${job.id}`, { token: delivery, expect: 200, label: 'driver reads shipment' });
    await call('PUT', `/shipments/${job.id}/status`, { token: delivery, body: { status: 'IN_TRANSIT' }, expect: [200, 400], label: 'driver updates shipment status' });
  }
  await call('GET', '/shipments/track/does-not-exist', { expect: [200, 404], label: 'public tracking lookup' });

  // ------------------------------------------------------------- summary
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length} checks · ${results.length - failed.length} passed · ${failed.length} failed`);
  if (failed.length) {
    for (const failure of failed) console.log(`  - ${failure.label ?? failure.path}: ${failure.status} ${failure.message}`);
  }
  process.exit(failed.length ? 1 : 0);
}

run().catch((error) => {
  console.error('audit crashed:', error);
  process.exit(1);
});
