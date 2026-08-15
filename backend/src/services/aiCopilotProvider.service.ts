import { env } from '../config/env.js';
import { setCopilotProvider, type CopilotProvider } from './aiCopilot.service.js';

// ============================================================
// AI Commerce Copilot — live LLM provider (Step 137 / 149)
//
// `aiCopilot.service.ts` exposes `setCopilotProvider()` as a seam but nothing
// in production ever called it, so the copilot could only ever emit its
// deterministic rule-based reply. This module is the missing wiring: it builds
// a real OpenAI-compatible chat-completions provider and installs it at boot
// when credentials are present.
//
// Design rules carried from the rest of the platform:
//   * Absence of credentials is NOT an error. Without a key we install nothing
//     and the copilot keeps serving its honestly-labelled deterministic reply.
//     We never fabricate a "model" answer from rules and call it AI.
//   * Provider failure must never break a conversation. Errors propagate to
//     `generateCopilotReply`, which already catches and falls back.
//   * Every reply is bounded: explicit timeout + token cap, so a hung vendor
//     cannot pin a request thread open indefinitely.
// ============================================================

/** Shape of the prompt handed to us by `generateCopilotReply`. */
type CopilotPrompt = Parameters<CopilotProvider>[0];

export class CopilotProviderError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'CopilotProviderError';
  }
}

/**
 * Role-appropriate system prompt.
 *
 * The copilot serves three audiences with very different blast radii, and the
 * admin/vendor surfaces sit next to money and fraud data. The prompt therefore
 * states the assistant's limits explicitly rather than trusting the model to
 * infer them: it must not claim to have taken an action, and it must not
 * invent order, price or policy specifics it was not given.
 */
export function buildSystemPrompt(contextType: string): string {
  return [
    'You are the WMPC marketplace assistant.',
    `You are answering in the "${contextType}" context.`,
    'Be concise and specific; prefer concrete next steps over general advice.',
    'You can only advise. You cannot place orders, move money, issue refunds, or change any record.',
    'Never state or imply that you have performed an action.',
    'Never invent order numbers, prices, stock levels, policies or dates. If a specific detail was not provided to you, say what the user should check and where.',
  ].join(' ');
}

/** Render the structured prompt into the user turn. */
export function buildUserPrompt(prompt: CopilotPrompt): string {
  return [
    `User message: ${prompt.message}`,
    `Detected intent: ${prompt.intent.intent} (${prompt.intent.confidence}% confidence).`,
    `Tools relevant to this intent: ${prompt.tools.join(', ') || 'none'}.`,
  ].join('\n');
}

/** Pull the assistant text out of an OpenAI-compatible response body. */
export function extractReplyText(body: unknown): string {
  const choices = (body as { choices?: unknown })?.choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const content = (choices[0] as { message?: { content?: unknown } })?.message?.content;
  return typeof content === 'string' ? content.trim() : '';
}

export interface CopilotLlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
  maxTokens: number;
}

/**
 * Build a provider function against an OpenAI-compatible endpoint.
 *
 * Exported separately from the boot wiring so it can be tested against a fake
 * `fetch` without touching global state or requiring a real key.
 */
export function createOpenAiCompatibleProvider(
  config: CopilotLlmConfig,
  fetchImpl: typeof fetch = fetch,
): CopilotProvider {
  const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;

  return async (prompt) => {
    // AbortController rather than Promise.race: race leaves the socket open,
    // which is how a slow provider quietly exhausts the connection pool.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: config.maxTokens,
          temperature: 0.3,
          messages: [
            { role: 'system', content: buildSystemPrompt(prompt.contextType) },
            { role: 'user', content: buildUserPrompt(prompt) },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new CopilotProviderError(
          `copilot LLM responded ${response.status}`,
          response.status,
        );
      }

      const text = extractReplyText(await response.json());
      if (!text) throw new CopilotProviderError('copilot LLM returned an empty completion');
      return text;
    } finally {
      clearTimeout(timer);
    }
  };
}

/** Resolve provider config from the environment, or null when unconfigured. */
export function resolveCopilotLlmConfig(): CopilotLlmConfig | null {
  const apiKey = env.COPILOT_LLM_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: env.COPILOT_LLM_BASE_URL,
    model: env.COPILOT_LLM_MODEL,
    timeoutMs: env.COPILOT_LLM_TIMEOUT_MS,
    maxTokens: env.COPILOT_LLM_MAX_TOKENS,
  };
}

/**
 * Install the live provider at boot if credentials exist.
 * Returns true when a real model was wired, false when the copilot stays
 * deterministic. Safe and idempotent to call more than once.
 */
export function initCopilotProvider(fetchImpl: typeof fetch = fetch): boolean {
  const config = resolveCopilotLlmConfig();
  if (!config) {
    console.log('[copilot] no COPILOT_LLM_API_KEY — serving deterministic rule-based replies');
    setCopilotProvider(null);
    return false;
  }
  setCopilotProvider(createOpenAiCompatibleProvider(config, fetchImpl));
  console.log(`[copilot] live LLM provider wired (model=${config.model})`);
  return true;
}
