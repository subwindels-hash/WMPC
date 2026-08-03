import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '@/lib/api';
import { User } from '@/types/auth.types';

// ---- State ----

interface UserState {
  profile: User | null;
  isLoading: boolean;
  error: string | null;
}

const initialState: UserState = {
  profile: null,
  isLoading: false,
  error: null,
};

// ---- Async Thunks ----

export const updateProfile = createAsyncThunk(
  'user/updateProfile',
  async (input: Partial<Pick<User, 'firstName' | 'lastName' | 'phone' | 'avatarUrl'>>, { rejectWithValue }) => {
    try {
      const response = await api.put('/users/profile', input);
      return response.data.data;
    } catch (error: any) {
      const message = error.response?.data?.error?.message || 'Update failed';
      return rejectWithValue(message);
    }
  }
);

// ---- Slice ----

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(updateProfile.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(updateProfile.fulfilled, (state, action) => {
        state.isLoading = false;
        state.profile = action.payload;
      })
      .addCase(updateProfile.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export default userSlice.reducer;
