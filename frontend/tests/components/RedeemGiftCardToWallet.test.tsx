import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authReducer from '@/store/authSlice';
import walletReducer from '@/store/walletSlice';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('@/lib/api', () => ({ default: { get: mocks.get, post: mocks.post } }));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

import RedeemGiftCardToWallet from '@/components/wallet/RedeemGiftCardToWallet';
import toast from 'react-hot-toast';

function mount() {
  const store = configureStore({ reducer: { auth: authReducer, wallet: walletReducer } });
  return render(
    <Provider store={store}>
      <RedeemGiftCardToWallet />
    </Provider>,
  );
}

const ownedCard = {
  id: 41,
  serial: 'WMPC-GC-TESTCARD01',
  amount: 5000,
  formatted_value: '₦5,000.00',
  balance: 5000,
  formatted_balance: '₦5,000.00',
  currency: 'NGN',
  status: 'Active',
  raw_status: 'ACTIVE',
  pin_required: false,
};

beforeEach(() => {
  mocks.get.mockReset();
  mocks.post.mockReset();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
  mocks.get.mockResolvedValue({ data: { data: [] } });
  mocks.post.mockResolvedValue({
    data: { data: { wallet_amount: 5000, wallet_currency: 'NGN', reference: 'WMPC-GCR-TEST' } },
  });
});

describe('Redeem WMPC Gift Card to account wallet', () => {
  it('posts the presented code to the wallet redeem endpoint', async () => {
    mount();
    await screen.findByRole('heading', { name: /Redeem WMPC Gift Card/i });

    await userEvent.type(screen.getByLabelText(/Gift card code/i), 'wmpc-abcd-efgh-ijkl');
    await userEvent.type(screen.getByLabelText(/PIN/i), '908172');
    await userEvent.click(screen.getByRole('button', { name: /Redeem to wallet/i }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalled());
    const [url, body, config] = mocks.post.mock.calls[0];
    expect(url).toBe('/wallet/redeem-gift-card');
    expect(body.code).toBe('wmpc-abcd-efgh-ijkl');
    expect(body.pin).toBe('908172');
    expect(body.idempotency_key).toEqual(expect.any(String));
    expect(config.headers['Idempotency-Key']).toBe(body.idempotency_key);
    expect(toast.success).toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: /Gift card redeemed/i })).toBeInTheDocument();
  });

  it('redeems an owned card by card_id after confirmation', async () => {
    mocks.get.mockResolvedValue({ data: { data: [ownedCard] } });
    mount();

    const redeem = await screen.findByRole('button', { name: /^Redeem$/i });
    await userEvent.click(redeem);
    await screen.findByRole('heading', { name: /Redeem to your WMPC Wallet/i });
    await userEvent.click(screen.getByRole('button', { name: /Confirm redemption/i }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalled());
    const [url, body] = mocks.post.mock.calls[0];
    expect(url).toBe('/wallet/redeem-gift-card');
    expect(body.card_id).toBe(41);
    expect(body.code).toBeUndefined();
  });

  it('does not call the API when the code is empty', async () => {
    mount();
    await screen.findByLabelText(/Gift card code/i);
    await userEvent.click(screen.getByRole('button', { name: /Redeem to wallet/i }));
    expect(mocks.post).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });
});
