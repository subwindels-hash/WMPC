import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ShareWmpc from '@/components/share/ShareWmpc';

// ============================================================
// Customer Marketplace Experience §34 — Share WMPC.
//
// The behaviour that matters: use the platform-native share sheet when the
// browser has one, fall back to the clipboard when it does not, build the
// URL from the live origin (never a hard-coded app-store link), and treat a
// user cancelling the sheet as a cancel rather than an error.
// ============================================================

const ORIGIN = 'https://wmpc.test';

function setShare(fn: ((data: ShareData) => Promise<void>) | undefined) {
  Object.defineProperty(navigator, 'share', { value: fn, configurable: true, writable: true });
}

function setClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true, writable: true });
}

describe('ShareWmpc', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'location', {
      value: new URL(`${ORIGIN}/current-page`),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setShare(undefined);
  });

  it('uses the native share sheet when the browser provides one', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setShare(share);

    render(<ShareWmpc url="/products/42" title="Ankara dress" text="Look at this" />);
    await userEvent.click(screen.getByTestId('share-wmpc'));

    expect(share).toHaveBeenCalledWith({
      title: 'Ankara dress',
      text: 'Look at this',
      url: `${ORIGIN}/products/42`,
    });
    expect(await screen.findByText('Shared')).toBeInTheDocument();
  });

  it('falls back to the clipboard when there is no share sheet', async () => {
    setShare(undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard(writeText);

    render(<ShareWmpc url="/stores/7" />);
    await userEvent.click(screen.getByTestId('share-wmpc'));

    expect(writeText).toHaveBeenCalledWith(`${ORIGIN}/stores/7`);
    expect(await screen.findByText('Link copied')).toBeInTheDocument();
  });

  it('builds absolute URLs from the live origin, not a hard-coded host', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setShare(share);

    render(<ShareWmpc url="/about" />);
    await userEvent.click(screen.getByTestId('share-wmpc'));

    expect(share.mock.calls[0][0].url).toBe(`${ORIGIN}/about`);
  });

  it('passes an already-absolute URL through untouched', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setShare(share);

    render(<ShareWmpc url="https://partner.example/deal" />);
    await userEvent.click(screen.getByTestId('share-wmpc'));

    expect(share.mock.calls[0][0].url).toBe('https://partner.example/deal');
  });

  it('shares the current page when no url is given', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setShare(share);

    render(<ShareWmpc />);
    await userEvent.click(screen.getByTestId('share-wmpc'));

    expect(share.mock.calls[0][0].url).toBe(`${ORIGIN}/current-page`);
  });

  it('treats a dismissed share sheet as a cancel, not a failure', async () => {
    const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    setShare(vi.fn().mockRejectedValue(abort));

    render(<ShareWmpc url="/about" />);
    await userEvent.click(screen.getByTestId('share-wmpc'));

    expect(screen.queryByText('Could not share')).not.toBeInTheDocument();
    expect(screen.queryByText('Shared')).not.toBeInTheDocument();
  });

  it('reports a genuine failure', async () => {
    setShare(vi.fn().mockRejectedValue(new Error('denied')));

    render(<ShareWmpc url="/about" />);
    await userEvent.click(screen.getByTestId('share-wmpc'));

    expect(await screen.findByText('Could not share')).toBeInTheDocument();
  });
});
