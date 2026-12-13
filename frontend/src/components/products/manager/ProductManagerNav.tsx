'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/vendor/products', label: 'Overview', icon: '📊', exact: true },
  { href: '/vendor/products/new', label: 'Add New Product', icon: '➕' },
  { href: '/vendor/products/licensing', label: 'Licensing', icon: '🔑' },
  { href: '/vendor/products/media', label: 'Media Library', icon: '🖼️' },
  { href: '/vendor/products/inventory', label: 'Inventory & Warehouses', icon: '📦' },
  { href: '/vendor/products/bulk', label: 'Bulk Import / Export', icon: '📥' },
  { href: '/vendor/products/promotions', label: 'Pricing & Promotions', icon: '🏷️' },
  { href: '/vendor/products/analytics', label: 'Product Analytics', icon: '📈' },
  { href: '/vendor/products/reviews', label: 'Reviews & Ratings', icon: '⭐' },
];

export default function ProductManagerNav() {
  const pathname = usePathname() ?? '';
  return (
    <nav aria-label="Product management" className="flex gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {LINKS.map((l) => {
        const active = l.exact ? pathname === l.href : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
              active
                ? 'border-[#c54300] bg-[#c54300] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-[#c54300] hover:text-[#c54300]'
            }`}
          >
            <span aria-hidden>{l.icon}</span>{l.label}
          </Link>
        );
      })}
    </nav>
  );
}
