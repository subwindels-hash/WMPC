import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Assistant observability (§10): what is measured, and — just as important —
 * what must never be stored. These tests assert on the snapshot object and on
 * the JSON form of it, because "we don't log PII" is only true if the recorded
 * structure cannot carry it.
 */
const mocks = vi.hoisted(() => ({ search: vi.fn(), help: vi.fn(), faq: vi.fn(), blog: vi.fn(), page: vi.fn(), forum: vi.fn(), reply: vi.fn(), community: vi.fn() }));
vi.mock('../src/services/discovery.service.js', () => ({ searchDiscovery: mocks.search, relatedServiceBookings: vi.fn() }));
vi.mock('../src/config/database.js', () => ({
  getServiceContext: vi.fn(),
  withFreshTenantContext: (_: unknown, fn: (db: unknown) => unknown) => fn({
    productCategory: { findMany: vi.fn().mockResolvedValue([]) },
    helpArticle: { findMany: mocks.help }, faqItem: { findMany: mocks.faq }, blogPost: { findMany: mocks.blog },
    page: { findMany: mocks.page }, forumTopic: { findMany: mocks.forum }, forumPost: { findMany: mocks.reply }, communityPost: { findMany: mocks.community },
  }),
  withTenantContext: (_: unknown, fn: (db: unknown) => unknown) => fn({ auditLog: { create: vi.fn() } }),
  withTenantId: <T>(data: T) => data,
}));

import {
  recordAssistantTurn, recordToolError, assistantTelemetrySnapshot, resetAssistantTelemetry, messageDigest,
} from '../src/services/assistantTelemetry.js';
import { publicAssistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { createFixtureSearch, FIXTURE_CATALOGUE, FIXTURE_HELP } from './assistantEvalFixtures.js';

const search = createFixtureSearch(FIXTURE_CATALOGUE);

beforeEach(() => {
  vi.resetAllMocks();
  resetAssistantTelemetry();
  mocks.search.mockImplementation((options: Record<string, unknown>) => search.search(options));
  mocks.help.mockResolvedValue(FIXTURE_HELP);
  for (const fn of [mocks.faq, mocks.blog, mocks.page, mocks.forum, mocks.reply, mocks.community]) fn.mockResolvedValue([]);
});

describe('telemetry recording', () => {
  it('counts intents, sources, latency and tool usage', () => {
    recordAssistantTurn({ intent: 'PRODUCT', source: 'discovery.public', latencyMs: 12, fallback: false, repeated: false, groundedRows: 2, toolCalls: ['discovery.search'] });
    recordAssistantTurn({ intent: 'PRODUCT', source: 'discovery.public', latencyMs: 20, fallback: false, repeated: false, groundedRows: 1, toolCalls: ['discovery.search'] });
    recordAssistantTurn({ intent: 'returns_guidance', source: 'public_content', latencyMs: 8, fallback: false, repeated: false, groundedRows: 0, toolCalls: ['knowledge.search'] });

    const snapshot = assistantTelemetrySnapshot();
    expect(snapshot.turns).toBe(3);
    expect(snapshot.byIntent).toMatchObject({ PRODUCT: 2, returns_guidance: 1 });
    expect(snapshot.bySource).toMatchObject({ 'discovery.public': 2, public_content: 1 });
    expect(snapshot.toolCalls).toMatchObject({ 'discovery.search': 2, 'knowledge.search': 1 });
    expect(snapshot.meanLatencyMs).toBeCloseTo(13.33, 1);
    expect(snapshot.p95LatencyMs).toBeGreaterThanOrEqual(12);
    expect(snapshot.groundingRate).toBeCloseTo(0.667, 2);
    expect(snapshot.errorRate).toBe(0);
  });

  it('measures fallback and repetition rates instead of assuming them', () => {
    recordAssistantTurn({ intent: 'PRODUCT', source: 'discovery.public', latencyMs: 5, fallback: false, repeated: false, groundedRows: 2, toolCalls: [] });
    recordAssistantTurn({ intent: 'PRODUCT', source: 'conversation+no_repeat_guard', latencyMs: 5, fallback: true, repeated: true, groundedRows: 0, toolCalls: [] });

    const snapshot = assistantTelemetrySnapshot();
    expect(snapshot.fallbackRate).toBe(0.5);
    expect(snapshot.repeatRate).toBe(0.5);
  });

  it('detects a repeated message without keeping the message', () => {
    const message = 'zqxjk hoverboards';
    recordAssistantTurn({ intent: 'PRODUCT', source: 'conversation', latencyMs: 4, fallback: true, repeated: false, groundedRows: 0, toolCalls: [] }, message);
    recordAssistantTurn({ intent: 'PRODUCT', source: 'conversation', latencyMs: 4, fallback: true, repeated: true, groundedRows: 0, toolCalls: [] }, message);
    recordAssistantTurn({ intent: 'PRODUCT', source: 'discovery.public', latencyMs: 4, fallback: false, repeated: false, groundedRows: 1, toolCalls: [] }, 'phones');

    expect(assistantTelemetrySnapshot().duplicateMessageRate).toBeCloseTo(0.333, 2);
    expect(JSON.stringify(assistantTelemetrySnapshot())).not.toContain('zqxjk');
  });

  it('records tool failures by tool and code only', () => {
    recordToolError('discovery.search', Object.assign(new Error('connect ECONNREFUSED 10.0.0.5:5432'), { code: 'ECONNREFUSED' }));
    recordToolError('knowledge.search', { name: 'TimeoutError' });

    const snapshot = assistantTelemetrySnapshot();
    expect(snapshot.errors).toMatchObject({ 'discovery.search:ECONNREFUSED': 1, 'knowledge.search:TimeoutError': 1 });
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain('10.0.0.5');
    expect(serialized).not.toContain('ECONNREFUSED 10');
  });

  it('never stores the message, an email, a phone number or an amount', () => {
    const message = 'my email is ada@example.com and my number is 08031234567, wallet ₦250,000';
    recordAssistantTurn({ intent: 'account_data', source: 'auth_required', latencyMs: 3, fallback: false, repeated: false, groundedRows: 0, toolCalls: [] }, message);

    const serialized = JSON.stringify(assistantTelemetrySnapshot());
    for (const secret of ['ada@example.com', '08031234567', '250,000', 'wallet']) {
      expect(serialized, secret).not.toContain(secret);
    }
  });

  it('keeps the window bounded', () => {
    for (let index = 0; index < 700; index += 1) {
      recordAssistantTurn({ intent: 'PRODUCT', source: 'discovery.public', latencyMs: index % 50, fallback: false, repeated: false, groundedRows: 1, toolCalls: [] });
    }
    expect(assistantTelemetrySnapshot().turns).toBe(500);
  });

  it('is deterministic for identical input and different for different input', () => {
    expect(messageDigest('Find shoes')).toBe(messageDigest('find shoes '));
    expect(messageDigest('Find shoes')).not.toBe(messageDigest('Find shirts'));
  });
});

describe('telemetry from real assistant turns', () => {
  it('records a grounded discovery turn with its retrieval call', async () => {
    await publicAssistantTurn('show me phones');
    const snapshot = assistantTelemetrySnapshot();
    expect(snapshot.turns).toBe(1);
    expect(snapshot.byIntent.PRODUCT).toBe(1);
    expect(snapshot.bySource['discovery.public']).toBe(1);
    expect(snapshot.toolCalls['discovery.search']).toBe(1);
    expect(snapshot.groundingRate).toBe(1);
    expect(snapshot.fallbackRate).toBe(0);
  });

  it('does not count a greeting as a fallback', async () => {
    await publicAssistantTurn('Hello');
    const snapshot = assistantTelemetrySnapshot();
    expect(snapshot.byIntent.greeting).toBe(1);
    expect(snapshot.fallbackRate).toBe(0);
  });

  it('records a retrieval failure as a tool error without leaking it', async () => {
    mocks.search.mockRejectedValue(new Error('pool exhausted for tenant 42'));
    const result = await publicAssistantTurn('show me phones');
    expect(result.answer).toMatch(/temporarily unavailable/i);
    const snapshot = assistantTelemetrySnapshot();
    expect(snapshot.turns).toBe(1);
    expect(Object.keys(snapshot.errors).length).toBe(1);
    expect(JSON.stringify(snapshot)).not.toContain('pool exhausted');
  });
});
