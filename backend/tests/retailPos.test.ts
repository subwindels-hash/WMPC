import { describe, it, expect } from 'vitest';
import {
  computePosTotals,
  validatePosPayments,
  computeShiftClosing,
  cashierCan,
  CASHIER_CAPABILITIES,
  isCashierPermissionLevel,
  isPosPaymentMethod,
  newPosTransactionNumber,
  newPosRefundNumber,
  newRetailReturnNumber,
  newTransferNumber,
  newPoNumber,
  guessBarcodeFormat,
  hardwareTestGuidance,
  HARDWARE_DEVICE_KINDS,
} from '../src/services/retail/retailTypes.js';

describe('POS basket totals', () => {
  it('sums lines, applies discounts and 7.5% VAT', () => {
    const t = computePosTotals([
      { unitPrice: 100, quantity: 2, taxRatePct: 7.5 },
      { unitPrice: 50, quantity: 4, taxRatePct: 7.5 },
    ]);
    expect(t.subtotal).toBe(400);
    expect(t.discountTotal).toBe(0);
    expect(t.taxTotal).toBe(30);
    expect(t.total).toBe(430);
  });

  it('applies line discounts before tax', () => {
    const t = computePosTotals([{ unitPrice: 100, quantity: 1, discount: 20, taxRatePct: 7.5 }]);
    expect(t.subtotal).toBe(100);
    expect(t.discountTotal).toBe(20);
    expect(t.taxTotal).toBe(6);
    expect(t.total).toBe(86);
  });

  it('spreads a cart discount proportionally across lines', () => {
    const t = computePosTotals(
      [
        { unitPrice: 100, quantity: 1, taxRatePct: 7.5 },
        { unitPrice: 300, quantity: 1, taxRatePct: 7.5 },
      ],
      40,
    );
    expect(t.discountTotal).toBe(40);
    expect(Math.round(t.taxTotal * 100) / 100).toBe(27);
    expect(t.total).toBe(387);
  });

  it('never lets discounts exceed the subtotal', () => {
    const t = computePosTotals([{ unitPrice: 10, quantity: 1, taxRatePct: 0 }], 999);
    expect(t.discountTotal).toBe(10);
    expect(t.total).toBe(0);
  });

  it('rejects invalid lines', () => {
    expect(() => computePosTotals([{ unitPrice: 10, quantity: 0 }])).toThrow('INVALID_LINE');
    expect(() => computePosTotals([{ unitPrice: -1, quantity: 1 }])).toThrow('INVALID_LINE');
  });

  it('zero-tax classes charge nothing', () => {
    const t = computePosTotals([{ unitPrice: 1000, quantity: 1, taxRatePct: 0 }]);
    expect(t.taxTotal).toBe(0);
    expect(t.total).toBe(1000);
  });
});

describe('split payment validation', () => {
  const total = 500;

  it('accepts exact single cash payment and reports no change', () => {
    const r = validatePosPayments(total, [{ method: 'CASH', amount: 500 }]);
    expect(r.ok).toBe(true);
    expect(r.change).toBe(0);
  });

  it('computes change from cash tendered above the total', () => {
    const r = validatePosPayments(total, [{ method: 'CASH', amount: 600 }]);
    expect(r.ok).toBe(true);
    expect(r.change).toBe(100);
  });

  it('accepts a split cash + card payment covering the total', () => {
    const r = validatePosPayments(total, [
      { method: 'CASH', amount: 200 },
      { method: 'CARD', amount: 300 },
    ]);
    expect(r.ok).toBe(true);
    expect(r.paid).toBe(500);
  });

  it('rejects underpayment unless partial payments are allowed', () => {
    const strict = validatePosPayments(total, [{ method: 'CASH', amount: 400 }]);
    expect(strict.ok).toBe(false);
    expect(strict.error).toBe('UNDERPAID');
    const relaxed = validatePosPayments(total, [{ method: 'CASH', amount: 400 }], { allowPartial: true });
    expect(relaxed.ok).toBe(true);
    expect(relaxed.paid).toBe(400);
  });

  it('rejects unknown methods, empty lists and non-positive amounts', () => {
    expect(validatePosPayments(total, []).error).toBe('NO_PAYMENTS');
    expect(validatePosPayments(total, [{ method: 'BITCOIN' as never, amount: 500 }]).error).toBe('UNKNOWN_METHOD');
    expect(validatePosPayments(total, [{ method: 'CASH', amount: 0 }]).error).toBe('NON_POSITIVE_AMOUNT');
  });

  it('flags pending-only payments (offline card must never show as confirmed)', () => {
    const r = validatePosPayments(total, [{ method: 'CARD', amount: 500 }]);
    expect(r.ok).toBe(true);
    expect(r.pendingOnly).toBe(true);
    const cash = validatePosPayments(total, [{ method: 'CASH', amount: 500 }]);
    expect(cash.pendingOnly).toBe(false);
  });
});

describe('shift closing (cash ledger math)', () => {
  it('balances when actual equals expected', () => {
    const r = computeShiftClosing({ openingFloat: 5000, cashSales: 12000, cashRefunds: 500, withdrawals: 2000, actualClosing: 14500 });
    expect(r.expected).toBe(14500);
    expect(r.difference).toBe(0);
    expect(r.balanced).toBe(true);
  });

  it('reports a negative variance (cash short)', () => {
    const r = computeShiftClosing({ openingFloat: 5000, cashSales: 12000, cashRefunds: 500, withdrawals: 2000, actualClosing: 14300 });
    expect(r.difference).toBe(-200);
    expect(r.balanced).toBe(false);
  });

  it('reports a positive variance (cash over)', () => {
    const r = computeShiftClosing({ openingFloat: 0, cashSales: 1000, cashRefunds: 0, withdrawals: 0, actualClosing: 1050 });
    expect(r.difference).toBe(50);
  });
});

describe('cashier permission matrix (Phase 3 + Phase 19)', () => {
  it('CASHIER can sell but cannot touch refunds, stock or transfers', () => {
    expect(cashierCan('CASHIER', 'sell')).toBe(true);
    expect(cashierCan('CASHIER', 'process_return')).toBe(false);
    expect(cashierCan('CASHIER', 'adjust_stock')).toBe(false);
    expect(cashierCan('CASHIER', 'approve_transfer')).toBe(false);
    expect(cashierCan('CASHIER', 'cash_withdrawal')).toBe(false);
    expect(cashierCan('CASHIER', 'view_branch_reports')).toBe(false);
  });

  it('SUPERVISOR adds returns/voids but not stock or finance', () => {
    expect(cashierCan('SUPERVISOR', 'process_return')).toBe(true);
    expect(cashierCan('SUPERVISOR', 'void_transaction')).toBe(true);
    expect(cashierCan('SUPERVISOR', 'adjust_stock')).toBe(false);
    expect(cashierCan('SUPERVISOR', 'approve_transfer')).toBe(false);
    expect(cashierCan('SUPERVISOR', 'view_branch_reports')).toBe(false);
  });

  it('MANAGER covers every cashier capability', () => {
    for (const cap of CASHIER_CAPABILITIES.MANAGER) expect(cashierCan('MANAGER', cap)).toBe(true);
    expect(cashierCan('MANAGER', 'adjust_stock')).toBe(true);
    expect(cashierCan('MANAGER', 'approve_refund')).toBe(true);
  });

  it('unknown levels grant nothing', () => {
    expect(cashierCan('GHOST', 'sell')).toBe(false);
    expect(isCashierPermissionLevel('MANAGER')).toBe(true);
    expect(isCashierPermissionLevel('BOSS')).toBe(false);
  });
});

describe('payment method + reference generation', () => {
  it('accepts only approved payment methods', () => {
    expect(isPosPaymentMethod('CASH')).toBe(true);
    expect(isPosPaymentMethod('CARD')).toBe(true);
    expect(isPosPaymentMethod('BANK_TRANSFER')).toBe(true);
    expect(isPosPaymentMethod('CRYPTO')).toBe(false);
  });

  it('generates unique POS references with the POS prefix', () => {
    const a = newPosTransactionNumber();
    const b = newPosTransactionNumber();
    expect(a).toMatch(/^POS-\d{8}-[A-Z0-9]{6}$/);
    expect(a).not.toBe(b);
    expect(newPosRefundNumber()).toMatch(/^RFD-\d{8}-/);
    expect(newRetailReturnNumber()).toMatch(/^RTN-\d{8}-/);
    expect(newTransferNumber()).toMatch(/^TRF-\d{8}-/);
    expect(newPoNumber()).toMatch(/^PO-\d{8}-/);
  });
});

describe('barcode + hardware support surface', () => {
  it('guesses standard retail barcode formats from digit length', () => {
    expect(guessBarcodeFormat('5449000000996')).toBe('EAN_13');
    expect(guessBarcodeFormat('0611120001057')).toBe('EAN_13');
    expect(guessBarcodeFormat('12345670')).toBe('EAN_8');
    expect(guessBarcodeFormat('012345678901')).toBe('UPC_A');
    expect(guessBarcodeFormat('00123456789012')).toBe('GTIN_14');
    expect(guessBarcodeFormat('WMPC-QR-001')).toBe('CODE_128');
    expect(guessBarcodeFormat('')).toBe('OTHER');
  });

  it('documents a test + troubleshooting path for every hardware kind', () => {
    expect(HARDWARE_DEVICE_KINDS.length).toBeGreaterThanOrEqual(5);
    for (const kind of HARDWARE_DEVICE_KINDS) {
      const g = hardwareTestGuidance(kind);
      expect(g.check.length).toBeGreaterThan(10);
      expect(g.troubleshooting.length).toBeGreaterThan(0);
    }
  });
});
