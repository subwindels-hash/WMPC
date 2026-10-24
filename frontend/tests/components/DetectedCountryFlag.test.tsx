import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

const mocks = vi.hoisted(() => ({ country: { value: 'NG' } }));

vi.mock('@/hooks/useDetectedCountry', () => ({ default: () => mocks.country.value }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

import NigeriaServices from '@/components/marketplace-home/NigeriaServices';
import { GlobalFooter } from '@/components/layout/GlobalFooter';
import { MarketplaceFooter } from '@/components/marketplace/MarketplaceFooter';

function renderGlobalFooter() {
  const store = configureStore({ reducer: { auth: () => ({ user: null, isAuthenticated: false, isLoading: false, hasInitialized: true }) } });
  return render(<Provider store={store}><GlobalFooter /></Provider>);
}

beforeEach(() => {
  mocks.country.value = 'NG';
  window.localStorage.clear();
});

describe('detected-country flag — Other services section', () => {
  it('shows the drawn Nigerian flag for Nigerian visitors (default)', () => {
    const { container } = render(<NigeriaServices />);
    expect(screen.getByRole('heading', { name: 'Other services' })).toBeVisible();
    const flag = container.querySelector('h2 svg');
    expect(flag).not.toBeNull();
    expect(flag?.querySelectorAll('rect')).toHaveLength(3);
  });

  it('switches to the visitor flag (real SVG) when another country is detected', () => {
    mocks.country.value = 'GH';
    render(<NigeriaServices />);
    expect(screen.getByTitle('Ghana').className).toContain('fi-gh');
    expect(screen.getByRole('heading', { name: 'Other services' })).toBeVisible();
  });
});

describe('detected-country flag — footers', () => {
  it('GlobalFooter pill defaults to the drawn Nigerian flag and name', () => {
    const { container } = renderGlobalFooter();
    expect(screen.getByText('Nigeria · Global')).toBeTruthy();
    expect(container.querySelector('svg[aria-hidden="true"] rect[fill="#008751"]')).not.toBeNull();
  });

  it('GlobalFooter pill follows the detected country', () => {
    mocks.country.value = 'KE';
    renderGlobalFooter();
    expect(screen.getByText('Kenya · Global')).toBeTruthy();
    expect(screen.getByTitle('Kenya').className).toContain('fi-ke');
  });

  it('MarketplaceFooter pill follows the detected country', () => {
    mocks.country.value = 'GB';
    render(<MarketplaceFooter />);
    expect(screen.getByText('United Kingdom · Global')).toBeTruthy();
    expect(screen.getByTitle('United Kingdom').className).toContain('fi-gb');
  });

  it('MarketplaceFooter pill defaults to Nigeria', () => {
    render(<MarketplaceFooter />);
    expect(screen.getByText('Nigeria · Global')).toBeTruthy();
  });
});
