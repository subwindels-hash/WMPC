import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve('..');
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');

/**
 * WINDELS AI OS Integration Gateway — Stage 2 completion contracts.
 * Static security/financial-integrity checks: the gateway must expose the full
 * surface, keep WINDELS read/request-only, never grant protected financial
 * operations, and keep docs/OpenAPI aligned with the implementation.
 */
describe('windels Stage 2 — gateway surface', () => {
  const routes = read('backend/src/routes/windels.routes.ts');
  const controller = read('backend/src/controllers/windels.controller.ts');
  const gateway = read('backend/src/services/windels/windels.gateway.service.ts');
  const constants = read('backend/src/services/windels/windels.constants.ts');
  const middleware = read('backend/src/middleware/windels.auth.middleware.ts');

  it('registers the versioned integration gateway under /integrations/windels', () => {
    const index = read('backend/src/routes/index.ts');
    expect(index).toContain("router.use('/integrations/windels', windelsRoutes)");
  });

  it('exposes the complete Stage 2 endpoint surface', () => {
    for (const contract of [
      "router.post('/auth/token'",
      "router.get('/catalog/search'",
      "router.get('/catalog/products/:id'",
      "router.get('/catalog/products/:id/inventory'",
      "router.get('/cart'",
      "router.post('/cart/items'",
      "router.patch('/cart/items/:productId'",
      "router.delete('/cart/items/:productId'",
      "router.delete('/cart'",
      "router.post('/checkout'",
      "router.get('/checkout/:orderId'",
      "router.post('/checkout/:orderId/refresh'",
      "router.get('/payment/methods'",
      "router.post('/payment/initiate'",
      "router.get('/payment/status'",
      "router.get('/gift-cards/validate'",
      "router.post('/gift-cards/apply'",
      "router.get('/orders'",
      "router.get('/orders/:orderId'",
      "router.get('/orders/:orderId/tracking'",
      "router.post('/orders/:orderId/cancel'",
      "router.post('/refunds'",
      "router.get('/refunds/:orderId'",
      "router.get('/customer/context'",
    ]) expect(routes).toContain(contract);
  });

  it('applies idempotency to every state-changing endpoint', () => {
    for (const contract of [
      "router.post('/checkout', ...svc, requireCapability('checkout:create'), checkoutLimiter, windelsIdempotency",
      "router.post('/payment/initiate', ...svc, requireCapability('checkout:create'), paymentLimiter, windelsIdempotency",
      "router.post('/gift-cards/apply', ...svc, requireCapability('giftcard:apply'), giftLimiter, windelsIdempotency",
      "router.post('/orders/:orderId/cancel', ...svc, requireCapability('orders:cancel_request'), paymentLimiter, windelsIdempotency",
      "router.post('/refunds', ...svc, requireCapability('refund:request'), paymentLimiter, windelsIdempotency",
    ]) expect(routes).toContain(contract);
    expect(middleware).toContain("req.headers['idempotency-key']");
    expect(controller).toContain('runIdempotent');
  });

  it('enforces the capability model on every commerce route (least privilege)', () => {
    const grants = routes.match(/requireCapability\('([a-z_:]+)'\)/g) ?? [];
    const granted = grants.map((g) => g.replace(/requireCapability\('|'\)/g, ''));
    for (const cap of granted) {
      expect(constants).toContain(`'${cap}'`);
    }
    // Pin sensitive route-to-capability mappings, not merely the set of
    // capabilities that happened to appear in the source.
    for (const route of [
      "router.get('/payment/status', ...svc, requireCapability('payment_status:read')",
      "router.get('/gift-cards/transactions', ...svc, requireCapability('giftcard:validate')",
      "router.post('/payment/initiate', ...svc, requireCapability('checkout:create')",
      "router.post('/refunds', ...svc, requireCapability('refund:request')",
      "router.post('/orders/:orderId/cancel', ...svc, requireCapability('orders:cancel_request')",
    ]) expect(routes).toContain(route);
    // Protected financial operations must never appear as gateway grants.
    for (const cap of ['ledger:write', 'wallet:write', 'settlement:write', 'payment_verification:override', 'admin:*', 'inventory:write', 'orders:create_paid', 'refund:execute']) {
      expect(granted).not.toContain(cap);
    }
  });

  it('never trusts WINDELS-supplied identity without validating it', () => {
    expect(middleware).toContain('windelsTenantUserGuard');
    expect(middleware).toContain("'WINDELS-supplied user is not an active WMPC user'");
    expect(middleware).toContain("'WINDELS user does not belong to the requested tenant'");
    expect(middleware).toContain("'Tenant not found or inactive'");
  });

  it('keeps payment verification read-only (no client-confirmation endpoint)', () => {
    // The gateway exposes status READS only; verification runs on the
    // provider webhook pipeline inside the existing payment engine.
    expect(gateway).toContain('NO endpoint that accepts');
    expect(routes).toContain("router.get('/payment/status'");
    expect(routes).not.toContain("router.post('/payment/confirm'");
    expect(routes).not.toContain("router.post('/payment/verify");
  });

  it('audits gateway operations with actor + service + request ids', () => {
    expect(gateway).toContain('auditGatewayOperation');
    expect(gateway).toContain("action_type: input.action");
    expect(controller).toContain('WINDELS_CHECKOUT_CREATE');
    expect(controller).toContain('WINDELS_PAYMENT_INITIATE');
    expect(controller).toContain('WINDELS_GIFTCARD_APPLY');
    expect(controller).toContain('WINDELS_REFUND_REQUEST');
    expect(controller).toContain('WINDELS_ORDER_CANCEL');
  });

  it('publishes the required commerce events from authoritative flows', () => {
    expect(gateway).toContain("publishEventSafe('checkout.created'");
    expect(gateway).toContain("publishEventSafe('order.created'");
    expect(gateway).toContain("publishEventSafe('payment.created'");
    expect(gateway).toContain("publishEventSafe('order.cancelled'");
    expect(gateway).toContain("publishEvent('giftcard.applied'");
    expect(gateway).toContain("publishEvent('refund.completed'");
  });

  it('keeps WINDELS on the API boundary — no DB credentials or direct financial writes', () => {
    const all = [routes, controller, gateway, middleware, constants].join('\n');
    expect(all).not.toMatch(/postgres(ql)?:\/\/|DATABASE_URL\s*=|redis:\/\//);
    for (const banned of ['ledger.create', 'vendorWallet.update', 'prisma.settlement', "prisma.ledgerEntry.create"]) {
      expect(all).not.toContain(banned);
    }
  });
});

describe('windels Stage 2 — docs & OpenAPI alignment', () => {
  it('documents the integration contract', () => {
    const doc = read('backend/docs/WINDELS_INTEGRATION.md');
    for (const contract of ['/integrations/windels', 'Idempotency-Key', 'inventory', 'refresh', 'cancel', 'WINDELS_AI_OS', 'never verified from a client claim']) {
      expect(doc.toLowerCase()).toContain(contract.toLowerCase());
    }
  });

  it('keeps the OpenAPI spec aligned with the implementation', () => {
    const spec = read('backend/docs/windels.openapi.yaml');
    // Server-relative paths (server URL: /api/v1/integrations/windels).
    expect(spec).toContain('/api/v1/integrations/windels');
    for (const path of [
      '/auth/token:',
      '/catalog/products/{id}/inventory:',
      '/checkout/{orderId}/refresh:',
      '/orders/{orderId}/cancel:',
    ]) expect(spec).toContain(path);
    expect(spec).toContain('Idempotency-Key');
  });

  it('reuses existing WMPC systems rather than duplicating them', () => {
    const all = read('backend/src/services/windels/windels.gateway.service.ts');
    // Thin adapters over authoritative services.
    for (const reuse of ['order.service.js', 'refund.service.js', 'search.service.js', 'product.service.js', 'cartRecovery.service.js', 'paymentIntentEngine.service.js', 'giftCardPlatform.service.js']) {
      expect(all).toContain(reuse);
    }
    // The gateway must not own financial ledgers.
    expect(all).not.toMatch(/function (credit|debit)(Wallet|Ledger)/);
  });
});
