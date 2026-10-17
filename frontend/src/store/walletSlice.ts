import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '@/lib/api';
import { Wallet, WalletTransaction } from '@/types/wallet.types';
import { login, logout, register, sessionCleared } from './authSlice';
import type { RootState } from '@/store';

interface WalletState {
  wallet: Wallet | null;
  transactions: WalletTransaction[];
  isLoading: boolean;
  error: string | null;
  walletRequestId: string | null;
  transactionsRequestId: string | null;
}

const initialState: WalletState = {
  wallet: null,
  transactions: [],
  isLoading: false,
  error: null,
  walletRequestId: null,
  transactionsRequestId: null,
};

export const fetchWallet = createAsyncThunk(
  'wallet/fetch',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get('/wallet');
      return res.data.data;
    } catch (err: any) {
      return rejectWithValue(err.response?.data?.error?.message || 'Failed to fetch wallet');
    }
  },
  {
    condition: (_, { getState }) => {
      const { auth, wallet } = getState() as RootState;
      return auth.isAuthenticated && Boolean(auth.user) && !wallet.isLoading;
    },
  }
);

// Session 5 Deep Batch 2 — top-ups settle through the gateway verify chain
// (Session 3): calling verify on a returned reference completes the wallet
// credit server-side. The old client-amount /wallet/fund call is gone (that
// endpoint now requires a SUCCESS top-up reference proof).
export const verifyTopUp = createAsyncThunk(
  'wallet/verifyTopUp',
  async (reference: string, { rejectWithValue }) => {
    try {
      const res = await api.get('/payments/verify', { params: { reference } });
      return res.data.data;
    } catch (err: any) {
      return rejectWithValue(err.response?.data?.error?.message || 'Could not verify the top-up');
    }
  },
  { condition: (_, { getState }) => Boolean((getState() as RootState).auth.isAuthenticated && (getState() as RootState).auth.user) }
);

export const fetchTransactions = createAsyncThunk(
  'wallet/fetchTransactions',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get('/wallet/transactions?limit=50');
      return res.data.data;
    } catch (err: any) {
      return rejectWithValue('Failed to fetch transactions');
    }
  },
  { condition: (_, { getState }) => Boolean((getState() as RootState).auth.isAuthenticated && (getState() as RootState).auth.user) }
);

const walletSlice = createSlice({
  name: 'wallet',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchWallet.pending, (state, action) => {
        state.isLoading = true;
        state.error = null;
        state.walletRequestId = action.meta.requestId;
      })
      .addCase(fetchWallet.fulfilled, (state, action) => {
        if (state.walletRequestId !== action.meta.requestId) return;
        state.isLoading = false;
        state.walletRequestId = null;
        state.wallet = action.payload;
      })
      .addCase(fetchWallet.rejected, (state, action) => {
        if (state.walletRequestId !== action.meta.requestId) return;
        state.isLoading = false;
        state.walletRequestId = null;
        state.error = action.payload as string;
      })
      .addCase(fetchTransactions.pending, (state, action) => { state.transactionsRequestId = action.meta.requestId; })
      .addCase(fetchTransactions.fulfilled, (state, action) => {
        if (state.transactionsRequestId !== action.meta.requestId) return;
        state.transactionsRequestId = null;
        state.transactions = action.payload;
      })
      .addCase(fetchTransactions.rejected, (state, action) => {
        if (state.transactionsRequestId === action.meta.requestId) state.transactionsRequestId = null;
      })
      .addCase(logout.pending, () => ({ ...initialState }))
      .addCase(sessionCleared, () => ({ ...initialState }))
      .addCase(login.pending, () => ({ ...initialState }))
      .addCase(register.pending, () => ({ ...initialState }));
  },
});

export default walletSlice.reducer;
