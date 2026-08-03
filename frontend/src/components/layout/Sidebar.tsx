'use client';

import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import { usePathname } from 'next/navigation';
import Link from 'next/link';

interface NavItem {
  label: string;
  href: string;
  icon: string;
}

const navItemsByRole: Record<string, NavItem[]> = {
  SUPER_ADMIN: [
    { label: 'Dashboard', href: '/dashboard/super-admin', icon: '📊' },
    { label: 'Admins', href: '/dashboard/super-admin#admins', icon: '👤' },
    { label: 'Users', href: '/dashboard/super-admin#users', icon: '👥' },
    { label: 'Settings', href: '/dashboard/super-admin#settings', icon: '⚙️' },
  ],
  ADMIN: [
    { label: 'Dashboard', href: '/dashboard/admin', icon: '📊' },
    { label: 'Users', href: '/dashboard/admin#users', icon: '👥' },
    { label: 'Vendors', href: '/dashboard/admin#vendors', icon: '🏪' },
    { label: 'Orders', href: '/dashboard/admin#orders', icon: '📦' },
  ],
  VENDOR: [
    { label: 'Dashboard', href: '/dashboard', icon: '📊' },
    { label: 'Products', href: '/dashboard#products', icon: '🏷️' },
    { label: 'Orders', href: '/orders', icon: '📦' },
    { label: 'Wallet', href: '/wallet', icon: '💰' },
    { label: 'Store', href: '/dashboard#store', icon: '🏪' },
  ],
  CUSTOMER: [
    { label: 'Dashboard', href: '/dashboard', icon: '📊' },
    { label: 'Orders', href: '/orders', icon: '📦' },
    { label: 'Wishlist', href: '/dashboard#wishlist', icon: '❤️' },
    { label: 'Wallet', href: '/wallet', icon: '💰' },
  ],
  DELIVERY: [
    { label: 'Dashboard', href: '/dashboard', icon: '📊' },
    { label: 'Deliveries', href: '/dashboard#deliveries', icon: '🚚' },
    { label: 'Earnings', href: '/dashboard#earnings', icon: '💰' },
  ],
};

export default function Sidebar() {
  const pathname = usePathname();
  const { user } = useSelector((state: RootState) => state.auth);
  const roleName = user?.roleName || 'CUSTOMER';
  const navItems = navItemsByRole[roleName] || navItemsByRole.CUSTOMER;

  return (
    <aside className="w-64 bg-white border-r border-gray-200 min-h-[calc(100vh-4rem)]">
      <nav className="p-4 space-y-1">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`
              flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium
              transition-colors duration-200
              ${pathname === item.href
                ? 'bg-primary-50 text-primary-700'
                : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }
            `}
          >
            <span className="text-lg">{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
