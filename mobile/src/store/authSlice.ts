import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import * as authService from "../services/auth.service";
import type { RegisterInput } from "../services/auth.service";
import type { User } from "../types";

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  bootstrapped: boolean;
  error: string | null;
  /** Pending 2FA challenge — set when the server demands a TOTP code. */
  twoFactorUserId: number | null;
}

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  isLoading: false,
  bootstrapped: false,
  error: null,
  twoFactorUserId: null,
};

export const bootstrapAuth = createAsyncThunk(
  "auth/bootstrap",
  async (_, { rejectWithValue }) => {
    try {
      return await authService.fetchProfile();
    } catch (error) {
      return rejectWithValue(
        error instanceof Error
          ? error.message
          : "Your session has expired. Please sign in again.",
      );
    }
  },
);

export const login = createAsyncThunk(
  "auth/login",
  async (input: { email: string; password: string }, { rejectWithValue }) => {
    try {
      const outcome = await authService.login(input.email, input.password);
      return outcome;
    } catch (error) {
      return rejectWithValue(
        (error as { response?: { data?: { error?: { message?: string } } } })
          ?.response?.data?.error?.message ??
          (error instanceof Error ? error.message : "Sign in failed"),
      );
    }
  },
);

export const verifyTwoFactor = createAsyncThunk(
  "auth/verifyTwoFactor",
  async (input: { userId: number; token: string }, { rejectWithValue }) => {
    try {
      return await authService.verifyTwoFactor(input.userId, input.token);
    } catch (error) {
      return rejectWithValue(
        (error as { response?: { data?: { error?: { message?: string } } } })
          ?.response?.data?.error?.message ?? "That code could not be verified",
      );
    }
  },
);

export const register = createAsyncThunk(
  "auth/register",
  async (input: RegisterInput, { rejectWithValue }) => {
    try {
      return await authService.register(input);
    } catch (error) {
      return rejectWithValue(
        (error as { response?: { data?: { error?: { message?: string } } } })
          ?.response?.data?.error?.message ??
          (error instanceof Error ? error.message : "Registration failed"),
      );
    }
  },
);

export const logout = createAsyncThunk("auth/logout", async () => {
  await authService.logout();
  return null;
});

export const refreshProfile = createAsyncThunk(
  "auth/refreshProfile",
  async (_, { rejectWithValue }) => {
    try {
      return await authService.fetchProfile();
    } catch (error) {
      return rejectWithValue(
        error instanceof Error
          ? error.message
          : "Could not refresh your profile",
      );
    }
  },
);

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    clearAuthError(state) {
      state.error = null;
    },
    clearTwoFactor(state) {
      state.twoFactorUserId = null;
    },
    setUser(state, action: PayloadAction<User | null>) {
      state.user = action.payload;
      state.isAuthenticated = Boolean(action.payload);
    },
    sessionExpired(state) {
      state.user = null;
      state.isAuthenticated = false;
      state.twoFactorUserId = null;
      state.error = "Your session has ended. Please sign in again.";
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
        state.isAuthenticated = true;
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
        if (action.payload.kind === "twoFactor") {
          state.twoFactorUserId = action.payload.userId;
          state.isAuthenticated = false;
          state.user = null;
          return;
        }
        state.twoFactorUserId = null;
        state.user = action.payload.user;
        state.isAuthenticated = true;
        state.bootstrapped = true;
      })
      .addCase(login.rejected, (state, action) => {
        state.isLoading = false;
        state.error = String(action.payload ?? "Sign in failed");
      })
      .addCase(verifyTwoFactor.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(verifyTwoFactor.fulfilled, (state, action) => {
        state.isLoading = false;
        state.twoFactorUserId = null;
        state.user = action.payload;
        state.isAuthenticated = true;
        state.bootstrapped = true;
      })
      .addCase(verifyTwoFactor.rejected, (state, action) => {
        state.isLoading = false;
        state.error = String(action.payload ?? "Verification failed");
      })
      .addCase(register.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(register.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload;
        state.isAuthenticated = true;
        state.bootstrapped = true;
      })
      .addCase(register.rejected, (state, action) => {
        state.isLoading = false;
        state.error = String(action.payload ?? "Registration failed");
      })
      .addCase(logout.fulfilled, (state) => {
        state.user = null;
        state.isAuthenticated = false;
        state.error = null;
        state.twoFactorUserId = null;
      })
      .addCase(refreshProfile.fulfilled, (state, action) => {
        state.user = action.payload;
        state.isAuthenticated = true;
      })
      .addCase(refreshProfile.rejected, (state) => {
        state.user = null;
        state.isAuthenticated = false;
      });
  },
});

export const { clearAuthError, clearTwoFactor, setUser, sessionExpired } =
  authSlice.actions;
export default authSlice.reducer;
