import { configureStore } from "@reduxjs/toolkit";
import { useDispatch, useSelector, TypedUseSelectorHook } from "react-redux";
import authReducer from "./authSlice";
import cartReducer from "./cartSlice";
import featuresReducer from "./featuresSlice";
import locationReducer from "./locationSlice";
import prefsReducer from "./prefsSlice";
import realtimeReducer from "./realtimeSlice";
import { realtimeMiddleware } from "./realtimeMiddleware";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    cart: cartReducer,
    features: featuresReducer,
    location: locationReducer,
    prefs: prefsReducer,
    realtime: realtimeReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(
      realtimeMiddleware,
    ),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = () => useDispatch<AppDispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;
