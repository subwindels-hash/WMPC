"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ProductCard } from "./ProductCard";
import {
  categories,
  filterProducts,
  type SortKey,
} from "@/lib/products";
import { cn } from "@/lib/utils";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "featured", label: "Featured" },
  { key: "price-asc", label: "Price: Low to High" },
  { key: "price-desc", label: "Price: High to Low" },
  { key: "rating", label: "Top Rated" },
];

export function Catalog() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const category = searchParams.get("category") ?? "all";
  const sortParam = searchParams.get("sort") ?? "featured";
  const sort: SortKey = SORTS.some((s) => s.key === sortParam)
    ? (sortParam as SortKey)
    : "featured";

  const [query, setQuery] = useState(q);

  const results = useMemo(
    () => filterProducts(query || q, category, sort),
    [query, q, category, sort]
  );

  function updateParams(next: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value === null || value === "" || value === "all") params.delete(key);
      else params.set(key, value);
    }
    const str = params.toString();
    router.replace(str ? `/products?${str}` : "/products", { scroll: false });
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    updateParams({ q: query.trim() });
  }

  const activeCategory = categories.find((c) => c.id === category);

  return (
    <div>
      {/* Filter bar */}
      <div className="sticky top-16 z-30 border-b border-stone-900/10 bg-cream/90 py-4 backdrop-blur-md sm:top-[72px]">
        <div className="container-x flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <form onSubmit={handleSearch} role="search" className="lg:w-72">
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
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search products, vendors…"
                className="h-11 w-full rounded-full border border-stone-900/10 bg-white pl-11 pr-4 text-sm outline-none transition placeholder:text-ink-soft/70 focus:border-flame focus:ring-2 focus:ring-flame/30"
              />
            </label>
          </form>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => updateParams({ category: "all" })}
              className={cn(
                "shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition",
                category === "all"
                  ? "bg-ink text-cream"
                  : "bg-white text-ink-soft ring-1 ring-stone-900/10 hover:text-ink"
              )}
            >
              All
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => updateParams({ category: c.id })}
                className={cn(
                  "shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition",
                  category === c.id
                    ? "bg-ink text-cream"
                    : "bg-white text-ink-soft ring-1 ring-stone-900/10 hover:text-ink"
                )}
              >
                {c.label}
              </button>
            ))}
            <label className="sr-only" htmlFor="sort">
              Sort products
            </label>
            <select
              id="sort"
              value={sort}
              onChange={(e) => updateParams({ sort: e.target.value })}
              className="ml-auto h-10 shrink-0 cursor-pointer rounded-full border border-stone-900/10 bg-white px-4 text-sm font-semibold text-ink outline-none transition focus:border-flame"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="container-x py-8">
        <p className="text-sm text-ink-soft">
          {activeCategory && (
            <span className="font-semibold text-ink">{activeCategory.label} · </span>
          )}
          {results.length} product{results.length === 1 ? "" : "s"}
          {q && (
            <>
              {" "}
              for “<span className="font-semibold text-ink">{q}</span>”
            </>
          )}
        </p>

        {results.length === 0 ? (
          <div className="mx-auto max-w-sm py-24 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sand text-3xl">
              🔎
            </div>
            <h2 className="mt-5 font-display text-2xl font-black">
              Nothing found
            </h2>
            <p className="mt-2 text-sm text-ink-soft">
              We couldn&apos;t find anything matching your search. Try a different
              term or browse the whole market.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                updateParams({ q: null, category: "all" });
              }}
              className="mt-6 inline-flex h-12 items-center rounded-full bg-ink px-6 text-sm font-semibold text-cream transition hover:bg-flame"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
            {results.map((product, i) => (
              <ProductCard key={product.slug} product={product} priority={i < 4} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
