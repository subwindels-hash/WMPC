/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1',
  },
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
};

export default nextConfig;
