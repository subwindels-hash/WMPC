/**
 * Unified search — mode 4 decoder: read a barcode/QR from an uploaded image.
 *
 * This is the SERVER-SIDE fallback for devices that cannot decode in the
 * browser (no `BarcodeDetector`, no camera, a photo from the gallery, or the
 * mobile app's image-picker path). The web scanner decodes live frames on the
 * device and only sends the resulting text, so most scans never reach this
 * module.
 *
 * Dependency: `zxing-wasm` (Apache-2.0, free, runs in-process — no third-party
 * API, no key, no per-scan cost). It is imported lazily so the default search
 * path never loads the WASM module.
 */
import path from 'node:path';
import sharp from 'sharp';
import { createError } from '../middleware/errorHandler.js';
import type { BarcodeFormat } from './barcodeSearch.service.js';

/** zxing-cpp symbologies WMPC accepts (GS1 retail codes + QR). */
const ZXING_FORMATS = [
  'EAN-13',
  'EAN-8',
  'UPC-A',
  'UPC-E',
  'Code128',
  'Code39',
  'Code93',
  'ITF',
  'QRCode',
  'MicroQRCode',
  'DataMatrix',
  'PDF417',
] as const;

/** Longest edge decoded server-side (keeps WASM memory + latency bounded). */
const DECODE_MAX_EDGE = 1600;

interface ZxingReadResult {
  format: string;
  text: string;
  isValid: boolean;
  error?: string;
  position?: unknown;
}

type ZxingModule = {
  prepareZXingModule: (options: { overrides: Record<string, unknown>; fireImmediately: true }) => Promise<unknown>;
  readBarcodes: (input: unknown, options: Record<string, unknown>) => Promise<ZxingReadResult[]>;
};

let modulePromise: Promise<ZxingModule> | null = null;

/**
 * Resolve the bundled .wasm from disk — Node cannot `fetch()` a `file:` URL,
 * and `zxing-wasm` does not export the binary path, so it is located relative
 * to the installed package. Returns `{}` when it cannot be found, which leaves
 * the loader's own resolution in charge (browser/bundler builds).
 */
function wasmBinaryOverride(): Record<string, unknown> {
  try {
    // CommonJS `require` on purpose: this backend compiles to CJS, the .wasm
    // path must be resolved synchronously relative to `__dirname`, and
    // `zxing-wasm` does not export the binary location (its package `exports`
    // map also rejects `require.resolve` of the .wasm file).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('node:fs') as typeof import('node:fs');
    const nodeModules = path.join(__dirname, '..', '..', 'node_modules', 'zxing-wasm', 'dist');
    const candidates = [
      path.join(nodeModules, 'full'),
      path.join(nodeModules, 'reader'),
      path.resolve(process.cwd(), 'node_modules', 'zxing-wasm', 'dist', 'full'),
    ];
    for (const dir of candidates) {
      if (!fs.existsSync(dir)) continue;
      const file = fs.readdirSync(dir).find((name) => name.endsWith('.wasm'));
      if (!file) continue;
      const wasmDir = path.join(dir);
      return {
        wasmBinary: fs.readFileSync(path.join(wasmDir, file)),
        locateFile: (name: string) => (name.endsWith('.wasm') ? path.join(wasmDir, name) : name),
      };
    }
    return {};
  } catch {
    return {}; // fall back to the loader's own resolution
  }
}

async function zxing(): Promise<ZxingModule> {
  if (!modulePromise) {
    modulePromise = (async () => {
      const mod = (await import('zxing-wasm/full')) as unknown as ZxingModule;
      await mod.prepareZXingModule({ overrides: wasmBinaryOverride(), fireImmediately: true });
      return mod;
    })().catch((error) => {
      modulePromise = null; // allow a retry instead of caching a broken module
      throw createError(503, 'BARCODE_DECODER_UNAVAILABLE', 'The WMPC barcode decoder could not start. Type the code manually or try again.', {
        reason: error instanceof Error ? error.message : 'unknown',
      });
    });
  }
  return modulePromise;
}

/** Map a zxing symbology name onto the WMPC identifier format vocabulary. */
export function toWmpcBarcodeFormat(zxingFormat: string): BarcodeFormat {
  const format = zxingFormat.toUpperCase().replace(/[\s-]/g, '_');
  if (format === 'EAN_13') return 'EAN_13';
  if (format === 'EAN_8') return 'EAN_8';
  if (format === 'UPC_A') return 'UPC_A';
  if (format === 'UPC_E') return 'UPC_E';
  if (format === 'ITF' || format === 'GTIN_14') return 'GTIN_14';
  if (format === 'QRCODE' || format === 'MICROQRCODE') return 'QR';
  return 'CODE_128';
}

export interface DecodedBarcode {
  /** Exactly what the symbol encodes. */
  text: string;
  format: BarcodeFormat;
  /** Decoder-reported symbology (kept for diagnostics/telemetry). */
  symbology: string;
  valid: boolean;
}

export interface DecodeResult {
  codes: DecodedBarcode[];
  /** True when at least one decoded symbol passed its own validity check. */
  decoded: boolean;
  width: number;
  height: number;
  engine: 'zxing-wasm (in-process)';
  message?: string;
}

async function toRgba(buffer: Buffer, maxEdge: number): Promise<{ data: Uint8Array; width: number; height: number }> {
  const raw = await sharp(buffer, { failOn: 'none' })
    .rotate()
    .resize(maxEdge, maxEdge, { fit: 'inside', withoutEnlargement: false })
    .flatten({ background: '#ffffff' })
    .removeAlpha()
    .toColourspace('b-w')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { data, info } = raw;
  const channels = Math.max(1, info.channels);
  if (data.length < info.width * info.height * channels) {
    throw createError(400, 'IMAGE_DECODE_FAILED', 'That image could not be decoded.');
  }
  const rgba = Buffer.alloc(info.width * info.height * 4);
  for (let pixel = 0, source = 0, target = 0; pixel < info.width * info.height; pixel += 1, source += channels, target += 4) {
    // Greyscale in → RGBA out: replicate the luma across all three channels so
    // the decoder never sees a channel-count mismatch.
    const value = data[source];
    rgba[target] = value;
    rgba[target + 1] = value;
    rgba[target + 2] = value;
    rgba[target + 3] = 255;
  }
  return { data: new Uint8Array(rgba), width: info.width, height: info.height };
}

/**
 * Decode every barcode/QR symbol in an image buffer.
 *
 * Never throws for "nothing found" — an empty `codes` array is a normal result
 * and the UI says so. It only throws for an unreadable image (400) or a broken
 * decoder (503), so a failure is never reported to the shopper as a success.
 */
export async function decodeBarcodesFromImage(buffer: Buffer): Promise<DecodeResult> {
  if (!buffer?.length) throw createError(400, 'EMPTY_UPLOAD', 'The upload was empty. Choose a photo of the barcode and try again.');
  const mod = await zxing();

  const attempts: Array<{ maxEdge: number; tryInvert: boolean }> = [
    { maxEdge: DECODE_MAX_EDGE, tryInvert: false },
    { maxEdge: DECODE_MAX_EDGE, tryInvert: true }, // dark-mode / inverted screenshots
    { maxEdge: DECODE_MAX_EDGE * 2, tryInvert: false }, // small symbols need upscaling
  ];

  let lastSize = { width: 0, height: 0 };
  for (const attempt of attempts) {
    let frame: { data: Uint8Array; width: number; height: number };
    try {
      frame = await toRgba(buffer, attempt.maxEdge);
    } catch (error) {
      if (error && typeof error === 'object' && 'statusCode' in error) throw error;
      throw createError(400, 'IMAGE_DECODE_FAILED', 'That image could not be decoded. Use a clear, well-lit photo of the code.');
    }
    lastSize = { width: frame.width, height: frame.height };
    const results = await mod.readBarcodes(
      { data: frame.data, width: frame.width, height: frame.height, channels: 4 },
      { formats: [...ZXING_FORMATS], tryHarder: true, tryRotate: true, tryInvert: attempt.tryInvert, maxNumberOfSymbols: 8 },
    ).catch(() => [] as ZxingReadResult[]);

    const codes = results
      .filter((result) => result.text && result.isValid !== false)
      .map((result) => ({
        text: result.text.trim().slice(0, 2048),
        format: toWmpcBarcodeFormat(result.format),
        symbology: result.format,
        valid: true,
      }))
      .filter((code) => code.text.length > 0);
    if (codes.length) {
      return { codes, decoded: true, ...lastSize, engine: 'zxing-wasm (in-process)' };
    }
  }

  return {
    codes: [],
    decoded: false,
    ...lastSize,
    engine: 'zxing-wasm (in-process)',
    message: 'No barcode or QR code could be read from that image. Move closer, add light, or type the code manually.',
  };
}

/** Test/diagnostic probe: is the in-process decoder usable right now? */
export async function barcodeDecoderHealth(): Promise<{ ok: boolean; engine: string; detail?: string }> {
  try {
    await zxing();
    return { ok: true, engine: 'zxing-wasm (in-process)' };
  } catch (error) {
    return { ok: false, engine: 'zxing-wasm (in-process)', detail: error instanceof Error ? error.message : 'decoder failed to start' };
  }
}
