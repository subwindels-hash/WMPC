import Link from "next/link";
import { categories } from "@/lib/products";

const COMPANY = [
  { href: "#", label: "About WMPC" },
  { href: "#", label: "Sell on WMPC" },
  { href: "#", label: "Careers" },
  { href: "#", label: "Press" },
];

const SUPPORT = [
  { href: "#", label: "Help Center" },
  { href: "#", label: "Shipping & Returns" },
  { href: "#", label: "Order Tracking" },
  { href: "#", label: "Contact Us" },
];

const PAYMENTS = ["Visa", "Mastercard", "Amex", "PayPal", "Apple Pay"];

export function Footer() {
  return (
    <footer className="mt-20 bg-ink text-cream">
      <div className="container-x grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-black tracking-tight">WMPC</span>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-flame">
              Market
            </span>
          </p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-cream/70">
            The web marketplace for independent makers. Thousands of
            hand-picked goods, shipped from small studios worldwide.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {PAYMENTS.map((p) => (
              <span
                key={p}
                className="rounded-md border border-cream/15 px-2 py-1 text-[11px] font-semibold text-cream/70"
              >
                {p}
              </span>
            ))}
          </div>
        </div>

        <nav aria-label="Shop">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cream/50">
            Shop
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <Link href="/products" className="text-cream/80 transition hover:text-flame">
                All products
              </Link>
            </li>
            {categories.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/products?category=${c.id}`}
                  className="text-cream/80 transition hover:text-flame"
                >
                  {c.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Company">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cream/50">
            Company
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {COMPANY.map((l) => (
              <li key={l.label}>
                <Link href={l.href} className="text-cream/80 transition hover:text-flame">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Support">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cream/50">
            Support
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {SUPPORT.map((l) => (
              <li key={l.label}>
                <Link href={l.href} className="text-cream/80 transition hover:text-flame">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t border-cream/10">
        <div className="container-x flex flex-col items-center justify-between gap-2 py-5 text-xs text-cream/50 sm:flex-row">
          <p>© 2026 WMPC Market, Inc. All rights reserved.</p>
          <p>
            Built with care for independent makers ·{" "}
            <span className="text-cream/70">Demo storefront</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
