import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import api from '@/lib/api';
import {
  Review,
  SubscriptionPlan,
  UserSubscription,
  AffiliateLink,
  AffiliateReferral,
  EventItem,
  TicketPurchase,
  NotificationItem,
  Conversation,
  ChatMessage,
  LiveStream,
  Shipment,
  CommissionRecord,
  SearchSuggestion,
} from '@/types/session3.types';
import { Product as ProductType } from '@/types/product.types';

type Product = ProductType;

// ============================================================
// Session 3 — Redux slices (one per domain, thin + typed)
// ============================================================

// ---- Products ----

interface ProductState {
  items: ProductType[];
  featured: ProductType[];
  detail: ProductType | null;
  detailRequestId: string | null;
  categories: Array<{ id: number; name: string; slug: string }>;
  loading: boolean;
  error: string | null;
}

const initialProductState: ProductState = { items: [], featured: [], detail: null, detailRequestId: null, categories: [], loading: false, error: null };

export const fetchProducts = createAsyncThunk('products/list', async (params: Record<string, unknown> = {}, { rejectWithValue }) => {
  try {
    const res = await api.get('/products', { params });
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue(err.response?.data?.error?.message || 'Failed to load products');
  }
});

export const fetchProductDetail = createAsyncThunk('products/detail', async (id: number, { rejectWithValue, signal }) => {
  try {
    const res = await api.get(`/products/${id}`, { signal });
    if (res.data?.data?.id !== id) throw new Error('Invalid product response');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue(err.response?.data?.error?.message || 'Failed to load product');
  }
});

export const fetchCategories = createAsyncThunk('products/categories', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/products/categories');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load categories');
  }
});

const productSlice = createSlice({
  name: 'products',
  initialState: initialProductState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchProducts.fulfilled, (state, action) => { state.loading = false; state.items = action.payload; })
      .addCase(fetchProducts.rejected, (state, action) => { state.loading = false; state.error = action.payload as string; })
      .addCase(fetchProductDetail.pending, (state, action) => { state.detailRequestId = action.meta.requestId; state.detail = null; })
      .addCase(fetchProductDetail.fulfilled, (state, action) => {
        if (state.detailRequestId !== action.meta.requestId) return;
        state.detail = action.payload; state.detailRequestId = null;
      })
      .addCase(fetchProductDetail.rejected, (state, action) => {
        if (state.detailRequestId !== action.meta.requestId) return;
        state.detail = null; state.detailRequestId = null;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => { state.categories = action.payload; });
  },
});

// ---- Wishlist ----

interface WishlistState { items: Product[]; loading: boolean; error: string | null }

const initialWishlistState: WishlistState = { items: [], loading: false, error: null };

export const fetchWishlist = createAsyncThunk('wishlist/list', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/wishlist');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue(err.response?.data?.error?.message || 'Failed to load wishlist');
  }
});

export const addToWishlist = createAsyncThunk('wishlist/add', async (productId: number, { rejectWithValue }) => {
  try {
    const res = await api.post('/wishlist', { productId });
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue(err.response?.data?.error?.message || 'Failed to add to wishlist');
  }
});

export const removeFromWishlist = createAsyncThunk('wishlist/remove', async (productId: number, { rejectWithValue }) => {
  try {
    await api.delete(`/wishlist/${productId}`);
    return productId;
  } catch (err: any) {
    return rejectWithValue('Failed to remove from wishlist');
  }
});

const wishlistSlice = createSlice({
  name: 'wishlist',
  initialState: initialWishlistState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchWishlist.pending, (state) => { state.loading = true; })
      .addCase(fetchWishlist.fulfilled, (state, action) => { state.loading = false; state.items = action.payload; })
      .addCase(fetchWishlist.rejected, (state, action) => { state.loading = false; state.error = action.payload as string; })
      .addCase(removeFromWishlist.fulfilled, (state, action) => {
        state.items = state.items.filter((i: any) => i.product_id !== action.payload && i.product?.id !== action.payload);
      });
  },
});

// ---- Subscriptions ----

interface SubscriptionState {
  plans: SubscriptionPlan[];
  mine: UserSubscription | null;
  loading: boolean;
  error: string | null;
}

const initialSubscriptionState: SubscriptionState = { plans: [], mine: null, loading: false, error: null };

export const fetchPlans = createAsyncThunk('subscriptions/plans', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/subscriptions/plans');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load plans');
  }
});

export const fetchMySubscription = createAsyncThunk('subscriptions/mine', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/subscriptions/me');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load subscription');
  }
});

export const subscribeToPlan = createAsyncThunk('subscriptions/subscribe', async (planId: number, { rejectWithValue }) => {
  try {
    const res = await api.post('/subscriptions/subscribe', { planId });
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue(err.response?.data?.error?.message || 'Subscription failed');
  }
});

export const cancelSubscription = createAsyncThunk('subscriptions/cancel', async (_, { rejectWithValue }) => {
  try {
    const res = await api.post('/subscriptions/cancel', {});
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to cancel subscription');
  }
});

const subscriptionSlice = createSlice({
  name: 'subscriptions',
  initialState: initialSubscriptionState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchPlans.fulfilled, (state, action) => { state.plans = action.payload; })
      .addCase(fetchMySubscription.fulfilled, (state, action) => { state.mine = action.payload; })
      .addCase(subscribeToPlan.fulfilled, (state, action) => { state.mine = action.payload; })
      .addCase(cancelSubscription.fulfilled, (state, action) => { state.mine = action.payload; })
      .addCase(subscribeToPlan.rejected, (state, action) => { state.error = action.payload as string; });
  },
});

// ---- Affiliate ----

interface AffiliateState {
  links: AffiliateLink[];
  referrals: AffiliateReferral[];
  totals: { earned: string; referrals: number };
  loading: boolean;
  error: string | null;
}

const initialAffiliateState: AffiliateState = { links: [], referrals: [], totals: { earned: '0', referrals: 0 }, loading: false, error: null };

export const fetchMyLinks = createAsyncThunk('affiliate/links', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/affiliate/my-links');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load affiliate links');
  }
});

export const fetchMyReferrals = createAsyncThunk('affiliate/referrals', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/affiliate/my-referrals');
    return res.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load referrals');
  }
});

const affiliateSlice = createSlice({
  name: 'affiliate',
  initialState: initialAffiliateState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchMyLinks.fulfilled, (state, action) => { state.links = action.payload; })
      .addCase(fetchMyReferrals.fulfilled, (state, action) => {
        state.referrals = action.payload.data ?? [];
        state.totals = action.payload.meta?.totals ?? state.totals;
      });
  },
});

// ---- Events ----

interface EventState {
  events: EventItem[];
  detail: EventItem | null;
  myTickets: TicketPurchase[];
  loading: boolean;
  error: string | null;
}

const initialEventState: EventState = { events: [], detail: null, myTickets: [], loading: false, error: null };

export const fetchEvents = createAsyncThunk('events/list', async (params: Record<string, unknown> = {}, { rejectWithValue }) => {
  try {
    const res = await api.get('/events', { params });
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load events');
  }
});

export const fetchEventDetail = createAsyncThunk('events/detail', async (id: number, { rejectWithValue }) => {
  try {
    const res = await api.get(`/events/${id}`);
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load event');
  }
});

export const fetchMyTickets = createAsyncThunk('events/my-tickets', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/events/my/tickets');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load tickets');
  }
});

const eventSlice = createSlice({
  name: 'events',
  initialState: initialEventState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchEvents.fulfilled, (state, action) => { state.events = action.payload; })
      .addCase(fetchEventDetail.fulfilled, (state, action) => { state.detail = action.payload; })
      .addCase(fetchMyTickets.fulfilled, (state, action) => { state.myTickets = action.payload; });
  },
});

// ---- Notifications ----

interface NotificationState {
  items: NotificationItem[];
  unread: number;
  loading: boolean;
}

const initialNotificationState: NotificationState = { items: [], unread: 0, loading: false };

export const fetchNotifications = createAsyncThunk('notifications/list', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/notifications');
    return { items: res.data.data, unread: res.data.meta?.unread ?? 0 };
  } catch (err: any) {
    return rejectWithValue('Failed to load notifications');
  }
});

export const markNotificationRead = createAsyncThunk('notifications/read', async (id: number, { rejectWithValue }) => {
  try {
    await api.put(`/notifications/${id}/read`);
    return id;
  } catch (err: any) {
    return rejectWithValue('Failed to mark read');
  }
});

const notificationSlice = createSlice({
  name: 'notifications',
  initialState: initialNotificationState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.items = action.payload.items;
        state.unread = action.payload.unread;
      })
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        const n = state.items.find((i) => i.id === action.payload);
        if (n && !n.read_at) {
          n.read_at = new Date().toISOString();
          state.unread = Math.max(0, state.unread - 1);
        }
      });
  },
});

// ---- Chat ----

interface ChatState {
  conversations: Conversation[];
  active: Conversation | null;
  messages: ChatMessage[];
  loading: boolean;
  error: string | null;
  messagesLoading: boolean;
  messagesError: string | null;
}

const initialChatState: ChatState = { conversations: [], active: null, messages: [], loading: false, error: null, messagesLoading: false, messagesError: null };

export const fetchConversations = createAsyncThunk('chat/conversations', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/chat/conversations');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load conversations');
  }
});

export const fetchMessages = createAsyncThunk('chat/messages', async (conversationId: number, { rejectWithValue }) => {
  try {
    const res = await api.get(`/chat/conversations/${conversationId}/messages`);
    return { conversationId, messages: res.data.data };
  } catch (err: any) {
    return rejectWithValue('Failed to load messages');
  }
});

export const createDirectConversation = createAsyncThunk('chat/create-direct', async (userId: number, { rejectWithValue }) => {
  try {
    const res = await api.post('/chat/conversations/direct', { userId });
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to create conversation');
  }
});

const chatSlice = createSlice({
  name: 'chat',
  initialState: initialChatState,
  reducers: {
    setActiveConversation(state, action: PayloadAction<Conversation | null>) { state.active = action.payload; state.messages = []; state.messagesError = null; state.messagesLoading = false; },
    appendMessage(state, action: PayloadAction<ChatMessage>) {
      state.messages = [...state.messages.filter((m) => m.id !== action.payload.id), action.payload];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchConversations.pending, state => { state.loading = true; state.error = null; })
      .addCase(fetchConversations.fulfilled, (state, action) => { state.conversations = action.payload; state.loading = false; })
      .addCase(fetchConversations.rejected, state => { state.loading = false; state.error = 'Conversations could not be loaded.'; })
      .addCase(fetchMessages.pending, (state, action) => { if (state.active?.id === action.meta.arg) { state.messagesLoading = true; state.messagesError = null; } })
      .addCase(fetchMessages.rejected, (state, action) => { if (state.active?.id === action.meta.arg) { state.messagesLoading = false; state.messagesError = 'Messages could not be loaded.'; } })
      .addCase(fetchMessages.fulfilled, (state, action) => {
        if (state.active?.id === action.payload.conversationId) { state.messages = [...new Map([...action.payload.messages, ...state.messages].map(message => [message.id, message])).values()]; state.messagesLoading = false; state.messagesError = null; }
      })
      .addCase(createDirectConversation.fulfilled, (state, action) => {
        if (state.active?.id !== action.payload.id) { state.messages = []; state.messagesError = null; state.messagesLoading = false; }
        state.active = action.payload;
        if (!state.conversations.some((c) => c.id === action.payload.id)) {
          state.conversations = [action.payload, ...state.conversations];
        }
      });
  },
});

// ---- Live streams ----

interface LiveStreamState { streams: LiveStream[]; active: LiveStream | null; loading: boolean }

const initialLiveState: LiveStreamState = { streams: [], active: null, loading: false };

export const fetchStreams = createAsyncThunk('live/list', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/livestreams');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load streams');
  }
});

const livestreamSlice = createSlice({
  name: 'live',
  initialState: initialLiveState,
  reducers: {
    setActiveStream(state, action: PayloadAction<LiveStream | null>) { state.active = action.payload; },
  },
  extraReducers: (builder) => {
    builder.addCase(fetchStreams.fulfilled, (state, action) => { state.streams = action.payload; });
  },
});

// ---- Shipments ----

interface ShipmentState { shipments: Shipment[]; tracking: Shipment | null; loading: boolean }

const initialShipmentState: ShipmentState = { shipments: [], tracking: null, loading: false };

export const fetchDeliveryJobs = createAsyncThunk('shipments/driver-jobs', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/shipments/driver/jobs');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load delivery jobs');
  }
});

export const fetchVendorShipments = createAsyncThunk('shipments/vendor', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/shipments/vendor/all');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load shipments');
  }
});

export const trackShipment = createAsyncThunk('shipments/track', async (trackingNumber: string, { rejectWithValue }) => {
  try {
    const res = await api.get(`/shipments/track/${trackingNumber}`);
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Invalid tracking number');
  }
});

const shipmentSlice = createSlice({
  name: 'shipments',
  initialState: initialShipmentState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchDeliveryJobs.fulfilled, (state, action) => { state.shipments = action.payload; })
      .addCase(fetchVendorShipments.fulfilled, (state, action) => { state.shipments = action.payload; })
      .addCase(trackShipment.fulfilled, (state, action) => { state.tracking = action.payload; });
  },
});

// ---- Commission ----

interface CommissionState { records: CommissionRecord[]; totals: { pending: string; pendingCount: number; paid: string; paidCount: number }; loading: boolean }

const initialCommissionState: CommissionState = { records: [], totals: { pending: '0', pendingCount: 0, paid: '0', paidCount: 0 }, loading: false };

export const fetchCommissionSummary = createAsyncThunk('commission/summary', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/commissions/vendor/summary');
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load commission summary');
  }
});

const commissionSlice = createSlice({
  name: 'commission',
  initialState: initialCommissionState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(fetchCommissionSummary.fulfilled, (state, action) => {
      state.records = action.payload.records;
      state.totals = action.payload.totals;
    });
  },
});

// ---- Search ----

interface SearchState {
  query: string;
  suggestions: SearchSuggestion[];
  tags: Array<{ type: string; label: string }>;
  vendors: SearchSuggestion[];
  loading: boolean;
  requestId: string | null;
}

const initialSearchState: SearchState = { query: '', suggestions: [], tags: [], vendors: [], loading: false, requestId: null };

export const fetchAutocomplete = createAsyncThunk('search/autocomplete', async (q: string, { rejectWithValue, signal }) => {
  try {
    // Pass the AbortSignal through so typing a new term cancels the previous
    // in-flight request instead of letting it consume bandwidth and arrive
    // late to overwrite fresher suggestions.
    const res = await api.get('/search/autocomplete', { params: { q }, signal });
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Autocomplete failed');
  }
});

const searchSlice = createSlice({
  name: 'search',
  initialState: initialSearchState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchAutocomplete.pending, (state, action) => {
        state.loading = true;
        state.query = action.meta.arg;
        state.suggestions = [];
        state.tags = [];
        state.vendors = [];
        // Track the newest request so a slow older response can never
        // overwrite suggestions for a newer query (stale-response guard).
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchAutocomplete.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.loading = false;
        state.suggestions = action.payload.suggestions ?? [];
        state.tags = action.payload.tags ?? [];
        state.vendors = action.payload.vendors ?? [];
      })
      .addCase(fetchAutocomplete.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.loading = false;
      });
  },
});

// ---- Reviews ----

interface ReviewState { reviews: Review[]; distribution: Array<{ rating: number; is_demo: boolean; count: number }>; loading: boolean; productId: number | null; requestId: string | null; error: string | null }

const initialReviewState: ReviewState = { reviews: [], distribution: [], loading: false, productId: null, requestId: null, error: null };

export const fetchProductReviews = createAsyncThunk('reviews/list', async (productId: number, { rejectWithValue, signal }) => {
  try {
    const res = await api.get(`/reviews/product/${productId}`, { signal });
    if (!Array.isArray(res.data?.data) || res.data.data.some((review: Review) => !Number.isSafeInteger(review?.id) || review.id <= 0 || review.product_id !== productId || !Number.isInteger(review.rating) || review.rating < 1 || review.rating > 5)) throw new Error('Invalid reviews response');
    return { reviews: res.data.data as Review[], distribution: (res.data.meta?.distribution ?? []) as ReviewState['distribution'] };
  } catch (err: any) {
    return rejectWithValue('Failed to load reviews');
  }
});

const reviewSlice = createSlice({
  name: 'reviews',
  initialState: initialReviewState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchProductReviews.pending, (state, action) => {
        state.productId = action.meta.arg; state.requestId = action.meta.requestId;
        state.reviews = []; state.loading = true; state.error = null;
      })
      .addCase(fetchProductReviews.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.reviews = action.payload.reviews; state.distribution = action.payload.distribution; state.loading = false; state.requestId = null;
      })
      .addCase(fetchProductReviews.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.loading = false; state.requestId = null;
        state.error = action.meta.aborted ? null : 'Reviews could not be loaded. No replacement reviews are shown.';
      });
  },
});

// ---- Analytics ----

interface AnalyticsState { vendor: Record<string, unknown> | null; loading: boolean }

const initialAnalyticsState: AnalyticsState = { vendor: null, loading: false };

export const fetchVendorAnalytics = createAsyncThunk('analytics/vendor', async (days: number = 30, { rejectWithValue }) => {
  try {
    const res = await api.get('/analytics/vendor/dashboard', { params: { days } });
    return res.data.data;
  } catch (err: any) {
    return rejectWithValue('Failed to load analytics');
  }
});

const analyticsSlice = createSlice({
  name: 'analytics',
  initialState: initialAnalyticsState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(fetchVendorAnalytics.fulfilled, (state, action) => { state.vendor = action.payload; });
  },
});

// ---- Exports ----

export const productReducer = productSlice.reducer;
export const wishlistReducer = wishlistSlice.reducer;
export const subscriptionReducer = subscriptionSlice.reducer;
export const affiliateReducer = affiliateSlice.reducer;
export const eventReducer = eventSlice.reducer;
export const notificationReducer = notificationSlice.reducer;
export const chatReducer = chatSlice.reducer;
export const livestreamReducer = livestreamSlice.reducer;
export const shipmentReducer = shipmentSlice.reducer;
export const commissionReducer = commissionSlice.reducer;
export const searchReducer = searchSlice.reducer;
export const reviewReducer = reviewSlice.reducer;
export const analyticsReducer = analyticsSlice.reducer;

export const { setActiveConversation, appendMessage } = chatSlice.actions;
export const { setActiveStream } = livestreamSlice.actions;
