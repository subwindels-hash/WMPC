/**
 * Voice search capture — the web counterpart of mobile/src/lib/voiceSearch.ts.
 *
 * Two capture paths, in this order:
 *  1. The browser's Web Speech API (`SpeechRecognition`). It transcribes on
 *     device/browser and needs no upload at all.
 *  2. `MediaRecorder` → the WMPC API (`POST /search/voice`), which forwards the
 *     recording to a server-side speech-to-text provider only if an operator
 *     configured one. When none is configured the API says so (503
 *     STT_UNAVAILABLE) and the UI shows that message — it never pretends a
 *     transcript appeared.
 *
 * The microphone is touched ONLY when the shopper activates voice search
 * (`startVoiceCapture`), never on page load. Error codes and shopper-facing
 * messages match the mobile app so both platforms behave identically.
 */

export type VoiceErrorCode =
  | 'unsupported'
  | 'permission-denied'
  | 'no-speech'
  | 'network'
  | 'language-not-supported'
  | 'busy'
  | 'aborted'
  | 'unknown';

export const VOICE_ERROR_MESSAGES: Record<VoiceErrorCode, string> = {
  unsupported: "Voice search isn't available in this browser. Type your search instead, or use the WMPC app.",
  'permission-denied': 'WMPC needs microphone access for voice search. Allow the microphone in your browser settings, or type your search.',
  'no-speech': "We didn't catch that. Tap the microphone and try again.",
  network: 'Voice search needs a connection. Check your network and try again.',
  'language-not-supported': "Voice search doesn't support this language yet. You can still type your search.",
  busy: 'Voice search is already listening. Give it a moment.',
  aborted: '',
  unknown: 'Voice search stopped unexpectedly. Please try again.',
};

const ERROR_ALIASES: Record<string, VoiceErrorCode> = {
  'not-allowed': 'permission-denied',
  'service-not-allowed': 'permission-denied',
  'permission-denied': 'permission-denied',
  'insufficient-permissions': 'permission-denied',
  'no-speech': 'no-speech',
  'speech-timeout': 'no-speech',
  network: 'network',
  'language-not-supported': 'language-not-supported',
  busy: 'busy',
  'recognizer-busy': 'busy',
  aborted: 'aborted',
  'audio-capture': 'unknown',
  client: 'unknown',
  server: 'unknown',
};

export function mapVoiceError(code?: string | null): VoiceErrorCode {
  if (!code) return 'unknown';
  return ERROR_ALIASES[code.trim().toLowerCase()] ?? 'unknown';
}

/** Server error codes from POST /search/voice that map onto shopper messages. */
const SERVER_CODE_ALIASES: Record<string, VoiceErrorCode> = {
  NO_VOICE_INPUT: 'unknown',
  EMPTY_TRANSCRIPT: 'no-speech',
  NO_SPEECH: 'no-speech',
  STT_UNAVAILABLE: 'unsupported',
  STT_UNREACHABLE: 'network',
  STT_ERROR: 'unknown',
  UNSUPPORTED_AUDIO: 'unsupported',
  AUDIO_TOO_LARGE: 'unknown',
  SEARCH_UPLOAD_RATE_LIMIT: 'busy',
};

export function mapVoiceServerError(code?: string | null, status?: number): VoiceErrorCode {
  if (code && SERVER_CODE_ALIASES[code]) return SERVER_CODE_ALIASES[code];
  if (status === 429) return 'busy';
  if (status === 503) return 'unsupported';
  if (status && status >= 500) return 'network';
  return 'unknown';
}

// ---- Browser capability detection -------------------------------------------

type SpeechRecognitionEventLike = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
  resultIndex?: number;
};

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function hasBrowserSpeechRecognition(): boolean {
  return getSpeechRecognition() !== null;
}

export function hasMediaRecorder(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof window.MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
}

/** The shopper's browser can capture voice somehow (either path). */
export function canCaptureVoice(): boolean {
  return hasBrowserSpeechRecognition() || hasMediaRecorder();
}

export function voiceSearchLocale(preferred?: string | null): string {
  if (preferred && /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(preferred)) return preferred;
  if (typeof navigator !== 'undefined' && navigator.language) return navigator.language;
  return 'en-US';
}

/**
 * Microphone permission state. Queried lazily — `navigator.permissions.query`
 * is not implemented everywhere, and an unsupported query must not be reported
 * as a denial.
 */
export async function microphonePermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) return 'unknown';
  try {
    const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    return status.state === 'granted' || status.state === 'denied' ? status.state : 'prompt';
  } catch {
    return 'unknown';
  }
}

// ---- Path 1: Web Speech API -------------------------------------------------

export interface BrowserTranscriptResult {
  text: string;
  language: string;
  source: 'web-speech';
}

export interface BrowserTranscriptOptions {
  language?: string;
  /** Called with partial results so the UI can show what is being heard. */
  onInterim?: (text: string) => void;
  signal?: AbortSignal;
  /** Hard stop so a forgotten session cannot keep the mic open. */
  timeoutMs?: number;
}

/**
 * Transcribe with the browser recogniser. Resolves with the final transcript or
 * rejects with a mapped VoiceErrorCode — it never resolves with an empty string
 * pretending to be a result.
 */
export function transcribeWithBrowser(options: BrowserTranscriptOptions = {}): Promise<BrowserTranscriptResult> {
  const Ctor = getSpeechRecognition();
  if (!Ctor) return Promise.reject(Object.assign(new Error(VOICE_ERROR_MESSAGES.unsupported), { code: 'unsupported' as VoiceErrorCode }));

  const language = voiceSearchLocale(options.language);
  return new Promise<BrowserTranscriptResult>((resolve, reject) => {
    const recognition = new Ctor();
    recognition.lang = language;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    let settled = false;
    let finalText = '';

    const finish = (error?: VoiceErrorCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
      try { recognition.onresult = null; recognition.onerror = null; recognition.onend = null; } catch { /* already torn down */ }
      if (error) {
        reject(Object.assign(new Error(VOICE_ERROR_MESSAGES[error]), { code: error }));
        return;
      }
      resolve({ text: finalText.trim(), language, source: 'web-speech' });
    };

    const timer = setTimeout(() => {
      try { recognition.stop(); } catch { /* ignore */ }
      finish(finalText.trim() ? undefined : 'no-speech');
    }, options.timeoutMs ?? 15_000);

    const onAbort = () => {
      try { recognition.abort(); } catch { /* ignore */ }
      finish('aborted');
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });

    recognition.onresult = (event) => {
      let interim = '';
      for (let index = event.resultIndex ?? 0; index < event.results.length; index += 1) {
        const transcript = event.results[index]?.[0]?.transcript ?? '';
        finalText = transcript;
        interim = transcript;
      }
      if (interim && options.onInterim) options.onInterim(interim);
    };
    recognition.onerror = (event) => {
      const code = mapVoiceError(event?.error);
      // `aborted` after a stop() we issued ourselves is not an error to show.
      finish(code === 'aborted' && finalText.trim() ? undefined : code);
    };
    recognition.onend = () => finish(finalText.trim() ? undefined : 'no-speech');

    try {
      recognition.start();
    } catch {
      finish('busy');
    }
  });
}

// ---- Path 2: MediaRecorder → WMPC server-side STT --------------------------

export interface RecordingHandle {
  stop: () => void;
  cancelled: () => boolean;
}

export interface RecorderResult {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

/** Pick a container the browser can actually produce and the API accepts. */
export function pickAudioMimeType(): string {
  if (typeof window === 'undefined' || !window.MediaRecorder?.isTypeSupported) return 'audio/webm';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/wav'];
  return candidates.find((candidate) => window.MediaRecorder.isTypeSupported(candidate)) ?? 'audio/webm';
}

export interface RecorderOptions {
  /** Called with elapsed seconds so the UI can show a live timer. */
  onProgress?: (seconds: number) => void;
  signal?: AbortSignal;
  maxMs?: number;
}

/**
 * Record microphone audio. Requests the mic permission at this point only, and
 * reports a denial as `permission-denied` (never as a silent failure).
 */
export async function recordAudio(options: RecorderOptions = {}): Promise<RecorderResult> {
  if (options.signal?.aborted) {
    throw Object.assign(new Error(VOICE_ERROR_MESSAGES.aborted), { code: 'aborted' as VoiceErrorCode });
  }
  if (!hasMediaRecorder()) {
    throw Object.assign(new Error(VOICE_ERROR_MESSAGES.unsupported), { code: 'unsupported' as VoiceErrorCode });
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    const name = (error as { name?: string })?.name ?? '';
    const code: VoiceErrorCode = name === 'NotAllowedError' || name === 'SecurityError'
      ? 'permission-denied'
      : name === 'NotFoundError' || name === 'OverconstrainedError'
        ? 'unsupported'
        : 'unknown';
    throw Object.assign(new Error(VOICE_ERROR_MESSAGES[code]), { code });
  }

  // The user may cancel while the browser is displaying its permission prompt.
  // If permission is granted afterward, do not start a recorder on a stream the
  // user has already cancelled.
  if (options.signal?.aborted) {
    stream.getTracks().forEach((track) => track.stop());
    throw Object.assign(new Error(VOICE_ERROR_MESSAGES.aborted), { code: 'aborted' as VoiceErrorCode });
  }

  const mimeType = pickAudioMimeType();
  const started = Date.now();
  const maxMs = options.maxMs ?? 20_000;

  return new Promise<RecorderResult>((resolve, reject) => {
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType });
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      reject(Object.assign(new Error(VOICE_ERROR_MESSAGES.unsupported), { code: 'unsupported' as VoiceErrorCode }));
      return;
    }

    const chunks: BlobPart[] = [];
    let cancelled = false;
    const release = () => stream.getTracks().forEach((track) => track.stop());

    const progressTimer = setInterval(() => {
      const seconds = Math.round((Date.now() - started) / 1000);
      options.onProgress?.(seconds);
      if (Date.now() - started >= maxMs) stopRecording();
    }, 250);

    function stopRecording() {
      clearInterval(progressTimer);
      options.signal?.removeEventListener('abort', onAbort);
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        release();
        reject(Object.assign(new Error(VOICE_ERROR_MESSAGES.unknown), { code: 'unknown' as VoiceErrorCode }));
      }
    }

    function onAbort() {
      cancelled = true;
      stopRecording();
    }
    options.signal?.addEventListener('abort', onAbort, { once: true });

    recorder.ondataavailable = (event) => { if (event.data && event.data.size > 0) chunks.push(event.data); };
    recorder.onerror = () => {
      clearInterval(progressTimer);
      release();
      reject(Object.assign(new Error(VOICE_ERROR_MESSAGES.unknown), { code: 'unknown' as VoiceErrorCode }));
    };
    recorder.onstop = () => {
      release();
      if (cancelled) {
        reject(Object.assign(new Error(VOICE_ERROR_MESSAGES.aborted), { code: 'aborted' as VoiceErrorCode }));
        return;
      }
      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size === 0) {
        reject(Object.assign(new Error(VOICE_ERROR_MESSAGES['no-speech']), { code: 'no-speech' as VoiceErrorCode }));
        return;
      }
      resolve({ blob, mimeType, durationMs: Date.now() - started });
    };

    recorder.start(250);
  });
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the recording.'));
    reader.onloadend = () => {
      const result = String(reader.result ?? '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}
