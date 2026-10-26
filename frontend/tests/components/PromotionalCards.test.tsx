import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PromotionalCards } from '@/components/marketplace-home/PromotionsAndVendors';
import { analyze } from '../a11y/harness';

function store(authenticated: boolean) {
  return configureStore({ reducer: { auth: () => ({ isAuthenticated: authenticated, user: authenticated ? { id: 1 } : null }) } });
}

function renderCards(authenticated = false) {
  return render(
    <Provider store={store(authenticated)}>
      <PromotionalCards />
    </Provider>,
  );
}

const SOURCE = fs.readFileSync(
  path.resolve('src/components/marketplace-home/PromotionsAndVendors.tsx'),
  'utf8',
);

describe('PromotionalCards — circular artwork', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders a self-hosted image inside the LIVE circle instead of a blank ring', () => {
    renderCards();
    const image = screen.getByAltText(/live-streaming studio/i) as HTMLImageElement;
    // next/image serves the local file through the optimizer, so the URL is encoded.
    expect(decodeURIComponent(image.getAttribute('src') ?? '')).toContain('/images/promotions/live-studio.jpg');
    // The artwork is clipped by the original circle container.
    const circle = image.closest('div');
    expect(circle?.className).toContain('h-28');
    expect(circle?.className).toContain('w-28');
    expect(circle?.className).toContain('rounded-full');
    expect(circle?.className).toContain('overflow-hidden');
  });

  it('renders a self-hosted digital-products image inside the DIGITAL circle', () => {
    renderCards();
    const image = screen.getByAltText(/ebook beside printed books/i) as HTMLImageElement;
    expect(decodeURIComponent(image.getAttribute('src') ?? '')).toContain('/images/promotions/digital-products.jpg');
    const circle = image.closest('div');
    expect(circle?.className).toContain('rounded-full');
    expect(circle?.className).toContain('overflow-hidden');
  });

  it('ships both artwork files and never hotlinks a third-party image host', () => {
    for (const file of ['live-studio.jpg', 'digital-products.jpg']) {
      const absolute = path.resolve('public/images/promotions', file);
      expect(fs.existsSync(absolute), `${file} must exist in /public`).toBe(true);
      expect(fs.statSync(absolute).size).toBeGreaterThan(5_000);
    }
    expect(SOURCE).not.toMatch(/images\.unsplash\.com/);
    expect(SOURCE).not.toMatch(/artImage: 'https?:/);
  });

  it('falls back to the card emoji when artwork fails to load', () => {
    renderCards();
    const image = screen.getByAltText(/live-streaming studio/i);
    fireEvent.error(image);
    expect(screen.queryByAltText(/live-streaming studio/i)).toBeNull();
    expect(screen.getByText('🎥')).toBeTruthy();
  });

  it('keeps the original card copy, links and guest wallet visibility', () => {
    renderCards(false);
    expect(screen.getByRole('heading', { name: 'Go Live. Grow Faster.' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go Live Now' }).getAttribute('href')).toBe('/live');
    expect(screen.getByRole('heading', { name: 'Sell Digital Products' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Start Selling' }).getAttribute('href')).toBe('/sell');
    expect(screen.queryByRole('heading', { name: 'Customer Wallet' })).toBeNull();
  });

  it('shows the wallet card to signed-in customers', () => {
    renderCards(true);
    expect(screen.getByRole('heading', { name: 'Customer Wallet' })).toBeVisible();
  });

  it('has no WCAG A/AA violations for guests or signed-in customers', async () => {
    const guest = renderCards(false);
    expect((await analyze(guest.container)).map((violation) => violation.id)).toEqual([]);
    guest.unmount();

    const member = renderCards(true);
    expect((await analyze(member.container)).map((violation) => violation.id)).toEqual([]);
  });

  it('stays in normal document flow so it cannot cover the floating AI assistant or locale selector', () => {
    const { container } = renderCards();
    const positioned = [...container.querySelectorAll('[class]')]
      .map((element) => element.getAttribute('class') ?? '')
      .filter((classes) => /\b(fixed|sticky)\b/.test(classes));
    expect(positioned).toEqual([]);
    // The artwork circle remains the original 112px box in the card corner.
    const circle = screen.getByAltText(/live-streaming studio/i).closest('div');
    expect(circle?.className).toContain('-bottom-2');
    expect(circle?.className).toContain('right-2');
  });
});
