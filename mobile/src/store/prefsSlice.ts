import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { loadDisplayPrefs, saveDisplayPrefs } from "../api/storage";
import { DEFAULT_CURRENCY } from "../theme/format";
import { DEFAULT_LANGUAGE } from "../lib/i18n";
import { detectDeviceLocale } from "../lib/localeDetection";

interface PrefsState {
  currency: string;
  locale: string;
  /**
   * ISO 3166-1 alpha-2 code the visitor picked from the footer flag selector.
   *
   * `null` means "auto" — the UI detects the country from device locale/time
   * zone (and falls through to the signed-in account's countryCode on web).
   * This preserves the default auto-detect behaviour the web footer uses,
   * while still letting a visitor pin a flag from the picker.
   */
  countryCode: string | null;
  /**
   * True while currency/locale/country still follow device detection (i.e.
   * the visitor has not made any manual pick yet). Mirrors web's
   * `isFollowingDevice()` so the UI can show "Auto" indicators and the
   * "reset to device" action.
   */
  followingDevice: boolean;
  hydrated: boolean;
}

// Synchronous boot default: run detection at module load so the UI paints
// with the correct detected currency/language *before* the async
// AsyncStorage read resolves. Without this, the first paint always shows
// NGN/en-NG (the hard-coded fallback) and only corrects after hydratePrefs
// resolves — a visible flash that looked like "detect didn't work".
const _boot = detectDeviceLocale();
if (__DEV__) {
  // eslint-disable-next-line no-console
  console.log("[prefs] boot detect:", _boot);
}

const initialState: PrefsState = {
  currency: _boot.currency,
  locale: _boot.languageTag,
  countryCode: null,
  followingDevice: true,
  hydrated: false,
};

/**
 * Storage keys that web's lib/i18n.ts and sourcing-home/preferences.ts use.
 * When running mobile on web (Expo Web / PWA in a browser), we read these
 * too so prefs picked on the web surface of the same device carry over,
 * and any legacy value that might have been written before the unified
 * `wmpc:display_prefs` payload was introduced does not silently win.
 */
const WEB_CURRENCY_KEYS = ["wmpc_display_currency", "wmpc:currency"];
const WEB_LANG_KEYS = ["wmpc_display_language", "wmpc:lang"];
const WEB_SOURCE_KEY = "wmpc:locale-source";

async function readWebFallbackPrefs(): Promise<{
  currency?: string;
  locale?: string;
  followingDevice?: boolean;
}> {
  // AsyncStorage maps to window.localStorage on web, so reading these keys
  // is safe and picks up web-visible preferences.
  try {
    const [currency, altCurrency, lang, altLang, source] = await Promise.all([
      AsyncStorage.getItem(WEB_CURRENCY_KEYS[0]),
      AsyncStorage.getItem(WEB_CURRENCY_KEYS[1]),
      AsyncStorage.getItem(WEB_LANG_KEYS[0]),
      AsyncStorage.getItem(WEB_LANG_KEYS[1]),
      AsyncStorage.getItem(WEB_SOURCE_KEY),
    ]);
    const currencyCode = currency || altCurrency || undefined;
    const langCode = lang || altLang || undefined;
    const following =
      source === "manual"
        ? false
        : source === "auto"
        ? true
        : undefined;
    return {
      currency: currencyCode ?? undefined,
      locale: langCode ?? undefined,
      followingDevice: following,
    };
  } catch {
    return {};
  }
}

/**
 * Load persisted prefs. When nothing is saved yet, fall back to the
 * device-detected currency/language (mirrors web's `applyDetectedPreferences`
 * first-visit behaviour) rather than hard-coding NGN/en-NG.
 *
 * When prefs ARE persisted but still marked `followingDevice`, we re-run
 * detection against the *current* device signals on every boot, so users
 * whose locale/timezone changes across travel, SIM swap, or browser
 * language changes see their currency/language update automatically —
 * just like web does.
 */
export const hydratePrefs = createAsyncThunk("prefs/hydrate", async () => {
  const stored = await loadDisplayPrefs();
  const webFallback = await readWebFallbackPrefs();

  // Merge web-visible legacy keys (read from localStorage in web builds)
  // so that a user who first visited web with a manual choice still sees
  // that choice when they first open the mobile web bundle on the same
  // browser.
  const mergedCurrency =
    stored?.currency || webFallback.currency || DEFAULT_CURRENCY.code;
  const mergedLocale =
    stored?.locale || webFallback.locale || DEFAULT_LANGUAGE.tag;
  const mergedCountry =
    typeof stored?.countryCode === "string" &&
    /^[A-Za-z]{2}$/.test(stored.countryCode.trim())
      ? stored.countryCode.trim().toUpperCase()
      : null;
  const storedFollowing = stored?.followingDevice;
  // Resolve "are we following the device right now?":
  //  - an explicit false on either side → manual pick, trust stored value
  //  - an explicit true on either side → re-detect against live signals
  //  - nothing recorded (legacy blob pre-v2, or fresh install) → follow
  //    device. Earlier code defaulted to false here, which locked users
  //    into whatever NGN default had been persisted on a prior visit and
  //    is the reason "auto detect" looked like it never changed.
  const hasManualMarker =
    storedFollowing === false || webFallback.followingDevice === false;
  const mergedFollowing = !hasManualMarker;

  if (!stored && !webFallback.currency && !webFallback.locale) {
    // True first launch (nothing persisted anywhere): adopt device.
    const detected = detectDeviceLocale();
    return {
      currency: detected.currency,
      locale: detected.languageTag,
      countryCode: null,
      followingDevice: true,
    };
  }

  if (mergedFollowing) {
    // Re-detect against live signals so travel / language changes reflect
    // automatically. Preserve any explicit country pin (the flag pill).
    const detected = detectDeviceLocale();
    return {
      currency: detected.currency,
      locale: detected.languageTag,
      countryCode: mergedCountry,
      followingDevice: true,
    };
  }

  return {
    currency: mergedCurrency,
    locale: mergedLocale,
    countryCode: mergedCountry,
    followingDevice: false,
  };
});

function persist(state: PrefsState) {
  void saveDisplayPrefs({
    currency: state.currency,
    locale: state.locale,
    countryCode: state.countryCode,
    followingDevice: state.followingDevice,
  });
  // Mirror the same keys the web surface writes so that (a) mobile web
  // tabs in the same browser pick up manual changes instantly, and
  // (b) the sourcing-home preferences module (which reads `wmpc:currency`
  // / `wmpc:lang` directly) stays in sync. On native these resolve to
  // AsyncStorage keys too, which is harmless.
  void AsyncStorage.setItem(WEB_CURRENCY_KEYS[0], state.currency);
  void AsyncStorage.setItem(WEB_CURRENCY_KEYS[1], state.currency);
  // Stored locale is a BCP-47 tag like "fr-FR"; web stores just the base
  // language code ("fr"). Write both for robustness.
  const baseLang = state.locale.split(/[-_]/)[0] ?? state.locale;
  void AsyncStorage.setItem(WEB_LANG_KEYS[0], baseLang);
  void AsyncStorage.setItem(WEB_LANG_KEYS[1], baseLang);
  void AsyncStorage.setItem(
    WEB_SOURCE_KEY,
    state.followingDevice ? "auto" : "manual",
  );
}

const prefsSlice = createSlice({
  name: "prefs",
  initialState,
  reducers: {
    setCurrency(state, action: PayloadAction<string>) {
      state.currency = action.payload;
      state.followingDevice = false;
      persist(state);
    },
    setLocale(state, action: PayloadAction<string>) {
      state.locale = action.payload;
      state.followingDevice = false;
      persist(state);
    },
    /**
     * Pin the display country (flag pill) to an explicit ISO-3166 code.
     * Pass `null` to return to auto-detection (the shipped default).
     */
    setCountryCode(state, action: PayloadAction<string | null>) {
      const code = action.payload;
      state.countryCode =
        typeof code === "string" && /^[A-Za-z]{2}$/.test(code.trim())
          ? code.trim().toUpperCase()
          : null;
      // Pinning the flag alone does NOT flip followingDevice off for
      // currency/language — a user may want "USD prices, US flag" while
      // still letting language follow the device. Matches web.
      persist(state);
    },
    /**
     * Reset language + currency + flag back to whatever the device currently
     * reports. Mirrors web's "Use device settings" button in
     * `LocalePreferences`.
     */
    resetToDevice(state) {
      const detected = detectDeviceLocale();
      state.currency = detected.currency;
      state.locale = detected.languageTag;
      state.countryCode = null;
      state.followingDevice = true;
      persist(state);
    },
  },
  extraReducers: (builder) => {
    builder.addCase(hydratePrefs.fulfilled, (state, action) => {
      state.currency = action.payload.currency || DEFAULT_CURRENCY.code;
      state.locale = action.payload.locale || DEFAULT_LANGUAGE.tag;
      const cc = action.payload.countryCode;
      state.countryCode =
        typeof cc === "string" && /^[A-Za-z]{2}$/.test(cc.trim())
          ? cc.trim().toUpperCase()
          : null;
      state.followingDevice = action.payload.followingDevice !== false;
      state.hydrated = true;
    });
    builder.addCase(hydratePrefs.rejected, (state) => {
      // On storage failure fall back to device detection rather than NGN.
      const detected = detectDeviceLocale();
      state.currency = detected.currency;
      state.locale = detected.languageTag;
      state.countryCode = null;
      state.followingDevice = true;
      state.hydrated = true;
    });
  },
});

export const {
  setCurrency,
  setLocale,
  setCountryCode,
  resetToDevice,
} = prefsSlice.actions;
export default prefsSlice.reducer;
