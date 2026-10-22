import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice';
import userReducer from './userSlice';
import walletReducer from './walletSlice';
import orderReducer from './orderSlice';
import cartReducer from './cartSlice';
import realtimeReducer from './realtimeSlice';
import { realtimeMiddleware } from './realtimeMiddleware';
import {
  productReducer,
  wishlistReducer,
  subscriptionReducer,
  affiliateReducer,
  eventReducer,
  notificationReducer,
  chatReducer,
  livestreamReducer,
  shipmentReducer,
  commissionReducer,
  searchReducer,
  reviewReducer,
  analyticsReducer,
} from './session3Slices';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    user: userReducer,
    wallet: walletReducer,
    orders: orderReducer,
    cart: cartReducer,
    products: productReducer,
    wishlist: wishlistReducer,
    subscriptions: subscriptionReducer,
    affiliate: affiliateReducer,
    events: eventReducer,
    notifications: notificationReducer,
    chat: chatReducer,
    live: livestreamReducer,
    shipments: shipmentReducer,
    commission: commissionReducer,
    search: searchReducer,
    reviews: reviewReducer,
    analytics: analyticsReducer,
    realtime: realtimeReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      // Envelopes are plain JSON from the server; keep the default checks but
      // allow the real-time signal to carry arbitrary (already sanitized)
      // payloads without a dev-mode warning storm.
      serializableCheck: {
        ignoredActionPaths: ['payload.envelope.payload', 'meta.arg'],
      },
    }).concat(realtimeMiddleware),
  devTools: process.env.NODE_ENV !== 'production',
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
