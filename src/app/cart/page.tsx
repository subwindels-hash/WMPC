"use client";

import Image from "next/image";
import Link from "next/link";
import { QuantityPicker } from "@/components/QuantityPicker";
import {
  FREE_SHIPPING_THRESHOLD,
  totalsFor,
  useCart,
} from "@/lib/cart";
import { getProduct } from "@/lib/products";
import { formatPrice } from "@/lib/utils";

export default function CartPage() {
  const { lines, subtotal, setQty, remove } = useCart();
  const { shipping, tax, total } = totalsFor(subtotal);
  const remaining = FREE_SHIPPING_THRESHOLD - subtotal;

  return (
    <div className="container-x py-10 sm:py-14">
      <h1 className="font-display text-4xl font-black tracking-tight sm:text-5xl">
        Your cart
      </h1>
      <p className="mt-2 text-ink-soft">
        {lines.length === 0
          ? "Nothing here yet."
          : `${lines.reduce((n, l) => n + l.qty, 0)} item${
              lines.reduce((n, l) => n + l.qty, 0) === 1 ? "" : "s"
            } from ${new Set(lines.map((l) => getProduct(l.slug)?.vendor)).size} makers`}
      </p>

      {lines.length === 0 ? (
        <div className="mx-auto max-w-sm py-24 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sand text-3xl">
            🛍️
          </div>
          <h2 className="mt-5 font-display text-2xl font-black">
            Your cart is empty
          </h2>
          <p className="mt-2 text-sm text-ink-soft">
            Discover independent makers and goods worth loving.
          </p>
          <Link
            href="/products"
            className="mt-6 inline-flex h-12 items-center rounded-full bg-ink px-6 text-sm font-semibold text-cream transition hover:bg-flame"
          >
            Start shopping
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
          {/* Lines */}
          <ul className="divide-y divide-stone-900/10 rounded-3xl bg-white px-5 ring-1 ring-stone-900/5 sm:px-7">
            {lines.map((line) => {
              const product = getProduct(line.slug);
              if (!product) return null;
              return (
                <li key={line.slug} className="flex gap-5 py-6">
                  <Link
                    href={`/products/${product.slug}`}
                    className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-sand sm:h-28 sm:w-28"
                  >
                    <Image
                      src={product.image}
                      alt={product.name}
                      fill
                      sizes="112px"
                      className="object-cover transition hover:scale-105"
                    />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">
                          {product.vendor}
                        </p>
                        <Link
                          href={`/products/${product.slug}`}
                          className="line-clamp-2 font-semibold leading-snug hover:text-flame"
                        >
                          {product.name}
                        </Link>
                      </div>
                      <span className="shrink-0 font-bold">
                        {formatPrice(product.price * line.qty)}
                      </span>
                    </div>
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3">
                      <QuantityPicker
                        value={line.qty}
                        onChange={(qty) => setQty(line.slug, qty)}
                        max={Math.min(99, product.stock)}
                      />
                      <div className="flex items-center gap-4">
                        <span className="text-sm text-ink-soft">
                          {formatPrice(product.price)} each
                        </span>
                        <button
                          type="button"
                          onClick={() => remove(line.slug)}
                          className="text-sm font-semibold text-ink-soft underline-offset-4 transition hover:text-flame hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Summary */}
          <aside className="h-fit rounded-3xl bg-white p-6 ring-1 ring-stone-900/5 sm:p-7">
            <h2 className="font-display text-xl font-black">Order summary</h2>

            {remaining > 0 ? (
              <p className="mt-4 rounded-2xl bg-sand px-4 py-3 text-xs text-ink-soft">
                Add <span className="font-bold text-ink">{formatPrice(remaining)}</span> more
                to unlock <span className="font-bold text-ink">free shipping</span>.
              </p>
            ) : (
              <p className="mt-4 rounded-2xl bg-pine/10 px-4 py-3 text-xs font-bold text-pine">
                🎉 Free shipping unlocked!
              </p>
            )}

            <dl className="mt-5 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-soft">Subtotal</dt>
                <dd className="font-semibold">{formatPrice(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-soft">Shipping</dt>
                <dd className="font-semibold">
                  {shipping === 0 ? (
                    <span className="text-pine">Free</span>
                  ) : (
                    formatPrice(shipping)
                  )}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-soft">Estimated tax</dt>
                <dd className="font-semibold">{formatPrice(tax)}</dd>
              </div>
              <div className="flex justify-between border-t border-dashed border-stone-900/15 pt-3 text-base font-bold">
                <dt>Total</dt>
                <dd>{formatPrice(total)}</dd>
              </div>
            </dl>

            <Link
              href="/checkout"
              className="mt-6 flex h-13 items-center justify-center rounded-full bg-flame text-sm font-semibold text-white shadow-lg shadow-flame/25 transition hover:bg-flame-deep"
            >
              Proceed to checkout
            </Link>
            <Link
              href="/products"
              className="mt-2 flex h-11 items-center justify-center rounded-full text-sm font-semibold text-ink underline-offset-4 transition hover:text-flame hover:underline"
            >
              Continue shopping
            </Link>
            <p className="mt-4 text-center text-xs text-ink-soft">
              Secure checkout · 30-day returns
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
