import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import B2BLiveSection from '@/components/b2b-home/B2BLiveSection';
import { livestreamReducer } from '@/store/session3Slices';
import type { HomeLiveStream } from '@/components/marketplace-home/types';

const mocks = vi.hoisted(() => ({ get: vi.fn(), push: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
const stream: HomeLiveStream = { id: 9, title: 'Real response session', status: 'LIVE', viewer_count: 12, vendor: { id: 7, vendor_profile: { business_name: 'Published supplier' } } };
function mount(props: Partial<React.ComponentProps<typeof B2BLiveSection>> = {}) {
  const store = configureStore({ reducer: { live: livestreamReducer } });
  return { store, ...render(<Provider store={store}><B2BLiveSection streams={[]} loading={false} onRetry={vi.fn()} {...props} /></Provider>) };
}
beforeEach(() => { mocks.get.mockReset(); mocks.push.mockReset(); });

describe('truthful homepage live shopping', () => {
  it('has a real live-shopping destination and an empty state without fake sessions', () => {
    mount(); expect(screen.getByText('No suppliers are live right now.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore live shopping →' })).toHaveAttribute('href', '/live');
    expect(screen.queryByRole('button', { name: /Watch live:/ })).not.toBeInTheDocument();
  });
  it('distinguishes loading from an empty live catalog', () => {
    mount({ loading: true });
    expect(screen.getByRole('status', { name: 'Loading live sessions' })).toBeInTheDocument();
    expect(screen.queryByText('No suppliers are live right now.')).not.toBeInTheDocument();
  });
  it('reports unavailable sessions with a working retry, not an empty claim', () => {
    const retry = vi.fn(); mount({ error: 'Live sessions are temporarily unavailable.', onRetry: retry });
    expect(screen.getByRole('alert')).toHaveTextContent('temporarily unavailable');
    expect(screen.queryByText('No suppliers are live right now.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry live sessions' })); expect(retry).toHaveBeenCalledTimes(1);
  });
  it('shows only real LIVE sessions and recorded audience data', () => {
    mount({ streams: [stream, { ...stream, id: 10, status: 'ENDED', title: 'Ended session' }, { ...stream, id: 0, title: 'Invalid session' }] });
    expect(screen.getByText('12 watching')).toBeInTheDocument();
    expect(screen.getByText('Published supplier')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ended session|Invalid session/ })).not.toBeInTheDocument();
  });
  it('loads a fresh session into the existing live player before navigating', async () => {
    mocks.get.mockResolvedValue({ data: { data: { ...stream, stream_url: '/actual-stream-url' } } });
    const { store } = mount({ streams: [stream] });
    fireEvent.click(screen.getByRole('button', { name: `Watch live: ${stream.title}` }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/live'));
    expect(mocks.get).toHaveBeenCalledWith('/livestreams/9', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(store.getState().live.active).toMatchObject({ id: 9, stream_url: '/actual-stream-url' });
  });
  it.each(['offline', 'ended', 'wrong-id'])('does not navigate for an unavailable %s session', async reason => {
    if (reason === 'offline') mocks.get.mockRejectedValue(new Error('offline'));
    else mocks.get.mockResolvedValue({ data: { data: { ...stream, ...(reason === 'ended' ? { status: 'ENDED' } : { id: 99 }) } } });
    const retry = vi.fn(); const { store } = mount({ streams: [stream], onRetry: retry });
    fireEvent.click(screen.getByRole('button', { name: `Watch live: ${stream.title}` }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be opened');
    expect(store.getState().live.active).toBeNull(); expect(mocks.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh live sessions' })); expect(retry).toHaveBeenCalledTimes(1);
  });
  it('locks duplicate opens while resolving a session', async () => {
    let finish!: (value: unknown) => void;
    mocks.get.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    mount({ streams: [stream] }); const button = screen.getByRole('button', { name: `Watch live: ${stream.title}` });
    fireEvent.click(button); fireEvent.click(button); expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
    await act(async () => { finish({ data: { data: stream } }); });
    expect(mocks.push).toHaveBeenCalledTimes(1);
  });
  it('aborts a pending session read on unmount', () => {
    mocks.get.mockImplementation(() => new Promise(() => undefined));
    const view = mount({ streams: [stream] });
    fireEvent.click(screen.getByRole('button', { name: `Watch live: ${stream.title}` }));
    const signal = mocks.get.mock.calls[0][1].signal; view.unmount(); expect(signal.aborted).toBe(true);
  });
});
