import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '@/lib/api';
import { Wallet, WalletTransaction } from '@/types/wallet.types';

interface WalletState {
  wallet: Wallet | null;
  transactions: WalletTransaction[];
  isLoading: boolean;
  error: string | null;
}

const initialState: WalletState = {
  wallet: null,
  transactions: [],
  isLoading: false,
  error: null,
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
  }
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
  }
);

const walletSlice = createSlice({
  name: 'wallet',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchWallet.pending, (state) => { state.isLoading = true; state.error = null; })
      .addCase(fetchWallet.fulfilled, (state, action) => { state.isLoading = false; state.wallet = action.payload; })
      .addCase(fetchWallet.rejected, (state, action) => { state.isLoading = false; state.error = action.payload as string; })
      .addCase(fetchTransactions.fulfilled, (state, action) => { state.transactions = action.payload; });
  },
});

export default walletSlice.reducer;
