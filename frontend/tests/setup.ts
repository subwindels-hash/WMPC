import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
// Translation tables are code-split per language in the browser and loaded
// on demand (ensurePlatformTranslations). Tests assert translated output
// synchronously, so register the complete catalogues up front here — the
// same data via the eager path.
import '@/lib/uiCopy/full';
import { registerPlatformTranslationData } from '@/lib/platformTranslations';
import { PHRASE_TRANSLATIONS, VOCABULARY_BY_LANG } from '@/lib/platformTranslationData';

registerPlatformTranslationData({ PHRASE_TRANSLATIONS, VOCABULARY_BY_LANG });

// The modules under test persist to localStorage / sessionStorage. jsdom keeps
// one storage area per environment, so without this a value written by one test
// would still be readable by the next and a broken read path could still pass.
beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
});
