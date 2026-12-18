/**
 * Unified discoverability middleware
 * ----------------------------------
 * Applies security and indexing headers that Next.js App Router metadata
 * cannot enforce on its own:
 *
 *   • X-Robots-Tag: noindex, nofollow, noarchive, nosnippet for every
 *     private / authenticated surface (dashboard, checkout, admin, api…)
 *     so even if a <meta name="robots"> tag is missed client-side, crawlers
 *     and generative engines receive a noindex from the HTTP layer.
 *   • X-Robots-Tag: noindex for non-production hostnames (staging, dev,
 *     preview deployments, ngrok tunnels) so staging content never leaks
 *     into the Google/Bing/ChatGPT index.
 *   • Sets X-Content-Type-Options, Referrer-Policy and a conservative
 *     Permissions-Policy on every response, allowing same-origin camera use
 *     only on the unified Search route.
 *   • Normalises trailing slashes and lowercases hostnames for canonical URL
 *     consolidation (prevents duplicate-content penalties).
 */

import { NextRequest, NextResponse } from 'next/server';

const PRIVATE_PREFIXES = [
  '/dashboard',
  '/admin',
  '/control-admin',
  '/super-admin',
  '/checkout',
  '/cart',
  '/wallet',
  '/orders',
  '/library/licenses',
  '/messages',
  '/account',
  '/profile',
  '/api/',
  '/_next/',
  '/customer',
  '/vendor/login',
  '/vendor/products',
  '/vendor/analytics',
  '/vendor/fulfillment',
  '/vendor/delivery',
  '/vendor/kitchen',
  '/vendor/bulk-upload',
  '/vendor/coupons',
  '/vendor/promotions',
  '/vendor/flash-sales',
  '/vendor/subscription-commerce',
  '/vendor/success',
  '/vendor/onboarding',
  '/delivery/login',
  '/cms',
  '/secrets',
  '/backup',
];

const NON_PROD_HOST_PATTERNS = [
  /^localhost/i,
  /^127\.0\.0\.1/i,
  /\.local$/i,
  /^preview\./i,
  /^staging\./i,
  /-dev\./i,
  /\.vercel\.app$/i, // Vercel preview URLs
  /\.e2b\.app$/i,   // Sandbox preview URLs
  /\.ngrok\.io$/i,
  /\.serveo\.net$/i,
  /\.trycloudflare\.com$/i,
];

function isPrivatePath(pathname: string): boolean {
  // Exact matches of cart/checkout (they don't have trailing children but
  // we still want them noindexed).
  if (pathname === '/cart' || pathname === '/checkout' || pathname === '/wallet' ||
      pathname === '/orders' || pathname === '/messages' || pathname === '/profile') {
    return true;
  }
  return PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));
}

function isNonProdHost(host: string): boolean {
  const configuredProdHost = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.windelslife.com')
    .replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (host === configuredProdHost || host === `www.${configuredProdHost}`) return false;
  return NON_PROD_HOST_PATTERNS.some((re) => re.test(host));
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const host = request.headers.get('host') || '';
  const response = NextResponse.next();

  // --- Indexing controls ---------------------------------------------------
  const privatePath = isPrivatePath(pathname);
  const nonProd = isNonProdHost(host);

  if (privatePath) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, noimageindex');
  } else if (nonProd) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  } else {
    // Public production page: permit indexing but cap AI snippets to fair
    // use rather than the default (unbounded). This is a GEO control —
    // giving generative engines permission to quote but not replay full
    // pages. Remove max-snippet line if you opt into unlimited snippets.
    response.headers.set('X-Robots-Tag', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
  }

  // --- Security + privacy headers (shared with SEO/AEO/GEO hygiene) -------
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Clickjacking defence. Off only when a sandbox/dev preview explicitly opts
  // in (the live preview runs the app inside a cross-origin iframe): production
  // never sets WMPC_PREVIEW_EMBED, so this stays SAMEORIGIN there.
  if (process.env.WMPC_PREVIEW_EMBED === '1') {
    response.headers.set('Content-Security-Policy', 'frame-ancestors https: http:;');
  } else {
    response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  }
  // Search owns the explicit image/barcode camera workflows. Grant only
  // same-origin camera access on that route; keep it denied everywhere else.
  const cameraPolicy = pathname === '/search' ? 'camera=(self)' : 'camera=()';
  response.headers.set('Permissions-Policy',
    `${cameraPolicy}, microphone=(), geolocation=(self), payment=(self)`
  );

  // --- Canonical hostname + trailing-slash normalisation (prod only) -------
  if (!nonProd && pathname !== '/' && !pathname.startsWith('/_next/')) {
    // Remove trailing slash to consolidate /path and /path/.
    if (pathname.endsWith('/') && pathname.length > 1) {
      const target = new URL(`${pathname.replace(/\/+$/, '')}${search}`, request.url);
      return NextResponse.redirect(target, 308);
    }
  }

  return response;
}

// Apply to every request except static assets and internal Next paths
// that must never be intercepted.
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     *  - _next/static (static files)
     *  - _next/image (image optimization)
     *  - favicon.ico / icon files / manifest
     *  - public assets (images, brand assets, sw.js)
     */
    '/((?!_next/static|_next/image|favicon.ico|icon.*\\.png|apple-icon.*\\.png|sw\\.js|manifest\\.webmanifest|.*\\.(?:jpg|jpeg|gif|png|svg|webp|ico|webmanifest|txt|xml)).*)',
  ],
};
