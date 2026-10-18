import { describe, expect, it } from 'vitest';
import { VENDOR_TYPE_LAYOUTS, vendorLayout } from '@/lib/vendorTypes';

describe('vendor type layouts', () => {
  it('gives each vendor type its own list heading and tools', () => {
    const headings = Object.values(VENDOR_TYPE_LAYOUTS).map(l => l.listHeading);
    expect(new Set(headings).size).toBe(4);
    for (const layout of Object.values(VENDOR_TYPE_LAYOUTS)) {
      expect(layout.tools.length).toBeGreaterThan(0);
    }
  });

  it('service providers get a quote call to action and a services list', () => {
    const service = vendorLayout('SERVICE');
    expect(service.listHeading).toBe('Services');
    expect(service.primaryAction).toBe('Request a quote');
    expect(service.tools.some(t => t.href === '/messages')).toBe(true);
  });

  it('food vendors keep the kitchen tool', () => {
    expect(vendorLayout('FOOD').tools.some(t => t.href === '/vendor/kitchen')).toBe(true);
  });

  it('falls back to the product layout for unknown or missing types', () => {
    expect(vendorLayout(undefined)).toBe(VENDOR_TYPE_LAYOUTS.GENERAL);
    expect(vendorLayout('SOMETHING_ELSE')).toBe(VENDOR_TYPE_LAYOUTS.GENERAL);
  });
});
