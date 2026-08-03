"use client";

import { useState } from "react";
import { AddToCartButton } from "./AddToCartButton";
import { QuantityPicker } from "./QuantityPicker";
import type { Product } from "@/lib/products";

export function BuyBox({ product }: { product: Product }) {
  const [qty, setQty] = useState(1);
  const lowStock = product.stock <= 10;

  return (
    <div className="rounded-3xl bg-white p-6 ring-1 ring-stone-900/5">
      <p
        className={
          lowStock
            ? "text-sm font-semibold text-flame"
            : "text-sm font-semibold text-pine"
        }
      >
        {lowStock
          ? `Only ${product.stock} left — order soon`
          : "In stock · ships within 24h"}
      </p>
      <div className="mt-4 flex items-center gap-3">
        <QuantityPicker value={qty} onChange={setQty} max={product.stock} />
        <AddToCartButton product={product} qty={qty} size="lg" className="flex-1">
          Add to cart
        </AddToCartButton>
      </div>
      <ul className="mt-5 space-y-2.5 text-sm text-ink-soft">
        <li className="flex items-center gap-2.5">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4.5 w-4.5 shrink-0 text-pine" aria-hidden="true">
            <path d="M1 8h13v8H1zM14 10h3l3 3v3h-3M5 19a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm10 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z" />
          </svg>
          Free shipping over $75 · $6.99 flat otherwise
        </li>
        <li className="flex items-center gap-2.5">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4.5 w-4.5 shrink-0 text-pine" aria-hidden="true">
            <path d="M4 4h11l3 4v11H4zM4 8h14M9 4v15" />
          </svg>
          30-day returns, no questions asked
        </li>
        <li className="flex items-center gap-2.5">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4.5 w-4.5 shrink-0 text-pine" aria-hidden="true">
            <path d="M12 2 3 6v6c0 5 3.8 8.4 9 10 5.2-1.6 9-5 9-10V6l-9-4Z" />
          </svg>
          Secure checkout · encrypted payments
        </li>
      </ul>
    </div>
  );
}
