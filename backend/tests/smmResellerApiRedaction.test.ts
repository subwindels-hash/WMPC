import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  resolveResellerKey: vi.fn(),
  resellerServices: vi.fn(),
  walletBalance: vi.fn(),
  requestCancel: vi.fn(),
}));

vi.mock('../src/services/smmPanel.service.js', () => ({
  resolveResellerKey: mocks.resolveResellerKey,
  resellerServices: mocks.resellerServices,
  walletBalance: mocks.walletBalance,
  requestCancel: mocks.requestCancel,
}));

import { resellerApi } from '../src/controllers/smmResellerApi.controller.js';

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
}

async function invoke(body: Record<string, unknown>) {
  const req = { body, query: {}, params: {} };
  const res = makeResponse();
  let forwarded: unknown;
  await resellerApi(req as never, res as never, (error?: unknown) => { forwarded = error; });
  return { res, forwarded };
}

beforeEach(() => {
  mocks.resolveResellerKey.mockReset().mockResolvedValue({ userId: 42 });
  mocks.resellerServices.mockReset();
  mocks.walletBalance.mockReset();
  mocks.requestCancel.mockReset();
});

describe('SMM reseller API error disclosure', () => {
  it('returns a generic compatibility error for unexpected service failures', async () => {
    mocks.resellerServices.mockRejectedValue(new Error('Raw query failed: relation customer_secret_table does not exist'));

    const { res } = await invoke({ action: 'services', key: 'test-key' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ error: 'Request failed' });
  });

  it('keeps safe client errors actionable', async () => {
    mocks.walletBalance.mockRejectedValue(Object.assign(new Error('Wallet has insufficient funds'), { statusCode: 402 }));

    const { res } = await invoke({ action: 'balance', key: 'test-key' });

    expect(res.body).toEqual({ error: 'Wallet has insufficient funds' });
  });

  it('redacts unexpected cancellation failures inside batch results', async () => {
    mocks.requestCancel.mockRejectedValue(new Error('Raw query failed: private column api_secret was missing'));

    const { res } = await invoke({ action: 'cancel', key: 'test-key', order: '123' });

    expect(res.body).toEqual([{ order: 123, cancel: { error: 'Request failed' } }]);
  });
});
