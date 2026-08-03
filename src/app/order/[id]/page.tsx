"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatDate, getOrder, type Order } from "@/lib/orders";
import { formatPrice } from "@/lib/utils";

export default function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [id, setId] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    params.then(({ id }) => {
      if (cancelled) return;
      setId(id);
      setOrder(getOrder(id) ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [params]);

  if (order === undefined) {
    return (
      <div className="container-x py-32 text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-stone-300 border-t-flame" />
      </div>
    );
  }

  if (order === null) {
    return (
      <div className="container-x py-24 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sand text-3xl">
          🧾
        </div>
        <h1 className="mt-5 font-display text-3xl font-black">Order not found</h1>
        <p className="mt-2 text-ink-soft">
          We couldn&apos;t find order <span className="font-semibold text-ink">{id}</span>{" "}
          in this browser. Orders are stored locally on your device.
        </p>
        <Link
          href="/products"
          className="mt-6 inline-flex h-12 items-center rounded-full bg-ink px-6 text-sm font-semibold text-cream transition hover:bg-flame"
        >
          Back to shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="container-x py-10 sm:py-16">
      <div className="mx-auto max-w-2xl">
        {/* Success header */}
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-pine/10">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-8 w-8 text-pine" aria-hidden="true">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <h1 className="mt-5 font-display text-4xl font-black tracking-tight sm:text-5xl">
            Thank you, {order.customer.name.split(" ")[0]}!
          </h1>
          <p className="mt-3 text-ink-soft">
            Your order is confirmed. A receipt is on its way to{" "}
            <span className="font-semibold text-ink">{order.customer.email}</span>.
          </p>
          <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-sm font-semibold ring-1 ring-stone-900/10">
            Order <span className="text-flame">{order.id}</span>
            <span aria-hidden="true">·</span>
            {formatDate(order.createdAt)}
          </p>
        </div>

        {/* Receipt */}
        <div className="mt-8 overflow-hidden rounded-[2rem] bg-white ring-1 ring-stone-900/5">
          <div className="border-b border-dashed border-stone-900/15 px-6 py-4 sm:px-8">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink-soft">
              Items · {order.items.reduce((n, i) => n + i.qty, 0)}
            </p>
          </div>
          <ul className="divide-y divide-stone-900/5 px-6 sm:px-8">
            {order.items.map((item) => (
              <li key={item.slug} className="flex items-center gap-4 py-4">
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-sand">
                  <Image
                    src={item.image}
                    alt={item.name}
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{item.name}</p>
                  <p className="text-xs text-ink-soft">
                    {item.vendor} · Qty {item.qty}
                  </p>
                </div>
                <span className="font-semibold">
                  {formatPrice(item.price * item.qty)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="space-y-2 border-t border-dashed border-stone-900/15 px-6 py-5 text-sm sm:px-8">
            <div className="flex justify-between">
              <dt className="text-ink-soft">Subtotal</dt>
              <dd className="font-semibold">{formatPrice(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-soft">Shipping</dt>
              <dd className="font-semibold">
                {order.shipping === 0 ? (
                  <span className="text-pine">Free</span>
                ) : (
                  formatPrice(order.shipping)
                )}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-soft">Estimated tax</dt>
              <dd className="font-semibold">{formatPrice(order.tax)}</dd>
            </div>
            <div className="flex justify-between border-t border-stone-900/15 pt-3 text-base font-bold">
              <dt>Total</dt>
              <dd>{formatPrice(order.total)}</dd>
            </div>
          </dl>
        </div>

        {/* Shipping info */}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-3xl bg-white p-6 ring-1 ring-stone-900/5">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink-soft">
              Ships to
            </p>
            <p className="mt-2 text-sm font-semibold">{order.customer.name}</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
              {order.customer.address}
              <br />
              {order.customer.city}, {order.customer.postal}
              <br />
              {order.customer.country}
            </p>
          </div>
          <div className="rounded-3xl bg-white p-6 ring-1 ring-stone-900/5">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink-soft">
              Payment
            </p>
            <p className="mt-2 text-sm font-semibold">Card ending ···· {order.cardLast4}</p>
            <p className="mt-1 text-sm text-ink-soft">
              Paid {formatPrice(order.total)} — status:{" "}
              <span className="font-semibold text-pine">Paid</span>
            </p>
            <p className="mt-3 rounded-xl bg-sand px-3 py-2 text-xs text-ink-soft">
              Demo order — stored locally in this browser only.
            </p>
          </div>
        </div>

        <div className="mt-8 flex justify-center gap-3">
          <Link
            href="/products"
            className="inline-flex h-12 items-center rounded-full bg-ink px-7 text-sm font-semibold text-cream transition hover:bg-flame"
          >
            Keep shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
