'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useDispatch, useSelector } from 'react-redux';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { RootState } from '@/store';
import { useExclusiveMenu } from '@/lib/useExclusiveMenu';
import { fetchNotifications, markNotificationRead } from '@/store/session3Slices';
import { formatDate } from '@/lib/constants';
import MenuHeader from '@/components/layout/MenuHeader';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';

export default function NotificationBell() {
  const dispatch = useDispatch();
  const isAuthenticated = useIsAuthenticated();
  const { items, unread } = useSelector((state: RootState) => state.notifications);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Guest pages must not poll a protected endpoint: its 401 triggers the
    // session interceptor and unexpectedly redirects visitors to sign-in.
    if (!isAuthenticated) return;
    dispatch(fetchNotifications() as never);
    const interval = setInterval(() => dispatch(fetchNotifications() as never), 30000);
    return () => clearInterval(interval);
  }, [dispatch, isAuthenticated]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useExclusiveMenu('notifications', open, () => setOpen(false));

  useEffect(() => {
    if (!isAuthenticated) setOpen(false);
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <Link href="/login?redirect=%2Fnotification-center" aria-label="Sign in for notifications" className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900">
        <MarketplaceIcon name="bell" className="h-[18px] w-[18px] shrink-0" />
      </Link>
    );
  }

  return (
    <div className="relative inline-flex shrink-0 items-center" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
        aria-label="Notifications"
        aria-expanded={open}
      >
        <MarketplaceIcon name="bell" className="h-[18px] w-[18px] shrink-0" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Notifications"
          className="absolute right-0 top-full z-50 mt-2 max-h-96 w-[min(20rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl"
        >
          {/* The shared menu header: lockup centred, close control in the right
              track — the same treatment as every other WMPC menu. */}
          <MenuHeader
            title={unread > 0 ? `Notifications (${unread})` : 'Notifications'}
            onClose={() => setOpen(false)}
            closeLabel="Close notifications"
            tone="light"
          />
          {/* Only the list scrolls, so the header (and its close button) stays
              in reach however many notifications arrive. */}
          <div className="max-h-[20rem] overflow-y-auto">
          {items.length === 0 && <div className="p-6 text-center text-sm text-gray-500">No notifications</div>}
          {items.slice(0, 30).map((n) => (
            <button
              key={n.id}
              onClick={() => dispatch(markNotificationRead(n.id) as never)}
              className={`w-full text-left p-3 border-b border-gray-50 hover:bg-gray-50 transition-colors ${n.read_at ? 'opacity-60' : ''}`}
            >
              <div className="flex items-start gap-2">
                <span className="mt-0.5">{n.type === 'ORDER' ? '📦' : n.type === 'WALLET' ? '💰' : n.type === 'EVENT' ? '🎟️' : n.type === 'CHAT' ? '💬' : n.type === 'SUBSCRIPTION' ? '⭐' : n.type === 'FRAUD' ? '🚨' : n.type === 'DELIVERY' ? '🚚' : n.type === 'MARKETPLACE' ? '🤝' : n.type === 'INVOICE' ? '🧾' : '🔔'}</span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-gray-900 truncate">{n.title}</div>
                  {n.body && <div className="text-xs text-gray-600 line-clamp-2">{n.body}</div>}
                  <div className="text-[10px] text-gray-400 mt-0.5">{formatDate(n.created_at)}</div>
                </div>
              </div>
            </button>
          ))}
          </div>
        </div>
      )}
    </div>
  );
}
