import { describe, it, expect, vi } from 'vitest';
import {
  extractUpdate,
  processTelegramWebhook,
  type WebhookDeps,
} from '../src/services/telegram/telegram.webhook.service.js';
import type { TelegramReply } from '../src/services/telegram/telegram.assistant.service.js';

const SECRET = 'test-webhook-secret';

function makeTextUpdate(userId: number, text: string, updateId = 1) {
  return {
    update_id: updateId,
    message: {
      message_id: 10,
      from: { id: userId, first_name: 'Test', username: 'tester' },
      chat: { id: userId, type: 'private' },
      text,
      date: Math.floor(Date.now() / 1000),
    },
  };
}

function makeDeps(overrides: Partial<WebhookDeps> = {}): WebhookDeps {
  const assistant = {
    handleInbound: vi.fn(async (input: any): Promise<TelegramReply> => {
      return {
        messages: [{ kind: 'text', text: `reply:${input.text ?? input.mediaType ?? input.callbackData ?? 'none'}` }],
        intent: 'SEARCH',
        aiResolved: true,
      };
    }),
  };
  const sender = {
    sendText: vi.fn(async () => undefined),
    sendPhoto: vi.fn(async () => undefined),
    answerCallbackQuery: vi.fn(async () => undefined),
    answerInlineQuery: vi.fn(async () => undefined),
    answerPreCheckoutQuery: vi.fn(async () => undefined),
  };
  return {
    getWebhookSecret: async () => SECRET,
    isEnabled: async () => true,
    ingest: vi.fn(async () => ({ id: Math.floor(Math.random() * 100000) })),
    markProcessed: vi.fn(async () => undefined),
    markFailed: vi.fn(async () => undefined),
    assistant,
    sender,
    downloadByFileId: async () => Buffer.from('fake-bytes'),
    ...overrides,
  };
}

describe('telegram webhook — update extraction', () => {
  it('extracts telegram user id + update key from a Bot API update', () => {
    const { updateId, identity, kind } = extractUpdate(makeTextUpdate(999001, 'hi', 42));
    expect(updateId).toBe('tg:42');
    expect(identity.telegramUserId).toBe('999001');
    expect(kind).toBe('MESSAGE_TEXT');
  });
});

describe('telegram webhook — processing pipeline', () => {
  it('verifies secret and processes a valid text message', async () => {
    const payload = makeTextUpdate(999001, 'red sneakers', 100);
    const deps = makeDeps();
    const results = await processTelegramWebhook({
      secretHeader: SECRET,
      payload,
      deps,
    });

    expect(results).toHaveLength(1);
    expect(results[0].status).toBe('PROCESSED');
    expect(deps.ingest).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'telegram', eventId: 'tg:100', signatureValid: true })
    );
    expect(deps.assistant.handleInbound).toHaveBeenCalled();
    expect(deps.sender.sendText).toHaveBeenCalledWith('999001', 'reply:red sneakers');
    expect(deps.markProcessed).toHaveBeenCalled();
  });

  it('rejects an invalid secret without processing', async () => {
    const payload = makeTextUpdate(999001, 'hi', 101);
    const deps = makeDeps();
    const results = await processTelegramWebhook({
      secretHeader: 'wrong-secret',
      payload,
      deps,
    });

    expect(results[0].status).toBe('SKIPPED_INVALID_SIGNATURE');
    expect(deps.assistant.handleInbound).not.toHaveBeenCalled();
    expect(deps.sender.sendText).not.toHaveBeenCalled();
  });

  it('does NOT process the same event twice (idempotency on retry)', async () => {
    const payload = makeTextUpdate(999001, 'show me shoes', 102);
    const deps = makeDeps();
    deps.ingest = vi.fn(async () => {
      const e: any = new Error('duplicate');
      e.statusCode = 409;
      throw e;
    });
    const first = await processTelegramWebhook({ secretHeader: SECRET, payload, deps });
    const second = await processTelegramWebhook({ secretHeader: SECRET, payload, deps });

    expect(first[0].status).toBe('DUPLICATE');
    expect(second[0].status).toBe('DUPLICATE');
    expect(deps.assistant.handleInbound).not.toHaveBeenCalled();
  });

  it('skips processing when Telegram commerce is disabled', async () => {
    const payload = makeTextUpdate(999001, 'hi', 103);
    const deps = makeDeps({ isEnabled: async () => false });
    const results = await processTelegramWebhook({ secretHeader: SECRET, payload, deps });
    expect(results[0].status).toBe('SKIPPED_DISABLED');
    expect(deps.assistant.handleInbound).not.toHaveBeenCalled();
  });

  it('fetches media for an inbound photo and routes to image search', async () => {
    const payload = {
      update_id: 200,
      message: {
        message_id: 11,
        from: { id: 999001, first_name: 'Test' },
        chat: { id: 999001, type: 'private' },
        photo: [{ file_id: 'small' }, { file_id: 'large_file' }],
        date: Math.floor(Date.now() / 1000),
      },
    };
    const deps = makeDeps();
    deps.downloadByFileId = vi.fn(async (id: string) => Buffer.from(`img:${id}`));
    const results = await processTelegramWebhook({ secretHeader: SECRET, payload, deps });

    expect(results[0].status).toBe('PROCESSED');
    expect(deps.downloadByFileId).toHaveBeenCalledWith('large_file');
    expect(deps.assistant.handleInbound).toHaveBeenCalledWith(
      expect.objectContaining({ mediaType: 'photo', telegramUserId: '999001' })
    );
  });

  it('handles callback queries', async () => {
    const payload = {
      update_id: 201,
      callback_query: {
        id: 'cb1',
        from: { id: 999001 },
        data: 'menu:cart',
        message: { chat: { id: 999001 } },
      },
    };
    const deps = makeDeps();
    const results = await processTelegramWebhook({ secretHeader: SECRET, payload, deps });
    expect(results[0].status).toBe('PROCESSED');
    expect(deps.assistant.handleInbound).toHaveBeenCalledWith(
      expect.objectContaining({ callbackData: 'menu:cart', callbackQueryId: 'cb1' })
    );
  });

  it('marks an event FAILED when the assistant throws and still returns a result', async () => {
    const payload = makeTextUpdate(999001, 'hi', 202);
    const deps = makeDeps();
    deps.assistant.handleInbound = vi.fn(async () => {
      throw new Error('ai boom');
    });
    const results = await processTelegramWebhook({ secretHeader: SECRET, payload, deps });

    expect(results[0].status).toBe('FAILED');
    expect(deps.markFailed).toHaveBeenCalled();
    // Graceful fallback message
    expect(deps.sender.sendText).toHaveBeenCalledWith(
      '999001',
      expect.stringContaining('temporarily unavailable')
    );
  });
});
