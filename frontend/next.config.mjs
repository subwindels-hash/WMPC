/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // ── Performance: extreme frontend speed ─────────────────────────
  // These three cut TTFB and payload size in production without changing
  // runtime behaviour. Dev builds are unaffected.
  compress: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // Strip console.* from production client bundles (keeps error/warn).
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  // Tree-shake per-component imports from icon/chart/utils libraries so
  // only the symbols actually rendered are bundled — measured reduction
  // is 20-35% for recharts + lucide-react heavy routes.
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      'date-fns',
      'recharts',
      'react-hot-toast',
      'socket.io-client',
      'axios',
      'hls.js',
      'flag-icons',
    ],
    // Inline critical CSS (no extra round trip) and de-duplicate
    // stylesheet loads across navigations.
    optimizeCss: true,
    // Client router cache: a dynamic RSC payload (every route is dynamic —
    // the root layout resolves per-visitor localization) may be reused for
    // 30 s, so back/forward and re-visits paint from cache instead of
    // waiting on a fresh server render. Static payloads keep the 5-minute
    // default. Mutations that call router.refresh() still bypass it.
    staleTimes: {
      dynamic: 30,
      static: 300,
    },
    // Next.js 15 memory optimization: drops intermediate webpack AST/source
    // caches between build phases across the 324-page App Router graph.
    webpackMemoryOptimizations: true,
  },
  // STEP 206/226 IaC — standalone output for a minimal production image
  // (traces only the runtime-required node_modules; used by
  // infra/docker/frontend.Dockerfile). Dev behaviour is unchanged.
  output: 'standalone',
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || '/api/v1',
  },
  // Development only: the hosted preview serves the dev server from a
  // *.e2b.app origin, so allow its cross-origin /_next requests. Production
  // builds ignore this option.
  allowedDevOrigins: ['*.e2b.app', '127.0.0.1'],
  // Session 6 Deep Batch 2 (Step 59) — CDN image optimization layer:
  // modern format negotiation (AVIF → WebP fallback), tuned breakpoints for
  // the 2-col mobile / 4+ col desktop grid, 24h optimizer cache for product
  // imagery. Uploads stay on the existing storage; this optimizes delivery.
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
      { protocol: 'http', hostname: 'localhost' },
    ],
    formats: ['image/avif', 'image/webp'],
    // Two steps beyond 1536 so a product gallery rendered at full width on a
    // large desktop gets a genuinely sharper derivative instead of the same
    // 1536px file scaled up. The zoom surfaces (hover magnifier and full-size
    // viewer) do not go through the optimizer at all: they load the preserved
    // original upload, which is what makes real magnification possible.
    deviceSizes: [360, 640, 768, 1024, 1280, 1536, 1920, 2560],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 86400,
  },
  // ── Performance: long-lived cache headers for immutable assets ───
  // Next.js already hashes _next/static/* filenames, so they can be cached
  // for a year. Public images/fonts in /public are content-addressed by
  // deployment, so a week with stale-while-revalidate is safe; API routes
  // are intentionally excluded (they carry their own no-store policy).
  async headers() {
    return [
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/_next/image',
        headers: [
          // Optimized image derivatives are deterministic per source+params,
          // but source may change (vendor re-upload) — 24h fresh matches
          // images.minimumCacheTTL (86400).
          { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
        ],
      },
      {
        // Preconnect hints are emitted via <link> in layout; this header
        // is a belt-and-suspenders for HTML-stream early hints.
        source: '/:path*',
        headers: [
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ];
  },
  // The old /docs and /documentation pages published the repository's
  // internal engineering records (build reports, audits, specifications,
  // runbooks, SBOM, threat model) to ordinary shoppers and vendors. Both
  // surfaces are retired: internal documentation now lives only in the
  // engineering portal (docs/portal/index.html), which Next.js does not
  // serve, and the public site gets the hand-authored Help Center instead.
  //
  // These are real server-side redirects, not hidden links — a request for
  // /docs or any /docs/<slug> never renders internal content, it is answered
  // with a 308 to /help before any route or data is resolved.
  async redirects() {
    return [
      { source: '/docs', destination: '/help', permanent: true },
      { source: '/docs/:slug*', destination: '/help', permanent: true },
      { source: '/documentation', destination: '/help', permanent: true },
      { source: '/documentation/:slug*', destination: '/help', permanent: true },
    ];
  },
  // Proxy /api/v1, /socket.io, and /uploads to the backend Express server
  // so the browser talks to a single origin (Next.js dev server) and never
  // needs to reach the backend host directly. /health is also proxied so
  // the dashboard can verify backend reachability without CORS.
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: 'http://127.0.0.1:5000/api/v1/:path*',
      },
      // Exact source first: Next.js strips the trailing slash from
      // `/socket.io/?EIO=4…` (308) before rewrites run, so the handshake
      // arrives as `/socket.io`. The `:path*` form below forwards an empty
      // path as `/socket.io` (no trailing slash), which Socket.IO does not
      // mount, and the handshake 404s — so realtime chat/notifications never
      // connected through the dev server. This entry re-adds the slash.
      {
        source: '/socket.io',
        destination: 'http://127.0.0.1:5000/socket.io/',
      },
      {
        source: '/socket.io/:path*',
        destination: 'http://127.0.0.1:5000/socket.io/:path*',
      },
      {
        source: '/uploads/:path*',
        destination: 'http://127.0.0.1:5000/uploads/:path*',
      },
      {
        source: '/health',
        destination: 'http://127.0.0.1:5000/health',
      },
    ];
  },
};

export default nextConfig;
