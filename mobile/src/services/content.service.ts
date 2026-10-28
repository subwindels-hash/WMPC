/**
 * Public content and category-specific commerce: blog, events, auctions,
 * live streams, food, gift cards, Nigeria services and CMS FAQ.
 */
import api, { getData, postData } from "../api/client";
import type {
  Auction,
  ChatMessage,
  BlogPost,
  EventSummary,
  FoodDish,
  FoodVendor,
  LiveStream,
  Product,
  TicketPurchase,
} from "../types";

/* ---------------- Blog ---------------- */

export async function listBlogPosts(
  page = 1,
  limit = 12,
  category?: string,
): Promise<{
  posts: BlogPost[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}> {
  const res = await api.get("/blog/posts", {
    params: { page, limit, ...(category ? { category } : {}) },
  });
  const posts = Array.isArray(res.data?.data)
    ? (res.data.data as BlogPost[])
    : [];
  return {
    posts,
    pagination: res.data?.meta?.pagination ?? {
      page,
      limit,
      total: posts.length,
      totalPages: 1,
    },
  };
}

export async function getBlogPost(slug: string): Promise<BlogPost> {
  return getData<BlogPost>(`/blog/posts/${encodeURIComponent(slug)}`);
}

export async function listBlogCategories(): Promise<
  { id?: number; name: string; slug?: string }[]
> {
  try {
    const data = await getData<
      { id?: number; name: string; slug?: string }[] | { items?: [] }
    >("/blog/categories");
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/* ---------------- Events ---------------- */

export async function listEvents(
  page = 1,
  limit = 20,
): Promise<EventSummary[]> {
  const res = await api.get("/events", { params: { page, limit } });
  const data = res.data?.data;
  return Array.isArray(data) ? data : (data?.items ?? []);
}

/** Upcoming events only — the same filter the web home `UpcomingEventsTickets` uses. */
export async function listUpcomingEvents(limit = 4): Promise<EventSummary[]> {
  try {
    const res = await api.get("/events", {
      params: { upcoming: true, limit },
    });
    const data = res.data?.data;
    return Array.isArray(data) ? data.slice(0, limit) : (data?.items ?? []);
  } catch {
    return [];
  }
}

export async function getEvent(id: number): Promise<EventSummary> {
  return getData<EventSummary>(`/events/${id}`);
}

export async function purchaseTickets(
  eventId: number,
  items: { ticketTypeId: number; quantity: number }[],
  paymentMethod = "WALLET",
): Promise<unknown> {
  return postData(`/events/${eventId}/purchase`, { items, paymentMethod });
}

export async function getMyTickets(): Promise<TicketPurchase[]> {
  const data = await getData<TicketPurchase[] | { items?: TicketPurchase[] }>(
    "/events/my/tickets",
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

/* ---------------- Auctions ---------------- */

export async function listAuctions(
  status?: string,
  page = 1,
): Promise<Auction[]> {
  const res = await api.get("/auctions", {
    params: { page, limit: 20, ...(status ? { status } : {}) },
  });
  const data = res.data?.data;
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function getAuction(id: number): Promise<Auction> {
  return getData<Auction>(`/auctions/${id}`);
}

export async function placeBid(
  auctionId: number,
  amount: number,
): Promise<unknown> {
  return postData(`/auctions/${auctionId}/bids`, { amount });
}

export async function watchAuction(auctionId: number): Promise<void> {
  await postData(`/auctions/${auctionId}/watch`, {});
}

export async function unwatchAuction(auctionId: number): Promise<void> {
  await api.delete(`/auctions/${auctionId}/watch`);
}

export async function getMyBids(): Promise<Record<string, unknown>[]> {
  try {
    const data = await getData<
      Record<string, unknown>[] | { items?: Record<string, unknown>[] }
    >("/auctions/me/bids");
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/* ---------------- Live ---------------- */

export async function getLiveStream(id: number): Promise<LiveStream> {
  return getData<LiveStream>(`/livestreams/${id}`);
}

export type LiveChatMessage = {
  id: number;
  user?: string;
  message: string;
  created_at?: string;
};

/** The stream chat room is a normal chat conversation owned by the stream. */
async function streamConversation(id: number): Promise<number | null> {
  const data = await getData<{
    conversation?: { id: number } | null;
    joined?: boolean;
  }>(`/livestreams/${id}/chat`);
  return data?.conversation?.id ?? null;
}

export async function getLiveChat(id: number): Promise<LiveChatMessage[]> {
  try {
    const conversationId = await streamConversation(id);
    if (!conversationId) return [];
    const data = await getData<{ items?: ChatMessage[] } | ChatMessage[]>(
      `/chat/conversations/${conversationId}/messages`,
      {
        params: { limit: 50 },
      },
    );
    const items = Array.isArray(data) ? data : (data?.items ?? []);
    return items.map((message) => {
      const raw = message as ChatMessage & { body?: string };
      const sender = message.sender;
      const name = [sender?.first_name, sender?.last_name]
        .filter(Boolean)
        .join(" ");
      return {
        id: message.id,
        user: name || undefined,
        message: raw.body ?? raw.content ?? "",
        created_at: message.created_at,
      };
    });
  } catch {
    return [];
  }
}

export async function postLiveChat(id: number, message: string): Promise<void> {
  let conversationId = await streamConversation(id);
  if (!conversationId) {
    await joinLiveChat(id);
    conversationId = await streamConversation(id);
  }
  if (!conversationId) throw new Error("The live chat room is not open yet");
  await api.post(`/chat/conversations/${conversationId}/messages`, {
    body: message,
    type: "TEXT",
  });
}

export async function joinLiveChat(id: number): Promise<void> {
  try {
    await api.post(`/livestreams/${id}/chat/join`);
  } catch {
    /* joining is best-effort */
  }
}

/* ---------------- Food ---------------- */

export async function listFoodVendors(): Promise<FoodVendor[]> {
  try {
    const data = await getData<FoodVendor[] | { items?: FoodVendor[] }>(
      "/food/vendors",
    );
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

export async function getVendorMenu(vendorId: number): Promise<
  {
    id: number;
    name: string;
    categories: {
      id: number;
      name: string;
      dishes: (FoodDish & { product?: Product })[];
    }[];
  }[]
> {
  const data = await getData<unknown>(`/food/vendors/${vendorId}/menu`);
  return Array.isArray(data)
    ? (data as never)
    : ((data as { items?: never[] })?.items ?? []);
}

export async function requestDish(
  vendorId: number,
  message: string,
): Promise<void> {
  await postData(`/food/vendors/${vendorId}/requests`, { message });
}

/* ---------------- Gift cards ---------------- */

export interface GiftCard {
  id: number;
  code?: string;
  balance?: string | number;
  initial_balance?: string | number;
  currency?: string;
  status?: string;
  expires_at?: string | null;
  design?: string | null;
  created_at?: string;
}

export async function getMyGiftCards(): Promise<GiftCard[]> {
  const data = await getData<GiftCard[] | { items?: GiftCard[] }>(
    "/gift-cards/mine",
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function getGiftCardInfo(id: number): Promise<GiftCard> {
  return getData<GiftCard>(`/gift-cards/cards/${id}/info`);
}

export async function getGiftCardTransactions(
  id: number,
): Promise<Record<string, unknown>[]> {
  const data = await getData<
    Record<string, unknown>[] | { items?: Record<string, unknown>[] }
  >(`/gift-cards/cards/${id}/transactions`);
  return Array.isArray(data) ? data : (data?.items ?? []);
}

function giftCardIdempotencyKey(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function redeemGiftCardToWallet(
  id: number,
  pin?: string,
): Promise<{ wallet_amount?: number; amount?: number; reference?: string }> {
  const key = giftCardIdempotencyKey("mobile-gcr");
  return postData(`/gift-cards/cards/${id}/redeem-to-wallet`, {
    idempotency_key: key,
    pin: pin || undefined,
  }, { headers: { "Idempotency-Key": key } });
}

export async function redeemGiftCardCodeToWallet(input: {
  code: string;
  pin?: string;
}): Promise<{ wallet_amount?: number; amount?: number; wallet_currency?: string; reference?: string }> {
  const key = giftCardIdempotencyKey("mobile-gcc");
  return postData(
    "/wallet/redeem-gift-card",
    {
      code: input.code,
      pin: input.pin || undefined,
      idempotency_key: key,
    },
    { headers: { "Idempotency-Key": key } },
  );
}

export async function getGiftCardPolicy(): Promise<Record<
  string,
  unknown
> | null> {
  try {
    return await getData<Record<string, unknown>>("/gift-cards/policy");
  } catch {
    return null;
  }
}

/* ---------------- External gift card marketplace (brands) ---------------- */

/**
 * One tile per connected external gift card brand. Same live catalogue as the
 * web homepage gift-card line — brands are never invented on the client.
 */
export interface ExternalGiftCardBrand {
  id: number;
  name: string;
  logo_url: string | null;
  category: string | null;
}

export async function listExternalGiftCardBrands(
  limit = 24,
): Promise<ExternalGiftCardBrand[]> {
  const data = await getData<
    ExternalGiftCardBrand[] | { items?: ExternalGiftCardBrand[] }
  >("/external-gift-cards/brands", { params: { limit } });
  return Array.isArray(data) ? data : (data?.items ?? []);
}

/* ---------------- Nigeria services (airtime, data, bills…) ---------------- */

export async function listNigerianServices(): Promise<
  {
    id?: number;
    key?: string;
    name: string;
    description?: string;
    category?: string;
  }[]
> {
  try {
    const data = await getData<
      { id?: number; key?: string; name: string }[] | { items?: [] }
    >("/ng/services");
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/* ---------------- CMS FAQ ---------------- */

export async function getFaqItems(): Promise<
  { id?: number; question: string; answer: string }[]
> {
  try {
    const data = await getData<
      { id?: number; question: string; answer: string }[] | { items?: [] }
    >("/cms/faq");
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/* ---------------- Monetization banners ---------------- */

export interface HomeBanner {
  id?: number;
  title?: string;
  image_url?: string;
  target_url?: string;
  placement?: string;
}

export type BannerLoad =
  | { ok: true; banners: RenderableBanner[] }
  | { ok: false; error: string };

export interface RenderableBanner {
  id: number;
  title: string;
  image_url: string;
  target_url: string;
}

/** Only http(s) targets and images with a title render; anything else is dropped. */
export function isRenderableBanner(b: HomeBanner): b is RenderableBanner {
  const http = (u?: string) => typeof u === "string" && /^https?:\/\//i.test(u);
  return (
    typeof b.id === "number" &&
    typeof b.title === "string" &&
    b.title.trim().length > 0 &&
    http(b.image_url) &&
    http(b.target_url)
  );
}

/**
 * Active sponsored banners for a placement. Never throws: a failed request is
 * `{ ok: false }` so callers can tell "no campaigns" (ok, empty) from "could not
 * load" (error) — the old version returned [] for both.
 */
export async function getBanners(
  placement = "STOREFRONT_TOP",
): Promise<BannerLoad> {
  try {
    const data = await getData<HomeBanner[] | { items?: HomeBanner[] }>(
      "/monetization/banners",
      {
        params: { placement },
      },
    );
    const list = Array.isArray(data) ? data : (data?.items ?? []);
    return { ok: true, banners: list.filter(isRenderableBanner) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.warn("[banners] load failed:", message);
    return { ok: false, error: message };
  }
}
