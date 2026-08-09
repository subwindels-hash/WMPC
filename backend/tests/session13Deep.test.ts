import { describe, it, expect } from 'vitest';
import { canTransitionCall } from '../src/services/securityComm.service.js';
import { canTransitionAgent, predictAttackScore } from '../src/services/aiSOC.service.js';
import { SECURITY_CONFIG_KEYS, validateSecurityConfig, buildSitemapUrls } from '../src/services/seoIntelligence.service.js';

// ============================================================
// Session 13 Deep Batch 2 — Step 126/127/128 spec-completion tests
// Pure helpers only, no DB. Covers the call lifecycle state machine,
// AI-SOC dynamic agent lifecycle, attack-prediction scoring, the
// security-config validation gate, and the sitemap URL builder.
// ============================================================

describe('step 126: call lifecycle state machine', () => {
  it('allows RINGING → ACTIVE/ENDED/MISSED/REJECTED', () => {
    expect(canTransitionCall('RINGING', 'ACTIVE')).toBe(true);
    expect(canTransitionCall('RINGING', 'ENDED')).toBe(true);
    expect(canTransitionCall('RINGING', 'MISSED')).toBe(true);
    expect(canTransitionCall('RINGING', 'REJECTED')).toBe(true);
  });

  it('allows only ACTIVE → ENDED', () => {
    expect(canTransitionCall('ACTIVE', 'ENDED')).toBe(true);
    expect(canTransitionCall('ACTIVE', 'MISSED')).toBe(false);
  });

  it('treats terminal states as terminal', () => {
    expect(canTransitionCall('ENDED', 'ACTIVE')).toBe(false);
    expect(canTransitionCall('MISSED', 'RINGING')).toBe(false);
    expect(canTransitionCall('REJECTED', 'ACTIVE')).toBe(false);
  });
});

describe('step 127: AI-SOC agent lifecycle', () => {
  it('spawns → active → retired, never backwards', () => {
    expect(canTransitionAgent('SPAWNED', 'ACTIVE')).toBe(true);
    expect(canTransitionAgent('SPAWNED', 'RETIRED')).toBe(true);
    expect(canTransitionAgent('ACTIVE', 'RETIRED')).toBe(true);
    expect(canTransitionAgent('ACTIVE', 'SPAWNED')).toBe(false);
    expect(canTransitionAgent('RETIRED', 'ACTIVE')).toBe(false);
    expect(canTransitionAgent('RETIRED', 'SPAWNED')).toBe(false);
  });
});

describe('step 127: attack prediction scoring', () => {
  it('scores clean signals low with low confidence', () => {
    const r = predictAttackScore({ failedLogins: 0, fraudAlerts: 0, anomalousBehavior: 0, deviceRisk: 0, priorAttacks: 0 });
    expect(r.attackProbability).toBe(0);
    expect(r.riskScore).toBe(0);
    expect(r.severity).toBe('LOW');
  });

  it('escalates with fraud alerts + failed logins + anomaly', () => {
    const r = predictAttackScore({ failedLogins: 3, fraudAlerts: 1, anomalousBehavior: 0.7, deviceRisk: 50, priorAttacks: 0 });
    expect(r.attackProbability).toBeGreaterThan(60);
    expect(r.severity).toBe('HIGH');
    expect(r.riskScore).toBeGreaterThanOrEqual(r.attackProbability * 0.8);
  });

  it('caps probability/risk at 100 and confidence at 95', () => {
    const r = predictAttackScore({ failedLogins: 50, fraudAlerts: 50, anomalousBehavior: 1, deviceRisk: 100, priorAttacks: 50 });
    expect(r.attackProbability).toBeLessThanOrEqual(100);
    expect(r.riskScore).toBeLessThanOrEqual(100);
    expect(r.confidence).toBeLessThanOrEqual(95);
    expect(r.severity).toBe('CRITICAL');
  });

  it('never produces negative scores', () => {
    const r = predictAttackScore({ failedLogins: 0, fraudAlerts: 0, anomalousBehavior: 0, deviceRisk: 0, priorAttacks: 0 });
    expect(r.attackProbability).toBeGreaterThanOrEqual(0);
    expect(r.riskScore).toBeGreaterThanOrEqual(0);
  });
});

describe('step 128: security configuration gate', () => {
  it('accepts only documented keys', () => {
    expect(SECURITY_CONFIG_KEYS).toContain('security_headers_enabled');
    expect(SECURITY_CONFIG_KEYS).toContain('mfa_policy');
    expect(SECURITY_CONFIG_KEYS).toContain('maintenance_mode');
  });

  it('validates booleans and positive numbers, rejects everything else', () => {
    expect(validateSecurityConfig('waf_enabled', true)).toBe(true);
    expect(validateSecurityConfig('jwt_rotation_days', 30)).toBe(true);
    expect(validateSecurityConfig('waf_enabled', 'yes')).toBe(false);
    expect(validateSecurityConfig('jwt_rotation_days', -5)).toBe(false);
    expect(validateSecurityConfig('unknown_key', true)).toBe(false);
    expect(validateSecurityConfig('maintenance_mode', 0)).toBe(false);
  });
});

describe('step 128: sitemap URL builder', () => {
  it('builds product + static URLs under a base', () => {
    const urls = buildSitemapUrls('https://wmpc.example', [{ id: 1, slug: 'phone' }], ['store', '/blog']);
    expect(urls).toContain('https://wmpc.example/store');
    expect(urls).toContain('https://wmpc.example/blog');
    expect(urls).toContain('https://wmpc.example/products/1-phone');
  });

  it('dedupes and strips trailing slashes', () => {
    const urls = buildSitemapUrls('https://wmpc.example/', [{ id: 1, slug: 'x' }], ['store', 'store']);
    expect(urls.filter((u) => u === 'https://wmpc.example/store')).toHaveLength(1);
    expect(urls.some((u) => u.includes('//store'))).toBe(false);
  });
});
