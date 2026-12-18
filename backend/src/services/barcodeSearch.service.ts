/**
 * Unified search — mode 4: barcode & QR product lookup.
 *
 * Two layers, deliberately separated:
 *
 *  1. PURE helpers (no I/O, fully unit-tested): GS1 checksum validation,
 *     UPC-E → UPC-A expansion, symbology detection and the QR payload policy.
 *  2. Catalogue resolution: a scan is matched against REAL rows only —
 *     `product_barcodes.code`, then the already-unique
 *     `product_variations.sku` and `product_serial_numbers.serial`. Nothing is
 *     inferred from the digits themselves and no product is ever fabricated:
 *     an unmatched code returns `found: false` plus honest alternatives.
 *
 * Visibility reuses the existing search read posture (`searchPlatformContext`
 * + `status: ACTIVE` + vendor `account_status: ACTIVE`), so a product that is
 * unpublished, draft or belongs to a suspended vendor stops resolving the
 * moment its status changes — barcode search keeps no second copy of the
 * catalogue. Tenant isolation comes from the same FORCE-RLS policies every
 * other marketplace table has (see migration 20261025090000).
 *
 * QR safety: a decoded QR payload is DATA, never an instruction. External
 * links are surfaced as text with an explicit warning and are never followed
 * server-side or auto-navigated client-side; `javascript:`, `data:`, `file:`
 * and other non-http(s) schemes are refused outright.
 */
import { withTenantContext, withTenantId } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { env } from '../config/env.js';
import { createError } from '../middleware/errorHandler.js';
import { searchPlatformContext, searchProducts } from './search.service.js';
import { productVendorContext, resolveProductVendor } from './product.service.js';

export type BarcodeFormat =
  | 'EAN_13'
  | 'EAN_8'
  | 'UPC_A'
  | 'UPC_E'
  | 'GTIN_14'
  | 'CODE_128'
  | 'QR'
  | 'UNKNOWN';

export type QrPayloadKind =
  | 'WMPC_PRODUCT'
  | 'WMPC_LISTING'
  | 'WMPC_GIFT_CARD'
  | 'WMPC_EVENT_TICKET'
  | 'WMPC_INTERNAL'
  | 'EXTERNAL_URL'
  | 'TICKET_JSON'
  | 'VCARD'
  | 'WIFI'
  | 'EMAIL'
  | 'PHONE'
  | 'GEO'
  | 'TEXT'
  | 'BINARY'
  | 'UNSAFE_SCHEME'
  | 'EMPTY';

/** Read-only actions a client may take. There is deliberately no "open URL". */
export type QrAction =
  | 'OPEN_LISTING'
  | 'SEARCH_CATALOG'
  | 'VIEW_MY_TICKETS'
  | 'VIEW_MY_GIFT_CARDS'
  | 'SHOW_CONTENT'
  | 'COPY'
  | 'NONE';

/* ------------------------------------------------------------------ *
 * 1. Pure helpers — GS1 checksums, expansion, detection
 * ------------------------------------------------------------------ */

/** Strip spaces/dashes and any leading symbology prefix (`{C`, AIM markers). */
/**
 * Trim a scanned/typed value WITHOUT destroying it: whitespace and the Code 128
 * AIM prefix are noise, but dashes and letters are part of real SKUs
 * (`WMPC-SKU-0042`), so they are preserved and matched exactly.
 */
export function normalizeBarcodeValue(raw: string): string {
  return String(raw ?? '')
    .replace(/^\{[A-Za-z0-9]/, '') // Code 128 AIM prefix, e.g. "{C123456789012"
    .replace(/\s+/g, '')
    .trim()
    .slice(0, 64);
}

/** GS1 mod-10 check digit for EAN-8/EAN-13/UPC-A/GTIN-14 (right-aligned). */
export function gs1CheckDigit(digitsWithoutCheck: string): number {
  const digits = digitsWithoutCheck.replace(/\D/g, '');
  let sum = 0;
  // Weights alternate 3/1 counting from the right-most (check-digit) position.
  for (let i = digits.length - 1, weight = 3; i >= 0; i -= 1, weight = weight === 3 ? 1 : 3) {
    sum += Number(digits[i]) * weight;
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidGs1(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (digits !== value) return false;
  if (![8, 12, 13, 14].includes(digits.length)) return false;
  return gs1CheckDigit(digits.slice(0, -1)) === Number(digits[digits.length - 1]);
}

/**
 * Expand an 8-digit UPC-E (`N D1..D6 C`) to the 11-digit UPC-A body it
 * zero-suppresses — the same rule zxing-cpp applies when it reads a UPC-E
 * symbol (verified against `zxing-wasm`: a `01234565` symbol decodes to
 * `0012345000065`).
 *
 * Returns `null` when the value is not a structurally valid UPC-E. The check
 * digit is recomputed and compared, so a mis-scan is rejected instead of being
 * silently "corrected" into somebody else's product.
 */
export function upcEToUpcABody(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  if (digits !== value || digits.length !== 8) return null;
  if (digits[0] !== '0' && digits[0] !== '1') return null; // number system 0 or 1
  const [d1, d2, d3, d4, d5, d6] = digits.slice(1, 7);
  const check = Number(digits[7]);
  let body: string;
  if (d6 >= '3') body = `${digits[0]}${d1}${d2}000${d3}${d4}${d5}`;
  else if (d6 === '2') body = `${digits[0]}${d1}${d2}${d3}0000${d4}${d5}`;
  else if (d6 === '1') body = `${digits[0]}${d1}${d2}${d3}${d4}00000${d5}`;
  else if (d5 <= '2') body = `${digits[0]}${d1}${d2}${d3}${d4}${d5}00000`;
  else return null;
  if (body.length !== 11) return null;
  return gs1CheckDigit(body) === check ? body : null;
}

/** Convenience wrapper: the full 12-digit UPC-A (body + check digit). */
export function expandUpcE(value: string): string | null {
  const body = upcEToUpcABody(value);
  return body ? `${body}${gs1CheckDigit(body)}` : null;
}

/** Symbology of a scanned/typed value. `QR` is only ever set by the decoder. */
export function detectBarcodeFormat(value: string, hint?: string | null): BarcodeFormat {
  const code = normalizeBarcodeValue(value);
  const digits = code.replace(/\D/g, '');
  const declared = (hint ?? '').toUpperCase().replace(/[\s-]/g, '_');
  if (declared === 'QR_CODE' || declared === 'QR') return 'QR';
  if (digits === code) {
    // 8 digits is ambiguous (EAN-8 and UPC-E share the length): a value that
    // expands to a check-valid UPC-A is treated as UPC-E, otherwise EAN-8.
    if (digits.length === 8) {
      if (expandUpcE(code)) return 'UPC_E';
      if (isValidGs1(code)) return 'EAN_8';
    }
    if (digits.length === 12 && isValidGs1(code)) return 'UPC_A';
    if (digits.length === 13 && isValidGs1(code)) return 'EAN_13';
    if (digits.length === 14 && isValidGs1(code)) return 'GTIN_14';
    if ([8, 12, 13, 14].includes(digits.length)) return 'UNKNOWN'; // right length, bad check digit
  }
  if (/^[A-Za-z0-9._\-+/]{4,48}$/.test(code)) return 'CODE_128';
  return 'UNKNOWN';
}

/**
 * Every identifier form one scan can legitimately match in the catalogue.
 *
 * Vendors store codes differently (a UPC-A as 12 digits, the same product as a
 * zero-padded EAN-13, a UPC-E as 8 digits) and decoders normalise differently
 * again (zxing reports UPC-E as a 13-digit EAN and UPC-A as a zero-prefixed
 * EAN-13). A scan must match however the identifier was published, so the
 * whole equivalence class is tried — exact match only, never a fuzzy guess.
 */
export function barcodeCandidates(value: string, format?: BarcodeFormat | null): string[] {
  const code = normalizeBarcodeValue(value);
  if (!code) return [];
  const forms = new Set<string>();
  const add = (candidate?: string | null) => {
    if (!candidate) return;
    const trimmed = candidate.trim();
    if (trimmed && trimmed.length <= 64) {
      forms.add(trimmed);
      forms.add(trimmed.toUpperCase());
    }
  };

  add(code);
  const digits = code.replace(/\D/g, '');
  const detected = format ?? detectBarcodeFormat(code);

  if (digits === code && digits.length >= 8) {
    // GS1 zero padding: the same product may be published as a 12-digit UPC-A,
    // a 13-digit EAN-13 (0-prefixed) or a 14-digit GTIN.
    add(digits.replace(/^0+/, ''));
    add(`0${digits}`);
    if (digits.length >= 13) add(`00${digits.slice(-11)}`);
    if (digits.length === 13 && digits.startsWith('0')) add(digits.slice(1)); // EAN-13 → UPC-A
    if (digits.length === 14) add(digits.slice(1)); // GTIN-14 → EAN-13/UPC-A

    // zxing reports a UPC-E symbol as its 13-digit expansion (0 + UPC-A):
    // recover the 12-digit UPC-A a vendor is more likely to have stored.
    if (digits.length === 13 && digits.startsWith('00')) {
      add(digits.slice(1)); // 12-digit UPC-A
    }
    if (digits.length === 8) {
      const upcA = expandUpcE(digits);
      add(upcA);
      if (upcA) add(`0${upcA}`); // the same code stored as an EAN-13
    }
  }
  if (detected === 'UPC_E') {
    const upcA = expandUpcE(code);
    add(upcA);
    if (upcA) add(`0${upcA}`);
  }
  return [...forms].slice(0, 12);
}

export interface BarcodeValidation {
  code: string;
  format: BarcodeFormat;
  valid: boolean;
  reason?: 'EMPTY' | 'TOO_LONG' | 'CHECKSUM' | 'UNRECOGNISED';
  message?: string;
}

/** Validate a scanned or manually typed identifier before it hits the database. */
export function validateBarcodeInput(raw: string, hint?: string | null): BarcodeValidation {
  const code = normalizeBarcodeValue(raw);
  if (!code) {
    return { code, format: 'UNKNOWN', valid: false, reason: 'EMPTY', message: 'Enter or scan a barcode, SKU or QR value.' };
  }
  if (code.length > 48) {
    return { code: code.slice(0, 48), format: 'UNKNOWN', valid: false, reason: 'TOO_LONG', message: 'That value is too long to be a product barcode.' };
  }
  const format = detectBarcodeFormat(code, hint);
  if (format === 'QR') return { code, format, valid: true };
  if (format === 'UNKNOWN') {
    const digits = code.replace(/\D/g, '');
    if (digits === code && [8, 12, 13, 14].includes(digits.length)) {
      return { code, format, valid: false, reason: 'CHECKSUM', message: 'That barcode failed its GS1 check digit — it was probably mis-scanned. Try again or type the digits.' };
    }
    return { code, format, valid: false, reason: 'UNRECOGNISED', message: 'WMPC could not read that value as a barcode. Use EAN-13, EAN-8, UPC-A, UPC-E, Code 128, a SKU or a WMPC QR code.' };
  }
  return { code, format, valid: true };
}

/* ------------------------------------------------------------------ *
 * 2. QR payload policy — decoded content is data, never an instruction
 * ------------------------------------------------------------------ */

export interface QrClassification {
  kind: QrPayloadKind;
  action: QrAction;
  /** Internal WMPC path (relative) — only ever set for WMPC_* kinds. */
  path?: string;
  entityId?: number;
  entityType?: 'product' | 'service' | 'store';
  /** Search terms derived from the payload (never from an external URL). */
  searchTerms?: string[];
  /** Shown to the user verbatim. Never rendered as an active link. */
  display?: string;
  note?: string;
  warning?: string;
}

export function trustedQrHosts(): string[] {
  return env.SEARCH_QR_TRUSTED_HOSTS.split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

function isTrustedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/:.*$/, '');
  return trustedQrHosts().some((trusted) => host === trusted || host.endsWith(`.${trusted}`));
}

/** WMPC listing URLs the scanner is allowed to resolve to a catalogue row. */
const INTERNAL_PATTERNS: Array<{ pattern: RegExp; entityType: 'product' | 'service' | 'store' }> = [
  { pattern: /^\/(?:products|product)\/(\d+)/, entityType: 'product' },
  { pattern: /^\/(?:services|service)(?:\/listings?)?\/(\d+)/, entityType: 'service' },
  { pattern: /^\/(?:stores|store|vendors|vendor)\/(\d+)/, entityType: 'store' },
  { pattern: /^\/(?:listings?)\/(\d+)/, entityType: 'product' },
];

export function classifyQrPayload(raw: string): QrClassification {
  const payload = String(raw ?? '').trim();
  if (!payload) {
    return { kind: 'EMPTY', action: 'NONE', warning: 'The QR code was empty.' };
  }
  if (payload.length > 2048) {
    return { kind: 'BINARY', action: 'COPY', display: `${payload.slice(0, 64)}…`, warning: 'This QR code holds more than 2 KB of data. WMPC only shows a preview and never executes it.' };
  }

  // ---- vCard / MECARD (checked first: they contain ':' but are not URIs) ----
  if (/^(BEGIN:VCARD|MECARD)/i.test(payload)) {
    return { kind: 'VCARD', action: 'SHOW_CONTENT', display: payload.slice(0, 400), note: 'Contact card from the QR code. Nothing was imported into your account.' };
  }

  // ---- non-HTTP schemes: refused, never handed to a browser ----
  // Two-character schemes only, so structured text (BEGIN:VCARD, WIFI:, a
  // product code like "AB:123") is never mistaken for a URI.
  const schemeMatch = payload.match(/^([a-z][a-z0-9+.-]{1,31}):/i);
  if (schemeMatch && !/^https?$/i.test(schemeMatch[1])) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme === 'mailto') return { kind: 'EMAIL', action: 'COPY', display: payload.replace(/^mailto:/i, ''), note: 'Email address from the QR code. Copy it if you want to use it — WMPC does not open your mail client.' };
    if (scheme === 'tel') return { kind: 'PHONE', action: 'COPY', display: payload.replace(/^tel:/i, ''), note: 'Phone number from the QR code. Copy it if you want to call — WMPC does not dial it.' };
    if (scheme === 'geo') return { kind: 'GEO', action: 'COPY', display: payload.replace(/^geo:/i, ''), note: 'Coordinates from the QR code.' };
    if (scheme === 'wifi') return { kind: 'WIFI', action: 'SHOW_CONTENT', display: payload, warning: 'Wi-Fi credentials from a QR code are shown as text only. WMPC never connects to them.' };
    if (scheme === 'file' || scheme === 'data' || scheme === 'javascript' || scheme === 'blob' || scheme === 'intent') {
      return { kind: 'UNSAFE_SCHEME', action: 'NONE', warning: `Blocked: a QR code tried to pass a "${scheme}:" payload. WMPC never executes these.` };
    }
    return { kind: 'TEXT', action: 'COPY', display: payload, note: `Unrecognised "${scheme}:" payload — shown as text only.` };
  }

  // ---- WMPC event-ticket JSON (backend/src/utils/qr.ts buildTicketPayload) ----
  if (payload.startsWith('{') && payload.endsWith('}')) {
    try {
      const parsed = JSON.parse(payload) as Record<string, unknown>;
      if (typeof parsed.t === 'string' && typeof parsed.e === 'number' && Number.isSafeInteger(parsed.e)) {
        return {
          kind: 'WMPC_EVENT_TICKET',
          action: 'VIEW_MY_TICKETS',
          path: '/events',
          entityId: parsed.e,
          display: 'WMPC event ticket reference',
          note: `Ticket code ${parsed.t.slice(0, 6)}… for event #${parsed.e}. Ticket validation stays in the authenticated event workflow — a scan never redeems a ticket.`,
        };
      }
      return { kind: 'TEXT', action: 'COPY', display: payload.slice(0, 400), note: 'JSON payload from the QR code — shown as text, never executed.' };
    } catch {
      return { kind: 'TEXT', action: 'COPY', display: payload.slice(0, 400), note: 'Malformed JSON in the QR code — shown as text.' };
    }
  }

  // ---- URLs ----
  let url: URL | null = null;
  try { url = new URL(payload); } catch { url = null; }
  if (url && /^https?:$/.test(url.protocol)) {
    const host = url.hostname.toLowerCase();
    if (!isTrustedHost(host)) {
      return {
        kind: 'EXTERNAL_URL',
        action: 'COPY',
        display: url.href.slice(0, 500),
        warning: `This QR code points to ${host}, which is not a WMPC address. WMPC did not open it and will not redirect you automatically.`,
      };
    }
    // Gift-card NFC/QR reference (giftCardCardData.cardNfcPayload)
    const giftCard = url.pathname.match(/^\/gc\/([A-Za-z0-9-]{6,64})$/);
    if (giftCard) {
      return {
        kind: 'WMPC_GIFT_CARD',
        action: 'VIEW_MY_GIFT_CARDS',
        path: '/gift-cards',
        display: `WMPC gift card ${giftCard[1]}`,
        note: 'Gift-card redemption stays in the authenticated gift-card wallet after explicit confirmation — a scan never redeems a card.',
      };
    }
    const internal = INTERNAL_PATTERNS.find((entry) => entry.pattern.test(url!.pathname));
    if (internal) {
      const id = Number(url!.pathname.match(internal.pattern)?.[1]);
      return {
        kind: internal.entityType === 'store' ? 'WMPC_LISTING' : 'WMPC_PRODUCT',
        action: 'OPEN_LISTING',
        path: url!.pathname,
        entityId: Number.isSafeInteger(id) && id > 0 ? id : undefined,
        entityType: internal.entityType,
        display: `WMPC ${internal.entityType} link`,
      };
    }
    return {
      kind: 'WMPC_INTERNAL',
      action: 'COPY',
      path: url.pathname,
      display: url.href.slice(0, 500),
      note: 'A WMPC page link. Open it yourself if you recognise it — the scanner does not navigate automatically.',
    };
  }

  // ---- plain text ----
  if (/^[\x20-\x7E\n\r\t]+$/.test(payload)) {
    return {
      kind: 'TEXT',
      action: 'SEARCH_CATALOG',
      display: payload.slice(0, 300),
      searchTerms: [payload.slice(0, 120)],
      note: 'Text from the QR code, used as a catalogue search.',
    };
  }
  return { kind: 'BINARY', action: 'COPY', display: `${payload.slice(0, 64)}…`, warning: 'Non-text QR payload. WMPC shows a preview only.' };
}

/* ------------------------------------------------------------------ *
 * 3. Catalogue resolution
 * ------------------------------------------------------------------ */

export interface BarcodeProductMatch {
  id: number;
  name: string;
  slug: string;
  price: number;
  currency: string;
  product_type: string;
  stock: number;
  status: string;
  image: string | null;
  average_rating: number;
  rating_count: number;
  vendor: { id: number; name: string | null; is_verified: boolean } | null;
  category: { id: number; name: string } | null;
  url: string;
}

export interface BarcodeSearchResult {
  code: string;
  scannedValue: string;
  format: BarcodeFormat;
  matchedBy: 'barcode' | 'sku' | 'serial' | 'qr-listing' | 'qr-text' | null;
  found: boolean;
  product: BarcodeProductMatch | null;
  additionalMatches: BarcodeProductMatch[];
  alternatives: BarcodeProductMatch[];
  qr: QrClassification | null;
  message: string;
  /** Analytics/telemetry label — safe to store (never a raw personal payload). */
  analyticsLabel: string;
}

const PRODUCT_SELECT = {
  id: true,
  name: true,
  slug: true,
  price: true,
  currency: true,
  product_type: true,
  stock: true,
  status: true,
  images: true,
  average_rating: true,
  rating_count: true,
  category: { select: { id: true, name: true } },
  vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
} as const;

type ProductRow = {
  id: number;
  name: string;
  slug: string;
  price: unknown;
  currency: string;
  product_type: string;
  stock: number;
  status: string;
  images: unknown;
  average_rating: unknown;
  rating_count: number;
  category: { id: number; name: string } | null;
  vendor: { id: number; vendor_profile: { business_name: string | null; is_verified: boolean } | null } | null;
};

function toMatch(row: ProductRow): BarcodeProductMatch {
  const images = row.images as { images?: string[] } | null;
  const isService = row.product_type === 'SERVICE' || row.product_type === 'BOOKING';
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    price: Number(row.price ?? 0),
    currency: row.currency,
    product_type: row.product_type,
    stock: Number(row.stock ?? 0),
    status: row.status,
    image: Array.isArray(images?.images) ? images!.images[0] ?? null : null,
    average_rating: Number(row.average_rating ?? 0) || 0,
    rating_count: Number(row.rating_count ?? 0) || 0,
    vendor: row.vendor
      ? { id: row.vendor.id, name: row.vendor.vendor_profile?.business_name ?? null, is_verified: Boolean(row.vendor.vendor_profile?.is_verified) }
      : null,
    category: row.category ? { id: row.category.id, name: row.category.name } : null,
    url: isService ? `/services/${row.id}` : `/products/${row.id}`,
  };
}

/** A listing is only ever surfaced when a shopper could actually open it. */
const VISIBLE_WHERE = { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } } as const;

async function loadVisibleProducts(ids: number[]): Promise<ProductRow[]> {
  if (!ids.length) return [];
  return withTenantContext(searchPlatformContext(), async (dbtx) =>
    dbtx.product.findMany({
      where: { ...VISIBLE_WHERE, id: { in: [...new Set(ids)].slice(0, 20) } },
      select: PRODUCT_SELECT,
    }) as Promise<ProductRow[]>,
  );
}

async function productIdsByIdentifier(codes: string[]): Promise<{ ids: number[]; matchedBy: BarcodeSearchResult['matchedBy'] }> {
  return withTenantContext(searchPlatformContext(), async (dbtx) => {
    const barcodeRows = await dbtx.productBarcode.findMany({
      where: { code: { in: codes } },
      select: { product_id: true },
      take: 20,
    });
    if (barcodeRows.length) return { ids: barcodeRows.map((row) => row.product_id), matchedBy: 'barcode' as const };

    const variations = await dbtx.productVariation.findMany({
      where: { sku: { in: codes }, is_active: true },
      select: { product_id: true },
      take: 20,
    });
    if (variations.length) return { ids: variations.map((row) => row.product_id), matchedBy: 'sku' as const };

    // Products also have a first-class SKU field. Older catalogue items and
    // vendors who do not use variations store their identifier here; omitting
    // it made those perfectly valid SKUs look like unknown barcodes.
    const products = await dbtx.product.findMany({
      where: { sku: { in: codes } },
      select: { id: true },
      take: 20,
    });
    if (products.length) return { ids: products.map((row) => row.id), matchedBy: 'sku' as const };

    const serials = await dbtx.productSerialNumber.findMany({
      where: { serial: { in: codes } },
      select: { product_id: true },
      take: 20,
    });
    if (serials.length) return { ids: serials.map((row) => row.product_id), matchedBy: 'serial' as const };

    return { ids: [], matchedBy: null };
  });
}

/**
 * Resolve a scanned barcode / QR value to real catalogue listings.
 *
 * `options.alternativeQuery` is the shopper's own text (for example the product
 * name typed next to a failed scan); it runs through the EXISTING text-search
 * pipeline so alternatives obey the same visibility, location and status rules.
 */
export async function barcodeLookup(
  rawValue: string,
  options: { format?: string | null; alternativeQuery?: string | null; limit?: number } = {},
): Promise<BarcodeSearchResult> {
  const scannedValue = String(rawValue ?? '').trim();
  const hinted = (options.format ?? '').toUpperCase().replace(/[\s-]/g, '_');
  const isQr = hinted === 'QR' || hinted === 'QR_CODE';
  const validation = validateBarcodeInput(scannedValue, isQr ? 'QR' : hinted || null);

  // A QR payload is not a GS1 barcode: classify it instead of rejecting it for
  // failing a check digit it never had. When the client did not name a
  // symbology, a value that cannot be a barcode but does look like a URL /
  // structured payload is treated as QR text (still never executed).
  const looksLikeQrPayload = !isQr
    && !hinted
    && validation.format === 'UNKNOWN'
    && /^(https?:\/\/|\{.*\}|BEGIN:VCARD|MECARD|mailto:|tel:|geo:|wifi:)/i.test(scannedValue);
  const qr = isQr || looksLikeQrPayload ? classifyQrPayload(scannedValue) : null;
  if (!validation.valid && !qr) {
    return {
      code: validation.code,
      scannedValue,
      format: validation.format,
      matchedBy: null,
      found: false,
      product: null,
      additionalMatches: [],
      alternatives: await alternativesFor(options.alternativeQuery, options.limit),
      qr: null,
      message: validation.message ?? 'That code could not be read.',
      analyticsLabel: `invalid:${validation.reason ?? 'UNKNOWN'}`,
    };
  }

  const format: BarcodeFormat = qr ? 'QR' : validation.format;
  const code = qr ? scannedValue : validation.code;

  // ---- QR: an internal WMPC listing link resolves straight to the row ----
  if (qr && qr.action === 'OPEN_LISTING' && qr.entityId && qr.entityType !== 'store') {
    const rows = await loadVisibleProducts([qr.entityId]);
    if (rows.length) {
      return {
        code, scannedValue, format, matchedBy: 'qr-listing', found: true,
        product: toMatch(rows[0]),
        additionalMatches: rows.slice(1).map(toMatch),
        alternatives: [],
        qr,
        message: `WMPC QR code opened listing #${rows[0].id}.`,
        analyticsLabel: 'qr:listing',
      };
    }
    return {
      code, scannedValue, format, matchedBy: null, found: false, product: null,
      additionalMatches: [], alternatives: [], qr,
      message: 'That WMPC QR code points to a listing that is no longer published.',
      analyticsLabel: 'qr:listing-unpublished',
    };
  }

  // ---- identifier match (barcode table → SKU → serial) ----
  const candidates = qr ? [] : barcodeCandidates(code, format);
  if (candidates.length) {
    const { ids, matchedBy } = await productIdsByIdentifier(candidates);
    const rows = await loadVisibleProducts(ids);
    if (rows.length) {
      const [first, ...rest] = rows.map(toMatch);
      return {
        code, scannedValue, format, matchedBy, found: true,
        product: first,
        additionalMatches: rest,
        alternatives: [],
        qr: null,
        message: `Matched ${first.name} by ${matchedBy === 'sku' ? 'SKU' : matchedBy === 'serial' ? 'serial number' : 'barcode'}.`,
        analyticsLabel: `${format.toLowerCase()}:${matchedBy}`,
      };
    }
    if (ids.length) {
      // The identifier exists but the listing is not publicly visible. Say so
      // plainly instead of leaking an unpublished product's details.
      return {
        code, scannedValue, format, matchedBy: null, found: false, product: null,
        additionalMatches: [],
        alternatives: await alternativesFor(options.alternativeQuery, options.limit),
        qr: null,
        message: 'Product not found — a listing carries this code but it is not published right now.',
        analyticsLabel: `${format.toLowerCase()}:unpublished`,
      };
    }
  }

  // ---- QR text → catalogue text search (existing pipeline) ----
  if (qr && qr.action === 'SEARCH_CATALOG' && qr.searchTerms?.length) {
    const term = qr.searchTerms[0];
    const textResults = await searchProducts({ q: term, limit: options.limit ?? 8 }).catch(() => null);
    const items = (textResults?.items ?? []) as unknown as ProductRow[];
    return {
      code, scannedValue, format, matchedBy: items.length ? 'qr-text' : null, found: items.length > 0,
      product: items.length ? toMatch(items[0]) : null,
      additionalMatches: items.slice(1).map(toMatch),
      alternatives: [],
      qr,
      message: items.length
        ? 'The QR code contains text, so WMPC searched the catalogue for it.'
        : 'The QR code contains text but nothing published in the WMPC catalogue matches it.',
      analyticsLabel: 'qr:text',
    };
  }

  // ---- nothing matched: honest "not found" + real alternatives ----
  const message = qr
    ? qr.warning ?? qr.note ?? 'WMPC could not match that QR code to a published listing.'
    : 'Product not found — no published WMPC listing carries this code.';
  return {
    code, scannedValue, format, matchedBy: null, found: false, product: null,
    additionalMatches: [],
    alternatives: await alternativesFor(options.alternativeQuery, options.limit),
    qr,
    message,
    // Never log a raw QR payload: it can carry personal data (vCard, Wi-Fi,
    // third-party URLs with tokens). Only the payload CLASS is recorded.
    analyticsLabel: qr ? `qr:${qr.kind.toLowerCase()}` : `${format.toLowerCase()}:not-found`,
  };
}

async function alternativesFor(query?: string | null, limit = 4): Promise<BarcodeProductMatch[]> {
  const term = (query ?? '').trim();
  if (term.length < 2) return [];
  const result = await searchProducts({ q: term, limit: Math.min(8, Math.max(1, limit)) }).catch(() => null);
  return ((result?.items ?? []) as unknown as ProductRow[]).map(toMatch);
}

/* ------------------------------------------------------------------ *
 * 4. Vendor barcode management (writes run under the vendor's tenant)
 * ------------------------------------------------------------------ */

export interface BarcodeInput {
  code: string;
  format?: string | null;
  label?: string | null;
  isPrimary?: boolean;
}

export interface StoredBarcode {
  id: number;
  product_id: number;
  code: string;
  format: string;
  label: string | null;
  is_primary: boolean;
  created_at: Date;
}

/**
 * Replace the identifier set of a product the vendor owns. Runs inside the
 * vendor's tenant context (FORCE RLS attributes rows to that tenant), and the
 * product ownership check is the same one `updateProduct` applies.
 */
export async function setProductBarcodes(productId: number, vendorId: number, barcodes: BarcodeInput[]): Promise<StoredBarcode[]> {
  if (barcodes.length > 20) throw createError(400, 'TOO_MANY_BARCODES', 'A product can carry at most 20 identifiers');
  const normalized: Array<{ code: string; format: string; label: string | null; is_primary: boolean }> = [];
  const seen = new Set<string>();
  for (const entry of barcodes) {
    const validation = validateBarcodeInput(String(entry.code ?? ''));
    if (!validation.valid) {
      throw createError(400, 'INVALID_BARCODE', validation.message ?? 'Invalid barcode', { code: validation.code, reason: validation.reason });
    }
    const key = validation.code.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push({
      code: validation.code,
      format: validation.format,
      label: entry.label ? String(entry.label).slice(0, 80) : null,
      is_primary: Boolean(entry.isPrimary),
    });
  }
  if (normalized.filter((row) => row.is_primary).length > 1) {
    throw createError(400, 'MULTIPLE_PRIMARY_BARCODES', 'Only one identifier can be the primary code');
  }

  const vendor = await resolveProductVendor(vendorId);
  return withTenantContext(productVendorContext(vendor.tenant_id, vendorId), async (dbtx) => {
    const product = await dbtx.product.findUnique({ where: { id: productId }, select: { id: true, vendor_id: true, tenant_id: true } });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    if (product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage identifiers for your own products');

    const taken = await dbtx.productBarcode.findFirst({
      where: { code: { in: normalized.map((row) => row.code) }, product_id: { not: productId } },
      select: { code: true, product_id: true },
    });
    if (taken) throw createError(409, 'BARCODE_IN_USE', `Code ${taken.code} is already published on another product`, { productId: taken.product_id });

    await dbtx.productBarcode.deleteMany({ where: { product_id: productId } });
    if (!normalized.length) return [];
    await dbtx.productBarcode.createMany({
      data: normalized.map((row) => withTenantId({
        product_id: productId,
        code: row.code,
        format: row.format,
        label: row.label,
        is_primary: row.is_primary,
        created_by: vendorId,
        // A barcode row inherits the PRODUCT's tenant, never the caller's —
        // same rule as the visual index (module 36).
        tenant_id: product.tenant_id,
      })),
    });
    return listProductBarcodes(productId, vendorId);
  });
}

export async function listProductBarcodes(productId: number, vendorId: number): Promise<StoredBarcode[]> {
  const vendor = await resolveProductVendor(vendorId);
  return withTenantContext(productVendorContext(vendor.tenant_id, vendorId), async (dbtx) => {
    const product = await dbtx.product.findUnique({ where: { id: productId }, select: { id: true, vendor_id: true } });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    if (product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage identifiers for your own products');
    return dbtx.productBarcode.findMany({
      where: { product_id: productId },
      orderBy: [{ is_primary: 'desc' }, { created_at: 'asc' }],
    }) as Promise<StoredBarcode[]>;
  });
}

/** Capability probe for the vendor form: is this code free to publish? */
export async function barcodeAvailability(code: string): Promise<{ available: boolean; format: BarcodeFormat; productId?: number }> {
  const validation = validateBarcodeInput(code);
  if (!validation.valid) return { available: false, format: validation.format };
  return withTenantContext(searchPlatformContext(), async (dbtx) => {
    const existing = await dbtx.productBarcode.findFirst({
      where: { code: { in: barcodeCandidates(validation.code, validation.format) } },
      select: { product_id: true },
    });
    return existing ? { available: false, format: validation.format, productId: existing.product_id } : { available: true, format: validation.format };
  });
}

/**
 * Background/service entry point used by seeding and admin tooling.
 *
 * The product is resolved under the SAME cross-tenant read posture the rest of
 * search uses (`searchPlatformContext`, Module 14), because this entry point is
 * called from seeds and admin jobs that have no vendor identity of their own.
 * The write then runs under the PRODUCT's tenant GUC: under FORCE RLS an ambient
 * service context has `tenant_id: null`, and a NULL-GUC read of a tenant-owned
 * row returns nothing — which made this function throw 404 PRODUCT_NOT_FOUND for
 * a product that demonstrably exists (found while seeding a local demo catalog).
 * The barcode row still inherits the product's tenant, never the caller's.
 */
export async function indexProductBarcode(productId: number, code: string, format?: BarcodeFormat): Promise<StoredBarcode> {
  const validation = validateBarcodeInput(code);
  if (!validation.valid) throw createError(400, 'INVALID_BARCODE', validation.message ?? 'Invalid barcode');
  const product = await withTenantContext(searchPlatformContext(), async (dbtx) =>
    dbtx.product.findUnique({ where: { id: productId }, select: { id: true, vendor_id: true, tenant_id: true } }));
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  // Same context shape as `productVendorContext` (a real tenant GUC + the
  // vendor as acting identity, no platform role). Built inline so this module
  // keeps a single tenant-context import surface and no cross-service coupling.
  const writeContext: RequestContext = product.tenant_id !== null
    ? {
        tenantId: product.tenant_id,
        userId: product.vendor_id,
        platformRole: null,
        tenantRole: null,
        serviceIdentity: 'barcodeSearch.index',
        requestId: undefined,
      }
    : searchPlatformContext();
  return withTenantContext(writeContext, async (dbtx) => {
    const row = await dbtx.productBarcode.upsert({
      where: { product_id_code: { product_id: productId, code: validation.code } },
      update: { format: format ?? validation.format },
      create: withTenantId({
        product_id: productId,
        code: validation.code,
        format: format ?? validation.format,
        tenant_id: product.tenant_id,
      }),
    });
    return row as StoredBarcode;
  });
}
