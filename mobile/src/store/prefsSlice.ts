import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { loadDisplayPrefs, saveDisplayPrefs } from "../api/storage";
import { DEFAULT_CURRENCY } from "../theme/format";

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
  hydrated: boolean;
}

const initialState: PrefsState = {
  currency: DEFAULT_CURRENCY.code,
  locale: "en-NG",
  countryCode: null,
  hydrated: false,
};

export const hydratePrefs = createAsyncThunk("prefs/hydrate", async () => {
  const stored = await loadDisplayPrefs();
  return (
    stored ?? {
      currency: DEFAULT_CURRENCY.code,
      locale: "en-NG",
      countryCode: null,
    }
  );
});

const prefsSlice = createSlice({
  name: "prefs",
  initialState,
  reducers: {
    setCurrency(state, action: PayloadAction<string>) {
      state.currency = action.payload;
      void saveDisplayPrefs({
        currency: state.currency,
        locale: state.locale,
        countryCode: state.countryCode,
      });
    },
    setLocale(state, action: PayloadAction<string>) {
      state.locale = action.payload;
      void saveDisplayPrefs({
        currency: state.currency,
        locale: state.locale,
        countryCode: state.countryCode,
      });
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
      void saveDisplayPrefs({
        currency: state.currency,
        locale: state.locale,
        countryCode: state.countryCode,
      });
    },
  },
  extraReducers: (builder) => {
    builder.addCase(hydratePrefs.fulfilled, (state, action) => {
      state.currency = action.payload.currency || DEFAULT_CURRENCY.code;
      state.locale = action.payload.locale || "en-NG";
      const cc = (action.payload as { countryCode?: string | null }).countryCode;
      state.countryCode =
        typeof cc === "string" && /^[A-Za-z]{2}$/.test(cc.trim())
          ? cc.trim().toUpperCase()
          : null;
      state.hydrated = true;
    });
    builder.addCase(hydratePrefs.rejected, (state) => {
      state.hydrated = true;
    });
  },
});

export const { setCurrency, setLocale, setCountryCode } = prefsSlice.actions;
export default prefsSlice.reducer;
