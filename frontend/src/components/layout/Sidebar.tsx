'use client';

import { Fragment, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import { usePathname } from 'next/navigation';
import Link from 'next/link';

interface NavItem {
  label: string;
  href: string;
  icon: string;
  /** Items sharing a group are listed together under its heading. */
  group?: string;
}

const navItemsByRole: Record<string, NavItem[]> = {
  SUPER_ADMIN: [
    { label: 'Dashboard', href: '/dashboard/super-admin', icon: '📊' },
    // ── Visitor Intelligence (six surfaces; Configuration is Super Admin only) ──
    { label: 'Visitor Analytics', href: '/dashboard/super-admin/visitor-analytics', icon: '📈' },
    { label: 'Live Visitor Map', href: '/dashboard/super-admin/visitor-map', icon: '🗺️' },
    { label: "Who's Online", href: '/dashboard/super-admin/who-online', icon: '👁️' },
    { label: 'Traffic Sources', href: '/dashboard/super-admin/traffic-sources', icon: '🚦' },
    { label: 'Visitor Reports', href: '/dashboard/super-admin/visitor-reports', icon: '📋' },
    { label: 'Analytics Configuration', href: '/dashboard/super-admin/analytics-configuration', icon: '📐' },
    { label: 'Operations', href: '/dashboard/admin/operations', icon: '🩺' },
    { label: 'License management', href: '/dashboard/admin/licensing', icon: '🔑' },
    { label: 'Product Moderation', href: '/dashboard/admin/product-moderation', icon: '🏷️' },
    { label: 'Search Quality', href: '/dashboard/admin/search-quality', icon: '🔎' },
    { label: 'Support', href: '/dashboard/admin/support', icon: '🎧' },
    { label: 'Google Analytics', href: '/dashboard/admin/google-analytics', icon: '📉' },
    { label: 'Admins', href: '/dashboard/super-admin#admins', icon: '👤' },
    { label: 'Users', href: '/dashboard/admin#overview', icon: '👥' },
    { label: 'Telegram', href: '/dashboard/admin/telegram', icon: '✈️' },
    { label: 'Gift Cards', href: '/dashboard/super-admin/gift-cards', icon: '🎁' },
    { label: 'Gift Card store', href: '/dashboard/super-admin/gift-card-store', icon: '💳' },
    { label: 'Gift Card Network', href: '/dashboard/admin/gift-card-network', icon: '🌐' },
    { label: 'Gift Card Trading', href: '/dashboard/super-admin/gift-card-trading', icon: '💳' },
    { label: 'Gift Card API', href: '/dashboard/super-admin/gift-card-api', icon: '🔌' },
    { label: 'Barcode & Labels', href: '/dashboard/barcode-studio', icon: '▦' },
    { label: 'Bulk SMS control', href: '/dashboard/admin/sms', icon: '💬' },
    { label: 'Plans', href: '/dashboard/admin/plans', icon: '💳' },
    { label: 'Subscriptions', href: '/dashboard/admin/subscriptions', icon: '⭐' },
    { label: 'Newsletter Builder', href: '/dashboard/admin/newsletters', icon: '✉️' },
    { label: 'Blog', href: '/dashboard/admin/blog', icon: '📝' },
    { label: 'Homepage Builder', href: '/dashboard/admin/homepage-builder', icon: '🏠', group: 'Website Management' },
    { label: 'Page Builder', href: '/dashboard/admin/page-builder', icon: '🧱', group: 'Website Management' },
    { label: 'Slider & Carousel Manager', href: '/dashboard/admin/page-builder?view=sliders', icon: '🖼️', group: 'Website Management' },
    { label: 'Products', href: '/products', icon: '🏷️' },
    { label: 'Categories', href: '/dashboard/super-admin/categories', icon: '🗂️' },
    { label: 'AI Knowledge', href: '/dashboard/super-admin/ai-knowledge', icon: '🧠' },
    { label: 'Events', href: '/events', icon: '🎪' },
    { label: 'Live', href: '/live', icon: '📺' },
    { label: 'Fraud', href: '/dashboard/admin#fraud', icon: '🛡️' },
    { label: 'Affiliate Governance', href: '/dashboard/admin/affiliates', icon: '🔗' },
    { label: 'Auctions', href: '/dashboard/admin/auctions', icon: '🔨' },
    { label: 'Cars & Vehicles', href: '/dashboard/admin/automotive', icon: '🚗' },
    { label: 'Suppliers', href: '/dashboard/admin/suppliers', icon: '🏭' },
    { label: 'Security & Payouts', href: '/dashboard/super-admin/security', icon: '🛡️' },
    { label: 'Private Security Hire', href: '/dashboard/admin/private-security', icon: '🛡️' },
    { label: 'Google Ads', href: '/dashboard/admin/marketing/google-ads', icon: '🎯' },
    { label: 'Configuration', href: '/dashboard/super-admin/configuration', icon: '⚙️' },
    { label: 'TripGic API', href: '/dashboard/super-admin/tripgic', icon: '🌍' },
  ],
  ADMIN: [
    { label: 'Dashboard', href: '/dashboard/admin', icon: '📊' },
    // ── Visitor Intelligence (five surfaces; configuration is Super Admin only) ──
    { label: 'Visitor Analytics', href: '/dashboard/admin/visitor-analytics', icon: '📈' },
    { label: 'Live Visitor Map', href: '/dashboard/admin/visitor-map', icon: '🗺️' },
    { label: "Who's Online", href: '/dashboard/admin/who-online', icon: '👁️' },
    { label: 'Traffic Sources', href: '/dashboard/admin/traffic-sources', icon: '🚦' },
    { label: 'Visitor Reports', href: '/dashboard/admin/visitor-reports', icon: '📋' },
    { label: 'Operations', href: '/dashboard/admin/operations', icon: '🩺' },
    { label: 'License management', href: '/dashboard/admin/licensing', icon: '🔑' },
    { label: 'Product Moderation', href: '/dashboard/admin/product-moderation', icon: '🏷️' },
    { label: 'Search Quality', href: '/dashboard/admin/search-quality', icon: '🔎' },
    { label: 'Support', href: '/dashboard/admin/support', icon: '🎧' },
    { label: 'Reports', href: '/dashboard/admin/reports', icon: '📈' },
    { label: 'Google Analytics', href: '/dashboard/admin/google-analytics', icon: '📉' },
    { label: 'Settings', href: '/dashboard/admin/settings', icon: '⚙️' },
    { label: 'Feature Flags', href: '/dashboard/admin/feature-flags', icon: '🚩' },
    { label: 'Platform Controls', href: '/dashboard/admin/platform-features', icon: '🎛️' },
    { label: 'Monetization', href: '/dashboard/admin/monetization', icon: '📣' },
    { label: 'Moderation', href: '/dashboard/admin/content-moderation', icon: '🛡️' },
    { label: 'Compliance', href: '/dashboard/admin/compliance', icon: '⚖️' },
    { label: 'Blog', href: '/dashboard/admin/blog', icon: '📝' },
    { label: 'AI-SOC', href: '/dashboard/admin/ai-soc', icon: '🛰️' },
    { label: 'AI Command Center', href: '/dashboard/admin/ai-workforce', icon: '🤖' },
    { label: 'SEO & Security', href: '/dashboard/admin/seo-intelligence', icon: '🔍' },
    { label: 'Campaigns', href: '/dashboard/admin/campaigns', icon: '📣' },
    { label: 'Google Ads', href: '/dashboard/admin/marketing/google-ads', icon: '🎯' },
    { label: 'Newsletter Builder', href: '/dashboard/admin/newsletters', icon: '✉️' },
    { label: 'Access', href: '/dashboard/admin/access', icon: '🔑' },
    { label: 'Refunds', href: '/dashboard/admin/refunds', icon: '↩️' },
    { label: 'Gift Card Trading', href: '/dashboard/super-admin/gift-card-trading', icon: '💳' },
    { label: 'Barcode & Labels', href: '/dashboard/barcode-studio', icon: '▦' },
    { label: 'Security Review', href: '/dashboard/admin/security', icon: '🛡️' },
    { label: 'Plans', href: '/dashboard/admin/plans', icon: '💳' },
    { label: 'Subscriptions', href: '/dashboard/admin/subscriptions', icon: '⭐' },
    { label: 'Auctions', href: '/dashboard/admin/auctions', icon: '🔨' },
    { label: 'Cars & Vehicles', href: '/dashboard/admin/automotive', icon: '🚗' },
    { label: 'Suppliers', href: '/dashboard/admin/suppliers', icon: '🏭' },
    { label: 'Homepage Builder', href: '/dashboard/admin/homepage-builder', icon: '🏠', group: 'Website Management' },
    { label: 'Page Builder', href: '/dashboard/admin/page-builder', icon: '🧱', group: 'Website Management' },
    { label: 'Slider & Carousel Manager', href: '/dashboard/admin/page-builder?view=sliders', icon: '🖼️', group: 'Website Management' },
    { label: 'Store Builder', href: '/dashboard/store-builder', icon: '🎨' },
    { label: 'Other services', href: '/dashboard/admin/ng-services', icon: '📲' },
    { label: 'Bulk SMS control', href: '/dashboard/admin/sms', icon: '💬' },
    { label: 'Private Security Hire', href: '/dashboard/admin/private-security', icon: '🛡️' },
    { label: 'SMM Panel', href: '/dashboard/admin/smm', icon: '📣' },
    { label: 'Telegram', href: '/dashboard/admin/telegram', icon: '✈️' },
    { label: 'Locations', href: '/dashboard/admin/locations', icon: '🌍' },
    { label: 'Launch Readiness', href: '/dashboard/admin/launch-readiness', icon: '🚀' },
    { label: 'Users', href: '/dashboard/admin#overview', icon: '👥' },
    { label: 'Vendors', href: '/store', icon: '🏪' },
    { label: 'Orders', href: '/orders', icon: '📦' },
    { label: 'Escrow', href: '/dashboard/admin#escrow', icon: '🔒' },
    { label: 'Fraud', href: '/dashboard/admin#fraud', icon: '🛡️' },
    { label: 'Products', href: '/products', icon: '🏷️' },
    { label: 'Events', href: '/events', icon: '🎪' },
    { label: 'Commissions', href: '/dashboard/admin#commissions', icon: '🧾' },
  ],
  VENDOR: [
    { label: 'Dashboard', href: '/dashboard/vendor', icon: '📊' },
    { label: 'Store', href: '/vendor', icon: '🏪' },
    { label: 'Supplier Centre', href: '/supplier', icon: '🏭' },
    { label: 'Store Builder', href: '/dashboard/store-builder', icon: '🎨' },
    { label: 'Creator', href: '/creator', icon: '🎨' },
    { label: 'Kitchen', href: '/vendor/kitchen', icon: '🍳' },
    { label: 'Coupons', href: '/vendor/coupons', icon: '🎟️' },
    { label: 'Flash Sales', href: '/vendor/flash-sales', icon: '⚡' },
    { label: 'My Auctions', href: '/vendor/auctions', icon: '🔨' },
    { label: 'Sell Vehicles', href: '/cars/sell', icon: '🚗' },
    { label: 'Sell Parts & Bikes', href: '/cars/sell/parts', icon: '🔧' },
    { label: 'Bulk Import/Export', href: '/vendor/products/bulk', icon: '📥' },
    { label: 'Barcode & Labels', href: '/dashboard/barcode-studio', icon: '▦' },
    { label: 'Products', href: '/vendor/products', icon: '🏷️' },
    { label: 'Licensing', href: '/vendor/products/licensing', icon: '🔑' },
    { label: 'Add Product', href: '/vendor/products/new', icon: '➕' },
    { label: 'Inventory', href: '/vendor/products/inventory', icon: '📦' },
    { label: 'Product Reviews', href: '/vendor/products/reviews', icon: '⭐' },
    { label: 'Security Hire', href: '/dashboard/vendor/security', icon: '🛡️' },
    { label: 'Other services', href: '/dashboard/vendor/services', icon: '🧰' },
    { label: 'Bulk SMS', href: '/dashboard/sms', icon: '💬' },
    { label: 'Analytics', href: '/vendor/analytics', icon: '📈' },
    { label: 'Orders', href: '/orders', icon: '📦' },
    { label: 'Invoices', href: '/dashboard/vendor/invoices', icon: '🧾' },
    { label: 'Track Shipment', href: '/track-order', icon: '🚚' },
    { label: 'Wallet', href: '/wallet', icon: '💰' },
    { label: 'Commissions', href: '/commissions', icon: '🧾' },
    { label: 'Affiliate Program', href: '/vendor/affiliate', icon: '🔗' },
    { label: 'Affiliate Marketplace', href: '/affiliate', icon: '🛍️' },
    { label: 'Events', href: '/events', icon: '🎪' },
    { label: 'Live Studio', href: '/vendor/live', icon: '🔴' },
    { label: 'Live', href: '/live', icon: '📺' },
    { label: 'Messages', href: '/messages', icon: '💬' },
    { label: 'Support', href: '/support', icon: '🎧' },
  ],
  CUSTOMER: [
    { label: 'Gift cards', href: '/gift-cards', icon: '🎁' },
    { label: 'Dashboard', href: '/dashboard', icon: '📊' },
    { label: 'Storefront', href: '/store', icon: '🏬' },
    { label: 'Services', href: '/services', icon: '📲' },
    { label: 'Digital Services', href: '/dashboard/digital-services', icon: '🌐' },
    { label: 'Bulk SMS', href: '/dashboard/sms', icon: '💬' },
    { label: 'Private Security Hire', href: '/services/private-security', icon: '🛡️' },
    { label: 'My Security Hires', href: '/services/private-security/my', icon: '🧾' },
    { label: 'SMM', href: '/smm', icon: '📣' },
    { label: 'Shop', href: '/products', icon: '🛍️' },
    { label: 'Cart', href: '/cart', icon: '🛒' },
    { label: 'Orders', href: '/orders', icon: '📦' },
    { label: 'Invoices', href: '/dashboard/invoices', icon: '🧾' },
    { label: 'My Bids & Auctions', href: '/dashboard/auctions', icon: '🔨' },
    { label: 'Gift Card Trading', href: '/dashboard/gift-card-trading', icon: '💳' },
    { label: 'Barcode & Labels', href: '/dashboard/barcode-studio', icon: '▦' },
    { label: 'Wishlist', href: '/wishlist', icon: '❤️' },
    { label: 'Library', href: '/library', icon: '📚' },
    { label: 'My Licenses', href: '/library/licenses', icon: '🔑' },
    { label: 'Wallet', href: '/wallet', icon: '💰' },
    { label: 'Plans & pricing', href: '/plans', icon: '💳' },
    { label: 'Subscriptions', href: '/subscriptions', icon: '⭐' },
    { label: 'Events', href: '/events', icon: '🎪' },
    { label: 'Live', href: '/live', icon: '📺' },
    { label: 'Forum', href: '/forum', icon: '💬' },
    { label: 'Affiliate', href: '/affiliate', icon: '🔗' },
    { label: 'Messages', href: '/messages', icon: '✉️' },
    { label: 'Support', href: '/support', icon: '🎧' },
    { label: 'Security', href: '/security', icon: '🔐' },
    { label: 'Account security', href: '/dashboard/security', icon: '🪪' },
    { label: 'Blog', href: '/blog', icon: '📝' },
    { label: 'Privacy', href: '/dashboard/legal', icon: '⚖️' },
  ],
  CONTROL_ADMIN: [
    { label: 'Dashboard', href: '/dashboard/control-admin', icon: '📊' },
    { label: 'Security Review', href: '/dashboard/admin/security', icon: '🛡️' },
    { label: 'Vendors', href: '/dashboard/control-admin#vendors', icon: '🏪' },
    { label: 'Products', href: '/dashboard/control-admin#products', icon: '📦' },
    { label: 'Orders', href: '/dashboard/control-admin#orders', icon: '📋' },
    { label: 'Products (Storefront)', href: '/products', icon: '🏷️' },
    { label: 'Privacy', href: '/dashboard/legal', icon: '⚖️' },
  ],
  DELIVERY: [
    { label: 'Dashboard', href: '/dashboard/delivery', icon: '📊' },
    { label: 'Deliveries', href: '/dashboard/delivery#jobs', icon: '🚚' },
    { label: 'Earnings', href: '/wallet', icon: '💰' },
    { label: 'Messages', href: '/messages', icon: '💬' },
  ],
};

export default function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user } = useSelector((state: RootState) => state.auth);
  const roleName = user?.roleName || 'CUSTOMER';
  // Wallet (and every account surface) is signed-in only: without a loaded
  // user there is no sidebar wallet — guests never see a wallet on WMPC.
  const navItems = (navItemsByRole[roleName] || navItemsByRole.CUSTOMER).filter((i) => user || i.href !== '/wallet');

  // Ungrouped items keep their order; a group sits where its first item was.
  const sections: Array<{ group?: string; items: NavItem[] }> = [];
  for (const item of navItems) {
    const into = item.group ? sections.find((s) => s.group === item.group) : sections.at(-1);
    if (into && into.group === item.group) into.items.push(item);
    else sections.push({ group: item.group, items: [item] });
  }

  // The slider manager is a view of the page builder, told apart by its query.
  const [query, setQuery] = useState('');
  useEffect(() => { setQuery(window.location.search); }, [pathname]);

  const isActive = (href: string) => {
    if (href.includes('#')) return pathname === href.split('#')[0];
    const [path, view] = href.split('?');
    if (view) return pathname === path && query.startsWith('?view=');
    return pathname === path && !(path === '/dashboard/admin/page-builder' && query.startsWith('?view='));
  };

  return (
    <aside className="w-full border-b border-neutral-200 bg-white lg:min-h-[calc(100vh-4rem)] lg:w-56 lg:border-b-0 lg:border-r">
      <nav className="p-4 space-y-1">
        {sections.map(({ group, items }) => {
          const links = items.map((item) => (
          <Link
            key={`${item.label}-${item.href}`}
            onClick={() => { setQuery(item.href.includes('?') ? `?${item.href.split('?')[1]}` : ''); onNavigate?.(); }}
            aria-current={isActive(item.href) ? 'page' : undefined}
            href={item.href}
            className={`
              flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium
              transition-colors duration-200
              ${isActive(item.href)
                ? 'bg-[#E5E7EB] text-slate-800 ring-1 ring-slate-300'
                : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }
            `}
          >
            <span className="text-lg">{item.icon}</span>
            {item.label}
          </Link>
          ));
          return group ? (
            <div key={group} role="group" aria-label={group} className="my-2 space-y-1 border-y border-neutral-200 py-2">
              <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-gray-500">{group}</p>
              {links}
            </div>
          ) : <Fragment key={items[0]!.href + items[0]!.label}>{links}</Fragment>;
        })}
      </nav>
    </aside>
  );
}
