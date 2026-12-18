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

    expect(await screen.findByLabelText('Transcript — check it, then search')).toHaveValue('laptop repair');
    expect(screen.queryByText(/published results for/)).not.toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('transcribes a recording fallback for review, then searches only after confirmation', async () => {
    mocks.post
      .mockResolvedValueOnce({ data: { data: { transcript: { text: 'laptop repair', provider: 'server' }, transcriptionOnly: true } } })
      .mockResolvedValueOnce({ data: { data: { transcript: { text: 'laptop repair', provider: 'web-speech' }, results, items: [] } } });
    render(<VoiceSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Start voice search/ }));
    expect(await screen.findByRole('button', { name: 'Record audio instead' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Record audio instead' }));
    const transcript = await screen.findByLabelText('Transcript — check it, then search');
    expect(transcript).toHaveValue('laptop repair');
    expect(screen.queryByText(/0 published results for “laptop repair”/)).not.toBeInTheDocument();
    expect(mocks.recordAudio).toHaveBeenCalledOnce();
    expect(mocks.post).toHaveBeenNthCalledWith(1, '/search/voice', expect.objectContaining({
      audioBase64: 'YXVkaW8=',
      audioMimeType: 'audio/webm',
      language: 'en-US',
      transcribeOnly: true,
    }));

    await userEvent.click(screen.getByRole('button', { name: 'Search “laptop repair”' }));
    expect(await screen.findByText(/0 published results for “laptop repair”/)).toBeInTheDocument();
    expect(mocks.post).toHaveBeenNthCalledWith(2, '/search/voice', expect.objectContaining({
      webSpeechText: 'laptop repair',
      language: 'en-US',
    }));
  });

  it('does not claim a MediaRecorder fallback when server transcription is not configured', async () => {
    render(<VoiceSearchMode capability={{ ...capability, serverTranscriptionAvailable: false }} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Start voice search/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/needs a connection/);
    expect(screen.queryByRole('button', { name: 'Record audio instead' })).not.toBeInTheDocument();
    expect(mocks.recordAudio).not.toHaveBeenCalled();
  });
});
