import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The bank list is the one leg of this page that can be switched off by the
// environment (503 GIFT_CARD_TRADING_DISABLED) while trading still works. It
// used to be caught into `[]`, which left "Choose bank" empty and the verify
// button permanently disabled with no explanation, so this pins that the
// server's reason is surfaced next to the bank form.
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('@/lib/api', () => ({ default: { get: mocks.get, post: mocks.post } }));
vi.mock('@/components/auth/ProtectedRoute', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/components/layout/DashboardLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));

import GiftCardTradingPage from '@/app/dashboard/gift-card-trading/page';

const payoutDisabled = {
  response: {
    status: 503,
    data: { success: false, error: { code: 'GIFT_CARD_TRADING_DISABLED', message: 'Gift-card trading and its dedicated payout capability are not enabled for this environment' } },
  },
};

beforeEach(() => {
  mocks.get.mockReset();
  mocks.post.mockReset();
  mocks.get.mockImplementation((url: string) => {
    if (url.startsWith('/gift-card-trading/payouts/banks')) return Promise.reject(payoutDisabled);
    return Promise.resolve({ data: { data: [] } });
  });
});

describe('gift-card trading payout availability', () => {
  it('shows why bank verification is unavailable instead of an unexplained empty select', async () => {
    render(<GiftCardTradingPage />);

    const notice = await screen.findByText(/Bank verification is unavailable right now/i);
    expect(notice).toHaveTextContent('payouts are not enabled for this environment yet');
    expect(notice).not.toHaveTextContent('An internal error occurred');
    expect(screen.getByRole('status')).toHaveTextContent(/Bank verification is unavailable/i);
  });

  it('does not show the notice when the bank list loads', async () => {
    mocks.get.mockImplementation((url: string) => {
      if (url.startsWith('/gift-card-trading/payouts/banks')) return Promise.resolve({ data: { data: [{ code: '058', name: 'GTBank', country: 'NG', currency: 'NGN' }] } });
      return Promise.resolve({ data: { data: [] } });
    });

    render(<GiftCardTradingPage />);
    await screen.findByRole('heading', { name: /Verified bank accounts/i });
    await screen.findByRole('option', { name: 'GTBank' });

    expect(screen.queryByText(/Bank verification is unavailable right now/i)).not.toBeInTheDocument();
  });
});
