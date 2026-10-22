import { getData, postData, deleteData } from "../api/client";

/**
 * Storefront engagement + sourcing endpoints used by the marketplace home.
 *
 * Every call here maps to a real, authenticated WMPC backend route — there is
 * no local stand-in data anywhere in this module.
 */

/* ------------------------------------------------------------ follow/love */

export async function followVendor(vendorId: number): Promise<void> {
  await postData<unknown>(`/show-love/vendors/${vendorId}/follow`);
}

export async function unfollowVendor(vendorId: number): Promise<void> {
  await deleteData<unknown>(`/show-love/vendors/${vendorId}/follow`);
}

export interface ReceivedLove {
  vendors?: { id: number; name?: string }[];
  products?: { id: number; name?: string }[];
  gifts?: unknown[];
}

export async function getReceivedLove(): Promise<ReceivedLove> {
  return getData<ReceivedLove>("/show-love/received");
}

/* -------------------------------------------------------------------- RFQ */

export interface RfqInput {
  productName: string;
  description?: string;
  quantity?: string;
  targetPrice?: string;
  location?: string;
  specs?: string;
  deadline?: string;
}

export interface MarketplaceRfq {
  rfqId: number;
  productName: string;
  description?: string | null;
  quantity?: string | null;
  targetPrice?: string | null;
  location?: string | null;
  specs?: string | null;
  deadline?: string | null;
  status: string;
  matchedVendors?: number[];
  quoteCount?: number;
  createdAt?: string;
}

/** `POST /marketplace/rfq` — stores the request and notifies matched vendors. */
export async function createRfq(input: RfqInput): Promise<MarketplaceRfq> {
  return postData<MarketplaceRfq>("/marketplace/rfq", input);
}

/** `GET /marketplace/rfq/mine` — the signed-in shopper's own requests. */
export async function listMyRfqs(): Promise<MarketplaceRfq[]> {
  const data = await getData<MarketplaceRfq[] | { items?: MarketplaceRfq[] }>(
    "/marketplace/rfq/mine",
  );
  if (Array.isArray(data)) return data;
  return data?.items ?? [];
}
