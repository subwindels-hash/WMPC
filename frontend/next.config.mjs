/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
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
