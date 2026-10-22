import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { loadDisplayPrefs, saveDisplayPrefs } from "../api/storage";
import { DEFAULT_CURRENCY } from "../theme/format";

interface PrefsState {
  currency: string;
  locale: string;
  hydrated: boolean;
}

const initialState: PrefsState = {
  currency: DEFAULT_CURRENCY.code,
  locale: "en-NG",
  hydrated: false,
};

export const hydratePrefs = createAsyncThunk("prefs/hydrate", async () => {
  const stored = await loadDisplayPrefs();
  return stored ?? { currency: DEFAULT_CURRENCY.code, locale: "en-NG" };
});

const prefsSlice = createSlice({
  name: "prefs",
  initialState,
  reducers: {
    setCurrency(state, action: PayloadAction<string>) {
      state.currency = action.payload;
      void saveDisplayPrefs({ currency: state.currency, locale: state.locale });
    },
    setLocale(state, action: PayloadAction<string>) {
      state.locale = action.payload;
      void saveDisplayPrefs({ currency: state.currency, locale: state.locale });
    },
  },
  extraReducers: (builder) => {
    builder.addCase(hydratePrefs.fulfilled, (state, action) => {
      state.currency = action.payload.currency || DEFAULT_CURRENCY.code;
      state.locale = action.payload.locale || "en-NG";
      state.hydrated = true;
    });
    builder.addCase(hydratePrefs.rejected, (state) => {
      state.hydrated = true;
    });
  },
});

export const { setCurrency, setLocale } = prefsSlice.actions;
export default prefsSlice.reducer;
