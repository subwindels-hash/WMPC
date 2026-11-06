'use client';

import { useSelector } from 'react-redux';
import Link from 'next/link';
import { RootState } from '@/store';
import { useSignOut } from '@/hooks/useSignOut';
import { ROLE_LABELS } from '@/lib/constants';
import SearchBar from '@/components/search/SearchBar';
import NotificationBell from '@/components/notifications/NotificationBell';
import CartButton from '@/components/cart/CartButton';
import CountryCurrencySelector from '@/components/localization/CountryCurrencySelector';
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher';
import BrandLogo from '@/components/brand/BrandLogo';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import SmartImage from '@/components/ui/SmartImage';

/**
 * Shared workspace header (dashboard, vendor, admin and every role shell).
 *
 * Layout: logo · search · [Store · language · currency] | [cart · notifications]
 * | [avatar + name/role] · sign out.
 *
 * Every control lives in one flex row with `items-center`, and each interactive
 * element has the same 36px height so the icons, the selects and the avatar all
 * share a single optical centre line. Below `lg` the search takes its own
 * full-width row (`order-last w-full`) instead of squeezing the account
 * cluster, which is what previously pushed the profile block onto a second
 * line and left "Sign out" detached from the avatar.
 */
export default function Navbar() {
  const handleLogout = useSignOut();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);

  const fullName = user
    ? [user.firstName?.trim(), user.lastName?.trim()].filter(Boolean).join(' ') || user.email || 'Account'
    : '';
  const roleLabel = user ? ROLE_LABELS[user.roleName] || user.roleName : '';
  const initials = user
    ? `${(user.firstName?.trim()?.[0] ?? user.email?.trim()?.[0] ?? '?').toUpperCase()}${(
        user.lastName?.trim()?.[0] ?? ''
      ).toUpperCase()}`
    : '?';

  return (
    <nav className="sticky top-[var(--wmpc-announcement-height,0px)] z-50 border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-[1600px] px-3 sm:px-6 lg:px-8">
        <div className="flex min-h-[3.75rem] flex-wrap items-center gap-x-3 gap-y-2 py-2.5 xl:h-16 xl:flex-nowrap xl:gap-4 xl:py-0">
          {/* Left: official WMPC lockup */}
          <BrandLogo compact />

          {/* Centre: unified search — inline on desktop, own row below `lg` */}
          {isAuthenticated && (
            <div className="order-last flex w-full min-w-0 justify-center xl:order-none xl:w-auto xl:min-w-[13rem] xl:flex-1 xl:px-2">
              <SearchBar />
            </div>
          )}

          {/* Right: navigation, locale selectors, cart/notifications, profile, sign out */}
          <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1 sm:gap-2 xl:ml-0">
            <Link
              href="/store"
              className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 xl:inline-flex"
            >
              <MarketplaceIcon name="shop" className="h-4 w-4 shrink-0 text-slate-500" />
              <span>Store</span>
            </Link>

            <div className="hidden items-center gap-2 md:flex">
              <LanguageSwitcher />
              <CountryCurrencySelector tone="light" />
            </div>

            <div className="hidden h-6 w-px bg-slate-200 md:block" aria-hidden="true" />

            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
              <CartButton />
              <NotificationBell />
            </div>

            {isAuthenticated && user ? (
              <div className="flex min-w-0 shrink-0 items-center gap-1 border-l border-slate-200 pl-1.5 sm:gap-2 sm:pl-2.5">
                <Link
                  href="/profile"
                  title={`${fullName} (${roleLabel})`}
                  className="flex h-9 shrink-0 items-center gap-2 rounded-lg pr-0.5 transition-colors hover:bg-slate-50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-100 text-xs font-bold tracking-tight text-primary-700 ring-1 ring-primary-200/80">
                    {user.avatarUrl ? (
                      <SmartImage src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      initials
                    )}
                  </span>
                  <span className="hidden min-w-0 flex-col justify-center text-left lg:flex">
                    <span className="max-w-[8rem] truncate whitespace-nowrap text-xs font-semibold leading-tight text-slate-900 xl:max-w-[11.5rem]">
                      {fullName}
                    </span>
                    <span className="max-w-[8rem] truncate whitespace-nowrap text-[11px] font-medium leading-tight text-slate-500 xl:max-w-[11.5rem]">
                      {roleLabel}
                    </span>
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 sm:px-2.5 lg:px-3"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5 shrink-0 text-slate-500"
                  >
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            ) : (
              <>
                {!isAuthenticated && (
                  <div className="flex min-w-0 shrink-0 items-center gap-1 border-l border-slate-200 pl-1.5 sm:gap-2 sm:pl-2.5">
                    <Link
                      href="/login"
                      className="inline-flex h-9 items-center whitespace-nowrap rounded-lg px-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 sm:px-2.5"
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/register"
                      className="inline-flex h-9 items-center whitespace-nowrap rounded-lg bg-primary-600 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-primary-700 sm:px-3"
                    >
                      Get started
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
