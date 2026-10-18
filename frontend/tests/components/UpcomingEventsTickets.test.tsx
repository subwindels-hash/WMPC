import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const get = vi.fn();
vi.mock('@/lib/api', () => ({ default: { get: (...args: unknown[]) => get(...args) } }));

import UpcomingEventsTickets from '@/components/marketplace-home/UpcomingEventsTickets';

describe('UpcomingEventsTickets', () => {
  beforeEach(() => get.mockReset());

  it('renders real upcoming events with ticket links', async () => {
    get.mockResolvedValue({ data: { data: [{ id: 7, title: 'Lagos Fashion Week Live', start_time: '2026-11-01T18:00:00Z', is_virtual: true }] } });
    render(<UpcomingEventsTickets />);
    expect(await screen.findByText('Lagos Fashion Week Live')).toBeTruthy();
    expect(get).toHaveBeenCalledWith('/events', { params: { upcoming: true } });
    expect(screen.getByRole('link', { name: 'Get tickets' }).getAttribute('href')).toBe('/events/7');
  });

  it('shows an honest empty state when no events are upcoming', async () => {
    get.mockResolvedValue({ data: { data: [] } });
    render(<UpcomingEventsTickets />);
    await waitFor(() => expect(screen.getByText(/No upcoming events right now/)).toBeTruthy());
  });

  it('shows LIVE, DIGITAL and RECURRING promo cards with their links', async () => {
    get.mockResolvedValue({ data: { data: [] } });
    render(<UpcomingEventsTickets />);
    expect(screen.getByText('Go Live. Grow Faster.')).toBeTruthy();
    expect(screen.getByText('Sell Digital Products')).toBeTruthy();
    expect(screen.getByText('Earn with Subscriptions')).toBeTruthy();
    expect(screen.getByText('Go Live Now').closest('a')?.getAttribute('href')).toBe('https://sbx-cc5misuwumo2tgv5.arena.site/live');
    expect(screen.getByText('Start Selling').closest('a')?.getAttribute('href')).toBe('https://sbx-cc5misuwumo2tgv5.arena.site/sell');
    expect(screen.getByText('Learn More').closest('a')?.getAttribute('href')).toBe('https://sbx-cc5misuwumo2tgv5.arena.site/subscriptions');
  });
});
