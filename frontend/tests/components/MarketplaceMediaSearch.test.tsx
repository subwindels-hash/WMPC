import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MarketplaceMediaSearch from '@/components/marketplace-home/MarketplaceMediaSearch';
import api from '@/lib/api';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

class SpeechStub {
  static latest: SpeechStub;
  lang = '';
  interimResults = false;
  continuous = false;
  onresult: ((event: { results: { transcript: string }[][] }) => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  abort = vi.fn();
  constructor() { SpeechStub.latest = this; }
}

beforeEach(() => {
  vi.stubGlobal('SpeechRecognition', undefined);
  vi.stubGlobal('webkitSpeechRecognition', undefined);
});
afterEach(() => { vi.unstubAllGlobals(); });

const photo = () => new File(['image'], 'sample.png', { type: 'image/png' });
function selectFile(file: File) {
  fireEvent.change(screen.getByLabelText('Upload image for visual search'), { target: { files: [file] } });
}

describe('shared voice and image search', () => {
  it('explains unsupported voice input inline without a blocking browser dialog', async () => {
    const alert = vi.spyOn(window, 'alert');
    render(<MarketplaceMediaSearch />);
    await userEvent.click(screen.getByRole('button', { name: 'Voice Search' }));
    expect(screen.getByRole('alert')).toHaveTextContent('You can type your search instead.');
    expect(alert).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('uses browser speech support and a trimmed, encoded transcript once', async () => {
    vi.stubGlobal('webkitSpeechRecognition', SpeechStub);
    const onTranscript = vi.fn();
    render(<MarketplaceMediaSearch onTranscript={onTranscript} />);
    await userEvent.click(screen.getByRole('button', { name: 'Voice Search' }));
    expect(screen.getByRole('button', { name: 'Stop voice search' })).toHaveAttribute('aria-pressed', 'true');
    act(() => {
      SpeechStub.latest.onresult!({ results: [[{ transcript: '  bags & shoes  ' }]] });
      SpeechStub.latest.onresult!({ results: [[{ transcript: 'duplicate' }]] });
    });
    expect(SpeechStub.latest.lang).toBe(navigator.language);
    expect(onTranscript).toHaveBeenCalledExactlyOnceWith('bags & shoes');
    expect(push).toHaveBeenCalledExactlyOnceWith('/search?q=bags%20%26%20shoes&mode=voice&voice=1');
  });

  it('recovers from a denied microphone permission and offers text input', async () => {
    vi.stubGlobal('SpeechRecognition', SpeechStub);
    render(<MarketplaceMediaSearch />);
    await userEvent.click(screen.getByRole('button', { name: 'Voice Search' }));
    act(() => SpeechStub.latest.onerror!({ error: 'not-allowed' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Microphone access was denied.');
    expect(screen.getByRole('button', { name: 'Voice Search' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('recovers if the browser throws while starting voice capture', async () => {
    class FailingSpeech extends SpeechStub { start = vi.fn(() => { throw new Error('device unavailable'); }); }
    vi.stubGlobal('SpeechRecognition', FailingSpeech);
    render(<MarketplaceMediaSearch />);
    await userEvent.click(screen.getByRole('button', { name: 'Voice Search' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Voice search could not start.');
    expect(screen.getByRole('button', { name: 'Voice Search' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('lets the user stop an active microphone and releases it on unmount', async () => {
    vi.stubGlobal('SpeechRecognition', SpeechStub);
    const { unmount } = render(<MarketplaceMediaSearch />);
    await userEvent.click(screen.getByRole('button', { name: 'Voice Search' }));
    const first = SpeechStub.latest;
    await userEvent.click(screen.getByRole('button', { name: 'Stop voice search' }));
    expect(first.abort).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Voice Search' }));
    const second = SpeechStub.latest;
    unmount();
    expect(second.abort).toHaveBeenCalledOnce();
    expect(second.onresult).toBeNull();
    expect(second.onerror).toBeNull();
  });

  it('does not navigate on an empty transcript', async () => {
    vi.stubGlobal('SpeechRecognition', SpeechStub);
    render(<MarketplaceMediaSearch />);
    await userEvent.click(screen.getByRole('button', { name: 'Voice Search' }));
    act(() => SpeechStub.latest.onresult!({ results: [[{ transcript: '  ' }]] }));
    expect(screen.getByRole('alert')).toHaveTextContent('No speech detected.');
    expect(push).not.toHaveBeenCalled();
  });

  it('rejects non-image uploads before calling the API', () => {
    const post = vi.spyOn(api, 'post');
    render(<MarketplaceMediaSearch />);
    selectFile(new File(['text'], 'text.txt', { type: 'text/plain' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose an image file');
    expect(post).not.toHaveBeenCalled();
  });

  it('enforces the same 8 MB image limit as the server', () => {
    const file = photo();
    vi.spyOn(file, 'size', 'get').mockReturnValue(8 * 1024 * 1024 + 1);
    const post = vi.spyOn(api, 'post');
    render(<MarketplaceMediaSearch />);
    selectFile(file);
    expect(screen.getByRole('alert')).toHaveTextContent('no larger than 8 MB');
    expect(post).not.toHaveBeenCalled();
  });

  it('persists valid image matches and ignores malformed result entries', async () => {
    const match = { product: { id: 101, name: 'Basket' }, similarity: 94 };
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: { matches: [null, {}, { product: {} }, match] } } });
    render(<MarketplaceMediaSearch inline />);
    selectFile(photo());
    await waitFor(() => expect(push).toHaveBeenCalledWith('/products?image=1&match=101'));
    expect(JSON.parse(sessionStorage.getItem('wmpc:imageMatches')!)).toEqual([match]);
    expect(post).toHaveBeenCalledWith('/search/image', expect.any(FormData), expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect((screen.getByLabelText('Upload image for visual search') as HTMLInputElement).value).toBe('');
  });

  it('shows image failures inline, restores controls and supports retrying the same photo', async () => {
    const post = vi.spyOn(api, 'post').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { data: { matches: [] } } });
    render(<MarketplaceMediaSearch />);
    const file = photo();
    selectFile(file);
    expect(await screen.findByRole('alert')).toHaveTextContent('Image search failed.');
    expect(screen.getByRole('button', { name: 'Image Search' })).toBeEnabled();
    selectFile(file);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/products?image=1'));
    expect(post).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('explains storage restrictions rather than navigating to missing visual results', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({ data: { data: { matches: [{ product: { id: 101 } }] } } });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('storage denied'); });
    render(<MarketplaceMediaSearch />);
    selectFile(photo());
    expect(await screen.findByRole('alert')).toHaveTextContent('Enable site storage or use text search.');
    expect(push).not.toHaveBeenCalled();
  });

  it('cancels an in-flight upload on unmount and ignores any late response', async () => {
    let resolve!: (value: unknown) => void;
    const post = vi.spyOn(api, 'post').mockImplementation(() => new Promise(yes => { resolve = yes; }));
    const { unmount } = render(<MarketplaceMediaSearch />);
    selectFile(photo());
    expect(screen.getByRole('button', { name: 'Searching…' })).toBeDisabled();
    const signal = post.mock.calls[0][2]!.signal!;
    unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => resolve({ data: { data: { matches: [{ product: { id: 101 } }] } } }));
    expect(push).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('wmpc:imageMatches')).toBeNull();
  });
});
