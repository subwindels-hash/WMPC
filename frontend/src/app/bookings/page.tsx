'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import api from '@/lib/api';

interface Appointment {
  id: number;
  product?: { name?: string } | null;
  product_id: number;
  slot_start: string;
  slot_end: string;
  timezone?: string;
  status: string;
  meeting_url?: string | null;
}

export default function BookingsPage() {
  const isAuthenticated = useIsAuthenticated();
  const [upcoming, setUpcoming] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    setLoading(true);
    api
      .get('/appointments/my/upcoming')
      .then((response) => setUpcoming(response.data?.data ?? []))
      .catch(() => setUpcoming([]))
      .finally(() => setLoading(false));
  }, [isAuthenticated]);

  return (
    <PublicFeaturePage
      path="/bookings"
      actions={
        <>
          <Link href="/services" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-primary-100">Browse services</Link>
          <Link href="/help" className="rounded-lg bg-white/10 px-5 py-2.5 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20">Booking help</Link>
        </>
      }
    >
      <section className="grid gap-4 sm:grid-cols-3">
        {[
          ['🗓️', 'Choose a time', 'See real availability in your local timezone and book in seconds.'],
          ['🔔', 'Stay reminded', 'Calendar invites and reminders keep you and your provider aligned.'],
          ['🔄', 'Reschedule easily', 'Move or cancel an appointment within the provider’s policy.'],
        ].map(([icon, title, copy]) => (
          <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <span className="text-2xl" aria-hidden="true">{icon}</span>
            <h2 className="mt-2 text-sm font-extrabold">{title}</h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">{copy}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">Your upcoming appointments</h2>
          {isAuthenticated && <Link href="/orders" className="text-[11px] font-bold text-primary-700 hover:underline">Order history →</Link>}
        </div>
        {!isAuthenticated ? (
          <div className="mt-4 rounded-xl border border-primary-200 bg-primary-50 p-4 text-sm text-primary-900">
            <strong className="font-extrabold">Sign in to see your bookings.</strong>{' '}
            <Link href="/login?redirect=/bookings" className="font-bold underline">Sign in</Link> or{' '}
            <Link href="/register" className="font-bold underline">create a free account</Link>.
          </div>
        ) : loading ? (
          <div className="mt-4 h-20 animate-pulse rounded-xl bg-slate-100" />
        ) : upcoming.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            No upcoming appointments. Book a service to get started.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {upcoming.map((appointment) => (
              <article key={appointment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {appointment.product?.name ?? `Booking #${appointment.product_id}`}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {new Date(appointment.slot_start).toLocaleString()} – {new Date(appointment.slot_end).toLocaleTimeString()}
                    {appointment.timezone ? ` · ${appointment.timezone}` : ''} · {appointment.status.replace(/_/g, ' ')}
                  </p>
                </div>
                {appointment.meeting_url && (
                  <a href={appointment.meeting_url} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-primary-700 px-3 py-1.5 text-[10px] font-bold text-white hover:bg-primary-700">
                    Join meeting
                  </a>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </PublicFeaturePage>
  );
}
