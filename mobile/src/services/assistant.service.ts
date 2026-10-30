/**
 * Platform assistant client (mobile).
 *
 * Talks to the ONE backend assistant: POST /ai/assistant/turn when signed in
 * (context-aware, permission-tiered) and /ai/assistant/public/turn otherwise.
 * Everything rendered comes from that response — the app never invents prices,
 * availability, ratings or order statuses, and never executes an action without
 * the explicit confirmation call below.
 */
import api, { errorStatus, getData, postData } from "../api/client";
import { getAccessToken } from "../api/storage";
import type { InfoPageKey, RootStackParamList } from "../navigation/types";

export type AssistantPermission =
  | "READ"
  | "RECOMMEND"
  | "PREPARE"
  | "EXECUTE"
  | "ESCALATE";

export type AssistantScreen =
  | "HOME"
  | "SEARCH"
  | "SERVICE_LISTING"
  | "VENDOR_PROFILE"
  | "PRODUCT"
  | "ORDER_DASHBOARD"
  | "VENDOR_DASHBOARD"
  | "SUPPORT"
  | "ACCOUNT";

export interface AssistantAction {
  type: string;
  label: string;
  permission: AssistantPermission;
  requiresConfirmation: boolean;
  url: string | null;
}

export interface AssistantContentCard {
  title: string;
  contentType: string;
  description: string;
  url: string;
  publishedAt?: string | null;
  category?: string | null;
  parentCategory?: string | null;
  subcategories?: { title: string; url: string }[];
  tags?: string[];
  author?: string | null;
  navigationPath?: string | null;
  sourcePage?: string | null;
  linkType?: string | null;
  requiresAuth?: boolean;
}

export interface AssistantTurn {
  sessionId: number | null;
  messageId: number | null;
  answer: string;
  intent: string;
  websiteIntent?: string;
  websiteIntents?: string[];
  contentResults?: AssistantContentCard[];
  permission: AssistantPermission;
  groups: {
    products: Array<Record<string, unknown>>;
    services: Array<Record<string, unknown>>;
    providers: Array<Record<string, unknown>>;
    bookings: Array<Record<string, unknown>>;
    content?: AssistantContentCard[];
    comparison?: Array<Record<string, unknown>>;
  };
  actions: AssistantAction[];
  requiresConfirmation: boolean;
  pendingApproval: boolean;
  fallbackSearch: { query: string; url: string };
  grounding: { source: string; counts: Record<string, number>; toolCalls: string[] };
  runtime: { available: boolean; provider: string; model: string; error?: string };
  blocked?: { reason: string; escalated: boolean };
}

export interface AssistantHistoryEntry {
  role: "user" | "assistant";
  text: string;
}

export interface AssistantTurnInput {
  message: string;
  sessionId?: number | null;
  history?: AssistantHistoryEntry[];
  context?: {
    screen?: AssistantScreen;
    entityId?: number | null;
    query?: string | null;
    pathname?: string | null;
  };
}

export type MobileAssistantRouteTarget = {
  [K in keyof RootStackParamList]: {
    screen: K;
    params: RootStackParamList[K];
  };
}[keyof RootStackParamList];

const INFO_PAGE_KEYS = new Set<InfoPageKey>([
  "about",
  "terms",
  "privacy",
  "policies",
  "payments",
  "shipping",
  "returns",
  "security",
  "accessibility",
  "contact",
  "delivery",
  "customer-care",
  "trust-reputation",
  "pharmacy",
]);

function parseQueryParams(queryString: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!queryString) return out;
  for (const part of queryString.split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    const rawKey = eq >= 0 ? part.slice(0, eq) : part;
    const rawVal = eq >= 0 ? part.slice(eq + 1) : "";
    try {
      out[decodeURIComponent(rawKey)] = decodeURIComponent(rawVal.replace(/\+/g, " "));
    } catch {
      out[rawKey] = rawVal;
    }
  }
  return out;
}

/**
 * Safely map a canonical WMPC website URL (`/blog/:slug`, `/help/:slug`, `/privacy`,
 * `/categories`, `/products?categoryId=...`, etc.) to a typed mobile stack screen.
 * Rejects `/api/`, protocol-relative `//`, and external URLs.
 */
export function resolveMobileAssistantRoute(
  url: string | null | undefined,
  title?: string,
): MobileAssistantRouteTarget | null {
  if (!url || typeof url !== "string") return null;
  if (!url.startsWith("/") || url.startsWith("//") || url.startsWith("/api/")) {
    return null;
  }
  const withoutHash = url.split("#")[0];
  const qIdx = withoutHash.indexOf("?");
  const rawPath = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const query = parseQueryParams(qIdx >= 0 ? withoutHash.slice(qIdx + 1) : "");
  const cleanPath = rawPath.replace(/\/+$/, "") || "/";

  if (cleanPath === "/blog") {
    return { screen: "Blog", params: undefined };
  }
  if (cleanPath.startsWith("/blog/")) {
    const slug = cleanPath.slice("/blog/".length);
    if (slug && !slug.includes("/")) {
      return { screen: "BlogPost", params: { slug: decodeURIComponent(slug), title } };
    }
    return { screen: "Blog", params: undefined };
  }
  if (cleanPath === "/help") {
    return { screen: "Help", params: undefined };
  }
  if (cleanPath.startsWith("/help/")) {
    const slug = cleanPath.slice("/help/".length);
    if (slug && !slug.includes("/")) {
      return { screen: "HelpArticle", params: { slug: decodeURIComponent(slug), title } };
    }
    return { screen: "Help", params: undefined };
  }
  if (cleanPath === "/faq") {
    return { screen: "FAQ", params: undefined };
  }

  const singleSeg = cleanPath.slice(1);
  if (INFO_PAGE_KEYS.has(singleSeg as InfoPageKey)) {
    return { screen: "Info", params: { page: singleSeg as InfoPageKey } };
  }
  if (cleanPath === "/support") {
    return { screen: "SupportTickets", params: undefined };
  }
  if (cleanPath === "/categories") {
    return { screen: "Categories", params: undefined };
  }
  if (cleanPath === "/products") {
    const catId = query.categoryId ? Number(query.categoryId) : undefined;
    return {
      screen: "ProductList",
      params: {
        title: title ?? query.category ?? undefined,
        q: query.q || undefined,
        categoryId: catId && Number.isSafeInteger(catId) && catId > 0 ? catId : undefined,
        categoryName: title,
      },
    };
  }
  if (cleanPath.startsWith("/products/")) {
    const id = Number(cleanPath.slice("/products/".length));
    if (Number.isSafeInteger(id) && id > 0) {
      return { screen: "Product", params: { id } };
    }
  }
  if (cleanPath === "/services") {
    if (query.category) {
      return { screen: "ServiceCategory", params: { slug: query.category } };
    }
    return { screen: "Services", params: undefined };
  }
  if (cleanPath.startsWith("/services/")) {
    const tail = cleanPath.slice("/services/".length);
    const id = Number(tail);
    if (Number.isSafeInteger(id) && id > 0) {
      return { screen: "ServiceListing", params: { id } };
    }
    if (tail && !tail.includes("/")) {
      return { screen: "ServiceCategory", params: { slug: decodeURIComponent(tail) } };
    }
  }
  if (cleanPath === "/stores" || cleanPath === "/vendors") {
    return { screen: "StoreList", params: undefined };
  }
  if (cleanPath.startsWith("/stores/")) {
    const id = Number(cleanPath.slice("/stores/".length));
    if (Number.isSafeInteger(id) && id > 0) {
      return { screen: "VendorStore", params: { id, name: title } };
    }
  }
  if (cleanPath === "/gift-cards") return { screen: "GiftCards", params: undefined };
  if (cleanPath === "/events") return { screen: "Events", params: undefined };
  if (cleanPath === "/auctions") return { screen: "Auctions", params: undefined };
  if (cleanPath === "/live") return { screen: "Live", params: undefined };
  if (cleanPath === "/food") return { screen: "Food", params: undefined };
  if (cleanPath === "/affiliate") return { screen: "Affiliate", params: undefined };
  if (cleanPath === "/orders") return { screen: "Orders", params: undefined };
  if (cleanPath === "/track-order") return { screen: "TrackOrder", params: undefined };
  if (cleanPath === "/wallet") return { screen: "Wallet", params: undefined };
  if (cleanPath === "/wishlist") return { screen: "Wishlist", params: undefined };
  if (cleanPath === "/notifications") return { screen: "Notifications", params: undefined };
  if (cleanPath === "/messages") return { screen: "Messages", params: undefined };
  if (cleanPath === "/bookings") return { screen: "Bookings", params: undefined };
  if (cleanPath === "/profile" || cleanPath === "/account" || cleanPath === "/dashboard") {
    return { screen: "Account", params: undefined };
  }
  if (cleanPath === "/settings") return { screen: "Settings", params: undefined };
  if (cleanPath === "/login") return { screen: "Auth", params: undefined };
  if (cleanPath === "/register") return { screen: "Register", params: { role: "CUSTOMER" } };
  if (cleanPath === "/vendor/register") return { screen: "Register", params: { role: "VENDOR" } };
  if (cleanPath === "/delivery/register") return { screen: "Register", params: { role: "DELIVERY" } };
  if (cleanPath === "/vendor/login") return { screen: "VendorLogin", params: undefined };
  if (cleanPath === "/delivery/login") return { screen: "DeliveryLogin", params: undefined };
  if (cleanPath === "/admin/login") return { screen: "AdminLogin", params: undefined };
  if (cleanPath === "/search") {
    return { screen: "Search", params: { initialQuery: query.q || title || "" } };
  }

  return { screen: "Search", params: { initialQuery: title || singleSeg.replace(/[-/]+/g, " ") } };
}

/** True when the caller is authenticated (server keeps the authoritative gate). */
export async function assistantIsAuthenticated(): Promise<boolean> {
  return Boolean(await getAccessToken());
}

export async function assistantTurn(input: AssistantTurnInput): Promise<AssistantTurn> {
  const publicPayload = {
    message: input.message,
    history: input.history,
    context: input.context,
  };
  if (!(await assistantIsAuthenticated())) {
    return postData<AssistantTurn>("/ai/assistant/public/turn", publicPayload);
  }
  try {
    return await postData<AssistantTurn>("/ai/assistant/turn", input);
  } catch (error) {
    // A stale/expired token must not break the assistant: fall back to the
    // public, read-only turn (same grounding, no personal data).
    if (errorStatus(error) === 401 || errorStatus(error) === 403) {
      return postData<AssistantTurn>("/ai/assistant/public/turn", publicPayload);
    }
    throw error;
  }
}

/** Explicit user confirmation of a prepared EXECUTE action. */
export async function confirmAssistantAction(
  sessionId: number,
  messageId: number,
): Promise<{ message?: string; status?: string }> {
  return postData(`/ai/assistant/sessions/${sessionId}/messages/${messageId}/confirm`);
}

export async function assistantSessions(): Promise<
  Array<{ id: number; title?: string | null; updated_at?: string | null }>
> {
  const res = await api.get("/ai/assistant/sessions");
  const data = res.data?.data;
  return Array.isArray(data) ? data : [];
}

export async function assistantHistory(
  sessionId: number,
): Promise<Array<{ id: number; role: string; content: string; created_at?: string }>> {
  return getData<Array<{ id: number; role: string; content: string; created_at?: string }>>(
    `/ai/assistant/sessions/${sessionId}`,
  );
}

/** Retention policy controls (authenticated users only). */
export async function purgeAssistantHistory(days = 90): Promise<unknown> {
  const res = await api.delete("/ai/assistant/history", { params: { days } });
  return res.data?.data;
}
