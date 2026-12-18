import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Unified search — capability discovery contract.
 *
 * `GET /search/capabilities` is what stops the UI from advertising a mode the
 * platform cannot serve. These tests pin the honesty rules:
 *  • all five modes are always DESCRIBED (so the UI can explain a limitation);
 *  • a mode that needs operator configuration says so, with the exact keys;
 *  • an empty visual index is reported as empty, never as "working";
 *  • no secret (key, token, DSN) is ever present in the payload.
 */
const { healthMock, visionStatusMock, backendHealthMock, withTenantContextMock } = vi.hoisted(() => ({
  healthMock: vi.fn(),
  visionStatusMock: vi.fn(),
  backendHealthMock: vi.fn(),
  withTenantContextMock: vi.fn(),
}));

const providerMock = { kind: 'LOCAL', model: 'qwen2.5:7b-instruct', health: healthMock };

vi.mock('../src/services/aiInference.service.js', () => ({
  getAiInferenceProvider: () => providerMock,
  visionModelStatus: visionStatusMock,
}));
vi.mock('../src/services/searchBackends/router.js', () => ({ searchBackendHealth: backendHealthMock }));
vi.mock('../src/config/database.js', () => ({ withTenantContext: withTenantContextMock }));

import { searchCapabilities, serverSttConfigured, voiceLanguages } from '../src/services/searchCapabilities.service.js';
import { ocrEnabled } from '../src/services/searchOcr.service.js';

function flatten(value: unknown): string {
  return JSON.stringify(value);
}

describe('search capabilities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    backendHealthMock.mockResolvedValue({ provider: 'postgres', ok: true });
    healthMock.mockResolvedValue({ available: true, provider: 'LOCAL', model: 'qwen2.5:7b-instruct' });
    visionStatusMock.mockResolvedValue({ available: false, model: null, detail: 'No local vision model is configured.' });
    withTenantContextMock.mockImplementation(async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        productVisualIndex: { count: async () => 12 },
        product: { count: async () => 40 },
      }),
    );
  });

  it('describes all five unified search modes', async () => {
    const capabilities = await searchCapabilities();
    expect(capabilities.modes.map((mode) => mode.id)).toEqual(['text', 'voice', 'image', 'barcode', 'ai']);
    const image = capabilities.modes.find((mode) => mode.id === 'image');
    const barcode = capabilities.modes.find((mode) => mode.id === 'barcode');
    expect(barcode?.maxUploadBytes).toBe(image?.maxUploadBytes);
    for (const mode of capabilities.modes) {
      expect(mode.label.length).toBeGreaterThan(2);
      expect(mode.engine.length).toBeGreaterThan(2);
      expect(mode.status.length).toBeGreaterThan(2);
      expect(mode.privacy.length).toBeGreaterThan(2);
      expect(typeof mode.available).toBe('boolean');
    }
  });

  it('reports the visual index coverage and warns when nothing is indexed', async () => {
    const populated = await searchCapabilities();
    expect(populated.index.visual).toEqual({ indexedProducts: 12, activeProducts: 40, coverage: 0.3 });
    expect(populated.modes.find((mode) => mode.id === 'image')?.status).toMatch(/12 published product images/);
    const imageCapability = populated.modes.find((mode) => mode.id === 'image');
    expect(imageCapability?.accepts).toContain('image/avif');
    expect(imageCapability?.accepts).toContain('image/bmp');
    expect(imageCapability?.accepts).not.toContain('image/heic');
    expect(imageCapability?.ocrAvailable).toBe(false);
    expect(imageCapability?.contentRecognitionAvailable).toBe(false);
    expect(imageCapability?.status).toMatch(/visual patterns only/i);
    expect(imageCapability?.configuration).toMatch(/WMPC_AI_VISION_MODEL/);
    expect(imageCapability?.privacy).toMatch(/private local vision model/i);

    withTenantContextMock.mockImplementation(async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        productVisualIndex: { count: async () => 0 },
        product: { count: async () => 40 },
      }),
    );
    const empty = await searchCapabilities();
    const image = empty.modes.find((mode) => mode.id === 'image');
    expect(image?.status).toMatch(/no product images are indexed yet/i);
    expect(image?.reason).toMatch(/visual index is empty/i);
    expect(image?.configuration).toMatch(/image\/reindex/);
  });

  it('advertises semantic image recognition only when the private vision model is ready', async () => {
    visionStatusMock.mockResolvedValue({ available: true, model: 'qwen2.5vl:3b', detail: 'ready' });

    const capabilities = await searchCapabilities();
    const image = capabilities.modes.find((mode) => mode.id === 'image');

    expect(image?.contentRecognitionAvailable).toBe(true);
    expect(image?.engine).toContain('qwen2.5vl:3b');
    expect(image?.status).toMatch(/content recognition is enabled/i);
    expect(image?.configuration).toContain('SEARCH_OCR_API_URL');
    expect(image?.configuration).not.toContain('WMPC_AI_VISION_MODEL');
  });

  it('tells the truth about server-side speech-to-text', async () => {
    expect(serverSttConfigured()).toBe(false); // no AI_STT_* in the test env
    const capabilities = await searchCapabilities();
    const voice = capabilities.modes.find((mode) => mode.id === 'voice');
    expect(voice?.reason).toMatch(/no server-side speech-to-text provider/i);
    expect(voice?.serverTranscriptionAvailable).toBe(false);
    expect(voice?.configuration).toMatch(/AI_STT_API_URL/);
    expect(voice?.languages).toEqual(voiceLanguages());
    expect(voice?.languages?.length).toBeGreaterThan(0);
  });

  it('reports OCR as off unless an operator configured a provider', () => {
    expect(ocrEnabled()).toBe(false);
  });

  it('reports an offline AI runtime without claiming the assistant is dead', async () => {
    healthMock.mockResolvedValue({ available: false, provider: 'LOCAL', model: 'qwen2.5:7b-instruct', error: 'runtime unavailable' });
    const capabilities = await searchCapabilities();
    const ai = capabilities.modes.find((mode) => mode.id === 'ai');
    expect(capabilities.ai.runtimeAvailable).toBe(false);
    expect(capabilities.ai.grounded).toBe(true);
    expect(ai?.status).toMatch(/local AI runtime is offline/i);
    expect(ai?.configuration).toMatch(/localhost:11434/);
  });

  it('never leaks a secret, key or connection string', async () => {
    process.env.AI_STT_API_KEY = 'super-secret-stt-key';
    process.env.MEILISEARCH_API_KEY = 'super-secret-meili-key';
    const payload = flatten(await searchCapabilities());
    expect(payload).not.toMatch(/super-secret/);
    expect(payload).not.toMatch(/postgresql:\/\//);
    expect(payload).not.toMatch(/Bearer /);
    delete process.env.AI_STT_API_KEY;
    delete process.env.MEILISEARCH_API_KEY;
  });

  it('survives a coverage probe failure (capabilities must never 500)', async () => {
    withTenantContextMock.mockRejectedValue(new Error('database offline'));
    const capabilities = await searchCapabilities();
    expect(capabilities.index.visual).toEqual({ indexedProducts: 0, activeProducts: 0, coverage: 0 });
    expect(capabilities.modes).toHaveLength(5);
  });

  it('publishes the retention statements the UI shows shoppers', async () => {
    const capabilities = await searchCapabilities();
    expect(capabilities.retention.uploadedImages).toMatch(/not stored/i);
    expect(capabilities.retention.voiceAudio).toMatch(/not stored/i);
    expect(capabilities.retention.assistantHistoryDays).toBe(90);
    expect(capabilities.index.indexingDelaySeconds).toBeGreaterThan(0);
  });
});
