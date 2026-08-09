import { describe, it, expect } from 'vitest';

// ============================================================
// Session 5 Deep Batch 2 — pure-helper tests (no DB).
// Guards the repaired Step 36–45 decisions:
// food delivery-radius math + allow/deny, stream chat naming/joins.
// ============================================================

import { haversineKm, radiusDecision } from '../src/services/food.service.js';
import { streamChatTitle, streamChatJoinDecision } from '../src/services/chat.service.js';

// ---- Delivery radius (Steps 36–40) ----

describe('haversineKm', () => {
  it('computes great-circle distance (Lagos → Abuja ≈ 526 km aerial)', () => {
    const d = haversineKm(6.5244, 3.3792, 9.0765, 7.3986);
    expect(d).toBeGreaterThan(520);
    expect(d).toBeLessThan(532);
  });

  it('is zero for identical points and symmetric', () => {
    expect(haversineKm(6.5244, 3.3792, 6.5244, 3.3792)).toBe(0);
    expect(haversineKm(6.5244, 3.3792, 9.0765, 7.3986)).toBe(haversineKm(9.0765, 7.3986, 6.5244, 3.3792));
  });

  it('short distances stay accurate (city-scale)', () => {
    const d = haversineKm(6.5244, 3.3792, 6.5344, 3.3892); // ~1.57 km
    expect(d).toBeGreaterThan(1);
    expect(d).toBeLessThan(3);
  });
});

describe('radiusDecision', () => {
  it('is permissive when the distance is unknown', () => {
    expect(radiusDecision('LOCAL_ONLY', 10, null).allowed).toBe(true);
    expect(radiusDecision('LOCAL_ONLY', 10, undefined).reason).toBe('distance_unknown');
  });

  it('denies only LOCAL_ONLY + configured radius + known distance outside', () => {
    expect(radiusDecision('LOCAL_ONLY', 10, 12).allowed).toBe(false);
    expect(radiusDecision('LOCAL_ONLY', 10, 12).reason).toBe('outside_local_radius');
    expect(radiusDecision('LOCAL_ONLY', 10, 10).allowed).toBe(true); // boundary inclusive
    expect(radiusDecision('LOCAL_ONLY', 10, 9.99).allowed).toBe(true);
  });

  it('never denies for non-LOCAL modes or missing radius', () => {
    expect(radiusDecision('STANDARD', null, 500).allowed).toBe(true);
    expect(radiusDecision('LOCAL_ONLY', null, 500).allowed).toBe(true);
    expect(radiusDecision('LOCAL_ONLY', 0, 500).allowed).toBe(true);
    expect(radiusDecision(undefined, 10, 500).reason).toBe('no_local_restriction');
  });
});

// ---- Stream live chat (Step 43) ----

describe('streamChatTitle', () => {
  it('builds a 🔴 live-room title carrying the stream id', () => {
    expect(streamChatTitle(7, 'Suya Night Market')).toBe('🔴 Suya Night Market · #7');
  });

  it('falls back for empty titles and caps length', () => {
    expect(streamChatTitle(3, '')).toBe('🔴 Live stream · #3');
    expect(streamChatTitle(3, null).includes('Live stream')).toBe(true);
    const long = 'x'.repeat(200);
    expect(streamChatTitle(9, long).length).toBeLessThan(80);
  });
});

describe('streamChatJoinDecision', () => {
  it('drives lazy-create + join semantics', () => {
    expect(streamChatJoinDecision(false, false)).toBe('create_and_join');
    expect(streamChatJoinDecision(true, false)).toBe('join');
    expect(streamChatJoinDecision(true, true)).toBe('already_member');
  });
});
