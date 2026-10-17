'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import PublicFeaturePage from './PublicFeaturePage';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

/**
 * Public shell for transactional service pages (services, flights, calling,
 * social-media services, gift cards). Guests see a professional explanation
 * of the service with a sign-in call to action; signed-in customers see the
 * live workspace. Account data is never requested for guests.
 */
export default function ServiceAccessGate({
  path,
  title,
  description,
  children,
}: {
  path: string;
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  const isAuthenticated = useIsAuthenticated();

  if (isAuthenticated) {
    return (
      <PublicFeaturePage path={path} title={title} description={description}>
        {children}
      </PublicFeaturePage>
    );
  }

  return (
    <PublicFeaturePage
      path={path}
      title={title}
      description={description}
      actions={
        <>
          <Link href={`/login?redirect=${encodeURIComponent(path)}`} className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-primary-100">
            Sign in to continue
          </Link>
          <Link href="/register" className="rounded-lg bg-white/10 px-5 py-2.5 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20">
            Create a free account
          </Link>
        </>
      }
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Your account keeps this private and secure</h2>
        <p className="mt-2 max-w-2xl text-xs leading-6 text-slate-600">
          Sign in to order services, track fulfilment and manage payments from your account. Prices, availability and
          order history are private to you and are never shown to signed-out visitors.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ['🔒', 'Secure account', 'Orders and payment details are protected by your account.'],
            ['📦', 'Order tracking', 'Follow every order from payment to fulfilment in one place.'],
            ['🛡️', 'Order support', 'Review the applicable return, refund and dispute policies before ordering.'],
          ].map(([icon, heading, copy]) => (
            <div key={heading} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <span className="text-xl" aria-hidden="true">{icon}</span>
              <h3 className="mt-2 text-xs font-extrabold text-slate-900">{heading}</h3>
              <p className="mt-1 text-[11px] leading-5 text-slate-600">{copy}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Need help choosing?</h2>
          <p className="mt-1 text-xs text-slate-600">Our support team can help you find the right service or provider.</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 sm:mt-0">
          <Link href="/help" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50">Help centre</Link>
          <Link href="/contact" className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">Contact us</Link>
        </div>
      </section>
    </PublicFeaturePage>
  );
}
