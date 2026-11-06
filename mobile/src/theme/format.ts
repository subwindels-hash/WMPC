/**
 * Money / date formatting shared by every WMPC surface.
 *
 * Mirrors `frontend/src/lib/constants.ts#formatNaira`: prices are authored in
 * NGN and a display currency preference converts them for readability only —
 * the server always charges the authoritative NGN amount.
 */

export interface DisplayCurrency {
  code: string;
  symbol: string;
  name: string;
  /** Conversion from NGN. 1 = no conversion. */
  rateFromNgn: number;
}

export const DISPLAY_CURRENCIES: DisplayCurrency[] = [
  { code: "NGN", symbol: "₦", name: "Nigerian Naira", rateFromNgn: 1 },
  { code: "USD", symbol: "$", name: "US Dollar", rateFromNgn: 1 / 1550 },
  { code: "GBP", symbol: "£", name: "British Pound", rateFromNgn: 1 / 1980 },
  { code: "EUR", symbol: "€", name: "Euro", rateFromNgn: 1 / 1700 },
  { code: "CAD", symbol: "CA$", name: "Canadian Dollar", rateFromNgn: 1 / 1120 },
  { code: "AUD", symbol: "A$", name: "Australian Dollar", rateFromNgn: 1 / 1010 },
  { code: "CHF", symbol: "CHF", name: "Swiss Franc", rateFromNgn: 1 / 1760 },
  { code: "GHS", symbol: "GH₵", name: "Ghanaian Cedi", rateFromNgn: 1 / 108 },
  { code: "KES", symbol: "KSh", name: "Kenyan Shilling", rateFromNgn: 1 / 12 },
  { code: "ZAR", symbol: "R", name: "South African Rand", rateFromNgn: 1 / 82 },
  { code: "EGP", symbol: "E£", name: "Egyptian Pound", rateFromNgn: 1 / 32 },
  { code: "XOF", symbol: "CFA", name: "West African CFA Franc", rateFromNgn: 1 / 2.6 },
  { code: "XAF", symbol: "FCFA", name: "Central African CFA Franc", rateFromNgn: 1 / 2.6 },
  { code: "MAD", symbol: "د.م.", name: "Moroccan Dirham", rateFromNgn: 1 / 156 },
  { code: "TZS", symbol: "TSh", name: "Tanzanian Shilling", rateFromNgn: 1 / 0.6 },
  { code: "UGX", symbol: "USh", name: "Ugandan Shilling", rateFromNgn: 1 / 0.42 },
  { code: "RWF", symbol: "FRw", name: "Rwandan Franc", rateFromNgn: 1 / 1.15 },
  { code: "ETB", symbol: "Br", name: "Ethiopian Birr", rateFromNgn: 1 / 13 },
  { code: "AED", symbol: "د.إ", name: "UAE Dirham", rateFromNgn: 1 / 422 },
  { code: "SAR", symbol: "﷼", name: "Saudi Riyal", rateFromNgn: 1 / 413 },
  { code: "CNY", symbol: "¥", name: "Chinese Yuan", rateFromNgn: 1 / 215 },
  { code: "JPY", symbol: "¥", name: "Japanese Yen", rateFromNgn: 1 / 10.3 },
  { code: "INR", symbol: "₹", name: "Indian Rupee", rateFromNgn: 1 / 18.5 },
  { code: "BRL", symbol: "R$", name: "Brazilian Real", rateFromNgn: 1 / 275 },
  { code: "TRY", symbol: "₺", name: "Turkish Lira", rateFromNgn: 1 / 45 },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar", rateFromNgn: 1 / 1150 },
];

/** Currencies the region/timezone detector may return that we don't yet
 *  ship as display options — they collapse to the closest listed option. */
const CURRENCY_FALLBACK: Record<string, string> = {
  PKR: "INR", BDT: "INR", MYR: "SGD", IDR: "SGD", PHP: "SGD", THB: "SGD",
  VND: "SGD", KRW: "JPY", MXN: "USD", ARS: "BRL", COP: "BRL", CLP: "BRL",
  PEN: "BRL", NZD: "AUD", SEK: "EUR", NOK: "EUR", DKK: "EUR", PLN: "EUR",
  RUB: "EUR", UAH: "EUR",
};

export const DEFAULT_CURRENCY = DISPLAY_CURRENCIES[0];

export function findCurrency(code?: string | null): DisplayCurrency {
  if (code) {
    const direct = DISPLAY_CURRENCIES.find((c) => c.code === code);
    if (direct) return direct;
    const fallback = CURRENCY_FALLBACK[code];
    if (fallback) {
      const indirect = DISPLAY_CURRENCIES.find((c) => c.code === fallback);
      if (indirect) return indirect;
    }
  }
  return DEFAULT_CURRENCY;
}

/** Formats an NGN amount, optionally in the user's chosen display currency. */
export function formatMoney(
  amount: number | string | null | undefined,
  displayCurrency?: string,
): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return "Price unavailable";
  const currency =
    displayCurrency && displayCurrency !== "NGN"
      ? findCurrency(displayCurrency)
      : DEFAULT_CURRENCY;
  const converted = value * currency.rateFromNgn;
  const maximumFractionDigits =
    currency.code === "NGN" || converted >= 100
      ? currency.code === "NGN"
        ? 2
        : 0
      : 2;
  return `${currency.symbol}${converted.toLocaleString(undefined, { maximumFractionDigits })}`;
}

/** Backwards-compatible alias used by older screens/tests. */
export function formatNaira(amount: number, currency?: string): string {
  return formatMoney(
    amount,
    currency && currency !== "NGN" ? currency : undefined,
  );
}

export function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function formatDay(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso).getTime();
  if (Number.isNaN(date)) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - date) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDay(iso);
}

export function humanise(value?: string | null): string {
  if (!value) return "";
  return value
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function initials(
  first?: string | null,
  last?: string | null,
  fallback = "?",
): string {
  const a = (first ?? "").trim();
  const b = (last ?? "").trim();
  const combined = `${a[0] ?? ""}${b[0] ?? ""}`.toUpperCase();
  return combined || fallback;
}

/** Product image resolver — tolerates both `images:{images:[]}` and `images:[]`. */
export function productImage(
  product?: {
    images?: { images?: string[] } | string[] | null;
  } | null,
): string | undefined {
  if (!product?.images) return undefined;
  if (Array.isArray(product.images)) return product.images[0];
  return product.images.images?.[0];
}

export function truncate(
  value: string | null | undefined,
  length = 120,
): string {
  if (!value) return "";
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

/**
 * Render an address that may arrive as a plain string OR as the structured
 * shipping-address object ({ fullName, phone, address, city, state,
 * country }) the API stores on orders and copies onto shipments. Rendering
 * the object raw crashes React ("Objects are not valid as a React child").
 * Mirrors the web dashboard's formatAddress so both clients show the same
 * one-line address.
 */
export function formatAddress(value: unknown, fallback = "—"): string {
  if (!value) return fallback;
  if (typeof value === "string") return value.trim() ? value : fallback;
  if (typeof value === "object") {
    const parts = Object.values(value as Record<string, unknown>).filter(
      (v): v is string => typeof v === "string" && v.trim().length > 0,
    );
    return parts.length ? parts.join(", ") : fallback;
  }
  return String(value);
}
