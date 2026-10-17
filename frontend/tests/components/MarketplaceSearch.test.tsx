import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MarketplaceSearch } from '@/components/marketplace-home/MarketplaceHeader';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { analyze } from '../a11y/harness';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const categories: HomeCategory[] = [
  { id: 1, name: 'Electronics', slug: 'electronics', icon: '📱' },
  { id: 2, name: 'Fashion', slug: 'fashion', icon: '👕' },
];

describe('marketplace search bar', () => {
  it('keeps image and voice search inside the search field as icons', () => {
    render(<MarketplaceSearch categories={categories} />);
    const form = screen.getByRole('textbox', { name: 'Search marketplace' }).closest('form')!;

    const image = within(form).getByRole('button', { name: 'Image Search' });
    const voice = within(form).getByRole('button', { name: 'Voice Search' });

    expect(image).toHaveAttribute('title', 'Search by image');
    expect(voice).toHaveAttribute('title', 'Search by voice');
    expect(within(form).getByLabelText('Upload image for visual search')).toHaveAttribute('type', 'file');
    // The submit control stays at the end of the same field.
    expect(within(form).getByRole('button', { name: 'Search' })).toBeVisible();
    // Icons only — no redundant text labels floating outside the field.
    expect(screen.queryByText('Image Search')).not.toBeInTheDocument();
    expect(screen.queryByText('Voice Search')).not.toBeInTheDocument();
  });

  it('still submits typed queries to the search page', async () => {
    render(<MarketplaceSearch categories={categories} />);
    await userEvent.type(screen.getByRole('textbox', { name: 'Search marketplace' }), 'jollof');
    expect(push).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(push).toHaveBeenCalledWith('/search?q=jollof');
  });

  it('reports voice-search errors inside the search bar surface', async () => {
    render(<MarketplaceSearch categories={categories} compact />);
    await userEvent.click(screen.getByRole('button', { name: 'Voice Search' }));
    expect(screen.getByRole('alert')).toHaveTextContent('You can type your search instead.');
  });

  it('has valid WCAG A/AA structure with the inline media icons', async () => {
    const { container } = render(<MarketplaceSearch categories={categories} />);
    expect(await analyze(container)).toEqual([]);
  });
});
