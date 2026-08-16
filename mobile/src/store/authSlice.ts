import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import api, { apiErrorMessage, unwrap } from '../api/client';
import { clearTokens, getAccessToken, setTokens } from '../api/storage';
import type { User } from '../types';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  bootstrapped: boolean;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  isLoading: false,
  bootstrapped: false,
  error: null,
};

export const bootstrapAuth = createAsyncThunk('auth/bootstrap', async (_, { rejectWithValue }) => {
  try {
    const token = await getAccessToken();
    if (!token) return null;
    // `/auth/me` does not exist (auth exposes only register, login,
    // 2fa/verify, refresh-token, forgot/reset-password and logout). The
    // own-profile read is GET /users/profile. Unlike the other broken calls
    // this one had no fallback, so bootstrap always threw, hit the catch
    // below and cleared the stored tokens — logging the user out on every
    // single app launch even with a perfectly valid session.
    const res = await api.get('/users/profile');
    return unwrap<User>(res);
  } catch (e) {
    await clearTokens();
    return rejectWithValue(apiErrorMessage(e, 'Session expired'));
  }
});

export const login = createAsyncThunk(
  'auth/login',
  async (input: { email: string; password: string }, { rejectWithValue }) => {
    try {
      const res = await api.post('/auth/login', input);
      const data = unwrap<{ accessToken: string; refreshToken: string; user: User }>(res);
      await setTokens(data.accessToken, data.refreshToken);
      return data.user;
    } catch (e) {
      return rejectWithValue(apiErrorMessage(e, 'Login failed'));
    }
  }
);

export const register = createAsyncThunk(
  'auth/register',
  async (
    input: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      phone?: string;
      roleName?: 'CUSTOMER' | 'VENDOR' | 'DELIVERY';
    },
    { rejectWithValue }
  ) => {
    try {
      await api.post('/auth/register', { ...input, roleName: input.roleName ?? 'CUSTOMER' });
      const loginRes = await api.post('/auth/login', { email: input.email, password: input.password });
      const data = unwrap<{ accessToken: string; refreshToken: string; user: User }>(loginRes);
      await setTokens(data.accessToken, data.refreshToken);
      return data.user;
    } catch (e) {
      return rejectWithValue(apiErrorMessage(e, 'Registration failed'));
    }
  }
);

export const logout = createAsyncThunk('auth/logout', async () => {
  try {
    await api.post('/auth/logout').catch(() => null);
  } finally {
    await clearTokens();
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearAuthError(state) {
      state.error = null;
    },
    setUser(state, action: PayloadAction<User | null>) {
      state.user = action.payload;
      state.isAuthenticated = Boolean(action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(bootstrapAuth.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(bootstrapAuth.fulfilled, (state, action) => {
        state.isLoading = false;
        state.bootstrapped = true;
        state.user = action.payload;
        state.isAuthenticated = Boolean(action.payload);
      })
      .addCase(bootstrapAuth.rejected, (state) => {
        state.isLoading = false;
        state.bootstrapped = true;
        state.user = null;
        state.isAuthenticated = false;
      })
      .addCase(login.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload;
        state.isAuthenticated = true;
      })
      .addCase(login.rejected, (state, action) => {
        state.isLoading = false;
        state.error = String(action.payload ?? 'Login failed');
      })
      .addCase(register.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(register.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload;
        state.isAuthenticated = true;
      })
      .addCase(register.rejected, (state, action) => {
        state.isLoading = false;
        state.error = String(action.payload ?? 'Registration failed');
      })
      .addCase(logout.fulfilled, (state) => {
        state.user = null;
        state.isAuthenticated = false;
      });
  },
});

export const { clearAuthError, setUser } = authSlice.actions;
export default authSlice.reducer;
