import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AssistantComparisonCards from '@/components/aiAgent/AssistantComparisonCards';
import { analyze } from '../a11y/harness';

const row = {
  id: 1, sourceKey: 'PRODUCT:1', title: 'Samsung Galaxy A', url: '/products/1', price: 150000, currency: 'NGN',
  vendor: 'Lagos Tech', verified: true, rating: 4.4, ratingCount: 12, city: 'Lagos', stock: 7,
  reasons: ['Within your stated maximum budget.', 'Vendor is marked verified on WMPC.'], caveats: [],
};

describe('evidence-backed comparison cards', () => {
  it('keeps each listing’s facts and source together, with no action execution controls', async () => {
    const onNavigate = vi.fn();
    const { container } = render(<AssistantComparisonCards rows={[row, { ...row, id: 2, sourceKey: 'PRODUCT:2', title: 'Samsung Galaxy B', price: 180000, vendor: 'Second Store', url: '/products/2', rating: null, ratingCount: 0, stock: null, verified: false, caveats: ['Stock count was not supplied.'] }]} onNavigate={onNavigate} />);
    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByText('NGN 150,000')).toBeInTheDocument();
    expect(within(cards[0]).getByText(/Lagos Tech/)).toBeInTheDocument();
    expect(within(cards[0]).getByText('4.4/5 (12 reviews)')).toBeInTheDocument();
    expect(within(cards[1]).getByText('NGN 180,000')).toBeInTheDocument();
    expect(within(cards[1]).queryByText(/Lagos Tech/)).not.toBeInTheDocument();
    expect(within(cards[1]).getByText('No rated-review evidence supplied')).toBeInTheDocument();
    expect(within(cards[1]).getByText('Missing information and limitations')).toBeInTheDocument();
    expect(within(cards[1]).getByRole('link', { name: 'View listing: Samsung Galaxy B' })).toHaveAttribute('href', '/products/2');
    fireEvent.click(within(cards[0]).getByRole('link'));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(await analyze(container)).toEqual([]);
  });

  it.each(['https://evil.example', '//evil.example/products/1', 'javascript:alert(1)', '/products/../admin', '/products/%2e%2e/admin', '/products/%2f%2fevil.example', '/products\\\\evil.example'])('does not render untrusted source links: %s', url => {
    render(<AssistantComparisonCards rows={[{ ...row, url }]} />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('labels missing facts rather than inventing free prices or available stock', () => {
    render(<AssistantComparisonCards rows={[{ ...row, price: null, stock: null, rating: 5, ratingCount: 0, city: null }]} />);
    expect(screen.getByText('No rated-review evidence supplied')).toBeInTheDocument();
    expect(screen.queryByText(/NGN 0|5.0\/5|In stock/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Not supplied')).toHaveLength(3);
  });

  it('renders listing text as text, never HTML', () => {
    const { container } = render(<AssistantComparisonCards rows={[{ ...row, title: '<img src=x onerror=alert(1)>', reasons: ['<script>bad()</script>'] }]} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getAllByText('<img src=x onerror=alert(1)>').length).toBeGreaterThan(0);
  });
});
