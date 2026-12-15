/**
 * Authentication service — same endpoints & rules as `frontend/src/store/authSlice.ts`.
 *
 * • Sign-in returns either a session or a 2FA challenge (never auto-bypassed).
 * • Registration only mints CUSTOMER / VENDOR / DELIVERY accounts; staff roles
 *   are provisioned by a Super Admin, exactly like web.
 * • Sign-out revokes the refresh token server-side and clears secure storage.
 */
import api, { postData } from "../api/client";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "../api/storage";
import type { LoginResult, User } from "../types";

export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  countryCode?: string;
  roleName: "CUSTOMER" | "VENDOR" | "DELIVERY";
  vendorType?: "GENERAL" | "FOOD" | "DIGITAL" | "SERVICE";
  businessName?: string;
  whatAreYouSelling?: string;
}

export type LoginOutcome =
  { kind: "session"; user: User } | { kind: "twoFactor"; userId: number };

function normaliseUser(raw: Partial<User> | null | undefined): User {
  return {
    id: Number(raw?.id ?? 0),
    email: String(raw?.email ?? ""),
    firstName: String(raw?.firstName ?? ""),
    lastName: String(raw?.lastName ?? ""),
    phone: raw?.phone ?? null,
    avatarUrl: raw?.avatarUrl ?? null,
    roleName: (raw?.roleName as User["roleName"]) ?? "CUSTOMER",
    accountStatus: String(raw?.accountStatus ?? "ACTIVE"),
    emailVerified: raw?.emailVerified,
    vendorProfile: raw?.vendorProfile ?? null,
  };
}

async function persistSession(result: LoginResult): Promise<User> {
  if (!result?.accessToken || !result?.refreshToken || !result.user) {
    throw new Error("Unexpected sign-in response from the server");
  }
  await setTokens(result.accessToken, result.refreshToken);
  return normaliseUser(result.user);
}

export async function login(
  email: string,
  password: string,
): Promise<LoginOutcome> {
  const result = await postData<LoginResult>("/auth/login", {
    email: email.trim().toLowerCase(),
    password,
  });
  if (result?.twoFactorRequired && result.twoFactorUserId) {
    return { kind: "twoFactor", userId: result.twoFactorUserId };
  }
  const user = await persistSession(result);
  return { kind: "session", user };
}

export async function verifyTwoFactor(
  userId: number,
  token: string,
): Promise<User> {
  const result = await postData<LoginResult>("/auth/2fa/verify", {
    userId,
    token,
  });
  return persistSession(result);
}

export async function register(input: RegisterInput): Promise<User> {
  await postData("/auth/register", {
    ...input,
    email: input.email.trim().toLowerCase(),
  });
  // Auto sign-in with the just-created credentials (mirrors web register).
  const outcome = await login(input.email, input.password);
  if (outcome.kind !== "session") {
    throw new Error(
      "Please check your email to complete verification. We've sent a verification link to your registered email address. If you don't see it in your inbox, please check your Spam, Junk, or Promotions folder, then sign in to continue.",
    );
  }
  return outcome.user;
}

export async function fetchProfile(): Promise<User> {
  const res = await api.get("/users/profile");
  const profile = res.data?.data as User | undefined;
  if (!profile?.id || !profile?.roleName)
    throw new Error("Could not verify your account");
  return normaliseUser(profile);
}

export async function logout(): Promise<void> {
  const accessToken = await getAccessToken();
  const refreshToken = await getRefreshToken();
  await clearTokens();
  if (!accessToken) return;
  try {
    await api.post(
      "/auth/logout",
      { refreshToken },
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
  } catch {
    // Local sign-out stands even when revocation is offline.
  }
}

export async function resendVerificationEmail(): Promise<string> {
  const data = await postData<{ message?: string }>(
    "/auth/verify-email/resend",
  );
  return (
    data?.message ??
    "If this account still needs verification, a new verification link has been sent. If you don't see it in your inbox, please check your Spam, Junk, or Promotions folder."
  );
}

export async function requestPasswordReset(email: string): Promise<string> {
  const data = await postData<{ message?: string }>("/auth/forgot-password", {
    email: email.trim().toLowerCase(),
  });
  return data?.message ?? "If that email exists, a reset link has been sent.";
}

export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<void> {
  await postData("/auth/reset-password", { token, newPassword });
}

/** Role helpers used by the UI (the backend still enforces every rule). */
export function isStaff(role?: string | null): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "CONTROL_ADMIN";
}

export function isVendor(role?: string | null): boolean {
  return role === "VENDOR";
}

export function isDelivery(role?: string | null): boolean {
  return role === "DELIVERY";
}

export function roleLabel(role?: string | null): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "Super Admin";
    case "ADMIN":
      return "Administrator";
    case "CONTROL_ADMIN":
      return "Control Admin";
    case "VENDOR":
      return "Vendor";
    case "DELIVERY":
      return "Delivery partner";
    default:
      return "Customer";
  }
}
