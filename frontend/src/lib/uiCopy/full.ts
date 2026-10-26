/**
 * Eager full copy catalogue: statically imports every language file and
 * registers all of them with the `uiCopy` registry on module load.
 *
 * Do NOT import this from browser runtime code — it bundles ~590 KB of
 * translation tables into whatever chunk imports it. Runtime code should
 * load one language at a time via `ensureUiCopyLanguage`. This module exists
 * for tests (`tests/setup.ts`) and any future server-side tooling that needs
 * the complete catalogue synchronously.
 */
import { EN_UI_COPY } from './en';
import { FR_UI_COPY } from './fr';
import { ES_UI_COPY } from './es';
import { PT_UI_COPY } from './pt';
import { DE_UI_COPY } from './de';
import { AR_UI_COPY } from './ar';
import { ZH_UI_COPY } from './zh';
import { HA_UI_COPY } from './ha';
import { YO_UI_COPY } from './yo';
import { IG_UI_COPY } from './ig';
import { PCM_UI_COPY } from './pcm';
import { SW_UI_COPY } from './sw';
import { normalizeCopyKey, registerUiCopyBlock, UI_COPY_BY_LANGUAGE } from './index';

const RAW_COPY: Record<string, string> = {
  fr: FR_UI_COPY,
  es: ES_UI_COPY,
  pt: PT_UI_COPY,
  de: DE_UI_COPY,
  ar: AR_UI_COPY,
  zh: ZH_UI_COPY,
  ha: HA_UI_COPY,
  yo: YO_UI_COPY,
  ig: IG_UI_COPY,
  pcm: PCM_UI_COPY,
  sw: SW_UI_COPY,
};

for (const [code, block] of Object.entries(RAW_COPY)) {
  registerUiCopyBlock(code, block);
}

/**
 * English → language maps, used by the translator to register exact phrases.
 */
export const UI_COPY_TRANSLATIONS: Record<string, Record<string, string>> = (() => {
  const out: Record<string, Record<string, string>> = {};
  for (const english of EN_UI_COPY) {
    const key = normalizeCopyKey(english);
    const perLanguage: Record<string, string> = {};
    for (const [code, map] of Object.entries(UI_COPY_BY_LANGUAGE)) {
      if (map[key]) perLanguage[code] = map[key];
    }
    if (Object.keys(perLanguage).length > 0) out[english] = perLanguage;
  }
  return out;
})();

export { UI_COPY_BY_LANGUAGE };
