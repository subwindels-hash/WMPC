/**
 * Tests for the prefs slice — especially the auto-detect currency/language
 * behaviour that caused the "always NGN" regression on mobile web.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import reducer, {
  hydratePrefs,
  resetToDevice,
  setCurrency,
  setLocale,
} from "../src/store/prefsSlice";
import { configureStore } from "@reduxjs/toolkit";

jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageTag: "en-US" }],
  getCalendars: () => [{ timeZone: "America/New_York" }],
}));

function mkStore() {
  return configureStore({
    reducer: { prefs: reducer },
  });
}

beforeEach(() => {
  // @ts-expect-error — mock API
  AsyncStorage.clear?.();
  return AsyncStorage.multiRemove
    ? AsyncStorage.multiRemove([
        "wmpc:display_prefs",
        "wmpc_display_currency",
        "wmpc:currency",
        "wmpc_display_language",
        "wmpc:lang",
        "wmpc:locale-source",
      ])
    : Promise.resolve();
});

describe("hydratePrefs", () => {
  it("auto-detects USD on first launch when the device reports en-US/NY", async () => {
    const store = mkStore();
    await store.dispatch(hydratePrefs());
    const s = store.getState().prefs;
    // English is canonicalised to en-NG (the platform default English tag) —
    // what we really care about is that currency came off NGN.
    expect(s.currency).toBe("USD");
    expect(s.locale.split(/[-_]/)[0]).toBe("en");
    expect(s.followingDevice).toBe(true);
  });

  it("persists manual choices and reuses them on next launch", async () => {
    const store = mkStore();
    await store.dispatch(hydratePrefs());
    store.dispatch(setCurrency("GBP"));
    store.dispatch(setLocale("fr-FR"));

    const store2 = mkStore();
    await store2.dispatch(hydratePrefs());
    const s = store2.getState().prefs;
    expect(s.currency).toBe("GBP");
    expect(s.locale).toBe("fr-FR");
    expect(s.followingDevice).toBe(false);
  });

  it("re-detects from device signals on boot when followingDevice is true", async () => {
    // First launch: writes detected values with followingDevice=true.
    const s1 = mkStore();
    await s1.dispatch(hydratePrefs());
    expect(s1.getState().prefs.currency).toBe("USD");

    // Simulate a different device (e.g. traveller who previously had NGN
    // saved from a legacy install) without flipping followingDevice.
    await AsyncStorage.setItem(
      "wmpc:display_prefs",
      JSON.stringify({
        currency: "NGN",
        locale: "en-NG",
        countryCode: null,
        followingDevice: true,
      }),
    );

    const s2 = mkStore();
    await s2.dispatch(hydratePrefs());
    const s = s2.getState().prefs;
    // Should re-detect, not trust the stale NGN value.
    expect(s.currency).toBe("USD");
    expect(s.followingDevice).toBe(true);
  });

  it("picks up manual choices written via web localstorage keys", async () => {
    await AsyncStorage.setItem("wmpc:currency", "EUR");
    await AsyncStorage.setItem("wmpc:lang", "fr");
    await AsyncStorage.setItem("wmpc:locale-source", "manual");
    const store = mkStore();
    await store.dispatch(hydratePrefs());
    const s = store.getState().prefs;
    expect(s.currency).toBe("EUR");
    expect(s.locale.split(/[-_]/)[0]).toBe("fr");
    expect(s.followingDevice).toBe(false);
  });

  it("resetToDevice clears manual overrides and re-runs detection", async () => {
    const store = mkStore();
    store.dispatch(setCurrency("JPY"));
    store.dispatch(setLocale("ja-JP"));
    expect(store.getState().prefs.followingDevice).toBe(false);
    await store.dispatch(resetToDevice());
    const s = store.getState().prefs;
    expect(s.currency).toBe("USD");
    expect(s.followingDevice).toBe(true);
  });
});
