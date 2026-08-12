import { withTenantId } from '../config/database.js';
import { env } from '../config/env.js';
import { createError } from '../middleware/errorHandler.js';

// ---- Step 25 — AI voice search (speech-to-text) ----
// Server-side STT provider abstraction. The frontend primarily uses the
// Web Speech API (free, no round-trip); when a paid provider key is set
// (AI_STT_API_KEY + AI_STT_API_URL) this endpoint transcribes uploaded
// audio and returns search text. Either path feeds the same search API.

export interface TranscribeResult {
  text: string;
  provider: 'server' | 'web-speech';
  language?: string;
}

export async function transcribeAudio(input: {
  audioBase64?: string;
  language?: string;
  webSpeechText?: string; // sent by the client when using the browser engine
}): Promise<TranscribeResult> {
  // Intentionally NOT wrapped in withTenantContext: no Prisma — STT only.
  // The controller then calls searchProducts (module 14 platform wrap).
  // Path 1: browser already transcribed via Web Speech API
  if (input.webSpeechText?.trim()) {
    return { text: input.webSpeechText.trim(), provider: 'web-speech', language: input.language };
  }

  // Path 2: server-side provider (e.g. OpenAI Whisper-compatible endpoint)
  if (input.audioBase64 && env.AI_STT_API_URL && env.AI_STT_API_KEY) {
    const audioBuffer = Buffer.from(input.audioBase64, 'base64');
    const form = new FormData();
    form.append('file', new Blob([audioBuffer]), 'voice.webm');
    form.append('model', 'whisper-1');
    form.append('language', input.language ?? 'en');

    const res = await fetch(env.AI_STT_API_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.AI_STT_API_KEY}` },
      body: form,
    });
    if (!res.ok) throw createError(502, 'STT_ERROR', 'Speech-to-text provider failed');
    const json = await res.json() as any;
    const text = (json.text ?? json.data?.text ?? '').trim();
    if (!text) throw createError(400, 'NO_SPEECH', 'No speech detected in the audio');
    return { text, provider: 'server', language: input.language };
  }

  // Path 3: no provider — tell the client to use the Web Speech API
  throw createError(503, 'STT_UNAVAILABLE', 'No speech-to-text provider configured. Use the browser Web Speech API instead.', undefined);
}
