import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import B2BEventsSection from '@/components/b2b-home/B2BEventsSection';

vi.mock('@/lib/api', () => ({ default: { get: vi.fn() } }));
const event = { id: 27, title: 'Published trade fair', status: 'PUBLISHED', start_time: '2099-11-20T12:30:00Z', is_virtual: false, location_name: 'Exhibition hall', city: 'Abuja' };
beforeEach(() => vi.mocked(api.get).mockReset());

describe('homepage upcoming events and tickets', () => {
  it('loads the real upcoming catalog and links to the existing ticket/detail flow', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: [event] } });
    render(<B2BEventsSection />);
    expect(await screen.findByRole('link', { name: /Published trade fair/ })).toHaveAttribute('href', '/events/27');
    expect(screen.getByText('Exhibition hall · Abuja')).toBeInTheDocument();
    expect(screen.getByText(/20 Nov 2099/)).toHaveTextContent('12:30 UTC');
    expect(screen.getByRole('link', { name: 'Explore events & tickets →' })).toHaveAttribute('href', '/events');
    expect(api.get).toHaveBeenCalledWith('/events', { params: { upcoming: true, limit: 4 }, signal: expect.any(AbortSignal) });
    expect(screen.queryByRole('button', { name: /buy/i })).not.toBeInTheDocument();
  });
  it('does not show drafts, cancelled, past, invalid-date or invalid-ID events', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: [
      { ...event, status: 'DRAFT' }, { ...event, status: 'CANCELLED' },
      { ...event, start_time: '2020-01-01' }, { ...event, start_time: 'invalid' },
      { ...event, id: -1 }, null,
    ] } });
    render(<B2BEventsSection />);
    expect(await screen.findByText('No upcoming events are published right now.')).toBeInTheDocument();
    expect(screen.queryByText('Published trade fair')).not.toBeInTheDocument();
  });
  it('shows retryable errors without substituting sample listings and recovers', async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { data: [event] } });
    render(<B2BEventsSection />);
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Retry upcoming events' }));
    expect(await screen.findByText('Published trade fair')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  it('treats a malformed API payload as unavailable, not as an empty catalog', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: {} } });
    render(<B2BEventsSection />);
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
  });
  it('aborts requests on unmount and does not update after a stale response', async () => {
    let resolve!: (response: any) => void;
    vi.mocked(api.get).mockReturnValue(new Promise(done => { resolve = done; }));
    const { unmount } = render(<B2BEventsSection />);
    expect(screen.getByRole('status', { name: 'Loading upcoming events' })).toBeInTheDocument();
    const signal = vi.mocked(api.get).mock.calls[0][1]!.signal!;
    unmount();
    expect(signal.aborted).toBe(true);
    resolve({ data: { data: [event] } });
    await waitFor(() => expect(screen.queryByText('Published trade fair')).not.toBeInTheDocument());
  });
  it('limits the compact section to four records and labels virtual events truthfully', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: Array.from({ length: 5 }, (_, i) => ({ ...event, id: i + 1, title: `Event ${i + 1}`, is_virtual: true })) } });
    render(<B2BEventsSection />);
    await screen.findByText('Event 1');
    expect(screen.getAllByText('Online event')).toHaveLength(4);
    expect(screen.queryByText('Event 5')).not.toBeInTheDocument();
  });
});
