'use client';

import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { useExclusiveMenu } from '@/lib/useExclusiveMenu';
import { fetchNotifications, markNotificationRead } from '@/store/session3Slices';
import { formatDate } from '@/lib/constants';
import MenuHeader from '@/components/layout/MenuHeader';

export default function NotificationBell() {
  const dispatch = useDispatch();
  const { items, unread } = useSelector((state: RootState) => state.notifications);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dispatch(fetchNotifications() as never);
    const interval = setInterval(() => dispatch(fetchNotifications() as never), 30000);
    return () => clearInterval(interval);
  }, [dispatch]);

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

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="relative p-2 rounded-lg hover:bg-gray-100 transition-colors"
        aria-label="Notifications"
      >
        🔔
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 bg-rose-500 text-white text-[10px] font-bold rounded-full min-w-[1.1rem] h-[1.1rem] flex items-center justify-center px-1">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Notifications"
          className="absolute right-0 mt-2 z-50 w-80 max-h-96 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl"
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
