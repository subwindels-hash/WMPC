import { describe, expect, it, beforeEach } from 'vitest';
import { syncPlatformDomPreferences, translateText } from '@/lib/platformTranslations';
import {
  EN_UI_COPY,
  FAMILY_FALLBACK,
  normalizeCopyKey,
  resolveUiCopy,
  UI_COPY_BY_LANGUAGE,
  UI_COPY_LANGUAGES,
} from '@/lib/uiCopy';
import { DISPLAY_LANGUAGES } from '@/lib/i18n';
import { saveLanguage } from '@/components/sourcing-home/preferences';

/**
 * The storefront copy catalogue is the contract that stops half the page
 * staying in English when a shopper picks another language. These tests fail
 * the moment a string is added without a translation, or a translation is
 * silently dropped back to the English source.
 */

/** Words that are genuinely the same in the target language (loanwords/brands). */
const INTENTIONAL_LOANWORDS = new Set([
  'menu', 'messages', 'notifications', 'internet', 'gas', 'sms', 'otp', 'esim', 'data',
  'shop', 'live', 'faqs', 'certifications', 'documentation', 'finops',
  'internationalisation', 'localisation', 'commissions', 'coupons', 'omnichannel', 'total', 'subtotal', '▶ video',
]);

const ALL_LANGUAGE_CODES = DISPLAY_LANGUAGES.map((language) => language.code);

describe('storefront copy catalogue', () => {
  it('ships a file for every language the storefront claims to translate', () => {
    expect(UI_COPY_LANGUAGES.slice().sort()).toEqual(
      ['ar', 'de', 'es', 'fr', 'ha', 'ig', 'pcm', 'pt', 'sw', 'yo', 'zh'].sort(),
    );
  });

  it('translates every English source string in every language file', () => {
    const missing: string[] = [];
    for (const language of UI_COPY_LANGUAGES) {
      const copy = UI_COPY_BY_LANGUAGE[language];
      for (const english of EN_UI_COPY) {
        if (!copy[normalizeCopyKey(english)]) missing.push(`${language}: ${english}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('does not leave copy identical to the English source', () => {
    const untranslated: string[] = [];
    for (const language of UI_COPY_LANGUAGES) {
      if (language === 'pcm') continue; // Naija Pidgin shares most of its vocabulary with English.
      const copy = UI_COPY_BY_LANGUAGE[language];
      for (const english of EN_UI_COPY) {
        const key = normalizeCopyKey(english);
        if (INTENTIONAL_LOANWORDS.has(key)) continue;
        // Brand-locked strings (product/platform names) are intentionally not translated.
        if (/wmpc|windels/.test(key)) continue;
        if (normalizeCopyKey(copy[key]) === key) untranslated.push(`${language}: ${english}`);
      }
    }
    expect(untranslated).toEqual([]);
  });

  it('resolves a related language instead of English for languages without a file', () => {
    for (const [language, family] of Object.entries(FAMILY_FALLBACK)) {
      expect(resolveUiCopy(language)).toBe(UI_COPY_BY_LANGUAGE[family]);
    }
    expect(resolveUiCopy('en')).toEqual({});
  });
});

describe('translateText covers the storefront', () => {
  const longSentences = EN_UI_COPY.filter((text) => text.split(/\s+/).length >= 4);

  it('translates every long sentence for all 33 selectable languages', () => {
    const leftovers: string[] = [];
    for (const code of ALL_LANGUAGE_CODES) {
      if (code === 'en' || code === 'pcm') continue;
      const copy = resolveUiCopy(code);
      for (const sentence of longSentences) {
        const translated = translateText(sentence, code);
        if (normalizeCopyKey(translated) === normalizeCopyKey(sentence)) {
          leftovers.push(`${code}: ${sentence}`);
        }
        // Languages with their own copy file must use it verbatim; family
        // languages may use a more specific legacy translation instead.
        if (UI_COPY_LANGUAGES.includes(code)) {
          expect(translated).toBe(copy[normalizeCopyKey(sentence)]);
        }
      }
    }
    expect(leftovers).toEqual([]);
  });

  it('matches case-insensitively and ignores surrounding whitespace', () => {
    expect(translateText('  fast delivery  ', 'fr').trim()).toBe('Livraison rapide');
    expect(translateText('FAST DELIVERY', 'fr')).toBe('Livraison rapide');
    expect(translateText('Fast   delivery', 'fr').trim()).toBe('Livraison rapide');
  });

  it('translates a paragraph sentence by sentence when the whole paragraph is unknown', () => {
    const paragraph = 'Fast Delivery. Secure Payments.';
    expect(translateText(paragraph, 'es')).toBe('Entrega rápida. Pagos seguros.');
  });

  it('returns English untouched for lang=en', () => {
    expect(translateText('Fast Delivery', 'en')).toBe('Fast Delivery');
  });
});

describe('syncPlatformDomPreferences', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('translates text nodes, placeholders and visible attributes', () => {
    saveLanguage('fr');
    document.body.innerHTML = `
      <section>
        <h2>Fast Delivery</h2>
        <p>Shop top products from trusted vendors and save more today.</p>
        <input placeholder="Search for products, vendors, brands and more..." />
        <button title="Track order" aria-label="Site menu">Menu</button>
        <img alt="Vendor Stores" />
      </section>`;

    syncPlatformDomPreferences(document.body);

    expect(document.querySelector('h2')?.textContent).toBe('Livraison rapide');
    expect(document.querySelector('p')?.textContent).toBe(
      'Achetez les meilleurs produits de vendeurs vérifiés et économisez dès aujourd\'hui.',
    );
    expect(document.querySelector('input')?.getAttribute('placeholder')).toBe(
      'Rechercher des produits, des vendeurs, des marques et plus...',
    );
    expect(document.querySelector('button')?.getAttribute('title')).toBe('Suivre la commande');
    expect(document.querySelector('button')?.getAttribute('aria-label')).toBe('Menu du site');
    expect(document.querySelector('img')?.getAttribute('alt')).toBe('Boutiques des vendeurs');
  });

  it('leaves opted-out regions alone', () => {
    saveLanguage('fr');
    document.body.innerHTML = '<div data-no-translate><h2>Fast Delivery</h2></div>';
    syncPlatformDomPreferences(document.body);
    expect(document.querySelector('h2')?.textContent).toBe('Fast Delivery');
  });

  it('restores the English source when switching back to English', () => {
    saveLanguage('fr');
    document.body.innerHTML = '<h2>Fast Delivery</h2>';
    syncPlatformDomPreferences(document.body);
    expect(document.querySelector('h2')?.textContent).toBe('Livraison rapide');

    saveLanguage('en');
    syncPlatformDomPreferences(document.body);
    expect(document.querySelector('h2')?.textContent).toBe('Fast Delivery');
  });
});
