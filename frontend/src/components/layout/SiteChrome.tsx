'use client';

import { usePathname } from 'next/navigation';
import GlobalMenu from './GlobalMenu';
import GlobalFooter from './GlobalFooter';
import { showSiteChrome } from '@/lib/navigation';

/**
 * Global professional chrome: menu on top + footer at the bottom of every
 * public page and every homepage theme. Dashboards / admin / auth screens
 * keep their own app chrome (see showSiteChrome).
 */
export default function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (!showSiteChrome(pathname)) return <>{children}</>;
  return (
    <>
      <GlobalMenu />
      {children}
      <GlobalFooter />
    </>
  );
}
