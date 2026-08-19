import { env } from '../config/env.js';

/** Replaceable, platform-owned inference contract. Agent code never depends on a vendor SDK. */
export interface AiInferenceRequest {
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  context?: Record<string, unknown>;
}

export interface AiInferenceResult {
  text: string;
  provider: 'LOCAL';
  model: string;
}

export interface AiInferenceProvider {
  readonly kind: 'LOCAL';
  readonly model: string;
  generate(request: AiInferenceRequest): Promise<AiInferenceResult>;
  health(): Promise<{ available: boolean; provider: string; model: string; error?: string }>;
}

export class AiRuntimeUnavailableError extends Error {
  readonly code = 'AI_RUNTIME_UNAVAILABLE';
  constructor(message: string, readonly causeMessage?: string) {
    super(message);
    this.name = 'AiRuntimeUnavailableError';
  }
}

export interface NativeInferenceConfig {
  provider: 'LOCAL';
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

function textFromResponse(body: unknown): string {
  const content = (body as { message?: { content?: unknown } })?.message?.content;
  return typeof content === 'string' ? content.trim() : '';
}

/** WMPC uses its private Ollama runtime. No external/provider-compatible transport is implemented. */
export function createNativeInferenceProvider(config: NativeInferenceConfig, fetchImpl: typeof fetch = fetch): AiInferenceProvider {
  const base = config.baseUrl.replace(/\/+$/, '');
  const completionUrl = `${base}/api/chat`;
  const healthUrl = `${base}/api/tags`;

  async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try { return await fetchImpl(url, { ...init, signal: controller.signal }); }
    catch (error) {
      throw new AiRuntimeUnavailableError(`WMPC ${config.provider} AI runtime is unavailable`, (error as Error).message);
    } finally { clearTimeout(timer); }
  }

  return {
    kind: config.provider,
    model: config.model,
    async generate(request) {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const messages = [{ role: 'system', content: request.system }, ...request.messages];
      const body = { model: config.model, stream: false, messages, options: { temperature: 0.2, num_predict: env.WMPC_AI_MAX_TOKENS } };
      const response = await fetchWithTimeout(completionUrl, { method: 'POST', headers, body: JSON.stringify(body) });
      if (!response.ok) throw new AiRuntimeUnavailableError(`WMPC ${config.provider} AI runtime responded ${response.status}`);
      const text = textFromResponse(await response.json());
      if (!text) throw new AiRuntimeUnavailableError(`WMPC ${config.provider} model returned an empty response`);
      return { text, provider: config.provider, model: config.model };
    },
    async health() {
      try {
        const headers: Record<string, string> = {};
        const response = await fetchWithTimeout(healthUrl, { method: 'GET', headers });
        return { available: response.ok, provider: config.provider, model: config.model, ...(!response.ok && { error: `HTTP ${response.status}` }) };
      } catch (error) {
        return { available: false, provider: config.provider, model: config.model, error: (error as Error).message };
      }
    },
  };
}

let provider: AiInferenceProvider | null = null;

export function nativeInferenceConfig(): NativeInferenceConfig {
  return {
    provider: env.WMPC_AI_PROVIDER,
    baseUrl: env.WMPC_AI_BASE_URL,
    model: env.WMPC_AI_MODEL,
    timeoutMs: env.WMPC_AI_TIMEOUT_MS,
  };
}

export function initAiInference(fetchImpl: typeof fetch = fetch): AiInferenceProvider {
  provider = createNativeInferenceProvider(nativeInferenceConfig(), fetchImpl);
  console.log(`[wmpc-ai] native runtime configured (${provider.kind}, model=${provider.model}); external API key not required`);
  return provider;
}

export function setAiInferenceProvider(next: AiInferenceProvider | null): AiInferenceProvider | null {
  const previous = provider;
  provider = next;
  return previous;
}

export function getAiInferenceProvider(): AiInferenceProvider {
  return provider ?? initAiInference();
}
