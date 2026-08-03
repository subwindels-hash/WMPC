import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-x py-24 text-center sm:py-32">
      <p className="font-display text-7xl font-black text-flame">404</p>
      <h1 className="mt-4 font-display text-3xl font-black tracking-tight sm:text-4xl">
        This shelf is empty
      </h1>
      <p className="mx-auto mt-3 max-w-md text-ink-soft">
        The page or product you&apos;re looking for doesn&apos;t exist — but the market
        is full of other good things.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <Link
          href="/products"
          className="inline-flex h-12 items-center rounded-full bg-flame px-7 text-sm font-semibold text-white transition hover:bg-flame-deep"
        >
          Browse products
        </Link>
        <Link
          href="/"
          className="inline-flex h-12 items-center rounded-full border border-stone-900/15 bg-white px-7 text-sm font-semibold text-ink transition hover:border-ink"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
