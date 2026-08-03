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

export const fundWallet = createAsyncThunk(
  'wallet/fund',
  async (amount: number, { rejectWithValue }) => {
    try {
      const res = await api.post('/wallet/fund', { amount });
      return res.data.data;
    } catch (err: any) {
      return rejectWithValue(err.response?.data?.error?.message || 'Funding failed');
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
      .addCase(fetchTransactions.fulfilled, (state, action) => { state.transactions = action.payload; })
      .addCase(fundWallet.fulfilled, (state, action) => { state.wallet = action.payload.wallet; });
  },
});

export default walletSlice.reducer;
