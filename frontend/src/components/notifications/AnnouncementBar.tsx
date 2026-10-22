'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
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
  // Promotional announcements are shared platform banners, not brand-action
  // buttons. Keep the orange brand palette available for actions while using
  // the same accessible silver treatment as the page heroes here.
  if (type === 'PROMOTIONAL' || type === 'VENDOR_PROMOTION' || type === 'FEATURE_UPDATE') {
    return 'border-b border-[#9CA3AF] wmpc-metallic-silver text-[#1F2937]';
  }
  return 'bg-gray-900 text-white';
}

export default function AnnouncementBar() {
  const pathname = usePathname() || '/';
  const location = locationFor(pathname);
  const [items, setItems] = useState<Announcement[]>([]);
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState<Set<number>>(new Set());
  const realtimeRevision = useRealtimeRevision('announcement.');

  useEffect(() => {
    api.get('/announcements/bar', { params: { location } })
      .then((res) => setItems(res.data?.data ?? []))
      .catch(() => setItems([]));
  }, [location, realtimeRevision]);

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
    if (!a || a.id < 1) return;
    api.post(`/announcements/${a.id}/impression`, { location }).catch(() => undefined);
  }, [visible, index, location]);

  if (!visible.length) return null;
  const a = visible[Math.min(index, visible.length - 1)];
  const href = a.internal_url || a.cta_destination || a.external_url;
  const isExternal = Boolean(a.external_url);
  const silverAnnouncement = a.type === 'PROMOTIONAL' || a.type === 'VENDOR_PROMOTION' || a.type === 'FEATURE_UPDATE';

  async function dismiss() {
    if (!a.dismissible) return;
    setDismissed((prev) => new Set(prev).add(a.id));
    if (a.id > 0) await api.post(`/announcements/${a.id}/dismiss`).catch(() => undefined);
  }

  async function click() {
    if (a.id > 0) await api.post(`/announcements/${a.id}/click`, { destination: href }).catch(() => undefined);
  }

  return (
    <div className={`${priorityClasses(a.priority, a.type)} px-3 py-2 text-xs sm:px-4`} role="region" aria-label="Announcement">
      <div className="mx-auto flex max-w-[1540px] items-center justify-center gap-2 text-center sm:gap-3">
        <span>{a.icon || (a.type === 'PROMOTIONAL' ? '🎉' : a.type === 'EMERGENCY_SYSTEM' ? '⚠️' : '📣')}</span>
        <div className="min-w-0 flex-1 truncate">
          <span className="font-bold">{a.title}</span>
          {a.message && <span className="ml-1.5 truncate sm:ml-2">{a.message}</span>}
        </div>
        {href && (isExternal ? (
          <a href={href} target="_blank" rel="noopener noreferrer" onClick={click} className="shrink-0 rounded-md bg-white px-3 py-1.5 text-[10px] font-extrabold text-primary-800 shadow-sm hover:bg-[#E5E7EB]">
            {a.cta_text || 'Open'}
          </a>
        ) : (
          <Link href={href} onClick={click} className="shrink-0 rounded-md bg-white px-3 py-1.5 text-[10px] font-extrabold text-primary-800 shadow-sm hover:bg-[#E5E7EB]">
            {a.cta_text || 'Open'}
          </Link>
        ))}
        {a.dismissible && (
          <button onClick={dismiss} aria-label="Dismiss announcement" className={`rounded px-2 py-1 ${silverAnnouncement ? 'text-[#1F2937]/80 hover:bg-black/10' : 'text-white/80 hover:bg-white/10'}`}>×</button>
        )}
      </div>
    </div>
  );
}
