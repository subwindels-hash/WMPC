#!/usr/bin/env node
/**
 * WMPC — Blog cover image generator.
 *
 * The seeded Journal articles ship with locally generated 1200x630 cover
 * images (Open Graph ratio) instead of stock photography, so the repository
 * contains no third-party image licences and the covers match the WMPC
 * palette. Deterministic: the same input always produces the same bytes, so
 * re-running does not churn the working tree.
 *
 * Usage: node scripts/generate-blog-covers.mjs [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', '..', 'frontend', 'public', 'images', 'blog');
const check = process.argv.includes('--check');

// Eyebrow / headline / accent per article. Kept short so it stays legible on
// a card at 400px wide and in a social preview.
const COVERS = [
  { file: 'buyer-checklist.png', eyebrow: 'BUYING GUIDE', headline: ['Shop safely', 'on WMPC'], accent: '#7c3aed', from: '#1e1b4b', to: '#4338ca' },
  { file: 'seller-guide.png', eyebrow: 'SELLER GUIDE', headline: ['Open your', 'storefront'], accent: '#0d9488', from: '#042f2e', to: '#0f766e' },
  { file: 'money-flow.png', eyebrow: 'PAYMENTS', headline: ['Wallet, escrow', 'and refunds'], accent: '#f59e0b', from: '#1f2937', to: '#78350f' },
  { file: 'auctions.png', eyebrow: 'AUCTIONS', headline: ['How a winning', 'bid becomes an order'], accent: '#e11d48', from: '#3f0d1c', to: '#9f1239' },
  { file: 'gift-cards.png', eyebrow: 'GIFTING', headline: ['Gift cards,', 'explained'], accent: '#a855f7', from: '#2e1065', to: '#7e22ce' },
  { file: 'journal-policy.png', eyebrow: 'WMPC JOURNAL', headline: ['What we publish', 'and why'], accent: '#2563eb', from: '#0f172a', to: '#1d4ed8' },
  { file: 'holiday-prep.png', eyebrow: 'TIPS & ADVICE', headline: ['Peak season', 'store checklist'], accent: '#16a34a', from: '#052e16', to: '#15803d' },
];

const WIDTH = 1200;
const HEIGHT = 630;

function escapeXml(value) {
  return value.replace(/[<>&'"]/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[char]));
}

function svg({ eyebrow, headline, accent, from, to }) {
  const lines = headline
    .map((line, index) => `<text x="84" y="${276 + index * 96}" font-family="Helvetica, Arial, sans-serif" font-size="84" font-weight="800" fill="#ffffff" letter-spacing="-1">${escapeXml(line)}</text>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/>
      <stop offset="1" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
  <circle cx="1116" cy="44" r="230" fill="${accent}" opacity="0.28"/>
  <circle cx="972" cy="596" r="300" fill="${accent}" opacity="0.16"/>
  <rect x="84" y="92" width="9" height="46" fill="${accent}"/>
  <text x="110" y="127" font-family="Helvetica, Arial, sans-serif" font-size="26" font-weight="700" letter-spacing="6" fill="#e2e8f0">${escapeXml(eyebrow)}</text>
  ${lines}
  <text x="84" y="540" font-family="Helvetica, Arial, sans-serif" font-size="28" font-weight="700" letter-spacing="4" fill="#cbd5e1">WMPC JOURNAL</text>
  <text x="84" y="576" font-family="Helvetica, Arial, sans-serif" font-size="22" fill="#94a3b8">WINDELS Marketplace Community</text>
</svg>`;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let stale = 0;
  for (const cover of COVERS) {
    const target = path.join(OUT_DIR, cover.file);
    const png = await sharp(Buffer.from(svg(cover))).png({ compressionLevel: 9 }).toBuffer();
    if (check) {
      const current = fs.existsSync(target) ? fs.readFileSync(target) : null;
      if (!current || !current.equals(png)) {
        console.error(`stale cover: ${cover.file}`);
        stale += 1;
      }
      continue;
    }
    fs.writeFileSync(target, png);
    console.log(`wrote ${path.relative(process.cwd(), target)} (${(png.length / 1024).toFixed(1)} kB)`);
  }
  if (check) {
    if (stale) {
      console.error(`${stale} generated cover(s) are out of date — run node scripts/generate-blog-covers.mjs`);
      process.exit(1);
    }
    console.log(`all ${COVERS.length} blog covers match the generator`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
