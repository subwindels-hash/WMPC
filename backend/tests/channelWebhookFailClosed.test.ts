import { describe, it, expect, vi } from 'vitest';
import { processTelegramWebhook } from '../src/services/telegram/telegram.webhook.service.js';
import { processWhatsAppWebhook } from '../src/services/whatsapp/whatsApp.webhook.service.js';

// ============================================================
// §42 — inbound channel webhooks must authenticate, or refuse.
//
// Both handlers used to fail OPEN:
//
//   Telegram: verifyWebhookSecret returned true when no secret was
//     configured ("allow in sandbox"), but nothing distinguished sandbox
//     from production.
//   WhatsApp: processWhatsAppWebhook treated a missing rawBody as a valid
//     signature, so any path that did not capture the exact bytes
//     silently disabled Meta signature verification.
//
// Both payloads carry the sender's identity, so an accepted forgery lets
// an attacker impersonate a customer and drive the shopping assistant —
// cart, checkout, address — on their behalf. The assistant must never run.
// ============================================================

function telegramDeps(secret: string | undefined) {
  const assistant = {
    handleInbound: vi.fn(async () => ({
      messages: [{ kind: 'text', text: 'reply' }],
      intent: 'SEARCH',
      aiResolved: true,
    })),
  };
  return {
    deps: {
      isEnabled: async () => true,
      getWebhookSecret: async () => secret,
      ingest: vi.fn().mockResolvedValue({ id: 1 }),
      markProcessed: vi.fn().mockResolvedValue(undefined),
      markFailed: vi.fn().mockResolvedValue(undefined),
      assistant,
      sender: {
        sendText: vi.fn(async () => undefined),
        sendPhoto: vi.fn(async () => undefined),
        answerCallbackQuery: vi.fn(async () => undefined),
        answerInlineQuery: vi.fn(async () => undefined),
        answerPreCheckoutQuery: vi.fn(async () => undefined),
      },
      downloadByFileId: async () => Buffer.from('bytes'),
    } as any,
    assistant,
  };
}

function whatsAppDeps(appSecret: string | undefined) {
  const assistant = { handleInbound: vi.fn().mockResolvedValue({ text: 'hi' }) };
  return {
    deps: {
      getAppSecret: async () => appSecret,
      ingest: vi.fn().mockResolvedValue({ id: 1 }),
      markProcessed: vi.fn().mockResolvedValue(undefined),
      markFailed: vi.fn().mockResolvedValue(undefined),
      assistant,
      sender: { sendText: vi.fn().mockResolvedValue(undefined) },
    } as any,
    assistant,
  };
}

const TELEGRAM_UPDATE = {
  update_id: 99001,
  message: { message_id: 5, from: { id: 4242 }, chat: { id: 4242 }, text: 'buy me a laptop' },
};

const WHATSAPP_PAYLOAD = {
  entry: [
    {
      changes: [
        {
          value: {
            contacts: [{ wa_id: '2348000000000' }],
            messages: [{ id: 'wamid.FORGED', type: 'text', text: { body: 'buy me a laptop' } }],
          },
        },
      ],
    },
  ],
};

describe('Telegram webhook fails closed', () => {
  it('rejects an update when no secret token is configured', async () => {
    const { deps, assistant } = telegramDeps(undefined);
    const results = await processTelegramWebhook({ payload: TELEGRAM_UPDATE, deps });
    expect(results[0].status).toBe('SKIPPED_INVALID_SIGNATURE');
    expect(assistant.handleInbound).not.toHaveBeenCalled();
  });

  it('rejects an update whose secret header is absent', async () => {
    const { deps, assistant } = telegramDeps('real-secret');
    const results = await processTelegramWebhook({ payload: TELEGRAM_UPDATE, deps });
    expect(results[0].status).toBe('SKIPPED_INVALID_SIGNATURE');
    expect(assistant.handleInbound).not.toHaveBeenCalled();
  });

  it('rejects an update whose secret header is wrong', async () => {
    const { deps, assistant } = telegramDeps('real-secret');
    const results = await processTelegramWebhook({
      payload: TELEGRAM_UPDATE,
      secretHeader: 'wrong-secret',
      deps,
    });
    expect(results[0].status).toBe('SKIPPED_INVALID_SIGNATURE');
    expect(assistant.handleInbound).not.toHaveBeenCalled();
  });

  it('still records the rejected event for audit', async () => {
    const { deps } = telegramDeps(undefined);
    await processTelegramWebhook({ payload: TELEGRAM_UPDATE, deps });
    expect(deps.ingest).toHaveBeenCalledWith(
      expect.objectContaining({ signatureValid: false })
    );
  });

  it('processes a correctly signed update', async () => {
    const { deps, assistant } = telegramDeps('real-secret');
    const results = await processTelegramWebhook({
      payload: TELEGRAM_UPDATE,
      secretHeader: 'real-secret',
      deps,
    });
    expect(results[0].status).toBe('PROCESSED');
    expect(assistant.handleInbound).toHaveBeenCalled();
  });
});

describe('WhatsApp webhook fails closed', () => {
  it('rejects a payload when the raw body was never captured', async () => {
    const { deps, assistant } = whatsAppDeps('app-secret');
    const results = await processWhatsAppWebhook({
      payload: WHATSAPP_PAYLOAD,
      signatureHeader: 'sha256=deadbeef',
      deps,
    });
    expect(results[0].status).toBe('SKIPPED_INVALID_SIGNATURE');
    expect(assistant.handleInbound).not.toHaveBeenCalled();
  });

  it('rejects a payload when no app secret is configured', async () => {
    const { deps, assistant } = whatsAppDeps(undefined);
    const results = await processWhatsAppWebhook({
      rawBody: JSON.stringify(WHATSAPP_PAYLOAD),
      payload: WHATSAPP_PAYLOAD,
      signatureHeader: 'sha256=deadbeef',
      deps,
    });
    expect(results[0].status).toBe('SKIPPED_INVALID_SIGNATURE');
    expect(assistant.handleInbound).not.toHaveBeenCalled();
  });
});
