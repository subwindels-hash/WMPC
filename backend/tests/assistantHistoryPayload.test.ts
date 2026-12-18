import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ turn: vi.fn(), answerBarcodeScan: vi.fn(), answerImageSearch: vi.fn() }));

vi.mock('../src/services/aiPlatformAssistant.service.js', () => ({
  publicAssistantTurn: mocks.turn,
  normalizeHistory: (history: unknown[] = []) => history,
}));
vi.mock('../src/services/assistantMultimodal.service.js', () => ({
  answerBarcodeScan: mocks.answerBarcodeScan, answerImageSearch: mocks.answerImageSearch, assistantModalities: vi.fn(), transcribeForAssistant: vi.fn(),
}));
vi.mock('../src/services/consentPrivacy.service.js', () => ({ listConsents: vi.fn(), upsertConsent: vi.fn() }));
vi.mock('../src/services/assistantPersonalization.js', () => ({ personalizationAllowed: vi.fn() }));
vi.mock('../src/services/aiAgent.service.js', () => ({ approveAction: vi.fn() }));

import * as controller from '../src/controllers/aiAssistant.controller.js';

/**
 * The public chat posts its own transcript back with every turn. An answer
 * longer than the per-entry limit used to reject that FOLLOW-UP with a 400,
 * which the panel renders as "the assistant is unavailable" — the long answer
 * itself was fine and the next question broke. History is context, so it is
 * accepted generously and only capped to keep a request from being a payload
 * dump.
 */
const call = async (body: unknown) => {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as any;
  let failure: unknown;
  await (controller.publicTurn as any)({ body } as any, res, (error?: unknown) => { failure = error; });
  return { res, failure };
};

const callMultimodal = async (body: unknown) => {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as any;
  let failure: unknown;
  await (controller.multimodalTurn as any)({ body } as any, res, (error?: unknown) => { failure = error; });
  return { res, failure };
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.turn.mockResolvedValue({ answer: 'ok', intent: 'knowledge' });
});

describe('the public assistant accepts the transcript the client sends back', () => {
  it('does not reject a follow-up because the previous answer was long', async () => {
    const { res, failure } = await call({
      message: 'How do I join?',
      history: [
        { role: 'user', text: 'Tell me about Creator Hub.' },
        { role: 'assistant', text: 'Creator hub — ' + 'published detail '.repeat(100) },
      ],
    });
    expect(failure).toBeUndefined();
    expect(mocks.turn).toHaveBeenCalledWith('How do I join?', expect.any(Array), undefined);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('still accepts plain-string history entries', async () => {
    const { failure } = await call({ message: 'What is Creator Hub?', history: ['Tell me about Creator Hub.'] });
    expect(failure).toBeUndefined();
  });

  it('still bounds the transcript so a turn cannot be a payload dump', async () => {
    const { failure } = await call({ message: 'Hi', history: [{ role: 'assistant', text: 'x'.repeat(5000) }] });
    // A zod failure is what the error handler turns into 400 VALIDATION_ERROR.
    expect(failure).toBeInstanceOf(Error);
    expect((failure as { issues?: unknown[] }).issues?.length).toBeGreaterThan(0);
  });

  it('still requires a message', async () => {
    const { failure } = await call({ message: '' });
    expect(failure).toBeInstanceOf(Error);
  });

  it('validates and sanitizes AI photo uploads before invoking image search', async () => {
    const encoded = Buffer.from('this is definitely not a valid image file').toString('base64');
    const { failure } = await callMultimodal({ attachment: { kind: 'image', imageBase64: encoded } });

    expect(failure).toMatchObject({ statusCode: 415, code: 'UNSUPPORTED_IMAGE' });
    expect(mocks.answerImageSearch).not.toHaveBeenCalled();
  });

  it('groups assistant barcode services and derives safe listing URLs from their IDs', async () => {
    mocks.answerBarcodeScan.mockResolvedValue({
      modality: 'barcode',
      ok: true,
      answer: 'Matched a published service.',
      items: [{ id: 77, title: 'Laptop repair', product_type: 'SERVICE', url: '//attacker.example/phish' }],
    });
    const { res, failure } = await callMultimodal({ attachment: { kind: 'barcode', code: '5901234123457' } });
    const body = res.json.mock.calls[0]?.[0] as {
      data?: {
        groups?: { products?: unknown[]; services?: Array<{ id: number; url: string }> };
        actions?: Array<{ url: string }>;
      };
    };

    expect(failure).toBeUndefined();
    expect(body.data?.groups?.products).toEqual([]);
    expect(body.data?.groups?.services).toEqual([{ id: 77, title: 'Laptop repair', product_type: 'SERVICE', url: '/services/77' }]);
    expect(body.data?.actions?.[0]?.url).toBe('/services/77');
  });
});
