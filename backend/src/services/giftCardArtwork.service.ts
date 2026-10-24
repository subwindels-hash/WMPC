import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import QRCode from 'qrcode';
import bwipjs from 'bwip-js';
import { env } from '../config/env.js';
import { createError } from '../middleware/errorHandler.js';
import {
  formatGiftCardValue,
  maskGiftCardCode,
  maskGiftCardPin,
  resolveGiftCardTheme,
  type GiftCardTheme,
} from './giftCardDesign.js';

// ============================================================
// WMPC Gift Card — premium front/back artwork renderer.
//
// The artwork is generated server-side from the SAME theme tokens the
// storefront renders with, as a real 1200×720 (5:3) PNG:
//   * layered metallic gradients + specular sheen + bevelled edge,
//   * embossed typography, foil rules and a denomination-specific finish,
//   * QR (signed non-guessable reference) and Code-128 barcode,
//   * the card back carries every required data field, with the code and PIN
//     MASKED. The full credentials never touch an image.
//
// Private by construction: files live outside the public /uploads tree and are
// streamed only to the authenticated owner/admin. The catalogue uses a
// separate, secret-free preview variant.
// ============================================================

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 720;

export interface CardArtworkInput {
  productName: string;
  issuer: string;
  cardNumber: string;
  amount: number;
  currency: string;
  themeKey: string;
  recipientName?: string | null;
  message?: string | null;
  expiresAt?: Date | null;
  orderNumber?: string | null;
  regionLabel?: string | null;
  regionRestrictions?: string[];
  redemptionUrl: string;
  supportUrl: string;
  issuedAt?: Date | null;
  codeMasked: string;
  pinMasked: string;
  qrPayload: string;
  barcodePayload: string;
  isPreview?: boolean;
}

export interface RenderedArtwork {
  front: Buffer;
  back: Buffer;
}

function xml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncate(value: string, max: number): string {
  const text = String(value ?? '');
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Wrap by words at a generous character budget (no font metrics needed). */
export function wrapText(value: string, maxChars: number, maxLines = 3): string[] {
  const words = String(value ?? '').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) current = word;
    else if (`${current} ${word}`.length <= maxChars) current = `${current} ${word}`;
    else {
      lines.push(current);
      current = word;
    }
    if (lines.length === maxLines) break;
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines) {
    const consumed = lines.join(' ').split(/\s+/).length;
    if (consumed < words.length) lines[maxLines - 1] = truncate(lines[maxLines - 1], maxChars);
  }
  return lines;
}

function metalDefs(theme: GiftCardTheme, idPrefix: string): string {
  const stops = theme.gradient
    .map((color, i) => {
      const offset = Math.round((i / Math.max(1, theme.gradient.length - 1)) * 100);
      return `<stop offset="${offset}%" stop-color="${color}"/>`;
    })
    .join('');
  return `
    <linearGradient id="${idPrefix}-metal" x1="0%" y1="0%" x2="100%" y2="100%">${stops}</linearGradient>
    <linearGradient id="${idPrefix}-sheen" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.sheen}" stop-opacity="0"/>
      <stop offset="42%" stop-color="${theme.sheen}" stop-opacity="0.34"/>
      <stop offset="52%" stop-color="#ffffff" stop-opacity="0.10"/>
      <stop offset="68%" stop-color="${theme.sheen}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${theme.sheen}" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="${idPrefix}-glow" cx="22%" cy="18%" r="85%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="55%" stop-color="#ffffff" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.18"/>
    </radialGradient>
    <linearGradient id="${idPrefix}-accent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.25"/>
      <stop offset="28%" stop-color="${theme.accent}" stop-opacity="1"/>
      <stop offset="70%" stop-color="${theme.accentAlt}" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0.2"/>
    </linearGradient>
    <linearGradient id="${idPrefix}-chip" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.chip}" stop-opacity="0.98"/>
      <stop offset="42%" stop-color="#ffffff" stop-opacity="0.85"/>
      <stop offset="58%" stop-color="${theme.chip}" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="${theme.edge}" stop-opacity="0.9"/>
    </linearGradient>`;
}

/** WMPC monogram + wordmark, drawn from primitives so no font/logo asset is needed. */
function brandMark(theme: GiftCardTheme, x: number, y: number, size = 56, ink?: string): string {
  const markInk = ink ?? theme.ink;
  return `
    <g transform="translate(${x},${y})">
      <rect x="0" y="0" width="${size}" height="${size}" rx="${Math.round(size * 0.24)}"
            fill="${theme.accent}" opacity="0.16" stroke="${theme.accent}" stroke-width="1.5"/>
      <path d="M ${size * 0.2} ${size * 0.3} L ${size * 0.35} ${size * 0.72} L ${size * 0.5} ${size * 0.44} L ${size * 0.65} ${size * 0.72} L ${size * 0.8} ${size * 0.3}"
            fill="none" stroke="${markInk}" stroke-width="${Math.max(3, size * 0.07)}" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`;
}

function qrImage(qrPayload: string, size: number): Promise<Buffer> {
  return QRCode.toBuffer(qrPayload, { type: 'png', width: size, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0B0B0C', light: '#FFFFFF' } });
}

async function barcodeImage(payload: string): Promise<Buffer> {
  return bwipjs.toBuffer({ bcid: 'code128', text: payload, scale: 3, height: 12, includetext: false, backgroundcolor: 'FFFFFF' });
}

function logoRow(theme: GiftCardTheme, x: number, y: number): string {
  return `
    ${brandMark(theme, x, y, 58)}
    <text x="${x + 74}" y="${y + 26}" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="27" font-weight="700"
          letter-spacing="5" fill="${theme.ink}">WMPC</text>
    <text x="${x + 74}" y="${y + 48}" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="11.5"
          letter-spacing="2.6" fill="${theme.mutedInk}">WINDELS MARKETPLACE COMMUNITY</text>`;
}

export interface BuildSvgOptions extends CardArtworkInput {
  qrPng?: Buffer;
  barcodePng?: Buffer;
}

export function buildFrontSvg(input: BuildSvgOptions): string {
  const theme = resolveGiftCardTheme(input.themeKey);
  const id = `f${Math.abs(hashCode(input.cardNumber + input.themeKey))}`;
  const value = formatGiftCardValue(input.amount, input.currency);
  const recipient = input.recipientName ? truncate(input.recipientName, 34) : null;
  const messageLines = input.message ? wrapText(input.message, 46, 2) : [];
  // QR sits inside the bevel with a clear margin, caption underneath.
  const qr = input.qrPng ? `<image x="${CARD_WIDTH - 232}" y="${CARD_HEIGHT - 322}" width="160" height="160" href="data:image/png;base64,${input.qrPng.toString('base64')}" />` : '';
  const vip = theme.key === 'BLACK_GOLD_VIP';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}">
  <defs>${metalDefs(theme, id)}</defs>
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="38" fill="url(#${id}-metal)"/>
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="38" fill="url(#${id}-glow)"/>
  <path d="M 0 470 L 420 120 L 760 720 L 0 720 Z" fill="url(#${id}-sheen)" opacity="0.75"/>
  <path d="M 620 0 L 1200 0 L 1200 300 Z" fill="#ffffff" opacity="0.05"/>
  <rect x="10" y="10" width="${CARD_WIDTH - 20}" height="${CARD_HEIGHT - 20}" rx="30" fill="none" stroke="${theme.edge}" stroke-width="1.2" opacity="0.85"/>
  <rect x="26" y="26" width="${CARD_WIDTH - 52}" height="${CARD_HEIGHT - 52}" rx="22" fill="none" stroke="${theme.accent}" stroke-width="1" opacity="0.35"/>
  ${vip ? `
  <rect x="26" y="26" width="${CARD_WIDTH - 52}" height="4" rx="2" fill="url(#${id}-accent)"/>
  <rect x="26" y="${CARD_HEIGHT - 32}" width="${CARD_WIDTH - 52}" height="4" rx="2" fill="url(#${id}-accent)" opacity="0.85"/>
  <rect x="${CARD_WIDTH - 44}" y="120" width="6" height="400" rx="3" fill="url(#${id}-accent)" opacity="0.8"/>` : ''}

  ${logoRow(theme, 68, 64)}

  <!-- digital badge -->
  <g transform="translate(${CARD_WIDTH - 356},66)">
    <rect width="286" height="46" rx="23" fill="${theme.accent}" opacity="0.16" stroke="${theme.accent}" stroke-width="1"/>
    <circle cx="26" cy="23" r="5" fill="${theme.accent}"/>
    <text x="44" y="29" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="14" font-weight="700" letter-spacing="2.4"
          fill="${theme.ink}">DIGITAL GIFT CARD</text>
  </g>

  <!-- chip + contactless -->
  <g transform="translate(70,214)">
    <rect width="92" height="68" rx="12" fill="url(#${id}-chip)"/>
    <path d="M 30 6 V 62 M 62 6 V 62 M 4 28 H 88 M 4 44 H 88" stroke="${theme.edge}" stroke-width="2.2" opacity="0.55" fill="none"/>
  </g>
  <g transform="translate(184,224)" stroke="${theme.mutedInk}" stroke-width="3.4" fill="none" opacity="0.85" stroke-linecap="round">
    <path d="M 4 22 A 24 24 0 0 1 4 4"/>
    <path d="M 16 30 A 36 36 0 0 1 16 -4" opacity="0.7"/>
    <path d="M 28 38 A 48 48 0 0 1 28 -12" opacity="0.5"/>
  </g>

  <text x="70" y="356" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="17" letter-spacing="3.4"
        fill="${theme.mutedInk}">${xml(input.productName.toUpperCase())}</text>
  <text x="66" y="486" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="152" font-weight="700"
        letter-spacing="-3" fill="${theme.ink}">${xml(value)}</text>
  <text x="72" y="530" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="18" letter-spacing="2.6"
        fill="${theme.mutedInk}">${xml(theme.name.toUpperCase())} · ${xml(input.currency)}</text>
  <rect x="70" y="552" width="150" height="3" rx="1.5" fill="url(#${id}-accent)"/>

  ${recipient ? `
  <text x="70" y="600" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="17" letter-spacing="2.2"
        fill="${theme.mutedInk}">FOR</text>
  <text x="70" y="632" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="30" font-weight="600"
        fill="${theme.ink}">${xml(recipient)}</text>` : `
  <text x="70" y="620" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="16" letter-spacing="2.2"
        fill="${theme.mutedInk}">REDEEMABLE ON THE WMPC MARKETPLACE</text>`}
  ${messageLines.map((line, i) => `<text x="${recipient ? 70 : 70}" y="${665 - (messageLines.length - 1 - i) * 22}" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="17" font-style="italic" fill="${theme.mutedInk}">${xml(line)}</text>`).join('')}

  <text x="${CARD_WIDTH - 232}" y="${CARD_HEIGHT - 140}" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="11.5"
        letter-spacing="1.8" fill="${theme.mutedInk}">SCAN TO VERIFY</text>
  ${qr}
  <text x="${CARD_WIDTH - 42}" y="${CARD_HEIGHT - 38}" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="14"
        letter-spacing="1.6" text-anchor="end" fill="${theme.mutedInk}">${xml(input.cardNumber)}</text>
  <text x="70" y="${CARD_HEIGHT - 38}" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="13" letter-spacing="1.4"
        fill="${theme.mutedInk}">${xml(input.isPreview ? 'PREVIEW · NOT A REDEEMABLE CARD' : 'ISSUED BY ' + input.issuer)}</text>
</svg>`;
}

export function buildBackSvg(input: BuildSvgOptions): string {
  const theme = resolveGiftCardTheme(input.themeKey);
  const id = `b${Math.abs(hashCode(input.cardNumber + input.themeKey))}`;
  const value = formatGiftCardValue(input.amount, input.currency);
  const expiry = input.expiresAt ? new Date(input.expiresAt).toISOString().slice(0, 10) : 'No Expiry';
  const code = input.codeMasked || maskGiftCardCode('WMPC-XXXX-XXXX-XXXX');
  const pin = input.pinMasked || 'Not required';
  // The back is a dark metal face: ink/mutedInk are the legible tokens here
  // (panelInk is reserved for light panels and is invisible on this surface).
  const ink = theme.ink;
  const muted = theme.mutedInk;
  const instructions = [
    '1. Sign in to your WMPC account.',
    '2. Add eligible items to your cart.',
    '3. At checkout choose “WMPC Gift Card”.',
    '4. Enter the code (and PIN) to apply it.',
  ];
  const restrictions = wrapText(
    (input.regionRestrictions?.length ? input.regionRestrictions : [`Redeemable in ${input.currency} only.`, 'Not redeemable for cash.']).join(' '),
    32,
    5,
  );
  const qr = input.qrPng ? `<image x="1022" y="196" width="122" height="122" href="data:image/png;base64,${input.qrPng.toString('base64')}" />` : '';
  const barcode = input.barcodePng
    ? `<image x="726" y="576" width="392" height="64" preserveAspectRatio="none" href="data:image/png;base64,${input.barcodePng.toString('base64')}" />`
    : '';
  const panel = (x: number, y: number, w: number, h: number) => `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#ffffff" opacity="0.06"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="none" stroke="${theme.edge}" stroke-width="1" opacity="0.75"/>`;
  const label = (x: number, y: number, text: string) =>
    `<text x="${x}" y="${y}" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="10.5" letter-spacing="2.1" fill="${muted}">${xml(text)}</text>`;
  const mono = 'DejaVu Sans, Helvetica, Arial, sans-serif';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}">
  <defs>${metalDefs(theme, id)}</defs>
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="38" fill="url(#${id}-metal)"/>
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="38" fill="#ffffff" opacity="${theme.foil ? 0.82 : 0.12}"/>
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="38" fill="url(#${id}-glow)" opacity="0.3"/>
  <path d="M 0 520 L 520 720 L 0 720 Z" fill="url(#${id}-sheen)" opacity="0.28"/>
  <rect x="10" y="10" width="${CARD_WIDTH - 20}" height="${CARD_HEIGHT - 20}" rx="30" fill="none" stroke="${theme.edge}" stroke-width="1.2" opacity="0.7"/>
  <rect x="26" y="26" width="${CARD_WIDTH - 52}" height="${CARD_HEIGHT - 52}" rx="22" fill="none" stroke="${theme.accent}" stroke-width="1" opacity="0.28"/>

  <!-- 1. brand header -->
  <g transform="translate(58,54)">
    ${brandMark(theme, 0, 0, 44)}
    <text x="58" y="21" font-family="${mono}" font-size="20" font-weight="700" letter-spacing="3.2" fill="${ink}">WMPC GIFT CARD</text>
    <text x="58" y="41" font-family="${mono}" font-size="10.5" letter-spacing="1.5" fill="${muted}">${xml(truncate(input.productName, 48))}</text>
  </g>
  <!-- 4/5. value + currency -->
  <text x="${CARD_WIDTH - 58}" y="72" text-anchor="end" font-family="${mono}" font-size="11"
        letter-spacing="2" fill="${muted}">VALUE</text>
  <text x="${CARD_WIDTH - 58}" y="112" text-anchor="end" font-family="${mono}" font-size="34"
        font-weight="700" fill="${ink}">${xml(value)}</text>
  <text x="${CARD_WIDTH - 58}" y="134" text-anchor="end" font-family="${mono}" font-size="11"
        letter-spacing="1.8" fill="${muted}">${xml(input.currency)}</text>
  <rect x="58" y="160" width="${CARD_WIDTH - 116}" height="1.2" fill="${theme.edge}" opacity="0.6"/>

  <!-- 2. masked card code (never the redeemable secret) -->
  ${panel(58, 186, 700, 96)}
  ${label(78, 214, 'GIFT CARD CODE (MASKED)')}
  <text x="78" y="252" font-family="${mono}" font-size="27" font-weight="700" letter-spacing="2.4" fill="${ink}">${xml(code)}</text>
  <text x="78" y="272" font-family="${mono}" font-size="10" fill="${muted}">Reveal the full code in your secure WMPC account — never printed here.</text>

  <!-- 3. PIN (masked) and 9. serial -->
  ${panel(58, 294, 300, 76)}
  ${label(78, 320, 'PIN / SECURITY CODE')}
  <text x="78" y="352" font-family="${mono}" font-size="22" font-weight="700" letter-spacing="3" fill="${ink}">${xml(pin)}</text>

  ${panel(374, 294, 384, 76)}
  ${label(394, 320, 'SERIAL NUMBER')}
  <text x="394" y="348" font-family="${mono}" font-size="15" font-weight="600" fill="${ink}">${xml(input.cardNumber)}</text>

  <!-- 12. region & restrictions -->
  ${label(790, 198, 'REGION & RESTRICTIONS')}
  ${restrictions.map((line, i) => `<text x="790" y="${220 + i * 19}" font-family="${mono}" font-size="11" fill="${ink}">${xml(line)}</text>`).join('')}

  <!-- 11. QR (signed verification reference only) -->
  ${qr}
  <text x="1083" y="334" text-anchor="middle" font-family="${mono}" font-size="10" letter-spacing="1.8" fill="${muted}">SCAN TO VERIFY</text>

  <!-- 13. support & redemption URLs -->
  ${label(790, 356, 'SUPPORT & REDEMPTION')}
  <text x="790" y="378" font-family="${mono}" font-size="11" fill="${ink}">${xml(truncate(input.supportUrl, 34))}</text>
  <text x="790" y="396" font-family="${mono}" font-size="11" fill="${ink}">${xml(truncate(input.redemptionUrl, 34))}</text>

  <!-- 7. redemption instructions -->
  ${label(58, 406, 'HOW TO REDEEM')}
  ${instructions.map((line, i) => `<text x="58" y="${430 + i * 22}" font-family="${mono}" font-size="13" fill="${ink}">${xml(line)}</text>`).join('')}

  <!-- 6. issuer / 10. order-receipt / 8. expiry -->
  ${label(58, 536, 'ISSUER')}
  <text x="58" y="558" font-family="${mono}" font-size="12.5" fill="${ink}">${xml(truncate(input.issuer, 46))}</text>
  ${label(58, 590, 'ORDER / RECEIPT')}
  <text x="58" y="612" font-family="${mono}" font-size="12.5" fill="${ink}">${xml(input.orderNumber ?? (input.isPreview ? 'Assigned at purchase' : '—'))}</text>
  ${label(58, 644, 'EXPIRY')}
  <text x="58" y="666" font-family="${mono}" font-size="12.5" fill="${ink}">${xml(expiry)}</text>

  <!-- 11. Code 128 barcode (public serial, never the code) -->
  ${barcode}
  <text x="726" y="664" font-family="${mono}" font-size="10.5" letter-spacing="1.6" fill="${muted}">${xml(input.cardNumber)} · CODE 128</text>
  <text x="726" y="686" font-family="${mono}" font-size="10.5" fill="${muted}">Digital gift card · No cash value · Issued by WMPC</text>
</svg>`;
}

/** Render both faces of a card to PNG buffers. */
export async function renderCardArtwork(input: CardArtworkInput): Promise<RenderedArtwork> {
  const [qrPng, barcodePng] = await Promise.all([qrImage(input.qrPayload, 360), barcodeImage(input.barcodePayload)]);
  const frontSvg = buildFrontSvg({ ...input, qrPng });
  const backSvg = buildBackSvg({ ...input, qrPng, barcodePng });
  const [front, back] = await Promise.all([
    sharp(Buffer.from(frontSvg)).png({ compressionLevel: 9 }).toBuffer(),
    sharp(Buffer.from(backSvg)).png({ compressionLevel: 9 }).toBuffer(),
  ]);
  return { front, back };
}

/** Secret-free catalogue preview: same finish, placeholder identity. */
export async function renderDesignPreview(input: {
  denominationId: number;
  faceValue: number;
  currency: string;
  themeKey: string;
  productName?: string;
  issuer?: string;
}): Promise<RenderedArtwork> {
  const payload: CardArtworkInput = {
    productName: input.productName ?? 'WMPC Gift Card',
    issuer: input.issuer ?? 'WINDELS Marketplace Community (WMPC)',
    cardNumber: 'WMPC-GC-PREVIEW',
    amount: input.faceValue,
    currency: input.currency,
    themeKey: input.themeKey,
    codeMasked: maskGiftCardCode('WMPC-PREVIEW-CARD-0000'),
    pinMasked: maskGiftCardPin('000000'),
    redemptionUrl: `${env.FRONTEND_URL.replace(/\/$/, '')}/gift-cards`,
    supportUrl: `${env.FRONTEND_URL.replace(/\/$/, '')}/help`,
    qrPayload: `${env.FRONTEND_URL.replace(/\/$/, '')}/gift-cards`,
    barcodePayload: 'WMPC-GC-PREVIEW',
    regionRestrictions: [`Issued in ${formatGiftCardValue(input.faceValue, input.currency)} ${input.currency}.`, 'Preview design — not a redeemable card.'],
    isPreview: true,
  };
  return renderCardArtwork(payload);
}

// ------------------------------------------------------------------
// Private storage (files are never inside the public /uploads tree)
// ------------------------------------------------------------------

export function giftCardArtworkDir(): string {
  const base = path.resolve(env.FILE_STORAGE_DIR);
  const dir = `${base}-private${path.sep}gift-cards`;
  return dir;
}

export function artworkPaths(cardId: number, version = 1): { front: string; back: string } {
  const dir = giftCardArtworkDir();
  return {
    front: path.join(dir, `${cardId}-v${version}-front.png`),
    back: path.join(dir, `${cardId}-v${version}-back.png`),
  };
}

/** Persist artwork privately and return RELATIVE keys (never public URLs). */
export async function saveCardArtwork(cardId: number, artwork: RenderedArtwork, version = 1) {
  const dir = giftCardArtworkDir();
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const paths = artworkPaths(cardId, version);
  await Promise.all([fs.writeFile(paths.front, artwork.front, { mode: 0o600 }), fs.writeFile(paths.back, artwork.back, { mode: 0o600 })]);
  return {
    front_key: path.relative(giftCardArtworkDir(), paths.front),
    back_key: path.relative(giftCardArtworkDir(), paths.back),
  };
}

export async function readCardArtworkFile(relativeKey: string): Promise<Buffer> {
  // Defence in depth: only basenames inside the private gift-card directory
  // are readable, so a manipulated DB value cannot traverse the filesystem.
  const safe = path.basename(String(relativeKey ?? ''));
  if (!safe) throw createError(404, 'ARTWORK_NOT_FOUND', 'Gift card artwork is not available yet');
  const file = path.join(giftCardArtworkDir(), safe);
  try {
    return await fs.readFile(file);
  } catch {
    throw createError(404, 'ARTWORK_NOT_FOUND', 'Gift card artwork is not available yet');
  }
}

function hashCode(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) | 0;
  return hash;
}
