import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { createHmac } from 'crypto';
import { newWebhookSigningSecret, verifyWindelsSignature } from '../src/services/windels/windels.events.service.js';

// ============================================================
// §42 — outbound webhook signing keys must be cryptographically random.
//
// Regression guard. The WINDELS webhook gateway secret used to be built as
//   `wdel_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
// This value is the HMAC-SHA256 key used to sign outbound events and to
// verify inbound ones, so a predictable generator lets an attacker forge a
// validly-signed WINDELS event. Math.random is not a CSPRNG and Date.now
// is guessable, so the effective search space was small.
// ============================================================

describe('WINDELS webhook signing secret', () => {
  it('is long enough to be an HMAC key', () => {
    const secret = newWebhookSigningSecret();
    // 32 random bytes rendered as hex, plus the `wdel_` prefix.
    expect(secret).toMatch(/^wdel_[0-9a-f]{64}$/);
  });

  it('does not repeat across many generations', () => {
    const seen = new Set(Array.from({ length: 500 }, () => newWebhookSigningSecret()));
    expect(seen.size).toBe(500);
  });

  it('uses the full hex alphabet rather than a base36 timestamp tail', () => {
    // The old generator ended in an encoded Date.now(), so consecutive
    // secrets shared a long common suffix. These must not.
    const a = newWebhookSigningSecret();
    const b = newWebhookSigningSecret();
    let shared = 0;
    while (shared < a.length && a[a.length - 1 - shared] === b[b.length - 1 - shared]) shared++;
    expect(shared).toBeLessThan(8);
  });

  it('produces a secret that actually verifies a signature', () => {
    const secret = newWebhookSigningSecret();
    const payload = JSON.stringify({ event: 'order.created', id: 1 });
    const signature = createHmac('sha256', secret).update(payload).digest('hex');
    expect(verifyWindelsSignature(payload, signature, secret)).toBe(true);
    expect(verifyWindelsSignature(payload, signature, newWebhookSigningSecret())).toBe(false);
  });

  it('the weak generator is gone from the source', () => {
    const source = fs.readFileSync(
      path.join(__dirname, '../src/services/windels/windels.events.service.ts'),
      'utf8'
    );
    expect(source).not.toContain('Math.random().toString(36)');
  });
});
