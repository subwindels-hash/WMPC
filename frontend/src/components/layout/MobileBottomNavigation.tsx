'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSelector } from 'react-redux';
import MarketplaceIcon, { type MarketplaceIconName } from '@/components/marketplace-home/MarketplaceIcon';
import MenuHeader from '@/components/layout/MenuHeader';
import CountryCurrencySelector from '@/components/localization/CountryCurrencySelector';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import {
  ALL_PAGES,
  ALL_PAGES_ENTRY,
  showMobileBottomNavigation,
  visibleSections,
} from '@/lib/navigation';
import {
  AI_ASSISTANT_STATE_EVENT,
  MOBILE_MENU_OPEN_EVENT,
  toggleMobileAiAssistant,
} from '@/lib/mobileNavigationEvents';
import { useExclusiveMenu } from '@/lib/useExclusiveMenu';
import type { RootState } from '@/store';
import { selectCartCount } from '@/store/cartSlice';

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

const NAV_ITEMS: Array<{
  key: 'home' | 'categories' | 'search' | 'assistant' | 'cart' | 'account' | 'menu';
  label: string;
  icon: MarketplaceIconName;
  href?: string;
}> = [
  { key: 'home', label: 'Home', icon: 'home', href: '/' },
  { key: 'categories', label: 'Categories', icon: 'grid', href: '/categories' },
  { key: 'search', label: 'Search', icon: 'search', href: '/search' },
  { key: 'assistant', label: 'WMPC AI Assistant', icon: 'sparkles' },
  { key: 'cart', label: 'Shopping Cart', icon: 'cart', href: '/cart' },
  { key: 'account', label: 'Account / Profile', icon: 'user' },
  { key: 'menu', label: 'Menu', icon: 'menu' },
];

function inSection(pathname: string, section: string) {
  return pathname === section || pathname.startsWith(`${section}/`);
}

function routeIsActive(key: (typeof NAV_ITEMS)[number]['key'], pathname: string) {
  switch (key) {
    case 'home':
      return pathname === '/';
    case 'categories':
      return ['/categories', '/products', '/services', '/courses', '/store', '/stores'].some((route) => inSection(pathname, route));
    case 'search':
      return inSection(pathname, '/search');
    case 'assistant':
      return inSection(pathname, '/ai-commerce-assistant') || inSection(pathname, '/ai-agent');
    case 'cart':
      return inSection(pathname, '/cart') || inSection(pathname, '/checkout');
    case 'account':
      return ['/profile', '/account', '/customer', '/login', '/register', '/orders', '/wallet', '/messages', '/notification-center', '/wishlist', '/returns']
        .some((route) => inSection(pathname, route));
    default:
      return false;
  }
}

/**
 * The single mobile bottom navigation for every storefront theme and route,
 * including authentication, role workspaces and embedded applications.
 * Desktop chrome remains untouched because the bar is hidden at `lg` and above.
 */
export default function MobileBottomNavigation() {
  const pathname = usePathname() || '/';
  const isAuthenticated = useIsAuthenticated();
  const cartCount = useSelector((state: RootState) => selectCartCount(state.cart.items));
  const [menuOpen, setMenuOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const visible = showMobileBottomNavigation(pathname);

  useExclusiveMenu('mobile-bottom-navigation', menuOpen, () => setMenuOpen(false));

  useEffect(() => {
    const openMenu = () => setMenuOpen(true);
    const onAssistantState = (event: Event) => {
      setAssistantOpen(Boolean((event as CustomEvent<{ open?: boolean }>).detail?.open));
    };
    window.addEventListener(MOBILE_MENU_OPEN_EVENT, openMenu);
    window.addEventListener(AI_ASSISTANT_STATE_EVENT, onAssistantState);
    return () => {
      window.removeEventListener(MOBILE_MENU_OPEN_EVENT, openMenu);
      window.removeEventListener(AI_ASSISTANT_STATE_EVENT, onAssistantState);
    };
  }, []);

  useEffect(() => setMenuOpen(false), [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFrame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !drawerRef.current) return;
      const focusable = Array.from(drawerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (!drawerRef.current.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [menuOpen]);

  if (!visible) return null;

  const menuSections = visibleSections(ALL_PAGES, isAuthenticated);

  return (
    <>
      {menuOpen && (
        <div className="fixed inset-0 z-[110] lg:hidden" role="dialog" aria-modal="true" aria-label="Marketplace menu">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Close menu overlay"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 h-full w-full bg-slate-950/55 backdrop-blur-sm"
          />
          <div
            ref={drawerRef}
            className="absolute inset-y-0 left-0 flex w-[min(88vw,22rem)] flex-col border-r border-[#3a4553] bg-[#232F3E] text-[#DDDDDD] shadow-2xl"
          >
            <div className="sticky top-0 z-10">
              <MenuHeader title="Menu" onClose={() => setMenuOpen(false)} closeRef={closeButtonRef} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
              {/* Country + display currency: detectable automatically, changeable here. */}
              <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#3a4553] bg-[#131A22] px-3 py-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#CCCCCC]">
                  Deliver to
                </span>
                <CountryCurrencySelector tone="dark" />
              </div>
              <div className="space-y-5">
                {menuSections.map((section) => (
                  <nav key={section.title} aria-label={section.title}>
                    <h2 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white">{section.title}</h2>
                    <ul className="mt-2 grid grid-cols-2 gap-1">
                      {section.links.map((link) => (
                        <li key={`${link.href}-${link.label}`} className="min-w-0">
                          <Link
                            href={link.href}
                            onClick={() => setMenuOpen(false)}
                            className="flex min-h-10 items-center rounded-lg px-2.5 py-2 text-[11px] font-semibold leading-4 text-[#DDDDDD] transition-colors hover:bg-[#37475A] hover:text-white focus-visible:bg-[#37475A] focus-visible:text-white focus-visible:outline-none"
                          >
                            <span className="min-w-0 break-words">{link.label}</span>
                            {link.badge && <span className="ml-1 shrink-0 rounded-full bg-rose-700 px-1.5 py-0.5 text-[7px] font-black text-white">{link.badge}</span>}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </nav>
                ))}
              </div>
              <Link
                href={ALL_PAGES_ENTRY.href}
                onClick={() => setMenuOpen(false)}
                className="mt-5 flex min-h-11 items-center justify-center rounded-xl border border-[#848688] bg-[#37475A] px-4 py-3 text-center text-xs font-bold text-white transition-colors hover:bg-[#485769]"
              >
                {ALL_PAGES_ENTRY.label}
              </Link>
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile primary navigation"
        data-testid="mobile-bottom-navigation"
        className="fixed inset-x-0 bottom-0 z-[80] rounded-t-2xl border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_rgba(15,23,42,0.08)] lg:hidden [@media(hover:hover)_and_(pointer:fine)]:hidden"
      >
        <div className="mx-auto grid h-16 max-w-2xl grid-cols-7">
          {NAV_ITEMS.map((item) => {
            const active = item.key === 'menu'
              ? menuOpen
              : item.key === 'assistant'
                ? assistantOpen || routeIsActive(item.key, pathname)
                : routeIsActive(item.key, pathname);
            const href = item.key === 'account'
              ? (isAuthenticated ? '/profile' : '/login?redirect=%2Fprofile')
              : item.href;
            const accessibleLabel = item.key === 'cart' && cartCount > 0
              ? `${item.label}, ${cartCount} item${cartCount === 1 ? '' : 's'}`
              : item.label;
            const className = `flex h-16 min-w-0 items-center justify-center transition-colors hover:bg-slate-50 hover:text-primary-600 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-primary-600 ${active ? 'text-primary-500' : 'text-slate-500'}`;
            const content = (
              <span className="relative flex items-center justify-center" data-active={active ? 'true' : 'false'}>
                <MarketplaceIcon name={item.icon} className="h-7 w-7 sm:h-8 sm:w-8" />
                {item.key === 'cart' && cartCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-3 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-700 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white"
                  >
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                )}
              </span>
            );

            if (item.key === 'assistant') {
              return (
                <button
                  key={item.key}
                  type="button"
                  data-mobile-nav-item={item.key}
                  aria-label={item.label}
                  aria-expanded={assistantOpen}
                  aria-haspopup="dialog"
                  title={item.label}
                  onClick={toggleMobileAiAssistant}
                  className={className}
                >
                  {content}
                </button>
              );
            }

            if (item.key === 'menu') {
              return (
                <button
                  key={item.key}
                  type="button"
                  data-mobile-nav-item={item.key}
                  aria-label={item.label}
                  aria-expanded={menuOpen}
                  aria-haspopup="dialog"
                  title={item.label}
                  onClick={() => setMenuOpen((value) => !value)}
                  className={className}
                >
                  {content}
                </button>
              );
            }

            return (
              <Link
                key={item.key}
                href={href!}
                data-mobile-nav-item={item.key}
                data-no-translate={item.key === 'cart' ? true : undefined}
                aria-label={accessibleLabel}
                aria-current={active ? 'page' : undefined}
                title={item.label}
                className={className}
              >
                {content}
              </Link>
            );
          })}
        </div>
        <span className="sr-only" aria-live="polite" aria-atomic="true" data-no-translate>
          {cartCount > 0 ? `${cartCount} items in cart` : 'Cart is empty'}
        </span>
      </nav>
    </>
  );
}
