/**
 * Barcode / QR camera scanning for the web storefront.
 *
 * Uses the platform `BarcodeDetector` API where the browser ships one
 * (Chrome/Edge on desktop and Android, Samsung Internet). That is a zero-cost,
 * zero-dependency path: no paid provider, no WASM download in the browser.
 *
 * Where the browser has no detector the scanner reports `supported: false` and
 * the UI falls back to (a) uploading a photo of the barcode — the WMPC API
 * decodes it server-side with zxing-wasm — or (b) typing the digits. Nothing is
 * faked: a missing detector never produces a fake scan.
 *
 * The camera stream is created ONLY when the shopper taps the scan button, and
 * `stop()` releases it (and the torch) deterministically.
 */

export const SCANNABLE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] as const;
export type ScannableFormat = (typeof SCANNABLE_FORMATS)[number];

/** Maps platform detector format names onto the WMPC API's format names. */
const FORMAT_TO_WMPC: Record<string, string> = {
  ean_13: 'EAN_13',
  ean13: 'EAN_13',
  ean_8: 'EAN_8',
  ean8: 'EAN_8',
  upc_a: 'UPC_A',
  upc_e: 'UPC_E',
  code_128: 'CODE_128',
  code128: 'CODE_128',
  code_39: 'CODE_39',
  qr_code: 'QR_CODE',
  itf: 'ITF',
  data_matrix: 'DATA_MATRIX',
  pdf417: 'PDF_417',
  aztec: 'AZTEC',
};

export function toWmpcFormat(detectorFormat: string): string {
  return FORMAT_TO_WMPC[detectorFormat.trim().toLowerCase()] ?? detectorFormat.toUpperCase();
}

type DetectedBarcode = { rawValue: string; format?: string };
type DetectorLike = { detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]> };
type DetectorCtor = new (options?: { formats?: string[] }) => DetectorLike;

function detectorCtor(): DetectorCtor | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  return typeof candidate === 'function' ? candidate : null;
}

export interface ScannerSupport {
  supported: boolean;
  /** Formats this browser can actually detect (empty when unsupported). */
  formats: string[];
  hasCamera: boolean;
  reason?: string;
}

export async function scannerSupport(): Promise<ScannerSupport> {
  const hasCamera = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  const Ctor = detectorCtor();
  if (!Ctor) {
    return {
      supported: false,
      formats: [],
      hasCamera,
      reason: hasCamera
        ? 'This browser has no built-in barcode reader, so the camera scanner is unavailable. Upload a photo of the barcode or type the code instead — WMPC decodes both.'
        : 'This device has no camera available to WMPC. Upload a photo of the barcode or type the code instead.',
    };
  }
  let formats: string[] = [];
  try {
    const supported = (Ctor as unknown as { getSupportedFormats?: () => Promise<string[]> }).getSupportedFormats;
    formats = typeof supported === 'function' ? await supported() : [...SCANNABLE_FORMATS];
  } catch {
    formats = [...SCANNABLE_FORMATS];
  }
  return { supported: hasCamera && formats.length > 0, formats, hasCamera };
}

export type ScannerErrorCode = 'unsupported' | 'permission-denied' | 'no-camera' | 'busy' | 'unknown';

export const SCANNER_ERROR_MESSAGES: Record<ScannerErrorCode, string> = {
  unsupported: 'Camera barcode scanning is not available in this browser. Upload a photo of the barcode or type the code.',
  'permission-denied': 'WMPC needs camera access to scan barcodes. Allow the camera in your browser settings, or upload a photo / type the code instead.',
  'no-camera': 'No camera was found on this device. Upload a photo of the barcode or type the code instead.',
  busy: 'The camera is already in use. Close the other app or tab and try again.',
  unknown: 'The camera scanner stopped unexpectedly. Upload a photo of the barcode or type the code instead.',
};

export interface ScannerStartOptions {
  video: HTMLVideoElement;
  formats?: string[];
  facingMode?: 'environment' | 'user';
  onDetected: (code: { value: string; format: string }) => void;
  onStatus?: (status: string) => void;
}

export interface ScannerHandle {
  stop: () => void;
  setTorch: (on: boolean) => Promise<boolean>;
  torchSupported: boolean;
  running: () => boolean;
}

/**
 * Start scanning into a <video> element. Rejects with a mapped
 * ScannerErrorCode; the caller must surface SCANNER_ERROR_MESSAGES[code].
 */
export async function startScanner(options: ScannerStartOptions): Promise<ScannerHandle> {
  const Ctor = detectorCtor();
  if (!Ctor) throw Object.assign(new Error(SCANNER_ERROR_MESSAGES.unsupported), { code: 'unsupported' as ScannerErrorCode });
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error(SCANNER_ERROR_MESSAGES['no-camera']), { code: 'no-camera' as ScannerErrorCode });
  }

  const formats = options.formats?.length ? options.formats : [...SCANNABLE_FORMATS];
  let detector: DetectorLike;
  try {
    detector = new Ctor({ formats });
  } catch {
    // Some browsers reject unknown format names; retry with the platform's list.
    const support = await scannerSupport();
    detector = new Ctor({ formats: support.formats.length ? support.formats : undefined });
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: options.facingMode ?? 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (error) {
    const name = (error as { name?: string })?.name ?? '';
    const code: ScannerErrorCode =
      name === 'NotAllowedError' || name === 'SecurityError' ? 'permission-denied'
        : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'no-camera'
          : name === 'NotReadableError' ? 'busy'
            : 'unknown';
    throw Object.assign(new Error(SCANNER_ERROR_MESSAGES[code]), { code });
  }

  options.video.srcObject = stream;
  options.video.setAttribute('playsinline', 'true');
  options.video.muted = true;
  try {
    await options.video.play();
  } catch {
    // Autoplay policies can reject play() on a muted video in rare embeds.
    options.onStatus?.('Camera ready — tap the preview if the video does not start.');
  }

  const track = stream.getVideoTracks()[0];
  const capabilities = (typeof track?.getCapabilities === 'function' ? track.getCapabilities() : {}) as { torch?: boolean };
  const torchSupported = Boolean(capabilities.torch);
  let stopped = false;
  let scanning = false;

  const loop = async () => {
    if (stopped) return;
    if (!scanning && options.video.readyState >= 2) {
      scanning = true;
      try {
        const codes = await detector.detect(options.video);
        for (const code of codes) {
          const value = String(code.rawValue ?? '').trim();
          if (!value || stopped) continue;
          options.onDetected({ value, format: toWmpcFormat(String(code.format ?? '')) });
          return; // one hit ends the session
        }
      } catch {
        // A single failed frame (tab hidden, track muted) must not kill the session.
      } finally {
        scanning = false;
      }
    }
    if (!stopped) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      stream.getTracks().forEach((mediaTrack) => mediaTrack.stop());
      if (options.video.srcObject === stream) options.video.srcObject = null;
    },
    async setTorch(on: boolean) {
      if (!torchSupported || !track || typeof track.applyConstraints !== 'function') return false;
      try {
        await track.applyConstraints({ advanced: [{ torch: on } as unknown as MediaTrackConstraintSet] });
        return true;
      } catch {
        return false;
      }
    },
    torchSupported,
    running: () => !stopped,
  };
}

// ---- Manual entry ----------------------------------------------------------

/**
 * Light client-side pre-check so a shopper typing a code gets instant feedback.
 * The authoritative validation is `GET /search/barcode/validate` (server) and
 * the lookup re-validates anyway — this only improves the typing experience.
 */
export interface ManualEntryCheck {
  ok: boolean;
  code: string;
  message?: string;
}

export function checkManualEntry(raw: string): ManualEntryCheck {
  const code = raw.trim();
  if (!code) return { ok: false, code, message: 'Enter the barcode digits, SKU, or paste the QR text.' };
  if (code.length > 512) return { ok: false, code, message: 'That entry is too long to be a barcode or SKU.' };
  const digits = code.replace(/\D/g, '');
  if (digits === code && ![8, 12, 13, 14].includes(digits.length)) {
    return { ok: false, code, message: `A numeric barcode is 8, 12, 13 or 14 digits — you entered ${digits.length}.` };
  }
  return { ok: true, code };
}
