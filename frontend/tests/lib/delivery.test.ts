import { describe, it, expect } from 'vitest';
import { formatEta, methodLabel, serviceLevelLabel, trackingLink, errorMessage } from '@/lib/delivery';

// ============================================================
// Delivery copy — the "never invent a promise" guard.
//
// These helpers are what the checkout, the tracking page and the vendor
// dashboard render. Two failure modes are expensive and invisible in a
// screenshot:
//
//   * an ETA rendered from a missing window (a plausible-looking "2–3 working
//     days" that no system calculated), and
//   * a fee or destination label that implies the platform promised something
//     the server never said.
//
// The server is the only source of a fee and an ETA. When it gives no window,
// the UI must say so out loud instead of rounding the absence into a date.
// ============================================================

describe('formatEta', () => {
  it('prefers the server-rendered label verbatim', () => {
    // The server already decided how to phrase this, including whether it is
    // an estimate; the client must not re-word it.
    expect(formatEta({ etaLabel: 'Arrives 2–4 working days after dispatch', etaMinDays: 2, etaMaxDays: 4 })).toBe(
      'Arrives 2–4 working days after dispatch',
    );
  });

  it('renders a single-day window without a plural', () => {
    expect(formatEta({ etaMinDays: 1, etaMaxDays: 1 })).toBe('1 working day');
  });

  it('renders a real range when the server supplied one', () => {
    expect(formatEta({ etaMinDays: 2, etaMaxDays: 5 })).toBe('2–5 working days');
  });

  it('never invents a window when either bound is missing', () => {
    // Half a window is not a window: 2–? must not become "2 working days".
    expect(formatEta({ etaMinDays: 2, etaMaxDays: null })).toBe('Delivery window confirmed at dispatch');
    expect(formatEta({ etaMinDays: null, etaMaxDays: 5 })).toBe('Delivery window confirmed at dispatch');
    expect(formatEta({})).toBe('Delivery window confirmed at dispatch');
  });
});

describe('methodLabel / serviceLevelLabel', () => {
  it('names the methods the platform can actually serve', () => {
    expect(methodLabel('HOME_DELIVERY')).toBe('Doorstep delivery');
    expect(methodLabel('PICKUP_POINT')).toBe('Collect from a pickup point');
    expect(methodLabel('VENDOR_PICKUP')).toBe('Pick up from the vendor');
    expect(methodLabel('WAREHOUSE_FULFILMENT')).toBe('WMPC warehouse fulfilment');
  });

  it('degrades an unknown method to a readable string rather than throwing', () => {
    // A new server-side method must not blank the checkout row.
    expect(methodLabel('DRONE_DELIVERY')).toBe('drone delivery');
  });

  it('defaults a missing service level to Standard, the only safe default', () => {
    expect(serviceLevelLabel('EXPRESS')).toBe('Express');
    expect(serviceLevelLabel(null)).toBe('Standard');
    expect(serviceLevelLabel(undefined)).toBe('Standard');
  });
});

describe('trackingLink', () => {
  it('builds the customer tracking route and escapes the reference', () => {
    // Waybills can arrive from a carrier with characters a raw path cannot
    // carry; an unescaped value would 404 the very link sent in a notification.
    expect(trackingLink('WMPC-123')).toBe('/track/WMPC-123');
    expect(trackingLink('GIG/2026#001')).toBe('/track/GIG%2F2026%23001');
  });
});

describe('errorMessage', () => {
  it('surfaces the server message, then the transport message, then the fallback', () => {
    expect(errorMessage({ response: { data: { error: { message: 'No delivery rate is configured for this destination' } } } })).toBe(
      'No delivery rate is configured for this destination',
    );
    expect(errorMessage(new Error('Network Error'))).toBe('Network Error');
    expect(errorMessage({}, 'Could not load your deliveries')).toBe('Could not load your deliveries');
  });
});
