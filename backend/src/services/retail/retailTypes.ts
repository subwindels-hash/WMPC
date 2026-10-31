// ============================================================
// WMPC Omnichannel POS & Retail — shared types + pure helpers.
// No DB access: everything here is unit-testable in isolation.
// ============================================================

export const RETAIL_MOVEMENT_TYPES = [
  'INITIAL_STOCK',
  'PURCHASE_RECEIVED',
  'POS_SALE',
  'ONLINE_SALE',
  'RESERVATION',
  'RESERVATION_RELEASE',
  'CUSTOMER_RETURN',
  'SUPPLIER_RETURN',
  'DAMAGED',
  'ADJUSTMENT',
  'TRANSFER_OUT',
  'TRANSFER_IN',
  'EXPIRED',
  'CORRECTION',
] as const;
export type RetailMovementType = (typeof RETAIL_MOVEMENT_TYPES)[number];

export function isRetailMovementType(t: string): t is RetailMovementType {
  return (RETAIL_MOVEMENT_TYPES as readonly string[]).includes(t);
}

export const POS_PAYMENT_METHODS = ['CASH', 'CARD', 'BANK_TRANSFER', 'WALLET', 'OTHER'] as const;
export type PosPaymentMethod = (typeof POS_PAYMENT_METHODS)[number];

export function isPosPaymentMethod(m: string): m is PosPaymentMethod {
  return (POS_PAYMENT_METHODS as readonly string[]).includes(m);
}

export const CASHIER_PERMISSION_LEVELS = ['CASHIER', 'SUPERVISOR', 'MANAGER'] as const;
export type CashierPermissionLevel = (typeof CASHIER_PERMISSION_LEVELS)[number];

export function isCashierPermissionLevel(v: string): v is CashierPermissionLevel {
  return (CASHIER_PERMISSION_LEVELS as readonly string[]).includes(v);
}

/** Permission matrix — what each cashier level may do in the POS. */
export const CASHIER_CAPABILITIES = {
  CASHIER: ['sell', 'view_own_history', 'open_close_own_shift', 'print_receipt'],
  SUPERVISOR: [
    'sell',
    'view_own_history',
    'open_close_own_shift',
    'print_receipt',
    'void_transaction',
    'process_return',
    'confirm_card_payment',
  ],
  MANAGER: [
    'sell',
    'view_own_history',
    'open_close_own_shift',
    'print_receipt',
    'void_transaction',
    'process_return',
    'confirm_card_payment',
    'adjust_stock',
    'approve_transfer',
    'approve_refund',
    'cash_withdrawal',
    'view_branch_reports',
  ],
} as const satisfies Record<CashierPermissionLevel, readonly string[]>;

export function cashierCan(level: string, capability: string): boolean {
  const caps = (CASHIER_CAPABILITIES as Record<string, readonly string[]>)[level];
  return Array.isArray(caps) && caps.includes(capability);
}

/** Available (sellable) quantity at a location. Never negative. Pure. */
export function locationAvailable(onHand: number, reserved: number, damaged = 0): number {
  return Math.max(0, onHand - reserved - damaged);
}

/**
 * Guarded quantity update semantics: can `qty` be taken from
 * (onHand, reserved) available stock? Pure.
 */
export function canDeductAvailable(onHand: number, reserved: number, qty: number, damaged = 0): boolean {
  return qty > 0 && locationAvailable(onHand, reserved, damaged) >= qty;
}

/**
 * Compute POS basket totals. Line discount is per-line absolute amount;
 * cartDiscount is an absolute amount spread across lines for tax base.
 * Tax is percentage of the taxable base (after discounts). Pure, NGN-safe
 * rounding to 2 decimals.
 */
export function computePosTotals(
  lines: Array<{ unitPrice: number; quantity: number; discount?: number; taxRatePct?: number }>,
  cartDiscount = 0,
): {
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  lineTotals: number[];
} {
  const round = (n: number) => Math.round(n * 100) / 100;
  let subtotal = 0;
  let lineDiscounts = 0;
  const lineSubtotals: number[] = [];
  for (const line of lines) {
    if (line.quantity <= 0 || line.unitPrice < 0) throw new Error('INVALID_LINE');
    const gross = line.unitPrice * line.quantity;
    const disc = Math.min(Math.max(0, line.discount ?? 0), gross);
    subtotal += gross;
    lineDiscounts += disc;
    lineSubtotals.push(gross - disc);
  }
  const cartDisc = Math.min(Math.max(0, cartDiscount), Math.max(0, subtotal - lineDiscounts));
  const discountTotal = round(lineDiscounts + cartDisc);
  const discountBase = Math.max(0, subtotal - discountTotal);
  const afterLineDiscounts = Math.max(0, subtotal - lineDiscounts);
  let taxTotal = 0;
  const lineNets: number[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    // Cart discount allocated proportionally to net-of-line-discount value.
    const cartShare = afterLineDiscounts > 0 ? (cartDisc * lineSubtotals[i]) / afterLineDiscounts : 0;
    const net = Math.max(0, lineSubtotals[i] - cartShare);
    lineNets.push(net);
    const rate = Math.max(0, lines[i].taxRatePct ?? 0) / 100;
    taxTotal += net * rate;
  }
  const total = round(discountBase + taxTotal);
  const lineTotals = lineNets.map((net, i) => round(net + net * (Math.max(0, lines[i].taxRatePct ?? 0) / 100)));
  return { subtotal: round(subtotal), discountTotal, taxTotal: round(taxTotal), total, lineTotals };
}

/**
 * Split-payment validation: amounts must cover the total (within a 1-kobo
 * tolerance) unless `allowPartial` (vendor business rule). Cash tendered
 * beyond the total produces change. Pure.
 */
export function validatePosPayments(
  total: number,
  payments: Array<{ method: string; amount: number }>,
  opts: { allowPartial?: boolean } = {},
): { ok: boolean; paid: number; change: number; pendingOnly: boolean; error?: string } {
  const round = (n: number) => Math.round(n * 100) / 100;
  if (payments.length === 0) return { ok: false, paid: 0, change: 0, pendingOnly: false, error: 'NO_PAYMENTS' };
  for (const p of payments) {
    if (!isPosPaymentMethod(p.method)) return { ok: false, paid: 0, change: 0, pendingOnly: false, error: 'UNKNOWN_METHOD' };
    if (!(p.amount > 0)) return { ok: false, paid: 0, change: 0, pendingOnly: false, error: 'NON_POSITIVE_AMOUNT' };
  }
  const paid = round(payments.reduce((s, p) => s + p.amount, 0));
  const cashPaid = round(payments.filter((p) => p.method === 'CASH').reduce((s, p) => s + p.amount, 0));
  // Change comes only from cash tendered above the due amount.
  const due = round(total);
  const cashChange = round(Math.max(0, cashPaid - due));
  const pendingOnly = payments.every((p) => p.method !== 'CASH' && p.method !== 'WALLET');
  if (paid + 0.009 < due && !opts.allowPartial) {
    return { ok: false, paid, change: 0, pendingOnly, error: 'UNDERPAID' };
  }
  return { ok: true, paid, change: cashChange, pendingOnly };
}

/**
 * Shift closing: expected = opening float + cash sales − cash refunds −
 * withdrawals. Variance = actual − expected. Pure.
 */
export function computeShiftClosing(input: {
  openingFloat: number;
  cashSales: number;
  cashRefunds: number;
  withdrawals: number;
  actualClosing: number;
}): { expected: number; difference: number; balanced: boolean } {
  const round = (n: number) => Math.round(n * 100) / 100;
  const expected = round(input.openingFloat + input.cashSales - input.cashRefunds - input.withdrawals);
  const difference = round(input.actualClosing - expected);
  return { expected, difference, balanced: Math.abs(difference) < 0.005 };
}

/** Offline replay de-dup key — one canonical id per queued POS sale. */
export function offlineIdempotencyKey(deviceId: number, clientTxnId: string): string {
  return `pos-offline:${deviceId}:${clientTxnId}`;
}

/** Online POS double-tap de-dup key. */
export function onlineIdempotencyKey(terminalId: number, clientTxnId: string): string {
  return `pos-online:${terminalId}:${clientTxnId}`;
}

/**
 * Reservation expiry: a reservation older than `ttlMinutes` may be released
 * by the reconciliation job. Pure.
 */
export function isReservationExpired(expiresAt: Date | null, now = new Date()): boolean {
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() <= now.getTime();
}

/**
 * Allocate ordered line quantities across branch availability rows
 * (first-fit in the given order). Returns per-branch takes or null when
 * the lines cannot be fully covered. Pure — used for online fulfilment
 * selection and for tests.
 */
export function allocateAcrossBranches(
  lines: Array<{ productId: number; quantity: number }>,
  branches: Array<{ branchId: number; availableByProduct: Map<number, number> }>,
): Array<{ branchId: number; productId: number; quantity: number }> | null {
  const remaining = new Map<number, number>();
  for (const line of lines) {
    remaining.set(line.productId, (remaining.get(line.productId) ?? 0) + line.quantity);
  }
  // Work on a deep copy of availability.
  const pool = branches.map((b) => ({ branchId: b.branchId, avail: new Map(b.availableByProduct) }));
  const takes: Array<{ branchId: number; productId: number; quantity: number }> = [];
  for (const [productId, want] of remaining) {
    let need = want;
    for (const b of pool) {
      if (need <= 0) break;
      const have = b.avail.get(productId) ?? 0;
      if (have <= 0) continue;
      const take = Math.min(have, need);
      b.avail.set(productId, have - take);
      takes.push({ branchId: b.branchId, productId, quantity: take });
      need -= take;
    }
    if (need > 0) return null;
  }
  return takes;
}

/** Human-readable receipt/transaction reference. Collision-resistant enough
 *  for a single terminal day; the DB unique index is the real guard. */
export function newPosTransactionNumber(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `POS-${y}${m}${d}-${rand}`;
}

export function newPosRefundNumber(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `RFD-${y}${m}${d}-${rand}`;
}

export function newRetailReturnNumber(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `RTN-${y}${m}${d}-${rand}`;
}

export function newTransferNumber(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `TRF-${y}${m}${d}-${rand}`;
}

export function newPoNumber(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `PO-${y}${m}${d}-${rand}`;
}

export function newAuditRef(kind: string): string {
  return `${kind}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`;
}

/** Standard GS1 barcode format guess from digit length (display hint only —
 *  resolution always goes through product_barcodes / sku tables). */
export function guessBarcodeFormat(code: string): string {
  const digits = code.replace(/\D/g, '');
  if (digits.length === 13) return 'EAN_13';
  if (digits.length === 8) return 'EAN_8';
  if (digits.length === 12) return 'UPC_A';
  if (digits.length === 14) return 'GTIN_14';
  if (code.length > 0 && !/^\d+$/.test(code)) return 'CODE_128';
  return 'OTHER';
}

/** Hardware self-test matrix shown on the POS hardware page. */
export const HARDWARE_DEVICE_KINDS = [
  'TERMINAL',
  'SCANNER',
  'THERMAL_PRINTER',
  'CASH_DRAWER',
  'CUSTOMER_DISPLAY',
  'SCALE',
] as const;
export type HardwareDeviceKind = (typeof HARDWARE_DEVICE_KINDS)[number];

export function hardwareTestGuidance(kind: string): { check: string; troubleshooting: string[] } {
  switch (kind) {
    case 'SCANNER':
      return {
        check: 'Scan any barcode — characters must appear in the focused search box like typed input (keyboard wedge).',
        troubleshooting: [
          'Scanner LED should blink on each trigger pull.',
          'Confirm the scanner is in USB-Keyboard (HID) mode, not serial/RS-232.',
          'Try another USB port; avoid unpowered hubs.',
          'If characters repeat, enable "suffix Enter" on the scanner.',
        ],
      };
    case 'THERMAL_PRINTER':
      return {
        check: 'Print a test receipt — 80mm/58mm paper, clean cut, legible bold totals.',
        troubleshooting: [
          'Printer online (network) or powered + driver installed (USB).',
          'Paper roll loaded with print side facing the head.',
          'For network printers, verify IP in the terminal hardware config and no firewall block on port 9100.',
        ],
      };
    case 'CASH_DRAWER':
      return {
        check: 'Kick the drawer — it should open via printer pulse or browser bridge.',
        troubleshooting: [
          'Most drawers connect through the receipt printer (RJ-11) — test the printer first.',
          'Bridge mode: confirm the local bridge service is running on the terminal PC.',
        ],
      };
    case 'CUSTOMER_DISPLAY':
      return {
        check: 'Send a display test line — customer screen shows item and total.',
        troubleshooting: ['Check the display is on the correct COM/USB port.', 'Baud rate must match the vendor default.'],
      };
    case 'SCALE':
      return {
        check: 'Weigh a known 1kg calibration weight — reading within ±1g for retail scales.',
        troubleshooting: ['Zero the scale before testing.', 'Use the scale vendor SDK via the local bridge; browsers cannot open serial ports directly.'],
      };
    case 'TERMINAL':
    default:
      return {
        check: 'Network + browser + server reachability: latency to /api/v1/pos/ping under 500ms.',
        troubleshooting: [
          'Verify the terminal clock is in sync (receipt timestamps depend on it).',
          'Check the device token is not revoked (Settings → Terminals).',
          'Offline mode banner means the backend is unreachable — queued sales sync on reconnect.',
        ],
      };
  }
}
