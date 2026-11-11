import { configureStore } from '@reduxjs/toolkit';
import { googleAdsMiddleware } from '@/lib/googleAds/middleware';
import authReducer from './authSlice';
import userReducer from './userSlice';
import walletReducer from './walletSlice';
import orderReducer from './orderSlice';
import cartReducer from './cartSlice';
import productReactionsReducer from './productReactionsSlice';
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
    productReactions: productReactionsReducer,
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
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(googleAdsMiddleware),
  devTools: process.env.NODE_ENV !== 'production',
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
