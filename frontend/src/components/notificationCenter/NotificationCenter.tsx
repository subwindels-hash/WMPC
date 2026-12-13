'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import api from '@/lib/api';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import PushNotificationSettings from './PushNotificationSettings';

interface Notification {
  notification_id: number | string;
  title?: string;
  message?: string;
  workspace?: 'myLicenses' | 'sellerLicensing';
  priority?: string;
  is_read?: boolean;
  created_at?: string;
}

const PRIORITY_STYLES: Record<string, string> = {
  URGENT: 'bg-rose-100 text-rose-800',
  HIGH: 'bg-amber-100 text-amber-800',
  MED: 'bg-slate-100 text-slate-600',
  LOW: 'bg-slate-100 text-slate-500',
};

/**
 * Customer notification inbox. Notification data is private: guests get a
 * sign-in prompt and no request is made.
 */
export default function NotificationCenter() {
  const isAuthenticated = useIsAuthenticated();
  const [inbox, setInbox] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(false);
  const realtimeRevision = useRealtimeRevision('notification.');

  useEffect(() => {
    if (!isAuthenticated) {
      setInbox([]);
      return;
    }
    setLoading(true);
    api
      .get('/notification-center/inbox')
      .then((response) => setInbox(response.data?.data ?? []))
      .catch(() => setInbox([]))
      .finally(() => setLoading(false));
  }, [isAuthenticated, realtimeRevision]);

  const visible = useMemo(() => (filter === 'unread' ? inbox.filter((item) => !item.is_read) : inbox), [inbox, filter]);
  const unread = inbox.filter((item) => !item.is_read).length;

  if (!isAuthenticated) {
    return (
      <section className="rounded-2xl border border-primary-200 bg-white p-6 shadow-sm sm:flex sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Your notifications are private</h2>
          <p className="mt-1 max-w-xl text-xs leading-5 text-slate-600">
            Sign in to see order updates, delivery alerts, deal notifications and account messages. Notification content
            is never shown to signed-out visitors.
          </p>
        </div>
        <div className="mt-4 flex shrink-0 gap-2 sm:mt-0">
          <Link href="/login?redirect=/notification-center" className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">Sign in</Link>
          <Link href="/register" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50">Create account</Link>
        </div>
      </section>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Inbox</h2>
            <p className="mt-0.5 text-[11px] text-slate-500">{unread} unread of {inbox.length}</p>
          </div>
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'unread'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                className={`rounded-md px-3 py-1 text-[10px] font-bold capitalize transition ${filter === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {loading ? (
            <>
              <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
            </>
          ) : visible.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
              {filter === 'unread' ? 'You are all caught up — no unread notifications.' : 'No notifications yet. Order and account updates will appear here.'}
            </p>
          ) : (
            visible.map((item) => (
              <article key={item.notification_id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{item.title ?? 'Notification'}</h3>
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide ${PRIORITY_STYLES[item.priority ?? 'MED'] ?? PRIORITY_STYLES.MED}`}>
                      {item.priority ?? 'MED'}
                    </span>
                    {!item.is_read && <span className="rounded-full bg-primary-700 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-white">New</span>}
                  </div>
                </div>
                {item.message && <p className="mt-1.5 text-xs leading-5 text-slate-600">{item.message}</p>}
                {item.workspace==='myLicenses'&&<Link className="text-xs font-semibold text-orange-800 underline" href="/library/licenses">My Licenses →</Link>}
                {item.workspace==='sellerLicensing'&&<Link className="text-xs font-semibold text-orange-800 underline" href="/vendor/products/licensing">Product licensing →</Link>}
                {item.created_at && <p className="mt-2 text-[10px] text-slate-400">{new Date(item.created_at).toLocaleString()}</p>}
              </article>
            ))
          )}
        </div>
      </section>

      <aside className="space-y-4">
        <PushNotificationSettings />
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">Choose what you receive</h2>
          <p className="mt-1 text-xs leading-5 text-slate-600">
            Control order updates, delivery alerts, price drops and marketing messages from your profile preferences.
          </p>
          <Link href="/profile" className="mt-3 inline-block text-[11px] font-bold text-primary-700 hover:underline">Notification preferences →</Link>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-6 text-xs leading-5 text-slate-600 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">Need help?</h2>
          <p className="mt-1">Our support team can help with an order, refund or account question.</p>
          <Link href="/support" className="mt-3 inline-block font-bold text-primary-700 hover:underline">Contact support →</Link>
        </section>
      </aside>
    </div>
  );
}
