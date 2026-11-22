import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiRuntimeUnavailableError, createNativeInferenceProvider } from '../src/services/aiInference.service.js';

const config = { provider: 'LOCAL' as const, baseUrl: 'http://ollama:11434/', model: 'qwen-test', timeoutMs: 500 };
const response = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
const request = { system: 'Use verified records only.', messages: [{ role: 'user' as const, content: 'hello' }] };

afterEach(() => vi.useRealTimers());

describe('native inference readiness', () => {
  it.each([
    [{ models: [{ name: 'qwen-test:latest' }] }, true],
    [{ models: [{ model: 'qwen-test' }] }, true],
    [{ models: [{ name: 'qwen-test:7b' }] }, false],
    [{ models: [{ name: 'another-model' }] }, false],
    [{ models: [] }, false],
    [{ models: [null, {}, { name: 7 }] }, false],
  ])('checks the selected model, not just daemon availability: %j', async (inventory, available) => {
    const fetchMock = vi.fn().mockResolvedValue(response(inventory));
    const provider = createNativeInferenceProvider(config, fetchMock);
    expect(await provider.health()).toMatchObject({ available, model: config.model, provider: 'LOCAL' });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('http://ollama:11434/api/tags', expect.objectContaining({ method: 'GET' }));
  });

  it('never substitutes a different explicit model tag', async () => {
    const provider = createNativeInferenceProvider({ ...config, model: 'qwen-test:7b' }, vi.fn().mockResolvedValue(response({ models: [{ name: 'qwen-test:latest' }] })));
    expect(await provider.health()).toMatchObject({ available: false, error: 'Configured AI model is not installed' });
  });

  it.each([{}, null, { models: 'not an inventory' }])('rejects malformed inventories: %j', async body => {
    const provider = createNativeInferenceProvider(config, vi.fn().mockResolvedValue(response(body)));
    expect(await provider.health()).toMatchObject({ available: false, error: expect.stringContaining('invalid model inventory') });
  });

  it('reports non-2xx responses without exposing response bodies', async () => {
    const provider = createNativeInferenceProvider(config, vi.fn().mockResolvedValue(new Response('private runtime details', { status: 503 })));
    expect(await provider.health()).toMatchObject({ available: false, error: expect.stringContaining('503') });
  });
});

describe('end-to-end inference deadlines', () => {
  it.each(['headers', 'body'])('aborts a stalled response at %s and makes no automatic replay', async phase => {
    vi.useFakeTimers();
    const pending = new Promise<never>(() => {});
    const fetchMock = vi.fn().mockImplementation(() => phase === 'headers' ? pending : Promise.resolve({ ok: true, json: () => pending }));
    const provider = createNativeInferenceProvider(config, fetchMock);
    const result = provider.generate(request);
    const assertion = expect(result).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(500);
    await assertion;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('caps readiness checks at three seconds even with a long generation timeout', async () => {
    vi.useFakeTimers();
    const provider = createNativeInferenceProvider({ ...config, timeoutMs: 30000 }, vi.fn().mockReturnValue(new Promise(() => {})));
    const health = provider.health();
    await vi.advanceTimersByTimeAsync(3000);
    expect(await health).toMatchObject({ available: false, error: expect.stringContaining('timed out') });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('normalizes invalid JSON as an unavailable runtime', async () => {
    const provider = createNativeInferenceProvider(config, vi.fn().mockResolvedValue(new Response('invalid json')));
    await expect(provider.generate(request)).rejects.toBeInstanceOf(AiRuntimeUnavailableError);
  });

  it('clears deadlines on successful generation', async () => {
    vi.useFakeTimers();
    const provider = createNativeInferenceProvider(config, vi.fn().mockResolvedValue(response({ message: { content: ' Verified answer ' } })));
    expect(await provider.generate(request)).toMatchObject({ text: 'Verified answer' });
    expect(vi.getTimerCount()).toBe(0);
  });
});


describe('bounded shopping interpretation inference', () => {
  it('honors a stricter operation deadline without waiting for the full runtime timeout', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_url: unknown, options?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const provider = createNativeInferenceProvider({ ...config, timeoutMs: 30000 }, fetchMock);
    const result = provider.generate({ ...request, timeoutMs: 2000 }).catch(error => error);
    await vi.advanceTimersByTimeAsync(2001);
    expect(await result).toBeInstanceOf(AiRuntimeUnavailableError);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });
});
