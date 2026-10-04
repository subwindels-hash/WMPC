// ============================================================
// Stock-aware quantity limits.
//
// Previously the product page clamped the quantity stepper to
// `product.stock || 99`, so a product whose stock was unknown (null or
// undefined, as opposed to a genuine 0) let a customer select 99 units.
// We never invent availability: unknown stock permits exactly one unit
// and lets the server be the authority at checkout.
// ============================================================

/** Highest quantity a customer may select for a product. Pure (unit-tested). */
export function maxOrderableQty(stock: number | null | undefined): number {
  if (stock === null || stock === undefined || !Number.isFinite(stock)) return 1;
  return Math.max(0, Math.floor(stock));
}
