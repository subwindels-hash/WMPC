import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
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

const initialState: PrefsState = {
  currency: DEFAULT_CURRENCY.code,
  locale: DEFAULT_LANGUAGE.tag,
  countryCode: null,
  followingDevice: true,
  hydrated: false,
};

/**
 * Load persisted prefs. When nothing is saved yet, fall back to the
 * device-detected currency/language (mirrors web's `applyDetectedPreferences`
 * first-visit behaviour) rather than hard-coding NGN/en-NG.
 */
export const hydratePrefs = createAsyncThunk("prefs/hydrate", async () => {
  const stored = await loadDisplayPrefs();
  if (stored) {
    return {
      currency: stored.currency || DEFAULT_CURRENCY.code,
      locale: stored.locale || DEFAULT_LANGUAGE.tag,
      countryCode:
        typeof stored.countryCode === "string" &&
        /^[A-Za-z]{2}$/.test(stored.countryCode.trim())
          ? stored.countryCode.trim().toUpperCase()
          : null,
      // Any persisted value is treated as a manual (or previously detected)
      // choice; we stop following the device *only* when an explicit manual
      // flag was stored. `undefined`/legacy entries default to true so the
      // first upgrade doesn't flip existing users off auto.
      followingDevice: stored.followingDevice !== false,
    };
  }
  // First launch: adopt the device's own language + currency. The user can
  // override from the footer pickers; a manual pick flips followingDevice
  // to false via each reducer below.
  const detected = detectDeviceLocale();
  return {
    currency: detected.currency,
    locale: detected.languageTag,
    countryCode: null,
    followingDevice: true,
  };
});

function persist(state: PrefsState) {
  void saveDisplayPrefs({
    currency: state.currency,
    locale: state.locale,
    countryCode: state.countryCode,
    followingDevice: state.followingDevice,
  });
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
      state.followingDevice = false;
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
