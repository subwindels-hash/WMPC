import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiRuntimeUnavailableError, createNativeInferenceProvider, setAiInferenceProvider } from '../src/services/aiInference.service.js';
import { authorizeTool, planAgentRequest, runAgentTurn, toolMetadata, WMPC_AGENT_TOOLS } from '../src/services/aiAgentRuntime.service.js';
import { answerPublicVisitor } from '../src/services/publicAiAgent.service.js';
import { SEO_SETTING_DEFAULTS, validateSeoSetting } from '../src/services/seoSettings.service.js';
import { isPrivateAiRuntimeUrl } from '../src/config/env.js';

const localConfig = { provider: 'LOCAL' as const, baseUrl: 'http://model.internal:11434', model: 'qwen-test', timeoutMs: 500 };
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;

describe('WMPC native AI inference', () => {
  afterEach(() => setAiInferenceProvider(null));

  it('uses the local Ollama API without an Authorization header or external key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok({ message: { content: ' Local answer ' } }));
    const provider = createNativeInferenceProvider(localConfig, fetchMock as unknown as typeof fetch);
    await expect(provider.generate({ system: 'safe', messages: [{ role: 'user', content: 'hello' }] })).resolves.toMatchObject({ text: 'Local answer', provider: 'LOCAL', model: 'qwen-test' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://model.internal:11434/api/chat');
    expect(init.headers).not.toHaveProperty('Authorization');
    expect(JSON.parse(init.body)).toMatchObject({ model: 'qwen-test', stream: false });
  });

  it('rejects public internet inference endpoints', () => {
    expect(isPrivateAiRuntimeUrl('http://localhost:11434')).toBe(true);
    expect(isPrivateAiRuntimeUrl('http://ollama:11434')).toBe(true);
    expect(isPrivateAiRuntimeUrl('https://models.wmpc.internal')).toBe(true);
    expect(isPrivateAiRuntimeUrl('https://api.openai.com')).toBe(false);
    expect(isPrivateAiRuntimeUrl('https://external-ollama.example.com')).toBe(false);
  });

  it('has no external-provider transport or credential header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok({ message: { content: 'answer' } }));
    const provider = createNativeInferenceProvider(localConfig, fetchMock as unknown as typeof fetch);
    await provider.generate({ system: 'safe', messages: [{ role: 'user', content: 'hello' }] });
    expect(fetchMock.mock.calls[0][0]).toBe('http://model.internal:11434/api/chat');
    expect(JSON.stringify(fetchMock.mock.calls[0][1])).not.toMatch(/Bearer|api[_-]?key|chat\/completions/i);
  });

  it('reports runtime outages explicitly', async () => {
    const provider = createNativeInferenceProvider(localConfig, vi.fn().mockRejectedValue(new Error('connection refused')) as unknown as typeof fetch);
    await expect(provider.generate({ system: 'safe', messages: [] })).rejects.toBeInstanceOf(AiRuntimeUnavailableError);
    await expect(provider.health()).resolves.toMatchObject({ available: false, provider: 'LOCAL' });
  });
});

describe('website-wide WMPC Agent and SEO settings', () => {
  it('answers public visitors through the local runtime without tools or private context', async () => {
    const inference = { kind: 'LOCAL' as const, model: 'qwen-test', health: vi.fn(), generate: vi.fn().mockResolvedValue({ text: 'Browse products at /products.', provider: 'LOCAL', model: 'qwen-test' }) };
    const result = await answerPublicVisitor('Where can I shop?', inference);
    expect(result).toMatchObject({ message: 'Browse products at /products.', mode: 'PUBLIC_READ_ONLY', runtime: { available: true, provider: 'LOCAL' } });
    expect(inference.generate.mock.calls[0][0].system).toMatch(/no database access|private records|public knowledge/i);
  });

  it('ships production-domain SEO defaults and validates edits', () => {
    expect(SEO_SETTING_DEFAULTS.site_url).toBe('https://www.windelslife.com');
    expect(SEO_SETTING_DEFAULTS.og_image).toContain('windelslife.com/brand/');
    expect(validateSeoSetting('site_url', 'https://www.windelslife.com')).toBe(true);
    expect(validateSeoSetting('site_url', 'http://external.invalid')).toBe(false);
    expect(validateSeoSetting('unknown', 'value')).toBe(false);
  });
});

describe('WMPC Agent Runtime', () => {
  it('plans read operations and approval-gates writes', () => {
    expect(planAgentRequest('search for red shoes')).toMatchObject({ intent: 'search_catalog', requiresApproval: false });
    expect(planAgentRequest('vendor pages for electronics')).toMatchObject({
      intent: 'search_vendors',
      requiresApproval: false,
      steps: [{ tool: 'vendors.search', args: { query: 'electronics' } }],
    });
    const combined = planAgentRequest('find vendor Lagos Tech');
    expect(combined.requiresApproval).toBe(false);
    expect(combined.steps.map(s => s.tool)).toContain('vendors.search');
    const write = planAgentRequest('create a product listing called “Canvas Bag” price 5000');
    expect(write.intent).toBe('create_listing');
    expect(write.requiresApproval).toBe(true);
    expect(write.steps[0]).toMatchObject({ tool: 'listing.create' });
  });

  it('routes service discovery and page-context lookups through registered read tools', () => {
    const servicePlan = planAgentRequest('Find a plumber in Abuja');
    expect(servicePlan.intent).toBe('search_services');
    expect(servicePlan.steps.map((step) => step.tool)).toEqual(['services.search', 'vendors.search']);
    expect(servicePlan.requiresApproval).toBe(false);

    const productPlan = planAgentRequest('What is the price of this?', { entityType: 'product', entityId: 42, route: '/products/42' });
    expect(productPlan.steps).toContainEqual({ tool: 'catalog.get', args: { productId: 42 } });
    expect(productPlan.requiresApproval).toBe(false);

    const orderPlan = planAgentRequest('Where is this order?', { entityType: 'order', entityId: 71, route: '/orders/71' });
    expect(orderPlan.steps).toContainEqual({ tool: 'orders.find', args: { orderId: 71 } });
    expect(orderPlan.requiresApproval).toBe(false);
  });

  it('keeps read, write and role scopes distinct', () => {
    const search = WMPC_AGENT_TOOLS.find((tool) => tool.name === 'services.search')!;
    const create = WMPC_AGENT_TOOLS.find((tool) => tool.name === 'listing.create')!;
    expect(search).toMatchObject({ risk: 'READ', approvalRequired: false });
    expect(create).toMatchObject({ risk: 'WRITE', approvalRequired: true });
    expect(() => authorizeTool(create, { userId: 4, role: 'CUSTOMER' })).toThrow(/cannot use/);
  });

  it('keeps prepared booking execution in the shared permission and approval contract', () => {
    const booking = WMPC_AGENT_TOOLS.find((tool) => tool.name === 'service.booking_prepare')!;
    expect(booking).toMatchObject({
      risk: 'WRITE',
      permissionTier: 'EXECUTE',
      approvalRequired: true,
    });
    expect(toolMetadata().find((tool) => tool.name === booking.name)).toMatchObject({
      risk: 'WRITE',
      permissionTier: 'EXECUTE',
      approvalRequired: true,
    });
  });

  it('publishes only tool metadata, never executor functions', () => {
    expect(toolMetadata().length).toBeGreaterThanOrEqual(7);
    expect(toolMetadata()[0]).not.toHaveProperty('execute');
  });

  it('enforces role permissions in the registry', () => {
    const analytics = WMPC_AGENT_TOOLS.find(tool => tool.name === 'marketplace.summary')!;
    expect(() => authorizeTool(analytics, { userId: 9, role: 'CUSTOMER' })).toThrow(/cannot use/);
    expect(() => authorizeTool(analytics, { userId: 9, role: 'VENDOR' })).not.toThrow();
  });

  it('runs planner → authorized tools → native inference end-to-end', async () => {
    const inference = { kind: 'LOCAL' as const, model: 'qwen-test', health: vi.fn(), generate: vi.fn().mockResolvedValue({ text: 'I found two authorized listings.', provider: 'LOCAL', model: 'qwen-test' }) };
    const result = await runAgentTurn({ message: 'search for red shoes', contextType: 'product_discovery', actor: { userId: 1, role: 'CUSTOMER' }, inference, executePlanFn: async plan => [{ tool: plan.steps[0].tool, status: 'COMPLETED', data: [{ id: 4, name: 'Red Shoe' }] }] });
    expect(result.plan.intent).toBe('search_catalog');
    expect(result.toolResults[0]).toMatchObject({ tool: 'catalog.search', status: 'COMPLETED' });
    expect(result.runtime).toMatchObject({ available: true, provider: 'LOCAL' });
    expect(result.response).toBe('I found two authorized listings.');
    expect(inference.generate).toHaveBeenCalledOnce();
  });

  it('returns explicit model status while preserving completed authorized tool results', async () => {
    const unavailable = { kind: 'LOCAL' as const, model: 'test', health: vi.fn(), generate: vi.fn().mockRejectedValue(new AiRuntimeUnavailableError('local model offline')) };
    // Empty knowledge retrieval is enough to prove the full planner -> tool -> inference recovery contract.
    const result = await runAgentTurn({ message: 'What is WMPC?', contextType: 'marketplace_assistant', actor: { userId: 1, role: 'CUSTOMER' }, inference: unavailable, executePlanFn: async () => [{ tool: 'knowledge.search', status: 'COMPLETED', data: [] }] });
    expect(result.runtime).toMatchObject({ available: false, provider: 'LOCAL' });
    expect(result.response).toMatch(/local AI model is currently unavailable/i);
    expect(result.toolResults[0]).toMatchObject({ tool: 'knowledge.search' });
  });
});
