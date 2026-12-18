'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import {
  SCANNER_ERROR_MESSAGES,
  SCANNABLE_FORMATS,
  checkManualEntry,
  scannerSupport,
  startScanner,
  type ScannerErrorCode,
  type ScannerHandle,
  type ScannerSupport,
} from '@/lib/barcodeScanner';
import type { SearchModeCapability } from '@/lib/searchCapabilities';
import { formatBytes } from '@/lib/searchCapabilities';
import { safeInternalPath } from '@/lib/safeInternalPath';
import { BusyRow, ModeError, ModeNotice, ModeStatusBanner, PrivacyNote, UploadHint, dangerButton, fieldClass, primaryButton, secondaryButton } from '@/components/search/SearchModeUi';
import SearchResultCard, { ResultGrid } from '@/components/search/SearchResultCard';
import { barcodeMatchToProduct, isServiceListing, type BarcodeDecodePayload, type BarcodeLookupPayload } from '@/components/search/searchModeTypes';

/**
 * Mode 4 — Barcode / QR search.
 *
 * Three ways in, all resolving through the SAME backend lookup:
 *  1. camera scan (native BarcodeDetector when complete; otherwise bundled ZXing);
 *  2. photo of a symbol → POST /search/barcode/decode (server-side zxing-wasm);
 *  3. typed digits / SKU / pasted QR text → POST /search/barcode.
 *
 * QR safety: a QR payload is classified by the server. An external URL is
 * offered as text to COPY and is never auto-opened; a WMPC listing link resolves
 * to that listing; anything else becomes a catalogue text search.
 */
type PhotoCameraPhase = 'requesting' | 'ready' | 'error' | 'unsupported';

function photoCameraErrorMessage(error: unknown): string {
  const name = (error as { name?: string })?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera access was denied. Allow camera access in your browser settings, or use the device photo picker instead.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No usable camera was found on this device. Use the device photo picker or upload a barcode photo instead.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'The camera is busy or could not start. Close another app using it, then try again or choose a photo.';
  }
  return 'WMPC could not start the live camera. Use the device photo picker or upload a barcode photo instead.';
}

export default function BarcodeSearchMode({ capability, indexingDelaySeconds = 30, active = true }: {
  capability: SearchModeCapability | null;
  indexingDelaySeconds?: number;
  /** Hidden panels remain mounted; stop the stream when another mode is selected. */
  active?: boolean;
}) {
  const [support, setSupport] = useState<ScannerSupport | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState<'lookup' | 'decode' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lookup, setLookup] = useState<BarcodeLookupPayload | null>(null);
  const [decoded, setDecoded] = useState<BarcodeDecodePayload | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [photoCameraOpen, setPhotoCameraOpen] = useState(false);
  const [photoCameraPhase, setPhotoCameraPhase] = useState<PhotoCameraPhase>('requesting');
  const [photoCameraError, setPhotoCameraError] = useState<string | null>(null);
  const [photoCameraCaptured, setPhotoCameraCaptured] = useState<File | null>(null);
  const [photoCameraPreview, setPhotoCameraPreview] = useState<string | null>(null);
  const [photoCameraStreamVersion, setPhotoCameraStreamVersion] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const photoCameraVideoRef = useRef<HTMLVideoElement>(null);
  const photoCameraFallbackInputRef = useRef<HTMLInputElement>(null);
  const photoCameraStreamRef = useRef<MediaStream | null>(null);
  const photoCameraOpenRef = useRef(false);
  const photoCameraRequestIdRef = useRef(0);
  const photoCameraRequestPendingRef = useRef(false);
  const handleRef = useRef<ScannerHandle | null>(null);
  const scannerAttemptRef = useRef(0);
  const maxBytes = capability?.maxUploadBytes ?? 8 * 1024 * 1024;

  useEffect(() => {
    if (!photoCameraCaptured) {
      setPhotoCameraPreview(null);
      return undefined;
    }
    const previewUrl = URL.createObjectURL(photoCameraCaptured);
    setPhotoCameraPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [photoCameraCaptured]);

  const releasePhotoCameraStream = useCallback(() => {
    // Invalidate a pending permission prompt so a late stream cannot linger
    // after the shopper closes the camera or leaves Barcode Search.
    photoCameraRequestIdRef.current += 1;
    photoCameraRequestPendingRef.current = false;
    const stream = photoCameraStreamRef.current;
    photoCameraStreamRef.current = null;
    stream?.getTracks().forEach((track) => track.stop());
    if (photoCameraVideoRef.current?.srcObject === stream) photoCameraVideoRef.current.srcObject = null;
  }, []);

  const closePhotoCamera = useCallback(() => {
    photoCameraOpenRef.current = false;
    releasePhotoCameraStream();
    setPhotoCameraOpen(false);
    setPhotoCameraCaptured(null);
    setPhotoCameraError(null);
  }, [releasePhotoCameraStream]);

  const requestPhotoCamera = useCallback(() => {
    if (!photoCameraOpenRef.current || photoCameraRequestPendingRef.current) return;
    releasePhotoCameraStream();
    setPhotoCameraError(null);
    setPhotoCameraPhase('requesting');

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      setPhotoCameraPhase('unsupported');
      setPhotoCameraError('Live camera access requires a secure HTTPS connection (localhost is supported). Use the device photo picker or upload a barcode photo instead.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhotoCameraPhase('unsupported');
      setPhotoCameraError('Live camera access is not supported in this browser or page context. Use the device photo picker or upload a barcode photo instead.');
      return;
    }

    const requestId = ++photoCameraRequestIdRef.current;
    photoCameraRequestPendingRef.current = true;
    try {
      // Request camera access directly in the click handler to preserve the
      // browser's user-activation context, especially on mobile.
      void navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      }).then((stream) => {
        if (photoCameraRequestIdRef.current !== requestId || !photoCameraOpenRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        photoCameraRequestPendingRef.current = false;
        photoCameraStreamRef.current = stream;
        setPhotoCameraStreamVersion((version) => version + 1);
      }).catch((openError: unknown) => {
        if (photoCameraRequestIdRef.current !== requestId || !photoCameraOpenRef.current) return;
        photoCameraRequestPendingRef.current = false;
        setPhotoCameraPhase('error');
        setPhotoCameraError(photoCameraErrorMessage(openError));
      });
    } catch (openError) {
      if (photoCameraRequestIdRef.current !== requestId || !photoCameraOpenRef.current) return;
      photoCameraRequestPendingRef.current = false;
      setPhotoCameraPhase('error');
      setPhotoCameraError(photoCameraErrorMessage(openError));
    }
  }, [releasePhotoCameraStream]);

  const openPhotoCamera = useCallback(() => {
    if (photoCameraOpenRef.current) return;
    photoCameraOpenRef.current = true;
    setPhotoCameraCaptured(null);
    setPhotoCameraOpen(true);
    requestPhotoCamera();
  }, [requestPhotoCamera]);

  useEffect(() => {
    if (!photoCameraOpen || photoCameraCaptured) return undefined;
    const video = photoCameraVideoRef.current;
    const stream = photoCameraStreamRef.current;
    if (!video || !stream) return undefined;

    let live = true;
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    const failPreview = () => {
      if (!live || photoCameraStreamRef.current !== stream) return;
      releasePhotoCameraStream();
      setPhotoCameraPhase('error');
      setPhotoCameraError('Camera is connected, but the preview could not start. Try again or use the device photo picker.');
    };
    try {
      void Promise.resolve(video.play()).then(() => {
        if (live && photoCameraStreamRef.current === stream) setPhotoCameraPhase('ready');
      }).catch(failPreview);
    } catch {
      failPreview();
    }

    return () => {
      live = false;
      if (video.srcObject === stream) video.srcObject = null;
      if (photoCameraStreamRef.current === stream) releasePhotoCameraStream();
    };
  }, [photoCameraOpen, photoCameraCaptured, photoCameraStreamVersion, releasePhotoCameraStream]);

  useEffect(() => {
    if (!active && photoCameraOpen) closePhotoCamera();
  }, [active, photoCameraOpen, closePhotoCamera]);

  useEffect(() => {
    let active = true;
    void scannerSupport().then((result) => { if (active) setSupport(result); });
    return () => { active = false; };
  }, []);

  const stopScanning = useCallback(() => {
    // Invalidate a pending getUserMedia permission request too. If the shopper
    // stops or leaves before permission resolves, its eventual stream is
    // stopped immediately instead of being left running behind a hidden UI.
    scannerAttemptRef.current += 1;
    handleRef.current?.stop();
    handleRef.current = null;
    setScanning(false);
    setTorchOn(false);
    setTorchAvailable(false);
  }, []);

  useEffect(() => () => {
    scannerAttemptRef.current += 1;
    handleRef.current?.stop();
    photoCameraOpenRef.current = false;
    releasePhotoCameraStream();
  }, [releasePhotoCameraStream]);

  useEffect(() => {
    if (!active) stopScanning();
  }, [active, stopScanning]);

  const runLookup = useCallback(async (code: string, format?: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    setBusy('lookup');
    setError(null);
    setDecoded(null);
    setLookup(null);
    try {
      const response = await api.post('/search/barcode', { code: trimmed, ...(format ? { format } : {}), alternativeQuery: trimmed });
      const data = (response.data?.data ?? null) as BarcodeLookupPayload | null;
      if (!data) throw new Error('WMPC did not return a barcode result.');
      setLookup(data);
    } catch (requestError) {
      const response = (requestError as { response?: { status?: number; data?: { message?: string } } }).response;
      setError(response?.data?.message
        ?? (response?.status === 429
          ? 'Too many barcode lookups from this device just now. Wait a moment and try again.'
          : 'The barcode lookup failed. Check the code and try again.'));
    } finally {
      setBusy(null);
    }
  }, []);

  async function onDetected(code: { value: string; format: string }) {
    stopScanning();
    await runLookup(code.value, code.format);
  }

  async function startScanning() {
    setScannerError(null);
    setError(null);
    if (!videoRef.current) return;
    const attempt = ++scannerAttemptRef.current;
    try {
      setScanning(true);
      const handle = await startScanner({
        video: videoRef.current,
        formats: support?.formats?.length ? support.formats : [...SCANNABLE_FORMATS],
        engine: support?.engine,
        facingMode: 'environment',
        onDetected: (code) => { void onDetected(code); },
      });
      if (scannerAttemptRef.current !== attempt) {
        handle.stop();
        return;
      }
      handleRef.current = handle;
      setTorchAvailable(handle.torchSupported);
    } catch (startError) {
      if (scannerAttemptRef.current !== attempt) return;
      const code = ((startError as { code?: ScannerErrorCode }).code ?? 'unknown') as ScannerErrorCode;
      setScanning(false);
      setScannerError(SCANNER_ERROR_MESSAGES[code] ?? (startError as Error).message);
    }
  }

  async function toggleTorch() {
    const handle = handleRef.current;
    if (!handle) return;
    const next = !torchOn;
    const applied = await handle.setTorch(next);
    if (applied) setTorchOn(next);
    else setTorchAvailable(false);
  }

  async function decodePhoto(selected: File | null) {
    if (!selected) return;
    setError(null);
    setLookup(null);
    setDecoded(null);
    if (selected.size === 0) {
      setError('That photo is empty. Choose a photo of the barcode or QR code.');
      return;
    }
    if (selected.size > maxBytes) {
      setError(`That photo is ${formatBytes(selected.size)} — the limit is ${formatBytes(maxBytes)}. Choose a smaller image.`);
      return;
    }
    setBusy('decode');
    try {
      const form = new FormData();
      form.append('image', selected, selected.name || 'barcode.jpg');
      const response = await api.post('/search/barcode/decode', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      const data = (response.data?.data ?? null) as BarcodeDecodePayload | null;
      if (!data) throw new Error('WMPC did not return a decode result.');
      setDecoded(data);
      if (data.lookup) setLookup(data.lookup);
    } catch (requestError) {
      const response = (requestError as { response?: { status?: number; data?: { message?: string } } }).response;
      setError(response?.data?.message ?? 'WMPC could not read a barcode in that photo. Try a closer, well-lit shot, or type the code.');
    } finally {
      setBusy(null);
    }
  }

  function captureBarcodePhoto() {
    const video = photoCameraVideoRef.current;
    const stream = photoCameraStreamRef.current;
    if (!video || !video.videoWidth || !video.videoHeight || !stream) {
      setPhotoCameraError('The camera preview is not ready yet. Wait a moment, or use the device photo picker.');
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1920 / video.videoWidth);
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable');
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (photoCameraStreamRef.current !== stream) return;
        if (!blob) {
          setPhotoCameraError('WMPC could not capture this frame. Try again or use the device photo picker.');
          return;
        }
        if (blob.size > maxBytes) {
          setPhotoCameraError(`This camera photo is ${formatBytes(blob.size)} — the limit is ${formatBytes(maxBytes)}. Retake it or choose a smaller photo.`);
          return;
        }
        const captured = new File([blob], `wmpc-barcode-camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
        releasePhotoCameraStream();
        setPhotoCameraError(null);
        setPhotoCameraCaptured(captured);
      }, 'image/jpeg', 0.9);
    } catch {
      setPhotoCameraError('WMPC could not capture this frame. Try again or use the device photo picker.');
    }
  }

  function handleDevicePhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = '';
    closePhotoCamera();
    if (selected) void decodePhoto(selected);
  }

  function submitManual(event: React.FormEvent) {
    event.preventDefault();
    const check = checkManualEntry(manual);
    if (!check.ok) {
      setError(check.message ?? 'Enter a valid barcode, SKU or QR text.');
      return;
    }
    setError(null);
    void runLookup(check.code);
  }

  async function copyQrText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(null), 2500);
    } catch {
      setCopied(null);
      setError('Your browser blocked the copy. Select the text below and copy it manually — WMPC never opens unknown QR links for you.');
    }
  }

  const qr = lookup?.qr ?? null;
  const matches = lookup?.found && lookup.product ? [lookup.product, ...(lookup.additionalMatches ?? [])] : [];
  const alternatives = lookup?.found ? [] : (lookup?.alternatives ?? []);

  return (
    <div className="space-y-4">
      <ModeStatusBanner capability={capability} />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Camera */}
        <section aria-label="Scan a barcode with the camera" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-extrabold text-slate-900">1 · Scan with the camera</h3>
          {support === null && <p className="text-xs text-slate-500">Checking whether this browser can scan barcodes…</p>}
          {support && !support.supported && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {support.reason ?? SCANNER_ERROR_MESSAGES.unsupported}
            </p>
          )}
          {support?.supported && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {!scanning
                  ? <button type="button" onClick={startScanning} disabled={busy !== null || photoCameraOpen} className={primaryButton}>📷 Start scanner</button>
                  : <button type="button" onClick={stopScanning} className={dangerButton}>■ Stop camera</button>}
                {scanning && torchAvailable && (
                  <button type="button" onClick={toggleTorch} aria-pressed={torchOn} className={secondaryButton}>
                    {torchOn ? '🔦 Torch on' : '🔦 Torch off'}
                  </button>
                )}
              </div>
              <video
                ref={videoRef}
                muted
                playsInline
                className={`h-56 w-full rounded-lg border border-slate-300 bg-black object-cover ${scanning ? '' : 'hidden'}`}
                aria-label="Camera view for barcode scanning"
              />
              {scanning && <BusyRow label="Point the camera at the barcode or QR code…" />}
              {scannerError && <ModeError message={scannerError} onRetry={startScanning} retryLabel="Retry camera" />}
              <p className="text-[11px] text-slate-500">
                Reads {(support.formats.length ? support.formats : [...SCANNABLE_FORMATS]).join(', ')} using {support.engine === 'zxing' ? 'the bundled ZXing browser fallback' : 'the native browser detector'}.
                {' '}The camera turns on only after you start scanning and is released when the scan completes, you stop, or you leave this mode.
              </p>
            </>
          )}
        </section>

        {/* Upload + manual */}
        <section aria-label="Upload a barcode photo or type the code" className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
          <div className="space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900">2 · Photo of a barcode or QR code</h3>
            <div className="flex flex-wrap items-center gap-2">
              <label className={secondaryButton + ' inline-flex cursor-pointer items-center gap-2'}>
                🖼️ Upload a photo
                <input type="file" accept="image/*" className="sr-only" onChange={(event) => { void decodePhoto(event.target.files?.[0] ?? null); event.target.value = ''; }} disabled={busy !== null} />
              </label>
              <button type="button" onClick={openPhotoCamera} disabled={busy !== null || scanning || photoCameraOpen} className={secondaryButton}>
                📷 Take a photo
              </button>
              <input
                ref={photoCameraFallbackInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                aria-label="Take or choose a photo with your device"
                onChange={handleDevicePhoto}
                disabled={busy !== null}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Decoded on the WMPC server ({decoded?.engine ?? 'zxing-wasm, in-process'}) — maximum {formatBytes(maxBytes)}. The photo is discarded after decoding.
            </p>
          </div>

          <form onSubmit={submitManual} className="space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900">3 · Type the code</h3>
            <label className="sr-only" htmlFor="barcode-manual">Barcode digits, SKU, or QR text</label>
            <div className="flex flex-wrap gap-2">
              <input
                id="barcode-manual"
                value={manual}
                onChange={(event) => setManual(event.target.value)}
                placeholder="e.g. 5901234123457 or WMPC-SKU-0042"
                maxLength={512}
                className={fieldClass + ' flex-1'}
                inputMode="text"
                autoComplete="off"
              />
              <button type="submit" disabled={busy !== null || !manual.trim()} className={primaryButton}>Look up</button>
            </div>
            <p className="text-[11px] text-slate-500">Accepts EAN-13, EAN-8, UPC-A, UPC-E, Code 128, a vendor SKU or serial, or QR text.</p>
          </form>
        </section>
      </div>

      {photoCameraOpen && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/70 p-3 sm:items-center">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="barcode-photo-camera-title"
            className="max-h-[92dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="barcode-photo-camera-title" className="text-base font-extrabold text-slate-900">Take a barcode photo</h2>
              <button type="button" onClick={closePhotoCamera} className={secondaryButton}>Close camera</button>
            </div>
            <p className="text-xs leading-5 text-slate-600">
              Point the rear camera at a barcode or QR code. The captured photo is sent to WMPC&apos;s barcode decoder, then discarded.
            </p>

            {photoCameraCaptured ? (
              <img
                src={photoCameraPreview ?? ''}
                alt="Captured barcode preview before decoding"
                className="max-h-[55dvh] w-full rounded-xl border border-slate-200 bg-black object-contain"
              />
            ) : (
              <video
                ref={photoCameraVideoRef}
                muted
                playsInline
                autoPlay
                aria-label="Live camera preview for barcode photo"
                className="max-h-[55dvh] min-h-48 w-full rounded-xl bg-black object-contain"
              />
            )}

            {photoCameraPhase === 'requesting' && !photoCameraCaptured && (
              <BusyRow label="Requesting camera access and starting the preview…" />
            )}
            {photoCameraPhase === 'ready' && !photoCameraCaptured && !photoCameraError && (
              <p role="status" className="text-xs text-emerald-800">Camera ready. Capture a clear, well-lit image of the code.</p>
            )}
            {photoCameraError && <ModeError message={photoCameraError} />}

            <div className="flex flex-wrap gap-2">
              {photoCameraCaptured ? (
                <>
                  <button type="button" onClick={() => { setPhotoCameraCaptured(null); requestPhotoCamera(); }} className={secondaryButton}>
                    Retake photo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const captured = photoCameraCaptured;
                      closePhotoCamera();
                      if (captured) void decodePhoto(captured);
                    }}
                    className={primaryButton}
                  >
                    Use photo
                  </button>
                </>
              ) : (
                <button type="button" onClick={captureBarcodePhoto} disabled={photoCameraPhase !== 'ready'} className={primaryButton}>
                  Capture photo
                </button>
              )}
              {(photoCameraPhase === 'error' || photoCameraPhase === 'unsupported') && (
                <button type="button" onClick={() => photoCameraFallbackInputRef.current?.click()} className={secondaryButton}>
                  Open device camera or choose a photo
                </button>
              )}
              <button type="button" onClick={closePhotoCamera} className={secondaryButton}>Cancel</button>
            </div>
          </section>
        </div>
      )}

      {busy === 'decode' && <BusyRow label="Reading the barcode in your photo…" />}
      {busy === 'lookup' && <BusyRow label="Looking the code up in the WMPC catalogue…" />}
      {error && <ModeError message={error} />}

      {decoded && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-extrabold text-slate-900">Codes WMPC read from your photo</h3>
          {decoded.codes.length === 0 ? (
            <p role="status" className="text-sm text-slate-600">{decoded.message ?? 'No barcode or QR code was found in that photo. Try a closer, well-lit shot — or type the code.'}</p>
          ) : (
            <ul className="space-y-2">
              {decoded.codes.map((code) => (
                <li key={`${code.format}-${code.text}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs">
                  <span className="font-mono break-all">{code.text}</span>
                  <span className="flex items-center gap-2">
                    <span className="font-bold uppercase text-slate-600">{code.format}</span>
                    {code.valid === false && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">check digit failed</span>}
                    <button type="button" onClick={() => { void runLookup(code.text, code.format); }} className={secondaryButton + ' !min-h-9 !px-3 !text-xs'}>Search this code</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {lookup && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {lookup.found ? `Matched by ${lookup.matchedBy ?? 'identifier'}` : 'No matching listing'}
            </p>
            <p className="mt-1 font-mono text-xs break-all text-slate-700">{lookup.code} · {lookup.format}</p>
            <p className="mt-2 text-slate-800">{lookup.message}</p>
          </div>

          {qr && (() => {
            // The service returns `OPEN_LISTING` / `display` / `note`; accepting
            // stale UI aliases (`OPEN_INTERNAL` / `text`) silently hid every
            // trusted QR link and copyable payload.
            const content = qr.display ?? qr.text ?? lookup.scannedValue;
            const copyValue = lookup.scannedValue || content;
            const internalPath = safeInternalPath(qr.path);
            const navigationLabel = qr.action === 'VIEW_MY_TICKETS'
              ? 'Review your event tickets →'
              : qr.action === 'VIEW_MY_GIFT_CARDS'
                ? 'Open your gift cards →'
                : qr.entityType === 'store'
                  ? 'Open the WMPC store →'
                  : 'Open the WMPC listing →';
            const internal = qr.action === 'OPEN_LISTING' || qr.action === 'VIEW_MY_TICKETS' || qr.action === 'VIEW_MY_GIFT_CARDS';
            const canOpenListing = qr.action !== 'OPEN_LISTING' || lookup.found || qr.entityType === 'store';
            const safeNavigation = ['OPEN_LISTING', 'VIEW_MY_TICKETS', 'VIEW_MY_GIFT_CARDS'].includes(qr.action) && internalPath && canOpenListing;
            return (
              <div className={`rounded-xl border p-4 text-sm ${internal ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                <p className="font-bold">QR code: {qr.label ?? qr.kind.replace(/_/g, ' ')}</p>
                {qr.warning && <p className="mt-1">{qr.warning}</p>}
                {content && ['COPY', 'SHOW_CONTENT'].includes(qr.action) && (
                  <p className="mt-2 whitespace-pre-wrap break-all font-mono text-xs">{content}</p>
                )}
                {safeNavigation && internalPath && (
                  <Link href={internalPath} className="mt-2 inline-block font-bold underline">{navigationLabel}</Link>
                )}
                {internal && !safeNavigation && (
                  <p className="mt-1">{qr.action === 'OPEN_LISTING' && !lookup.found && qr.entityType !== 'store'
                    ? 'This WMPC listing is not currently published.'
                    : 'WMPC did not provide a safe page to open for this code.'}</p>
                )}
                {qr.action === 'COPY' && (
                  <>
                    <button type="button" onClick={() => { void copyQrText(copyValue); }} className={secondaryButton + ' mt-2 !min-h-9 !px-3 !text-xs'}>
                      {copied === copyValue ? 'Copied ✓' : 'Copy the text'}
                    </button>
                    <p className="mt-1 text-[11px]">WMPC never opens an unknown QR link automatically and never runs its contents.</p>
                  </>
                )}
                {qr.action === 'OPEN_LISTING' && <p className="mt-1 text-[11px]">Tap the link to open it yourself; WMPC never follows scanned links automatically.</p>}
                {qr.action === 'SEARCH_CATALOG' && <p className="mt-1 text-[11px]">WMPC searched the catalogue with this text instead of opening it.</p>}
                {qr.note && <p className="mt-1 text-[11px]">{qr.note}</p>}
              </div>
            );
          })()}

          {matches.length > 0 && lookup.product && (
            <ResultGrid label="Barcode search results">
              {matches.map((match, index) => (
                <SearchResultCard
                  key={`barcode-${match.id}`}
                  product={barcodeMatchToProduct(match)}
                  service={isServiceListing(match)}
                  position={index + 1}
                  badge={index === 0 ? `Matched by ${lookup.matchedBy}` : 'Also matches this code'}
                />
              ))}
            </ResultGrid>
          )}

          {!lookup.found && (
            <div className="space-y-3">
              <ModeNotice message="Product not found. These published listings are the closest matches to the code or text you scanned — WMPC does not invent a product." />
              {alternatives.length > 0 ? (
                <ResultGrid label="Alternative listings">
                  {alternatives.map((match, index) => (
                    <SearchResultCard
                      key={`alt-${match.id}`}
                      product={barcodeMatchToProduct(match)}
                      service={isServiceListing(match)}
                      position={index + 1}
                      badge="Similar listing"
                    />
                  ))}
                </ResultGrid>
              ) : (
                <p role="status" className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">
                  Nothing published matches, and no similar listing was found. Vendors can attach this identifier to their product from the vendor dashboard so the next scan resolves.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <div className="space-y-1">
        <PrivacyNote text={decoded?.retention ?? capability?.privacy} />
        <UploadHint capability={capability} />
        <p className="text-[11px] text-slate-500">
          Identifiers attached to a listing become searchable immediately; catalogue indexing for new or edited listings completes within about {indexingDelaySeconds} seconds.
        </p>
      </div>
    </div>
  );
}
