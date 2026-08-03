"use client";

import { useEffect, useRef, useState } from "react";
import { useCart } from "@/lib/cart";
import { cn } from "@/lib/utils";
import type { Product } from "@/lib/products";

export function AddToCartButton({
  product,
  qty = 1,
  size = "md",
  className,
  children,
}: {
  product: Product;
  qty?: number;
  size?: "md" | "lg";
  className?: string;
  children?: React.ReactNode;
}) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    add(product.slug, qty);
    setAdded(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 1400);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={product.stock <= 0}
      aria-label={`Add ${product.name} to cart`}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full bg-ink font-semibold text-cream shadow-sm transition hover:bg-flame focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flame disabled:cursor-not-allowed disabled:opacity-50",
        size === "lg" ? "h-14 px-8 text-base" : "h-11 px-5 text-sm",
        added && "bg-pine hover:bg-pine",
        className
      )}
    >
      {added ? (
        <>
          <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
            <path
              fillRule="evenodd"
              d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.79 6.8-6.8a1 1 0 0 1 1.4 0Z"
              clipRule="evenodd"
            />
          </svg>
          Added!
        </>
      ) : (
        children ?? "Add to cart"
      )}
    </button>
  );
}
