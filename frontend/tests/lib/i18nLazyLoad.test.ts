import { describe, expect, it, vi } from 'vitest';

/**
 * Performance contract: translation tables are NOT part of the shared
 * bundle. A fresh module graph starts with an empty registry (English
 * shoppers pay nothing), `ensurePlatformTranslations` loads only the
 * requested language's chunks, and translation works immediately after.
 */
describe('lazy translation loading', () => {
  it('starts empty, loads one language on demand, then translates', async () => {
    vi.resetModules();
    const uiCopy = await import('@/lib/uiCopy');
    const engine = await import('@/lib/platformTranslations');

    // Nothing registered yet: lookups miss and copy stays in English.
    expect(uiCopy.resolveUiCopy('fr')).toEqual({});
    expect(engine.translateText('  fast delivery  ', 'fr')).toBe('  fast delivery  ');

    await engine.ensurePlatformTranslations('fr');

    // French copy + phrase tables are live...
    expect(Object.keys(uiCopy.resolveUiCopy('fr')).length).toBeGreaterThan(100);
    expect(engine.translateText('  fast delivery  ', 'fr').trim()).toBe('Livraison rapide');

    // ...without dragging the other ten languages in.
    expect(uiCopy.UI_COPY_BY_LANGUAGE['fr']).toBeDefined();
    expect(uiCopy.UI_COPY_BY_LANGUAGE['de']).toBeUndefined();
    expect(uiCopy.UI_COPY_BY_LANGUAGE['yo']).toBeUndefined();

    // Family fallback resolves through the loaded relative (it -> es is not
    // loaded, wo -> fr is), and English never triggers a load.
    expect(uiCopy.resolveUiCopy('wo')).toBe(uiCopy.UI_COPY_BY_LANGUAGE['fr']);
    await engine.ensurePlatformTranslations('en');
    expect(uiCopy.resolveUiCopy('en')).toEqual({});
  });
});
