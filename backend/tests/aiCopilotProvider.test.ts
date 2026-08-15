import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  buildSystemPrompt,
  buildUserPrompt,
  extractReplyText,
  createOpenAiCompatibleProvider,
  CopilotProviderError,
  type CopilotLlmConfig,
} from '../src/services/aiCopilotProvider.service.js';
import {
  setCopilotProvider,
  generateCopilotReply,
  detectIntent,
} from '../src/services/aiCopilot.service.js';

const config: CopilotLlmConfig = {
  apiKey: 'test-key',
  baseUrl: 'https://llm.example.com/v1',
  model: 'test-model',
  timeoutMs: 500,
  maxTokens: 128,
};

const prompt = {
  contextType: 'shopping_assistant',
  message: 'I want to return a broken blender',
  intent: { intent: 'return_request', confidence: 85 },
  tools: ['order', 'return', 'refund'],
};

/** Minimal OpenAI-compatible success body. */
function okBody(content: string) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content } }] }),
  } as unknown as Response;
}

describe('AI Copilot — live LLM provider', () => {
  afterEach(() => setCopilotProvider(null));

  describe('prompt construction', () => {
    it('names the context and forbids claiming actions or inventing specifics', () => {
      const sys = buildSystemPrompt('fraud_summary');
      expect(sys).toContain('fraud_summary');
      // These constraints are the safety contract for a copilot sitting next
      // to money and fraud data, so they are pinned rather than assumed.
      expect(sys).toMatch(/cannot place orders, move money, issue refunds/i);
      expect(sys).toMatch(/[Nn]ever state or imply that you have performed an action/);
      expect(sys).toMatch(/[Nn]ever invent order numbers, prices/);
    });

    it('carries the message, detected intent and tools into the user turn', () => {
      const user = buildUserPrompt(prompt);
      expect(user).toContain('I want to return a broken blender');
      expect(user).toContain('return_request');
      expect(user).toContain('85%');
      expect(user).toContain('order, return, refund');
    });

    it('renders an empty tool list without producing a dangling separator', () => {
      expect(buildUserPrompt({ ...prompt, tools: [] })).toContain('Tools relevant to this intent: none.');
    });
  });

  describe('response parsing', () => {
    it('extracts and trims the assistant message', () => {
      expect(extractReplyText({ choices: [{ message: { content: '  hello  ' } }] })).toBe('hello');
    });

    it.each([
      ['no choices', { choices: [] }],
      ['missing choices', {}],
      ['null body', null],
      ['non-string content', { choices: [{ message: { content: 42 } }] }],
    ])('returns empty string for %s rather than throwing', (_label, body) => {
      expect(extractReplyText(body)).toBe('');
    });
  });

  describe('request shape', () => {
    it('posts to the chat-completions endpoint with auth, model and caps', async () => {
      const fetchMock = vi.fn().mockResolvedValue(okBody('A real answer.'));
      const provider = createOpenAiCompatibleProvider(config, fetchMock as unknown as typeof fetch);

      await expect(provider(prompt)).resolves.toBe('A real answer.');

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://llm.example.com/v1/chat/completions');
      expect(init.method).toBe('POST');
      expect(init.headers.Authorization).toBe('Bearer test-key');

      const body = JSON.parse(init.body);
      expect(body.model).toBe('test-model');
      expect(body.max_tokens).toBe(128);
      expect(body.messages).toHaveLength(2);
      expect(body.messages[0].role).toBe('system');
      expect(body.messages[1].role).toBe('user');
    });

    it('does not double the slash when the base URL has a trailing one', async () => {
      const fetchMock = vi.fn().mockResolvedValue(okBody('ok'));
      const provider = createOpenAiCompatibleProvider(
        { ...config, baseUrl: 'https://llm.example.com/v1/' },
        fetchMock as unknown as typeof fetch,
      );
      await provider(prompt);
      expect(fetchMock.mock.calls[0][0]).toBe('https://llm.example.com/v1/chat/completions');
    });
  });

  describe('failure handling', () => {
    it('throws on a non-2xx response, carrying the status', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 429 } as Response);
      const provider = createOpenAiCompatibleProvider(config, fetchMock as unknown as typeof fetch);
      await expect(provider(prompt)).rejects.toThrow(CopilotProviderError);
      await expect(provider(prompt)).rejects.toMatchObject({ status: 429 });
    });

    it('throws when the model returns an empty completion', async () => {
      const fetchMock = vi.fn().mockResolvedValue(okBody('   '));
      const provider = createOpenAiCompatibleProvider(config, fetchMock as unknown as typeof fetch);
      await expect(provider(prompt)).rejects.toThrow(/empty completion/);
    });

    it('aborts a hung provider instead of hanging the request', async () => {
      // A hung vendor must not pin the socket open; the provider signals abort.
      const fetchMock = vi.fn((_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        }));
      const provider = createOpenAiCompatibleProvider(
        { ...config, timeoutMs: 20 },
        fetchMock as unknown as typeof fetch,
      );
      await expect(provider(prompt)).rejects.toThrow(/abort/i);
    });
  });

  describe('integration with generateCopilotReply', () => {
    it('marks a live model reply as generated', async () => {
      const fetchMock = vi.fn().mockResolvedValue(okBody('Start a return from your orders page.'));
      setCopilotProvider(createOpenAiCompatibleProvider(config, fetchMock as unknown as typeof fetch));

      const reply = await generateCopilotReply(prompt);
      expect(reply.generated).toBe(true);
      expect(reply.provider).toBe('configured');
      expect(reply.text).toBe('Start a return from your orders page.');
    });

    it('falls back to the labelled deterministic reply when the provider fails', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 } as Response);
      setCopilotProvider(createOpenAiCompatibleProvider(config, fetchMock as unknown as typeof fetch));

      const reply = await generateCopilotReply(prompt);
      // The conversation survives, and the user is told it is not model output.
      expect(reply.generated).toBe(false);
      expect(reply.provider).toBe('deterministic');
      expect(reply.text).toContain('not an AI language model');
    });

    it('never claims AI generation when no provider is wired', async () => {
      setCopilotProvider(null);
      const reply = await generateCopilotReply({
        ...prompt,
        intent: detectIntent('I need a refund'),
      });
      expect(reply.generated).toBe(false);
      expect(reply.text).toContain('no AI model is currently configured');
    });
  });
});
