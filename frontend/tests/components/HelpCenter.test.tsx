import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HelpCenter from '@/components/help/HelpCenter';
import { expectNoAxeViolations } from '../a11y/harness';

function search(query: string) {
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search help articles' }), { target: { value: query } });
}

describe('Help Center interactions', () => {
  it('searches and links results to real article pages', () => {
    render(<HelpCenter />);
    search('refund');
    expect(screen.getByRole('heading', { name: 'Results' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Refunds, disputes and payment support/ })).toHaveAttribute('href', '/help/refunds-disputes-and-payment-support');
    expect(screen.queryByRole('heading', { name: 'Popular starting points' })).not.toBeInTheDocument();
  });

  it('filters both browsing and search results by category', () => {
    render(<HelpCenter />);
    fireEvent.click(screen.getByRole('button', { name: 'Selling on WMPC' }));
    expect(screen.getByRole('heading', { name: 'Selling on WMPC' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Getting started' })).not.toBeInTheDocument();
    search('password');
    expect(screen.queryByRole('link', { name: /Password recovery and account security/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'All topics' }));
    expect(screen.getByRole('link', { name: /Password recovery and account security/ })).toBeInTheDocument();
  });

  it('offers support and restores topics after an empty search', () => {
    render(<HelpCenter />);
    search('zzzzunknown');
    expect(screen.getByRole('heading', { name: /No articles matched/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Contact support' })).toHaveAttribute('href', '/support');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('heading', { name: 'Getting started' })).toBeInTheDocument();
  });

  it('links every visible card and keeps customer support available', () => {
    render(<HelpCenter />);
    const category = screen.getByRole('heading', { name: 'Getting started' }).closest('section')!;
    expect(within(category).getAllByRole('link')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'Open a support request' })).toHaveAttribute('href', '/support');
    expect(screen.getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', '/contact');
  });

  it('has no WCAG A/AA axe violations', async () => {
    await expectNoAxeViolations(<HelpCenter />);
  });
});
