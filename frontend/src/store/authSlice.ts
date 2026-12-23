import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import api, { setTokens, clearTokens, getAccessToken, getRefreshToken } from '@/lib/api';
import { User, LoginInput, RegisterInput, AuthTokens } from '@/types/auth.types';
import { DASHBOARD_ROUTES } from '@/lib/constants';
import { getPublicAuthProviders } from '@/lib/authProviders';
import { executeSilentChallenge } from '@/lib/botProtectionClient';

// ---- State ----

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  redirectTo: string | null;
  hasInitialized: boolean;
  profileRequestId: string | null;
}

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
  redirectTo: null,
  hasInitialized: false,
  profileRequestId: null,
};

// ---- Async Thunks ----

export const login = createAsyncThunk(
  'auth/login',
  async (input: LoginInput, { rejectWithValue }) => {
    try {
      const response = await api.post('/auth/login', input);
      const { accessToken, refreshToken, user } = response.data.data;
      setTokens(accessToken, refreshToken);
      return { user, redirectTo: user.emailVerified === false ? '/email-verification-required' : (DASHBOARD_ROUTES[user.roleName] || '/dashboard') };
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
      await api.post('/auth/register', input);
    } catch (error: any) {
      const message = error.response?.data?.error?.message || 'Registration failed';
      return rejectWithValue(message);
    }

    // Registration succeeded. The account now exists, so nothing below may turn
    // that into a visible "registration failed" — the user is simply sent to the
    // sign-in page if the automatic sign-in cannot complete.
    //
    // Bot protection is verified server-side on /auth/login too. A v3 challenge
    // can be re-executed without user interaction; a v2 checkbox or Turnstile
    // widget cannot (and its one-time token has already been spent), so in that
    // case we stop and let the visitor sign in with the widget on the login page.
    let captchaToken: string | undefined;
    try {
      const providers = await getPublicAuthProviders();
      const loginChallenge = providers.botProtection.forms.login;
      if (loginChallenge) {
        const silent = await executeSilentChallenge(loginChallenge);
        if (!silent) return { user: null, redirectTo: '/login?registered=1' };
        captchaToken = silent;
      }
    } catch {
      return { user: null, redirectTo: '/login?registered=1' };
    }

    try {
      const loginResponse = await api.post('/auth/login', {
        email: input.email,
        password: input.password,
        ...(captchaToken ? { captchaToken } : {}),
      });
      const { accessToken, refreshToken, user } = loginResponse.data.data;
      setTokens(accessToken, refreshToken);
      return { user, redirectTo: user.emailVerified === false ? '/email-verification-required' : (user.roleName === 'VENDOR' ? '/vendor/onboarding' : (DASHBOARD_ROUTES[user.roleName] || '/dashboard')) };
    } catch {
      return { user: null, redirectTo: '/login?registered=1' };
    }
  }
);

export const fetchProfile = createAsyncThunk(
  'auth/fetchProfile',
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get('/users/profile');
      const user = response.data.data as User | undefined;
      if (!user?.id || !user.roleName) return rejectWithValue('Could not verify your account');
      return user;
    } catch (error: any) {
      return rejectWithValue('Failed to fetch profile');
    }
  },
  {
    condition: (_, { getState }) => !(getState() as { auth: AuthState }).auth.isLoading,
  }
);

export const logout = createAsyncThunk(
  'auth/logout',
  async () => {
    const accessToken = getAccessToken();
    const refreshToken = getRefreshToken();
    // Local sign-out is immediate and independent of network availability.
    clearTokens();
    if (accessToken) {
      try {
        await api.post('/auth/logout', { refreshToken }, { headers: { Authorization: `Bearer ${accessToken}` } });
      } catch { /* The local session remains cleared even if revocation is offline. */ }
    }
    return null;
  }
);

// ---- Slice ----

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionCleared: () => ({ ...initialState, hasInitialized: true }),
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
        state.isAuthenticated = false;
        state.user = null;
        state.profileRequestId = null;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isAuthenticated = true;
        state.hasInitialized = true;
        state.user = action.payload.user;
        state.redirectTo = action.payload.redirectTo;
        state.error = null;
      })
      .addCase(login.rejected, (state, action) => {
        state.isLoading = false;
        state.hasInitialized = true;
        state.error = action.payload as string;
      });

    // Register
    builder
      .addCase(register.pending, (state) => {
        state.isLoading = true;
        state.isAuthenticated = false;
        state.user = null;
        state.profileRequestId = null;
        state.error = null;
      })
      .addCase(register.fulfilled, (state, action) => {
        state.isLoading = false;
        // Registration may legitimately finish without a session when the
        // sign-in form requires an interactive challenge (see the thunk).
        state.isAuthenticated = Boolean(action.payload.user);
        state.hasInitialized = true;
        state.user = action.payload.user;
        state.redirectTo = action.payload.redirectTo;
        state.error = null;
      })
      .addCase(register.rejected, (state, action) => {
        state.isLoading = false;
        state.hasInitialized = true;
        state.error = action.payload as string;
      });

    // Fetch Profile
    builder
      .addCase(fetchProfile.pending, (state, action) => {
        state.isLoading = true;
        state.profileRequestId = action.meta.requestId;
      })
      .addCase(fetchProfile.fulfilled, (state, action) => {
        if (state.profileRequestId !== action.meta.requestId) return;
        state.isLoading = false;
        state.hasInitialized = true;
        state.profileRequestId = null;
        state.isAuthenticated = true;
        state.user = action.payload;
      })
      .addCase(fetchProfile.rejected, (state, action) => {
        if (state.profileRequestId !== action.meta.requestId) return;
        state.isLoading = false;
        state.hasInitialized = true;
        state.profileRequestId = null;
        state.isAuthenticated = false;
        state.user = null;
      });

    // Logout
    // Completion is deliberately a no-op: an old revocation response must
    // not sign out a newer account that logged in while it was in flight.
    builder.addCase(logout.pending, () => ({ ...initialState, hasInitialized: true }));
  },
});

export const { clearError, setRedirectTo, sessionCleared } = authSlice.actions;
export default authSlice.reducer;
