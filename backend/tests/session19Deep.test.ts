import { describe, it, expect } from 'vitest';
import { encryptSecret as iEnc, decryptSecret as iDec } from '../src/services/intelligence.service.js';
import { encryptSecret as cEnc, decryptSecret as cDec } from '../src/services/secretsKeyManagement.service.js';

// ============================================================
// Session 19 Deep Batch 2 — repair tests (Step 175 secrets seam)
// Pure helpers only, no DB. Proves the /intelligence secrets surface
// now uses the SAME AES-256-GCM wire format as the canonical secrets
// engine (previously two incompatible implementations wrote the same
// secret_entry table — a secret stored via one surface could not be
// decrypted via the other).
// ============================================================

const KEY = 'test-master-key-0123456789abcdef';

describe('secrets: one wire format across surfaces (Deep Batch 2)', () => {
  it('intelligence.encryptSecret output is decryptable by the canonical engine', () => {
    const enc = iEnc('sk_live_secret', KEY);
    expect(cDec(enc, KEY)).toBe('sk_live_secret');
  });

  it('canonical.encryptSecret output is decryptable by the intelligence surface', () => {
    const enc = cEnc('sk_live_secret', KEY);
    expect(iDec(enc, KEY)).toBe('sk_live_secret');
  });

  it('both surfaces produce the same hex wire format (iv:ct:tag)', () => {
    // GCM uses a fresh random IV per call, so ciphertexts differ — but the
    // FORMAT must be identical (hex iv:ct:tag) now that both delegate to the
    // canonical implementation, so each surface can read the other's rows.
    const a = iEnc('fixed-value', KEY);
    const b = cEnc('fixed-value', KEY);
    const fmt = /^[0-9a-f]{32}:[0-9a-f]+:[0-9a-f]{32}$/;
    expect(fmt.test(a)).toBe(true);
    expect(fmt.test(b)).toBe(true);
  });

  it('wrong keys still fail closed on both surfaces', () => {
    const enc = iEnc('secret', KEY);
    expect(() => iDec(enc, 'wrong-key')).toThrow();
    expect(() => cDec(enc, 'wrong-key')).toThrow();
  });
});
