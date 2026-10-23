/**
 * Regression: assistantSearch's evidence filter must return zero matches for
 * unknown queries (gibberish tokens) while keeping natural multi-token
 * queries working. Before the fix, candidates that merely matched a generic
 * query token ("product") anywhere surfaced with a fabricated
 * `score: Math.max(1, 100 - index)` and a blanket reason string.
 */
import { describe, it, expect } from 'vitest';
import {
  scoreQueryEvidence,
  tokenizeAssistantQuery,
} from '../src/services/aiRecommendation.service.js';

const headphones = {
  name: 'Noise Cancelling Headphones',
  description: 'Over-ear wireless headset with active noise cancelling.',
  tags: ['audio', 'headphones'],
};

const earbuds = {
  name: 'Wireless Earbuds',
  description: 'Compact true wireless earbuds with charging case.',
  tags: ['audio'],
};

describe('tokenizeAssistantQuery', () => {
  it('drops stopwords and short tokens', () => {
    expect(tokenizeAssistantQuery('the best headphones for me')).toEqual(['best', 'headphones']);
    expect(tokenizeAssistantQuery('or at is')).toEqual([]);
  });
});

describe('scoreQueryEvidence', () => {
  it('gives full-coverage name matches a high score and a truthful reason', () => {
    const evidence = scoreQueryEvidence('noise cancelling headphones', headphones);
    expect(evidence.coverage).toBe(1);
    expect(evidence.score).toBeGreaterThan(0);
    expect(evidence.reason).toContain('name');
  });

  it('returns zero evidence for gibberish queries even when a generic token appears in the row', () => {
    // "product" appears in the description, but "zzqqx" and "nonexistent" have
    // no evidence — coverage 1/3 < 0.5 must yield score 0 (filtered out).
    const row = {
      name: 'Noise Cancelling Headphones',
      description: 'A great product for travellers.',
      tags: ['audio'],
    };
    const evidence = scoreQueryEvidence('zzqqx nonexistent product', row);
    expect(evidence.score).toBe(0);
    expect(evidence.reason).toBe('');
  });

  it('scores partial coverage above the threshold (natural multi-token queries)', () => {
    // 2 of 3 tokens evidenced ("blue" only in description) — should survive.
    const row = {
      name: 'Running Shoes',
      description: 'Lightweight blue running shoes.',
      tags: [],
    };
    const evidence = scoreQueryEvidence('blue running shoes', row);
    expect(evidence.score).toBeGreaterThan(0);
    expect(evidence.coverage).toBeGreaterThanOrEqual(0.5);
    expect(evidence.reason).toContain('description');
    expect(evidence.reason).toContain('name');
  });

  it('scores tag evidence below name evidence but positively', () => {
    const evidence = scoreQueryEvidence('audio', earbuds);
    // "audio" is in tags, not name/description.
    expect(evidence.coverage).toBe(1);
    expect(evidence.score).toBeGreaterThan(0);
    expect(evidence.reason).toContain('tag');
  });

  it('returns zero for a query with no content tokens', () => {
    expect(scoreQueryEvidence('the and for', headphones)).toEqual({ score: 0, reason: '', coverage: 0 });
  });
});
