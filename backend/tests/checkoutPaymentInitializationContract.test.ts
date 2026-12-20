import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

// No database or provider call: reproduce the controller's actual parsing path.
const mocks = vi.hoisted(() => ({ initialize: vi.fn(), tenant: vi.fn() }));
vi.mock('../src/services/paymentGateway.service.js', () => ({ initializePayment: mocks.initialize }));
vi.mock('../src/config/database.js', () => ({ withTenantContext: mocks.tenant }));
import { initializePayment } from '../src/controllers/payment.controller.js';

async function submit(body: unknown) {
  const next = vi.fn();
  const response = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
  await initializePayment({ user: { userId: 10 }, body } as Request, response as unknown as Response, next as NextFunction);
  return { next, response };
}

describe('checkout payment initialization controller contract', () => {
  it('rejects the current mobile request before database or gateway use because amount is absent', async () => {
    mocks.initialize.mockClear();
    mocks.tenant.mockClear();
    const { next } = await submit({ gateway: 'PAYSTACK', orderId: 123, currency: 'NGN' });
    expect(next).toHaveBeenCalledOnce();
    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(ZodError);
    expect((error as ZodError).issues).toEqual(expect.arrayContaining([expect.objectContaining({ path: ['amount'] })]));
    expect(mocks.tenant).not.toHaveBeenCalled();
    expect(mocks.initialize).not.toHaveBeenCalled();
  });

  it('forwards a syntactically valid amount, currency and order ID without an order lookup in this controller', async () => {
    mocks.initialize.mockReset().mockResolvedValue({ reference: 'local-test' });
    mocks.tenant.mockReset().mockResolvedValue({ email: 'customer@example.test' });
    const { next, response } = await submit({ gateway: 'PAYSTACK', orderId: 123, amount: 5, currency: 'USD' });
    expect(next).not.toHaveBeenCalled();
    expect(mocks.tenant).toHaveBeenCalledTimes(1);
    expect(mocks.initialize).toHaveBeenCalledWith(expect.objectContaining({ userId: 10, orderId: 123, amount: 5, currency: 'USD' }));
    expect(response.status).toHaveBeenCalledWith(201);
  });

  it('rejects a nonpositive amount or currency not exactly three characters before calling the provider', async () => {
    mocks.initialize.mockClear();
    mocks.tenant.mockClear();
    for (const body of [
      { gateway: 'PAYSTACK', orderId: 123, amount: 0, currency: 'NGN' },
      { gateway: 'PAYSTACK', orderId: 123, amount: 5, currency: 'N' },
    ]) {
      const { next } = await submit(body);
      expect(next.mock.calls[0][0]).toBeInstanceOf(ZodError);
    }
    expect(mocks.tenant).not.toHaveBeenCalled();
    expect(mocks.initialize).not.toHaveBeenCalled();
  });
});
