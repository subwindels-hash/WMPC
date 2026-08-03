"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { totalsFor, useCart } from "@/lib/cart";
import { createOrder } from "@/lib/orders";
import { getProduct } from "@/lib/products";
import { cn, formatPrice } from "@/lib/utils";

type FormState = {
  email: string;
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  postal: string;
  country: string;
  card: string;
  expiry: string;
  cvc: string;
};

const INITIAL: FormState = {
  email: "",
  firstName: "",
  lastName: "",
  address: "",
  city: "",
  postal: "",
  country: "United States",
  card: "",
  expiry: "",
  cvc: "",
};

const COUNTRIES = [
  "United States",
  "Canada",
  "United Kingdom",
  "Nigeria",
  "Germany",
  "France",
  "Australia",
  "Other",
];

export default function CheckoutPage() {
  const router = useRouter();
  const { lines, subtotal, clear } = useCart();
  const [form, setForm] = useState<FormState>(INITIAL);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [placing, setPlacing] = useState(false);

  const { shipping, tax, total } = totalsFor(subtotal);

  function set<K extends keyof FormState>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function validate(): boolean {
    const next: Partial<Record<keyof FormState, string>> = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      next.email = "Enter a valid email address.";
    if (form.firstName.trim().length < 2) next.firstName = "Required.";
    if (form.lastName.trim().length < 2) next.lastName = "Required.";
    if (form.address.trim().length < 5) next.address = "Enter a street address.";
    if (form.city.trim().length < 2) next.city = "Required.";
    if (form.postal.trim().length < 3) next.postal = "Required.";
    const digits = form.card.replace(/\s/g, "");
    if (!/^\d{15,16}$/.test(digits)) next.card = "Enter a valid card number.";
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(form.expiry))
      next.expiry = "MM/YY";
    if (!/^\d{3,4}$/.test(form.cvc)) next.cvc = "3–4 digits.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (lines.length === 0) return;
    if (!validate()) return;
    setPlacing(true);

    // Simulate payment processing
    setTimeout(() => {
      const order = createOrder({
        items: lines,
        customer: {
          email: form.email.trim(),
          name: `${form.firstName.trim()} ${form.lastName.trim()}`,
          address: form.address.trim(),
          city: form.city.trim(),
          postal: form.postal.trim(),
          country: form.country,
        },
        cardLast4: form.card.replace(/\s/g, "").slice(-4),
      });
      clear();
      router.push(`/order/${order.id}`);
    }, 900);
  }

  function formatCard(value: string): string {
    const digits = value.replace(/\D/g, "").slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
  }

  function formatExpiry(value: string): string {
    const digits = value.replace(/\D/g, "").slice(0, 4);
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }

  const inputClass = (invalid?: string) =>
    cn(
      "h-12 w-full rounded-2xl border bg-white px-4 text-sm outline-none transition placeholder:text-ink-soft/50 focus:ring-2",
      invalid
        ? "border-flame focus:border-flame focus:ring-flame/25"
        : "border-stone-900/10 focus:border-flame focus:ring-flame/25"
    );

  if (lines.length === 0 && !placing) {
    return (
      <div className="container-x py-24 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sand text-3xl">
          🧾
        </div>
        <h1 className="mt-5 font-display text-3xl font-black">
          Nothing to check out
        </h1>
        <p className="mt-2 text-ink-soft">
          Your cart is empty — add something you love first.
        </p>
        <Link
          href="/products"
          className="mt-6 inline-flex h-12 items-center rounded-full bg-ink px-6 text-sm font-semibold text-cream transition hover:bg-flame"
        >
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <div className="container-x py-10 sm:py-14">
      <h1 className="font-display text-4xl font-black tracking-tight sm:text-5xl">
        Checkout
      </h1>
      <p className="mt-2 text-ink-soft">
        Secure encrypted checkout · no account required
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {/* Contact */}
          <section className="rounded-3xl bg-white p-6 ring-1 ring-stone-900/5 sm:p-7">
            <h2 className="font-display text-xl font-black">1 · Contact</h2>
            <div className="mt-4">
              <label htmlFor="email" className="mb-1.5 block text-sm font-semibold">
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                className={inputClass(errors.email)}
              />
              {errors.email && (
                <p className="mt-1.5 text-xs font-medium text-flame">{errors.email}</p>
              )}
            </div>
          </section>

          {/* Shipping */}
          <section className="rounded-3xl bg-white p-6 ring-1 ring-stone-900/5 sm:p-7">
            <h2 className="font-display text-xl font-black">2 · Shipping</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="firstName" className="mb-1.5 block text-sm font-semibold">
                  First name
                </label>
                <input
                  id="firstName"
                  autoComplete="given-name"
                  value={form.firstName}
                  onChange={(e) => set("firstName", e.target.value)}
                  className={inputClass(errors.firstName)}
                />
                {errors.firstName && (
                  <p className="mt-1.5 text-xs font-medium text-flame">{errors.firstName}</p>
                )}
              </div>
              <div>
                <label htmlFor="lastName" className="mb-1.5 block text-sm font-semibold">
                  Last name
                </label>
                <input
                  id="lastName"
                  autoComplete="family-name"
                  value={form.lastName}
                  onChange={(e) => set("lastName", e.target.value)}
                  className={inputClass(errors.lastName)}
                />
                {errors.lastName && (
                  <p className="mt-1.5 text-xs font-medium text-flame">{errors.lastName}</p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="address" className="mb-1.5 block text-sm font-semibold">
                  Street address
                </label>
                <input
                  id="address"
                  autoComplete="street-address"
                  placeholder="123 Maker Lane, Apt 4"
                  value={form.address}
                  onChange={(e) => set("address", e.target.value)}
                  className={inputClass(errors.address)}
                />
                {errors.address && (
                  <p className="mt-1.5 text-xs font-medium text-flame">{errors.address}</p>
                )}
              </div>
              <div>
                <label htmlFor="city" className="mb-1.5 block text-sm font-semibold">
                  City
                </label>
                <input
                  id="city"
                  autoComplete="address-level2"
                  value={form.city}
                  onChange={(e) => set("city", e.target.value)}
                  className={inputClass(errors.city)}
                />
                {errors.city && (
                  <p className="mt-1.5 text-xs font-medium text-flame">{errors.city}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="postal" className="mb-1.5 block text-sm font-semibold">
                    ZIP / Postal
                  </label>
                  <input
                    id="postal"
                    autoComplete="postal-code"
                    value={form.postal}
                    onChange={(e) => set("postal", e.target.value)}
                    className={inputClass(errors.postal)}
                  />
                  {errors.postal && (
                    <p className="mt-1.5 text-xs font-medium text-flame">{errors.postal}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="country" className="mb-1.5 block text-sm font-semibold">
                    Country
                  </label>
                  <select
                    id="country"
                    value={form.country}
                    onChange={(e) => set("country", e.target.value)}
                    className={inputClass()}
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </section>

          {/* Payment */}
          <section className="rounded-3xl bg-white p-6 ring-1 ring-stone-900/5 sm:p-7">
            <h2 className="font-display text-xl font-black">3 · Payment</h2>
            <div className="mt-4 grid gap-4">
              <div>
                <label htmlFor="card" className="mb-1.5 block text-sm font-semibold">
                  Card number
                </label>
                <div className="relative">
                  <input
                    id="card"
                    inputMode="numeric"
                    autoComplete="cc-number"
                    placeholder="4242 4242 4242 4242"
                    value={form.card}
                    onChange={(e) => set("card", formatCard(e.target.value))}
                    className={inputClass(errors.card)}
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[11px] font-bold uppercase tracking-wide text-ink-soft/50">
                    {form.card.replace(/\s/g, "").startsWith("4") ? "Visa" : "Card"}
                  </span>
                </div>
                {errors.card && (
                  <p className="mt-1.5 text-xs font-medium text-flame">{errors.card}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="expiry" className="mb-1.5 block text-sm font-semibold">
                    Expiry
                  </label>
                  <input
                    id="expiry"
                    inputMode="numeric"
                    autoComplete="cc-exp"
                    placeholder="MM/YY"
                    value={form.expiry}
                    onChange={(e) => set("expiry", formatExpiry(e.target.value))}
                    className={inputClass(errors.expiry)}
                  />
                  {errors.expiry && (
                    <p className="mt-1.5 text-xs font-medium text-flame">{errors.expiry}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="cvc" className="mb-1.5 block text-sm font-semibold">
                    CVC
                  </label>
                  <input
                    id="cvc"
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    placeholder="123"
                    value={form.cvc}
                    onChange={(e) => set("cvc", e.target.value.replace(/\D/g, "").slice(0, 4))}
                    className={inputClass(errors.cvc)}
                  />
                  {errors.cvc && (
                    <p className="mt-1.5 text-xs font-medium text-flame">{errors.cvc}</p>
                  )}
                </div>
              </div>
            </div>
            <p className="mt-4 flex items-center gap-2 rounded-2xl bg-sand px-4 py-3 text-xs text-ink-soft">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-pine" aria-hidden="true">
                <path d="M12 2 3 6v6c0 5 3.8 8.4 9 10 5.2-1.6 9-5 9-10V6l-9-4Z" />
              </svg>
              This is a demo — no real payment is processed. Use any card format
              you like.
            </p>
          </section>
        </div>

        {/* Summary */}
        <aside className="h-fit rounded-3xl bg-white p-6 ring-1 ring-stone-900/5 sm:p-7">
          <h2 className="font-display text-xl font-black">Order summary</h2>
          <ul className="mt-4 space-y-3">
            {lines.map((line) => {
              const product = getProduct(line.slug);
              if (!product) return null;
              return (
                <li key={line.slug} className="flex items-center gap-3">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-sand">
                    <Image
                      src={product.image}
                      alt=""
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                    <span className="absolute -right-0 -top-0 flex h-5 min-w-5 items-center justify-center rounded-bl-lg bg-ink px-1 text-[10px] font-bold text-cream">
                      {line.qty}
                    </span>
                  </div>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {product.name}
                  </span>
                  <span className="text-sm font-semibold">
                    {formatPrice(product.price * line.qty)}
                  </span>
                </li>
              );
            })}
          </ul>
          <dl className="mt-5 space-y-2.5 border-t border-dashed border-stone-900/15 pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-soft">Subtotal</dt>
              <dd className="font-semibold">{formatPrice(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-soft">Shipping</dt>
              <dd className="font-semibold">
                {shipping === 0 ? <span className="text-pine">Free</span> : formatPrice(shipping)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-soft">Estimated tax</dt>
              <dd className="font-semibold">{formatPrice(tax)}</dd>
            </div>
            <div className="flex justify-between text-base font-bold">
              <dt>Total</dt>
              <dd>{formatPrice(total)}</dd>
            </div>
          </dl>
          <button
            type="submit"
            disabled={placing || lines.length === 0}
            className="mt-6 flex h-13 w-full items-center justify-center gap-2 rounded-full bg-flame text-sm font-semibold text-white shadow-lg shadow-flame/25 transition hover:bg-flame-deep disabled:cursor-not-allowed disabled:opacity-60"
          >
            {placing ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Processing…
              </>
            ) : (
              <>Pay {formatPrice(total)}</>
            )}
          </button>
          <p className="mt-3 text-center text-xs text-ink-soft">
            🔒 Encrypted · Demo checkout, no real charge
          </p>
        </aside>
      </form>
    </div>
  );
}
