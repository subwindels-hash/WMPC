import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  push: vi.fn(),
  hasMediaRecorder: vi.fn(),
  hasBrowserSpeechRecognition: vi.fn(),
  transcribeWithBrowser: vi.fn(),
  getSearchCapabilities: vi.fn(),
  search: {
    query: 'kano',
    suggestions: [],
    tags: [],
    vendors: [{ id: 14, type: 'vendor', label: 'Kano Textiles', store_url: 'https://evil.example/redirect' }],
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (select: (state: { search: typeof mocks.search }) => unknown) => select({ search: mocks.search }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/store/session3Slices', () => ({ fetchAutocomplete: (query: string) => ({ type: 'search/autocomplete', payload: query }) }));
vi.mock('@/lib/searchCapabilities', () => ({ getSearchCapabilities: mocks.getSearchCapabilities }));
vi.mock('@/lib/voiceSearch', () => ({
  VOICE_ERROR_MESSAGES: { unsupported: 'Voice unavailable' },
  hasMediaRecorder: mocks.hasMediaRecorder,
  hasBrowserSpeechRecognition: mocks.hasBrowserSpeechRecognition,
  transcribeWithBrowser: mocks.transcribeWithBrowser,
  voiceSearchLocale: () => 'en',
}));
vi.mock('@/components/marketplace-home/MarketplaceIcon', () => ({ default: () => <span aria-hidden="true" /> }));

import SearchBar from '@/components/search/SearchBar';

beforeEach(() => {
  vi.useFakeTimers();
  mocks.search.query = 'kano';
  mocks.dispatch.mockReset();
  mocks.push.mockReset();
  mocks.hasMediaRecorder.mockReset().mockReturnValue(false);
  mocks.hasBrowserSpeechRecognition.mockReset().mockReturnValue(false);
  mocks.transcribeWithBrowser.mockReset();
  mocks.getSearchCapabilities.mockReset().mockResolvedValue({
    modes: [{ id: 'voice', serverTranscriptionAvailable: false }],
  });
});
afterEach(() => vi.useRealTimers());

describe('navbar search dynamic destinations', () => {
  it('falls back to the validated vendor ID instead of using an external URL', async () => {
    render(<SearchBar />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.change(screen.getByRole('textbox', { name: 'Search WMPC' }), { target: { value: 'kano' } });
    expect(screen.getByRole('link', { name: /Kano Textiles/ })).toHaveAttribute('href', '/stores/14');
  });

  it('opens Voice mode with the recognized phrase ready for review instead of promising hidden results', async () => {
    mocks.hasBrowserSpeechRecognition.mockReturnValue(true);
    mocks.transcribeWithBrowser.mockResolvedValue({ text: 'laptop repair', language: 'en-NG', source: 'web-speech' });
    render(<SearchBar />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Voice search' }));
      await Promise.resolve();
    });

    expect(mocks.push).toHaveBeenCalledWith('/search?q=laptop%20repair&mode=voice');
    expect(screen.getByRole('status')).toHaveTextContent(/review and edit the transcript before searching/);
  });

  it('does not advertise a recording fallback when server transcription is unavailable', async () => {
    mocks.hasMediaRecorder.mockReturnValue(true);
    render(<SearchBar />);
    await act(async () => { await Promise.resolve(); });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Voice search' }));
      await Promise.resolve();
    });

    expect(screen.getByRole('status')).toHaveTextContent(/server transcription is not configured/);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('does not guess when server voice capability discovery returns no voice capability', async () => {
    mocks.hasMediaRecorder.mockReturnValue(true);
    mocks.getSearchCapabilities.mockResolvedValue({ modes: [] });
    render(<SearchBar />);
    await act(async () => { await Promise.resolve(); });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Voice search' }));
      await Promise.resolve();
    });

    expect(screen.getByRole('status')).toHaveTextContent(/could not verify server voice transcription availability/);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('opens the recording fallback only when WMPC transcription and browser recording are both available', async () => {
    mocks.hasMediaRecorder.mockReturnValue(true);
    mocks.getSearchCapabilities.mockResolvedValue({
      modes: [{ id: 'voice', languages: ['en-NG'], serverTranscriptionAvailable: true }],
    });
    render(<SearchBar />);
    await act(async () => { await Promise.resolve(); });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Voice search' }));
      await Promise.resolve();
    });

    expect(mocks.push).toHaveBeenCalledWith('/search?mode=voice');
    expect(screen.getByRole('status')).toHaveTextContent(/WMPC will record and transcribe there/);
  });

  it('does not show stale vendor suggestions for a different query', async () => {
    mocks.search.query = 'older query';
    render(<SearchBar />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.change(screen.getByRole('textbox', { name: 'Search WMPC' }), { target: { value: 'kano' } });
    expect(screen.queryByRole('link', { name: /Kano Textiles/ })).not.toBeInTheDocument();
  });
});
