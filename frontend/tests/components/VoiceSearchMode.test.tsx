import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  hasBrowserSpeechRecognition: vi.fn(),
  hasMediaRecorder: vi.fn(),
  recordAudio: vi.fn(),
  transcribeWithBrowser: vi.fn(),
  blobToBase64: vi.fn(),
}));

vi.mock('@/lib/api', () => ({ default: { post: mocks.post } }));
vi.mock('@/lib/voiceSearch', () => ({
  VOICE_ERROR_MESSAGES: {
    unsupported: 'Voice search is not available in this browser.',
    'permission-denied': 'Microphone access was denied.',
    'no-speech': 'We did not catch that.',
    network: 'Voice search needs a connection.',
    'language-not-supported': 'This language is not supported.',
    busy: 'Voice search is already listening.',
    aborted: '',
    unknown: 'Voice search stopped unexpectedly.',
  },
  blobToBase64: mocks.blobToBase64,
  hasBrowserSpeechRecognition: mocks.hasBrowserSpeechRecognition,
  hasMediaRecorder: mocks.hasMediaRecorder,
  recordAudio: mocks.recordAudio,
  transcribeWithBrowser: mocks.transcribeWithBrowser,
  voiceSearchLocale: () => 'en-US',
  mapVoiceServerError: (code: string | null | undefined, status?: number) => status === 503 ? 'unsupported' : code === 'EMPTY_TRANSCRIPT' ? 'no-speech' : 'unknown',
}));

import VoiceSearchMode from '@/components/search/modes/VoiceSearchMode';

const results = {
  query: 'laptop repair',
  products: [],
  services: [],
  meta: {
    products: { page: 1, limit: 20, total: 0, totalPages: 0 },
    services: { page: 1, limit: 20, total: 0, totalPages: 0 },
    total: 0,
  },
};

const capability = {
  id: 'voice' as const,
  label: 'Voice search',
  engine: 'Browser speech recognition + WMPC speech-to-text fallback',
  available: true,
  status: 'Live',
  privacy: 'Audio is discarded after transcription.',
  languages: ['en-US'],
  serverTranscriptionAvailable: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.hasBrowserSpeechRecognition.mockReturnValue(true);
  mocks.hasMediaRecorder.mockReturnValue(true);
  mocks.transcribeWithBrowser.mockRejectedValue(Object.assign(new Error('network'), { code: 'network' }));
  mocks.recordAudio.mockResolvedValue({ blob: new Blob(['audio']), mimeType: 'audio/webm', durationMs: 1000 });
  mocks.blobToBase64.mockResolvedValue('YXVkaW8=');
  mocks.post.mockResolvedValue({
    data: { data: { transcript: { text: 'laptop repair', provider: 'server' }, results, items: [] } },
  });
});

describe('voice search recording fallback', () => {
  it('prefills a voice query for review without searching it automatically', async () => {
    render(<VoiceSearchMode capability={capability} initialQuery="laptop repair" onOpenResults={vi.fn()} />);

    expect(await screen.findByLabelText('Transcript — edit it and search again')).toHaveValue('laptop repair');
    expect(screen.queryByText(/published results for/)).not.toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('automatically searches a server-transcribed recording and lets the shopper correct it', async () => {
    mocks.post
      .mockResolvedValueOnce({ data: { data: { transcript: { text: 'laptop repair', provider: 'server' }, results, items: [] } } })
      .mockResolvedValueOnce({ data: { data: { transcript: { text: 'phone repair', provider: 'web-speech' }, results: { ...results, query: 'phone repair' }, items: [] } } });
    render(<VoiceSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Start voice search/ }));
    expect(await screen.findByRole('button', { name: 'Record audio instead' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Record audio instead' }));
    const transcript = await screen.findByLabelText('Transcript — edit it and search again');
    expect(transcript).toHaveValue('laptop repair');
    expect(await screen.findByText(/0 published results for “laptop repair”/)).toBeInTheDocument();
    expect(mocks.recordAudio).toHaveBeenCalledOnce();
    expect(mocks.post).toHaveBeenNthCalledWith(1, '/search/voice', expect.objectContaining({
      audioBase64: 'YXVkaW8=',
      audioMimeType: 'audio/webm',
      language: 'en-US',
    }), expect.objectContaining({ signal: expect.any(AbortSignal) }));

    await userEvent.clear(transcript);
    await userEvent.type(transcript, 'phone repair');
    await userEvent.click(screen.getByRole('button', { name: 'Search “phone repair”' }));
    expect(await screen.findByRole('button', { name: /Refine with filters/ })).toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledTimes(2);
    expect(mocks.post).toHaveBeenNthCalledWith(2, '/search/voice', expect.objectContaining({
      webSpeechText: 'phone repair',
      language: 'en-US',
    }), expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it('automatically searches one browser transcript with the selected language', async () => {
    mocks.transcribeWithBrowser.mockResolvedValueOnce({ text: 'woven basket', language: 'ha-NG', source: 'web-speech' });
    mocks.post.mockResolvedValueOnce({
      data: { data: { transcript: { text: 'woven basket', provider: 'web-speech' }, results: { ...results, query: 'woven basket' }, items: [] } },
    });
    render(<VoiceSearchMode capability={{ ...capability, languages: ['en-US', 'ha-NG'] }} onOpenResults={vi.fn()} />);

    await userEvent.selectOptions(screen.getByLabelText('Language'), 'ha-NG');
    await userEvent.click(screen.getByRole('button', { name: /Start voice search/ }));

    expect(await screen.findByRole('button', { name: /Refine with filters/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Transcript — edit it and search again')).toHaveValue('woven basket');
    expect(mocks.post).toHaveBeenCalledOnce();
    expect(mocks.post).toHaveBeenCalledWith('/search/voice', expect.objectContaining({
      webSpeechText: 'woven basket',
      language: 'ha-NG',
    }), expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it('does not search an empty speech result', async () => {
    mocks.transcribeWithBrowser.mockResolvedValueOnce({ text: '   ', language: 'en-US', source: 'web-speech' });
    render(<VoiceSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Start voice search/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/did not catch that/);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('explains microphone denial and allows the shopper to retry or type', async () => {
    mocks.transcribeWithBrowser.mockRejectedValueOnce(Object.assign(new Error('blocked'), { code: 'permission-denied' }));
    render(<VoiceSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Start voice search/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Microphone access was denied/);
    expect(screen.getByRole('button', { name: /Try speech recognition again/ })).toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('automatically searches a recognized transcript once and preserves valid URL filters', async () => {
    render(<VoiceSearchMode capability={capability} initialQuery="laptop repair" initialFilters={{ minPrice: 5000, maxPrice: 150000 }} autoSearchInitial onOpenResults={vi.fn()} />);

    expect(await screen.findByRole('button', { name: /Refine with filters/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Transcript — edit it and search again')).toHaveValue('laptop repair');
    expect(mocks.post).toHaveBeenCalledOnce();
    expect(mocks.post).toHaveBeenCalledWith('/search/voice', expect.objectContaining({
      webSpeechText: 'laptop repair',
      language: 'en-US',
      minPrice: 5000,
      maxPrice: 150000,
    }), expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it('aborts listening when the shopper stops or leaves the voice panel', async () => {
    let signal!: AbortSignal;
    mocks.transcribeWithBrowser.mockImplementationOnce((options: { signal: AbortSignal }) => {
      signal = options.signal;
      return new Promise(() => undefined);
    });
    const { rerender } = render(<VoiceSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Start voice search/ }));
    expect(screen.getByText(/Listening/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Stop listening/ }));
    expect(signal.aborted).toBe(true);

    mocks.transcribeWithBrowser.mockImplementationOnce((options: { signal: AbortSignal }) => {
      signal = options.signal;
      return new Promise(() => undefined);
    });
    await userEvent.click(screen.getByRole('button', { name: /Start voice search/ }));
    rerender(<VoiceSearchMode capability={capability} onOpenResults={vi.fn()} active={false} />);
    expect(signal.aborted).toBe(true);
  });

  it('does not claim a MediaRecorder fallback when server transcription is not configured', async () => {
    render(<VoiceSearchMode capability={{ ...capability, serverTranscriptionAvailable: false }} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Start voice search/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/needs a connection/);
    expect(screen.queryByRole('button', { name: 'Record audio instead' })).not.toBeInTheDocument();
    expect(mocks.recordAudio).not.toHaveBeenCalled();
  });

  it('does not describe an unavailable microphone path as server-transcribed recording', () => {
    mocks.hasBrowserSpeechRecognition.mockReturnValue(false);
    mocks.hasMediaRecorder.mockReturnValue(true);
    render(<VoiceSearchMode capability={{ ...capability, serverTranscriptionAvailable: false }} onOpenResults={vi.fn()} />);

    expect(screen.getByText(/No microphone transcription engine is available/)).toBeInTheDocument();
    expect(screen.queryByText(/Recorded here and transcribed by the configured WMPC speech provider/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start voice search/ })).toBeDisabled();
  });
});
