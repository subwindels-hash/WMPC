#!/usr/bin/env node
/**
 * Local demo artwork for the development catalog seed — development only.
 *
 * `indexProductImage` computes a product's visual hash by FETCHING its cover
 * URL, and a sandboxed developer machine cannot reach a stock-photo CDN. This
 * script generates eight distinct 900×900 PNGs with sharp (already a backend
 * dependency, no new packages) and serves them on port 5050, so:
 *
 *   • `scripts/seed-search-demo.ts` can point products at real, fetchable
 *     covers and the visual index actually fills;
 *   • the storefront and the image-search UI show artwork instead of broken
 *     images in a local preview.
 *
 * The artwork is deliberately distinct per product (different hue, shapes and
 * label) so perceptual hashes differ and image search matches make sense.
 * Files are written to `backend/.cache/demo-images` (gitignored) — nothing here
 * is committed, deployed, or used by production.
 *
 * Run:  node scripts/serve-demo-images.mjs        (then seed the catalog)
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, '.cache', 'demo-images', 'demo');
fs.mkdirSync(outDir, { recursive: true });

const PORT = Number(process.env.DEMO_IMAGE_PORT || 5050);

/** slug → [hue label, base colour, accent colour, glyph] */
const ARTWORK = {
  ankara: ['Ankara Two-Piece Set', '#B4232A', '#F2B705', '◆'],
  adire: ['Adire Indigo Scarf', '#1F3A93', '#8FB8E8', '≈'],
  bottle: ['Steel Water Bottle', '#2F6F4E', '#CFE8D8', '▮'],
  cleaning: ['Home Deep Cleaning', '#0E7490', '#BFEAF2', '✦'],
  plumber: ['Plumbing Repair Visit', '#3F4A5A', '#E8A33D', '⚒'],
  course: ['Learn Tailoring Course', '#6D28D9', '#DDD3FA', '✂'],
  concert: ['Detty December Concert', '#111827', '#F59E0B', '♪'],
  membership: ['Seller Pro Membership', '#0F766E', '#A7F3D0', '★'],
};

function svgFor([label, base, accent, glyph]) {
  return `<svg width="900" height="900" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${base}"/>
      <stop offset="100%" stop-color="#0b1020"/>
    </linearGradient>
  </defs>
  <rect width="900" height="900" fill="url(#g)"/>
  <circle cx="700" cy="200" r="180" fill="${accent}" opacity="0.35"/>
  <rect x="60" y="620" width="780" height="14" rx="7" fill="${accent}" opacity="0.6"/>
  <text x="450" y="430" font-family="DejaVu Sans, Arial, sans-serif" font-size="240"
        fill="${accent}" text-anchor="middle" opacity="0.9">${glyph}</text>
  <text x="60" y="740" font-family="DejaVu Sans, Arial, sans-serif" font-size="46"
        font-weight="bold" fill="#ffffff">${label}</text>
  <text x="60" y="800" font-family="DejaVu Sans, Arial, sans-serif" font-size="30"
        fill="${accent}">WMPC demo artwork · local development only</text>
</svg>`;
}

let generated = 0;
for (const [slug, spec] of Object.entries(ARTWORK)) {
  const file = path.join(outDir, `${slug}.png`);
  if (fs.existsSync(file)) { generated += 1; continue; }
  await sharp(Buffer.from(svgFor(spec)), { density: 96 })
    .resize(900, 900)
    .png()
    .toFile(file);
  generated += 1;
}
console.log(`[demo-images] ${generated} covers ready in ${path.relative(root, outDir)}`);

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const name = path.basename(url.pathname);
  const file = path.join(outDir, name);
  // Path traversal is impossible: only the basename is ever joined, and the
  // result must stay inside outDir and be one of the generated slugs.
  if (!file.startsWith(outDir) || !name.endsWith('.png') || !fs.existsSync(file)) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
    return;
  }
  res.writeHead(200, {
    'content-type': 'image/png',
    'cache-control': 'public, max-age=3600',
    'access-control-allow-origin': '*',
  });
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[demo-images] serving http://127.0.0.1:${PORT}/demo/<slug>.png`);
  console.log(`[demo-images] slugs: ${Object.keys(ARTWORK).join(', ')}`);
  // Inside a hosted sandbox the browser reaches this server through the preview
  // proxy, not through loopback, so product covers must be stored with the
  // public origin or the storefront renders broken images for the viewer.
  const sandboxId = process.env.E2B_SANDBOX_ID;
  if (sandboxId) {
    console.log(`[demo-images] browser-facing base: https://${PORT}-${sandboxId}.e2b.app/demo`);
    console.log('[demo-images] re-point the catalog with: DEMO_IMAGE_BASE_URL=https://'
      + `${PORT}-${sandboxId}.e2b.app/demo npx tsx --env-file=.env.local scripts/seed-search-demo.ts --update-images`);
  }
});
