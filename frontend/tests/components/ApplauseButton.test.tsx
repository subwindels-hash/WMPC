import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';

// The component talks to the real API client and the real socket singleton.
// Both are mocked at the module boundary so these tests exercise the
// component's own contract (states, accessibility, pooling, tap handling)
// rather than the network.
const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('@/lib/api', () => ({
  default: { get: (...a: unknown[]) => getMock(...a), post: (...a: unknown[]) => postMock(...a) },
}));

const socketOn = vi.fn();
const socketOff = vi.fn();
const socketEmit = vi.fn();
vi.mock('@/lib/socket', () => ({
  getSocket: () => ({ connected: false, on: socketOn, off: socketOff, emit: socketEmit }),
}));

import ApplauseButton from '@/components/applause/ApplauseButton';

// ============================================================
// ApplauseButton — interaction states and accessibility.
//
// The behaviours that matter here are the ones a reviewer cannot see in a
// screenshot: that a tap is answered locally without waiting for the network,
// that rapid tapping does not produce a request per tap, that the control
// disappears instead of failing when the content is not applaudable, and that
// the accessible name stays stable while the total changes.
// ============================================================

const LIVE_STATE = {
  total: 10,
  uniqueUsers: 3,
  enabled: true,
  eligible: true,
  blockReason: null,
  myTotal: 0,
  limits: { maxPerRequest: 20, maxPerWindow: 120, windowMs: 60_000 },
};

function mockState(overrides: Record<string, unknown> = {}) {
  getMock.mockResolvedValue({ data: { data: { ...LIVE_STATE, ...overrides } } });
}

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  vi.useFakeTimers();
  getMock.mockReset();
  postMock.mockReset();
  socketOn.mockReset();
  socketOff.mockReset();
  socketEmit.mockReset();
  mockState();
  postMock.mockResolvedValue({
    data: { data: { total: 11, myTotal: 1, accepted: 1, duplicate: false } },
  });
});

afterEach(() => {
  cleanup();
  // restoreMocks resets implementations but cannot undo a property this suite
  // assigned on window; leaving a gutted matchMedia behind breaks every test
  // that runs after the reduced-motion one.
  window.matchMedia = originalMatchMedia;
  vi.useRealTimers();
});

describe('ApplauseButton', () => {
  it('shows the server-authoritative total once the state loads', async () => {
    render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId('applause-count')).toHaveTextContent('10');
    expect(getMock).toHaveBeenCalledWith('/applause/LIVE_STREAM/1');
  });

  it('exposes a real button with a stable accessible name', async () => {
    render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    const button = screen.getByRole('button', { name: 'Applaud' });
    expect(button).toBeEnabled();
    // The count is reachable through the description, not baked into the
    // label — a label that changed on every tap would flood a screen reader.
    expect(button).toHaveAttribute('aria-describedby');
  });

  it('counts a tap immediately, without waiting for the network', async () => {
    render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId('applause-count')).toHaveTextContent('10');

    // postMock has not resolved yet; the optimistic count must already have moved.
    fireEvent.pointerDown(screen.getByTestId('applause-button'));
    expect(screen.getByTestId('applause-count')).toHaveTextContent('11');
  });

  it('coalesces a rapid burst into one batched request', async () => {
    render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    const button = screen.getByTestId('applause-button');
    for (let i = 0; i < 8; i++) fireEvent.pointerDown(button);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(postMock).toHaveBeenCalledTimes(1);
    const [url, body] = postMock.mock.calls[0];
    expect(url).toBe('/applause/LIVE_STREAM/1');
    expect(body.count).toBe(8); // a DELTA of taps, never a total
    expect(body.clientRef).toMatch(/^[A-Za-z0-9]{8,64}$/);
  });

  it('reuses pooled reaction nodes instead of growing the DOM', async () => {
    render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    const button = screen.getByTestId('applause-button');
    const layer = screen.getByTestId('applause-particle-layer');

    // More taps than the pool can hold at once (POOL_SIZE = 24).
    for (let i = 0; i < 60; i++) fireEvent.pointerDown(button);
    expect(layer.children.length).toBeLessThanOrEqual(24);

    // Let the animations finish; every node must be released and detached.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(layer.children.length).toBe(0);
  });

  it('renders nothing when the content is not applaudable', async () => {
    mockState({ eligible: false, blockReason: 'STREAM_NOT_LIVE' });
    const { container } = render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    // A control that can only fail should not be on the page at all.
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when a vendor or admin has turned applause off', async () => {
    mockState({ enabled: false });
    const { container } = render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when the parent hides it', () => {
    const { container } = render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} hidden />);
    expect(container).toBeEmptyDOMElement();
    expect(getMock).not.toHaveBeenCalled();
  });

  it('disables the control and says why during a rate-limit cooldown', async () => {
    render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    postMock.mockRejectedValueOnce({
      response: {
        status: 429,
        data: { error: { code: 'APPLAUSE_RATE_LIMITED', details: { retryAfterSec: 2 } } },
      },
    });

    const button = screen.getByTestId('applause-button');
    fireEvent.pointerDown(button);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('data-state', 'cooling');

    // After the server's retry-after elapses the control comes back and the
    // buffered taps are resent — the viewer's engagement is not discarded.
    postMock.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(button).toBeEnabled();
    expect(postMock).toHaveBeenCalledTimes(1);
  });

  it('adopts a total broadcast to other viewers', async () => {
    render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    const updateCall = socketOn.mock.calls.find(([event]) => event === 'applause:update');
    expect(updateCall).toBeDefined();
    const handler = updateCall![1] as (p: unknown) => void;

    act(() => {
      handler({ targetId: 1, total: 999 });
    });
    expect(screen.getByTestId('applause-count')).toHaveTextContent('999');
  });

  it('ignores a broadcast addressed to a different stream', async () => {
    render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    const handler = socketOn.mock.calls.find(([e]) => e === 'applause:update')![1] as (p: unknown) => void;

    act(() => {
      handler({ targetId: 2, total: 999 });
    });
    expect(screen.getByTestId('applause-count')).toHaveTextContent('10');
  });

  it('joins and leaves the stream room', async () => {
    const { unmount } = render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    const connectHandler = socketOn.mock.calls.find(([e]) => e === 'connect')![1] as () => void;
    act(() => connectHandler());
    expect(socketEmit).toHaveBeenCalledWith('stream:join', 1);

    unmount();
    expect(socketEmit).toHaveBeenCalledWith('stream:leave', 1);
  });

  it('does not open a socket room for non-stream content', async () => {
    render(<ApplauseButton targetType="PRODUCT" targetId={7} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(socketOn).not.toHaveBeenCalled();
    expect(getMock).toHaveBeenCalledWith('/applause/PRODUCT/7');
  });

  it('skips the reaction burst when the viewer prefers reduced motion', async () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    fireEvent.pointerDown(screen.getByTestId('applause-button'));
    // The information survives; only the motion is removed.
    expect(screen.getByTestId('applause-particle-layer').children.length).toBe(0);
    expect(screen.getByTestId('applause-count')).toHaveTextContent('11');
  });

  it('survives a failed state load without breaking the page', async () => {
    getMock.mockRejectedValue({ response: { status: 500 } });
    render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    // Still renders (default state is "available"), just with no count yet.
    expect(screen.getByTestId('applause-button')).toBeInTheDocument();
  });

  it('treats a 409 from the state load as "not applaudable"', async () => {
    getMock.mockRejectedValue({
      response: { status: 409, data: { error: { code: 'STREAM_NOT_LIVE' } } },
    });
    const { container } = render(<ApplauseButton targetType="LIVE_STREAM" targetId={1} />);
    // waitFor polls on real timers, which are faked here — drive the clock
    // instead so the rejected load settles deterministically.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(container).toBeEmptyDOMElement();
  });
});
