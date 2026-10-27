// Pure invoice calculation helpers — no Prisma, no I/O. Unit-tested.

export interface InvoiceLineInput {
  description: string;
  quantity: number;
  unit_price: number;
  discount_amount?: number;
  tax_rate?: number;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Compute invoice totals from line items. Pure + unit-tested.
 *
 * line amount = quantity * unit_price - discount_amount
 * subtotal    = Σ line amount
 * tax         = Σ (line amount * tax_rate / 100)
 * total       = subtotal + tax + fee
 */
export function computeInvoiceTotals(
  items: InvoiceLineInput[],
  overrides: { discountAmount?: number; taxAmount?: number; feeAmount?: number } = {},
): {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  feeAmount: number;
  totalAmount: number;
  items: Array<{ description: string; quantity: number; unit_price: number; discount_amount: number; tax_rate: number; amount: number }>;
} {
  const computed = items.map((item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unit_price);
    const discount = Number(item.discount_amount ?? 0);
    const taxRate = Number(item.tax_rate ?? 0);
    const lineAmount = round2(quantity * unitPrice - discount);
    return {
      description: item.description,
      quantity,
      unit_price: unitPrice,
      discount_amount: discount,
      tax_rate: taxRate,
      amount: lineAmount,
    };
  });

  const subtotal = round2(computed.reduce((sum, item) => sum + item.amount, 0));
  const discountAmount = overrides.discountAmount != null ? Number(overrides.discountAmount) : round2(computed.reduce((sum, item) => sum + item.discount_amount, 0));
  const taxAmount = overrides.taxAmount != null ? Number(overrides.taxAmount) : round2(computed.reduce((sum, item) => sum + (item.amount * item.tax_rate) / 100, 0));
  const feeAmount = overrides.feeAmount != null ? Number(overrides.feeAmount) : 0;
  const totalAmount = round2(subtotal + taxAmount + feeAmount);

  return { subtotal, discountAmount, taxAmount, feeAmount, totalAmount, items: computed };
}
