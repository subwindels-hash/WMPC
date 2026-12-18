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

export default function VoiceSearchMode({ capability, onOpenResults, initialQuery = '' }: {
  capability: SearchModeCapability | null;
  onOpenResults: (query: string) => void;
  initialQuery?: string;
}) {
  const browserSupported = useMemo(() => hasBrowserSpeechRecognition(), []);
  const mediaRecorderAvailable = useMemo(() => hasMediaRecorder(), []);
  const [phase, setPhase] = useState<Phase>('idle');
  const [transcript, setTranscript] = useState(() => initialQuery.trim().slice(0, 500));
  const [interim, setInterim] = useState('');
  const [provider, setProvider] = useState<string | null>(null);
  const [language, setLanguage] = useState(() => voiceSearchLocale());
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<{ code: VoiceErrorCode; message: string } | null>(null);
  const [results, setResults] = useState<UnifiedSearchPayload | null>(null);
  const [searched, setSearched] = useState(false);
  const [offerRecordingFallback, setOfferRecordingFallback] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const languages = capability?.languages?.length ? capability.languages : ['en-US', 'en-GB', 'fr-FR', 'ar-SA'];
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
    setPhase((current) => (current === 'done' || current === 'searching' ? current : 'idle'));
  }, []);

  useEffect(() => () => { abortRef.current?.abort(); }, []);

  useEffect(() => {
    setTranscript(initialQuery.trim().slice(0, 500));
    setProvider(null);
    setResults(null);
    setSearched(false);
    setError(null);
  }, [initialQuery]);

  async function sendToServer(payload: Record<string, unknown>) {
    setPhase('searching');
    setError(null);
    setResults(null);
    setSearched(false);
    try {
      const response = await api.post('/search/voice', payload);
      const data = (response.data?.data ?? null) as VoiceSearchPayload | null;
      const text = data?.transcript?.text?.trim() ?? '';
      if (!data || !text) {
        // The API never returns success without a transcript, but the UI must
        // not invent one either.
        fail('no-speech', 'WMPC did not receive a usable transcript. Record your search again.');
        return;
      }
      setTranscript(text);
      setProvider(data.transcript.provider ?? 'server');
      if (data.transcriptionOnly) {
        // Server-recorded audio is transcribed first. The shopper can review
        // and edit it before clicking Search, just like browser recognition.
        setResults(null);
        setSearched(false);
        setPhase('idle');
        return;
      }
      if (!data.results) {
        fail('unknown', 'WMPC returned a transcript without search results. Review it and try searching again.');
        return;
      }
      setResults(data.results);
      setSearched(true);
      setPhase('done');
    } catch (requestError) {
      const response = (requestError as { response?: { status?: number; data?: { code?: string; message?: string } } }).response;
      const code = mapVoiceServerError(response?.data?.code, response?.status);
      fail(code, response?.data?.message || VOICE_ERROR_MESSAGES[code]);
    }
  }

  async function startRecording() {
    setOfferRecordingFallback(false);
    setError(null);
    setResults(null);
    setSearched(false);
    setTranscript('');
    setInterim('');
    setSeconds(0);
    if (!recordingAvailable) {
      fail('unsupported', capability?.reason ?? VOICE_ERROR_MESSAGES.unsupported);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setPhase('listening');
    try {
      const recording = await recordAudio({ signal: controller.signal, onProgress: setSeconds });
      abortRef.current = null;
      setPhase('transcribing');
      const audioBase64 = await blobToBase64(recording.blob);
      await sendToServer({ audioBase64, audioMimeType: recording.mimeType, language, transcribeOnly: true });
    } catch (captureError) {
      abortRef.current = null;
      const code = ((captureError as { code?: VoiceErrorCode }).code ?? 'unknown') as VoiceErrorCode;
      if (code === 'aborted') { setPhase('idle'); return; }
      fail(code);
    }
  }

  async function start() {
    setOfferRecordingFallback(false);
    setError(null);
    setResults(null);
    setSearched(false);
    setTranscript('');
    setInterim('');
    setSeconds(0);

    if (browserSupported) {
      setPhase('listening');
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const result = await transcribeWithBrowser({ language, onInterim: setInterim, signal: controller.signal });
        abortRef.current = null;
        if (!result.text.trim()) {
          fail('no-speech');
          return;
        }
        setTranscript(result.text);
        setProvider(result.source);
        setPhase('idle');
        return;
      } catch (captureError) {
        abortRef.current = null;
        const code = ((captureError as { code?: VoiceErrorCode }).code ?? 'unknown') as VoiceErrorCode;
        if (code === 'aborted') { setPhase('idle'); return; }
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

  async function searchTranscript() {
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
          onClick={listening ? stopCapture : start}
          disabled={busy || !captureAvailable}
          aria-pressed={listening}
          className={listening ? dangerButton : primaryButton}
        >
          {listening ? '■ Stop listening' : '🎤 Start voice search'}
        </button>

        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          Language
          <select value={language} onChange={(event) => setLanguage(event.target.value)} className="min-h-10 rounded-md border border-slate-300 bg-white px-2 text-xs">
            {languages.map((code) => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>

        <span className="text-[11px] text-slate-500">
          {browserSupported
            ? (recordingAvailable ? 'Transcribed in your browser; WMPC recording is available as a fallback.' : 'Transcribed in your browser (Web Speech API).')
            : 'Recorded here and transcribed by the configured WMPC speech provider.'}
        </span>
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
            onRetry={browserSupported ? start : recordingAvailable ? startRecording : undefined}
            retryLabel={browserSupported ? 'Try speech recognition again' : 'Record again'}
          />
          {offerRecordingFallback && recordingAvailable && (
            <button type="button" onClick={startRecording} className={secondaryButton}>
              Record audio instead
            </button>
          )}
        </div>
      )}

      {(transcript || phase === 'done') && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <label className="block text-xs font-bold text-slate-800" htmlFor="voice-transcript">
            Transcript — check it, then search
          </label>
          <textarea
            id="voice-transcript"
            value={transcript}
            onChange={(event) => setTranscript(event.target.value)}
            rows={2}
            maxLength={500}
            className={fieldClass}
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
