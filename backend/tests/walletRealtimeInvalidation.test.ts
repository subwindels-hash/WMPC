import { describe, expect, it, vi } from 'vitest';
import { appendWalletInvalidation } from '../src/services/wallet.service.js';

describe('wallet realtime invalidations', () => {
  it('targets only the wallet owner and skips internal accounting wallets', async () => {
    const create = vi.fn().mockResolvedValue({ id: 1n, event_id: 'wallet-event' });
    const tx = {
      wallet: {
        findUnique: vi.fn().mockResolvedValue({
          id: 42,
          user_id: 7,
          updated_at: new Date('2026-10-22T00:00:00.000Z'),
        }),
      },
      realtimeEvent: { create },
    } as never;

    await appendWalletInvalidation(tx, 42);

    expect(create).toHaveBeenCalledOnce();
    expect(create.mock.calls[0][0].data).toMatchObject({
      event_type: 'wallet.balance_updated',
      entity_type: 'wallet',
      entity_id: 42,
      target_user_ids: [7],
      target_roles: [],
      target_tenant: false,
      is_public: false,
      payload: { version: '2026-10-22T00:00:00.000Z' },
    });

    create.mockClear();
    (tx as any).wallet.findUnique.mockResolvedValue({ id: 43, user_id: -1, updated_at: new Date() });
    await appendWalletInvalidation(tx, 43);
    expect(create).not.toHaveBeenCalled();
  });
});
