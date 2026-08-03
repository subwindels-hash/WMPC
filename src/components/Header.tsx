"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/lib/cart";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/products", label: "Shop All" },
  { href: "/products?category=electronics", label: "Electronics" },
  { href: "/products?category=fashion", label: "Fashion" },
  { href: "/products?category=home-living", label: "Home & Living" },
  { href: "/products?category=beauty-wellness", label: "Beauty" },
  { href: "/products?category=sports-outdoors", label: "Sports" },
];

export function Header() {
  const { count, openDrawer } = useCart();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (href: string) => {
    const [path, query] = href.split("?");
    if (pathname !== path) return false;
    if (!query) return pathname === "/products";
    const cat = new URLSearchParams(query).get("category");
    return new URLSearchParams(pathname.split("?")[1] ?? "").get("category") === cat;
  };

  return (
    <>
      {/* Announcement bar (scrolls away) */}
      <div className="bg-ink text-cream">
        <p className="container-x flex h-9 items-center justify-center gap-2 text-center text-xs font-medium tracking-wide sm:text-[13px]">
          <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 text-flame" aria-hidden="true">
            <path
              fillRule="evenodd"
              d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.79 6.8-6.8a1 1 0 0 1 1.4 0Z"
              clipRule="evenodd"
            />
          </svg>
          Free U.S. shipping on orders over $75 · 30-day easy returns
        </p>
      </div>

      {/* Main bar (sticky) */}
      <div className="sticky top-0 z-40 border-b border-stone-900/10 bg-cream/90 backdrop-blur-md">
        <div className="container-x flex h-16 items-center gap-4 sm:h-[72px] sm:gap-6">
          {/* Mobile menu toggle */}
          <button
            type="button"
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink transition hover:bg-stone-900/5 lg:hidden"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="h-5 w-5"
              aria-hidden="true"
            >
              {menuOpen ? (
                <path d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>

          {/* Logo */}
          <Link href="/" className="flex items-baseline gap-1.5" aria-label="WMPC Market home">
            <span className="font-display text-2xl font-black tracking-tight sm:text-[28px]">
              WMPC
            </span>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-flame">
              Market
            </span>
          </Link>

          {/* Desktop nav */}
          <nav className="ml-2 hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-full px-3.5 py-2 text-sm font-medium transition",
                  isActive(item.href)
                    ? "bg-ink text-cream"
                    : "text-ink-soft hover:bg-stone-900/5 hover:text-ink"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Search (desktop) */}
          <form
            action="/products"
            role="search"
            className="ml-auto hidden min-w-0 flex-1 max-w-xs md:block"
          >
            <label className="relative block">
              <span className="sr-only">Search products</span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                name="q"
                placeholder="Search the market…"
                className="h-11 w-full rounded-full border border-stone-900/10 bg-white pl-11 pr-4 text-sm outline-none transition placeholder:text-ink-soft/70 focus:border-flame focus:ring-2 focus:ring-flame/30"
              />
            </label>
          </form>

          {/* Cart */}
          <button
            type="button"
            onClick={openDrawer}
            className="relative ml-auto flex h-11 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-cream transition hover:bg-flame md:ml-0"
            aria-label={`Open cart, ${count} items`}
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M3 4h1.6l1.4 8.2a1.4 1.4 0 0 0 1.4 1.2h6.6a1.4 1.4 0 0 0 1.4-1.1L17 7H5.2" />
              <circle cx="8.3" cy="16.6" r="1.1" fill="currentColor" stroke="none" />
              <circle cx="14.3" cy="16.6" r="1.1" fill="currentColor" stroke="none" />
            </svg>
            <span className="hidden sm:inline">Cart</span>
            {count > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-flame px-1 text-[11px] font-bold text-white ring-2 ring-cream">
                {count}
              </span>
            )}
          </button>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="border-t border-stone-900/10 bg-cream px-4 pb-6 pt-4 lg:hidden">
            <form action="/products" role="search" className="mb-4">
              <label className="relative block">
                <span className="sr-only">Search products</span>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  name="q"
                  placeholder="Search the market…"
                  className="h-11 w-full rounded-full border border-stone-900/10 bg-white pl-11 pr-4 text-sm outline-none transition placeholder:text-ink-soft/70 focus:border-flame focus:ring-2 focus:ring-flame/30"
                />
              </label>
            </form>
            <nav className="flex flex-col" aria-label="Mobile">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "rounded-xl px-3 py-3 text-base font-medium transition",
                    isActive(item.href)
                      ? "bg-ink text-cream"
                      : "text-ink hover:bg-stone-900/5"
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        )}
      </div>
    </>
  );
}
