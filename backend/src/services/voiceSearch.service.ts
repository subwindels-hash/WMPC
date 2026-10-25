import { env } from '../config/env.js';
import { createError } from '../middleware/errorHandler.js';

// ---- Step 25 — AI voice search (speech-to-text) ----
// Unified search mode 2. Server-side STT provider abstraction.
//
// The client ALWAYS tries the browser engine first (Web Speech API on web,
// SpeechRecognizer/SFSpeechRecognizer in the mobile app): it is free, on-device
// and needs no round trip, and the shopper can read and edit the transcript
// before it becomes a search. This module is the FALLBACK for browsers without
// speech recognition: it transcribes a recorded clip and returns text.
//
// Either path feeds the SAME search pipeline (searchUnified), so voice results
// obey exactly the visibility, tenant and status rules as typed search.
//
// Privacy: audio is transcribed in memory and discarded. WMPC never stores a
// voice recording; only the resulting query text is persisted (search history /
// analytics), exactly like a typed query.

export interface TranscribeResult {
  text: string;
  provider: 'server' | 'web-speech';
  language?: string;
}

/** Engines the platform can actually offer right now (shown in the UI). */
export function voiceEngines(): Array<{ id: string; available: boolean; detail: string }> {
  return [
    {
      id: 'browser',
      available: true,
      detail: 'On-device speech recognition (Web Speech API / native recognizer). The transcript is shown for review before searching.',
    },
    {
      id: 'server',
      available: Boolean(env.AI_STT_API_URL && env.AI_STT_API_KEY),
      detail: env.AI_STT_API_URL && env.AI_STT_API_KEY
        ? 'Recorded audio is transcribed by the configured WMPC speech-to-text provider.'
        : 'Not configured — set AI_STT_API_URL and AI_STT_API_KEY to transcribe recorded audio server-side.',
    },
  ];
}

export async function transcribeAudio(input: {
  audioBase64?: string;
  audioMimeType?: string;
  audioFilename?: string;
  language?: string;
  webSpeechText?: string; // sent by the client when using the browser engine
}): Promise<TranscribeResult> {
  // Intentionally NOT wrapped in withTenantContext: no Prisma — STT only.
  // The controller then calls searchUnified (module 14 platform wrap).
  // Path 1: browser already transcribed via Web Speech API
  if (input.webSpeechText?.trim()) {
    return { text: input.webSpeechText.trim(), provider: 'web-speech', language: input.language };
  }

  // Path 2: server-side provider (e.g. an OpenAI Whisper-compatible endpoint)
  if (input.audioBase64 && env.AI_STT_API_URL && env.AI_STT_API_KEY) {
    const audioBuffer = Buffer.from(input.audioBase64, 'base64');
    if (!audioBuffer.length) throw createError(400, 'EMPTY_AUDIO', 'No audio was received. Record your search and try again.');
    const filename = input.audioFilename ?? 'voice.webm';
    const form = new FormData();
    form.append('file', new Blob([audioBuffer], { type: input.audioMimeType ?? 'audio/webm' }), filename);
    form.append('model', 'whisper-1');
    form.append('language', (input.language ?? 'en').slice(0, 10));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    let res: Response;
    try {
      res = await fetch(env.AI_STT_API_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.AI_STT_API_KEY}` },
        body: form,
        signal: controller.signal,
      });
    } catch {
      throw createError(502, 'STT_UNREACHABLE', 'The speech-to-text provider did not respond. Your recording was not transcribed — type your search or try again.', undefined);
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw createError(502, 'STT_ERROR', 'Speech-to-text provider failed. Nothing was searched — type your query or try again.');
    const json = await res.json() as { text?: string; data?: { text?: string } };
    const text = (json.text ?? json.data?.text ?? '').trim();
    if (!text) throw createError(422, 'NO_SPEECH', 'No speech was detected in that recording. Tap the microphone and speak your search.');
    return { text, provider: 'server', language: input.language };
  }

  // Path 3: no provider — tell the client (truthfully) which engine to use.
  throw createError(503, 'STT_UNAVAILABLE', 'No server-side speech-to-text provider is configured. Use the browser speech recognition engine, or type your search.', {
    engines: voiceEngines(),
  });
}
