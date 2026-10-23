#!/usr/bin/env node
/**
 * WMPC mobile — local design preview.
 *
 * Why this exists: the mobile client is a client of the WMPC API, and this
 * sandbox cannot reach the production backend (egress allow-list) or run
 * Postgres. To review the redesigned screens in a browser we serve:
 *
 *   /api/v1/*         a small fixture API (tools/preview/fixtures.mjs) that
 *                     mirrors the real response envelopes and object shapes;
 *   /preview-assets/* generated placeholder imagery;
 *   everything else   proxied to the Expo web dev server on :8081.
 *
 * Nothing here is part of the app bundle or shipped to users. On a device the
 * app always talks to EXPO_PUBLIC_API_URL (the real WMPC backend).
 *
 *   node tools/preview/server.mjs            # http://0.0.0.0:8080
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as fx from "./fixtures.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PREVIEW_PORT ?? 8080);
const METRO = { host: "127.0.0.1", port: Number(process.env.METRO_PORT ?? 8081) };
// PREVIEW_REAL_API=1 forwards /api/v1 (and /socket.io) to a running WMPC API
// instead of the in-memory fixtures, so the preview shows real backend data.
// The fixture API stays the default and remains the fallback for design review
// when no API is running.
const REAL_API = process.env.PREVIEW_REAL_API === "1";
const API_ORIGIN = process.env.PREVIEW_API_ORIGIN ?? "http://127.0.0.1:5000";

/* ----------------------------- helpers ----------------------------- */

const json = (res, status, body) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
};

const ok = (res, data, meta) => json(res, 200, meta ? { success: true, data, meta } : { success: true, data });
const created = (res, data) => json(res, 201, { success: true, data });
const fail = (res, status, code, message) =>
  json(res, status, { success: false, error: { code, message } });

const paginate = (items, query) => {
  const page = Math.max(1, Number(query.get("page") ?? 1) || 1);
  const limit = Math.max(1, Number(query.get("limit") ?? 20) || 20);
  const start = (page - 1) * limit;
  return {
    items: items.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / limit)),
    },
  };
};

const body = (req) =>
  new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 5_000_000) req.destroy();
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });

const tokens = {
  encode: (user) => Buffer.from(JSON.stringify(user)).toString("base64url"),
  decode: (req) => {
    const header = String(req.headers.authorization ?? "");
    const raw = header.replace(/^Bearer\s+/i, "");
    if (!raw) return null;
    try {
      return JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    } catch {
      return null;
    }
  },
};

/** Mutable demo state so writes behave like a real session. */
const state = {
  orders: [...fx.orders],
  products: [...fx.products, ...fx.serviceListings],
  wallet: { ...fx.wallet },
  walletTransactions: [...fx.walletTransactions],
  wishlist: [...fx.wishlist],
  notifications: [...fx.notifications],
  refunds: [...fx.adminRefunds],
  tickets: [...fx.supportQueue],
  flags: [...fx.featureFlags],
  announcements: [...fx.announcements],
  coupons: [...fx.coupons],
  flashSales: [...fx.flashSales],
  reviewId: 100,
  orderSeq: 88310,
  rfqs: [],
  rfqSeq: 500,
};

const findProduct = (id) => state.products.find((p) => p.id === Number(id));
const banner = (req) => {
  const proto = String(req.headers["x-forwarded-proto"] ?? "http");
  return `${proto}://${String(req.headers["x-forwarded-host"] ?? req.headers.host ?? `localhost:${PORT}`)}`;
};

/* ----------------------------- API routes ----------------------------- */
/** @type {{method: string, pattern: RegExp, handler: (ctx: any) => unknown}[]} */
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

const userFrom = (req) => tokens.decode(req);

/**
 * Read-only marketplace endpoints work for guests; everything that returns
 * per-person state or mutates data answers 401 until the client signs in, so
 * the preview exercises the same auth gates as the production API.
 */
const isProtected = (method, apiPath) => {
  if (apiPath.startsWith("/users/") || apiPath.startsWith("/security/")) return true;
  if (apiPath.startsWith("/orders")) return true;
  if (apiPath.startsWith("/wallet")) return true;
  if (apiPath.startsWith("/shipments/") && !apiPath.startsWith("/shipments/track/")) return true;
  if (apiPath.startsWith("/payments/transactions")) return true;
  if (apiPath.startsWith("/wishlist")) return true;
  if (apiPath.startsWith("/notifications")) return true;
  if (apiPath.startsWith("/refunds")) return true;
  if (apiPath === "/reviews" && method !== "GET") return true;
  if (apiPath.startsWith("/chat/")) return true;
  if (apiPath.startsWith("/crm/")) return true;
  if (/^\/subscriptions\/(me|subscribe|cancel|pause|resume|change-plan)/.test(apiPath)) return true;
  if (apiPath.startsWith("/creator/")) return true;
  if (apiPath.startsWith("/appointments/")) return true;
  if (/^\/gift-cards\/(mine|cards)/.test(apiPath)) return true;
  if (apiPath.startsWith("/affiliate/my-links")) return true;
  if (apiPath.startsWith("/admin/") || apiPath.startsWith("/analytics/")) return true;
  if (apiPath.startsWith("/commissions/") || apiPath.startsWith("/vendor-settlements")) return true;
  if (apiPath.startsWith("/store/settings")) return true;
  if (apiPath.startsWith("/food/kitchen")) return true;
  if (/^\/food\/vendors\/\d+\/requests$/.test(apiPath)) return true;
  if (apiPath.startsWith("/events/my/tickets") || /^\/events\/\d+\/purchase$/.test(apiPath)) return true;
  if (/^\/auctions\/(me\/bids|\d+\/(bids|watch))$/.test(apiPath)) return true;
  if (/^\/livestreams\/(vendor\/my|\d+\/(start|end))$/.test(apiPath)) return true;
  if (apiPath.startsWith("/products") && method !== "GET") return true;
  if (apiPath.startsWith("/flash-sales") && method !== "GET") return true;
  if (apiPath.startsWith("/announcements") && method !== "GET") return true;
  if (apiPath === "/coupons" && method === "POST") return true;
  if (apiPath.startsWith("/show-love")) return true;
  if (apiPath.startsWith("/marketplace/rfq")) return true;
  if (apiPath.startsWith("/ng/services/purchase")) return true;
  return false;
};

/* ---- auth ---- */
const session = (req, res, user, status = 200) => {
  const accessToken = tokens.encode(user);
  const refreshToken = tokens.encode({ ...user, refresh: true });
  json(res, status, {
    success: true,
    data: { accessToken, refreshToken, user },
  });
};

route("POST", /^\/auth\/login$/, async ({ req, res }) => {
  // Fixture harness: only the sample customer persona can sign in. Staff
  // roles (vendor / delivery / admin / super admin) are never issued here.
  const { email } = await body(req);
  const key = String(email ?? "").trim().toLowerCase();
  if (key !== fx.previewCustomer.email) {
    return fail(res, 401, "INVALID_CREDENTIALS", "Invalid email or password");
  }
  session(req, res, fx.previewCustomer);
});

route("POST", /^\/auth\/register$/, async ({ req, res }) => {
  // Fixture harness: sign-ups are always sample CUSTOMER sessions, whatever
  // role the form asked for — staff-capable sessions are never minted here.
  const input = await body(req);
  session(req, res, {
    id: 1000 + Math.floor(Math.random() * 500),
    email: String(input.email ?? "new@wmpc.demo"),
    firstName: String(input.firstName ?? "New"),
    lastName: String(input.lastName ?? "Member"),
    phone: input.phone ?? null,
    avatarUrl: null,
    roleName: "CUSTOMER",
    accountStatus: "ACTIVE",
    emailVerified: false,
    vendorProfile: null,
  }, 201);
});

route("POST", /^\/auth\/2fa\/verify$/, ({ res }) => fail(res, 401, "INVALID_CODE", "Invalid verification code"));
route("POST", /^\/auth\/refresh-token$/, ({ req, res }) => {
  const user = userFrom(req);
  if (!user) return fail(res, 401, "UNAUTHORIZED", "Sign in to continue");
  session(req, res, { ...fx.previewCustomer, roleName: "CUSTOMER" });
});
route("POST", /^\/auth\/logout$/, ({ res }) => ok(res, { revoked: true }));
route("POST", /^\/auth\/forgot-password$/, ({ res }) => ok(res, { sent: true }));
route("POST", /^\/auth\/reset-password$/, ({ res }) => ok(res, { reset: true }));

/* ---- profile ---- */
route("GET", /^\/users\/profile$/, ({ req, res }) => ok(res, { ...userFrom(req), vendorProfile: userFrom(req).vendorProfile ?? null }));
route("PUT", /^\/users\/profile$/, async ({ req, res }) => {
  const patch = await body(req);
  const user = userFrom(req);
  ok(res, {
    ...user,
    firstName: patch.firstName ?? user.firstName,
    lastName: patch.lastName ?? user.lastName,
    phone: patch.phone ?? user.phone,
    avatarUrl: patch.avatarUrl ?? user.avatarUrl,
  });
});
route("POST", /^\/users\/change-password$/, ({ res }) => ok(res, { changed: true }));
route("GET", /^\/security\/devices$/, ({ res }) =>
  ok(res, [
    { id: 1, device_info: "iPhone 15 · Expo Go", ip_address: "102.89.34.11", last_used_at: new Date().toISOString(), created_at: new Date(Date.now() - 864e5 * 4).toISOString(), is_revoked: false },
    { id: 2, device_info: "Chrome · Windows", ip_address: "102.89.34.40", last_used_at: new Date(Date.now() - 864e5 * 2).toISOString(), created_at: new Date(Date.now() - 864e5 * 20).toISOString(), is_revoked: false },
  ]),
);
route("DELETE", /^\/security\/devices\/(\d+)$/, ({ res }) => ok(res, { revoked: true }));
route("GET", /^\/security\/2fa\/status$/, ({ res }) => ok(res, { enabled: false, methods: ["AUTHENTICATOR"] }));

/* ---- catalogue ---- */
route("GET", /^\/products\/categories$/, ({ res }) => ok(res, fx.categories));
route("GET", /^\/products$/, ({ req, res, query }) => {
  const vendorId = Number(query.get("vendorId") ?? 0);
  const categoryId = Number(query.get("categoryId") ?? 0);
  const search = String(query.get("search") ?? query.get("q") ?? "").toLowerCase();
  let items = state.products;
  if (vendorId) items = items.filter((p) => p.vendor_id === vendorId);
  if (categoryId) items = items.filter((p) => p.category_id === categoryId);
  if (search) items = items.filter((p) => p.name.toLowerCase().includes(search));
  const { items: pageItems, pagination } = paginate(items, query);
  ok(res, pageItems, { pagination });
});
route("GET", /^\/products\/(\d+)$/, ({ res, params }) => {
  const product = findProduct(params[0]);
  if (!product) return fail(res, 404, "PRODUCT_NOT_FOUND", "Product not found");
  ok(res, { ...product, display_price: product.price });
});
route("POST", /^\/products\/media-upload$/, ({ res }) => created(res, { url: "/preview-assets/products/book.jpg", kind: "image" }));
route("POST", /^\/products$/, async ({ req, res }) => {
  const input = await body(req);
  const created_ = {
    ...fx.products[0],
    id: 9000 + state.products.length,
    name: input.name ?? "New product",
    description: input.description ?? "",
    price: Number(input.price ?? 1000),
    stock: Number(input.stock ?? 0),
    status: input.status ?? "DRAFT",
    product_type: input.productType ?? input.product_type ?? "PHYSICAL",
    category_id: input.categoryId ?? input.category_id ?? null,
    tags: Array.isArray(input.tags) ? input.tags : [],
    slug: String(input.name ?? "new-product").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
    average_rating: null,
    rating_count: 0,
    sales_count: 0,
  };
  state.products = [created_, ...state.products];
  created(res, created_);
});
route("PUT", /^\/products\/(\d+)$/, async ({ req, res, params }) => {
  const patch = await body(req);
  const product = findProduct(params[0]);
  if (!product) return fail(res, 404, "PRODUCT_NOT_FOUND", "Product not found");
  const updated = { ...product, ...patch, price: patch.price ?? product.price };
  state.products = state.products.map((p) => (p.id === updated.id ? updated : p));
  ok(res, updated);
});
route("DELETE", /^\/products\/(\d+)$/, ({ res }) => ok(res, { deleted: true }));
route("GET", /^\/product-types\/([A-Z_]+)$/, ({ res, params }) =>
  ok(res, {
    type: params[0],
    label: params[0].replace(/_/g, " ").toLowerCase(),
    description: "Preview schema",
    fields: [
      { key: "name", label: "Product name", kind: "text", required: true, group: "core" },
      { key: "price", label: "Price (NGN)", kind: "number", required: true, group: "core" },
      { key: "stock", label: "Stock", kind: "number", group: "core" },
      { key: "condition", label: "Condition", kind: "select", options: [{ value: "NEW", label: "New" }, { value: "USED", label: "Used" }], group: "type" },
    ],
  }),
);
route("POST", /^\/product-types\/([A-Z_]+)\/products$/, async ({ req, res }) => {
  const input = await body(req);
  const product = { ...fx.products[0], id: 9000 + state.products.length, name: input.name ?? "New product" };
  state.products = [product, ...state.products];
  created(res, { product });
});

/* ---- search + storefront ---- */
route("GET", /^\/search$/, ({ req, res, query }) => {
  const q = String(query.get("q") ?? "").toLowerCase();
  const productType = String(query.get("productType") ?? "").toUpperCase();
  const categoryId = Number(query.get("categoryId") ?? 0);
  let items = state.products;
  if (productType) items = items.filter((p) => String(p.product_type ?? "").toUpperCase() === productType);
  if (categoryId) items = items.filter((p) => p.category_id === categoryId);
  items = q ? items.filter((p) => p.name.toLowerCase().includes(q) || String(p.description ?? "").toLowerCase().includes(q)) : items;
  const { items: pageItems, pagination } = paginate(items, query);
  ok(res, pageItems, {
    pagination,
    vendors: [{ id: 9, label: "Gadget World", name: "Gadget World", is_verified: true, product_count: 12 }],
    searchTrackingToken: "preview",
  });
});
route("GET", /^\/search\/autocomplete$/, ({ req, res, query }) => {
  const q = String(query.get("q") ?? "").toLowerCase();
  const suggestions = state.products
    .filter((p) => p.name.toLowerCase().includes(q))
    .slice(0, 5)
    .map((p) => ({ label: p.name }));
  ok(res, { suggestions, vendors: [{ id: 9, label: "Gadget World", name: "Gadget World", is_verified: true }] });
});
route("GET", /^\/search\/trending$/, ({ res }) => {
  const terms = ["galaxy s24", "air max", "macbook", "jollof", "noise cancelling", "office chair"];
  ok(res, terms.map((term) => ({ term })));
});
route("GET", /^\/search\/history$/, ({ res }) => ok(res, [{ query: "galaxy s24" }, { query: "jollof" }]));
route("DELETE", /^\/search\/history$/, ({ res }) => ok(res, { cleared: true }));
route("POST", /^\/search\/click$/, ({ res }) => ok(res, { recorded: true }));
route("POST", /^\/search\/image$/, ({ res }) => ok(res, state.products.slice(0, 4).map((p) => ({ product: p, score: 0.9 }))));
route("POST", /^\/search\/voice$/, ({ res }) => ok(res, { transcript: { text: "galaxy s24 ultra" }, results: state.products.slice(0, 3) }));

route("GET", /^\/storefront\/homepage$/, ({ res }) =>
  ok(res, {
    id: 1,
    name: "WMPC default homepage",
    template: "marketplace",
    is_active: true,
    is_default: true,
    config: {
      hero: {
        eyebrow: "Weekend drop",
        heading: "Up to 40% off verified vendors",
        description: "Same products, stock and checkout as wmpc.windels.com.",
        ctaText: "Shop deals",
        ctaUrl: "/deals",
        slides: [
          {
            eyebrow: "Weekend drop",
            heading: "Up to 40% off verified vendors",
            description: "Phones, audio, fashion and home — same stock as web.",
            ctaText: "Shop deals",
            ctaUrl: "/deals",
            active: true,
          },
          {
            eyebrow: "Live shopping",
            heading: "Watch, ask, buy in the stream",
            description: "Vendors go live every evening this week.",
            ctaText: "Watch live",
            ctaUrl: "/live",
            active: true,
          },
          {
            eyebrow: "Food in minutes",
            heading: "Jollof night, delivered",
            description: "Order from kitchens near you in Abuja.",
            ctaText: "Order food",
            ctaUrl: "/food",
            active: true,
          },
        ],
      },
      // Same section keys/order the web MARKETPLACE template ships with, so the
      // preview reproduces the storefront layout exactly.
      sections: [
        { key: "hero", enabled: true, order: 10 },
        { key: "nigeriaServices", enabled: true, order: 20 },
        { key: "announcements", enabled: true, order: 22 },
        { key: "foodVendors", enabled: true, order: 25 },
        { key: "popularCategories", enabled: true, order: 30 },
        { key: "discoverBestSellers", enabled: true, order: 35 },
        { key: "featuredProducts", enabled: true, order: 40 },
        { key: "productPickForYou", enabled: true, order: 44 },
        { key: "categoryShowcase", enabled: true, order: 45 },
        { key: "moreProducts", enabled: true, order: 46 },
        { key: "promotions", enabled: true, order: 50 },
        { key: "upcomingEvents", enabled: true, order: 65 },
        { key: "rfqRequest", enabled: true, order: 66 },
        { key: "professionalServices", enabled: true, order: 67 },
        { key: "topVendors", enabled: true, order: 1000 },
        { key: "trust", enabled: true, order: 1100 },
      ],
    },
  }),
);
route("GET", /^\/storefront\/feed$/, ({ res, query }) => {
  const { items, pagination } = paginate(state.products, query);
  ok(res, items, { pagination });
});
route("GET", /^\/storefront\/recently-viewed$/, ({ res }) => ok(res, state.products.slice(0, 6)));
route("GET", /^\/storefront\/recommendations\/personalized$/, ({ res, query }) => {
  const { items } = paginate(state.products.slice(2), query);
  ok(res, items);
});
route("GET", /^\/storefront\/products\/(\d+)\/recommendations$/, ({ res, params }) =>
  ok(res, state.products.filter((p) => p.id !== Number(params[0])).slice(0, 6)),
);
route("GET", /^\/storefront\/products\/(\d+)\/(frequently-bought|also-viewed)$/, ({ res }) => ok(res, state.products.slice(4, 9)));
route("POST", /^\/storefront\/products\/(\d+)\/view$/, ({ res }) => ok(res, { recorded: true }));
route("POST", /^\/storefront\/feedback$/, ({ res }) => ok(res, { recorded: true }));

route("GET", /^\/monetization\/banners$/, ({ res }) =>
  ok(res, [{ id: 1, title: "Black Friday live shows", image_url: "/preview-assets/covers/blog-2.jpg", link: "/live", placement: "STOREFRONT_TOP" }]),
);

/* ---- announcements, events, auctions, live, blog, food, faq ---- */
route("GET", /^\/announcements\/bar$/, ({ res }) =>
  ok(res, { id: 1, title: "Free delivery over ₦50,000", message: "Abuja and Lagos this week.", icon: "megaphone-outline", action_label: "Shop now", internal_url: "/products" }),
);
route("GET", /^\/announcements$/, ({ res }) => ok(res, state.announcements.map((a) => ({ ...a, created_at: a.created_at ?? new Date().toISOString() }))));
route("POST", /^\/announcements$/, async ({ req, res }) => {
  const input = await body(req);
  const row = { id: state.announcements.length + 10, title: input.title ?? "Announcement", message: input.message ?? "", status: "DRAFT", created_at: new Date().toISOString(), ...input };
  state.announcements = [row, ...state.announcements];
  created(res, row);
});
route("PATCH", /^\/announcements\/(\d+)\/status$/, async ({ req, res, params }) => {
  const input = await body(req);
  const row = state.announcements.find((a) => a.id === Number(params[0]));
  if (row) row.status = input.status ?? row.status;
  ok(res, row ?? {});
});
route("POST", /^\/announcements\/(\d+)\/dispatch$/, ({ res }) => ok(res, { dispatched: true }));

/* ---- home engagement: follows, RFQ and Nigeria services ---- */
route("POST", /^\/show-love\/vendors\/(\d+)\/follow$/, ({ res, params }) =>
  ok(res, { vendorId: Number(params[0]), following: true }),
);
route("DELETE", /^\/show-love\/vendors\/(\d+)\/follow$/, ({ res, params }) =>
  ok(res, { vendorId: Number(params[0]), following: false }),
);

route("POST", /^\/marketplace\/rfq$/, async ({ req, res }) => {
  const input = await body(req);
  const rfq = {
    rfqId: state.rfqSeq++,
    ...input,
    status: "OPEN",
    matchedVendors: fx.vendors.slice(0, 3).map((v) => v.id),
    quoteCount: 0,
    createdAt: new Date().toISOString(),
  };
  state.rfqs = [rfq, ...state.rfqs];
  created(res, rfq);
});
route("GET", /^\/marketplace\/rfq\/mine$/, ({ res }) => ok(res, state.rfqs));

route("GET", /^\/ng\/services$/, ({ res }) => ok(res, fx.nigerianServices));
route("POST", /^\/ng\/services\/quote$/, async ({ req, res }) => {
  const input = await body(req);
  const entry =
    fx.nigerianServices.find((service) => service.id === Number(input.catalogId)) ??
    fx.nigerianServices[0];
  const faceValue = Number(input.amount ?? entry.config.fixedAmount ?? 0);
  const markupPercent = Number(entry.price_markup ?? 0);
  const markupAmount = Math.round((faceValue * markupPercent) / 100);
  ok(res, {
    catalogId: entry.id,
    provider: entry.provider,
    label: entry.label,
    quote: {
      serviceType: entry.service_type,
      productCode: input.productCode ?? null,
      faceValue,
      markupPercent,
      markupAmount,
      chargeAmount: faceValue + markupAmount,
      currency: "NGN",
    },
  });
});
route("POST", /^\/ng\/services\/purchase$/, async ({ req, res }) => {
  const input = await body(req);
  const entry =
    fx.nigerianServices.find((service) => service.id === Number(input.catalogId)) ??
    fx.nigerianServices[0];
  const faceValue = Number(input.amount ?? entry.config.fixedAmount ?? 0);
  const orderId = state.orderSeq++;
  created(res, {
    orderId,
    status: "PENDING",
    quote: {
      serviceType: entry.service_type,
      productCode: input.productCode ?? null,
      faceValue,
      markupPercent: Number(entry.price_markup ?? 0),
      markupAmount: Math.round((faceValue * Number(entry.price_markup ?? 0)) / 100),
      chargeAmount: faceValue,
      currency: "NGN",
    },
  });
});

route("GET", /^\/events$/, ({ res }) => ok(res, fx.events));
route("GET", /^\/events\/(\d+)$/, ({ res, params }) => ok(res, fx.events.find((e) => e.id === Number(params[0])) ?? fx.events[0]));
route("POST", /^\/events\/(\d+)\/purchase$/, ({ res }) => created(res, { id: 1, status: "PAID", tickets: [{ id: 1, code: "WMPC-TKT-1001" }] }));
route("GET", /^\/events\/my\/tickets$/, ({ res }) => ok(res, [{ id: 1, event_id: 1, event: fx.events[0], quantity: 2, status: "VALID", code: "WMPC-TKT-1001" }]));

route("GET", /^\/auctions$/, ({ res }) => ok(res, fx.auctions));
route("GET", /^\/auctions\/(\d+)$/, ({ res, params }) => ok(res, fx.auctions.find((a) => a.id === Number(params[0])) ?? fx.auctions[0]));
route("GET", /^\/auctions\/(\d+)\/bids$/, ({ res }) => ok(res, [
  { id: 1, amount: 1_310_000, bidder: "Chi***", created_at: new Date(Date.now() - 600_000).toISOString() },
  { id: 2, amount: 1_280_000, bidder: "Ama***", created_at: new Date(Date.now() - 1_800_000).toISOString() },
]));
route("POST", /^\/auctions\/(\d+)\/bids$/, async ({ req, res }) => {
  const input = await body(req);
  ok(res, { id: 99, amount: input.amount ?? 1_320_000, created_at: new Date().toISOString() });
});
route("POST", /^\/auctions\/(\d+)\/watch$/, ({ res }) => ok(res, { watching: true }));
route("GET", /^\/auctions\/me\/bids$/, ({ res }) => ok(res, []));

route("GET", /^\/livestreams$/, ({ res }) => ok(res, fx.liveStreams));
route("GET", /^\/livestreams\/(\d+)$/, ({ res, params }) => ok(res, fx.liveStreams.find((s) => s.id === Number(params[0])) ?? fx.liveStreams[0]));
route("GET", /^\/livestreams\/(\d+)\/chat$/, ({ res }) => ok(res, { conversation: { id: 1, title: "Live chat", type: "STREAM" }, joined: false }));
route("POST", /^\/livestreams\/(\d+)\/chat\/join$/, ({ res }) => created(res, { conversation: { id: 1 }, joined: true }));
route("POST", /^\/livestreams\/(\d+)\/start$/, ({ res }) => ok(res, { status: "LIVE" }));
route("POST", /^\/livestreams\/(\d+)\/end$/, ({ res }) => ok(res, { status: "ENDED" }));
route("POST", /^\/livestreams$/, async ({ req, res }) => {
  const input = await body(req);
  created(res, { id: 99, title: input.title ?? "New live show", status: "SCHEDULED", viewer_count: 0 });
});
route("GET", /^\/livestreams\/vendor\/my$/, ({ res }) => ok(res, [fx.liveStreams[0]]));

route("GET", /^\/blog\/posts$/, ({ res }) => ok(res, fx.blogPosts));
route("GET", /^\/blog\/posts\/([^/]+)$/, ({ res, params }) => {
  const post = fx.blogPosts.find((p) => String(p.id) === params[0] || p.slug === params[0]) ?? fx.blogPosts[0];
  ok(res, post);
});
route("GET", /^\/blog\/categories$/, ({ res }) => ok(res, [{ id: 1, name: "Selling" }, { id: 2, name: "Operations" }, { id: 3, name: "Product" }]));
route("GET", /^\/cms\/faq$/, ({ res }) =>
  ok(res, [
    { id: 1, question: "How long does delivery take?", answer: "Same-city delivery is usually 1–2 business days; nationwide 2–5 days." },
    { id: 2, question: "Can I track my order?", answer: "Yes — every shipment has a tracking number in Orders." },
    { id: 3, question: "How do refunds work?", answer: "Request a refund from the order; admins approve eligible refunds to your wallet." },
    { id: 4, question: "Which payment methods are supported?", answer: "Wallet, Paystack, Flutterwave, Stripe and WMPC gift cards." },
  ]),
);

route("GET", /^\/food\/vendors$/, ({ res }) => ok(res, fx.foodVendors));
route("GET", /^\/food\/vendors\/(\d+)\/menu$/, ({ res, params }) => ok(res, fx.foodMenus[params[0]] ?? []));
route("GET", /^\/food\/vendors\/(\d+)\/profile$/, ({ res, params }) => {
  const vendor = fx.foodVendors.find((v) => v.id === Number(params[0])) ?? fx.foodVendors[0];
  ok(res, { ...vendor, is_verified: true });
});
route("POST", /^\/food\/vendors\/(\d+)\/requests$/, ({ res }) => created(res, { id: 1, status: "SENT" }));
route("GET", /^\/food\/kitchen$/, ({ res }) => ok(res, fx.kitchenQueue));
route("GET", /^\/food\/menus$/, ({ res }) => ok(res, fx.foodMenus[12]));

/* ---- orders, wallet, payments ---- */
route("GET", /^\/orders$/, ({ req, res, query, pathname }) => {
  const user = userFrom(req);
  const status = String(query.get("status") ?? "").toUpperCase();
  const staff = user.roleName === "VENDOR" || user.roleName === "ADMIN" || user.roleName === "SUPER_ADMIN";
  let list = staff && pathname.startsWith("/vendor") ? fx.vendorOrders : state.orders;
  if (staff && (user.roleName === "VENDOR" || user.roleName === "ADMIN" || user.roleName === "SUPER_ADMIN")) list = fx.vendorOrders;
  if (status) list = list.filter((o) => o.status === status);
  const { items, pagination } = paginate(list, query);
  ok(res, items, { pagination });
});
route("GET", /^\/orders\/(\d+)$/, ({ res, params }) => {
  const order = [...state.orders, ...fx.vendorOrders].find((o) => o.id === Number(params[0])) ?? state.orders[0];
  ok(res, order);
});
route("POST", /^\/orders$/, async ({ req, res }) => {
  const input = await body(req);
  const seq = state.orderSeq++;
  const items = (input.items ?? []).map((item, index) => ({
    id: index + 1,
    product_id: item.productId,
    product_name: item.productName,
    quantity: item.quantity,
    unit_price: item.unitPrice,
    total_price: Number(item.unitPrice) * Number(item.quantity),
    options: item.options ?? null,
    product: { id: item.productId, images: findProduct(item.productId)?.images ?? { images: [] } },
  }));
  const total = items.reduce((sum, i) => sum + Number(i.total_price), 0);
  const order = {
    id: seq,
    order_number: `WMPC-${seq}`,
    status: input.paymentMethod === "WALLET" || input.paymentMethod === "GIFT_CARD" ? "PAID" : "PENDING",
    payment_status: input.paymentMethod === "WALLET" ? "PAID" : "PENDING",
    payment_method: input.paymentMethod ?? "WALLET",
    subtotal: total,
    discount_amount: input.couponCode ? Math.round(total * 0.1) : 0,
    shipping_fee: 0,
    total_amount: total - (input.couponCode ? Math.round(total * 0.1) : 0),
    currency: input.currency ?? "NGN",
    shipping_address: input.shippingAddress ?? null,
    created_at: new Date().toISOString(),
    vendor: fx.vendors.find((v) => v.id === input.vendorId) ?? fx.vendors[0],
    customer: { first_name: "Chidi", last_name: "Okonkwo", email: fx.previewCustomer.email },
    items,
    items_count: items.reduce((n, i) => n + i.quantity, 0),
  };
  state.orders = [order, ...state.orders];
  if (order.payment_method === "WALLET" && state.wallet.balance >= order.total_amount) {
    state.wallet = { ...state.wallet, balance: state.wallet.balance - order.total_amount, available_balance: state.wallet.balance - order.total_amount };
  }
  created(res, order);
});
route("PUT", /^\/orders\/(\d+)\/status$/, async ({ req, res, params }) => {
  const input = await body(req);
  const order = [...state.orders, ...fx.vendorOrders].find((o) => o.id === Number(params[0]));
  if (order) order.status = String(input.status ?? order.status).toUpperCase();
  ok(res, order ?? {});
});
route("GET", /^\/shipments\/order\/(\d+)$/, ({ res, params }) => {
  const shipment = fx.shipments.find((s) => s.order_id === Number(params[0]));
  if (!shipment) return fail(res, 404, "SHIPMENT_NOT_FOUND", "No shipment for this order yet");
  ok(res, shipment);
});
route("GET", /^\/shipments\/track\/([^/]+)$/, ({ res, params }) => {
  const shipment = fx.shipments.find((s) => s.tracking_number === params[0]) ?? fx.shipments[0];
  ok(res, shipment);
});
route("GET", /^\/shipments\/driver\/jobs$/, ({ res, query }) => {
  const status = String(query.get("status") ?? "").toUpperCase();
  const jobs = status ? fx.shipments.filter((s) => s.status === status) : fx.shipments;
  ok(res, jobs);
});
route("GET", /^\/shipments\/(\d+)$/, ({ res, params }) => ok(res, fx.shipments.find((s) => s.id === Number(params[0])) ?? fx.shipments[0]));
route("PUT", /^\/shipments\/(\d+)\/status$/, async ({ req, res, params }) => {
  const input = await body(req);
  const shipment = fx.shipments.find((s) => s.id === Number(params[0]));
  if (shipment) shipment.status = String(input.status ?? shipment.status).toUpperCase();
  ok(res, shipment ?? {});
});
route("POST", /^\/shipments\/(\d+)\/proof$/, ({ res }) => ok(res, { proof_of_delivery_url: "/preview-assets/products/phone.jpg" }));

route("GET", /^\/wallet$/, ({ res }) => ok(res, state.wallet));
route("GET", /^\/wallet\/transactions$/, ({ res, query }) => {
  const { items, pagination } = paginate(state.walletTransactions, query);
  ok(res, items, { pagination });
});
route("POST", /^\/wallet\/withdraw$/, async ({ req, res }) => {
  const input = await body(req);
  const amount = Number(input.amount ?? 0);
  if (amount > state.wallet.balance) return fail(res, 400, "INSUFFICIENT_FUNDS", "Amount exceeds available balance");
  state.wallet = { ...state.wallet, balance: state.wallet.balance - amount, available_balance: state.wallet.balance - amount };
  state.walletTransactions = [
    { id: state.walletTransactions.length + 1, type: "DEBIT", amount, balance_after: state.wallet.balance, description: `Withdrawal · ${input.destination ?? "bank"}`, status: "PENDING", created_at: new Date().toISOString() },
    ...state.walletTransactions,
  ];
  created(res, { id: 1, status: "PENDING", reference: `WDR-${Date.now()}` });
});
route("POST", /^\/wallet\/fund$/, ({ res }) => ok(res, state.wallet));
route("POST", /^\/payments\/initialize$/, async ({ req, res }) => {
  const input = await body(req);
  created(res, { reference: `PSK-${Date.now()}`, amount: input.amount ?? 0, gateway: input.gateway ?? "PAYSTACK" });
});
route("GET", /^\/payments\/verify$/, ({ res }) => ok(res, { status: "SUCCESS", paymentStatus: "PAID" }));
route("GET", /^\/payments\/transactions$/, ({ res }) => ok(res, state.walletTransactions));

route("GET", /^\/coupons\/validate$/, ({ res }) => ok(res, { ok: false, reason: "Use POST" }));
route("POST", /^\/coupons\/validate$/, async ({ req, res }) => {
  const input = await body(req);
  const code = String(input.code ?? "").toUpperCase();
  const coupon = state.coupons.find((c) => c.code === code && c.is_active !== false);
  if (!coupon) return ok(res, { ok: false, reason: "That code is not valid" });
  const subtotal = Number(input.subtotal ?? 0);
  const discount = coupon.type === "PERCENTAGE" ? Math.round((subtotal * Number(coupon.value)) / 100) : Number(coupon.value);
  ok(res, { ok: true, discountAmount: discount, code });
});
route("GET", /^\/coupons$/, ({ res }) => ok(res, state.coupons));
route("POST", /^\/coupons$/, async ({ req, res }) => {
  const input = await body(req);
  const row = { id: state.coupons.length + 10, used_count: 0, is_active: true, ...input, code: String(input.code ?? "NEWCODE").toUpperCase() };
  state.coupons = [row, ...state.coupons];
  created(res, row);
});
route("GET", /^\/flash-sales$/, ({ res }) => ok(res, state.flashSales));
route("POST", /^\/flash-sales$/, async ({ req, res }) => {
  const input = await body(req);
  const row = { id: state.flashSales.length + 10, sale_price: input.salePrice ?? input.price ?? 0, product_id: input.productId, starts_at: input.startsAt, ends_at: input.endsAt, status: "ACTIVE" };
  state.flashSales = [row, ...state.flashSales];
  created(res, row);
});
route("DELETE", /^\/flash-sales\/(\d+)$/, ({ res }) => ok(res, { stopped: true }));

route("GET", /^\/wishlist$/, ({ req, res }) => ok(res, state.wishlist));
route("POST", /^\/wishlist$/, async ({ req, res }) => {
  const input = await body(req);
  const product = findProduct(input.productId);
  if (product && !state.wishlist.some((w) => w.product_id === product.id)) {
    state.wishlist = [{ id: state.wishlist.length + 10, product_id: product.id, product, created_at: new Date().toISOString() }, ...state.wishlist];
  }
  created(res, { saved: true });
});
route("DELETE", /^\/wishlist\/(\d+)$/, ({ req, res, params }) => {
  state.wishlist = state.wishlist.filter((w) => w.id !== Number(params[0]) && w.product_id !== Number(params[0]));
  ok(res, { removed: true });
});
route("GET", /^\/wishlist\/price-drops$/, ({ res }) => ok(res, state.wishlist.filter((w) => w.price_drop)));

route("GET", /^\/notifications$/, ({ res, query }) => {
  const { items, pagination } = paginate(state.notifications, query);
  ok(res, { items, pagination, unread: state.notifications.filter((n) => !n.is_read).length });
});
route("POST", /^\/notifications\/(\d+)\/read$/, ({ res, params }) => {
  state.notifications = state.notifications.map((n) => (n.id === Number(params[0]) ? { ...n, is_read: true } : n));
  ok(res, { read: true });
});
route("POST", /^\/notifications\/read-all$/, ({ res }) => {
  state.notifications = state.notifications.map((n) => ({ ...n, is_read: true }));
  ok(res, { read: true });
});
route("POST", /^\/notifications\/(\d+)\/archive$/, ({ res }) => ok(res, { archived: true }));
route("GET", /^\/notifications\/preferences$/, ({ res }) => ok(res, { order_updates: true, promotions: false, wallet: true }));

route("GET", /^\/refunds$/, ({ res }) => ok(res, state.refunds));
route("POST", /^\/refunds$/, async ({ req, res }) => {
  const input = await body(req);
  const row = { id: state.refunds.length + 10, order_id: Number(input.orderId), amount: 0, status: "PENDING", reason: input.reason ?? "", created_at: new Date().toISOString(), order: { order_number: "WMPC-88214" } };
  state.refunds = [row, ...state.refunds];
  created(res, row);
});

route("GET", /^\/reviews\/product\/(\d+)$/, ({ res, params }) => ok(res, fx.reviews.filter((r) => r.product_id === Number(params[0]))));
route("POST", /^\/reviews$/, async ({ req, res }) => {
  const input = await body(req);
  created(res, { id: state.reviewId++, product_id: Number(input.productId), rating: Number(input.rating ?? 5), comment: input.comment ?? "", created_at: new Date().toISOString() });
});

route("GET", /^\/chat\/conversations$/, ({ res }) => ok(res, fx.conversations));
route("GET", /^\/chat\/conversations\/(\d+)\/messages$/, ({ res, params }) => ok(res, { items: fx.messages[params[0]] ?? [], meta: { page: 1, limit: 50, total: (fx.messages[params[0]] ?? []).length, totalPages: 1 } }));
route("POST", /^\/chat\/conversations\/(\d+)\/messages$/, async ({ req, res, params }) => {
  const input = await body(req);
  const list = fx.messages[params[0]] ?? (fx.messages[params[0]] = []);
  const message = { id: list.length + 100, conversation_id: Number(params[0]), sender_id: 100, content: input.body ?? input.content ?? "", created_at: new Date().toISOString(), sender: { first_name: "Chidi", last_name: "O." } };
  list.push(message);
  created(res, { ...message, body: message.content });
});
route("POST", /^\/chat\/conversations\/(\d+)\/read$/, ({ res }) => ok(res, { read: true }));
route("POST", /^\/chat\/conversations\/direct$/, ({ res }) => created(res, fx.conversations[0]));
route("POST", /^\/chat\/conversations\/support$/, ({ res }) => created(res, fx.conversations[1]));

route("GET", /^\/crm\/support-tickets\/mine$/, ({ res }) => ok(res, fx.supportTickets));
route("POST", /^\/crm\/support-tickets$/, async ({ req, res }) => {
  const input = await body(req);
  created(res, { id: 99, subject: input.subject ?? "New ticket", description: input.description ?? "", status: "OPEN", created_at: new Date().toISOString() });
});
route("GET", /^\/crm\/support-tickets\/queue$/, ({ res }) => ok(res, state.tickets));
route("PATCH", /^\/crm\/support-tickets\/(\d+)$/, async ({ req, res, params }) => {
  const input = await body(req);
  const ticket = state.tickets.find((t) => t.id === Number(params[0]));
  if (ticket) Object.assign(ticket, input);
  ok(res, ticket ?? {});
});
route("POST", /^\/crm\/support-tickets\/(\d+)\/escalate$/, ({ res }) => ok(res, { escalated: true }));

/* ---- account extras ---- */
route("GET", /^\/subscriptions\/plans$/, ({ res }) => ok(res, fx.plans));
route("GET", /^\/subscriptions\/me$/, ({ res }) => ok(res, fx.mySubscription));
route("POST", /^\/subscriptions\/(subscribe|cancel|pause|resume|change-plan)$/, ({ res }) => ok(res, { ...fx.mySubscription, status: "ACTIVE" }));
route("GET", /^\/subscriptions\/me\/invoices$/, ({ res }) => ok(res, [
  { id: 1, amount: 2_500, status: "PAID", created_at: new Date(Date.now() - 864e5 * 12).toISOString(), reference: "SUB-1001" },
  { id: 2, amount: 2_500, status: "PAID", created_at: new Date(Date.now() - 864e5 * 42).toISOString(), reference: "SUB-0981" },
]));

route("GET", /^\/creator\/library$/, ({ res }) => ok(res, fx.library));
route("GET", /^\/creator\/library\/(\d+)\/download$/, ({ res }) => ok(res, { url: "/preview-assets/products/book.jpg" }));
route("GET", /^\/appointments\/my\/upcoming$/, ({ res }) => ok(res, fx.appointments));
route("POST", /^\/appointments\/(\d+)\/cancel$/, ({ res }) => ok(res, { status: "CANCELLED" }));
route("POST", /^\/appointments\/(\d+)\/reschedule$/, async ({ req, res }) => {
  const input = await body(req);
  ok(res, { status: "CONFIRMED", scheduled_at: input.scheduledAt ?? new Date().toISOString() });
});

route("GET", /^\/affiliate\/programs$/, ({ res }) => ok(res, fx.affiliatePrograms));
route("GET", /^\/affiliate\/my-links$/, ({ res }) => ok(res, fx.affiliateLinks));
route("GET", /^\/gift-cards\/mine$/, ({ res }) => ok(res, fx.giftCards));
route("GET", /^\/gift-cards\/cards\/(\d+)\/info$/, ({ res, params }) => ok(res, fx.giftCards.find((g) => g.id === Number(params[0])) ?? fx.giftCards[0]));
route("GET", /^\/gift-cards\/cards\/(\d+)\/transactions$/, ({ res }) => ok(res, [
  { id: 1, type: "CREDIT", amount: 50_000, created_at: new Date(Date.now() - 864e5 * 20).toISOString() },
  { id: 2, type: "DEBIT", amount: 5_000, created_at: new Date(Date.now() - 864e5 * 3).toISOString() },
]));
route("POST", /^\/gift-cards\/cards\/(\d+)\/redeem-to-wallet$/, ({ res }) => ok(res, { redeemed: true, amount: 50_000 }));

/* ---- vendor ---- */
route("GET", /^\/analytics\/vendor\/dashboard$/, ({ res }) => ok(res, fx.vendorDashboard));
route("GET", /^\/analytics\/vendor\/products\/(\d+)$/, ({ res }) => ok(res, { views: 1_240, units: 42, revenue: 4_200_000 }));
route("GET", /^\/commissions\/vendor\/summary$/, ({ res }) => ok(res, fx.commissionSummary));
route("GET", /^\/vendor-settlements\/dashboard$/, ({ res }) => ok(res, fx.settlements));
route("GET", /^\/vendor-settlements\/accounts$/, ({ res }) => ok(res, fx.settlements.accounts));
route("POST", /^\/vendor-settlements\/accounts$/, async ({ req, res }) => {
  const input = await body(req);
  const account = { id: 2, bank_name: input.bankName, account_name: input.accountName, account_number: input.accountNumber, currency: input.currency ?? "NGN", status: "PENDING" };
  fx.settlements.accounts.push(account);
  created(res, account);
});
route("GET", /^\/vendor-settlements\/settlements$/, ({ res }) => ok(res, fx.settlements.settlements));
route("GET", /^\/vendor-settlements\/(batches|transfers|audit|rules|funds-checks)$/, ({ res }) => ok(res, []));
route("GET", /^\/store\/settings$/, ({ res }) => ok(res, fx.storeSettings));
route("PUT", /^\/store\/settings$/, async ({ req, res }) => {
  const input = await body(req);
  const row = fx.storeSettings.find((s) => s.category === input.category);
  if (row) row.value = input.value;
  else fx.storeSettings.push({ id: fx.storeSettings.length + 1, category: input.category, value: input.value });
  ok(res, row ?? { category: input.category, value: input.value });
});
route("GET", /^\/store\/settings\/([^/]+)$/, ({ res, params }) => ok(res, fx.storeSettings.find((s) => s.category === params[0]) ?? {}));
route("PUT", /^\/store\/settings\/([^/]+)$/, ({ res, params }) => ok(res, { category: params[0], value: "" }));
route("GET", /^\/creator\/onboarding$/, ({ res }) => ok(res, fx.onboarding));
route("PUT", /^\/creator\/onboarding\/payment$/, ({ res }) => ok(res, { ...fx.onboarding, paymentConfigured: true }));
route("POST", /^\/creator\/onboarding\/complete$/, ({ res }) => ok(res, { ...fx.onboarding, completed: true }));
route("PUT", /^\/food\/kitchen\/(\d+)\/advance$/, ({ res }) => ok(res, { status: "READY" }));
route("GET", /^\/shipments\/vendor\/all$/, ({ res }) => ok(res, fx.shipments));

/* ---- admin ---- */
route("GET", /^\/admin\/stats$/, ({ res }) => ok(res, fx.adminStats));
route("GET", /^\/analytics\/admin\/stats$/, ({ res }) => ok(res, fx.adminStats));
route("GET", /^\/admin\/operations-overview$/, ({ res }) => ok(res, fx.operationsOverview));
route("GET", /^\/admin\/financial-overview$/, ({ res }) =>
  ok(res, {
    grossVolume: 128_600_000,
    escrowHeld: 9_240_000,
    escrowReleased: 74_120_000,
    refunds: 1_180_000,
    commissionsAccrued: 6_430_000,
    commissionsPaid: 4_590_000,
    netRevenue: 6_430_000,
    orderCount: 42_180,
    paidOrderCount: 39_402,
    averageOrderValue: 3_264.05,
    refundRate: 0.0092,
  }),
);
route("GET", /^\/admin\/reports\/revenue$/, ({ res }) => ok(res, fx.revenueReport));
route("GET", /^\/admin\/reports\/payouts$/, ({ res }) => ok(res, fx.payoutReport));
route("GET", /^\/admin\/reports\/tax$/, ({ res }) => ok(res, fx.taxReport));
route("GET", /^\/admin\/audit-log$/, ({ res }) => ok(res, fx.auditLog));
route("GET", /^\/admin\/system-health$/, ({ res }) => ok(res, { status: "OK", uptime: fx.operationsOverview.uptime_percent }));
route("GET", /^\/admin\/queue-status$/, ({ res }) => ok(res, fx.operationsOverview.queues));
route("GET", /^\/users$/, ({ res, query }) => {
  const role = String(query.get("roleName") ?? "").toUpperCase();
  const search = String(query.get("search") ?? "").toLowerCase();
  let list = fx.adminUsers;
  if (role) list = list.filter((u) => u.roleName === role);
  if (search) list = list.filter((u) => `${u.first_name} ${u.last_name} ${u.email}`.toLowerCase().includes(search));
  const { items, pagination } = paginate(list, query);
  ok(res, { users: items, pagination });
});
route("GET", /^\/users\/(\d+)$/, ({ res, params }) => ok(res, fx.adminUsers.find((u) => u.id === Number(params[0])) ?? fx.adminUsers[0]));
route("PUT", /^\/users\/(\d+)\/status$/, async ({ req, res, params }) => {
  const input = await body(req);
  const user = fx.adminUsers.find((u) => u.id === Number(params[0]));
  if (user) { user.account_status = input.accountStatus ?? input.status ?? user.account_status; user.accountStatus = user.account_status; }
  ok(res, user ?? {});
});
route("PUT", /^\/users\/(\d+)\/role$/, async ({ req, res, params }) => {
  const input = await body(req);
  const user = fx.adminUsers.find((u) => u.id === Number(params[0]));
  if (user) { user.roleName = input.roleName ?? user.roleName; user.role = { name: user.roleName }; }
  ok(res, user ?? {});
});
route("PUT", /^\/refunds\/(\d+)\/(approve|reject)$/, ({ res, params }) => {
  const refund = state.refunds.find((r) => r.id === Number(params[0]));
  if (refund) refund.status = params[1] === "approve" ? "APPROVED" : "REJECTED";
  ok(res, refund ?? {});
});
route("GET", /^\/feature-flags$/, ({ res }) =>
  ok(
    res,
    state.flags.filter((flag) => flag.status === "ENABLED" || flag.status === "BETA").map((flag) => ({
      key: flag.key,
      status: flag.status,
      rollout_percentage: flag.rollout_percentage ?? 100,
    })),
  ),
);
route("GET", /^\/feature-flags\/admin$/, ({ res }) => ok(res, state.flags));
route("POST", /^\/feature-flags\/admin$/, async ({ req, res }) => {
  const input = await body(req);
  const flag = { id: state.flags.length + 10, status: "DISABLED", rollout_percentage: 0, is_enabled: false, default_status: "OFF", ...input };
  state.flags = [flag, ...state.flags];
  created(res, flag);
});
route("PUT", /^\/feature-flags\/admin\/([^/]+)$/, async ({ req, res, params }) => {
  const input = await body(req);
  const flag = state.flags.find((f) => f.key === params[0]);
  if (flag) Object.assign(flag, input, { is_enabled: input.status ? input.status === "ENABLED" : flag.is_enabled });
  ok(res, flag ?? {});
});
route("DELETE", /^\/feature-flags\/admin\/([^/]+)$/, ({ res, params }) => {
  state.flags = state.flags.filter((f) => f.key !== params[0]);
  ok(res, { deleted: true });
});
route("GET", /^\/super-admin\/configuration$/, ({ res }) => ok(res, fx.configuration));
route("PUT", /^\/super-admin\/configuration\/settings\/([^/]+)$/, async ({ req, res, params }) => {
  const input = await body(req);
  const setting = fx.configuration.settings.find((s) => s.key === decodeURIComponent(params[0]));
  if (setting) setting.value = input.value;
  ok(res, setting ?? {});
});

/* ----------------------------- static + proxy ----------------------------- */

const MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
};

function serveAsset(req, res, pathname) {
  const relative = pathname.replace(/^\/preview-assets\/?/, "");
  const filePath = path.join(__dirname, "public", relative);
  if (!filePath.startsWith(path.join(__dirname, "public"))) return fail(res, 403, "FORBIDDEN", "Forbidden");
  fs.readFile(filePath, (error, data) => {
    if (error) return fail(res, 404, "NOT_FOUND", "Not found");
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(filePath).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=3600",
      "Content-Length": data.length,
    });
    res.end(data);
  });
}

const BANNER = `
<style>
  #wmpc-preview-badge{position:fixed;z-index:2147483647;left:12px;top:10px;max-width:min(92vw,420px);
    font:600 12px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Arial,sans-serif;
    background:rgba(20,24,28,.92);color:#fff;border-radius:10px;padding:8px 34px 8px 12px;
    box-shadow:0 8px 24px rgba(0,0,0,.28);backdrop-filter:blur(6px)}
  #wmpc-preview-badge b{color:#f0a45c}
  #wmpc-preview-badge small{display:block;font-weight:500;color:#cfd6dd;margin-top:3px;font-size:11px}
  #wmpc-preview-badge button{position:absolute;right:6px;top:5px;background:none;border:0;color:#cfd6dd;
    font-size:15px;cursor:pointer;padding:2px 5px;line-height:1}
  #wmpc-preview-badge.hidden{display:none}
</style>
<div id="wmpc-preview-badge">
  <button aria-label="Hide preview notice" onclick="document.getElementById('wmpc-preview-badge').classList.add('hidden')">×</button>
  <b>Design preview · sample data</b>
  <small>API is a local fixture server. Staff portals (vendor, delivery, admin, super admin) are not available here — use the real backend.</small>
</div>`;

const proxy = (req, res, pathname) => {
  const upstream = http.request(
    { host: METRO.host, port: METRO.port, path: pathname, method: req.method, headers: { ...req.headers, host: `${METRO.host}:${METRO.port}` } },
    (upstreamRes) => {
      const type = String(upstreamRes.headers["content-type"] ?? "");
      const isHtml = type.includes("text/html");
      if (!isHtml) {
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
        upstreamRes.pipe(res);
        return;
      }
      const chunks = [];
      upstreamRes.on("data", (chunk) => chunks.push(chunk));
      upstreamRes.on("end", () => {
        let html = Buffer.concat(chunks).toString("utf8");
        html = html.includes("</body>") ? html.replace("</body>", `${BANNER}</body>`) : html + BANNER;
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(html);
      });
    },
  );
  upstream.on("error", () => {
    res.writeHead(502, { "Content-Type": "text/html; charset=utf-8" });
    res.end(
      `<body style="font:15px system-ui;padding:40px;background:#f5f5f5;color:#242424">
         <h1 style="color:#e67817">WMPC preview</h1>
         <p>The Expo web dev server is not running on port ${METRO.port}.</p>
         <pre style="background:#fff;padding:12px;border:1px solid #e5e5e5;border-radius:8px">cd mobile
EXPO_OFFLINE=1 EXPO_PUBLIC_API_URL=/api/v1 npx expo start --web --port ${METRO.port}</pre>
       </body>`,
    );
  });
  req.pipe(upstream);
};

function proxyToApi(req, res) {
  const target = new URL(req.url ?? "/", API_ORIGIN);
  const upstream = http.request(
    {
      host: target.hostname,
      port: target.port,
      path: `${target.pathname}${target.search}`,
      method: req.method,
      headers: { ...req.headers, host: target.host },
    },
    (upResponse) => {
      res.writeHead(upResponse.statusCode ?? 502, upResponse.headers);
      upResponse.pipe(res);
    },
  );
  upstream.on("error", (error) => {
    console.warn("[preview] API upstream failed", error.message);
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
    }
    res.end(JSON.stringify({
      success: false,
      error: { code: "UPSTREAM_UNAVAILABLE", message: "The WMPC API is not reachable from the preview" },
    }));
  });
  req.pipe(upstream);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", banner(req));
  const pathname = decodeURIComponent(url.pathname);

  if (REAL_API && (pathname === "/health" || pathname.startsWith("/api/v1") || pathname.startsWith("/socket.io"))) {
    return proxyToApi(req, res);
  }

  if (pathname.startsWith("/preview-assets/")) return serveAsset(req, res, pathname);

  if (pathname === "/api/v1/health" || pathname === "/health") {
    return ok(res, { status: "ok", mode: "preview", fixtures: true });
  }

  if (pathname.startsWith("/api/v1/")) {
    const apiPath = pathname.slice("/api/v1".length) || "/";
    const method = (req.method ?? "GET").toUpperCase();
    for (const entry of routes) {
      if (entry.method !== method) continue;
      const match = entry.pattern.exec(apiPath);
      if (!match) continue;
      if (isProtected(method, apiPath) && !userFrom(req)) {
        return fail(res, 401, "UNAUTHORIZED", "Sign in to continue");
      }
      try {
        return await entry.handler({ req, res, params: match.slice(1), query: url.searchParams, pathname: apiPath });
      } catch (error) {
        console.error("[preview] handler failed", method, apiPath, error);
        return fail(res, 500, "PREVIEW_ERROR", "Preview handler failed");
      }
    }
    console.warn("[preview] no fixture for", method, apiPath);
    return fail(res, 404, "NOT_FOUND", `No preview fixture for ${method} ${apiPath}`);
  }

  return proxy(req, res, `${pathname}${url.search}`);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `[preview] WMPC mobile preview → http://0.0.0.0:${PORT} (Metro :${METRO.port}; API ${
      REAL_API ? `real @ ${API_ORIGIN}` : "fixtures"
    })`,
  );
});
