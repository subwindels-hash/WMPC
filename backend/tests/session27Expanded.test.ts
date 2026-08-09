import { describe, it, expect } from 'vitest';
import { buildAgentIdentities, avatarHue, routeCustomerMessage, parseNaturalFilters, visualDiscoveryConversational, buildEscalationCase, supervisorMonitor, loadBalancing, performanceMetrics, conversationContinuity, CARE_DEPARTMENTS } from '../src/services/customerCareWorkforce.service.js';

const ROSTER = Array.from({ length: 200 }, (_, i) => ({
  name: `Agent ${i}`, department: CARE_DEPARTMENTS[i % CARE_DEPARTMENTS.length].name,
  specialization: 'general', languages: i % 4 === 0 ? ['en', 'ha'] : i % 4 === 1 ? ['en', 'yo'] : i % 4 === 2 ? ['en', 'ig'] : ['en'],
  escalation: 'dispute-escalation',
}));

// Session 27 — 200 AI Customer Care Workforce pure helpers (no DB)

describe('agent identity system', () => {
  it('buildAgentIdentities produces 200 diverse, unique profiles', () => {
    const ids = buildAgentIdentities(ROSTER);
    expect(ids).toHaveLength(200);
    const seeds = new Set(ids.map(i => i.avatar_seed));
    expect(seeds.size).toBe(200);
    const names = new Set(ids.map(i => i.display_name));
    expect(names.size).toBe(200);
    const genders = new Set(ids.map(i => i.gender_presentation));
    expect(genders.size).toBe(3);
    const personalities = new Set(ids.map(i => i.personality));
    expect(personalities.size).toBeGreaterThan(3);
    expect(ids[0].greeting).toContain('Agent'); // greeting templated
  });
  it('avatarHue deterministic + varied', () => {
    const a = buildAgentIdentities([ROSTER[0]])[0];
    const b = buildAgentIdentities([ROSTER[1]])[0];
    expect(avatarHue(a.avatar_seed)).toBe(avatarHue(a.avatar_seed));
    expect(avatarHue(a.avatar_seed)).toBeGreaterThanOrEqual(0);
    expect(avatarHue(a.avatar_seed)).toBeLessThan(360);
    expect(avatarHue(a.avatar_seed)).not.toBe(avatarHue(b.avatar_seed));
  });
});

describe('intelligent routing', () => {
  it('routes by intent to the right department', () => {
    const profiles = ROSTER.map((_, i) => ({ agent_id: i + 1, department: CARE_DEPARTMENTS[i % CARE_DEPARTMENTS.length].name, languages: ['en'] }));
    const r = routeCustomerMessage({ message: 'Where is my order?', language: 'en', region: 'Lagos', priority: 'NORMAL', agentLoads: {}, profiles });
    expect(r.department).toBe('Order Support');
    expect(r.agentId).not.toBeNull();
    expect(r.confidence).toBeGreaterThan(50);
  });
  it('visual + payment + vendor routing', () => {
    const profiles = ROSTER.map((_, i) => ({ agent_id: i + 1, department: CARE_DEPARTMENTS[i % CARE_DEPARTMENTS.length].name, languages: ['en'] }));
    expect(routeCustomerMessage({ message: 'find me a dress like this picture', language: 'en', region: '', priority: 'NORMAL', agentLoads: {}, profiles }).department).toBe('Product Specialists');
    expect(routeCustomerMessage({ message: 'my gift card payment failed', language: 'en', region: '', priority: 'NORMAL', agentLoads: {}, profiles }).department).toBe('Payment Support');
    expect(routeCustomerMessage({ message: 'i want to become a vendor', language: 'en', region: '', priority: 'NORMAL', agentLoads: {}, profiles }).department).toBe('Vendor Support');
    expect(routeCustomerMessage({ message: 'hello', language: 'en', region: '', priority: 'NORMAL', agentLoads: {}, profiles }).agentId).toBeNull();
  });
  it('language preference + load balancing pick the lightest qualified agent', () => {
    const profiles = ROSTER.map((_, i) => ({ agent_id: i + 1, department: 'Payment Support', languages: i % 2 ? ['en'] : ['en', 'ha'] }));
    const loads = { 1: 9, 2: 1 };
    const r = routeCustomerMessage({ message: 'payment failed, need help in hausa', language: 'ha', region: '', priority: 'NORMAL', agentLoads: loads, profiles });
    expect(r.department).toBe('Payment Support');
    expect(r.reasons.join(' ')).toContain('language ha matched');
    expect(r.agentId).toBe(3); // lightest load among ha-speaking (agent 1 load 9, agent 3 load 0)
  });
  it('loadBalancing overflow', () => {
    expect(loadBalancing([{ agentId: 1, load: 9 }, { agentId: 2, load: 2 }], [1, 2], 10)).toEqual({ agentId: 2, overflow: false });
    expect(loadBalancing([{ agentId: 1, load: 12 }, { agentId: 2, load: 11 }], [1, 2], 10).overflow).toBe(true);
  });
});

describe('visual discovery + natural filters', () => {
  it('parseNaturalFilters translates NL to structured filters', () => {
    expect(parseNaturalFilters('show me options under ₦50,000')).toEqual({ maxPrice: 50000 });
    expect(parseNaturalFilters('find this in black')).toEqual({ color: 'black' });
    expect(parseNaturalFilters('only in lagos please')).toEqual({ location: 'lagos' });
    expect(parseNaturalFilters('something cheaper')).toEqual({ cheaper: true });
    expect(parseNaturalFilters('premium alternative')).toEqual({ premium: true });
    expect(parseNaturalFilters('4 stars or more')).toEqual({ minRating: 4 });
  });
  it('visualDiscoveryConversational ranks with match types + narration', () => {
    const emb = [1, 0, 0, 0];
    const candidates = [
      { product_id: 1, name: 'A', embedding: [1, 0, 0, 0], price: 45000, color: 'black', vendor: 'V1', location: 'Lagos', rating: 4.6 },
      { product_id: 2, name: 'B', embedding: [0.6, 0.4, 0, 0], price: 18000, color: 'white', vendor: 'V2', location: 'Lagos', rating: 4.3 },
      { product_id: 3, name: 'C', embedding: [0.9, 0.1, 0, 0], price: 98000, color: 'brown', vendor: 'V3', location: 'Abuja', rating: 4.8 },
    ];
    const r = visualDiscoveryConversational(emb, candidates, { cheaper: true });
    expect(r.ranked[0].product_id).toBe(1);
    expect(r.ranked.map(x => x.matchType)).toEqual(expect.arrayContaining(['cheaper']));
    expect(r.ranked.find(x => x.product_id === 3)?.matchType).toBe('premium'); // above budget flips premium under cheaper filter
    const prem = visualDiscoveryConversational(emb, candidates, { premium: true });
    expect(prem.ranked.find(x => x.product_id === 3)?.matchType).toBe('premium');
    expect(r.narration).toContain('closest visual match');
    const filtered = visualDiscoveryConversational(emb, candidates, { maxPrice: 20000 });
    expect(filtered.ranked[0].price).toBeLessThanOrEqual(20000);
  });
});

describe('escalation + supervision + memory', () => {
  it('buildEscalationCase includes history + references + recommended action', () => {
    const c = buildEscalationCase({ reason: 'FINANCIAL_DISPUTE', messages: [{ from: 'customer', text: 'refund me' }], customer: { id: 1 }, references: { order: 'O1' }, aiAnalysis: { confidence: 30 } });
    expect(c.conversation_history).toHaveLength(1);
    expect(c.recommended_action).toContain('Dispute');
    expect(buildEscalationCase({ reason: 'FRAUD_SUSPECTED', messages: [] }).recommended_action).toContain('Fraud Engine');
    expect(buildEscalationCase({ reason: 'HUMAN_REQUESTED', messages: [] }).recommended_action).toContain('human');
  });
  it('supervisorMonitor catches hallucinations + policy violations + repeated failures', () => {
    const ok = supervisorMonitor('Your order is out for delivery', { bannedTerms: [], humanClaims: [] }, 0);
    expect(ok.pass).toBe(true);
    const bad = supervisorMonitor('I am a real human and I packed your order myself', { humanClaims: ['i am a real human', 'i packed your order'] }, 0);
    expect(bad.pass).toBe(false);
    expect(bad.events.some(e => e.event === 'HALLUCINATION')).toBe(true);
    const banned = supervisorMonitor('guaranteed 100% refund for everyone', { bannedTerms: ['guaranteed'] }, 0);
    expect(banned.events[0].event).toBe('QUALITY_VIOLATION');
    const rep = supervisorMonitor('ok', {}, 4);
    expect(rep.events.some(e => e.event === 'REPEATED_FAILURE')).toBe(true);
  });
  it('conversationContinuity summarizes topics', () => {
    const c = conversationContinuity([{ text: 'where is my order' }, { text: 'also gift card payment' }]);
    expect(c.intentHints).toContain('order');
    expect(c.intentHints).toContain('gift card');
    expect(c.topics).toContain('Order Support');
  });
  it('performanceMetrics aggregates', () => {
    const m = performanceMetrics([
      { conversations: 10, resolution_rate: 90, escalation_rate: 5, csat: 4.5, avg_response_ms: 1200, recommendation_conversion: 30, click_through: 40, purchase_conversion: 12, refund_resolution: 95, accuracy: 92 },
      { conversations: 8, resolution_rate: 80, escalation_rate: 10, csat: 4.0, avg_response_ms: 2000, recommendation_conversion: 20, click_through: 30, purchase_conversion: 8, refund_resolution: 90, accuracy: 85 },
    ]);
    expect(m.avgResolution).toBe(85);
    expect(m.avgCsat).toBe(4.25);
    expect(m.avgResponseMs).toBe(1600);
    expect(m.overall).toBeGreaterThan(70);
    expect(performanceMetrics([]).overall).toBe(0);
  });
});
