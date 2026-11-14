'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const TABS = [
  { href: '/dashboard/barcode-studio', label: 'Overview' },
  { href: '/dashboard/barcode-studio/barcode', label: 'Barcode Generator' },
  { href: '/dashboard/barcode-studio/qr', label: 'QR Codes' },
  { href: '/dashboard/barcode-studio/labels', label: 'Label Designer' },
  { href: '/dashboard/barcode-studio/shipping', label: 'Shipping Labels' },
  { href: '/dashboard/barcode-studio/business-cards', label: 'Business Cards' },
  { href: '/dashboard/barcode-studio/bulk', label: 'Bulk Generation' },
  { href: '/dashboard/barcode-studio/library', label: 'Templates & History' },
  { href: '/dashboard/barcode-studio/api', label: 'API & Integration' },
];

/**
 * Shared chrome for every Barcode & Label Studio page: title, honest
 * one-line provenance, and the studio's own sub-navigation (the sidebar
 * entry links to the hub only — the tabs keep the sidebar short).
 */
export default function StudioShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-[#1a4f8b]">WINDELS Barcode &amp; Label Studio</p>
        <h1 className="text-2xl font-bold text-neutral-900">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-3xl text-sm text-neutral-600">{subtitle}</p> : null}
      </div>
      <nav className="flex flex-wrap gap-1 border-b border-neutral-200 pb-px" aria-label="Studio tools">
        {TABS.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`rounded-t-md px-3 py-2 text-sm ${
                active
                  ? 'border-b-2 border-[#1a4f8b] font-semibold text-[#1a4f8b]'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      <div>{children}</div>
    </div>
  );
}
