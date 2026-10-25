import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

// Regression: non-numeric query params used to become NaN and reach Prisma
// (`new Date(NaN)`, `skip: NaN`, `take: NaN`), which surfaced as a 500
// INTERNAL_ERROR on /admin/reports/revenue, /admin/reports/tax and
// /admin/audit-log. The controller must fall back to safe defaults instead.

const { revenueTimeSeriesMock, taxSummaryMock } = vi.hoisted(() => ({
  revenueTimeSeriesMock: vi.fn(),
  taxSummaryMock: vi.fn(),
}));

vi.mock('../src/services/adminReporting.service.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    revenueTimeSeries: revenueTimeSeriesMock,
    taxSummary: taxSummaryMock,
  };
});

import { getRevenueSeries, getTaxSummary } from '../src/controllers/admin.controller.js';
import { numberParam, intParam } from '../src/utils/queryParams.js';

function makeRes() {
  const json = vi.fn();
  const res = { status: vi.fn().mockReturnThis(), json, setHeader: vi.fn(), send: vi.fn() } as unknown as Response;
  return { res, json };
}

function adminReq(query: Record<string, string>): Request {
  return { query, user: { userId: 1, roleName: 'SUPER_ADMIN' } } as unknown as Request;
}

describe('admin reporting query param hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    revenueTimeSeriesMock.mockResolvedValue({ series: [] });
    taxSummaryMock.mockResolvedValue({ gross: 0, tax: 0 });
  });

  it('falls back to 30 days for a non-numeric revenue range', async () => {
    const { res } = makeRes();
    await getRevenueSeries(adminReq({ days: 'abc' }), res, vi.fn() as unknown as NextFunction);
    expect(revenueTimeSeriesMock).toHaveBeenCalledWith(30);
  });

  it('clamps revenue range to 1–180 days', async () => {
    const { res } = makeRes();
    await getRevenueSeries(adminReq({ days: '99999' }), res, vi.fn() as unknown as NextFunction);
    expect(revenueTimeSeriesMock).toHaveBeenCalledWith(180);

    await getRevenueSeries(adminReq({ days: '-4' }), res, vi.fn() as unknown as NextFunction);
    expect(revenueTimeSeriesMock).toHaveBeenLastCalledWith(1);
  });

  it('falls back to the default tax rate and range for garbage values', async () => {
    const { res } = makeRes();
    await getTaxSummary(adminReq({ rate: 'abc', days: 'abc' }), res, vi.fn() as unknown as NextFunction);
    expect(taxSummaryMock).toHaveBeenCalledWith(7.5, 30);
  });

  it('never produces NaN pagination for the audit log query', () => {
    // /admin/audit-log used these values to build `skip`/`take`.
    expect(numberParam('abc', 50, 1, 100)).toBe(50);
    expect(numberParam('2', 1, 1, 100_000)).toBe(2);
    expect((numberParam('2', 1, 1, 100_000) - 1) * numberParam('abc', 50, 1, 100)).toBe(50);
    expect(numberParam('5000', 50, 1, 100)).toBe(100);
  });

  it('parses integers and honour bounds', () => {
    expect(intParam('7.9', 1, 1, 10)).toBe(7);
    expect(intParam('', 3, 1, 10)).toBe(3);
    expect(intParam(undefined, 3, 1, 10)).toBe(3);
    expect(intParam('0', 3, 1, 10)).toBe(1);
    expect(intParam('Infinity', 3, 1, 10)).toBe(3);
  });

  it('does not call next() with an error for garbage params', async () => {
    const next = vi.fn() as unknown as NextFunction;
    const { res } = makeRes();
    await getRevenueSeries(adminReq({ days: 'nope' }), res, next);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('refund list scoping', () => {
  it('scopes customers to their own orders and vendors to orders they sold', async () => {
    const { buildRefundListWhere } = await import('../src/services/refund.service.js');
    expect(buildRefundListWhere({ userId: 7, role: 'CUSTOMER' })).toEqual({ order: { customer_id: 7 } });
    expect(buildRefundListWhere({ userId: 9, role: 'VENDOR' })).toEqual({ order: { vendor_id: 9 } });
    expect(buildRefundListWhere({ status: 'PENDING' })).toEqual({ status: 'PENDING' });
    expect(buildRefundListWhere({ userId: 7, role: 'CUSTOMER', status: 'PENDING' })).toEqual({ order: { customer_id: 7 }, status: 'PENDING' });
  });
});
