/**
 * Account surfaces: profile, security, wallet, wishlist, notifications,
 * messages/support, subscriptions, digital library, bookings and affiliate.
 *
 * All reads/writes go to the shared WMPC backend so mobile and web stay in
 * sync (same wallet ledger, same order history, same subscription state).
 */
import api, { deleteData, getData, postData, putData } from "../api/client";
import type {
  ChatConversation,
  ChatMessage,
  NotificationItem,
  Review,
  SubscriptionPlan,
  SupportTicket,
  User,
  UserSubscription,
  Wallet,
  WalletTransaction,
  WishlistItem,
} from "../types";

/* ---------------- Profile ---------------- */

export async function getProfile(): Promise<User> {
  return getData<User>("/users/profile");
}

export async function updateProfile(input: {
  firstName?: string;
  lastName?: string;
  phone?: string;
  countryCode?: string;
  avatarUrl?: string;
}): Promise<User> {
  return putData<User>("/users/profile", input);
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await putData("/users/change-password", { currentPassword, newPassword });
}

export interface SecurityDevice {
  id?: number;
  device_info?: string | null;
  ip_address?: string | null;
  created_at?: string;
  last_used_at?: string;
  is_revoked?: boolean;
}

export async function getSecurityDevices(): Promise<SecurityDevice[]> {
  try {
    const data = await getData<SecurityDevice[] | { items?: SecurityDevice[] }>(
      "/security/devices",
    );
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

export async function getTwoFactorStatus(): Promise<{
  enabled?: boolean;
} | null> {
  try {
    return await getData<{ enabled?: boolean }>("/security/2fa/status");
  } catch {
    return null;
  }
}

/* ---------------- Wallet (authoritative ledger) ---------------- */

export async function getWallet(): Promise<Wallet | null> {
  try {
    return await getData<Wallet>("/wallet");
  } catch {
    return null;
  }
}

export async function getWalletTransactions(
  page = 1,
  limit = 20,
): Promise<{
  items: WalletTransaction[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}> {
  const res = await api.get("/wallet/transactions", {
    params: { page, limit },
  });
  const data = res.data?.data;
  const items = Array.isArray(data)
    ? (data as WalletTransaction[])
    : (data?.items ?? []);
  return {
    items,
    pagination: res.data?.meta?.pagination ?? {
      page,
      limit,
      total: items.length,
      totalPages: 1,
    },
  };
}

export interface PayoutBankAccount {
  id: number;
  bank_name: string;
  masked_account_number: string;
  account_name: string;
  verification_status: string;
  payout_status?: string;
  payout_restricted_reason?: string | null;
  is_default: boolean;
}

export interface WalletWithdrawalResult {
  withdrawalId: string;
  reference: string;
  amountNgn: string;
  feeNgn: string;
  totalDebitNgn: string;
  status: string;
  providerStatus: string | null;
  statusDetail?: {
    stage: string;
    message: string;
    delayed: boolean;
    awaitingReview: boolean;
  };
}

export async function listPayoutBankAccounts(): Promise<PayoutBankAccount[]> {
  try {
    const rows = await getData<PayoutBankAccount[]>(
      "/gift-card-trading/payouts/bank-accounts",
    );
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export async function addPayoutBankAccount(input: {
  gateway: "PAYSTACK" | "FLUTTERWAVE";
  bankCode: string;
  bankName?: string;
  accountNumber: string;
  makeDefault?: boolean;
  previousAccountVerificationToken?: string;
  stepUpToken?: string;
}): Promise<PayoutBankAccount> {
  return postData<PayoutBankAccount>(
    "/gift-card-trading/payouts/bank-accounts",
    input,
  );
}

/**
 * Requests a verified instant wallet withdrawal (`POST /gift-card-trading/payouts/withdrawals`),
 * replacing the retired legacy `/wallet/withdraw` endpoint. Funds are reserved in the
 * ledger until the payout provider confirms settlement.
 */
export async function withdrawFromWallet(input: {
  bankAccountId: number;
  amountNgn: number | string;
  gateway?: "PAYSTACK" | "FLUTTERWAVE";
  idempotencyKey?: string;
}): Promise<WalletWithdrawalResult> {
  const key =
    input.idempotencyKey ??
    `wmpc-mobile-withdraw-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return postData<WalletWithdrawalResult>(
    "/gift-card-trading/payouts/withdrawals",
    {
      bankAccountId: input.bankAccountId,
      amountNgn: String(input.amountNgn),
      gateway: input.gateway ?? "PAYSTACK",
    },
    { headers: { "Idempotency-Key": key } },
  );
}

/** Starts a gateway top-up. The wallet is credited only after verification. */
export async function initializeTopUp(
  amount: number,
  gateway = "PAYSTACK",
): Promise<{
  authorizationUrl?: string;
  reference?: string;
}> {
  return postData("/payments/initialize", { gateway, amount, currency: "NGN" });
}

/**
 * Verifies a gateway reference; the backend settles the wallet/order
 * idempotently. The gateway name is required by the API contract.
 */
export async function verifyPayment(
  reference: string,
  gateway = "PAYSTACK",
): Promise<Record<string, unknown>> {
  return getData(`/payments/verify`, { params: { gateway, reference } });
}

export async function listPaymentTransactions(): Promise<
  Record<string, unknown>[]
> {
  try {
    const data = await getData<
      Record<string, unknown>[] | { items?: Record<string, unknown>[] }
    >("/payments/transactions");
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/* ---------------- Wishlist ---------------- */

export async function getWishlist(): Promise<WishlistItem[]> {
  const data = await getData<WishlistItem[] | { items?: WishlistItem[] }>(
    "/wishlist",
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function addToWishlist(productId: number): Promise<void> {
  await postData("/wishlist", { productId });
}

export async function removeFromWishlist(productId: number): Promise<void> {
  await api.delete(`/wishlist/${productId}`);
}

export async function getWishlistPriceDrops(): Promise<WishlistItem[]> {
  try {
    const data = await getData<WishlistItem[] | { items?: WishlistItem[] }>(
      "/wishlist/price-drops",
    );
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/* ---------------- Notifications ---------------- */

export async function getNotifications(
  page = 1,
  limit = 20,
): Promise<{
  items: NotificationItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}> {
  const res = await api.get("/notifications", { params: { page, limit } });
  const data = res.data?.data;
  const items = Array.isArray(data)
    ? (data as NotificationItem[])
    : (data?.items ?? []);
  return {
    items,
    pagination: res.data?.meta?.pagination ?? {
      page,
      limit,
      total: items.length,
      totalPages: 1,
    },
  };
}

export async function markNotificationRead(id: number): Promise<void> {
  await api.put(`/notifications/${id}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.post("/notifications/read-all");
}

export async function archiveNotification(id: number): Promise<void> {
  await api.put(`/notifications/${id}/archive`);
}

export async function deleteNotification(id: number): Promise<void> {
  await api.delete(`/notifications/${id}`);
}

/* ---------------- Messages (vendor / support chat) ---------------- */

export async function getConversations(): Promise<ChatConversation[]> {
  const data = await getData<
    ChatConversation[] | { items?: ChatConversation[] }
  >("/chat/conversations");
  return Array.isArray(data) ? data : (data?.items ?? []);
}

/** Backend chat messages store the text in `body`; screens render `content`. */
function normaliseMessage(message: ChatMessage): ChatMessage {
  const raw = message as ChatMessage & { body?: string };
  return { ...raw, content: raw.body ?? raw.content ?? "" };
}

export async function getConversationMessages(
  conversationId: number,
): Promise<ChatMessage[]> {
  const data = await getData<ChatMessage[] | { items?: ChatMessage[] }>(
    `/chat/conversations/${conversationId}/messages`,
  );
  const items = Array.isArray(data) ? data : (data?.items ?? []);
  return items.map(normaliseMessage);
}

export async function sendMessage(
  conversationId: number,
  content: string,
): Promise<ChatMessage> {
  const message = await postData<ChatMessage>(
    `/chat/conversations/${conversationId}/messages`,
    { body: content, type: "TEXT" },
  );
  return normaliseMessage(message);
}

export async function markConversationRead(
  conversationId: number,
): Promise<void> {
  await api.post(`/chat/conversations/${conversationId}/read`);
}

export async function startSupportConversation(
  subject?: string,
): Promise<ChatConversation> {
  return postData<ChatConversation>(
    "/chat/conversations/support",
    subject ? { title: subject } : {},
  );
}

export async function startVendorConversation(
  vendorId: number,
): Promise<ChatConversation> {
  return postData<ChatConversation>("/chat/conversations/direct", {
    userId: vendorId,
  });
}

/* ---------------- Support tickets ---------------- */

export async function getMySupportTickets(): Promise<SupportTicket[]> {
  const data = await getData<SupportTicket[] | { items?: SupportTicket[] }>(
    "/crm/support-tickets/mine",
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function createSupportTicket(input: {
  subject: string;
  description: string;
  category?: string;
  priority?: string;
}): Promise<SupportTicket> {
  return postData<SupportTicket>("/crm/support-tickets", input);
}

/* ---------------- Reviews ---------------- */

export async function getProductReviews(
  productId: number,
  page = 1,
  limit = 10,
): Promise<{
  items: Review[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}> {
  const res = await api.get(`/reviews/product/${productId}`, {
    params: { page, limit },
  });
  const data = res.data?.data;
  const items = Array.isArray(data) ? (data as Review[]) : (data?.items ?? []);
  return {
    items,
    pagination: res.data?.meta?.pagination ?? {
      page,
      limit,
      total: items.length,
      totalPages: 1,
    },
  };
}

export async function createReview(input: {
  productId: number;
  orderId?: number;
  rating: number;
  comment?: string;
}): Promise<Review> {
  return postData<Review>("/reviews", input);
}

export async function getMyReviews(): Promise<Review[]> {
  try {
    const data = await getData<Review[] | { items?: Review[] }>("/reviews/me");
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/* ---------------- Subscriptions ---------------- */

export async function getSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  const data = await getData<
    SubscriptionPlan[] | { items?: SubscriptionPlan[] }
  >("/subscriptions/plans");
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function getMySubscription(): Promise<UserSubscription | null> {
  try {
    return await getData<UserSubscription>("/subscriptions/me");
  } catch {
    return null;
  }
}

export async function subscribeToPlan(
  planId: number,
  paymentMethod = "WALLET",
): Promise<unknown> {
  return postData("/subscriptions/subscribe", { planId, paymentMethod });
}

export async function cancelSubscription(id: number): Promise<void> {
  await postData(`/subscriptions/cancel`, { subscriptionId: id });
}

export async function pauseSubscription(id: number): Promise<void> {
  await postData("/subscriptions/pause", { subscriptionId: id });
}

export async function resumeSubscription(id: number): Promise<void> {
  await postData("/subscriptions/resume", { subscriptionId: id });
}

export async function changeSubscriptionPlan(
  id: number,
  planId: number,
): Promise<void> {
  await postData("/subscriptions/change-plan", { subscriptionId: id, planId });
}

export async function getSubscriptionInvoices(): Promise<
  Record<string, unknown>[]
> {
  try {
    const data = await getData<
      Record<string, unknown>[] | { items?: Record<string, unknown>[] }
    >("/subscriptions/me/invoices");
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/* ---------------- Digital library ---------------- */

export interface LibraryItem {
  id: number;
  product_id?: number;
  product?: {
    id: number;
    name: string;
    images?: { images?: string[] } | string[] | null;
  } | null;
  title?: string;
  access_type?: string;
  downloaded_at?: string;
  license_key?: string | null;
  created_at?: string;
}

export async function getDigitalLibrary(): Promise<LibraryItem[]> {
  const data = await getData<LibraryItem[] | { items?: LibraryItem[] }>(
    "/creator/library",
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function downloadDigitalProduct(
  digitalProductId: number,
): Promise<Record<string, unknown>> {
  return postData(`/creator/library/${digitalProductId}/download`, {});
}

/* ---------------- Bookings ---------------- */

export interface Appointment {
  id: number;
  product_id?: number;
  status: string;
  scheduled_at: string;
  duration_minutes?: number;
  service_name?: string;
  product?: { id: number; name: string } | null;
  vendor?: { vendor_profile?: { business_name?: string } | null } | null;
}

export async function getUpcomingAppointments(): Promise<Appointment[]> {
  const data = await getData<Appointment[] | { items?: Appointment[] }>(
    "/appointments/my/upcoming",
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function cancelAppointment(
  id: number,
  reason?: string,
): Promise<void> {
  await postData(`/appointments/${id}/cancel`, reason ? { reason } : {});
}

export async function rescheduleAppointment(
  id: number,
  scheduledAt: string,
): Promise<void> {
  await postData(`/appointments/${id}/reschedule`, { scheduledAt });
}

/* ---------------- Affiliate ---------------- */

export interface AffiliateLink {
  id: number;
  code: string;
  url?: string;
  product_id?: number | null;
  clicks?: number;
  conversions?: number;
  earnings?: string | number;
  created_at?: string;
}

export async function getAffiliatePrograms(): Promise<
  Record<string, unknown>[]
> {
  const data = await getData<
    Record<string, unknown>[] | { items?: Record<string, unknown>[] }
  >("/affiliate/programs");
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function getMyAffiliateLinks(): Promise<AffiliateLink[]> {
  const data = await getData<AffiliateLink[] | { items?: AffiliateLink[] }>(
    "/affiliate/my-links",
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function getMyAffiliateReferrals(): Promise<
  Record<string, unknown>[]
> {
  const data = await getData<
    Record<string, unknown>[] | { items?: Record<string, unknown>[] }
  >("/affiliate/my-referrals");
  return Array.isArray(data) ? data : (data?.items ?? []);
}

/* ---------------- Preferences ---------------- */

export async function getNotificationPreferences(): Promise<Record<
  string,
  boolean
> | null> {
  try {
    return await getData<Record<string, boolean>>("/notifications/preferences");
  } catch {
    return null;
  }
}

export async function updateNotificationPreferences(
  prefs: Record<string, boolean>,
): Promise<void> {
  await putData("/notifications/preferences", prefs);
}

export async function getNewsletterSubscription(): Promise<{
  subscribed?: boolean;
} | null> {
  try {
    return await getData<{ subscribed?: boolean }>("/newsletters/subscription");
  } catch {
    return null;
  }
}

export async function updateNewsletterSubscription(
  subscribed: boolean,
): Promise<void> {
  await putData("/newsletters/subscription", { subscribed });
}

export async function deleteAccountRequest(): Promise<void> {
  await postData("/legal/data-requests", { type: "ACCOUNT_DELETION" });
}

export async function patchProfileField(
  field: string,
  value: string,
): Promise<User> {
  // The profile endpoint is a PUT contract; partial bodies are merged.
  return putData<User>("/users/profile", { [field]: value });
}

export async function removeWishlistItemByList(
  listId: number,
  productId: number,
): Promise<void> {
  await deleteData(`/wishlist/lists/${listId}`).catch(() => undefined);
  void productId;
}

/* ---------------- Session 40: identity, Security PIN & payout safety -------- */

export interface AccountIdentity {
  customerId: string | null;
  username: string | null;
  canChangeUsername: boolean;
  nextUsernameChangeAt: string | null;
}

export interface SecurityPinStatus {
  status: "ACTIVE" | "EXPIRED" | "LOCKED" | "MISSING";
  expiresAt: string | null;
  rotationCount: number;
  failedAttempts: number;
  lockedUntil: string | null;
  requiresReauthentication: true;
}

export interface PayoutDestinationSummary {
  id: number;
  bankName: string;
  maskedAccountNumber: string | null;
  accountName: string | null;
  isDefault: boolean;
  payoutStatus: string;
  verificationStatus: string;
}

export interface PayoutDestinationChangeSummary {
  changeUid: string;
  caseRef: string;
  status: string;
  changeType: string;
  riskLevel: string;
  previousDestination: { bankName: string | null; maskedAccount: string } | null;
  newDestination: {
    bankName: string;
    maskedAccount: string;
    accountName: string | null;
  };
  identityReauthenticatedAt: string | null;
  ownershipVerifiedAt: string | null;
}

export interface AccountSecurityStatus {
  identity: AccountIdentity;
  securityPin: {
    status: string;
    expiresAt: string | null;
    nextRotationAt: string | null;
    canRevealNow: boolean;
  };
  payouts: {
    destinations: PayoutDestinationSummary[];
    openDestinationChanges: PayoutDestinationChangeSummary[];
    securityHold: {
      holdUid: string;
      reason: string;
      since: string;
    } | null;
  };
}

/**
 * One payload behind the same vocabulary as the web app
 * (`src/lib/securityStatus.ts`, byte-identical to the frontend copy).
 */
export async function getAccountSecurityStatus(): Promise<AccountSecurityStatus> {
  return getData<AccountSecurityStatus>("/account-security/status");
}

/**
 * Purpose-bound re-authentication. The returned token is valid for ten minutes
 * and for ONE purpose; it is never persisted to device storage.
 */
export async function issueStepUp(
  password: string,
  purpose:
    | "VIEW_SECURITY_PIN"
    | "VIEW_SECURITY_PIN_RECOVERY"
    | "PAYOUT_DESTINATION_CHANGE"
    | "SUPPORT_SESSION_START"
    | "SECURITY_HOLD_DECISION"
    | "WITHDRAWAL_APPROVAL",
  totpCode?: string,
): Promise<{ token: string; expiresIn: number }> {
  return postData<{ token: string; expiresIn: number }>(
    "/account-security/step-up",
    { password, purpose, totpCode },
  );
}

export type PayoutAccountType = "CUSTOMER" | "VENDOR";

export interface PreviousPayoutAccountView {
  bankName: string;
  maskedAccountNumber: string;
  accountName: string | null;
}

export interface PreviousPayoutAccountContext {
  accountType: PayoutAccountType;
  previousAccount: PreviousPayoutAccountView | null;
  requiresPreviousVerification: boolean;
  message: string;
}

export interface PreviousPayoutAccountVerificationResult {
  verificationToken: string;
  previousAccount: PreviousPayoutAccountView;
}

export async function getPreviousPayoutAccountContext(
  accountType: PayoutAccountType,
): Promise<PreviousPayoutAccountContext> {
  return getData<PreviousPayoutAccountContext>(
    "/account-security/previous-payout-account",
    { params: { accountType } },
  );
}

export async function verifyPreviousPayoutAccount(input: {
  accountType: PayoutAccountType;
  previousAccountNumber: string;
  stepUpToken: string;
}): Promise<PreviousPayoutAccountVerificationResult> {
  return postData<PreviousPayoutAccountVerificationResult>(
    "/account-security/previous-payout-account/verify",
    input,
  );
}

/** Reveal the CURRENT PIN. Requires a VIEW_SECURITY_PIN step-up token. */
export async function revealSecurityPin(
  stepUpToken: string,
): Promise<{ pin: string; expiresAt: string; rotationCount: number }> {
  return postData<{ pin: string; expiresAt: string; rotationCount: number }>(
    "/account-security/pin/reveal",
    {},
    { headers: { "x-step-up-token": stepUpToken } },
  );
}

export async function changeUsername(
  username: string,
): Promise<{ changed: boolean; identity: AccountIdentity }> {
  return postData<{ changed: boolean; identity: AccountIdentity }>(
    "/account-security/username",
    { username },
  );
}

export async function verifyDestinationIdentity(
  changeUid: string,
  stepUpToken: string,
): Promise<PayoutDestinationChangeSummary> {
  return postData<PayoutDestinationChangeSummary>(
    `/account-security/payout-destinations/${changeUid}/verify-identity`,
    {},
    { headers: { "x-step-up-token": stepUpToken } },
  );
}

export async function submitDestinationOwnershipEvidence(
  changeUid: string,
  input: {
    method:
      | "PROVIDER_ACCOUNT_RESOLUTION"
      | "BANK_STATEMENT"
      | "CALLBACK_VERIFICATION"
      | "MANUAL_EVIDENCE";
    reference?: string;
    notes?: string;
  },
): Promise<PayoutDestinationChangeSummary> {
  return postData<PayoutDestinationChangeSummary>(
    `/account-security/payout-destinations/${changeUid}/verify-ownership`,
    input,
  );
}

/* ---------------- Product Q&A & Stock/Price Alerts ---------------- */

export interface ProductQuestionItem {
  id: number;
  product_id?: number;
  productId?: number;
  question: string;
  is_answered?: boolean;
  isAnswered?: boolean;
  created_at?: string;
  createdAt?: string;
  authorName?: string;
  user?: { first_name?: string; last_name?: string } | null;
  answers?: {
    id: number;
    answer: string;
    is_official?: boolean;
    isVendor?: boolean;
    authorName?: string;
    created_at?: string;
    createdAt?: string;
    user?: { first_name?: string; last_name?: string; role?: string } | null;
  }[];
}

export async function getProductQuestions(
  productId: number,
): Promise<ProductQuestionItem[]> {
  try {
    const data = await getData<
      ProductQuestionItem[] | { items?: ProductQuestionItem[] }
    >(`/products/${productId}/questions`);
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

export async function askProductQuestion(
  productId: number,
  question: string,
): Promise<ProductQuestionItem> {
  return postData<ProductQuestionItem>(`/products/${productId}/questions`, {
    question,
  });
}

export interface ProductAlertStatus {
  saved: boolean;
  notifyOnRestock: boolean;
  notifyOnPriceDrop: boolean;
  targetPrice: number | null;
}

export async function getProductAlertStatus(
  productId: number,
): Promise<ProductAlertStatus | null> {
  try {
    return await getData<ProductAlertStatus>(`/wishlist/alerts/${productId}`);
  } catch {
    return null;
  }
}

export async function upsertProductAlert(input: {
  productId: number;
  notifyOnRestock?: boolean;
  notifyOnPriceDrop?: boolean;
  targetPrice?: number | null;
}): Promise<ProductAlertStatus> {
  return postData<ProductAlertStatus>("/wishlist/alerts", input);
}

