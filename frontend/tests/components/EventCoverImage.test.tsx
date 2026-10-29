// ============================================================
// Event cover images — event card (EventList) and event page (EventDetail).
//
// "Lagos Fashion Week Live" showed a broken image with its title as alt text:
// its cover hotlinked a host the image optimizer could not reach. Covers now
// resolve to the stored image when it loads and to the event placeholder when
// it is missing, invalid or fails — never a broken icon.
// ============================================================
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/image', () => ({
  default: ({ src, alt, unoptimized, onError, className, sizes }: { src: string; alt: string; unoptimized?: boolean; onError?: () => void; className?: string; sizes?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} data-sizes={sizes} data-unoptimized={unoptimized ? 'true' : 'false'} onError={onError} />
  ),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock('@/lib/api', () => ({ default: { post: vi.fn() } }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import EventList from '@/components/events/EventList';
import EventDetail from '@/components/events/EventDetail';
import type { EventItem } from '@/types/session3.types';

const EVENT_FALLBACK = '/images/fallbacks/event-cover.svg';
const LOCAL_COVER = '/images/demo-events/lagos-fashion-week-live.jpg';
const event = {
  id: 1,
  title: 'Lagos Fashion Week Live',
  slug: 'lagos-fashion-week-live',
  description: 'An exclusive runway showcase streamed live with Q&A and shop-the-look.',
  location_name: 'Online (virtual event)',
  city: 'Lagos',
  start_time: '2099-11-12T16:00:00.000Z',
  end_time: '2099-11-12T19:00:00.000Z',
  capacity: 500,
  status: 'PUBLISHED',
  is_virtual: true,
  is_featured: true,
  cover_image_url: LOCAL_COVER,
  tickets: [],
} as unknown as EventItem;

describe('event card cover', () => {
  it('renders the stored cover with the event title as alt text, sized for the card', () => {
    render(<EventList events={[event]} />);
    const cover = screen.getByRole('img', { name: 'Lagos Fashion Week Live' });
    expect(cover).toHaveAttribute('src', LOCAL_COVER);
    expect(cover).toHaveClass('object-cover');
    expect(cover.getAttribute('data-sizes')).toContain('380px');
  });

  it('uses the event placeholder for a missing or invalid cover', () => {
    const { rerender } = render(<EventList events={[{ ...event, cover_image_url: null } as EventItem]} />);
    expect(screen.getByRole('img', { name: 'Lagos Fashion Week Live' })).toHaveAttribute('src', EVENT_FALLBACK);
    rerender(<EventList events={[{ ...event, cover_image_url: 'not a url' } as EventItem]} />);
    expect(screen.getByRole('img', { name: 'Lagos Fashion Week Live' })).toHaveAttribute('src', EVENT_FALLBACK);
  });

  it('recovers from the original hotlink failing: direct retry once, then the placeholder', () => {
    const hotlink = 'https://images.unsplash.com/photo-1509631179647-0177331693ae?w=800';
    render(<EventList events={[{ ...event, cover_image_url: hotlink } as EventItem]} />);
    fireEvent.error(screen.getByRole('img', { name: 'Lagos Fashion Week Live' })); // /_next/image 500
    const direct = screen.getByRole('img', { name: 'Lagos Fashion Week Live' });
    expect(direct).toHaveAttribute('src', hotlink);
    expect(direct).toHaveAttribute('data-unoptimized', 'true');
    fireEvent.error(direct); // host unreachable from the browser too
    expect(screen.getByRole('img', { name: 'Lagos Fashion Week Live' })).toHaveAttribute('src', EVENT_FALLBACK);
  });
});

describe('event page cover', () => {
  it('renders the stored cover and falls back to the event placeholder', () => {
    const { unmount } = render(<EventDetail event={event} initialTickets={[]} />);
    const cover = screen.getByRole('img', { name: 'Lagos Fashion Week Live' });
    expect(cover).toHaveAttribute('src', LOCAL_COVER);
    fireEvent.error(cover);
    expect(screen.getByRole('img', { name: 'Lagos Fashion Week Live' })).toHaveAttribute('src', EVENT_FALLBACK);
    unmount();

    render(<EventDetail event={{ ...event, cover_image_url: undefined } as EventItem} initialTickets={[]} />);
    expect(screen.getByRole('img', { name: 'Lagos Fashion Week Live' })).toHaveAttribute('src', EVENT_FALLBACK);
  });
});
