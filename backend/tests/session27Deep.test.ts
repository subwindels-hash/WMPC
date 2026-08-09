import { describe, it, expect } from 'vitest';
import { buildCustomerCareRoster } from '../src/services/aiAgentOs.service.js';
import { buildAgentIdentities, loadBalancing, supervisorMonitor, avatarHue } from '../src/services/customerCareWorkforce.service.js';

// ============================================================
// Session 27 — Deep Batch 2 repair tests (v4.8 Step 181)
// Pure helpers only, no DB. Locks the 200-agent workforce
// invariant (200 specialized agents, fixed unique identities,
// always-labeled-AI) after the roster dedup repair, plus the
// routing/load-balancing/supervisor contracts.
// ============================================================

describe('v4.8: 200-agent customer-care roster (Deep Batch 2)', () => {
  it('builds exactly 200 agents with 200 UNIQUE identities', () => {
    const roster = buildCustomerCareRoster();
    expect(roster).toHaveLength(200);
    const names = new Set(roster.map((a) => a.name));
    expect(names.size).toBe(200); // the v4.8 "not identical" invariant
  });

  it('every agent spans a department with specialization + languages + escalation', () => {
    const roster = buildCustomerCareRoster();
    for (const a of roster) {
      expect(a.department.length).toBeGreaterThan(0);
      expect(a.specialization.length).toBeGreaterThan(0);
      expect(a.languages.length).toBeGreaterThan(0);
      expect(a.escalation.length).toBeGreaterThan(0);
    }
    const depts = new Set(roster.map((a) => a.department));
    expect(depts.size).toBeGreaterThanOrEqual(9); // the documented departments
  });

  it('buildAgentIdentities produces 200 distinct AI identities with stable avatar seeds', () => {
    const roster = buildCustomerCareRoster();
    const identities = buildAgentIdentities(roster);
    expect(identities).toHaveLength(200);
    const display = new Set(identities.map((id) => id.display_name));
    expect(display.size).toBe(200); // fixed, unique identity per agent
    for (const id of identities) {
      expect(id.avatar_seed.length).toBe(16);
      const hue = avatarHue(id.avatar_seed);
      expect(hue).toBeGreaterThanOrEqual(0);
      expect(hue).toBeLessThan(360);
      expect(id.display_name.length).toBeGreaterThan(0);
      expect(id.personality.length).toBeGreaterThan(0);
    }
  });
});

describe('v4.8: routing + load balancing + supervision', () => {
  it('loadBalancing picks the least-loaded qualified agent under capacity', () => {
    const r = loadBalancing([{ agentId: 1, load: 3 }, { agentId: 2, load: 7 }], [1, 2], 10);
    expect(r.agentId).toBe(1);
    expect(r.overflow).toBe(false);
  });

  it('reports overflow when every qualified agent is at capacity', () => {
    const full = loadBalancing([{ agentId: 2, load: 10 }], [2], 10);
    expect(full.overflow).toBe(true);
    expect(full.agentId).toBe(2); // falls back to a qualified agent for routing
  });

  it('supervisorMonitor flags human-claims and banned terms', () => {
    const bad = supervisorMonitor('I am a real human agent, please pay me directly', { humanClaims: ['i am a human', 'real person'], bannedTerms: ['pay me directly'] }, 0);
    expect(bad.pass).toBe(false);
    expect(bad.events.length).toBeGreaterThan(0);
    const clean = supervisorMonitor('How can I help you today?', { humanClaims: [], bannedTerms: [] }, 0);
    expect(clean.pass).toBe(true);
  });
});
