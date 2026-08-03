import { describe, it, expect } from 'vitest';
import { availableStock } from '../src/services/warehouse.service.js';
import { validateCredit } from '../src/services/b2b.service.js';
import { validateWorkflowNodes } from '../src/services/workflow.service.js';
import { generateApiKey, hashApiKey, apiKeyPrefix, signWebhook } from '../src/services/developerPlatform.service.js';

describe('warehouse: available stock', () => {
  it('subtracts reserved from quantity', () => { expect(availableStock(100, 30)).toBe(70); });
  it('floors at 0', () => { expect(availableStock(50, 100)).toBe(0); });
  it('handles zero reserved', () => { expect(availableStock(100, 0)).toBe(100); });
});

describe('b2b: credit validation', () => {
  it('approves within limit', () => {
    const r = validateCredit(30000, 20000, 100000);
    expect(r.ok).toBe(true); expect(r.remaining).toBe(50000);
  });
  it('rejects over limit', () => {
    const r = validateCredit(80000, 30000, 100000);
    expect(r.ok).toBe(false); expect(r.remaining).toBe(0);
  });
  it('exact limit passes', () => {
    expect(validateCredit(50000, 50000, 100000).ok).toBe(true);
  });
});

describe('workflow: node validation', () => {
  it('accepts valid node types', () => {
    expect(validateWorkflowNodes([{ type: 'action' }, { type: 'condition' }]).ok).toBe(true);
  });
  it('rejects empty nodes', () => {
    expect(validateWorkflowNodes([]).ok).toBe(false);
  });
  it('rejects invalid type', () => {
    expect(validateWorkflowNodes([{ type: 'bogus' }]).ok).toBe(false);
  });
});

describe('developer platform: API key + webhook', () => {
  it('generates wmck_-prefixed key', () => {
    const key = generateApiKey();
    expect(key).toMatch(/^wmck_[0-9a-f]{48}$/);
  });
  it('hashes deterministically', () => {
    const key = 'wmck_test123';
    expect(hashApiKey(key)).toBe(hashApiKey(key));
    expect(hashApiKey(key)).toHaveLength(64); // sha256 hex
  });
  it('prefix is first 12 chars', () => {
    expect(apiKeyPrefix('wmck_abcdef123456')).toBe('wmck_abcdef1');
  });
  it('webhook signature is deterministic + 64 hex', () => {
    const sig = signWebhook('{"test":true}', 'secret123');
    expect(sig).toHaveLength(64);
    expect(sig).toBe(signWebhook('{"test":true}', 'secret123'));
    expect(signWebhook('{"test":true}', 'wrong')).not.toBe(sig);
  });
});
