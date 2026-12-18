'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '@/lib/api';
import {
  VOICE_ERROR_MESSAGES,
  blobToBase64,
  hasBrowserSpeechRecognition,
  hasMediaRecorder,
  recordAudio,
  transcribeWithBrowser,
  voiceSearchLocale,
  mapVoiceServerError,
  type VoiceErrorCode,
} from '@/lib/voiceSearch';
import type { SearchModeCapability } from '@/lib/searchCapabilities';
import { BusyRow, ModeError, ModeStatusBanner, PrivacyNote, UploadHint, dangerButton, fieldClass, primaryButton, secondaryButton } from '@/components/search/SearchModeUi';
import SearchResultCard, { ResultGrid } from '@/components/search/SearchResultCard';
import { isServiceListing, type UnifiedSearchPayload, type VoiceSearchPayload } from '@/components/search/searchModeTypes';

/**
 * Mode 2 — Voice search.
 *
 * Behaviour contract (mirrors mobile/src/lib/voiceSearch.ts):
 *  • the microphone is requested ONLY when the shopper taps "Start";
 *  • the transcript is shown and EDITABLE before anything is searched;
 *  • where the browser cannot transcribe, the recording is sent to the WMPC API,
 *    which uses a server-side provider only if one is configured — otherwise the
 *    capability banner and the API's own 503 message tell the shopper the truth;
 *  • a failure is never reported as a success: no transcript, no results.
 */

type Phase = 'idle' | 'listening' | 'transcribing' | 'searching' | 'done';

export default function VoiceSearchMode({ capability, onOpenResults, initialQuery = '', initialFilters, active = true, autoSearchInitial = false }: {
  capability: SearchModeCapability | null;
  onOpenResults: (query: string) => void;
  initialQuery?: string;
  initialFilters?: Record<string, string | number>;
  /** Hidden search panels stay mounted; stop any capture/request when this panel is left. */
  active?: boolean;
  /** Set only for a transcript that a user has just recognized in another search entry point. */
  autoSearchInitial?: boolean;
}) {
  const browserSupported = useMemo(() => hasBrowserSpeechRecognition(), []);
  const mediaRecorderAvailable = useMemo(() => hasMediaRecorder(), []);
  const [phase, setPhase] = useState<Phase>('idle');
  const [transcript, setTranscript] = useState(() => initialQuery.trim().slice(0, 500));
  const [transcriptVisible, setTranscriptVisible] = useState(() => Boolean(initialQuery.trim()));
  const [interim, setInterim] = useState('');
  const [provider, setProvider] = useState<string | null>(null);
  const [language, setLanguage] = useState(() => voiceSearchLocale());
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<{ code: VoiceErrorCode; message: string } | null>(null);
  const [results, setResults] = useState<UnifiedSearchPayload | null>(null);
  const [searched, setSearched] = useState(false);
  const [offerRecordingFallback, setOfferRecordingFallback] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const autoSearchQueryRef = useRef<string | null>(null);
  const filtersRef = useRef<Record<string, string | number>>(initialFilters ?? {});
  filtersRef.current = initialFilters ?? {};

  const languages = capability?.languages?.length
    ? capability.languages
    : [...new Set([voiceSearchLocale(), 'en-US', 'en-GB', 'fr-FR', 'ar-SA'])];
  // MediaRecorder alone only captures audio; it cannot produce a transcript
  // unless the server has STT configured. Do not advertise that dead-end as a
  // fallback.
  const recordingAvailable = mediaRecorderAvailable && capability?.serverTranscriptionAvailable === true;
  const captureAvailable = browserSupported || recordingAvailable;

  const fail = useCallback((code: VoiceErrorCode, message?: string) => {
    setPhase('idle');
    setInterim('');
    setError({ code, message: message ?? VOICE_ERROR_MESSAGES[code] });
  }, []);

  const stopCapture = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setInterim('');
    setPhase((current) => (current === 'done' || current === 'searching' ? current : 'idle'));
  }, []);

  useEffect(() => () => {
    abortRef.current?.abort();
    searchAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (active) return;
    abortRef.current?.abort();
    abortRef.current = null;
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    requestIdRef.current += 1;
    setInterim('');
    setPhase((current) => current === 'done' ? current : 'idle');
  }, [active]);

  useEffect(() => {
    setTranscript(initialQuery.trim().slice(0, 500));
    setTranscriptVisible(Boolean(initialQuery.trim()));
    setProvider(null);
    setResults(null);
    setSearched(false);
    setError(null);
  }, [initialQuery]);

  useEffect(() => {
    const configured = capability?.languages ?? [];
    if (!configured.length) return;
    setLanguage((current) => configured.includes(current) ? current : voiceSearchLocale(configured[0]));
  }, [capability?.languages]);

  useEffect(() => {
    const text = initialQuery.trim().slice(0, 500);
    if (!active || !autoSearchInitial || !text || autoSearchQueryRef.current === text) return;
    autoSearchQueryRef.current = text;
    setTranscript(text);
    setTranscriptVisible(true);
    setProvider('web-speech');
    void sendToServer({ webSpeechText: text, language });
  // `language` is intentionally read once per recognized query; changing the
  // selector later must not submit that same transcript a second time.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, autoSearchInitial, initialQuery]);

  async function sendToServer(payload: Record<string, unknown>, stage: 'transcribing' | 'searching' = 'searching') {
    // A request is started only after a non-empty transcript is available (or
    // after the recording fallback has explicitly begun transcription).
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    const requestId = ++requestIdRef.current;
    searchAbortRef.current = controller;
    setPhase(stage);
    setError(null);
    setResults(null);
    setSearched(false);
    try {
      const response = await api.post('/search/voice', { ...filtersRef.current, ...payload }, { signal: controller.signal });
      if (controller.signal.aborted || requestId !== requestIdRef.current) return;
      const data = (response.data?.data ?? null) as VoiceSearchPayload | null;
      const text = data?.transcript?.text?.trim() ?? '';
      if (!data || !text) {
        fail('no-speech', 'WMPC did not receive a usable transcript. Tap the microphone and try again.');
        return;
      }
      setTranscript(text);
      setTranscriptVisible(true);
      setProvider(data.transcript.provider ?? 'server');
      if (data.transcriptionOnly) {
        // Transcription is not a user confirmation step: once WMPC has a
        // usable transcript, search it automatically through the same API.
        if (searchAbortRef.current === controller) searchAbortRef.current = null;
        await sendToServer({ webSpeechText: text, language: data.transcript.language ?? language });
        return;
      }
      if (!data.results) {
        fail('unknown', 'WMPC returned a transcript without search results. Review the transcript and try the search again.');
        return;
      }
      setResults(data.results);
      setSearched(true);
      setPhase('done');
    } catch (requestError) {
      if (controller.signal.aborted || requestId !== requestIdRef.current) return;
      const response = (requestError as { response?: { status?: number; data?: { code?: string; message?: string } } }).response;
      const code = mapVoiceServerError(response?.data?.code, response?.status);
      fail(code, response?.data?.message || VOICE_ERROR_MESSAGES[code]);
    } finally {
      if (searchAbortRef.current === controller) searchAbortRef.current = null;
    }
  }

  async function startRecording() {
    setOfferRecordingFallback(false);
    setError(null);
    setResults(null);
    setSearched(false);
    setTranscript('');
    setTranscriptVisible(false);
    setInterim('');
    setSeconds(0);
    if (!recordingAvailable) {
      fail('unsupported', capability?.reason ?? VOICE_ERROR_MESSAGES.unsupported);
      return;
    }

    abortRef.current?.abort();
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase('listening');
    try {
      const recording = await recordAudio({ signal: controller.signal, onProgress: setSeconds });
      if (controller.signal.aborted) return;
      setPhase('transcribing');
      const audioBase64 = await blobToBase64(recording.blob);
      if (controller.signal.aborted) return;
      abortRef.current = null;
      // The shared voice endpoint transcribes this recording and searches the
      // result in one request; the returned transcript remains editable below.
      await sendToServer({ audioBase64, audioMimeType: recording.mimeType, language }, 'transcribing');
    } catch (captureError) {
      if (controller.signal.aborted) { setPhase('idle'); return; }
      const code = ((captureError as { code?: VoiceErrorCode }).code ?? 'unknown') as VoiceErrorCode;
      if (code === 'aborted') { setPhase('idle'); return; }
      fail(code);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  async function start() {
    setOfferRecordingFallback(false);
    setError(null);
    setResults(null);
    setSearched(false);
    setTranscript('');
    setTranscriptVisible(false);
    setInterim('');
    setSeconds(0);
    searchAbortRef.current?.abort();

    if (browserSupported) {
      setPhase('listening');
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const result = await transcribeWithBrowser({ language, onInterim: setInterim, signal: controller.signal });
        if (abortRef.current === controller) abortRef.current = null;
        if (controller.signal.aborted) return;
        const text = result.text.trim();
        if (!text) {
          fail('no-speech');
          return;
        }
        setTranscript(text);
        setTranscriptVisible(true);
        setProvider(result.source);
        setInterim('');
        await sendToServer({ webSpeechText: text, language });
        return;
      } catch (captureError) {
        if (abortRef.current === controller) abortRef.current = null;
        if (controller.signal.aborted) { setPhase('idle'); return; }
        const code = ((captureError as { code?: VoiceErrorCode }).code ?? 'unknown') as VoiceErrorCode;
        if (recordingAvailable && (code === 'unsupported' || code === 'unknown' || code === 'network')) {
          setOfferRecordingFallback(true);
          fail(code, `${VOICE_ERROR_MESSAGES[code]} You can also record a clip for WMPC transcription.`);
          return;
        }
        fail(code);
        return;
      }
    }

    if (recordingAvailable) {
      await startRecording();
      return;
    }
    fail('unsupported', capability?.reason ?? VOICE_ERROR_MESSAGES.unsupported);
  }

  function cancelVoiceSearch() {
    abortRef.current?.abort();
    abortRef.current = null;
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    requestIdRef.current += 1;
    setInterim('');
    setPhase('idle');
    setError(null);
    setSearched(false);
    setResults(null);
  }

  async function searchTranscript() {
    if (busy) return;
    const text = transcript.trim();
    if (!text) {
      fail('no-speech', 'There is no transcript to search yet. Tap the microphone and speak your query.');
      return;
    }
    await sendToServer({ webSpeechText: text, language });
  }

  const listening = phase === 'listening';
  const busy = phase === 'transcribing' || phase === 'searching';
  const total = (results?.meta.total ?? 0);
  const items = results ? [...results.products, ...results.services] : [];

  return (
    <div className="space-y-4">
      <ModeStatusBanner capability={capability} />

      {!captureAvailable && (
        <ModeError
          message={capability?.reason ?? VOICE_ERROR_MESSAGES.unsupported}
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={listening ? stopCapture : busy ? cancelVoiceSearch : start}
          disabled={!captureAvailable}
          aria-pressed={listening}
          className={listening || busy ? dangerButton : primaryButton}
        >
          {listening ? '■ Stop listening' : busy ? 'Cancel voice search' : '🎤 Start voice search'}
        </button>

        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          Language
          <select value={language} onChange={(event) => setLanguage(event.target.value)} disabled={busy || listening} className="min-h-10 rounded-md border border-slate-300 bg-white px-2 text-xs disabled:opacity-60">
            {languages.map((code) => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>

        <span className="text-[11px] text-slate-500">
          {browserSupported
            ? (recordingAvailable ? 'Transcribed in your browser; WMPC recording is available as a fallback.' : 'Transcribed in your browser (Web Speech API).')
            : recordingAvailable
              ? 'Recorded here and transcribed by the configured WMPC speech provider.'
              : 'No microphone transcription engine is available in this browser.'}
        </span>
        <span className="text-[11px] text-slate-500">Recognized words are searched automatically. Edit the transcript and search again to correct it.</span>
      </div>

      {listening && (
        <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm font-semibold text-rose-700">
          <span aria-hidden="true" className="inline-block h-3 w-3 animate-pulse rounded-full bg-rose-600" />
          Listening…{seconds > 0 ? ` ${seconds}s` : ''} {interim && <span className="font-normal text-slate-600">“{interim}”</span>}
        </p>
      )}
      {phase === 'transcribing' && <BusyRow label="Sending your recording to WMPC for transcription…" />}
      {phase === 'searching' && <BusyRow label="Searching the WMPC catalogue…" />}

      {error && (
        <div className="space-y-2">
          <ModeError
            message={error.message}
            onRetry={transcript.trim() ? searchTranscript : browserSupported ? start : recordingAvailable ? startRecording : undefined}
            retryLabel={transcript.trim() ? 'Retry search' : browserSupported ? 'Try speech recognition again' : 'Record again'}
          />
          {offerRecordingFallback && recordingAvailable && (
            <button type="button" onClick={startRecording} className={secondaryButton}>
              Record audio instead
            </button>
          )}
        </div>
      )}

      {(transcriptVisible || phase === 'done') && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <label className="block text-xs font-bold text-slate-800" htmlFor="voice-transcript">
            Transcript — edit it and search again
          </label>
          <textarea
            id="voice-transcript"
            value={transcript}
            onChange={(event) => {
              setTranscript(event.target.value);
              setError(null);
              if (results || searched) {
                setResults(null);
                setSearched(false);
                setPhase('idle');
              }
            }}
            rows={2}
            maxLength={500}
            disabled={busy}
            className={fieldClass + ' disabled:bg-slate-50 disabled:text-slate-500'}
            placeholder="What WMPC heard…"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={searchTranscript} disabled={busy || !transcript.trim()} className={primaryButton}>
              Search “{transcript.trim() || '…'}”
            </button>
            <button type="button" onClick={start} disabled={busy || !captureAvailable} className={secondaryButton}>Re-record</button>
            {provider && <span className="text-[11px] text-slate-500">Transcript source: {provider}</span>}
          </div>
        </div>
      )}

      {searched && phase === 'done' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-slate-900">
              {total} published {total === 1 ? 'result' : 'results'} for “{transcript.trim()}”
            </p>
            <button type="button" onClick={() => onOpenResults(transcript.trim())} className={secondaryButton}>
              Refine with filters →
            </button>
          </div>
          {items.length === 0 ? (
            <p role="status" className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">
              Nothing published matches “{transcript.trim()}”. Try a shorter phrase, or refine the transcript above and search again.
            </p>
          ) : (
            <ResultGrid label="Voice search results">
              {items.map((product, index) => (
                <SearchResultCard
                  key={`voice-${product.id}-${index}`}
                  product={product}
                  service={isServiceListing(product)}
                  position={index + 1}
                />
              ))}
            </ResultGrid>
          )}
        </div>
      )}

      <div className="space-y-1">
        <PrivacyNote text={capability?.privacy ?? 'Your recording is transcribed and discarded. WMPC keeps the transcript text for search analytics, never the audio.'} />
        <UploadHint capability={capability} />
      </div>
    </div>
  );
}
