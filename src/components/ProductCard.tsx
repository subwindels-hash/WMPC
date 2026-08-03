import Image from "next/image";
import Link from "next/link";
import { AddToCartButton } from "./AddToCartButton";
import { Rating } from "./Rating";
import { categoryLabel, type Product } from "@/lib/products";
import { cn, discountPercent, formatPrice } from "@/lib/utils";

export function ProductCard({
  product,
  className,
  priority = false,
}: {
  product: Product;
  className?: string;
  priority?: boolean;
}) {
  const discount = discountPercent(product.price, product.compareAtPrice);

  return (
    <Link
      href={`/products/${product.slug}`}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-stone-900/5 transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-stone-900/10",
        className
      )}
    >
      <div className="relative aspect-square overflow-hidden bg-sand">
        <Image
          src={product.image}
          alt={product.name}
          fill
          priority={priority}
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition duration-500 group-hover:scale-105"
        />
        <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {product.badge && (
            <span className="rounded-full bg-ink px-3 py-1 text-xs font-semibold text-cream">
              {product.badge}
            </span>
          )}
          {discount && (
            <span className="rounded-full bg-flame px-3 py-1 text-xs font-semibold text-white">
              −{discount}%
            </span>
          )}
        </div>
        <div className="absolute right-3 top-3">
          <AddToCartButton
            product={product}
            className="h-11 w-11 rounded-full px-0 opacity-0 shadow-lg transition group-hover:opacity-100"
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
          </AddToCartButton>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1 p-4 sm:p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">
          {product.vendor}
        </p>
        <h3 className="line-clamp-1 font-semibold leading-snug">{product.name}</h3>
        <Rating rating={product.rating} reviewCount={product.reviewCount} />
        <div className="mt-auto flex items-baseline gap-2 pt-1">
          <span className="text-lg font-bold">{formatPrice(product.price)}</span>
          {product.compareAtPrice && (
            <span className="text-sm text-ink-soft line-through">
              {formatPrice(product.compareAtPrice)}
            </span>
          )}
        </div>
        <p className="text-xs text-ink-soft">
          {categoryLabel(product.category)}
        </p>
      </div>
    </Link>
  );
}
