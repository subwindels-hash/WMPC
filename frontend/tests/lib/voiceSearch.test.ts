import { afterEach, describe, expect, it, vi } from 'vitest';
import { recordAudio, transcribeWithBrowser } from '@/lib/voiceSearch';

const mediaDevicesDescriptor = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
const speechRecognitionDescriptor = Object.getOwnPropertyDescriptor(window, 'SpeechRecognition');

afterEach(() => {
  if (mediaDevicesDescriptor) Object.defineProperty(navigator, 'mediaDevices', mediaDevicesDescriptor);
  else Reflect.deleteProperty(navigator, 'mediaDevices');
  if (speechRecognitionDescriptor) Object.defineProperty(window, 'SpeechRecognition', speechRecognitionDescriptor);
  else Reflect.deleteProperty(window, 'SpeechRecognition');
  vi.unstubAllGlobals();
});

describe('voice capture cancellation', () => {
  it('does not request microphone permission when capture was already cancelled', async () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    vi.stubGlobal('MediaRecorder', class { static isTypeSupported = () => true; });
    const controller = new AbortController();
    controller.abort();

    await expect(recordAudio({ signal: controller.signal })).rejects.toMatchObject({ code: 'aborted' });
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('does not start recording when microphone permission arrives after cancellation', async () => {
    let resolvePermission!: (stream: MediaStream) => void;
    const getUserMedia = vi.fn(() => new Promise<MediaStream>((resolve) => { resolvePermission = resolve; }));
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    vi.stubGlobal('MediaRecorder', class { static isTypeSupported = () => true; });
    const track = { stop: vi.fn() } as unknown as MediaStreamTrack;
    const stream = { getTracks: () => [track] } as unknown as MediaStream;
    const controller = new AbortController();

    const recording = recordAudio({ signal: controller.signal });
    controller.abort();
    resolvePermission(stream);

    await expect(recording).rejects.toMatchObject({ code: 'aborted' });
    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(track.stop).toHaveBeenCalledOnce();
  });

  it('aborts Web Speech recognition and rejects instead of submitting an unfinished transcript', async () => {
    class SpeechRecognitionStub {
      static latest: SpeechRecognitionStub;
      lang = '';
      interimResults = false;
      continuous = false;
      maxAlternatives = 1;
      onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>>; resultIndex?: number }) => void) | null = null;
      onerror: ((event: { error?: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
      constructor() { SpeechRecognitionStub.latest = this; }
    }
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: SpeechRecognitionStub });
    const controller = new AbortController();

    const transcript = transcribeWithBrowser({ signal: controller.signal });
    controller.abort();

    await expect(transcript).rejects.toMatchObject({ code: 'aborted' });
    expect(SpeechRecognitionStub.latest.abort).toHaveBeenCalledOnce();
  });
});
