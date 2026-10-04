'use client';

import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@/store';
import { logout } from '@/store/authSlice';
import { ROLE_LABELS } from '@/lib/constants';
import { useRouter } from 'next/navigation';
import { getAccessToken } from '@/lib/api';
import SearchBar from '@/components/search/SearchBar';
import NotificationBell from '@/components/notifications/NotificationBell';
import CartButton from '@/components/cart/CartButton';
import CartDrawer from '@/components/cart/CartDrawer';
import CurrencySwitcher from '@/components/i18n/CurrencySwitcher';
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher';
import Link from 'next/link';
import BrandLogo from '@/components/brand/BrandLogo';

export default function Navbar() {
  const dispatch = useDispatch();
  const router = useRouter();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);

  const handleLogout = async () => {
    await dispatch(logout() as any);
    router.push('/login');
  };

  return (
    <nav className="bg-white border-b border-gray-200 sticky top-[var(--wmpc-announcement-height)] z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <BrandLogo compact />

          {/* Search (center) */}
          <div className="flex-1 flex justify-center px-4">
            {isAuthenticated && <SearchBar />}
          </div>

          {/* Right side */}
          <div className="flex items-center gap-4">
            <Link href="/store" className="hidden sm:inline text-sm text-gray-600 hover:text-gray-900 transition-colors">
              Store
            </Link>
            <Link href="/stores" className="hidden lg:inline text-sm text-gray-600 hover:text-gray-900 transition-colors">
              Vendors
            </Link>
            <Link href="/about" className="hidden lg:inline text-sm text-gray-600 hover:text-gray-900 transition-colors">
              About
            </Link>
            <Link href="/contact" className="hidden lg:inline text-sm text-gray-600 hover:text-gray-900 transition-colors">
              Contact
            </Link>
            <div className="hidden md:flex items-center gap-2">
              <CurrencySwitcher />
              <LanguageSwitcher />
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
                    {user.firstName[0]}{user.lastName[0]}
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
