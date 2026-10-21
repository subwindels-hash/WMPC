import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SubscriptionPlans from '@/components/subscriptions/SubscriptionPlans';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks }));
vi.mock('@/hooks/useIsAuthenticated', () => ({ useIsAuthenticated: () => true }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

const monthlyPlan = {
  id: 2, name: 'WMPC Prime', slug: 'wmpc-prime', description: 'Prime-style recurring benefits',
  price: '2900', billing_cycle: 'MONTHLY', features: { features: ['Priority support'] }, is_active: true, trial_days: 0,
};
const quarterlyPlan = {
  id: 4, name: 'WMPC Prime Quarterly', slug: 'wmpc-prime-quarterly', description: 'Three months of Prime with a quarterly price break',
  price: '7900', billing_cycle: 'QUARTERLY', features: { features: ['Everything in Prime', 'Quarterly price break'] }, is_active: true, trial_days: 0,
};
const annualPlan = {
  id: 3, name: 'WMPC Prime Annual', slug: 'wmpc-prime-annual', description: 'Twelve months for the price of ten',
  price: '29000', billing_cycle: 'ANNUAL', features: { features: ['Everything in Prime'] }, is_active: true, trial_days: 0,
};

const subscription = {
  id: 9, user_id: 4, plan_id: 2, status: 'ACTIVE',
  current_period_start: '2026-10-01T00:00:00.000Z', current_period_end: '2026-11-01T00:00:00.000Z',
  auto_renew: true, cancel_at_period_end: false, plan: monthlyPlan,
};
const invoices = [
  {
    id: 1, amount: '2900', status: 'PAID',
    period_start: '2026-10-01T00:00:00.000Z', period_end: '2026-11-01T00:00:00.000Z',
    paid_at: '2026-10-01T00:01:00.000Z', created_at: '2026-10-01T00:00:00.000Z',
  },
];

beforeEach(() => {
  mocks.get.mockReset();
  mocks.post.mockReset();
  mocks.post.mockResolvedValue({ data: { data: subscription } });
  mocks.get.mockImplementation((url: string) => {
    if (url === '/subscriptions/plans') return Promise.resolve({ data: { data: [monthlyPlan, quarterlyPlan, annualPlan] } });
    if (url === '/subscriptions/me') return Promise.resolve({ data: { data: subscription } });
    if (url === '/subscriptions/me/invoices') return Promise.resolve({ data: { data: invoices } });
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
});

function subscriptionPanel() {
  const panel = document.querySelector('section[aria-labelledby="my-subscription-heading"]');
  expect(panel).not.toBeNull();
  return within(panel as HTMLElement);
}

describe('customer subscription management', () => {
  it('shows the active plan, billing dates and paid invoices', async () => {
    render(<SubscriptionPlans />);

    expect(await screen.findAllByRole('heading', { name: 'WMPC Prime' })).toHaveLength(2);
    const panel = subscriptionPanel();
    expect(panel.getByText('Active')).toBeInTheDocument();
    expect(panel.getByText('₦2,900 / month')).toBeInTheDocument();
    expect(panel.getByText('On — charged to your wallet')).toBeInTheDocument();
    expect(panel.getByText('₦2,900')).toBeInTheDocument();
    expect(panel.getByText('Paid')).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith('/subscriptions/me');
    expect(mocks.get).toHaveBeenCalledWith('/subscriptions/me/invoices');
  });

  it('pauses the subscription through the real endpoint', async () => {
    render(<SubscriptionPlans />);
    await screen.findAllByRole('heading', { name: 'WMPC Prime' });

    fireEvent.click(subscriptionPanel().getByRole('button', { name: 'Pause' }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/subscriptions/pause'));
  });

  it('offers cancel-at-period-end and immediate cancel as separate choices', async () => {
    render(<SubscriptionPlans />);
    await screen.findAllByRole('heading', { name: 'WMPC Prime' });

    fireEvent.click(subscriptionPanel().getByRole('button', { name: 'Cancel' }));
    const dialog = screen.getByRole('dialog', { name: /Cancel WMPC Prime/ });
    expect(within(dialog).getByRole('button', { name: 'Cancel immediately' })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel at period end' }));

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/subscriptions/cancel', { atPeriodEnd: true }),
    );
  });

  it('switches plans only after confirmation and sends the selected plan id', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<SubscriptionPlans />);
    await screen.findAllByRole('heading', { name: 'WMPC Prime Annual' });

    fireEvent.click(screen.getByRole('button', { name: 'Switch · ₦29,000' }));

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/subscriptions/change-plan', { planId: 3 }),
    );
    expect(confirm).toHaveBeenCalled();
  });

  it('offers quarterly membership and switches to it at the quarterly price', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<SubscriptionPlans />);
    await screen.findAllByRole('heading', { name: 'WMPC Prime Quarterly' });

    const card = within(screen.getByRole('article', { name: 'WMPC Prime Quarterly plan' }));
    expect(card.getByText('₦7,900')).toBeInTheDocument();
    expect(card.getByText('/ quarter')).toBeInTheDocument();
    expect(card.getByText('₦2,633.33/month effective')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Switch · ₦7,900' }));

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/subscriptions/change-plan', { planId: 4 }),
    );
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Switch to WMPC Prime Quarterly for ₦7,900 / quarter?'));
  });

  it('does not call the API when the confirmation is declined', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<SubscriptionPlans />);
    await screen.findAllByRole('heading', { name: 'WMPC Prime Annual' });

    fireEvent.click(screen.getByRole('button', { name: 'Switch · ₦29,000' }));

    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('surfaces plan changes the server rejects', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mocks.post.mockRejectedValueOnce({ response: { data: { error: { message: 'Wallet balance is insufficient' } } } });
    render(<SubscriptionPlans />);
    await screen.findAllByRole('heading', { name: 'WMPC Prime Annual' });

    fireEvent.click(screen.getByRole('button', { name: 'Switch · ₦29,000' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Wallet balance is insufficient');
  });
});
