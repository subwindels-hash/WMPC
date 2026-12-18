'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import api, { getAccessToken } from '@/lib/api';
import { formatBytes } from '@/lib/searchCapabilities';
import { mapVoiceError, VOICE_ERROR_MESSAGES, voiceSearchLocale } from '@/lib/voiceSearch';

/**
 * Assistant modality and personalization controls.
 *
 * Every capability shown here is read from `GET /ai/assistant/capabilities`,
 * which reports what THIS deployment can actually do (how many products are
 * visually indexed, whether server speech-to-text is configured). Nothing is
 * assumed available, and a capability that cannot work is disabled with the
 * reason shown — a button that silently does nothing would be worse than no
 * button.
 *
 * Results come back in the same shape the text turn returns, so the parent
 * renders them with the same components. The panel never claims a match the
 * backend did not return: image results are candidates, and a barcode scan is
 * a lookup, not an authenticity claim.
 */

interface CapabilityDetail { available: boolean; detail?: string }

export interface AssistantCapabilities {
  text?: CapabilityDetail;
  voice?: { input?: CapabilityDetail; serverTranscription?: CapabilityDetail; output?: CapabilityDetail };
  image?: CapabilityDetail & { indexedProducts?: number; activeProducts?: number; maxUploadBytes?: number };
  ocr?: CapabilityDetail;
  barcode?: CapabilityDetail;
}

interface PreferencesResponse {
  consent: { granted: boolean; status: string; grantedAt?: string | null; revokedAt?: string | null };
  scope?: string;
  limitation?: string;
}

export interface ModalityResult {
  answer?: string;
  unavailable?: { code: string; detail?: string };
  safetyNote?: string;
  transcript?: string;
}

type Props = {
  /** Rendered results are merged into the parent's existing answer view. */
  onResult: (result: ModalityResult) => void;
  /** Shared error channel with the parent panel. */
  onError: (message: string | null) => void;
  disabled?: boolean;
};

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

function speechRecognition(): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  if (!Ctor) return null;
  try { return new Ctor(); } catch { return null; }
}

/** Read a file as a data URL so the server can decode it without multipart. */
function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('The image could not be read'));
    reader.readAsDataURL(file);
  });
}

export default function AssistantModalityControls({ onResult, onError, disabled = false }: Props) {
  const [capabilities, setCapabilities] = useState<AssistantCapabilities | null>(null);
  const [capabilitiesFailed, setCapabilitiesFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [barcode, setBarcode] = useState('');
  const [showBarcode, setShowBarcode] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [preferences, setPreferences] = useState<PreferencesResponse | null>(null);
  const [preferencesBusy, setPreferencesBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const authenticated = Boolean(getAccessToken());

  useEffect(() => () => {
    const active = recognition.current;
    if (!active) return;
    active.onresult = null;
    active.onerror = null;
    active.onend = null;
    try { active.stop(); } catch { /* already stopped */ }
    recognition.current = null;
  }, []);

  // Capabilities are fetched once. A failure is surfaced as "unknown", never as
  // "available": the controls then fall back to what works without them.
  useEffect(() => {
    let cancelled = false;
    api.get('/ai/assistant/capabilities')
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data as AssistantCapabilities | null;
        if (!data || typeof data !== 'object'
          || typeof data.image?.available !== 'boolean'
          || typeof data.voice?.input?.available !== 'boolean'
          || typeof data.barcode?.available !== 'boolean') {
          setCapabilities(null);
          setCapabilitiesFailed(true);
          return;
        }
        setCapabilities(data);
      })
      .catch(() => { if (!cancelled) setCapabilitiesFailed(true); });
    return () => { cancelled = true; };
  }, []);

  // Consent is per account, so it is only read when a session exists.
  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    api.get('/ai/assistant/preferences')
      .then((res) => { if (!cancelled) setPreferences((res.data?.data ?? null) as PreferencesResponse | null); })
      .catch(() => { if (!cancelled) setPreferences(null); });
    return () => { cancelled = true; };
  }, [authenticated]);

  const send = useCallback(async (attachment: Record<string, unknown>): Promise<boolean> => {
    setBusy(true);
    onError(null);
    try {
      const res = await api.post('/ai/assistant/public/multimodal/turn', { attachment });
      const data = res.data?.data;
      if (!data || typeof data !== 'object') throw new Error('WMPC did not return a search result.');
      onResult(data as ModalityResult);
      return true;
    } catch (err) {
      const response = (err as { response?: { status?: number; data?: { message?: string; error?: { message?: string } } } })?.response;
      const detail = response?.data?.error?.message ?? response?.data?.message;
      onError(response?.status === 413
        ? 'That file is too large. Try a smaller photo or use the Image search tab.'
        : detail ?? 'That input could not be processed. Nothing was searched — type the request instead.');
      return false;
    } finally {
      setBusy(false);
    }
  }, [onError, onResult]);

  async function onPickImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { onError('Only image files can be used for visual search.'); return; }
    const maxUploadBytes = capabilities?.image?.maxUploadBytes ?? 5 * 1024 * 1024;
    if (file.size > maxUploadBytes) {
      onError(`That photo is ${formatBytes(file.size)}. WMPC AI accepts photos up to ${formatBytes(maxUploadBytes)}; use the Image search tab for its larger multipart upload limit.`);
      return;
    }
    try {
      const imageBase64 = await readAsDataUrl(file);
      await send({ kind: 'image', imageBase64 });
    } catch {
      onError('That image could not be read. Nothing was searched.');
    }
  }

  async function submitBarcode() {
    const code = barcode.trim();
    if (!code) return;
    setShowBarcode(false);
    setBarcode('');
    await send({ kind: 'barcode', code });
  }

  function toggleVoice() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const engine = speechRecognition();
    if (!engine) { onError('This browser has no on-device speech recognition. Type your request instead.'); return; }
    setVoiceTranscript('');
    onError(null);
    engine.lang = voiceSearchLocale();
    engine.interimResults = false;
    engine.maxAlternatives = 1;
    let receivedTranscript = false;
    let reportedError = false;
    engine.onresult = (event) => {
      const transcript = Array.from({ length: event.results.length }, (_, index) => event.results[index][0]?.transcript ?? '').join(' ').trim();
      if (transcript) {
        receivedTranscript = true;
        setVoiceTranscript(transcript);
        onError(null);
      }
    };
    engine.onerror = (event) => {
      setListening(false);
      const code = mapVoiceError(event?.error);
      if (code === 'aborted') return;
      const message = VOICE_ERROR_MESSAGES[code];
      if (message) {
        reportedError = true;
        onError(message);
      }
    };
    engine.onend = () => {
      setListening(false);
      if (!receivedTranscript && !reportedError) onError(VOICE_ERROR_MESSAGES['no-speech']);
    };
    recognition.current = engine;
    try { engine.start(); setListening(true); } catch { setListening(false); onError('The microphone could not be started.'); }
  }

  async function submitVoiceTranscript() {
    const text = voiceTranscript.trim();
    if (!text) { onError(VOICE_ERROR_MESSAGES['no-speech']); return; }
    const sent = await send({ kind: 'voice', webSpeechText: text });
    if (sent) setVoiceTranscript('');
  }

  async function togglePersonalization() {
    if (!preferences || preferencesBusy) return;
    const granted = !preferences.consent.granted;
    setPreferencesBusy(true);
    onError(null);
    try {
      const res = await api.post('/ai/assistant/preferences', { granted });
      const data = res.data?.data as { status?: string } | undefined;
      // Re-read rather than trusting the echo: the consent centre is the source
      // of truth, and the UI must show what it actually holds.
      const fresh = await api.get('/ai/assistant/preferences');
      setPreferences((fresh.data?.data ?? null) as PreferencesResponse | null);
      if (data?.status && data.status !== (granted ? 'GRANTED' : 'REVOKED')) {
        onError('Your preference was not changed. Open Privacy settings to review your consents.');
      }
    } catch {
      onError('Your personalization setting could not be changed. Nothing was stored — try Privacy settings.');
    } finally {
      setPreferencesBusy(false);
    }
  }

  const imageAvailable = capabilities?.image?.available === true;
  const imageMaxBytes = capabilities?.image?.maxUploadBytes ?? 5 * 1024 * 1024;
  const imageReason = capabilities?.image?.detail
    ?? (capabilitiesFailed ? 'Availability could not be checked right now.' : 'Checking what this deployment supports…');
  const voiceSupported = capabilities?.voice?.input?.available !== false;
  const barcodeAvailable = capabilities?.barcode?.available !== false;

  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="Search by product photo"
          onChange={(event) => { void onPickImage(event); }}
        />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={disabled || busy || !imageAvailable}
          title={imageReason}
          aria-describedby={imageAvailable ? undefined : 'assistant-image-unavailable'}
          className="rounded-md border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Photo search
        </button>

        {voiceSupported && (
          <button
            type="button"
            onClick={toggleVoice}
            disabled={disabled || busy}
            aria-pressed={listening}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50 ${listening ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-neutral-300 text-slate-700 hover:bg-neutral-50'}`}
          >
            {listening ? 'Listening… (tap to stop)' : 'Speak'}
          </button>
        )}

        {barcodeAvailable && (
          <button
            type="button"
            onClick={() => setShowBarcode((open) => !open)}
            disabled={disabled || busy}
            aria-expanded={showBarcode}
            className="rounded-md border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-neutral-50 disabled:opacity-50"
          >
            Barcode / QR
          </button>
        )}

        {busy && <span className="text-[11px] text-neutral-500">Reading that input…</span>}
      </div>

      {!imageAvailable && (
        <p id="assistant-image-unavailable" className="text-[11px] text-neutral-500">
          Photo search is unavailable: {imageReason}
        </p>
      )}
      {imageAvailable && (
        <p className="text-[11px] text-neutral-500">
          WMPC AI photo uploads: up to {formatBytes(imageMaxBytes)}. Use the Image tab for its larger multipart upload limit.
        </p>
      )}

      {voiceTranscript && (
        <form onSubmit={(event) => { event.preventDefault(); void submitVoiceTranscript(); }} className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50 p-2.5">
          <label htmlFor="assistant-voice-transcript" className="block text-[11px] font-bold text-slate-800">
            Transcript — review before sending
          </label>
          <textarea
            id="assistant-voice-transcript"
            aria-label="Voice transcript"
            value={voiceTranscript}
            onChange={(event) => setVoiceTranscript(event.target.value)}
            maxLength={1000}
            rows={2}
            disabled={busy}
            className="min-h-16 w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={disabled || busy || !voiceTranscript.trim()} className="rounded-md bg-primary-700 px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50">
              Search this transcript
            </button>
            <button type="button" onClick={() => setVoiceTranscript('')} disabled={busy} className="rounded-md border border-neutral-300 px-3 py-1.5 text-[11px] font-semibold text-slate-700 disabled:opacity-50">
              Clear transcript
            </button>
          </div>
        </form>
      )}

      {showBarcode && (
        <form
          onSubmit={(event) => { event.preventDefault(); void submitBarcode(); }}
          className="flex gap-2"
        >
          <input
            aria-label="Barcode or QR value"
            value={barcode}
            onChange={(event) => setBarcode(event.target.value)}
            placeholder="Paste or scan a barcode, SKU or QR value"
            maxLength={4096}
            disabled={busy}
            className="min-w-0 flex-1 rounded-md border border-gray-300 px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
          <button type="submit" disabled={busy || !barcode.trim()} className="rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50">
            Look up
          </button>
        </form>
      )}

      {authenticated && preferences && (
        <div className="rounded-lg border border-neutral-200 bg-neutral-50/70 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-slate-800">
              AI personalization: <span className={preferences.consent.granted ? 'text-emerald-700' : 'text-neutral-600'}>{preferences.consent.granted ? 'allowed' : preferences.consent.status === 'MISSING' ? 'not set' : 'off'}</span>
            </p>
            <button
              type="button"
              onClick={() => { void togglePersonalization(); }}
              disabled={preferencesBusy || busy}
              className="rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              {preferencesBusy ? 'Saving…' : preferences.consent.granted ? 'Withdraw consent' : 'Allow personalization'}
            </button>
          </div>
          <p className="mt-1 text-[10px] leading-4 text-neutral-600">
            {preferences.scope ?? 'Only your own signed-in account.'}
            {preferences.consent.granted && preferences.limitation ? ` ${preferences.limitation}` : ''}
          </p>
        </div>
      )}
    </div>
  );
}
