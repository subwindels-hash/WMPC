/**
 * Admin / Super Admin services.
 *
 * All endpoints are role-guarded on the backend (`requireRoles` /
 * `requirePermission`). The app additionally hides these screens from other
 * roles, but the server remains the only authority — a manipulated navigation
 * state can never grant access to data the API refuses.
 */
import api, { getData, postData, putData } from "../api/client";
import type { AdminStats, FeaturedFlag, Order, Product, User } from "../types";

export interface PlatformOverview {
  users?: Record<string, number>;
  orders?: Record<string, number>;
  revenue?: Record<string, number>;
  [key: string]: unknown;
}

export async function getAdminStats(): Promise<AdminStats | null> {
  try {
    return await getData<AdminStats>("/analytics/admin/stats");
  } catch {
    try {
      return await getData<AdminStats>("/admin/stats");
    } catch {
      return null;
    }
  }
}

export async function getOperationsOverview(): Promise<Record<
  string,
  unknown
> | null> {
  try {
    return await getData<Record<string, unknown>>("/admin/operations-overview");
  } catch {
    return null;
  }
}

export interface UserListResult {
  users: User[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function listUsers(input: {
  page?: number;
  limit?: number;
  search?: string;
  roleName?: string;
  accountStatus?: string;
}): Promise<UserListResult> {
  const res = await api.get("/users", {
    params: {
      page: input.page ?? 1,
      limit: input.limit ?? 20,
      search: input.search || undefined,
      roleName: input.roleName || undefined,
      accountStatus: input.accountStatus || undefined,
    },
  });
  const users = Array.isArray(res.data?.data) ? (res.data.data as User[]) : [];
  return {
    users,
    pagination: res.data?.meta?.pagination ?? {
      page: 1,
      limit: 20,
      total: users.length,
      totalPages: 1,
    },
  };
}

export async function updateUserStatus(
  userId: number,
  accountStatus: string,
): Promise<User> {
  return putData<User>(`/users/${userId}/status`, { accountStatus });
}

export async function updateUserRole(
  userId: number,
  roleName: string,
): Promise<User> {
  return putData<User>(`/users/${userId}/role`, { roleName });
}

export interface RefundRow {
  id: number;
  order_id?: number;
  amount?: string | number;
  status: string;
  reason?: string;
  created_at?: string;
  customer?: { first_name?: string; last_name?: string } | null;
  order?: { order_number?: string } | null;
}

export async function listRefunds(): Promise<RefundRow[]> {
  const data = await getData<RefundRow[] | { items?: RefundRow[] }>("/refunds");
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function approveRefund(id: number): Promise<void> {
  await api.put(`/refunds/${id}/approve`);
}

export async function rejectRefund(id: number): Promise<void> {
  await api.put(`/refunds/${id}/reject`);
}

export interface SupportTicketRow {
  id: number;
  subject: string;
  description: string;
  status: string;
  priority?: string;
  created_at: string;
  assigned_to?: number | null;
  age_seconds?: number;
  customer?: { first_name?: string; last_name?: string; email?: string } | null;
}

export async function getSupportQueue(
  status?: string,
): Promise<SupportTicketRow[]> {
  const data = await getData<
    SupportTicketRow[] | { items?: SupportTicketRow[] }
  >("/crm/support-tickets/queue", { params: status ? { status } : {} });
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function updateSupportTicket(
  id: number,
  payload: { status?: string; assignedTo?: number },
): Promise<void> {
  await api.patch(`/crm/support-tickets/${id}`, payload);
}

export async function escalateSupportTicket(
  id: number,
  reason: string,
): Promise<void> {
  await postData(`/crm/support-tickets/${id}/escalate`, { reason });
}

export async function listFeatureFlags(): Promise<FeaturedFlag[]> {
  const data = await getData<
    FeaturedFlag[] | { features?: FeaturedFlag[]; items?: FeaturedFlag[] }
  >("/feature-flags/admin");
  if (Array.isArray(data)) return data;
  return data?.features ?? data?.items ?? [];
}

export async function saveFeatureFlag(input: {
  key: string;
  status?: string;
  rolloutPercentage?: number;
  description?: string;
}): Promise<void> {
  await postData("/feature-flags/admin", input);
}

export async function toggleFeatureFlag(
  flag: FeaturedFlag,
  enabled: boolean,
): Promise<void> {
  await postData("/feature-flags/admin", {
    key: flag.key,
    status: enabled ? "ENABLED" : "DISABLED",
    rolloutPercentage: enabled ? 100 : 0,
  });
}

export async function deleteFeatureFlag(key: string): Promise<void> {
  await api.delete(`/feature-flags/admin/${key}`);
}

export interface AnnouncementRow {
  id: number;
  title: string;
  message: string;
  status: string;
  location?: string;
  created_at?: string;
  internal_url?: string | null;
}

export async function listAllAnnouncements(): Promise<AnnouncementRow[]> {
  const data = await getData<AnnouncementRow[] | { items?: AnnouncementRow[] }>(
    "/announcements",
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function createAnnouncement(input: {
  title: string;
  message: string;
  location?: string;
  internalUrl?: string;
  status?: string;
}): Promise<AnnouncementRow> {
  return postData<AnnouncementRow>("/announcements", input);
}

export async function setAnnouncementStatus(
  id: number,
  status: string,
): Promise<void> {
  await postData(`/announcements/${id}/status`, { status });
}

export async function dispatchAnnouncement(id: number): Promise<void> {
  await postData(`/announcements/${id}/dispatch`, {});
}

export interface AdminOrderResult {
  orders: Order[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function listAllOrders(
  page = 1,
  status?: string,
): Promise<AdminOrderResult> {
  const res = await api.get("/orders", {
    params: { page, limit: 20, ...(status ? { status } : {}) },
  });
  const orders = Array.isArray(res.data?.data)
    ? (res.data.data as Order[])
    : [];
  return {
    orders,
    pagination: res.data?.meta?.pagination ?? {
      page,
      limit: 20,
      total: orders.length,
      totalPages: 1,
    },
  };
}

export interface ReportRow {
  label: string;
  value: number | string;
}

export async function getRevenueReport(): Promise<ReportRow[]> {
  const data = await getData<unknown>("/admin/reports/revenue");
  return normaliseReport(data);
}

export async function getPayoutReport(): Promise<ReportRow[]> {
  const data = await getData<unknown>("/admin/reports/payouts");
  return normaliseReport(data);
}

export async function getTaxReport(): Promise<ReportRow[]> {
  const data = await getData<unknown>("/admin/reports/tax");
  return normaliseReport(data);
}

function normaliseReport(data: unknown): ReportRow[] {
  if (Array.isArray(data)) {
    return data.map((row) => {
      const record = row as Record<string, unknown>;
      const label = String(
        record.label ?? record.name ?? record.period ?? record.date ?? "—",
      );
      const valueEntry = Object.entries(record).find(
        ([key]) =>
          key !== "label" &&
          key !== "name" &&
          key !== "period" &&
          key !== "date",
      );
      return { label, value: (valueEntry?.[1] as number | string) ?? 0 };
    });
  }
  if (data && typeof data === "object") {
    return Object.entries(data as Record<string, unknown>)
      .filter(
        ([, value]) => typeof value === "number" || typeof value === "string",
      )
      .map(([label, value]) => ({ label, value: value as number | string }));
  }
  return [];
}

export async function getAuditLog(
  limit = 30,
): Promise<Record<string, unknown>[]> {
  try {
    const data = await getData<
      Record<string, unknown>[] | { items?: Record<string, unknown>[] }
    >("/admin/audit-log", { params: { limit } });
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/* ---------------- Super Admin configuration ---------------- */

export interface SuperAdminSetting {
  key: string;
  label?: string;
  value: unknown;
  category?: string;
  description?: string;
}

export interface IntegrationStatus {
  id: number;
  name: string;
  status?: string;
  enabled?: boolean;
  provider?: string;
}

export interface ConfigurationOverview {
  settings?: SuperAdminSetting[];
  integrations?: IntegrationStatus[];
  secrets?: { secretKey: string; label?: string; active?: boolean }[];
  [key: string]: unknown;
}

export async function getConfiguration(): Promise<ConfigurationOverview | null> {
  try {
    return await getData<ConfigurationOverview>("/super-admin/configuration");
  } catch {
    return null;
  }
}

export async function updateConfigurationSetting(
  key: string,
  value: unknown,
): Promise<void> {
  await api.put(
    `/super-admin/configuration/settings/${encodeURIComponent(key)}`,
    { value },
  );
}

export async function listVendorStores(): Promise<
  {
    id: number;
    business_name?: string;
    is_verified?: boolean;
    user?: { email?: string };
  }[]
> {
  try {
    // There is no dedicated admin vendor endpoint; vendors are users with the
    // VENDOR role, so the authoritative user directory is the source.
    const data = await getData<{
      users?: {
        id: number;
        first_name?: string;
        last_name?: string;
        email?: string;
        vendor_profile?: {
          business_name?: string;
          is_verified?: boolean;
        } | null;
      }[];
      items?: never[];
    }>("/users", { params: { roleName: "VENDOR", limit: 100 } });
    return (data?.users ?? []).map((user) => ({
      id: user.id,
      business_name:
        user.vendor_profile?.business_name ??
        [user.first_name, user.last_name].filter(Boolean).join(" ") ??
        user.email,
      is_verified: Boolean(user.vendor_profile?.is_verified),
      user: { email: user.email },
    }));
  } catch {
    return [];
  }
}

export async function listAdminProducts(): Promise<Product[]> {
  try {
    const res = await api.get("/products", { params: { limit: 50 } });
    return Array.isArray(res.data?.data) ? (res.data.data as Product[]) : [];
  } catch {
    return [];
  }
}
