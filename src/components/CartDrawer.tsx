"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import {
  FREE_SHIPPING_THRESHOLD,
  totalsFor,
  useCart,
} from "@/lib/cart";
import { getProduct } from "@/lib/products";
import { formatPrice } from "@/lib/utils";
import { QuantityPicker } from "./QuantityPicker";

export function CartDrawer() {
  const {
    lines,
    subtotal,
    drawerOpen,
    closeDrawer,
    setQty,
    remove,
  } = useCart();

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawerOpen, closeDrawer]);

  const { shipping, total } = totalsFor(subtotal);
  const remaining = FREE_SHIPPING_THRESHOLD - subtotal;

  return (
    <div
      className={drawerOpen ? "fixed inset-0 z-50" : "pointer-events-none fixed inset-0 z-50"}
      aria-hidden={!drawerOpen}
      inert={!drawerOpen}
    >
      {/* Overlay */}
      <div
        onClick={closeDrawer}
        className={`absolute inset-0 bg-ink/40 backdrop-blur-[2px] transition-opacity duration-300 ${
          drawerOpen ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-cream shadow-2xl transition-transform duration-300 ease-out ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-stone-900/10 px-5 py-4">
          <h2 className="font-display text-xl font-bold">
            Your cart{" "}
            <span className="text-sm font-medium text-ink-soft">
              ({lines.reduce((n, l) => n + l.qty, 0)})
            </span>
          </h2>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition hover:bg-stone-900/5 hover:text-ink"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-5 w-5" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Free shipping progress */}
        <div className="border-b border-stone-900/10 px-5 py-3">
          {remaining > 0 ? (
            <p className="text-xs text-ink-soft">
              You&apos;re <span className="font-semibold text-ink">{formatPrice(remaining)}</span> away
              from free shipping
            </p>
          ) : (
            <p className="text-xs font-semibold text-pine">
              🎉 You&apos;ve unlocked free shipping!
            </p>
          )}
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-200">
            <div
              className="h-full rounded-full bg-flame transition-all duration-500"
              style={{
                width: `${Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100)}%`,
              }}
            />
          </div>
        </div>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-sand text-3xl">
              🛍️
            </div>
            <p className="font-display text-xl font-bold">Your cart is empty</p>
            <p className="text-sm text-ink-soft">
              Discover independent makers and goods worth loving.
            </p>
            <Link
              href="/products"
              onClick={closeDrawer}
              className="mt-2 inline-flex h-12 items-center rounded-full bg-ink px-6 text-sm font-semibold text-cream transition hover:bg-flame"
            >
              Start shopping
            </Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-stone-900/5 overflow-y-auto px-5">
              {lines.map((line) => {
                const product = getProduct(line.slug);
                if (!product) return null;
                return (
                  <li key={line.slug} className="flex gap-4 py-4">
                    <Link
                      href={`/products/${product.slug}`}
                      onClick={closeDrawer}
                      className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-sand"
                    >
                      <Image
                        src={product.image}
                        alt={product.name}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium uppercase tracking-wide text-ink-soft">
                            {product.vendor}
                          </p>
                          <Link
                            href={`/products/${product.slug}`}
                            onClick={closeDrawer}
                            className="line-clamp-2 text-sm font-semibold leading-snug hover:text-flame"
                          >
                            {product.name}
                          </Link>
                        </div>
                        <button
                          type="button"
                          onClick={() => remove(line.slug)}
                          aria-label={`Remove ${product.name} from cart`}
                          className="text-ink-soft transition hover:text-flame"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
                            <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-9 0 1 12a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1l1-12" />
                          </svg>
                        </button>
                      </div>
                      <div className="mt-auto flex items-center justify-between pt-2">
                        <QuantityPicker
                          value={line.qty}
                          onChange={(qty) => setQty(line.slug, qty)}
                          max={Math.min(99, product.stock)}
                          className="h-9"
                        />
                        <span className="text-sm font-bold">
                          {formatPrice(product.price * line.qty)}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-stone-900/10 px-5 py-4">
              <div className="flex items-center justify-between text-sm text-ink-soft">
                <span>Subtotal</span>
                <span className="font-semibold text-ink">{formatPrice(subtotal)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-sm text-ink-soft">
                <span>Shipping</span>
                <span className="font-semibold text-ink">
                  {shipping === 0 ? "Free" : formatPrice(shipping)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-dashed border-stone-900/15 pt-2 text-base font-bold">
                <span>Total</span>
                <span>{formatPrice(total)}</span>
              </div>
              <Link
                href="/checkout"
                onClick={closeDrawer}
                className="mt-4 flex h-13 items-center justify-center rounded-full bg-ink py-3.5 text-sm font-semibold text-cream transition hover:bg-flame"
              >
                Checkout · {formatPrice(total)}
              </Link>
              <Link
                href="/cart"
                onClick={closeDrawer}
                className="mt-2 flex h-11 items-center justify-center rounded-full text-sm font-semibold text-ink underline-offset-4 transition hover:text-flame hover:underline"
              >
                View full cart
              </Link>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
