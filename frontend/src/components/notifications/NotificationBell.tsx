'use client';

import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchNotifications, markNotificationRead } from '@/store/session3Slices';
import { formatDate } from '@/lib/constants';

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
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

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
        <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto bg-white rounded-xl border border-gray-200 shadow-xl z-50">
          <div className="p-3 border-b border-gray-100 font-semibold text-sm text-gray-900">
            Notifications {unread > 0 && <span className="text-xs text-gray-500">({unread} unread)</span>}
          </div>
          {items.length === 0 && <div className="p-6 text-center text-sm text-gray-500">No notifications</div>}
          {items.slice(0, 30).map((n) => (
            <button
              key={n.id}
              onClick={() => dispatch(markNotificationRead(n.id) as never)}
              className={`w-full text-left p-3 border-b border-gray-50 hover:bg-gray-50 transition-colors ${n.read_at ? 'opacity-60' : ''}`}
            >
              <div className="flex items-start gap-2">
                <span className="mt-0.5">{n.type === 'ORDER' ? '📦' : n.type === 'WALLET' ? '💰' : n.type === 'EVENT' ? '🎟️' : n.type === 'CHAT' ? '💬' : n.type === 'SUBSCRIPTION' ? '⭐' : n.type === 'FRAUD' ? '🚨' : n.type === 'DELIVERY' ? '🚚' : n.type === 'MARKETPLACE' ? '🤝' : '🔔'}</span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-gray-900 truncate">{n.title}</div>
                  {n.body && <div className="text-xs text-gray-600 line-clamp-2">{n.body}</div>}
                  <div className="text-[10px] text-gray-400 mt-0.5">{formatDate(n.created_at)}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
