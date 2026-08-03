import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BuyBox } from "@/components/BuyBox";
import { ProductCard } from "@/components/ProductCard";
import { Rating } from "@/components/Rating";
import {
  categoryLabel,
  getProduct,
  getRelated,
  products,
} from "@/lib/products";
import { discountPercent, formatPrice } from "@/lib/utils";

export const dynamicParams = false;

export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product) return { title: "Product not found" };
  return {
    title: product.name,
    description: product.tagline,
    openGraph: {
      images: [{ url: product.image }],
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product) notFound();

  const discount = discountPercent(product.price, product.compareAtPrice);
  const related = getRelated(product);

  return (
    <div className="container-x py-8 sm:py-12">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="text-sm text-ink-soft">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="transition hover:text-ink">
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link
              href={`/products?category=${product.category}`}
              className="transition hover:text-ink"
            >
              {categoryLabel(product.category)}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="font-medium text-ink" aria-current="page">
            {product.name}
          </li>
        </ol>
      </nav>

      <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-14">
        {/* Image */}
        <div className="lg:sticky lg:top-32 lg:self-start">
          <div className="relative aspect-square overflow-hidden rounded-[2.5rem] bg-sand ring-1 ring-stone-900/5">
            <Image
              src={product.image}
              alt={product.name}
              fill
              priority
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover"
            />
            <div className="absolute left-4 top-4 flex flex-col items-start gap-1.5">
              {product.badge && (
                <span className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-cream">
                  {product.badge}
                </span>
              )}
              {discount && (
                <span className="rounded-full bg-flame px-3.5 py-1.5 text-xs font-semibold text-white">
                  Save {discount}%
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Info */}
        <div>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full bg-sand px-3 py-1 text-xs font-bold uppercase tracking-wide text-ink">
              {categoryLabel(product.category)}
            </span>
            <span className="text-ink-soft">
              Sold by{" "}
              <span className="font-semibold text-ink">{product.vendor}</span>
              <span className="text-ink-soft"> · {product.vendorCity}</span>
            </span>
          </p>

          <h1 className="mt-4 font-display text-4xl font-black tracking-tight sm:text-5xl">
            {product.name}
          </h1>
          <p className="mt-2 text-lg text-ink-soft">{product.tagline}</p>

          <div className="mt-4">
            <Rating rating={product.rating} reviewCount={product.reviewCount} />
          </div>

          <div className="mt-6 flex items-baseline gap-3">
            <span className="font-display text-4xl font-black">
              {formatPrice(product.price)}
            </span>
            {product.compareAtPrice && (
              <span className="text-lg text-ink-soft line-through">
                {formatPrice(product.compareAtPrice)}
              </span>
            )}
            {discount && (
              <span className="rounded-full bg-pine/10 px-3 py-1 text-xs font-bold text-pine">
                You save {formatPrice(product.compareAtPrice! - product.price)}
              </span>
            )}
          </div>

          <p className="mt-6 leading-relaxed text-ink-soft">
            {product.description}
          </p>

          <ul className="mt-6 space-y-2.5">
            {product.highlights.map((h) => (
              <li key={h} className="flex items-start gap-2.5 text-sm">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-pine/10 text-pine">
                  <svg viewBox="0 0 20 20" fill="currentColor" className="h-3 w-3" aria-hidden="true">
                    <path
                      fillRule="evenodd"
                      d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.79 6.8-6.8a1 1 0 0 1 1.4 0Z"
                      clipRule="evenodd"
                    />
                  </svg>
                </span>
                {h}
              </li>
            ))}
          </ul>

          <div className="mt-8">
            <BuyBox product={product} />
          </div>

          <div className="mt-8 rounded-3xl bg-sand p-6">
            <p className="text-sm font-bold">About {product.vendor}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
              {product.vendor} is a verified WMPC vendor based in{" "}
              {product.vendorCity}. Every order ships directly from their
              studio, and you can reach the maker directly with questions.
            </p>
          </div>
        </div>
      </div>

      {/* Related */}
      <section className="mt-16 sm:mt-20">
        <h2 className="font-display text-2xl font-black tracking-tight sm:text-3xl">
          You might also like
        </h2>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {related.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      </section>
    </div>
  );
}
