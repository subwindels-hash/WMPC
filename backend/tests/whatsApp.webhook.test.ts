import { describe, it, expect, vi } from 'vitest';
import { createHmac } from 'crypto';
import { extractMessages, processWhatsAppWebhook, type WebhookDeps } from '../src/services/whatsapp/whatsApp.webhook.service.js';
import type { WhatsAppReply } from '../src/services/whatsapp/whatsApp.assistant.service.js';

const appSecret = 'test-app-secret';
const sign = (body: Buffer | string) => `sha256=${createHmac('sha256', appSecret).update(body).digest('hex')}`;

function makePayload(waId: string, message: Record<string, any>) {
  return {
    object: 'whatsapp_business_account',
    entry: [{ id: 'WABA', changes: [{ value: { messaging_product: 'whatsapp', metadata: { phone_number_id: 'PN' }, contacts: [{ wa_id: waId, profile: { name: 'Test' } }], messages: [message] } }] }],
  };
}

function makeDeps(overrides: Partial<WebhookDeps> = {}): WebhookDeps {
  const assistant = {
    handleInbound: vi.fn(async (input: any): Promise<WhatsAppReply> => {
      return { messages: [{ kind: 'text', text: `reply:${input.text ?? input.mediaType ?? 'none'}` }], intent: 'SEARCH', aiResolved: true };
    }),
  };
  const sender = {
    sendText: vi.fn(async () => undefined),
    sendMedia: vi.fn(async () => undefined),
    sendInteractiveButton: vi.fn(async () => undefined),
  };
  return {
    getAppSecret: async () => appSecret,
    ingest: vi.fn(async ({ eventId }) => ({ id: Math.floor(Math.random() * 100000) })),
    markProcessed: vi.fn(async () => undefined),
    markFailed: vi.fn(async () => undefined),
    assistant,
    sender,
    retrieveMedia: async () => ({ url: 'https://media/wm', mimeType: 'image/jpeg' }),
    downloadMedia: async () => Buffer.from('fake-bytes'),
    ...overrides,
  };
}

describe('whatsApp webhook — message extraction', () => {
  it('extracts wa_id + messages from a Cloud API payload', () => {
    const messages = extractMessages(makePayload('2348012345678', { id: 'm1', type: 'text', text: { body: 'hi' } }));
    expect(messages).toHaveLength(1);
    expect(messages[0].waId).toBe('2348012345678');
    expect(messages[0].message.id).toBe('m1');
  });
});

describe('whatsApp webhook — processing pipeline', () => {
  it('verifies signature and processes a valid text message', async () => {
    const payload = makePayload('2348012345678', { id: 'wamid.1', type: 'text', text: { body: 'red sneakers' } });
    const deps = makeDeps();
    const rawBody = Buffer.from(JSON.stringify(payload));
    const results = await processWhatsAppWebhook({ rawBody, signatureHeader: sign(rawBody), payload, deps });

    expect(results).toHaveLength(1);
    expect(results[0].status).toBe('PROCESSED');
    expect(deps.ingest).toHaveBeenCalledWith(expect.objectContaining({ provider: 'whatsapp', eventId: 'wamid.1', signatureValid: true }));
    expect(deps.assistant.handleInbound).toHaveBeenCalled();
    expect(deps.sender.sendText).toHaveBeenCalledWith('2348012345678', 'reply:red sneakers');
    expect(deps.markProcessed).toHaveBeenCalled();
  });

  it('rejects an invalid signature without processing (no duplicate send)', async () => {
    const payload = makePayload('2348012345678', { id: 'wamid.bad', type: 'text', text: { body: 'hi' } });
    const deps = makeDeps();
    const results = await processWhatsAppWebhook({ rawBody: Buffer.from(JSON.stringify(payload)), signatureHeader: 'sha256=bad', payload, deps });

    expect(results[0].status).toBe('SKIPPED_INVALID_SIGNATURE');
    expect(deps.assistant.handleInbound).not.toHaveBeenCalled();
    expect(deps.sender.sendText).not.toHaveBeenCalled();
  });

  it('does NOT process the same event twice (idempotency on retry)', async () => {
    const payload = makePayload('2348012345678', { id: 'wamid.dup', type: 'text', text: { body: 'show me shoes' } });
    const deps = makeDeps();
    deps.ingest = vi.fn(async () => {
      const e: any = new Error('duplicate');
      e.statusCode = 409;
      throw e;
    });
    const rawBody = Buffer.from(JSON.stringify(payload));
    const first = await processWhatsAppWebhook({ rawBody, signatureHeader: sign(rawBody), payload, deps });
    const second = await processWhatsAppWebhook({ rawBody, signatureHeader: sign(rawBody), payload, deps });

    expect(first[0].status).toBe('DUPLICATE');
    expect(second[0].status).toBe('DUPLICATE');
    expect(deps.assistant.handleInbound).not.toHaveBeenCalled();
  });

  it('fetches media for an inbound image and routes to image search', async () => {
    const payload = makePayload('2348012345678', { id: 'wamid.img', type: 'image', image: { id: 'media_1' } });
    const deps = makeDeps();
    deps.retrieveMedia = vi.fn(async () => ({ url: 'https://media/1', mimeType: 'image/jpeg' }));
    deps.downloadMedia = vi.fn(async () => Buffer.from('img-bytes'));
    const rawBody = Buffer.from(JSON.stringify(payload));
    const results = await processWhatsAppWebhook({ rawBody, signatureHeader: sign(rawBody), payload, deps });

    expect(results[0].status).toBe('PROCESSED');
    expect(deps.retrieveMedia).toHaveBeenCalledWith('media_1');
    expect(deps.assistant.handleInbound).toHaveBeenCalledWith(expect.objectContaining({ mediaType: 'image', waId: '2348012345678' }));
  });

  it('marks an event FAILED when the assistant throws and still returns a result', async () => {
    const payload = makePayload('2348012345678', { id: 'wamid.err', type: 'text', text: { body: 'hi' } });
    const deps = makeDeps();
    deps.assistant.handleInbound = vi.fn(async () => {
      throw new Error('ai boom');
    });
    const rawBody = Buffer.from(JSON.stringify(payload));
    const results = await processWhatsAppWebhook({ rawBody, signatureHeader: sign(rawBody), payload, deps });

    expect(results[0].status).toBe('FAILED');
    expect(deps.markFailed).toHaveBeenCalled();
  });
});
