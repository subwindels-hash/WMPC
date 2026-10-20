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
    deviceSizes: [360, 640, 768, 1024, 1280, 1536],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 86400,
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
