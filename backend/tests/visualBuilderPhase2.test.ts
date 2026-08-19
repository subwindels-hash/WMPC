import { describe, it, expect } from 'vitest';
import {
  ALLOWED_MEDIA_MIME, assertMediaUpload, assignVariant, isAllowedMediaType, isLoopSource,
  loopBindingSource, MAX_MEDIA_BYTES, normalizeMediaFolder, normalizePopupSettings,
  popupAllowedByFrequency, sanitizeFormFields, sanitizeMediaFilename, validateVariants,
  variantPerformance, visibleFormFields,
} from '../src/services/builder/phase2.js';

// Builder phase 2: media library, popup runtime, mega menus, loop datasets,
// form designer and document A/B testing.

describe('builder phase 2: popup triggers', () => {
  it('normalizes each supported trigger with its own parameter', () => {
    expect(normalizePopupSettings({ trigger: 'delay', triggerValue: 8 })).toMatchObject({ trigger: 'delay', delaySeconds: 8, scrollPercent: 0 });
    expect(normalizePopupSettings({ trigger: 'scroll', triggerValue: 60 })).toMatchObject({ trigger: 'scroll', scrollPercent: 60, delaySeconds: 0 });
    expect(normalizePopupSettings({ trigger: 'exit_intent' })).toMatchObject({ trigger: 'exit_intent' });
    expect(normalizePopupSettings({ trigger: 'click', triggerValue: '#buy-now' })).toMatchObject({ clickSelector: '#buy-now' });
  });

  it('falls back to safe defaults instead of throwing on nonsense', () => {
    expect(normalizePopupSettings({ trigger: 'telepathy' as never }).trigger).toBe('page_load');
    expect(normalizePopupSettings(null).frequency).toBe('once_per_session');
    expect(normalizePopupSettings({ trigger: 'delay', triggerValue: 'soon' as never }).delaySeconds).toBe(5);
  });

  it('clamps a delay and refuses a hostile click selector', () => {
    // Nobody benefits from a popup 20 minutes into the visit.
    expect(normalizePopupSettings({ trigger: 'delay', triggerValue: 9999 }).delaySeconds).toBe(120);
    expect(normalizePopupSettings({ trigger: 'delay', triggerValue: -5 }).delaySeconds).toBe(0);
    expect(normalizePopupSettings({ trigger: 'scroll', triggerValue: 999 }).scrollPercent).toBe(100);
    expect(normalizePopupSettings({ trigger: 'click', triggerValue: 'a[href], script' }).clickSelector).toBeNull();
    expect(normalizePopupSettings({ trigger: 'click', triggerValue: '#x");alert(1)//' }).clickSelector).toBeNull();
  });

  it('enforces the frequency contract from local visitor state', () => {
    const day = 24 * 60 * 60 * 1000;
    const now = 1_000 * day;
    expect(popupAllowedByFrequency('always', now - 1000, true, now)).toBe(true);
    expect(popupAllowedByFrequency('once_per_session', null, true, now)).toBe(false);
    expect(popupAllowedByFrequency('once_per_session', null, false, now)).toBe(true);
    expect(popupAllowedByFrequency('once_per_day', now - day, false, now)).toBe(true);
    expect(popupAllowedByFrequency('once_per_day', now - 1000, false, now)).toBe(false);
    expect(popupAllowedByFrequency('once_ever', now - 5 * day, false, now)).toBe(false);
    expect(popupAllowedByFrequency('once_ever', null, false, now)).toBe(true);
  });
});

describe('builder phase 2: A/B assignment', () => {
  const variants = [
    { key: 'A', documentId: 1, weight: 50 },
    { key: 'B', documentId: 2, weight: 50 },
  ];

  it('is sticky — the same visitor always gets the same variant', () => {
    const first = assignVariant('visitor-abc-123', variants);
    for (let i = 0; i < 20; i += 1) {
      expect(assignVariant('visitor-abc-123', variants)?.key).toBe(first?.key);
    }
  });

  it('splits roughly evenly across many visitors', () => {
    const counts: Record<string, number> = { A: 0, B: 0 };
    for (let i = 0; i < 2000; i += 1) {
      const variant = assignVariant(`visitor-${i}`, variants);
      counts[variant!.key] += 1;
    }
    // 50/50 with 2000 samples: allow a generous band, but catch a broken hash.
    expect(counts.A).toBeGreaterThan(800);
    expect(counts.B).toBeGreaterThan(800);
    expect(counts.A + counts.B).toBe(2000);
  });

  it('honours uneven weights and skips zero-weight variants', () => {
    const weighted = [
      { key: 'A', documentId: 1, weight: 90 },
      { key: 'B', documentId: 2, weight: 10 },
      { key: 'C', documentId: 3, weight: 0 },
    ];
    let a = 0;
    let c = 0;
    for (let i = 0; i < 1000; i += 1) {
      const key = assignVariant(`v${i}`, weighted)!.key;
      if (key === 'A') a += 1;
      if (key === 'C') c += 1;
    }
    expect(a).toBeGreaterThan(800);
    expect(c).toBe(0); // a paused variant is never served
    expect(assignVariant('x', [])).toBeNull();
  });

  it('validates the experiment definition', () => {
    expect(() => validateVariants([{ key: 'A', documentId: 1, weight: 100 }])).toThrow(/at least two variants/i);
    expect(() => validateVariants([{ key: 'A', documentId: 1 }, { key: 'A', documentId: 2 }])).toThrow(/duplicate variant key/i);
    expect(() => validateVariants([{ key: 'A', documentId: 1 }, { key: 'B', documentId: 0 }])).toThrow(/needs a document/i);
    expect(() => validateVariants([{ key: 'A', documentId: 1, weight: 0 }, { key: 'B', documentId: 2, weight: 0 }])).toThrow(/non-zero weight/i);
    expect(validateVariants([{ key: 'a', documentId: 1 }, { key: 'b', documentId: 2, weight: 30 }])).toEqual([
      { key: 'A', documentId: 1, weight: 50 },
      { key: 'B', documentId: 2, weight: 30 },
    ]);
  });

  it('never presents a conversion rate as trustworthy on thin data', () => {
    expect(variantPerformance({ impressions: 0, conversions: 0 })).toMatchObject({ rate: 0, confident: false });
    expect(variantPerformance({ impressions: 3, conversions: 3 })).toMatchObject({ rate: 100, confident: false });
    expect(variantPerformance({ impressions: 400, conversions: 40 })).toMatchObject({ rate: 10, confident: true });
  });
});

describe('builder phase 2: media library', () => {
  it('allows real media types and refuses executables', () => {
    for (const mime of ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'video/mp4', 'application/pdf']) {
      expect(isAllowedMediaType(mime)).toBe(true);
    }
    for (const mime of ['application/x-msdownload', 'text/html', 'application/javascript', 'application/x-sh', '']) {
      expect(isAllowedMediaType(mime)).toBe(false);
    }
    expect(ALLOWED_MEDIA_MIME.test('image/png')).toBe(true);
  });

  it('rejects oversized and missing uploads with a clear error', () => {
    expect(() => assertMediaUpload(undefined)).toThrow(/file is required/i);
    expect(() => assertMediaUpload({ mimetype: 'text/html', size: 10 })).toThrow(/only images/i);
    expect(() => assertMediaUpload({ mimetype: 'image/png', size: MAX_MEDIA_BYTES + 1 })).toThrow(/10 MB or smaller/i);
    expect(() => assertMediaUpload({ mimetype: 'image/png', size: 1024 })).not.toThrow();
  });

  it('strips traversal and double extensions from filenames', () => {
    const traversal = sanitizeMediaFilename('../../etc/passwd');
    // The property that matters: no path separators and no `..` sequence survive.
    expect(traversal).not.toMatch(/[\\/]/);
    expect(traversal).not.toContain('..');
    expect(sanitizeMediaFilename('logo.png')).toBe('logo.png');
    expect(sanitizeMediaFilename('shell.php%00.png')).toBe('shell.php00.png');
    expect(sanitizeMediaFilename('')).toBe('file');
    expect(sanitizeMediaFilename('a'.repeat(400))).toHaveLength(120);
  });

  it('normalizes folders to a safe slug', () => {
    expect(normalizeMediaFolder(' Brand Assets ')).toBe('brand assets');
    expect(normalizeMediaFolder('../secret')).toBe('secret');
    expect(normalizeMediaFolder(undefined)).toBe('uncategorised');
  });
});

describe('builder phase 2: visual form designer', () => {
  it('normalizes field names and keeps the definition renderable', () => {
    const fields = sanitizeFormFields([
      { label: 'Full name', type: 'text', required: true },
      { name: 'Your Email!', label: 'Email', type: 'email', required: true },
    ]);
    expect(fields[0].name).toBe('field_1');
    expect(fields[1].name).toBe('your_email_');
    expect(fields[1].type).toBe('email');
  });

  it('refuses unsupported types, duplicates and choice fields without choices', () => {
    expect(() => sanitizeFormFields([{ name: 'a', type: 'password' }])).toThrow(/unsupported field type/i);
    expect(() => sanitizeFormFields([{ name: 'a', type: 'text' }, { name: 'a', type: 'text' }])).toThrow(/duplicate field/i);
    expect(() => sanitizeFormFields([{ name: 'plan', type: 'select' }])).toThrow(/needs at least one option/i);
    expect(() => sanitizeFormFields([])).toThrow(/at least one field/i);
  });

  it('refuses a conditional rule pointing at a field that does not exist', () => {
    expect(() => sanitizeFormFields([
      { name: 'email', type: 'email' },
      { name: 'why', type: 'text', showWhen: { field: 'ghost', equals: 'yes' } },
    ])).toThrow(/unknown field "ghost"/i);
  });

  it('applies conditional visibility to a set of answers', () => {
    const fields = sanitizeFormFields([
      { name: 'contact', type: 'select', options: ['email', 'phone'] },
      { name: 'phone_number', type: 'phone', showWhen: { field: 'contact', equals: 'phone' } },
    ]);
    expect(visibleFormFields(fields, { contact: 'email' }).map((field) => field.name)).toEqual(['contact']);
    expect(visibleFormFields(fields, { contact: 'phone' }).map((field) => field.name)).toEqual(['contact', 'phone_number']);
  });
});

describe('builder phase 2: loop datasets', () => {
  it('accepts the six supported sources only', () => {
    for (const source of ['products', 'categories', 'stores', 'reviews', 'blog', 'collections']) {
      expect(isLoopSource(source)).toBe(true);
    }
    expect(isLoopSource('users')).toBe(false);
    expect(isLoopSource('orders')).toBe(false);
  });

  it('maps each source to the binding namespace its children may read', () => {
    expect(loopBindingSource('products')).toBe('product');
    expect(loopBindingSource('categories')).toBe('category');
    expect(loopBindingSource('stores')).toBe('store');
    expect(loopBindingSource('reviews')).toBe('review');
    expect(loopBindingSource('blog')).toBe('page');
    expect(loopBindingSource('collections')).toBe('collection');
  });
});
