'use client';

/**
 * Session 5 — SEO JSON-LD structured data (Step 46).
 * Renders a <script type="application/ld+json"> tag for rich results. Used on
 * product detail (Product + AggregateRating + Offer) and event pages (Event).
 */
export default function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  const payload = Array.isArray(data) ? data : [data];
  return (
    <>
      {payload.map((obj, i) => (
        <script
          key={i}
          type="application/ld+json"
          // Product titles/descriptions can be supplier-provided. Escape tag
          // openings so strings cannot terminate this script during SSR.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(obj).replace(/</g, '\\u003c') }}
        />
      ))}
    </>
  );
}
