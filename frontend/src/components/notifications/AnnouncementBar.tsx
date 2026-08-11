'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { usePathname } from 'next/navigation';

interface Announcement {
  id: number;
  title: string;
  message: string;
  icon?: string;
  cta_text?: string;
  cta_destination?: string;
  internal_url?: string;
  external_url?: string;
  priority: string;
  type: string;
  dismissible: boolean;
  rotation_seconds?: number;
  style?: Record<string, string>;
}

const LOCATION_BY_PATH: Record<string, string> = {
  '/': 'HOMEPAGE',
  '/store': 'MARKETPLACE',
  '/marketplace': 'MARKETPLACE',
  '/products': 'MARKETPLACE',
  '/checkout': 'CHECKOUT',
  '/dashboard': 'CUSTOMER_DASHBOARD',
  '/vendor': 'VENDOR_DASHBOARD',
};

function locationFor(path: string): string {
  if (path.startsWith('/vendor')) return 'VENDOR_DASHBOARD';
  if (path.startsWith('/dashboard/admin') || path.startsWith('/dashboard')) return 'CUSTOMER_DASHBOARD';
  if (path.startsWith('/products')) return 'PRODUCT_PAGE';
  if (path.startsWith('/checkout')) return 'CHECKOUT';
  return LOCATION_BY_PATH[path] ?? 'HOMEPAGE';
}

function priorityClasses(priority: string, type: string) {
  if (priority === 'CRITICAL_SYSTEM' || type === 'EMERGENCY_SYSTEM') return 'bg-red-600 text-white';
  if (priority === 'SECURITY') return 'bg-amber-600 text-white';
  if (type === 'PROMOTIONAL' || type === 'VENDOR_PROMOTION') return 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white';
  if (type === 'FEATURE_UPDATE') return 'bg-indigo-600 text-white';
  return 'bg-gray-900 text-white';
}

export default function AnnouncementBar() {
  const pathname = usePathname() || '/';
  const location = locationFor(pathname);
  const [items, setItems] = useState<Announcement[]>([]);
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState<Set<number>>(new Set());

  useEffect(() => {
    api.get('/announcements/bar', { params: { location } })
      .then((res) => setItems(res.data?.data ?? []))
      .catch(() => setItems([]));
  }, [location]);

  const visible = useMemo(() => items.filter((a) => !dismissed.has(a.id)), [items, dismissed]);

  useEffect(() => {
    if (visible.length <= 1) return;
    const rotation = visible[index]?.rotation_seconds ?? 6;
    const timer = setInterval(() => setIndex((i) => (i + 1) % visible.length), Math.max(3, rotation) * 1000);
    return () => clearInterval(timer);
  }, [visible, index]);

  useEffect(() => {
    if (!visible.length) return;
    const a = visible[Math.min(index, visible.length - 1)];
    if (!a) return;
    api.post(`/announcements/${a.id}/impression`, { location }).catch(() => undefined);
  }, [visible, index, location]);

  if (!visible.length) return null;
  const a = visible[Math.min(index, visible.length - 1)];
  const href = a.internal_url || a.cta_destination || a.external_url;
  const isExternal = Boolean(a.external_url);

  async function dismiss() {
    if (!a.dismissible) return;
    setDismissed((prev) => new Set(prev).add(a.id));
    await api.post(`/announcements/${a.id}/dismiss`).catch(() => undefined);
  }

  async function click() {
    await api.post(`/announcements/${a.id}/click`, { destination: href }).catch(() => undefined);
  }

  return (
    <div className={`${priorityClasses(a.priority, a.type)} px-4 py-2 text-sm`} role="region" aria-label="Announcement">
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-3 text-center">
        <span>{a.icon || (a.type === 'PROMOTIONAL' ? '🎉' : a.type === 'EMERGENCY_SYSTEM' ? '⚠️' : '📣')}</span>
        <div className="min-w-0 flex-1">
          <span className="font-semibold">{a.title}</span>
          {a.message && <span className="ml-2 hidden sm:inline truncate">{a.message}</span>}
        </div>
        {href && (isExternal ? (
          <a href={href} target="_blank" rel="noopener noreferrer" onClick={click} className="rounded bg-white/20 px-3 py-1 text-xs font-semibold hover:bg-white/30">
            {a.cta_text || 'Open'}
          </a>
        ) : (
          <Link href={href} onClick={click} className="rounded bg-white/20 px-3 py-1 text-xs font-semibold hover:bg-white/30">
            {a.cta_text || 'Open'}
          </Link>
        ))}
        {a.dismissible && (
          <button onClick={dismiss} aria-label="Dismiss announcement" className="rounded px-2 py-1 text-white/80 hover:bg-white/10">×</button>
        )}
      </div>
    </div>
  );
}
