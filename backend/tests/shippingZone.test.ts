import { describe, it, expect } from 'vitest';
import { validateShippingZone } from '../src/services/shipment.service.js';
import { composeOrderNotes } from '../src/services/order.service.js';

describe('shipping-zone validation seam (Step 21 / Session 4 checkout wiring)', () => {
  it('returns an { allowed, reason, note } contract', async () => {
    const result = await validateShippingZone(1, { country: 'NG', city: 'Lagos' });
    expect(result).toHaveProperty('allowed');
    expect(result).toHaveProperty('reason');
    expect(result).toHaveProperty('note');
    expect(typeof result.allowed).toBe('boolean');
  });

  it('optimistically allows until the Session 10 zone engine lands', async () => {
    const result = await validateShippingZone(7, { lat: 6.5, lng: 3.4 });
    expect(result.allowed).toBe(true);
    expect(result.note).toMatch(/Session 10/i);
  });

  it('is the single seam checkout calls (no parallel validator)', async () => {
    // Absent coordinates should still resolve cleanly (driver confirms at pickup).
    const result = await validateShippingZone(1, {});
    expect(result.allowed).toBe(true);
  });
});

describe('order note composition (gift card + location seams)', () => {
  it('returns null when nothing is provided', () => {
    expect(composeOrderNotes()).toBeNull();
    expect(composeOrderNotes('   ', '  ', '')).toBeNull();
  });

  it('carries the customer note alone', () => {
    expect(composeOrderNotes('Leave at door')).toBe('Leave at door');
  });

  it('appends gift card code and detected location', () => {
    const note = composeOrderNotes('Leave at door', 'WMPC-GC-123', 'Lagos, NG');
    expect(note).toContain('Leave at door');
    expect(note).toContain('gift_card_code=WMPC-GC-123');
    expect(note).toContain('customer_location=Lagos, NG');
  });

  it('works with seams only (no customer note)', () => {
    const note = composeOrderNotes(undefined, 'WMPC-GC-999');
    expect(note).toBe('gift_card_code=WMPC-GC-999');
  });
});
