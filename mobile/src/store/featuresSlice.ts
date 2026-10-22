/**
 * Platform feature flags — fetched from existing Super Admin feature-control API.
 * Mobile never hard-codes feature availability when the backend can gate it.
 */
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import AsyncStorage from "@react-native-async-storage/async-storage";
import api, { unwrap } from "../api/client";
import { FEATURES_CACHE_KEY, FEATURES_CACHE_TTL_MS } from "../constants/config";
import type { PlatformFeatures } from "../types";

interface FeaturesState {
  features: PlatformFeatures;
  loaded: boolean;
  updatedAt: number | null;
}

const DEFAULT_FEATURES: PlatformFeatures = {
  "search.image": true,
  "search.voice": true,
  "ai_platform.customer_care": true,
  streaming: true,
  subscriptions: true,
  commerce: true,
  "commerce.digital": true,
  affiliates: true,
  wallet: true,
  media_360: true,
  "communication_hub.announcements": true,
  "communication_hub.telegram": true,
  "communication_hub.whatsapp": true,
};

const initialState: FeaturesState = {
  features: DEFAULT_FEATURES,
  loaded: false,
  updatedAt: null,
};

export const loadPlatformFeatures = createAsyncThunk(
  "features/load",
  async () => {
    try {
      const cached = await AsyncStorage.getItem(FEATURES_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as {
          at: number;
          features: PlatformFeatures;
        };
        if (Date.now() - parsed.at < FEATURES_CACHE_TTL_MS) {
          return parsed.features;
        }
      }
    } catch {
      /* ignore cache errors */
    }

    try {
      // `/platform-features` and `/platform-features/public` do not exist on
      // this API — both 404'd behind the .catch below, so every launch silently
      // fell through to DEFAULT_FEATURES and no server-side flag ever reached
      // the app. The real public surface is GET /feature-flags (unauthenticated;
      // `resolveFlags` returns a resolved Record<string, boolean> honouring
      // rollout percentages), which the `Object.assign` branch below already
      // handles. Admin listing lives at /feature-flags/admin and needs
      // ADMIN/SUPER_ADMIN, so it is deliberately not used here.
      const res = await api.get("/feature-flags");
      const data = unwrap<any>(res);
      const map: PlatformFeatures = { ...DEFAULT_FEATURES };
      const list = Array.isArray(data)
        ? data
        : (data?.features ?? data?.items ?? []);
      if (Array.isArray(list)) {
        for (const f of list) {
          const key = f.key ?? f.feature_key;
          if (!key) continue;
          const status =
            f.status ??
            f.default_status ??
            (f.enabled ? "ENABLED" : "DISABLED");
          map[key] =
            status === "ENABLED" || status === "BETA" || f.enabled === true;
        }
      } else if (data && typeof data === "object") {
        Object.assign(map, data);
      }
      await AsyncStorage.setItem(
        FEATURES_CACHE_KEY,
        JSON.stringify({ at: Date.now(), features: map }),
      );
      return map;
    } catch {
      return DEFAULT_FEATURES;
    }
  },
);

const featuresSlice = createSlice({
  name: "features",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(loadPlatformFeatures.fulfilled, (state, action) => {
      state.features = action.payload;
      state.loaded = true;
      state.updatedAt = Date.now();
    });
  },
});

/** True unless the feature is explicitly disabled. */
export function isFeatureEnabled(
  features: PlatformFeatures,
  key: string,
): boolean {
  const v = features[key];
  if (v === undefined || v === null) return true;
  if (typeof v === "boolean") return v;
  if (typeof v === "object") {
    if (v.enabled === false) return false;
    if (v.status && !["ENABLED", "BETA"].includes(String(v.status)))
      return false;
  }
  return true;
}

export default featuresSlice.reducer;
