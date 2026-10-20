import { describe, it, expect } from 'vitest';
import { createHmac } from 'crypto';
import {
  WINDELS_CAPABILITIES,
  WINDELS_PROTECTED_CAPABILITIES,
  WINDELS_EVENT_TYPES,
  WINDELS_DEFAULT_CAPABILITIES,
} from '../src/services/windels/windels.constants.js';
import { hasCapability, assertCapability, assertNotProtected } from '../src/services/windels/windels.auth.service.js';
import { toWindelsError } from '../src/services/windels/windels.errors.js';
import { verifyWindelsSignature } from '../src/services/windels/windels.events.service.js';

describe('windels — capability model', () => {
  it('grants the default safe capabilities', () => {
    expect(WINDELS_DEFAULT_CAPABILITIES).toContain('cart:read');
    expect(WINDELS_DEFAULT_CAPABILITIES).toContain('checkout:create');
    expect(WINDELS_DEFAULT_CAPABILITIES).toContain('orders:read');
  });

  it('hasCapability checks the granted scope', () => {
    const scope = ['catalog:read', 'cart:read'];
    expect(hasCapability(scope as any, 'catalog:read')).toBe(true);
    expect(hasCapability(scope as any, 'cart:write')).toBe(false);
    expect(hasCapability(undefined, 'catalog:read')).toBe(false);
  });

  it('assertCapability throws FORBIDDEN when the capability is not granted', () => {
    const scope = ['catalog:read'];
    expect(() => assertCapability(scope as any, 'ledger:write' as any)).toThrowError(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(() => assertCapability(scope as any, 'catalog:read')).not.toThrow();
  });

  it('never grants protected capabilities (financial mutators + admin)', () => {
    // Assert protected operations are NOT present in the grantable set.
    for (const cap of ['ledger:write', 'wallet:write', 'settlement:write', 'payment_verification:override', 'admin:*', 'inventory:write', 'orders:create_paid', 'refund:execute']) {
      expect(WINDELS_CAPABILITIES).not.toContain(cap);
      expect(WINDELS_PROTECTED_CAPABILITIES).toContain(cap);
    }
  });

  it('assertNotProtected blocks protected capability strings', () => {
    expect(() => assertNotProtected('ledger:write')).toThrow(/protected/);
    expect(() => assertNotProtected('settlement:write')).toThrow(/protected/);
    expect(() => assertNotProtected('catalog:read')).not.toThrow();
  });

  it('grants the Stage 2 request capabilities (cancellation is a request, never execution)', () => {
    expect(WINDELS_CAPABILITIES).toContain('orders:cancel_request');
    expect(WINDELS_DEFAULT_CAPABILITIES).toContain('orders:cancel_request');
    expect(WINDELS_PROTECTED_CAPABILITIES).not.toContain('orders:cancel_request');
    // Execution-level financial mutators stay protected.
    expect(WINDELS_PROTECTED_CAPABILITIES).toContain('orders:create_paid');
    expect(WINDELS_PROTECTED_CAPABILITIES).toContain('refund:execute');
  });
});

describe('windels — standardized error contract', () => {
  it('maps auth failures to UNAUTHORIZED', () => {
    const e = toWindelsError({ statusCode: 401, code: 'INVALID_TOKEN', message: 'bad token' });
    expect(e.code).toBe('UNAUTHORIZED');
    expect(e.statusCode).toBe(401);
  });

  it('maps forbidden to FORBIDDEN', () => {
    expect(toWindelsError({ statusCode: 403, code: 'FORBIDDEN', message: 'nope' }).code).toBe('FORBIDDEN');
  });

  it('maps order not found and generic not-found distinctly', () => {
    expect(toWindelsError({ statusCode: 404, code: 'ORDER_NOT_FOUND', message: 'x' }).code).toBe('ORDER_NOT_FOUND');
    expect(toWindelsError({ statusCode: 404, code: 'NOT_FOUND', message: 'x' }).code).toBe('RESOURCE_NOT_FOUND');
  });

  it('maps gift card and payment states', () => {
    expect(toWindelsError({ statusCode: 400, code: 'INSUFFICIENT_BALANCE', message: 'x' }).code).toBe('GIFT_CARD_INSUFFICIENT_BALANCE');
    expect(toWindelsError({ statusCode: 202, code: 'PAYMENT_PENDING', message: 'x' }).code).toBe('PAYMENT_PENDING');
    expect(toWindelsError({ statusCode: 402, code: 'PAYMENT_FAILED', message: 'x' }).code).toBe('PAYMENT_FAILED');
  });

  it('maps rate limit and idempotency conflicts', () => {
    expect(toWindelsError({ statusCode: 429 }).code).toBe('RATE_LIMITED');
    expect(toWindelsError({ statusCode: 409, code: 'DUPLICATE_WEBHOOK', message: 'x' }).code).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('maps Stage 2 flows: refund duplicates and invalid status transitions', () => {
    expect(toWindelsError({ statusCode: 409, code: 'REFUND_EXISTS', message: 'x' }).code).toBe('IDEMPOTENCY_CONFLICT');
    expect(toWindelsError({ statusCode: 409, code: 'INVALID_STATUS_TRANSITION', message: 'x' }).code).toBe('INVALID_REQUEST');
  });

  it('redacts every WINDELS 5xx before translating any application code', () => {
    for (const error of [
      { statusCode: 500, code: 'DB_ERR', message: 'select * from users', details: { query: 'private SQL' } },
      // Even a code normally mapped to a safe 4xx must not override the 5xx
      // status or carry its internal message through this custom handler.
      { statusCode: 502, code: 'FORBIDDEN', message: 'database password leaked' },
    ]) {
      expect(toWindelsError(error)).toEqual({
        statusCode: error.statusCode,
        code: 'WMPC_INTERNAL_ERROR',
        message: 'WMPC internal error',
      });
    }
  });
});

describe('windels — event contract', () => {
  it('covers all required commerce event types', () => {
    for (const t of ['payment.created', 'payment.completed', 'payment.failed', 'checkout.created', 'order.created', 'order.shipped', 'order.delivered', 'giftcard.applied', 'refund.completed', 'inventory.updated', 'shipment.updated', 'settlement.updated']) {
      expect(WINDELS_EVENT_TYPES).toContain(t);
    }
  });

  it('verifies a WMPC outbound event HMAC signature and rejects tampering', () => {
    const secret = 'delivery-secret';
    const body = JSON.stringify({ eventType: 'order.created', data: { orderId: 1 } });
    const sig = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
    expect(verifyWindelsSignature(body, sig, secret)).toBe(true);
    expect(verifyWindelsSignature(body, 'sha256=deadbeef', secret)).toBe(false);
    expect(verifyWindelsSignature(body, sig, 'wrong')).toBe(false);
    expect(verifyWindelsSignature(body, undefined, secret)).toBe(false);
  });
});
