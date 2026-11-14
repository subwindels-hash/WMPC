// ============================================================
// WMPC — WINDELS Barcode & Label Studio — barcode & QR engine.
//
// Generation is server-side and authoritative: the browser never
// decides what a valid barcode is. Every symbology declares its
// own validation rule here, so an invalid submission is refused
// with a meaningful error BEFORE any encoder runs — bwip-js is
// the encoder, not the validator of last resort.
//
// Encoders (both already platform dependencies, no new packages):
//   • bwip-js  — linear / 2D / GS1 symbologies (PNG buffer + SVG)
//   • qrcode   — QR + Micro QR payloads (PNG buffer + SVG)
//
// Honesty rules:
//   • A symbology that fails validation reports VALID=false with
//     typed errors — never an empty or silently wrong image.
//   • GS1 check digits are computed only for the canonical GTIN
//     lengths; anything else must arrive complete.
//   • `decodeBarcodePng` (zxing-wasm, used by tests and the
//     optional self-check) proves the PNG actually decodes — a
//     generated image is not "valid" until it reads back.
// ============================================================

import bwipJs from 'bwip-js';
import QRCode from 'qrcode';
import { createError } from '../middleware/errorHandler.js';

// ------------------------------------------------------------------
// Symbology registry
// ------------------------------------------------------------------

export type SymbologyGroup = 'LINEAR' | 'GS1' | '2D' | 'PAYLOAD';

export interface SymbologyDefinition {
  id: string;
  label: string;
  group: SymbologyGroup;
  /** bwip-js encoder id; null when the QR engine handles it. */
  bwipId: string | null;
  /** Human-readable description shown in the picker. */
  description: string;
  /** GS1 check-digit auto-completion is offered for this symbology. */
  autoCheckDigit: boolean;
  maxLength: number;
}

/** Charset shared by Code 39 / Code 93 standard variants. */
const CODE39_93_CHARSET = /^[0-9A-Z\-. $/+%]+$/;
const CODABAR_BODY = /^[0-9\-$.:/+]+$/;
const CODABAR_ENDS = /^[A-D]$/;

export const SYMOLOGIES: SymbologyDefinition[] = [
  { id: 'CODE_128', label: 'Code 128', group: 'LINEAR', bwipId: 'code128', autoCheckDigit: false, maxLength: 80, description: 'High-density linear code for any ASCII data; the general-purpose retail/logistics default.' },
  { id: 'CODE_39', label: 'Code 39', group: 'LINEAR', bwipId: 'code39', autoCheckDigit: false, maxLength: 80, description: 'Classic alphanumeric code (0-9, A-Z, space, - . $ / + %).' },
  { id: 'CODE_93', label: 'Code 93', group: 'LINEAR', bwipId: 'code93', autoCheckDigit: false, maxLength: 80, description: 'Compact alphanumeric code with built-in check characters.' },
  { id: 'EAN_8', label: 'EAN-8', group: 'GS1', bwipId: 'ean8', autoCheckDigit: true, maxLength: 8, description: 'Short GS1 retail code for small packages (7 digits + check).' },
  { id: 'EAN_13', label: 'EAN-13', group: 'GS1', bwipId: 'ean13', autoCheckDigit: true, maxLength: 13, description: 'Standard GS1 retail barcode (12 digits + check).' },
  { id: 'UPC_A', label: 'UPC-A', group: 'GS1', bwipId: 'upca', autoCheckDigit: true, maxLength: 12, description: 'North-American retail code (11 digits + check).' },
  { id: 'UPC_E', label: 'UPC-E', group: 'GS1', bwipId: 'upce', autoCheckDigit: false, maxLength: 8, description: 'Zero-suppressed UPC (7 or 8 digits including the check digit).' },
  { id: 'ITF_14', label: 'ITF-14', group: 'GS1', bwipId: 'itf14', autoCheckDigit: true, maxLength: 14, description: 'GS1 ITF code for corrugated boxes (13 digits + check).' },
  { id: 'CODABAR', label: 'Codabar', group: 'LINEAR', bwipId: 'rationalizedCodabar', autoCheckDigit: false, maxLength: 80, description: 'Numeric code with A-D start/stop characters (libraries, blood banks).' },
  { id: 'INTERLEAVED_2OF5', label: 'Interleaved 2 of 5', group: 'LINEAR', bwipId: 'interleaved2of5', autoCheckDigit: false, maxLength: 80, description: 'Dense numeric code; even digit count (a leading 0 is added automatically).' },
  { id: 'ISBN', label: 'ISBN', group: 'GS1', bwipId: 'isbn', autoCheckDigit: true, maxLength: 17, description: 'Book ISBN-10 / ISBN-13 (check digit verified or derived).' },
  { id: 'GS1_128', label: 'GS1-128', group: 'GS1', bwipId: 'gs1-128', autoCheckDigit: false, maxLength: 200, description: 'GS1 Application Identifier syntax, e.g. (01)04012345678901(10)ABC123.' },
  { id: 'DATA_MATRIX', label: 'Data Matrix', group: '2D', bwipId: 'datamatrix', autoCheckDigit: false, maxLength: 1500, description: 'Compact 2D matrix code for small items and PCB marking.' },
  { id: 'GS1_DATA_MATRIX', label: 'GS1 DataMatrix', group: 'GS1', bwipId: 'gs1datamatrix', autoCheckDigit: false, maxLength: 1500, description: 'Data Matrix carrying GS1 Application Identifiers, e.g. (01)(21).' },
  { id: 'PDF417', label: 'PDF417', group: '2D', bwipId: 'pdf417', autoCheckDigit: false, maxLength: 1800, description: 'Stacked linear 2D code with high data capacity (IDs, documents).' },
  { id: 'AZTEC', label: 'Aztec', group: '2D', bwipId: 'azteccode', autoCheckDigit: false, maxLength: 2000, description: 'Bullseye-pattern 2D code used on transport tickets.' },
  { id: 'QR_CODE', label: 'QR Code', group: 'PAYLOAD', bwipId: null, autoCheckDigit: false, maxLength: 2953, description: 'Quick Response code — handled by the dedicated QR engine with payload builders.' },
];

const SYMOLOGY_BY_ID = new Map(SYMOLOGIES.map((s) => [s.id, s]));

export function getSymbology(id: string): SymbologyDefinition {
  const found = SYMOLOGY_BY_ID.get(String(id || '').toUpperCase());
  if (!found) {
    throw createError(400, 'UNKNOWN_SYMBOLOGY', `Unsupported barcode type "${id}"`);
  }
  return found;
}

// ------------------------------------------------------------------
// GS1 check digits
// ------------------------------------------------------------------
// Reused from the unified barcode-search module — the scan side and the
// generation side must never disagree about what a valid check digit is.

export { gs1CheckDigit } from './barcodeSearch.service.js';
import { gs1CheckDigit } from './barcodeSearch.service.js';

function withCheckDigit(payload: string): string {
  return payload + String(gs1CheckDigit(payload));
}

function checkGs1(input: string, payloadLen: number, label: string): { value?: string; errors: string[] } {
  if (!/^\d+$/.test(input)) {
    return { errors: [`${label} must contain only digits (0-9).`] };
  }
  if (input.length === payloadLen) {
    return { value: withCheckDigit(input), errors: [] };
  }
  if (input.length === payloadLen + 1) {
    const expected = gs1CheckDigit(input.slice(0, payloadLen));
    if (expected !== Number(input[payloadLen])) {
      return { errors: [`${label} check digit is incorrect — expected ${expected}, received ${input[payloadLen]}.`] };
    }
    return { value: input, errors: [] };
  }
  return { errors: [`${label} must be ${payloadLen} digits (check digit auto-added) or ${payloadLen + 1} digits (with a valid check digit).`] };
}

// ------------------------------------------------------------------
// Validation
// ------------------------------------------------------------------

export interface BarcodeValidation {
  valid: boolean;
  symbology: string;
  /** Normalised value the encoder will actually receive. */
  normalized: string;
  errors: string[];
  warnings: string[];
}

function validateGs1AiSyntax(data: string, label: string): string[] {
  if (!data.trim()) return [`${label} data is empty.`];
  if (!data.includes('(')) {
    return [`${label} must use GS1 Application Identifier syntax, e.g. (01)04012345678901(10)ABC123.`];
  }
  const re = /\((\d{2,4})\)([^()]*)/g;
  let consumed = 0;
  let matches = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(data)) !== null) {
    if (m.index !== consumed) break;
    if (!/^\d{2,4}$/.test(m[1])) break;
    matches += 1;
    consumed = re.lastIndex;
  }
  if (matches === 0 || consumed !== data.length) {
    return [`${label} has malformed Application Identifiers — each AI must look like (01)value with digits inside the parentheses and no nested parentheses.`];
  }
  return [];
}

export function validateBarcodeInput(rawSymbology: string, rawData: unknown): BarcodeValidation {
  const def = getSymbology(rawSymbology);
  const errors: string[] = [];
  const warnings: string[] = [];
  const data = String(rawData ?? '').replace(/[\r\n\t]/g, ' ').trim();

  if (!data) {
    errors.push('Data to encode is empty.');
    return { valid: false, symbology: def.id, normalized: '', errors, warnings };
  }
  if (data.length > def.maxLength) {
    errors.push(`Data is too long for ${def.label}: ${data.length} characters, maximum ${def.maxLength}.`);
    return { valid: false, symbology: def.id, normalized: '', errors, warnings };
  }

  let normalized = data;

  switch (def.id) {
    case 'EAN_13': {
      const r = checkGs1(data, 12, 'EAN-13');
      errors.push(...r.errors);
      if (r.value) normalized = r.value;
      break;
    }
    case 'EAN_8': {
      const r = checkGs1(data, 7, 'EAN-8');
      errors.push(...r.errors);
      if (r.value) normalized = r.value;
      break;
    }
    case 'UPC_A': {
      const r = checkGs1(data, 11, 'UPC-A');
      errors.push(...r.errors);
      if (r.value) normalized = r.value;
      break;
    }
    case 'ITF_14': {
      const r = checkGs1(data, 13, 'ITF-14');
      errors.push(...r.errors);
      if (r.value) normalized = r.value;
      break;
    }
    case 'ISBN': {
      const digits = data.replace(/[-\s]/g, '');
      if (/^\d{9}[\dX]$/.test(digits)) {
        // ISBN-10: bwip-js renders it as EAN-13 after978 prefixing; verify the
        // mod-11 check here so an invalid ISBN-10 never reaches the encoder.
        let sum = 0;
        for (let i = 0; i < 10; i += 1) {
          const c = digits[i] === 'X' ? 10 : Number(digits[i]);
          sum += c * (10 - i);
        }
        if (sum % 11 !== 0) errors.push('ISBN-10 check character is incorrect.');
        else normalized = digits;
      } else if (/^\d{13}$/.test(digits)) {
        const r = checkGs1(digits, 12, 'ISBN-13');
        errors.push(...r.errors);
        if (r.value) normalized = r.value;
      } else if (/^\d{12}$/.test(digits)) {
        const r = checkGs1(digits, 12, 'ISBN-13');
        errors.push(...r.errors);
        if (r.value) normalized = r.value;
      } else {
        errors.push('ISBN must be 10 characters (ISBN-10, ending in a digit or X) or 13 digits (ISBN-13).');
      }
      break;
    }
    case 'UPC_E': {
      if (!/^\d{7}$|^\d{8}$/.test(data)) {
        errors.push('UPC-E must be 7 digits (6 + check) or 8 digits (number system + 6 + check).');
      } else {
        normalized = data;
      }
      break;
    }
    case 'CODE_39': {
      if (!CODE39_93_CHARSET.test(data)) {
        errors.push('Code 39 accepts only 0-9, A-Z, space and the characters - . $ / + % (lower-case letters are upper-cased).');
      } else {
        normalized = data.toUpperCase();
      }
      break;
    }
    case 'CODE_93': {
      if (!CODE39_93_CHARSET.test(data)) {
        errors.push('Code 93 accepts only 0-9, A-Z, space and the characters - . $ / + % (lower-case letters are upper-cased).');
      } else {
        normalized = data.toUpperCase();
      }
      break;
    }
    case 'CODE_128': {
      // Code 128 encodes full ASCII (0-127) via code set switching.
      // eslint-disable-next-line no-control-regex
      if (/[\u0000-\u001f\u007f]/.test(data)) {
        warnings.push('Control characters are encoded literally; verify the reader expects them.');
      }
      break;
    }
    case 'CODABAR': {
      const first = data[0];
      const last = data[data.length - 1];
      if (!CODABAR_ENDS.test(first) || !CODABAR_ENDS.test(last)) {
        errors.push('Codabar must start and end with A, B, C or D (e.g. A1234567B).');
        break;
      }
      const body = data.slice(1, -1);
      if (body.length < 1 || !CODABAR_BODY.test(body)) {
        errors.push('Codabar accepts digits plus the characters - $ : / . + between the start/stop characters.');
        break;
      }
      if (first === last && data.length < 3) {
        errors.push('Codabar data between the start/stop characters is too short.');
      }
      break;
    }
    case 'INTERLEAVED_2OF5': {
      if (!/^\d+$/.test(data)) {
        errors.push('Interleaved 2 of 5 accepts digits only.');
        break;
      }
      if (data.length % 2 !== 0) {
        normalized = `0${data}`;
        warnings.push(`Interleaved 2 of 5 needs an even digit count — a leading 0 was added ("${normalized}").`);
      }
      break;
    }
    case 'GS1_128':
    case 'GS1_DATA_MATRIX': {
      errors.push(...validateGs1AiSyntax(data, def.label));
      break;
    }
    case 'DATA_MATRIX':
    case 'PDF417':
    case 'AZTEC':
    case 'QR_CODE': {
      if (!data.trim()) errors.push(`${def.label} data is empty.`);
      break;
    }
    default:
      break;
  }

  return { valid: errors.length === 0, symbology: def.id, normalized: errors.length === 0 ? normalized : '', errors, warnings };
}

// ------------------------------------------------------------------
// Generation options
// ------------------------------------------------------------------

export interface BarcodeRenderOptions {
  /** Pixels per module (1-10). Default 3. */
  scale?: number;
  /** Bar height in mm for linear codes (1-200). Default 12. */
  height?: number;
  /** Target width in mm for 2D codes (10-200). Default 30. */
  width?: number;
  /** Quiet-zone padding in modules (0-20). Default 10 for 2D, 10 for linear. */
  margin?: number;
  /** N | L | R | B (0°/90°/270°/180°). Default N. */
  rotation?: 'N' | 'L' | 'R' | 'B';
  /** Human-readable interpretation under the bars. Default true for linear. */
  humanReadable?: boolean;
  /** Foreground colour (hex, no #). Default 000000. */
  foreground?: string;
  /** Background colour (hex, no #). Default FFFFFF. */
  background?: string;
}

export interface GeneratedBarcode {
  symbology: string;
  format: 'PNG' | 'SVG';
  /** base64 payload (PNG) or raw SVG document (SVG). */
  content: string;
  widthPx: number;
  heightPx: number;
  /** Value actually encoded (after check-digit completion, etc.). */
  encoded: string;
  warnings: string[];
  humanReadable: boolean;
}

const HEX_COLOR = /^[0-9A-Fa-f]{6}$/;

function normalizeRenderOptions(raw: BarcodeRenderOptions | undefined, def: SymbologyDefinition): {
  opts: Required<Pick<BarcodeRenderOptions, 'scale' | 'height' | 'width' | 'margin' | 'rotation' | 'humanReadable' | 'foreground' | 'background'>>;
  errors: string[];
} {
  const errors: string[] = [];
  const clamp = (v: unknown, min: number, max: number, dflt: number, name: string): number => {
    const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : dflt;
    if (n < min || n > max) {
      errors.push(`${name} must be between ${min} and ${max}.`);
      return Math.min(max, Math.max(min, n));
    }
    return n;
  };
  const color = (v: unknown, dflt: string, name: string): string => {
    if (v === undefined || v === null || v === '') return dflt;
    const s = String(v).replace(/^#/, '');
    if (!HEX_COLOR.test(s)) {
      errors.push(`${name} must be a 6-digit hex colour (e.g. 000000).`);
      return dflt;
    }
    return s.toUpperCase();
  };
  const rotation = (raw?.rotation ?? 'N').toUpperCase();
  if (!['N', 'L', 'R', 'B'].includes(rotation)) {
    errors.push('rotation must be N (0°), L (90°), R (270°) or B (180°).');
  }
  const isLinear = def.group === 'LINEAR' || def.group === 'GS1';
  return {
    opts: {
      scale: clamp(raw?.scale, 1, 10, 3, 'scale'),
      height: clamp(raw?.height, 1, 200, isLinear ? 12 : 30, 'height'),
      width: clamp(raw?.width, 10, 200, 30, 'width'),
      margin: clamp(raw?.margin, 0, 20, def.group === '2D' || def.group === 'PAYLOAD' ? 4 : 10, 'margin'),
      rotation: rotation as 'N' | 'L' | 'R' | 'B',
      humanReadable: typeof raw?.humanReadable === 'boolean' ? raw.humanReadable : isLinear,
      foreground: color(raw?.foreground, '000000', 'foreground'),
      background: color(raw?.background, 'FFFFFF', 'background'),
    },
    errors,
  };
}

function bwipOptionsFor(
  def: SymbologyDefinition,
  text: string,
  opts: ReturnType<typeof normalizeRenderOptions>['opts'],
): Record<string, unknown> {
  const linear = def.group === 'LINEAR' || def.group === 'GS1';
  const options: Record<string, unknown> = {
    bcid: def.bwipId!,
    text,
    scale: opts.scale,
    rot: opts.rotation,
    includetext: linear && opts.humanReadable,
    inkcolor: opts.foreground,
    backgroundcolor: opts.background,
    paddingwidth: opts.margin,
    paddingheight: opts.margin,
  };
  if (linear) {
    options.height = opts.height;
  } else {
    options.width = opts.width;
    options.height = opts.height;
  }
  if (linear && opts.humanReadable) {
    options.textxalign = 'center';
    options.textsize = Math.max(8, opts.scale * 3);
  }
  return options;
}

async function measurePng(buf: Buffer): Promise<{ width: number; height: number }> {
  const sharp = (await import('sharp')).default;
  const meta = await sharp(buf).metadata();
  return { width: meta.width ?? 0, height: meta.height ?? 0 };
}

// ------------------------------------------------------------------
// Barcode generation
// ------------------------------------------------------------------

export interface GenerateBarcodeInput {
  symbology: string;
  data: string;
  format?: 'PNG' | 'SVG';
  options?: BarcodeRenderOptions;
}

export async function generateBarcode(input: GenerateBarcodeInput): Promise<GeneratedBarcode> {
  const def = getSymbology(input.symbology);
  const validation = validateBarcodeInput(def.id, input.data);
  if (!validation.valid) {
    throw createError(422, 'INVALID_BARCODE_DATA', validation.errors.join(' '));
  }
  const format = input.format === 'SVG' ? 'SVG' : 'PNG';

  // QR goes through the QR engine so the payload builders and error
  // correction options stay in one place.
  if (def.id === 'QR_CODE') {
    const qr = await generateQr({ payloadType: 'TEXT', text: validation.normalized, format, options: input.options ? {
      width: input.options.width ? Math.round(input.options.width * 8) : 300,
      margin: input.options.margin,
      foreground: input.options.foreground ? `#${input.options.foreground}` : undefined,
      background: input.options.background ? `#${input.options.background}` : undefined,
      rotation: input.options.rotation,
      humanReadable: false,
      scale: input.options.scale,
      height: input.options.height,
    } : undefined });
    return {
      symbology: def.id,
      format,
      content: qr.content,
      widthPx: qr.widthPx,
      heightPx: qr.heightPx,
      encoded: qr.payload,
      warnings: validation.warnings,
      humanReadable: false,
    };
  }

  const { opts, errors } = normalizeRenderOptions(input.options, def);
  if (errors.length) throw createError(422, 'INVALID_RENDER_OPTIONS', errors.join(' '));

  const bwipOpts = bwipOptionsFor(def, validation.normalized, opts);
  try {
    if (format === 'SVG') {
      const svg = await bwipJs.toSVG(bwipOpts as never);
      return {
        symbology: def.id,
        format: 'SVG',
        content: svg,
        widthPx: 0,
        heightPx: 0,
        encoded: validation.normalized,
        warnings: validation.warnings,
        humanReadable: bwipOpts.includetext === true,
      };
    }
    const buf = await bwipJs.toBuffer(bwipOpts as never);
    const dims = await measurePng(buf);
    return {
      symbology: def.id,
      format: 'PNG',
      content: buf.toString('base64'),
      widthPx: dims.width,
      heightPx: dims.height,
      encoded: validation.normalized,
      warnings: validation.warnings,
      humanReadable: bwipOpts.includetext === true,
    };
  } catch (error) {
    // bwip-js remains the last line of defence for encoder-specific limits
    // (capacity, invalid character sets for a given code set, …).
    const message = String((error as Error).message || error);
    throw createError(422, 'BARCODE_ENCODING_FAILED', `${def.label} could not encode this data: ${message}`);
  }
}

// ------------------------------------------------------------------
// QR payloads
// ------------------------------------------------------------------

export type QrPayloadType =
  | 'URL' | 'TEXT' | 'VCARD' | 'MECARD' | 'EMAIL' | 'PHONE' | 'SMS'
  | 'WIFI' | 'PRODUCT' | 'ORDER' | 'PAYMENT_REF';

export interface QrPayloadInput {
  payloadType: QrPayloadType;
  /** TEXT / URL */
  text?: string;
  url?: string;
  /** vCard / MeCard */
  fullName?: string;
  organisation?: string;
  /** Alias accepted from the business-card/vCard flows. */
  company?: string;
  title?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  note?: string;
  /** EMAIL / SMS / PHONE / SMS */
  subject?: string;
  message?: string;
  recipient?: string;
  /** WIFI */
  ssid?: string;
  password?: string;
  encryption?: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
  /** PRODUCT / ORDER — WMPC identifiers the studio links back to. */
  productPath?: string;
  orderNumber?: string;
}

export interface QrGenerationResult {
  payloadType: QrPayloadType;
  payload: string;
  format: 'PNG' | 'SVG';
  content: string;
  widthPx: number;
  heightPx: number;
  errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H';
}

export interface QrRenderOptions {
  width?: number;
  margin?: number;
  errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
  foreground?: string;
  background?: string;
}

function escWifi(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

export function buildQrPayload(input: QrPayloadInput): string {
  const t = String(input.text ?? '').trim();
  const u = String(input.url ?? input.productPath ?? '').trim();
  switch (input.payloadType) {
    case 'URL': {
      if (!u) throw createError(422, 'QR_FIELD_REQUIRED', 'A URL is required.');
      try {
        const parsed = new URL(u.includes('://') ? u : `https://${u}`);
        if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('scheme');
        return parsed.toString();
      } catch {
        throw createError(422, 'QR_INVALID_URL', 'Enter a valid http(s) URL, e.g. https://example.com.');
      }
    }
    case 'TEXT': {
      if (!t) throw createError(422, 'QR_FIELD_REQUIRED', 'Text to encode is required.');
      return t;
    }
    case 'EMAIL': {
      const to = String(input.recipient ?? input.email ?? '').trim();
      if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
        throw createError(422, 'QR_INVALID_EMAIL', 'Enter a valid e-mail address.');
      }
      const params = new URLSearchParams();
      if (input.subject) params.set('subject', input.subject);
      if (input.message) params.set('body', input.message);
      const qs = params.toString();
      return `mailto:${to}${qs ? `?${qs}` : ''}`;
    }
    case 'PHONE': {
      const num = String(input.recipient ?? input.phone ?? '').replace(/[^\d+]/g, '');
      if (num.length < 7) throw createError(422, 'QR_INVALID_PHONE', 'Enter a valid phone number.');
      return `tel:${num}`;
    }
    case 'SMS': {
      const num = String(input.recipient ?? input.phone ?? '').replace(/[^\d+]/g, '');
      if (num.length < 7) throw createError(422, 'QR_INVALID_PHONE', 'Enter a valid phone number.');
      return `SMSTO:${num}:${input.message ?? ''}`;
    }
    case 'WIFI': {
      const ssid = String(input.ssid ?? '').trim();
      if (!ssid) throw createError(422, 'QR_FIELD_REQUIRED', 'Wi-Fi network name (SSID) is required.');
      const enc = input.encryption ?? 'WPA';
      if (enc !== 'nopass' && !input.password) {
        throw createError(422, 'QR_FIELD_REQUIRED', 'Wi-Fi password is required for WPA/WEP networks.');
      }
      const parts = [`T:${enc}`, `S:${escWifi(ssid)}`];
      if (enc !== 'nopass') parts.push(`P:${escWifi(String(input.password))}`);
      if (input.hidden) parts.push('H:true');
      return `WIFI:${parts.join(';')};;`;
    }
    case 'VCARD': {
      const name = String(input.fullName ?? '').trim();
      if (!name) throw createError(422, 'QR_FIELD_REQUIRED', 'Full name is required for a vCard.');
      const lines = ['BEGIN:VCARD', 'VERSION:4.0'];
      const [last, first] = name.includes(',') ? name.split(',', 2).map((s) => s.trim()) : [name, ''];
      lines.push(`FN:${name}`);
      lines.push(`N:${last};${first};;;`);
      const org = input.organisation || input.company;
      if (org) lines.push(`ORG:${org}`);
      if (input.title) lines.push(`TITLE:${input.title}`);
      if (input.phone) lines.push(`TEL;TYPE=cell:${input.phone.replace(/[^\d+]/g, '')}`);
      if (input.email) lines.push(`EMAIL;TYPE=work:${input.email}`);
      if (input.website) lines.push(`URL:${input.website}`);
      if (input.address) lines.push(`ADR;TYPE=work:;;${input.address.replace(/,/g, '\\,')};;;;`);
      if (input.note) lines.push(`NOTE:${input.note.replace(/\n/g, ' ')}`);
      lines.push('END:VCARD');
      return lines.join('\r\n');
    }
    case 'MECARD': {
      const name = String(input.fullName ?? '').trim();
      if (!name) throw createError(422, 'QR_FIELD_REQUIRED', 'Full name is required for a MeCard.');
      const esc = (v: string) => v.replace(/([\\;,:])/g, '\\$1');
      const parts = [`N:${esc(name)}`];
      if (input.phone) parts.push(`TEL:${esc(input.phone)}`);
      if (input.email) parts.push(`EMAIL:${esc(input.email)}`);
      if (input.website) parts.push(`URL:${esc(input.website)}`);
      if (input.address) parts.push(`ADR:${esc(input.address)}`);
      return `MECARD:${parts.join(';')};`;
    }
    case 'PRODUCT': {
      const path = String(input.productPath ?? u).trim();
      if (!/^\/products\/[A-Za-z0-9_-]+$/.test(path)) {
        throw createError(422, 'QR_INVALID_PRODUCT', 'productPath must be a WMPC product path like /products/123.');
      }
      return path;
    }
    case 'ORDER': {
      const orderNumber = String(input.orderNumber ?? '').trim();
      if (!/^[A-Za-z0-9-]{4,40}$/.test(orderNumber)) {
        throw createError(422, 'QR_INVALID_ORDER', 'Enter a valid order number (e.g. WMPC-20260803-0001).');
      }
      return `/orders/track?order=${encodeURIComponent(orderNumber)}`;
    }
    case 'PAYMENT_REF': {
      const ref = String(input.text ?? input.orderNumber ?? '').trim();
      if (!/^[A-Za-z0-9._-]{4,80}$/.test(ref)) {
        throw createError(422, 'QR_INVALID_REF', 'Payment/invoice reference must be 4-80 characters (letters, digits, . _ -).');
      }
      return ref;
    }
    default:
      throw createError(400, 'UNKNOWN_QR_PAYLOAD', `Unsupported QR payload type "${String(input.payloadType)}"`);
  }
}

export interface GenerateQrInput extends QrPayloadInput {
  format?: 'PNG' | 'SVG';
  options?: QrRenderOptions & { rotation?: 'N' | 'L' | 'R' | 'B'; humanReadable?: boolean; scale?: number; height?: number; width?: number; margin?: number; foreground?: string; background?: string };
}

export async function generateQr(input: GenerateQrInput): Promise<QrGenerationResult> {
  const payload = buildQrPayload(input);
  const format = input.format === 'SVG' ? 'SVG' : 'PNG';
  const ec = (input.options?.errorCorrectionLevel ?? 'M').toUpperCase() as 'L' | 'M' | 'Q' | 'H';
  if (!['L', 'M', 'Q', 'H'].includes(ec)) {
    throw createError(422, 'INVALID_RENDER_OPTIONS', 'errorCorrectionLevel must be L, M, Q or H.');
  }
  const width = Math.min(2048, Math.max(64, Math.round(input.options?.width ?? 300)));
  const margin = Math.min(16, Math.max(0, Math.round(input.options?.margin ?? 2)));
  const dark = (input.options?.foreground ?? '#000000').replace(/^#?/, '#');
  const light = (input.options?.background ?? '#FFFFFF').replace(/^#?/, '#');
  if (!/^#[0-9A-Fa-f]{6}$/.test(dark) || !/^#[0-9A-Fa-f]{6}$/.test(light)) {
    throw createError(422, 'INVALID_RENDER_OPTIONS', 'Colours must be 6-digit hex values.');
  }

  try {
    if (format === 'SVG') {
      const svg = await QRCode.toString(payload, {
        type: 'svg',
        errorCorrectionLevel: ec,
        margin,
        width,
        color: { dark, light },
      });
      return {
        payloadType: input.payloadType,
        payload,
        format: 'SVG',
        content: svg,
        widthPx: width,
        heightPx: width,
        errorCorrectionLevel: ec,
      };
    }
    const buf = await QRCode.toBuffer(payload, {
      type: 'png',
      errorCorrectionLevel: ec,
      margin,
      width,
      color: { dark, light },
    });
    const dims = await measurePng(buf);
    return {
      payloadType: input.payloadType,
      payload,
      format: 'PNG',
      content: buf.toString('base64'),
      widthPx: dims.width,
      heightPx: dims.height,
      errorCorrectionLevel: ec,
    };
  } catch (error) {
    const message = String((error as Error).message || error);
    if (/too big|code length overflow/i.test(message)) {
      throw createError(422, 'QR_DATA_TOO_LARGE', `QR data exceeds capacity at error correction ${ec}: ${message}`);
    }
    throw createError(422, 'QR_ENCODING_FAILED', `QR generation failed: ${message}`);
  }
}

// ------------------------------------------------------------------
// Read-back verification (tests + optional self-check endpoint)
// ------------------------------------------------------------------

/**
 * Decode a generated PNG with zxing-wasm and return what a scanner would
 * read. Used by the test-suite to prove round-trip fidelity; the studio's
 * own self-check endpoint can call it too. Lazily imports zxing-wasm so
 * normal generation never loads the WASM module.
 */
export async function decodeBarcodePng(pngBase64: string): Promise<{ text: string; format: string; symbology: string; valid: boolean }> {
  const { decodeBarcodesFromImage } = await import('./barcodeDecoder.service.js');
  const buf = Buffer.from(pngBase64, 'base64');
  const result = await decodeBarcodesFromImage(buf);
  const first = result.codes[0];
  if (!result.decoded || !first) {
    throw createError(422, 'BARCODE_NOT_DECODABLE', 'The generated image could not be decoded by the scanner engine.');
  }
  return first;
}
