/**
 * Shared streaming fallback for App Router `loading.tsx` boundaries.
 *
 * Server component — it ships zero client JavaScript, so the first byte of a
 * navigation can paint an accurate, CLS-safe placeholder while the route's
 * server work finishes. Every block has an explicit height (no content-sized
 * gaps), the container is `role="status"` for screen readers, and the
 * `animate-pulse` motion honours `prefers-reduced-motion` through the
 * platform's reduced-motion utilities.
 *
 * Variants match the three shells the site actually has: marketing/content
 * pages (default), the authenticated app shell with its sidebar (dashboard),
 * long-form content (article), and centred auth/checkout flows (form).
 */
import type { ReactElement } from 'react';

type Variant = 'default' | 'dashboard' | 'article' | 'form';

export interface RouteSkeletonProps {
  variant?: Variant;
  /** Announced by assistive tech while the real page streams in. */
  label?: string;
}

const block = 'animate-pulse rounded-lg bg-gray-200';

function DefaultSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label={label} className="mx-auto w-full max-w-7xl px-4 py-8">
      <div className={`${block} h-10 w-2/3 max-w-md`} />
      <div className={`${block} mt-4 h-4 w-1/2 max-w-lg`} />
      <div className={`${block} mt-6 h-56 w-full rounded-xl sm:h-72`} />
      <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={`${block} h-36 rounded-xl`} />
        ))}
      </div>
      <div className={`${block} mt-8 h-8 w-48`} />
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className={`${block} h-44 rounded-xl`} />
        ))}
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

function DashboardSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label={label} className="flex min-h-[60vh] w-full gap-6 p-4 lg:p-6">
      <div className="hidden w-56 shrink-0 space-y-3 lg:block">
        <div className={`${block} h-8 w-full`} />
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={`${block} h-6 w-3/4`} />
        ))}
      </div>
      <div className="min-w-0 flex-1 space-y-4">
        <div className={`${block} h-9 w-56`} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={`${block} h-28`} />
          ))}
        </div>
        <div className={`${block} h-72 w-full`} />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

function ArticleSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label={label} className="mx-auto w-full max-w-3xl px-4 py-10">
      <div className={`${block} h-9 w-5/6`} />
      <div className={`${block} mt-4 h-4 w-40`} />
      <div className={`${block} mt-6 h-56 w-full rounded-xl`} />
      <div className="mt-8 space-y-3">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className={`${block} h-4 ${i % 3 === 2 ? 'w-5/6' : 'w-full'}`} />
        ))}
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

function FormSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label={label} className="mx-auto w-full max-w-md px-4 py-16">
      <div className={`${block} h-8 w-40`} />
      <div className={`${block} mt-3 h-4 w-full`} />
      <div className="mt-8 space-y-4">
        <div className={`${block} h-11 w-full rounded-md`} />
        <div className={`${block} h-11 w-full rounded-md`} />
        <div className={`${block} h-11 w-full rounded-md`} />
        <div className={`${block} h-11 w-full rounded-md`} />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

const VARIANTS: Record<Variant, (props: { label: string }) => ReactElement> = {
  default: DefaultSkeleton,
  dashboard: DashboardSkeleton,
  article: ArticleSkeleton,
  form: FormSkeleton,
};

export default function RouteSkeleton({ variant = 'default', label = 'Loading page' }: RouteSkeletonProps) {
  const Variant = VARIANTS[variant] ?? VARIANTS.default;
  return <Variant label={label} />;
}
