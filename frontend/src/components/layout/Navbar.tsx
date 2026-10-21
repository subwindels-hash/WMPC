'use client';

import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import { useSignOut } from '@/hooks/useSignOut';
import { ROLE_LABELS } from '@/lib/constants';
import SearchBar from '@/components/search/SearchBar';
import NotificationBell from '@/components/notifications/NotificationBell';
import CartButton from '@/components/cart/CartButton';
import CartDrawer from '@/components/cart/CartDrawer';
import CurrencySwitcher from '@/components/i18n/CurrencySwitcher';
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher';
import Link from 'next/link';
import BrandLogo from '@/components/brand/BrandLogo';

export default function Navbar() {
  const handleLogout = useSignOut();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);

  return (
    <nav className="bg-white border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-[4rem] flex-wrap items-center justify-between gap-2 py-2 sm:h-16 sm:flex-nowrap sm:gap-0 sm:py-0">
          {/* Logo */}
          <BrandLogo compact />

          {/* Search (center) */}
          {/* Below `sm` the search gets its own row. Sharing one row with the
              account cluster pushed the header to 570px on a 390px viewport. */}
          <div className="order-last flex w-full justify-center sm:order-none sm:w-auto sm:flex-1 sm:px-4">
            {isAuthenticated && <SearchBar />}
          </div>

          {/* Right side */}
          <div className="flex items-center gap-2 sm:gap-4">
            <Link href="/store" className="hidden sm:inline text-sm text-gray-600 hover:text-gray-900 transition-colors">
              Store
            </Link>
            <div className="hidden md:flex items-center gap-2">
              <LanguageSwitcher />
              <CurrencySwitcher />
            </div>
            {isAuthenticated && user ? (
              <>
              <CartButton />
              <NotificationBell />
                <div className="hidden sm:block text-right">
                  <p className="text-sm font-medium text-gray-900">
                    {user.firstName} {user.lastName}
                  </p>
                  <p className="text-xs text-gray-500">
                    {ROLE_LABELS[user.roleName] || user.roleName}
                  </p>
                </div>
                <div className="h-8 w-8 bg-primary-100 rounded-full flex items-center justify-center">
                  <span className="text-primary-700 font-medium text-sm">
                    {/* Name fields can be absent on partially-migrated accounts;
                        indexing [0] directly crashed every dashboard page. */}
                    {(user.firstName?.trim()?.[0] ?? user.email?.trim()?.[0] ?? '?').toUpperCase()}
                    {(user.lastName?.trim()?.[0] ?? '').toUpperCase()}
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <a href="/login" className="text-sm text-gray-600 hover:text-gray-900 transition-colors">
                  Sign in
                </a>
                <a
                  href="/register"
                  className="inline-flex items-center rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-700 transition-colors"
                >
                  Get started
                </a>
              </>
            )}
          </div>
        </div>
      </div>
      <CartDrawer />
    </nav>
  );
}
