import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  transcribeWithBrowser: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/lib/voiceSearch', () => ({ transcribeWithBrowser: mocks.transcribeWithBrowser }));
vi.mock('@/lib/constants', () => ({ formatPrice: () => '₦150,000' }));
vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('@/components/marketplace-home/MarketplaceIcon', () => ({ default: () => null }));
vi.mock('@/lib/googleAds/tag', () => ({ trackGoogleAdsEvent: vi.fn() }));
vi.mock('next/link', () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('react-redux', () => ({ useSelector: () => false }));

import { VoiceShopping } from '@/components/b2b-home/B2BSections';

beforeEach(() => {
  mocks.push.mockReset();
  mocks.transcribeWithBrowser.mockReset().mockResolvedValue({ text: 'bulk rice', language: 'en-NG', source: 'web-speech' });
});

describe('B2B voice-shopping entry', () => {
  it('routes the recognized transcript into auto-searching Voice mode', async () => {
    render(<VoiceShopping />);
    await userEvent.click(screen.getByRole('button', { name: 'Try voice search' }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledExactlyOnceWith('/search?q=bulk%20rice&mode=voice&voice=1'));
    expect(mocks.transcribeWithBrowser).toHaveBeenCalledWith(expect.objectContaining({
      language: navigator.language || 'en-US',
      signal: expect.any(AbortSignal),
    }));
  });

  it('can cancel a listening session and reports microphone errors accessibly', async () => {
    let signal!: AbortSignal;
    mocks.transcribeWithBrowser.mockImplementationOnce((options: { signal: AbortSignal }) => {
      signal = options.signal;
      return new Promise(() => undefined);
    });
    render(<VoiceShopping />);
    await userEvent.click(screen.getByRole('button', { name: 'Try voice search' }));
    await userEvent.click(screen.getByRole('button', { name: 'Stop voice search' }));
    expect(signal.aborted).toBe(true);
    expect(mocks.push).not.toHaveBeenCalled();

    mocks.transcribeWithBrowser.mockRejectedValueOnce(new Error('Microphone access was denied.'));
    await userEvent.click(screen.getByRole('button', { name: 'Try voice search' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Microphone access was denied.');
  });
});
