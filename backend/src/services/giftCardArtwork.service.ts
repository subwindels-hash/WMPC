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

/**
 * Is this finish dark enough that the back face needs a deepening veil?
 *
 * The card back used to paint a `#ffffff` rect at 82% opacity over every foil
 * finish. On a light finish that is a gentle highlight; on BLACK_GOLD_VIP it
 * erased the black entirely and left pale cream ink (#F8EDC9) on near-white —
 * the "washed out grey card" users reported.
 *
 * The answer is not "is the base light?" but "which way round are the base and
 * its own ink?". Rich golds (SIGNATURE_GOLD #B8860B) sit at a mid luminance and
 * carry near-black ink, so a blind luminance threshold would darken them and
 * destroy that ink's contrast. Comparing the two always picks the treatment
 * that increases contrast on this particular finish.
 */
export function isDarkFinish(theme: GiftCardTheme): boolean {
  const luminance = (hex: string, fallback: number) => {
    const digits = String(hex ?? '').replace('#', '');
    if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(digits)) return fallback;
    const full = digits.length === 3 ? digits.split('').map((c) => c + c).join('') : digits;
    const channel = (offset: number) => parseInt(full.slice(offset, offset + 2), 16) / 255;
    const linear = (value: number) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear(channel(0)) + 0.7152 * linear(channel(2)) + 0.0722 * linear(channel(4));
  };
  const base = luminance(theme.base, 0.5);
  const ink = luminance(theme.ink, base < 0.35 ? 0.9 : 0.1);
  // Ink close to the base (a low-contrast theme) falls back to absolute darkness.
  if (Math.abs(ink - base) < 0.02) return base < 0.35;
  return base < ink;
}

/** Readable, protocol-free URL for the printed card. */
function displayUrl(url: string, max = 30): string {
  const cleaned = String(url ?? '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');
  return truncate(cleaned, max);
}

export function buildBackSvg(input: BuildSvgOptions): string {
  const theme = resolveGiftCardTheme(input.themeKey);
  const id = `b${Math.abs(hashCode(input.cardNumber + input.themeKey))}`;
  const value = formatGiftCardValue(input.amount, input.currency);
  const expiry = input.expiresAt ? new Date(input.expiresAt).toISOString().slice(0, 10) : 'No Expiry';
  const code = input.codeMasked || maskGiftCardCode('WMPC-XXXX-XXXX-XXXX');
  const pin = input.pinMasked || 'Not required';
  const dark = isDarkFinish(theme);
  const vip = theme.key === 'BLACK_GOLD_VIP';
  // ink/mutedInk are authored to contrast with this finish; panelInk is only
  // for the white QR/barcode plates.
  const ink = theme.ink;
  const muted = theme.mutedInk;
  const panelTop = dark ? '#ffffff' : '#000000';
  const instructions = [
    '1. Sign in to your WMPC account.',
    '2. Add eligible items to your cart.',
    '3. At checkout choose “WMPC Gift Card”.',
    '4. Enter the code (and PIN) to apply it.',
  ];
  const restrictions = wrapText(
    (input.regionRestrictions?.length ? input.regionRestrictions : [`Redeemable in ${input.currency} only.`, 'Not redeemable for cash.']).join(' '),
    27,
    4,
  );
  const qr = input.qrPng ? `<image x="966" y="196" width="164" height="164" href="data:image/png;base64,${input.qrPng.toString('base64')}" />` : '';
  // Full-width strip: a 23-character Code 128 needs ~288 modules, so a narrow
  // right-hand block pushed each bar under the 7.5 mil print minimum. At 1056px
  // across a 3.375in card the modules print at ~10 mil and scan reliably.
  const barcode = input.barcodePng
    ? `<image x="72" y="618" width="1056" height="44" preserveAspectRatio="none" href="data:image/png;base64,${input.barcodePng.toString('base64')}" />`
    : '';
  const panel = (x: number, y: number, w: number, h: number, radius = 14) => `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${panelTop}" opacity="0.055"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="none" stroke="${theme.edge}" stroke-width="1" opacity="0.85"/>
    <rect x="${x}" y="${y}" width="${w}" height="2" rx="1" fill="url(#${id}-accent)" opacity="0.55"/>`;
  const label = (x: number, y: number, text: string, ls = 1.9, size = 14.5) =>
    `<text x="${x}" y="${y}" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="${size}" font-weight="600" letter-spacing="${ls}" fill="${muted}">${xml(text)}</text>`;
  const mono = 'DejaVu Sans, Helvetica, Arial, sans-serif';
  const serif = 'DejaVu Serif, Georgia, Times New Roman, serif';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}">
  <defs>
    ${metalDefs(theme, id)}
    <radialGradient id="${id}-vip" cx="18%" cy="12%" r="78%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="${dark ? 0.16 : 0.10}"/>
      <stop offset="55%" stop-color="${theme.accent}" stop-opacity="0.03"/>
      <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id}-rule" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0"/>
      <stop offset="18%" stop-color="${theme.accent}" stop-opacity="0.85"/>
      <stop offset="50%" stop-color="${theme.accentAlt}" stop-opacity="0.75"/>
      <stop offset="82%" stop-color="${theme.accent}" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <!-- metal body: deepened on dark finishes, softened on light ones -->
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="38" fill="url(#${id}-metal)"/>
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="38" fill="${dark ? '#000000' : '#ffffff'}" opacity="${dark ? 0.34 : 0.10}"/>
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="38" fill="url(#${id}-vip)"/>
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="38" fill="url(#${id}-glow)" opacity="${dark ? 0.18 : 0.10}"/>
  <path d="M 0 520 L 520 720 L 0 720 Z" fill="url(#${id}-sheen)" opacity="${dark ? 0.16 : 0.22}"/>
  <path d="M 780 0 L 1200 0 L 1200 300 Z" fill="#ffffff" opacity="${dark ? 0.03 : 0.08}"/>

  <!-- bevelled frame + VIP gold detailing -->
  <rect x="10" y="10" width="${CARD_WIDTH - 20}" height="${CARD_HEIGHT - 20}" rx="30" fill="none" stroke="${theme.edge}" stroke-width="1.2" opacity="0.9"/>
  <rect x="26" y="26" width="${CARD_WIDTH - 52}" height="${CARD_HEIGHT - 52}" rx="22" fill="none" stroke="${theme.accent}" stroke-width="1" opacity="0.42"/>
  <rect x="26" y="26" width="${CARD_WIDTH - 52}" height="4" rx="2" fill="url(#${id}-rule)" opacity="0.95"/>
  <rect x="26" y="${CARD_HEIGHT - 30}" width="${CARD_WIDTH - 52}" height="4" rx="2" fill="url(#${id}-rule)" opacity="0.8"/>

  <!-- 1. brand + VIP mark -->
  ${brandMark(theme, 56, 46, 46)}
  <text x="116" y="72" font-family="${mono}" font-size="23" font-weight="700" letter-spacing="3.4" fill="${ink}">WMPC GIFT CARD</text>
  <text x="116" y="96" font-family="${mono}" font-size="15" letter-spacing="1.4" fill="${muted}">${xml(truncate(input.productName, 44))}</text>
  ${vip ? `<g transform="translate(56,112)">
    <rect width="186" height="30" rx="15" fill="url(#${id}-accent)" opacity="0.20"/>
    <rect width="186" height="30" rx="15" fill="none" stroke="${theme.accent}" stroke-width="1" opacity="0.75"/>
    <text x="93" y="20" text-anchor="middle" font-family="${mono}" font-size="12.5" font-weight="700" letter-spacing="3" fill="${theme.accent}">BLACK GOLD VIP</text>
  </g>` : ''}

  <!-- 4/5. value + currency -->
  <text x="${CARD_WIDTH - 56}" y="62" text-anchor="end" font-family="${mono}" font-size="14.5" font-weight="600" letter-spacing="2.2" fill="${muted}">VALUE</text>
  <text x="${CARD_WIDTH - 56}" y="112" text-anchor="end" font-family="${serif}" font-size="46" font-weight="700" fill="${ink}">${xml(value)}</text>
  <text x="${CARD_WIDTH - 56}" y="138" text-anchor="end" font-family="${mono}" font-size="15" letter-spacing="1.8" fill="${muted}">${xml(input.currency)} · ${xml(theme.name.toUpperCase())}</text>
  <rect x="56" y="158" width="${CARD_WIDTH - 112}" height="1.4" fill="url(#${id}-rule)" opacity="0.7"/>

  <!-- 2. masked card code — the redeemable secret never reaches this image -->
  ${panel(56, 180, 640, 104)}
  ${label(76, 210, 'GIFT CARD CODE (MASKED)')}
  <text x="76" y="254" font-family="${mono}" font-size="32" font-weight="700" letter-spacing="2.6" fill="${ink}">${xml(code)}</text>
  <text x="76" y="274" font-family="${mono}" font-size="14" fill="${muted}">Full code is revealed only in your secure WMPC account.</text>

  <!-- 3. PIN (masked) + 9. serial -->
  ${panel(56, 298, 300, 82)}
  ${label(76, 324, 'PIN / SECURITY CODE', 1.6)}
  <text x="76" y="358" font-family="${mono}" font-size="26" font-weight="700" letter-spacing="4" fill="${ink}">${xml(pin)}</text>

  ${panel(372, 298, 324, 82)}
  ${label(392, 324, 'SERIAL NUMBER', 1.6)}
  <text x="392" y="356" font-family="${mono}" font-size="17" font-weight="700" letter-spacing="0.6" fill="${ink}">${xml(input.cardNumber)}</text>

  <!-- 7. redemption instructions -->
  ${label(56, 414, 'HOW TO REDEEM')}
  ${instructions.map((line, i) => `<text x="56" y="${442 + i * 28}" font-family="${mono}" font-size="18.5" fill="${ink}">${xml(line)}</text>`).join('')}

  <!-- 12. region & restrictions (left of the QR, never under it) -->
  ${label(728, 200, 'REGION & RESTRICTIONS', 1.1, 13.5)}
  ${restrictions.map((line, i) => `<text x="728" y="${226 + i * 21}" font-family="${mono}" font-size="15" fill="${ink}">${xml(line)}</text>`).join('')}

  <!-- 13. support & redemption -->
  ${label(728, 320, 'SUPPORT & REDEMPTION', 1.1, 13.5)}
  <text x="728" y="346" font-family="${mono}" font-size="15" fill="${ink}">${xml(displayUrl(input.supportUrl))}</text>
  <text x="728" y="368" font-family="${mono}" font-size="15" fill="${ink}">${xml(displayUrl(input.redemptionUrl))}</text>

  <!-- 13b. owner / recipient -->
  ${label(728, 414, 'OWNER / RECIPIENT', 1.6)}
  <text x="728" y="440" font-family="${mono}" font-size="17" font-weight="600" fill="${ink}">${xml(truncate(input.recipientName || 'Bearer card', 24))}</text>

  <!-- 11. QR — white quiet-zone plate keeps it scannable on black -->
  <g>
    <rect x="952" y="182" width="192" height="192" rx="12" fill="#ffffff"/>
    <rect x="952" y="182" width="192" height="192" rx="12" fill="none" stroke="${theme.accent}" stroke-width="1.6" opacity="0.85"/>
    ${qr}
    <text x="1048" y="396" text-anchor="middle" font-family="${mono}" font-size="14" letter-spacing="2" fill="${muted}">SCAN TO VERIFY</text>
  </g>

  <!-- band separator -->
  <rect x="56" y="548" width="${CARD_WIDTH - 112}" height="1.1" fill="url(#${id}-rule)" opacity="0.45"/>

  <!-- 6/8/10. issuer, order/receipt, expiry, issue date -->
  ${label(56, 572, 'ORDER / RECEIPT', 1.4, 13.5)}
  <text x="56" y="596" font-family="${mono}" font-size="17" font-weight="600" fill="${ink}">${xml(truncate(input.orderNumber ?? (input.isPreview ? 'Assigned at purchase' : '—'), 22))}</text>
  ${label(272, 572, 'EXPIRY', 1.4, 13.5)}
  <text x="272" y="596" font-family="${mono}" font-size="17" font-weight="600" fill="${ink}">${xml(expiry)}</text>
  ${label(452, 572, 'ISSUED ON', 1.4, 13.5)}
  <text x="452" y="596" font-family="${mono}" font-size="17" font-weight="600" fill="${ink}">${xml(input.issuedAt ? new Date(input.issuedAt).toISOString().slice(0, 10) : '—')}</text>
  ${label(700, 572, 'ISSUER', 1.4, 13.5)}
  <text x="700" y="596" font-family="${mono}" font-size="14.5" fill="${ink}">${xml(truncate(input.issuer, 42))}</text>

  <!-- 11. Code 128 barcode, full width on its own white plate -->
  <g>
    <rect x="56" y="612" width="${CARD_WIDTH - 112}" height="82" rx="12" fill="#ffffff"/>
    <rect x="56" y="612" width="${CARD_WIDTH - 112}" height="82" rx="12" fill="none" stroke="${theme.accent}" stroke-width="1.4" opacity="0.8"/>
    ${barcode}
    <text x="72" y="682" font-family="${mono}" font-size="13" font-weight="600" fill="${theme.panelInk}">${xml(input.cardNumber)} · CODE 128 · Digital gift card · No cash value · Issued by WMPC</text>
  </g>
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
