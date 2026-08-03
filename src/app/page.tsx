import Image from "next/image";
import Link from "next/link";
import { NewsletterForm } from "@/components/NewsletterForm";
import { ProductCard } from "@/components/ProductCard";
import { categories, getBestSellers, getFeatured } from "@/lib/products";

export default function HomePage() {
  const featured = getFeatured();
  const bestSellers = getBestSellers(4);

  return (
    <>
      {/* ============ HERO ============ */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-24 h-80 w-80 rounded-full bg-flame/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-amber-200/40 blur-3xl"
        />
        <div className="container-x relative grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-stone-900/10 bg-white px-4 py-1.5 text-xs font-semibold tracking-wide text-ink-soft">
              <span className="h-2 w-2 rounded-full bg-pine" />
              40+ independent vendors · one marketplace
            </p>
            <h1 className="mt-6 font-display text-5xl font-black leading-[1.05] tracking-tight sm:text-6xl lg:text-[68px]">
              Everything you love,
              <br />
              from makers{" "}
              <span className="relative inline-block text-flame">
                you trust
                <svg
                  viewBox="0 0 120 12"
                  aria-hidden="true"
                  className="absolute -bottom-1 left-0 w-full text-flame/60"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M2 9C30 3 70 2 118 7"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
              </span>
              .
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-ink-soft">
              WMPC connects you directly with small studios and workshops —
              every product is made in limited runs, packed with care, and
              backed by real humans.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/products"
                className="inline-flex h-14 items-center rounded-full bg-flame px-8 text-base font-semibold text-white shadow-lg shadow-flame/25 transition hover:bg-flame-deep"
              >
                Shop best sellers
              </Link>
              <Link
                href="/products?category=home-living"
                className="inline-flex h-14 items-center rounded-full border border-stone-900/15 bg-white px-8 text-base font-semibold text-ink transition hover:border-ink"
              >
                Browse the market
              </Link>
            </div>
            <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-4">
              {[
                ["50k+", "orders shipped"],
                ["4.8★", "average rating"],
                ["30-day", "easy returns"],
              ].map(([value, label]) => (
                <div key={label}>
                  <dt className="sr-only">{label}</dt>
                  <dd className="font-display text-2xl font-black">{value}</dd>
                  <dd className="text-sm text-ink-soft">{label}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Hero visual */}
          <div className="relative mx-auto w-full max-w-lg lg:max-w-none">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[2.5rem] shadow-2xl shadow-stone-900/20 sm:aspect-[5/5.4]">
              <Image
                src="/images/hero.jpg"
                alt="Curated goods from independent makers on WMPC Market"
                fill
                priority
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-cover"
              />
            </div>

            {/* Floating card: headphones */}
            <div className="absolute -left-4 top-8 hidden w-44 animate-bounce rounded-3xl bg-white p-3 shadow-xl shadow-stone-900/15 ring-1 ring-stone-900/5 sm:block lg:-left-10 [animation-duration:5s]">
              <div className="relative aspect-square overflow-hidden rounded-2xl bg-sand">
                <Image
                  src="/images/products/headphones.jpg"
                  alt=""
                  fill
                  sizes="176px"
                  className="object-cover"
                />
              </div>
              <p className="mt-2 text-xs font-bold">Aurora Headphones</p>
              <p className="text-xs text-ink-soft">$189 · Northwind Audio</p>
            </div>

            {/* Floating card: candles */}
            <div className="absolute -right-3 bottom-10 hidden w-40 rounded-3xl bg-white p-3 shadow-xl shadow-stone-900/15 ring-1 ring-stone-900/5 sm:block lg:-right-6 [animation:bounce_6s_infinite]">
              <div className="relative aspect-square overflow-hidden rounded-2xl bg-sand">
                <Image
                  src="/images/products/candles.jpg"
                  alt=""
                  fill
                  sizes="160px"
                  className="object-cover"
                />
              </div>
              <p className="mt-2 text-xs font-bold">Amber Candles</p>
              <p className="text-xs text-ink-soft">$46 · Sage &amp; Stone</p>
            </div>

            {/* Rating chip */}
            <div className="absolute -bottom-4 left-6 flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-cream shadow-xl">
              <span aria-hidden="true" className="text-flame">★★★★★</span>
              4.8 from 9,000+ reviews
            </div>
          </div>
        </div>
      </section>

      {/* ============ CATEGORIES ============ */}
      <section className="container-x mt-6 sm:mt-10">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-display text-3xl font-black tracking-tight sm:text-4xl">
              Shop by category
            </h2>
            <p className="mt-1 text-ink-soft">
              Five aisles, one marketplace.
            </p>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/products?category=${cat.id}`}
              className={`group relative aspect-[4/5] overflow-hidden rounded-3xl ${cat.tint} ring-1 ring-stone-900/10 transition hover:-translate-y-1 hover:shadow-xl hover:shadow-stone-900/10`}
            >
              <Image
                src={cat.image}
                alt={cat.label}
                fill
                sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
                className="object-cover opacity-80 mix-blend-multiply transition duration-500 group-hover:scale-105 group-hover:opacity-95"
              />
              <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-ink/60 to-transparent p-4 pt-12">
                <p className="text-sm font-bold text-white sm:text-base">{cat.label}</p>
                <p className="hidden text-xs text-white/80 sm:block">{cat.blurb}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ============ FEATURED ============ */}
      <section className="container-x mt-16 sm:mt-20">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-flame">
              Hand-picked
            </p>
            <h2 className="mt-1 font-display text-3xl font-black tracking-tight sm:text-4xl">
              Fresh from the market
            </h2>
          </div>
          <Link
            href="/products"
            className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-ink underline-offset-4 hover:text-flame hover:underline sm:inline-flex"
          >
            View all products
            <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {featured.map((product, i) => (
            <ProductCard key={product.slug} product={product} priority={i < 2} />
          ))}
        </div>
      </section>

      {/* ============ MARKETPLACE BANNER ============ */}
      <section className="container-x mt-16 sm:mt-20">
        <div className="grid overflow-hidden rounded-[2.5rem] bg-ink text-cream lg:grid-cols-2">
          <div className="relative min-h-64 lg:min-h-full">
            <Image
              src="/images/products/coffee-set.jpg"
              alt="Hand-thrown pour-over set from Kiln & Clay"
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
          <div className="flex flex-col justify-center gap-5 p-8 sm:p-12 lg:p-16">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-flame">
              The marketplace difference
            </p>
            <h2 className="font-display text-3xl font-black leading-tight tracking-tight sm:text-4xl">
              Small studios. Real humans. Zero middlemen.
            </h2>
            <p className="max-w-md leading-relaxed text-cream/70">
              Every seller on WMPC is reviewed by our curation team. When you
              buy, your money goes straight to the maker — most orders ship
              within 24 hours, from the studio that made it.
            </p>
            <ul className="space-y-2.5 text-sm">
              {[
                "Every vendor verified & vetted",
                "Direct-from-studio shipping",
                "Chat with the actual maker",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-pine/20 text-pine">
                    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3 w-3" aria-hidden="true">
                      <path
                        fillRule="evenodd"
                        d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.79 6.8-6.8a1 1 0 0 1 1.4 0Z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <Link
              href="/products?category=home-living"
              className="inline-flex h-13 w-fit items-center rounded-full bg-flame px-7 text-sm font-semibold text-white transition hover:bg-flame-deep"
            >
              Meet the makers
            </Link>
          </div>
        </div>
      </section>

      {/* ============ BEST SELLERS ============ */}
      <section className="container-x mt-16 sm:mt-20">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-flame">
              Most loved
            </p>
            <h2 className="mt-1 font-display text-3xl font-black tracking-tight sm:text-4xl">
              Best sellers
            </h2>
          </div>
          <Link
            href="/products?sort=rating"
            className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-ink underline-offset-4 hover:text-flame hover:underline sm:inline-flex"
          >
            Top rated
            <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {bestSellers.map((product) => (
            <ProductCard key={product.slug} product={product} />
          ))}
        </div>
      </section>

      {/* ============ VALUE PROPS ============ */}
      <section className="container-x mt-16 sm:mt-20">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
          {[
            {
              icon: (
                <path d="M1 8h13v8H1zM14 10h3l3 3v3h-3M5 19a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm10 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z" />
              ),
              title: "Free shipping",
              text: "On all U.S. orders over $75, no code needed.",
            },
            {
              icon: (
                <path d="M4 4h11l3 4v11H4zM4 8h14M9 4v15" />
              ),
              title: "30-day returns",
              text: "Changed your mind? Send it back, no questions.",
            },
            {
              icon: (
                <path d="M12 2 3 6v6c0 5 3.8 8.4 9 10 5.2-1.6 9-5 9-10V6l-9-4Zm-3 10 2 2 4-4" />
              ),
              title: "Secure checkout",
              text: "Encrypted payments with all major cards.",
            },
            {
              icon: (
                <path d="M12 21s-7.5-4.6-9.5-9A5.3 5.3 0 0 1 12 6.5 5.3 5.3 0 0 1 21.5 12c-2 4.4-9.5 9-9.5 9Z" />
              ),
              title: "Support makers",
              text: "Up to 92% of every purchase goes to the creator.",
            },
          ].map(({ icon, title, text }) => (
            <div
              key={title}
              className="rounded-3xl bg-white p-6 ring-1 ring-stone-900/5"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-7 w-7 text-flame"
                aria-hidden="true"
              >
                {icon}
              </svg>
              <h3 className="mt-4 font-bold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ============ NEWSLETTER ============ */}
      <section className="container-x mt-16 sm:mt-20">
        <div className="rounded-[2.5rem] bg-sand px-6 py-12 text-center sm:px-12 sm:py-16">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-flame">
            New drops weekly
          </p>
          <h2 className="mx-auto mt-2 max-w-xl font-display text-3xl font-black tracking-tight sm:text-4xl">
            Get first pick when makers drop new goods
          </h2>
          <p className="mx-auto mt-3 max-w-md text-ink-soft">
            One email a week. Early access, maker stories, and members-only
            pricing. No spam, ever.
          </p>
          <NewsletterForm />
        </div>
      </section>
    </>
  );
}
