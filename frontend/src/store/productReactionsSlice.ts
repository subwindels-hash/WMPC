import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import api from '@/lib/api';
import type { ApiResponse } from '@/types/auth.types';
import type { ProductReaction, ProductReactionSummary } from '@/types/product.types';
import { logout, sessionCleared } from './authSlice';

export interface ReactionEntry {
  summary?: ProductReactionSummary;
  previous?: ProductReactionSummary;
  loading: boolean;
  pending: boolean;
  error: string | null;
  readRequestId?: string;
  writeRequestId?: string;
}
export interface ProductReactionsState {
  viewerId: number | null;
  byProduct: Record<number, ReactionEntry>;
}
const initialState: ProductReactionsState = { viewerId: null, byProduct: {} };
const newEntry = (): ReactionEntry => ({ loading: false, pending: false, error: null });

type ThunkConfig = { state: { productReactions: ProductReactionsState }; rejectValue: string };
function isSummary(value: ProductReactionSummary | undefined, viewerId: number | null): value is ProductReactionSummary {
  return Boolean(value && value.viewer_id === viewerId && Number.isInteger(value.product_id) && value.product_id > 0
    && Number.isInteger(value.like_count) && value.like_count >= 0
    && Number.isInteger(value.unlike_count) && value.unlike_count >= 0
    && (value.user_reaction === null || value.user_reaction === 'LIKE' || value.user_reaction === 'UNLIKE'));
}

export const loadProductReactions = createAsyncThunk<ProductReactionSummary[], { ids: number[]; viewerId: number | null }, ThunkConfig>(
  'productReactions/load',
  async ({ ids, viewerId }, { rejectWithValue }) => {
    try {
      const response = await api.get<ApiResponse<ProductReactionSummary[]>>('/products/reactions', { params: { ids: ids.join(',') } });
      const summaries = response.data.data;
      if (!Array.isArray(summaries) || summaries.some((summary) => !isSummary(summary, viewerId))) throw new Error('Invalid reaction response');
      return summaries;
    } catch {
      return rejectWithValue('Reaction counts are unavailable. Please retry.');
    }
  },
  { condition: ({ viewerId }, { getState }) => getState().productReactions?.viewerId === viewerId },
);

export const saveProductReaction = createAsyncThunk<ProductReactionSummary, { productId: number; reaction: ProductReaction | null }, ThunkConfig>(
  'productReactions/save',
  async ({ productId, reaction }, { getState, rejectWithValue }) => {
    const viewerId = getState().productReactions.viewerId;
    try {
      const response = await api.put<ApiResponse<ProductReactionSummary>>(`/products/${productId}/reaction`, { reaction });
      const summary = response.data.data;
      if (!isSummary(summary, viewerId) || summary.product_id !== productId) throw new Error('Invalid reaction response');
      return summary;
    } catch {
      // The request may have committed before a network failure. Retrying an
      // absolute PUT (including null) is safe; a server-side toggle is not.
      return rejectWithValue('Could not confirm your reaction. Please retry.');
    }
  },
  {
    condition: ({ productId }, { getState }) => {
      const state = getState().productReactions;
      const entry = state?.byProduct[productId];
      return state?.viewerId != null && Boolean(entry?.summary) && !entry?.pending && !entry?.loading;
    },
  },
);

const slice = createSlice({
  name: 'productReactions',
  initialState,
  reducers: {
    reactionViewerChanged(state, action: PayloadAction<number | null>) {
      if (state.viewerId !== action.payload) return { viewerId: action.payload, byProduct: {} };
    },
    seedProductReaction(state, action: PayloadAction<ProductReactionSummary>) {
      const summary = action.payload;
      if (!isSummary(summary, state.viewerId)) return;
      const entry = state.byProduct[summary.product_id] ??= newEntry();
      // An old listing prop must never undo a pending/successful reaction.
      if (!entry.summary && !entry.pending) entry.summary = summary;
    },
  },
  extraReducers(builder) {
    builder.addCase(sessionCleared, () => initialState);
    builder.addCase(logout.pending, () => initialState);
    builder.addCase(loadProductReactions.pending, (state, action) => {
      if (state.viewerId !== action.meta.arg.viewerId) return;
      for (const id of action.meta.arg.ids) {
        const entry = state.byProduct[id] ??= newEntry();
        if (entry.pending) continue;
        entry.loading = true;
        entry.readRequestId = action.meta.requestId;
      }
    });
    builder.addCase(loadProductReactions.fulfilled, (state, action) => {
      if (state.viewerId !== action.meta.arg.viewerId) return;
      const summaries = new Map(action.payload.map((summary) => [summary.product_id, summary]));
      for (const id of action.meta.arg.ids) {
        const entry = state.byProduct[id];
        if (!entry || entry.readRequestId !== action.meta.requestId || entry.pending) continue;
        entry.loading = false;
        entry.readRequestId = undefined;
        const summary = summaries.get(id);
        if (summary) {
          entry.summary = summary;
          entry.error = null;
        } else {
          entry.summary = undefined;
          entry.error = 'This product is no longer available for reactions.';
        }
      }
    });
    builder.addCase(loadProductReactions.rejected, (state, action) => {
      if (state.viewerId !== action.meta.arg.viewerId) return;
      for (const id of action.meta.arg.ids) {
        const entry = state.byProduct[id];
        if (!entry || entry.readRequestId !== action.meta.requestId) continue;
        entry.loading = false;
        entry.readRequestId = undefined;
        entry.error = action.payload ?? 'Reaction counts are unavailable. Please retry.';
      }
    });
    builder.addCase(saveProductReaction.pending, (state, action) => {
      const entry = state.byProduct[action.meta.arg.productId];
      if (!entry?.summary) return;
      entry.previous = { ...entry.summary };
      entry.pending = true;
      entry.error = null;
      entry.writeRequestId = action.meta.requestId;
      // Ignore any read started before this optimistic update.
      entry.readRequestId = undefined;
      const summary = entry.summary;
      if (summary.user_reaction === 'LIKE') summary.like_count = Math.max(0, summary.like_count - 1);
      if (summary.user_reaction === 'UNLIKE') summary.unlike_count = Math.max(0, summary.unlike_count - 1);
      if (action.meta.arg.reaction === 'LIKE') summary.like_count += 1;
      if (action.meta.arg.reaction === 'UNLIKE') summary.unlike_count += 1;
      summary.user_reaction = action.meta.arg.reaction;
    });
    builder.addCase(saveProductReaction.fulfilled, (state, action) => {
      const entry = state.byProduct[action.meta.arg.productId];
      if (!entry || entry.writeRequestId !== action.meta.requestId || action.payload.viewer_id !== state.viewerId) return;
      entry.summary = action.payload;
      entry.previous = undefined;
      entry.pending = false;
      entry.writeRequestId = undefined;
    });
    builder.addCase(saveProductReaction.rejected, (state, action) => {
      const entry = state.byProduct[action.meta.arg.productId];
      if (!entry || entry.writeRequestId !== action.meta.requestId) return;
      entry.summary = entry.previous;
      entry.previous = undefined;
      entry.pending = false;
      entry.writeRequestId = undefined;
      entry.error = action.payload ?? 'Could not confirm your reaction. Please retry.';
    });
  },
});

export const { reactionViewerChanged, seedProductReaction } = slice.actions;
export default slice.reducer;
