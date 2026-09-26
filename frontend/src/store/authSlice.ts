import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import api, { setTokens, clearTokens } from '@/lib/api';
import { User, LoginInput, RegisterInput, AuthTokens } from '@/types/auth.types';
import { DASHBOARD_ROUTES } from '@/lib/constants';

// ---- State ----

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  redirectTo: string | null;
}

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
  redirectTo: null,
};

// ---- Async Thunks ----

export const login = createAsyncThunk(
  'auth/login',
  async (input: LoginInput, { rejectWithValue }) => {
    try {
      const response = await api.post('/auth/login', input);
      const { accessToken, refreshToken, user } = response.data.data;
      setTokens(accessToken, refreshToken);
      return { user, redirectTo: DASHBOARD_ROUTES[user.roleName] || '/dashboard' };
    } catch (error: any) {
      const message = error.response?.data?.error?.message || 'Login failed';
      return rejectWithValue(message);
    }
  }
);

export const register = createAsyncThunk(
  'auth/register',
  async (input: RegisterInput, { rejectWithValue }) => {
    try {
      const response = await api.post('/auth/register', input);
      // After registration, auto-login
      const loginResponse = await api.post('/auth/login', {
        email: input.email,
        password: input.password,
      });
      const { accessToken, refreshToken, user } = loginResponse.data.data;
      setTokens(accessToken, refreshToken);
      return { user, redirectTo: user.roleName === 'VENDOR' ? '/vendor/onboarding' : (DASHBOARD_ROUTES[user.roleName] || '/dashboard') };
    } catch (error: any) {
      const message = error.response?.data?.error?.message || 'Registration failed';
      return rejectWithValue(message);
    }
  }
);

export const fetchProfile = createAsyncThunk(
  'auth/fetchProfile',
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get('/users/profile');
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue('Failed to fetch profile');
    }
  }
);

export const logout = createAsyncThunk(
  'auth/logout',
  async (_, { rejectWithValue }) => {
    try {
      await api.post('/auth/logout');
      clearTokens();
      return null;
    } catch (error: any) {
      clearTokens();
      return null; // Still clear tokens on error
    }
  }
);

// ---- Slice ----

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    setRedirectTo: (state, action: PayloadAction<string | null>) => {
      state.redirectTo = action.payload;
    },
  },
  extraReducers: (builder) => {
    // Login
    builder
      .addCase(login.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isAuthenticated = true;
        state.user = action.payload.user;
        state.redirectTo = action.payload.redirectTo;
        state.error = null;
      })
      .addCase(login.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Register
    builder
      .addCase(register.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(register.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isAuthenticated = true;
        state.user = action.payload.user;
        state.redirectTo = action.payload.redirectTo;
        state.error = null;
      })
      .addCase(register.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Profile
    builder
      .addCase(fetchProfile.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(fetchProfile.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isAuthenticated = true;
        state.user = action.payload;
      })
      .addCase(fetchProfile.rejected, (state) => {
        state.isLoading = false;
        state.isAuthenticated = false;
        state.user = null;
      });

    // Logout
    builder
      .addCase(logout.fulfilled, (state) => {
        state.isAuthenticated = false;
        state.user = null;
        state.redirectTo = '/portal';
      });
  },
});

export const { clearError, setRedirectTo } = authSlice.actions;
export default authSlice.reducer;
