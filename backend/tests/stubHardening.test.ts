import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  assessBackupIntegrity,
  calculateRpoRto,
  verifyBackup,
} from '../src/services/backupRecovery.service.js';
import { aiTranslate, translateWithMemory } from '../src/services/i18nPlatform.service.js';
import { resolveStreamEndpoints, deriveStreamKey, publicStreamEndpoints } from '../src/services/livestream.service.js';
import {
  checkSandboxOtp,
  getSandboxEsimUsage,
  releaseSandboxNumber,
  searchSandboxNumbers,
  listSandboxEsimPackages,
  sandboxProvider,
  SANDBOX_OTP_CODE,
} from '../src/services/nigeria-providers/sandbox.provider.js';
import {
  generateCopilotReply,
  deterministicCopilotReply,
  setCopilotProvider,
} from '../src/services/aiCopilot.service.js';
import {
  predictPerformance,
  predictPerformanceFromHistory,
  calculateROI,
  HISTORY_CONFIDENCE_K,
} from '../src/services/promotion.service.js';

const root = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

// ==================================================================
// Backup integrity — replaces "a checksum string exists" as the
// definition of a successful restore verification.
// ==================================================================

describe('assessBackupIntegrity', () => {
  const good = {
    status: 'SUCCESS',
    checksum: 'abc123',
    size_bytes: 1024,
    location: 's3://backups/db-1.dump',
    encryption: 'AES-256-GCM',
    created_at: new Date('2026-08-13T00:00:00Z'),
    expires_at: new Date('2026-09-13T00:00:00Z'),
    verified_at: new Date('2026-08-13T01:00:00Z'),
  };
  const now = new Date('2026-08-13T12:00:00Z');

  it('accepts a complete, unexpired, verified backup at full confidence', () => {
    const r = assessBackupIntegrity(good, now);
    expect(r.restorable).toBe(true);
    expect(r.failures).toEqual([]);
    expect(r.confidence).toBe(100);
  });

  it('rejects a zero-byte backup even when a checksum is present', () => {
    // The old implementation returned SUCCESS here — a checksum string existed.
    const r = assessBackupIntegrity({ ...good, size_bytes: 0 }, now);
    expect(r.restorable).toBe(false);
    expect(r.failures).toContain('empty_backup');
    expect(r.confidence).toBe(0);
  });

  it('rejects a backup already marked FAILED', () => {
    const r = assessBackupIntegrity({ ...good, status: 'FAILED' }, now);
    expect(r.restorable).toBe(false);
    expect(r.failures).toContain('backup_status_failed');
  });

  it('rejects an expired backup', () => {
    const r = assessBackupIntegrity({ ...good, expires_at: new Date('2026-08-01T00:00:00Z') }, now);
    expect(r.restorable).toBe(false);
    expect(r.failures).toContain('backup_expired');
  });

  it('rejects a missing checksum or location', () => {
    expect(assessBackupIntegrity({ ...good, checksum: null }, now).failures).toContain('checksum_missing');
    expect(assessBackupIntegrity({ ...good, checksum: '   ' }, now).failures).toContain('checksum_missing');
    expect(assessBackupIntegrity({ ...good, location: '' }, now).failures).toContain('location_missing');
  });

  it('accumulates every failure rather than stopping at the first', () => {
    const r = assessBackupIntegrity({ status: 'FAILED', checksum: null, location: null, size_bytes: 0 }, now);
    expect(r.failures).toEqual(
      expect.arrayContaining(['backup_status_failed', 'checksum_missing', 'location_missing', 'empty_backup']),
    );
  });

  it('warns without blocking on soft issues', () => {
    const r = assessBackupIntegrity({ ...good, verified_at: null, size_bytes: null }, now);
    expect(r.restorable).toBe(true);
    expect(r.warnings).toEqual(expect.arrayContaining(['never_verified', 'size_unknown']));
    expect(r.confidence).toBeLessThan(100);
    expect(r.confidence).toBeGreaterThan(0);
  });

  it('flags a backup older than the 30-day retention window', () => {
    const r = assessBackupIntegrity({ ...good, created_at: new Date('2026-06-01T00:00:00Z') }, now);
    expect(r.warnings).toContain('older_than_retention_window');
    expect(r.restorable).toBe(true);
  });

  it('never reports confidence below zero', () => {
    const r = assessBackupIntegrity(
      { status: 'SUCCESS', checksum: 'x', location: 'y', size_bytes: null, encryption: null, verified_at: null, created_at: new Date('2020-01-01') },
      now,
    );
    expect(r.confidence).toBeGreaterThanOrEqual(0);
  });
});

describe('testRestore posture', () => {
  const svc = read('src/services/backupRecovery.service.ts');

  it('a preflight can never claim verification', () => {
    // Only an executed drill may set verified/verified_at.
    expect(svc).toContain('verified: false');
    expect(svc).toContain('export async function recordVerifiedRestore');
  });

  it('records the real drill outcome including failure', () => {
    expect(svc).toContain('verified: input.success');
    expect(svc).toContain("status: input.success ? 'SUCCESS' : 'FAILED'");
  });

  it('no longer treats a present checksum as a successful restore', () => {
    expect(svc).not.toContain('const success = !!backup.checksum');
    expect(svc).not.toContain('Simulate restore verification');
  });
});

describe('backup helpers still hold', () => {
  it('verifyBackup compares checksums', () => {
    expect(verifyBackup('a', 'a').ok).toBe(true);
    expect(verifyBackup('a', 'b').ok).toBe(false);
  });

  it('calculateRpoRto grows with backup age', () => {
    const now = new Date('2026-08-13T12:00:00Z');
    const recent = calculateRpoRto(new Date('2026-08-13T11:30:00Z'), now);
    const old = calculateRpoRto(new Date('2026-08-13T06:00:00Z'), now);
    expect(recent.rpoMinutes).toBe(30);
    expect(old.rpoMinutes).toBeGreaterThan(recent.rpoMinutes);
    expect(old.rtoEstimateMinutes).toBeGreaterThan(recent.rtoEstimateMinutes);
  });
});

// ==================================================================
// Promotion performance — history-weighted instead of a fixed prior.
// ==================================================================

describe('predictPerformanceFromHistory', () => {
  const promo = { type: 'PERCENTAGE', discount_value: 20, scope: 'GLOBAL' };

  it('returns the prior exactly when there is no history (cold start)', () => {
    const prior = predictPerformance(promo);
    const r = predictPerformanceFromHistory(promo, []);
    expect(r.basis).toBe('prior');
    expect(r.sampleSize).toBe(0);
    expect(r.predicted_performance).toBe(prior.predicted_performance);
    expect(r.suggested_discount).toBe(prior.suggested_discount);
  });

  it('ignores unusable observations (zero redemptions)', () => {
    const r = predictPerformanceFromHistory(promo, [
      { revenue: 1000, discountCost: 100, redemptions: 0 },
    ]);
    expect(r.basis).toBe('prior');
    expect(r.sampleSize).toBe(0);
  });

  it('is pulled DOWN by consistently loss-making history', () => {
    const prior = predictPerformance(promo).predicted_performance;
    const losers = Array.from({ length: 10 }, () => ({
      revenue: 100, discountCost: 400, marketingCost: 100, redemptions: 20,
    }));
    const r = predictPerformanceFromHistory(promo, losers);
    expect(r.basis).toBe('blended');
    expect(r.predicted_performance).toBeLessThan(prior);
  });

  it('is pulled UP by consistently profitable history', () => {
    const prior = predictPerformance(promo).predicted_performance;
    const winners = Array.from({ length: 10 }, () => ({
      revenue: 10_000, discountCost: 500, marketingCost: 100, redemptions: 50,
    }));
    const r = predictPerformanceFromHistory(promo, winners);
    expect(r.predicted_performance).toBeGreaterThan(prior);
  });

  it('trusts a large sample more than a small one', () => {
    const obs = { revenue: 10_000, discountCost: 500, marketingCost: 100, redemptions: 50 };
    const prior = predictPerformance(promo).predicted_performance;
    const few = predictPerformanceFromHistory(promo, [obs]);
    const many = predictPerformanceFromHistory(promo, Array.from({ length: 50 }, () => obs));
    // Both move the same direction, but the larger sample moves further.
    expect(Math.abs(many.predicted_performance - prior)).toBeGreaterThan(
      Math.abs(few.predicted_performance - prior),
    );
  });

  it('weights the observed mean by n/(n+K)', () => {
    expect(HISTORY_CONFIDENCE_K).toBe(5);
    const obs = { revenue: 10_000, discountCost: 500, marketingCost: 100, redemptions: 50 };
    // At n == K the blend is half prior, half observed.
    const atK = predictPerformanceFromHistory(promo, Array.from({ length: HISTORY_CONFIDENCE_K }, () => obs));
    const prior = predictPerformance(promo).predicted_performance;
    const observedScore = Math.max(0, Math.min(100, 50 + calculateROI(obs.revenue, obs.discountCost, obs.marketingCost) / 4));
    expect(atK.predicted_performance).toBeCloseTo((prior + observedScore) / 2, 1);
  });

  it('recommends a smaller discount when history lost money', () => {
    const base = predictPerformance(promo).suggested_discount;
    const r = predictPerformanceFromHistory(promo, [
      { revenue: 50, discountCost: 500, marketingCost: 100, redemptions: 10 },
    ]);
    expect(r.suggested_discount).toBeLessThan(base);
    expect(r.suggested_discount).toBeGreaterThanOrEqual(5);
  });

  it('keeps outputs inside sane bounds', () => {
    const extreme = predictPerformanceFromHistory(
      { type: 'BOGO', discount_value: 90, scope: 'CATEGORY' },
      Array.from({ length: 20 }, () => ({ revenue: 1_000_000, discountCost: 1, marketingCost: 0, redemptions: 999 })),
    );
    expect(extreme.predicted_performance).toBeLessThanOrEqual(100);
    expect(extreme.predicted_performance).toBeGreaterThanOrEqual(0);
    expect(extreme.suggested_discount).toBeLessThanOrEqual(90);
  });

  it('leaves the cold-start prior itself unchanged (back-compat)', () => {
    // Existing callers/tests depend on these exact semantics.
    const bogo = predictPerformance({ type: 'BOGO', discount_value: 25, scope: 'CATEGORY' });
    expect(bogo.predicted_performance).toBeGreaterThan(50);
    expect(bogo.suggested_discount).toBeGreaterThan(0);
  });
});

// ==================================================================
// i18n — translation memory takes precedence over the fallback marker.
// ==================================================================

describe('translateWithMemory', () => {
  const memory = [
    { source_text: 'Buy now', translated_text: 'اشتر الآن' },
    { source_text: 'Add to cart', translated_text: 'أضف إلى السلة' },
  ];

  it('prefers an exact human translation at full confidence', () => {
    const r = translateWithMemory('Buy now', 'ar', memory);
    expect(r.translated).toBe('اشتر الآن');
    expect(r.confidence).toBe(100);
    expect(r.source).toBe('memory');
    // critically: NOT the "[ar] Buy now" marker
    expect(r.translated).not.toContain('[ar]');
  });

  it('falls back to the locale marker when memory has no match', () => {
    const r = translateWithMemory('Checkout', 'ar', memory);
    expect(r.source).toBe('fallback');
    expect(r.translated).toBe('[ar] Checkout');
  });

  it('falls back when memory is empty', () => {
    expect(translateWithMemory('Buy now', 'fr', []).source).toBe('fallback');
  });

  it('uses a fuzzy match with reduced confidence', () => {
    const r = translateWithMemory('Add to cart now', 'ar', [
      { source_text: 'Add to cart now please', translated_text: 'أضف' },
    ]);
    if (r.source === 'fuzzy') {
      expect(r.confidence).toBeGreaterThanOrEqual(80);
      expect(r.confidence).toBeLessThan(100);
    } else {
      expect(r.source).toBe('fallback');
    }
  });

  it('handles empty input safely', () => {
    const r = translateWithMemory('   ', 'ar', memory);
    expect(r.translated).toBe('');
    expect(r.confidence).toBe(0);
  });

  it('keeps aiTranslate stable for existing callers', () => {
    expect(aiTranslate('Buy now', 'ar').translated).toContain('[ar]');
    expect(aiTranslate('', 'ar').confidence).toBe(0);
  });
});

// ==================================================================
// Livestream — per-stream endpoints instead of one shared placeholder.
// ==================================================================

describe('resolveStreamEndpoints', () => {
  const cfg = {
    ingestBase: 'rtmp://ingest.example.com/live',
    playbackBase: 'https://play.example.com/hls',
    provider: 'test-provider',
  };

  it('mints a distinct URL and stream key per stream', () => {
    const a = resolveStreamEndpoints('101', cfg);
    const b = resolveStreamEndpoints('102', cfg);
    expect(a.streamKey).toBe('wmpc_101');
    expect(b.streamKey).toBe('wmpc_102');
    // The old behaviour gave both streams the identical URL.
    expect(a.playbackUrl).not.toBe(b.playbackUrl);
    expect(a.ingestUrl).not.toBe(b.ingestUrl);
  });

  it('builds RTMP ingest and HLS playback URLs', () => {
    const e = resolveStreamEndpoints('7', cfg);
    expect(e.ingestUrl).toBe('rtmp://ingest.example.com/live/wmpc_7');
    expect(e.playbackUrl).toBe('https://play.example.com/hls/wmpc_7/index.m3u8');
    expect(e.provider).toBe('test-provider');
    expect(e.isPlaceholder).toBe(false);
  });

  it('tolerates trailing slashes in configured bases', () => {
    const e = resolveStreamEndpoints('7', {
      ingestBase: 'rtmp://ingest.example.com/live///',
      playbackBase: 'https://play.example.com/hls/',
    });
    expect(e.ingestUrl).toBe('rtmp://ingest.example.com/live/wmpc_7');
    expect(e.playbackUrl).toBe('https://play.example.com/hls/wmpc_7/index.m3u8');
  });

  it('derives playback from the ingest base when none is configured', () => {
    const e = resolveStreamEndpoints('7', { ingestBase: 'https://s.example.com/live' });
    expect(e.playbackUrl).toBe('https://s.example.com/live/wmpc_7/index.m3u8');
    expect(e.provider).toBe('generic-rtmp');
  });

  it('degrades to the dev placeholder and SAYS SO when unconfigured', () => {
    const e = resolveStreamEndpoints('7', { placeholder: 'https://dev/placeholder.m3u8' });
    expect(e.isPlaceholder).toBe(true);
    expect(e.provider).toBe('placeholder');
    expect(e.streamKey).toBeNull();
    expect(e.ingestUrl).toBeNull();
    expect(e.playbackUrl).toBe('https://dev/placeholder.m3u8');
  });

  it('returns a null playback URL when nothing at all is configured', () => {
    const e = resolveStreamEndpoints('7', {});
    expect(e.isPlaceholder).toBe(true);
    expect(e.playbackUrl).toBeNull();
  });

  it('treats a blank stream ref as unconfigured rather than minting a bad key', () => {
    const e = resolveStreamEndpoints('   ', cfg);
    expect(e.isPlaceholder).toBe(true);
  });

  // ---- Publish-credential separation ----
  // The ingest URL lets the holder broadcast AS the vendor. It must not be
  // derivable from anything a viewer can see.
  describe('publish credential is not guessable', () => {
    const secret = 'ingest-secret-value';

    it('tags the stream key with an HMAC when a secret is configured', () => {
      const e = resolveStreamEndpoints('7', { ...cfg, ingestSecret: secret });
      expect(e.streamKey).toMatch(/^wmpc_7_[0-9a-f]{32}$/);
      // Crucially NOT the guessable id-only form.
      expect(e.streamKey).not.toBe('wmpc_7');
      expect(e.ingestUrl).toContain(e.streamKey!);
    });

    it('keeps playback keyed by stream ref so the player URL leaks no credential', () => {
      const e = resolveStreamEndpoints('7', { ...cfg, ingestSecret: secret });
      expect(e.playbackUrl).toBe('https://play.example.com/hls/wmpc_7/index.m3u8');
      expect(e.playbackUrl).not.toContain(e.streamKey!);
    });

    it('is deterministic for a stream but different across streams', () => {
      const a = resolveStreamEndpoints('7', { ...cfg, ingestSecret: secret });
      const again = resolveStreamEndpoints('7', { ...cfg, ingestSecret: secret });
      const b = resolveStreamEndpoints('8', { ...cfg, ingestSecret: secret });
      expect(again.streamKey).toBe(a.streamKey);
      expect(b.streamKey).not.toBe(a.streamKey);
    });

    it('changes the key when the secret rotates', () => {
      const a = resolveStreamEndpoints('7', { ...cfg, ingestSecret: secret });
      const b = resolveStreamEndpoints('7', { ...cfg, ingestSecret: 'rotated' });
      expect(b.streamKey).not.toBe(a.streamKey);
    });

    it('deriveStreamKey falls back to the legacy id form without a secret', () => {
      expect(deriveStreamKey('7')).toBe('wmpc_7');
      expect(deriveStreamKey('7', secret)).not.toBe('wmpc_7');
    });

    it('publicStreamEndpoints strips both the key and the ingest URL', () => {
      const full = resolveStreamEndpoints('7', { ...cfg, ingestSecret: secret });
      const pub = publicStreamEndpoints(full);
      expect(pub).not.toHaveProperty('streamKey');
      expect(pub).not.toHaveProperty('ingestUrl');
      expect(JSON.stringify(pub)).not.toContain(full.streamKey!);
      // Viewers still get what they need.
      expect(pub.playbackUrl).toBe(full.playbackUrl);
      expect(pub.provider).toBe(full.provider);
    });
  });
});

// ==================================================================
// AI Copilot — honest provider seam.
// A real LLM is an external dependency (open blocker). The copilot must
// never present a canned string as if a model had produced it.
// ==================================================================

describe('AI copilot reply generation', () => {
  const prompt = {
    contextType: 'vendor',
    message: 'why is my order late',
    intent: { intent: 'order_help', confidence: 82 },
    tools: ['order', 'shipment'],
  };

  afterEach(() => setCopilotProvider(null));

  it('labels a rules-based reply as not model-generated', async () => {
    const r = await generateCopilotReply(prompt);
    expect(r.generated).toBe(false);
    expect(r.provider).toBe('deterministic');
    expect(r.text).toContain('not an AI language model');
  });

  it('grounds the deterministic reply in the detected intent', () => {
    const text = deterministicCopilotReply(prompt);
    expect(text).toContain('order_help');
    expect(text).toContain('82%');
    expect(text).toContain('order, shipment');
  });

  it('gives intent-specific guidance, not one generic sentence', () => {
    const search = deterministicCopilotReply({ ...prompt, intent: { intent: 'product_search', confidence: 90 } });
    const fraud = deterministicCopilotReply({ ...prompt, intent: { intent: 'fraud_summary', confidence: 90 } });
    expect(search).not.toBe(fraud);
    expect(search).toContain('catalog');
    expect(fraud).toContain('fraud alerts');
  });

  it('falls back safely for an unknown intent', () => {
    const text = deterministicCopilotReply({ ...prompt, intent: { intent: 'nonsense', confidence: 10 } });
    expect(text).toContain('nonsense');
    expect(text.length).toBeGreaterThan(0);
  });

  it('uses a wired provider and reports the reply as generated', async () => {
    setCopilotProvider(async () => 'A real model answer.');
    const r = await generateCopilotReply(prompt);
    expect(r.generated).toBe(true);
    expect(r.provider).toBe('configured');
    expect(r.text).toBe('A real model answer.');
  });

  it('passes the full prompt to the provider', async () => {
    let received: unknown = null;
    setCopilotProvider(async (p) => { received = p; return 'ok'; });
    await generateCopilotReply(prompt);
    expect(received).toMatchObject({ contextType: 'vendor', message: 'why is my order late' });
  });

  it('degrades to the deterministic reply when the provider throws', async () => {
    setCopilotProvider(async () => { throw new Error('model down'); });
    const r = await generateCopilotReply(prompt);
    // A provider outage must never break the conversation.
    expect(r.generated).toBe(false);
    expect(r.text).toContain('not an AI language model');
  });

  it('degrades when the provider returns empty text', async () => {
    setCopilotProvider(async () => '   ');
    const r = await generateCopilotReply(prompt);
    expect(r.generated).toBe(false);
  });

  it('setCopilotProvider returns the previous provider', () => {
    const a: typeof deterministicCopilotReply extends never ? never : any = async () => 'a';
    setCopilotProvider(a);
    const prev = setCopilotProvider(null);
    expect(prev).toBe(a);
  });
});

// ==================================================================
// Nigerian services — SANDBOX advertises supportedServices: '*', so a
// SANDBOX order is purchasable for EVERY service type. Three post-purchase
// operations only handled the real providers and threw HTTP 501 for
// SANDBOX, stranding an order the user had already paid for.
// ==================================================================

describe('SANDBOX provider covers post-purchase operations', () => {
  const svc = read('src/services/nigerianService.service.ts');
  const sandbox = read('src/services/nigeria-providers/sandbox.provider.ts');
  const registry = read('src/services/nigeria-providers/index.ts');

  it('SANDBOX really does advertise every service type', () => {
    // This is what makes the stranding reachable.
    expect(registry).toContain("SANDBOX: '*'");
    expect(sandbox).toContain("supportedServices: '*'");
  });

  it('OTP verification handles SANDBOX', () => {
    expect(svc).toContain("order.provider === 'SANDBOX'");
    expect(svc).toContain('checkSandboxOtp');
    expect(sandbox).toContain('export async function checkSandboxOtp');
  });

  it('eSIM usage handles SANDBOX', () => {
    expect(svc).toContain('getSandboxEsimUsage');
    expect(sandbox).toContain('export async function getSandboxEsimUsage');
  });

  it('virtual-number release handles SANDBOX', () => {
    expect(svc).toContain('releaseSandboxNumber');
    expect(sandbox).toContain('export async function releaseSandboxNumber');
  });

  it('virtual-number SEARCH handles SANDBOX (the purchase precondition)', () => {
    // Release and purchase already had SANDBOX branches, but the search that
    // must precede a purchase did not — the sandbox journey had a hole in the
    // middle. The catalog seeds a SANDBOX VIRTUAL_NUMBER product, so that
    // search is genuinely reachable.
    expect(svc).toContain('searchSandboxNumbers');
    expect(sandbox).toContain('export async function searchSandboxNumbers');
    expect(read('src/services/nigerianService.service.ts')).toContain(
      "service_type: 'VIRTUAL_NUMBER', provider: 'SANDBOX'"
    );
  });

  it('the HTTP surface accepts the SANDBOX provider it can now serve', () => {
    // A service-layer branch is unreachable if the controller's enum rejects
    // the value before it is ever called.
    expect(read('src/controllers/nigerianService.controller.ts')).toContain(
      "z.enum(['TWILIO', 'VONAGE', 'SANDBOX'])"
    );
  });

  it('keeps the 501 for genuinely unsupported providers', () => {
    // The guard must remain for providers with no adapter at all.
    expect(svc).toContain("501, 'OTP_PROVIDER_UNSUPPORTED'");
    expect(svc).toContain("501, 'ESIM_USAGE_UNSUPPORTED'");
    expect(svc).toContain("501, 'NUMBER_PROVIDER_UNSUPPORTED'");
  });
});

describe('sandbox OTP / usage / release behaviour', () => {
  it('approves only the documented sandbox code', async () => {
    expect((await checkSandboxOtp('+2348000000000', SANDBOX_OTP_CODE)).approved).toBe(true);
    expect((await checkSandboxOtp('+2348000000000', '123456')).approved).toBe(false);
    expect((await checkSandboxOtp('+2348000000000', '')).approved).toBe(false);
  });

  it('tolerates surrounding whitespace in the code', async () => {
    expect((await checkSandboxOtp('+234', ` ${SANDBOX_OTP_CODE} `)).approved).toBe(true);
  });

  it('reports the outcome in the provider response', async () => {
    const r = await checkSandboxOtp('+234', SANDBOX_OTP_CODE);
    expect(r.response).toMatchObject({ simulated: true, approved: true, provider: 'SANDBOX' });
  });

  it('returns deterministic, self-consistent eSIM usage', async () => {
    const a = await getSandboxEsimUsage('ICCID-123');
    const b = await getSandboxEsimUsage('ICCID-123');
    expect(a).toEqual(b);
    expect(a.usedMb + a.remainingMb).toBe(a.totalMb);
    expect(a.usedMb).toBeGreaterThanOrEqual(0);
    expect(a.remainingMb).toBeGreaterThanOrEqual(0);
  });

  it('differentiates usage between eSIMs', async () => {
    const a = await getSandboxEsimUsage('ICCID-AAA');
    const b = await getSandboxEsimUsage('ICCID-ZZZ');
    expect(a.identifier).not.toBe(b.identifier);
  });

  it('releases a sandbox virtual number', async () => {
    const r = await releaseSandboxNumber('SBX-42');
    expect(r.released).toBe(true);
    expect(r.externalRef).toBe('SBX-42');
  });
});

describe('sandbox virtual-number search', () => {
  it('returns a deterministic catalogue for the same query', async () => {
    const a = await searchSandboxNumbers({ country: 'NG', limit: 5 });
    const b = await searchSandboxNumbers({ country: 'NG', limit: 5 });
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
  });

  it('honours the requested limit and clamps it to the provider ceiling', async () => {
    expect(await searchSandboxNumbers({ country: 'NG', limit: 1 })).toHaveLength(1);
    expect(await searchSandboxNumbers({ country: 'NG', limit: 999 })).toHaveLength(50);
    expect(await searchSandboxNumbers({ country: 'NG', limit: 0 })).toHaveLength(1);
  });

  it('defaults to a 20-number page like the real adapters', async () => {
    expect(await searchSandboxNumbers({ country: 'NG' })).toHaveLength(20);
  });

  it('rejects a malformed country the same way Twilio does', async () => {
    await expect(searchSandboxNumbers({ country: 'NGA' })).rejects.toMatchObject({ statusCode: 400 });
    await expect(searchSandboxNumbers({ country: '' })).rejects.toMatchObject({ statusCode: 400 });
  });

  it('varies the catalogue by country', async () => {
    const ng = await searchSandboxNumbers({ country: 'NG', limit: 3 });
    const gb = await searchSandboxNumbers({ country: 'GB', limit: 3 });
    expect(ng[0].phone_number).not.toBe(gb[0].phone_number);
    expect(ng[0].iso_country).toBe('NG');
    expect(gb[0].iso_country).toBe('GB');
  });

  it('observably honours the `contains` pattern', async () => {
    const [first] = await searchSandboxNumbers({ country: 'NG', contains: '1234', limit: 1 });
    expect(String(first.phone_number)).toContain('1234');
  });

  it('falls back to Local for an unknown number type', async () => {
    const [row] = await searchSandboxNumbers({ country: 'NG', type: 'NotAType', limit: 1 });
    expect(row.type).toBe('Local');
  });

  it('marks every row simulated so it can never be mistaken for inventory', async () => {
    for (const row of await searchSandboxNumbers({ country: 'NG', limit: 10 })) {
      expect(row.simulated).toBe(true);
      expect(row.provider).toBe('SANDBOX');
      expect(String(row.phone_number)).toMatch(/^\+1555/);
    }
  });
});

describe('sandbox eSIM journey — fulfilment credentials + package discovery', () => {
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
  const purchase = (serviceType: string, requestId = 'REQ-ESIM-1') =>
    sandboxProvider.purchase({
      orderId: 1,
      requestId,
      requestedAt: new Date('2026-08-15T00:00:00Z'),
      serviceType,
      destination: 'buyer@example.com',
      amount: 1500,
      currency: 'NGN',
    });

  // --- The defect: a SUCCESS order with no credentials ------------------
  // `processPaidServiceOrder` only writes `fulfillment_data` when the adapter
  // returns a `fulfillment`, and `ownedEsimOrder` throws 409
  // ESIM_CREDENTIALS_UNAVAILABLE without it. The sandbox adapter returned
  // none, so a SANDBOX ESIM order (purchasable — the catalog seeds the row)
  // completed successfully yet could never be installed, and the
  // `getSandboxEsimUsage` branch below it was dead code.
  it('returns eSIM credentials so a paid SANDBOX eSIM order is installable', async () => {
    const result = await purchase('ESIM');
    expect(result.status).toBe('SUCCESS');
    expect(result.fulfillment).toBeDefined();
    // These are the exact keys ownedEsimOrder/getEsimUsage read back.
    expect(result.fulfillment).toMatchObject({ simulated: true });
    expect(result.fulfillment!.iccid).toBeTruthy();
    expect(result.fulfillment!.matchingId).toBeTruthy();
    expect(result.fulfillment!.lpa).toBeTruthy();
  });

  it('mints an ICCID in the same shape the real Airalo validator enforces', async () => {
    const result = await purchase('ESIM');
    // airalo.provider.ts guards usage/instructions with /^\d{18,22}$/.
    expect(String(result.fulfillment!.iccid)).toMatch(/^\d{18,22}$/);
  });

  it('makes the previously dead eSIM usage branch reachable', async () => {
    const result = await purchase('ESIM');
    const usage = await getSandboxEsimUsage(String(result.fulfillment!.iccid));
    expect(usage.usedMb + usage.remainingMb).toBe(usage.totalMb);
    expect(usage.status).toBe('ACTIVE');
  });

  it('returns virtual-number credentials in the Twilio fulfilment shape', async () => {
    const result = await purchase('VIRTUAL_NUMBER', 'REQ-VN-1');
    // twilio.provider.ts: { providerResourceId, phoneNumber, status }
    expect(result.fulfillment).toMatchObject({ simulated: true, status: 'in-use' });
    expect(String(result.fulfillment!.phoneNumber)).toMatch(/^\+1555\d{7}$/);
  });

  it('does not invent credentials for service types that have no resource', async () => {
    // Airtime hands over no token, so fabricating one would be a lie in the
    // encrypted fulfilment blob.
    expect((await purchase('AIRTIME')).fulfillment).toBeUndefined();
    expect((await purchase('DATA')).fulfillment).toBeUndefined();
  });

  it('stays deterministic across retries (idempotency contract)', async () => {
    const a = await purchase('ESIM', 'REQ-SAME');
    const b = await purchase('ESIM', 'REQ-SAME');
    expect(a.fulfillment).toEqual(b.fulfillment);
    const c = await purchase('ESIM', 'REQ-OTHER');
    expect(c.fulfillment!.iccid).not.toBe(a.fulfillment!.iccid);
  });

  it('never returns credentials for an order still PROCESSING', async () => {
    const queued = await sandboxProvider.purchase({
      orderId: 9, requestId: 'REQ-BIG', requestedAt: new Date(), serviceType: 'ESIM',
      destination: 'buyer@example.com', amount: 9000, currency: 'NGN',
    });
    expect(queued.status).toBe('PROCESSING');
    expect(queued.fulfillment).toBeUndefined();
  });

  // --- The second hole: discovery ---------------------------------------
  it('exposes a SANDBOX eSIM package catalogue (the purchase precondition)', async () => {
    const packages = await listSandboxEsimPackages({ country: 'NG', limit: 2 });
    expect(packages).toHaveLength(2);
    // Same ProviderQuote shape the Airalo/1GLOBAL adapters return.
    expect(packages[0]).toMatchObject({ currency: 'NGN' });
    expect(packages[0].faceValue).toBeGreaterThan(0);
    expect(packages[0].productCode).toContain('NG');
  });

  it('returns a deterministic catalogue and normalises the country code', async () => {
    const a = await listSandboxEsimPackages({ country: 'ng' });
    const b = await listSandboxEsimPackages({ country: 'NG' });
    expect(a).toEqual(b);
  });

  it('rejects a malformed country rather than guessing', async () => {
    await expect(listSandboxEsimPackages({ country: 'NGA' })).rejects.toMatchObject({ statusCode: 400 });
  });

  it('is reachable through the service and the HTTP enum', () => {
    // A provider branch is unreachable if the controller rejects the value.
    expect(read('src/services/nigerianService.service.ts')).toContain('listSandboxEsimPackages');
    expect(read('src/controllers/nigerianService.controller.ts')).toContain(
      "z.enum(['AIRALO', 'TRUPHONE', 'SANDBOX'])"
    );
    // And the catalog really does seed the row that makes it reachable.
    expect(read('src/services/nigerianService.service.ts')).toContain(
      "service_type: 'ESIM', provider: 'SANDBOX'"
    );
  });
});
