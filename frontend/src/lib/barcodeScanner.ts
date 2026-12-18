/**
 * Barcode / QR camera scanning for the web storefront.
 *
 * Uses the platform `BarcodeDetector` API when it supports the complete WMPC
 * product-code set. Otherwise it lazily loads ZXing's browser reader, so QR,
 * EAN/UPC, GTIN-14 (ITF) and Code 128 remain scannable in browsers without the
 * native API. Photo upload and manual entry remain available as additional
 * paths. No barcode result is fabricated.
 *
 * The camera stream is created ONLY when the shopper taps the scan button, and
 * `stop()` releases it (and the torch) deterministically.
 */

export const SCANNABLE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'code_128', 'qr_code'] as const;
export type ScannableFormat = (typeof SCANNABLE_FORMATS)[number];

/** Maps platform detector format names onto the WMPC API's format names. */
const FORMAT_TO_WMPC: Record<string, string> = {
  ean_13: 'EAN_13',
  ean13: 'EAN_13',
  ean_8: 'EAN_8',
  ean8: 'EAN_8',
  upc_a: 'UPC_A',
  upc_e: 'UPC_E',
  gtin_14: 'GTIN_14',
  itf: 'ITF',
  code_128: 'CODE_128',
  code128: 'CODE_128',
  code_39: 'CODE_39',
  qr_code: 'QR_CODE',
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
  /** Formats this scanner can actually detect (empty when unsupported). */
  formats: string[];
  hasCamera: boolean;
  engine?: 'native' | 'zxing';
  reason?: string;
}

function normaliseDetectorFormat(value: string): string {
  return value.trim().toLowerCase().replace(/-/g, '_');
}

export async function scannerSupport(): Promise<ScannerSupport> {
  const hasCamera = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  if (!hasCamera) {
    return {
      supported: false,
      formats: [],
      hasCamera: false,
      reason: 'This device has no camera available to WMPC. Upload a barcode photo or type the code instead.',
    };
  }

  const Ctor = detectorCtor();
  if (Ctor) {
    try {
      const getSupportedFormats = (Ctor as unknown as { getSupportedFormats?: () => Promise<string[]> }).getSupportedFormats;
      const nativeFormats = typeof getSupportedFormats === 'function' ? await getSupportedFormats() : [];
      const available = new Set(nativeFormats.map(normaliseDetectorFormat));
      if (SCANNABLE_FORMATS.every((format) => available.has(format))) {
        return { supported: true, formats: [...SCANNABLE_FORMATS], hasCamera: true, engine: 'native' };
      }
    } catch {
      // A partial/unstable implementation is safer to bypass than to claim it
      // can read a product code that it cannot actually decode.
    }
  }

  // ZXing is dynamically imported only when the user opens the scanner. It is
  // the maintained browser fallback for BarcodeDetector gaps and is bundled
  // with the storefront (no remote script or WASM download).
  return { supported: true, formats: [...SCANNABLE_FORMATS], hasCamera: true, engine: 'zxing' };
}

export type ScannerErrorCode = 'unsupported' | 'permission-denied' | 'no-camera' | 'busy' | 'aborted' | 'unknown';

export const SCANNER_ERROR_MESSAGES: Record<ScannerErrorCode, string> = {
  unsupported: 'Camera barcode scanning is not available in this browser. Upload a photo of the barcode or type the code.',
  'permission-denied': 'WMPC needs camera access to scan barcodes. Allow the camera in your browser settings, or upload a photo / type the code instead.',
  'no-camera': 'No camera was found on this device. Upload a photo of the barcode or type the code instead.',
  busy: 'The camera is already in use. Close the other app or tab and try again.',
  aborted: 'The camera scan was cancelled.',
  unknown: 'The camera scanner stopped unexpectedly. Upload a photo of the barcode or type the code instead.',
};

export interface ScannerStartOptions {
  video: HTMLVideoElement;
  formats?: string[];
  engine?: 'native' | 'zxing';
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

function scannerErrorCode(error: unknown): ScannerErrorCode {
  const name = (error as { name?: string })?.name ?? '';
  if (name === 'AbortError' || name === 'CancelledError') return 'aborted';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'permission-denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-camera';
  if (name === 'NotReadableError') return 'busy';
  if ((error as { code?: string })?.code === 'unsupported') return 'unsupported';
  return 'unknown';
}

function scannerError(error: unknown): Error & { code: ScannerErrorCode } {
  const code = scannerErrorCode(error);
  const message = (error as { message?: string })?.message || SCANNER_ERROR_MESSAGES[code];
  return Object.assign(new Error(message), { code });
}

function cameraConstraints(facingMode: 'environment' | 'user'): MediaStreamConstraints {
  return {
    video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  };
}

async function startZxingScanner(options: ScannerStartOptions): Promise<ScannerHandle> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error(SCANNER_ERROR_MESSAGES['no-camera']), { code: 'no-camera' as ScannerErrorCode });
  }

  let stopped = false;
  let controls: import('@zxing/browser').IScannerControls | null = null;
  let torchTrack: MediaStreamTrack | null = null;
  let torchSupported = false;
  const stopTracks = () => {
    const stream = options.video.srcObject as MediaStream | null;
    stream?.getTracks().forEach((track) => track.stop());
    if (stream && options.video.srcObject === stream) options.video.srcObject = null;
    torchTrack = null;
    torchSupported = false;
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    try { controls?.stop(); } catch { /* ZXing can already be stopped after a decode. */ }
    stopTracks();
  };

  try {
    const { BrowserMultiFormatReader, BarcodeFormat } = await import('@zxing/browser');
    if (stopped) return { stop, setTorch: async () => false, torchSupported: false, running: () => false };
    const reader = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 180, delayBetweenScanSuccess: 800 });
    const supported = new Set(options.formats?.length ? options.formats : SCANNABLE_FORMATS);
    const zxingFormats = [
      ...(supported.has('ean_13') ? [BarcodeFormat.EAN_13] : []),
      ...(supported.has('ean_8') ? [BarcodeFormat.EAN_8] : []),
      ...(supported.has('upc_a') ? [BarcodeFormat.UPC_A] : []),
      ...(supported.has('upc_e') ? [BarcodeFormat.UPC_E] : []),
      ...(supported.has('itf') ? [BarcodeFormat.ITF] : []),
      ...(supported.has('code_128') ? [BarcodeFormat.CODE_128] : []),
      ...(supported.has('qr_code') ? [BarcodeFormat.QR_CODE] : []),
    ];
    reader.possibleFormats = zxingFormats.length ? zxingFormats : [
      BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E, BarcodeFormat.ITF, BarcodeFormat.CODE_128, BarcodeFormat.QR_CODE,
    ];

    const callback: Parameters<typeof reader.decodeFromConstraints>[2] = (result, _error, callbackControls) => {
      if (callbackControls && !controls) controls = callbackControls;
      if (!result || stopped) return;
      const value = result.getText().trim();
      if (!value) return;
      const rawFormat = result.getBarcodeFormat();
      const formatName = typeof rawFormat === 'number' ? BarcodeFormat[rawFormat] : String(rawFormat);
      stopped = true;
      try { controls?.stop(); } catch { /* The scan loop is ending. */ }
      stopTracks();
      options.onDetected({ value, format: toWmpcFormat(formatName) });
    };

    controls = await reader.decodeFromConstraints(
      cameraConstraints(options.facingMode ?? 'environment'),
      options.video,
      callback,
    );
    if (stopped) {
      try { controls.stop(); } catch { /* Already stopped by the decode callback. */ }
      stopTracks();
    } else {
      const stream = options.video.srcObject as MediaStream | null;
      torchTrack = stream?.getVideoTracks()[0] ?? null;
      try {
        const capabilities = (typeof torchTrack?.getCapabilities === 'function' ? torchTrack.getCapabilities() : {}) as { torch?: boolean };
        torchSupported = Boolean(capabilities.torch && torchTrack?.applyConstraints);
      } catch {
        torchSupported = false;
      }
    }
  } catch (error) {
    stop();
    throw scannerError(error);
  }

  return {
    stop,
    async setTorch(on: boolean) {
      if (stopped || !torchSupported || !torchTrack || typeof torchTrack.applyConstraints !== 'function') return false;
      try {
        await torchTrack.applyConstraints({ advanced: [{ torch: on } as unknown as MediaTrackConstraintSet] });
        return true;
      } catch {
        return false;
      }
    },
    get torchSupported() { return torchSupported; },
    running: () => !stopped,
  };
}

/**
 * Start scanning into a <video> element. Uses the native detector only when it
 * supports the whole WMPC code set; otherwise loads the bundled ZXing reader.
 * Permission/device failures are returned as mapped ScannerErrorCodes.
 */
export async function startScanner(options: ScannerStartOptions): Promise<ScannerHandle> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error(SCANNER_ERROR_MESSAGES['no-camera']), { code: 'no-camera' as ScannerErrorCode });
  }

  const Ctor = detectorCtor();
  if (options.engine === 'zxing' || !Ctor) return startZxingScanner(options);

  const formats = options.formats?.length ? options.formats : [...SCANNABLE_FORMATS];
  let detector: DetectorLike;
  try {
    detector = new Ctor({ formats });
  } catch {
    // An implementation may advertise a format but reject it at construction.
    return startZxingScanner({ ...options, engine: 'zxing' });
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia(cameraConstraints(options.facingMode ?? 'environment'));
  } catch (error) {
    const wrapped = scannerError(error);
    wrapped.message = SCANNER_ERROR_MESSAGES[wrapped.code];
    throw wrapped;
  }

  options.video.srcObject = stream;
  options.video.setAttribute('playsinline', 'true');
  options.video.muted = true;
  try {
    await options.video.play();
  } catch {
    // Autoplay policies can reject play() on a muted preview in rare embeds.
    options.onStatus?.('Camera ready — tap the preview if the video does not start.');
  }

  const track = stream.getVideoTracks()[0];
  let torchSupported = false;
  try {
    const capabilities = (typeof track?.getCapabilities === 'function' ? track.getCapabilities() : {}) as { torch?: boolean };
    torchSupported = Boolean(capabilities.torch && track?.applyConstraints);
  } catch {
    torchSupported = false;
  }
  let stopped = false;
  let scanning = false;

  const stopTracks = () => {
    stream.getTracks().forEach((mediaTrack) => mediaTrack.stop());
    if (options.video.srcObject === stream) options.video.srcObject = null;
  };
  const loop = async () => {
    if (stopped) return;
    if (!scanning && options.video.readyState >= 2) {
      scanning = true;
      try {
        const codes = await detector.detect(options.video);
        for (const code of codes) {
          const value = String(code.rawValue ?? '').trim();
          if (!value || stopped) continue;
          stopped = true;
          stopTracks();
          options.onDetected({ value, format: toWmpcFormat(String(code.format ?? '')) });
          return;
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
      stopTracks();
    },
    async setTorch(on: boolean) {
      if (stopped || !torchSupported || !track || typeof track.applyConstraints !== 'function') return false;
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
