import { fireEvent, render, screen, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PlanShowcase from '@/components/subscriptions/PlanShowcase';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks }));
vi.mock('@/hooks/useIsAuthenticated', () => ({ useIsAuthenticated: () => false }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

const plans = [
  {
    id: 1, name: 'WMPC Basic', slug: 'wmpc-basic', description: 'Free access to marketplace features',
    price: '0', billing_cycle: 'MONTHLY', features: { features: ['Standard product browsing', 'Community access'] },
    is_active: true, trial_days: 0,
  },
  {
    id: 2, name: 'WMPC Prime', slug: 'wmpc-prime', description: 'Prime-style recurring benefits',
    price: '2900', billing_cycle: 'MONTHLY', features: { features: ['Priority support', 'Early event access'] },
    is_active: true, trial_days: 14,
  },
  {
    id: 3, name: 'WMPC Prime Quarterly', slug: 'wmpc-prime-quarterly', description: 'Three months of Prime with a quarterly price break',
    price: '7900', billing_cycle: 'QUARTERLY', features: { features: ['Everything in Prime', 'Quarterly price break'] },
    is_active: true, trial_days: 0,
  },
  {
    id: 4, name: 'WMPC Prime Annual', slug: 'wmpc-prime-annual', description: 'Twelve months for the price of ten',
    price: '29000', billing_cycle: 'ANNUAL', features: { features: ['Everything in Prime'] },
    is_active: true, trial_days: 0,
  },
];

beforeEach(() => {
  mocks.get.mockReset();
  mocks.post.mockReset();
  mocks.get.mockResolvedValue({ data: { data: plans } });
});

describe('public plan showcase', () => {
  it('renders every API plan with its real price and feature list', async () => {
    render(<PlanShowcase />);

    expect(await screen.findByRole('heading', { name: 'WMPC Basic' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'WMPC Prime' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'WMPC Prime Annual' })).toBeInTheDocument();

    const basic = within(screen.getByRole('article', { name: 'WMPC Basic plan' }));
    expect(basic.getByText('Standard product browsing')).toBeInTheDocument();
    expect(basic.getByText('Free')).toBeInTheDocument();

    const prime = within(screen.getByRole('article', { name: 'WMPC Prime plan' }));
    expect(prime.getByText('₦2,900')).toBeInTheDocument();
    expect(prime.getByText('14-day free trial')).toBeInTheDocument();

    const quarterly = within(screen.getByRole('article', { name: 'WMPC Prime Quarterly plan' }));
    expect(quarterly.getByText('₦7,900')).toBeInTheDocument();
    expect(quarterly.getByText('/ quarter')).toBeInTheDocument();
    // 7,900 / 3 months — the comparison shoppers actually make.
    expect(quarterly.getByText('₦2,633.33/month effective · billed quarterly')).toBeInTheDocument();
    expect(quarterly.getByText('Quarterly price break')).toBeInTheDocument();

    const annual = within(screen.getByRole('article', { name: 'WMPC Prime Annual plan' }));
    expect(annual.getByText('₦29,000')).toBeInTheDocument();

    expect(mocks.get).toHaveBeenCalledWith('/subscriptions/plans');
  });

  it('filters by billing cycle without losing the comparison table', async () => {
    render(<PlanShowcase />);
    await screen.findByRole('heading', { name: 'WMPC Basic' });

    fireEvent.click(screen.getByRole('button', { name: 'Annual' }));

    expect(screen.queryByRole('heading', { name: 'WMPC Basic' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'WMPC Prime Annual' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Compare plans' })).toBeInTheDocument();
  });

  it('lists quarterly plans under the Quarterly filter', async () => {
    render(<PlanShowcase />);
    await screen.findByRole('heading', { name: 'WMPC Basic' });

    fireEvent.click(screen.getByRole('button', { name: 'Quarterly' }));

    expect(screen.getByRole('heading', { name: 'WMPC Prime Quarterly' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'WMPC Basic' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'WMPC Prime Annual' })).not.toBeInTheDocument();
    expect(screen.queryByText('No plans in this billing cycle yet.')).not.toBeInTheDocument();
  });

  it('asks guests to sign in rather than pretending to subscribe', async () => {
    render(<PlanShowcase />);
    await screen.findByRole('heading', { name: 'WMPC Prime' });

    const signInButtons = screen.getAllByRole('button', { name: 'Sign in to subscribe' });
    expect(signInButtons).toHaveLength(4);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('surfaces a load failure with a retry instead of an empty catalogue', async () => {
    mocks.get.mockRejectedValueOnce(new Error('network down'));
    render(<PlanShowcase />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The plan catalogue could not be loaded');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
