import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ search: vi.fn(), help: vi.fn(), faq: vi.fn(), blog: vi.fn(), page: vi.fn(), forum: vi.fn(), reply: vi.fn(), community: vi.fn() }));
vi.mock('../src/services/discovery.service.js', () => ({ searchDiscovery: mocks.search, relatedServiceBookings: vi.fn() }));
vi.mock('../src/config/database.js', () => ({
  getServiceContext: vi.fn(),
  withFreshTenantContext: (_: unknown, fn: (db: unknown) => unknown) => fn({
    productCategory: { findMany: vi.fn().mockResolvedValue([]) },
    helpArticle: { findMany: mocks.help }, faqItem: { findMany: mocks.faq }, blogPost: { findMany: mocks.blog },
    page: { findMany: mocks.page }, forumTopic: { findMany: mocks.forum }, forumPost: { findMany: mocks.reply }, communityPost: { findMany: mocks.community },
  }),
}));

import { publicAssistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { applyPreferences, hasPreferences, isPreferenceStatement, parseStatedPreferences, personalizationAllowed, personalizationScopeError } from '../src/services/assistantPersonalization.js';
import { WMPC_AGENT_TOOLS } from '../src/services/aiAgentRuntime.service.js';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.search.mockResolvedValue({ items: [] });
  for (const fn of [mocks.help, mocks.faq, mocks.blog, mocks.page, mocks.forum, mocks.reply, mocks.community]) fn.mockResolvedValue([]);
});

describe('stated preferences (explicit, never inferred)', () => {
  it('reads a remembered location and budget only when the user asks to remember them', () => {
    expect(parseStatedPreferences("remember I'm in Lagos")).toMatchObject({ city: 'Lagos' });
    expect(parseStatedPreferences('from now on my budget is 150k')).toMatchObject({ maxPrice: 150000 });
    expect(parseStatedPreferences('shoes under 20k')).toEqual({});
    expect(isPreferenceStatement('shoes under 20k')).toBe(false);
    expect(isPreferenceStatement("remember I'm in Lagos")).toBe(true);
  });

  it('reads verified-only and currency preferences', () => {
    expect(parseStatedPreferences('I prefer verified vendors')).toMatchObject({ verifiedOnly: true });
    expect(parseStatedPreferences('always show prices in USD')).toMatchObject({ currency: 'USD' });
  });

  it('honours an opt-out immediately', () => {
    expect(parseStatedPreferences('forget my preferences')).toMatchObject({ optOut: true });
    expect(isPreferenceStatement('stop personalising me')).toBe(true);
  });

  it('never overrides an explicit request in the current message', () => {
    const state = { kind: 'PRODUCT' as const, query: 'shoes', city: 'Abuja', maxPrice: 90000 };
    const applied = applyPreferences(state, { city: 'Lagos', maxPrice: 200000 }, { consentGranted: true });
    expect(applied).toMatchObject({ city: 'Abuja', maxPrice: 90000, query: 'shoes' });
  });

  it('applies as a default when the message is silent', () => {
    const applied = applyPreferences({ kind: 'PRODUCT' as const, query: 'phones' }, { city: 'Lagos', verifiedOnly: true }, { consentGranted: false, sessionScoped: true });
    expect(applied).toMatchObject({ city: 'Lagos', verifiedOnly: true });
  });

  it('refuses remembered (cross-session) preferences without consent', () => {
    const applied = applyPreferences({ kind: 'PRODUCT' as const, query: 'phones' }, { city: 'Lagos' }, { consentGranted: false, sessionScoped: false });
    expect(applied.city).toBeUndefined();
  });

  it('validates consent records and expiry', () => {
    expect(personalizationAllowed({ status: 'GRANTED' })).toBe(true);
    expect(personalizationAllowed({ status: 'REVOKED' })).toBe(false);
    expect(personalizationAllowed(null)).toBe(false);
    expect(personalizationAllowed({ status: 'GRANTED', expires_at: new Date('2020-01-01') })).toBe(false);
    expect(personalizationAllowed({ status: 'GRANTED', expires_at: 'not-a-date' })).toBe(false);
  });

  it('never crosses accounts', () => {
    expect(personalizationScopeError(7, 7)).toBeNull();
    expect(personalizationScopeError(7, 8)).toMatch(/signed-in account/);
  });

  it('is only exposed through an explicit preference statement, and stores nothing', async () => {
    const result = await publicAssistantTurn("remember I'm in Lagos");
    expect(result.intent).toBe('PRODUCT');
    expect(result.grounding.source).toBe('personalization.session');
    expect(result.answer).toContain('Noted for this conversation');
    expect(result.answer).toContain('Lagos');
    expect(mocks.search).not.toHaveBeenCalled();
    expect(result.sessionId).toBeNull();
  });

  it('honours an opt-out without searching or claiming to delete data', async () => {
    const result = await publicAssistantTurn('forget my preferences');
    expect(result.grounding.source).toBe('personalization');
    expect(result.answer).toMatch(/stopped using remembered preferences/i);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('applies session preferences to the next search as defaults', async () => {
    const result = await publicAssistantTurn('find phones', [], undefined, { preferences: { city: 'Abuja' } });
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ q: 'phones', city: 'Abuja' }));
    expect(hasPreferences({ city: 'Abuja' })).toBe(true);
    expect(result.intent).toBe('PRODUCT');
  });
});

describe('account data tool scoping', () => {
  const tool = WMPC_AGENT_TOOLS.find(candidate => candidate.name === 'account.summary')!;

  it('exists, is read-only and needs no approval', () => {
    expect(tool).toMatchObject({ risk: 'READ', approvalRequired: false });
    expect(tool.roles).toEqual(['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN']);
  });

  it('only ever queries the caller’s own rows, whatever arguments are supplied', async () => {
    const calls: Array<{ model: string; args: Record<string, unknown> }> = [];
    const fake = (model: string) => ({
      count: async (args: Record<string, unknown>) => { calls.push({ model, args }); return 0; },
      findMany: async (args: Record<string, unknown>) => { calls.push({ model, args }); return []; },
      findUnique: async (args: Record<string, unknown>) => { calls.push({ model, args }); return null; },
    });
    const db = { order: fake('order'), appointment: fake('appointment'), wallet: fake('wallet'), refund: fake('refund') };
    await tool.execute({ userId: 999, customerId: 999 }, { userId: 42, role: 'ADMIN' }, db as never);
    for (const call of calls) {
      const serialized = JSON.stringify(call.args);
      expect(serialized, `${call.model} must be scoped to the caller`).not.toContain('999');
    }
    expect(calls.filter(call => call.model === 'order').every(call => JSON.stringify(call.args).includes('"customer_id":42'))).toBe(true);
  });
});
