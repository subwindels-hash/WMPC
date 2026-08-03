import { describe, it, expect } from 'vitest';
import { isLive, effectivePrice } from '../src/services/flashSale.service.js';
import type { Prisma } from '@prisma/client';

function sale(over: Partial<ReturnType<typeof saleProto>> = {}) {
  return { ...saleProto(), ...over };
}
function saleProto() {
  return {
    starts_at: new Date('2026-08-01T00:00:00Z'),
    ends_at: new Date('2026-08-10T00:00:00Z'),
    is_active: true,
    stock_limit: null as number | null,
    claimed_count: 0,
  };
}

describe('flash sales: isLive', () => {
  const mid = new Date('2026-08-05T00:00:00Z');

  it('is live when active, within window, and stock remains', () => {
    expect(isLive(sale(), mid)).toBe(true);
  });

  it('is not live before start or after end', () => {
    expect(isLive(sale(), new Date('2026-07-31T00:00:00Z'))).toBe(false);
    expect(isLive(sale(), new Date('2026-08-11T00:00:00Z'))).toBe(false);
  });

  it('is not live when inactive', () => {
    expect(isLive(sale({ is_active: false }), mid)).toBe(false);
  });

  it('is not live when claimed stock is exhausted', () => {
    expect(isLive(sale({ stock_limit: 10, claimed_count: 10 }), mid)).toBe(false);
    expect(isLive(sale({ stock_limit: 10, claimed_count: 9 }), mid)).toBe(true);
  });

  it('ignores stock when stock_limit is null', () => {
    expect(isLive(sale({ stock_limit: null, claimed_count: 999 }), mid)).toBe(true);
  });
});

describe('flash sales: effectivePrice', () => {
  it('returns base price when no live sale', () => {
    expect(effectivePrice(1000, null, false)).toBe(1000);
    expect(effectivePrice(1000, { sale_price: 800 as unknown as Prisma.Decimal }, false)).toBe(1000);
  });

  it('returns sale price when live and lower', () => {
    expect(effectivePrice(1000, { sale_price: 800 as unknown as Prisma.Decimal }, true)).toBe(800);
  });

  it('never returns a sale price above base', () => {
    expect(effectivePrice(1000, { sale_price: 1200 as unknown as Prisma.Decimal }, true)).toBe(1000);
  });
});
