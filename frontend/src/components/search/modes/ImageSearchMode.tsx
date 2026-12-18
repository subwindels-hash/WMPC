'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import type { SearchModeCapability } from '@/lib/searchCapabilities';
import { formatBytes } from '@/lib/searchCapabilities';
import { BusyRow, ModeError, ModeNotice, ModeStatusBanner, PrivacyNote, UploadHint, dangerButton, primaryButton, secondaryButton } from '@/components/search/SearchModeUi';
import SearchResultCard, { ResultGrid } from '@/components/search/SearchResultCard';
import { isServiceListing, type ImageSearchPayload } from '@/components/search/searchModeTypes';

/**
 * Mode 3 — Image search.
 *
 * The shopper picks a photo or opens an explicit live camera preview. Camera
 * capture is converted to an ordinary image File and goes through the exact
 * same `/search/image` request as an upload; the device-photo-picker path stays
 * available as a compatibility fallback.
 *
 * Truthfulness rules:
 *  • when the visual index is empty the API returns `notice` — it is shown
 *    verbatim instead of an empty grid that looks like "no similar products";
 *  • a rejected upload shows the server's real reason (415/413/400);
 *  • OCR terms are only rendered when the platform has an OCR provider
 *    configured (`ocrAvailable`), never as invented text.
 */
type CameraFacingMode = 'environment' | 'user';
type CameraPhase = 'requesting' | 'ready' | 'error' | 'unsupported';

function cameraErrorMessage(error: unknown): string {
  const name = (error as { name?: string })?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera access was denied. Allow camera access in your browser settings, or choose a photo instead.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No usable camera was found on this device. Choose a photo or use the device photo picker instead.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'The camera is busy or could not start. Close another app using it, then try again or choose a photo.';
  }
  return 'WMPC could not start the live camera. Choose a photo or use the device photo picker instead.';
}

export default function ImageSearchMode({ capability, onOpenResults, active = true }: {
  capability: SearchModeCapability | null;
  onOpenResults: (query: string) => void;
  /** Hidden search panels remain mounted; close their camera when another mode is selected. */
  active?: boolean;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<ImageSearchPayload | null>(null);
  const [useOcr, setUseOcr] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraPhase, setCameraPhase] = useState<CameraPhase>('requesting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraFacing, setCameraFacing] = useState<CameraFacingMode>('environment');
  const [cameraCaptured, setCameraCaptured] = useState<File | null>(null);
  const [cameraCapturedPreview, setCameraCapturedPreview] = useState<string | null>(null);
  const [cameraStreamVersion, setCameraStreamVersion] = useState(0);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraOpenRef = useRef(false);
  const cameraRequestIdRef = useRef(0);
  const cameraRequestPendingRef = useRef(false);

  const maxBytes = capability?.maxUploadBytes ?? 8 * 1024 * 1024;
  const accepts = capability?.accepts?.length ? capability.accepts.join(',') : 'image/jpeg,image/png,image/webp,image/gif';
  const ocrAvailable = capability?.ocrAvailable === true;

  useEffect(() => { setUseOcr(ocrAvailable); }, [ocrAvailable]);

  // Revoke the previous preview URL only — running this in the same effect that
  // creates it would blank the image the shopper is looking at.
  useEffect(() => {
    if (!preview) return undefined;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => () => {
    abortRef.current?.abort();
    cameraOpenRef.current = false;
    cameraRequestIdRef.current += 1;
    cameraRequestPendingRef.current = false;
    const stream = cameraStreamRef.current;
    cameraStreamRef.current = null;
    stream?.getTracks().forEach((track) => track.stop());
    if (cameraVideoRef.current?.srcObject === stream) cameraVideoRef.current.srcObject = null;
  }, []);

  const releaseCameraStream = useCallback(() => {
    // Invalidate an outstanding permission prompt so a late stream is stopped
    // instead of becoming a second camera session after the shopper closes.
    cameraRequestIdRef.current += 1;
    cameraRequestPendingRef.current = false;
    const stream = cameraStreamRef.current;
    cameraStreamRef.current = null;
    stream?.getTracks().forEach((track) => track.stop());
    if (cameraVideoRef.current && cameraVideoRef.current.srcObject === stream) {
      cameraVideoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const closeCamera = useCallback(() => {
    cameraOpenRef.current = false;
    releaseCameraStream();
    setCameraOpen(false);
    setCameraCaptured(null);
    setCameraError(null);
  }, [releaseCameraStream]);

  useEffect(() => {
    if (!active && cameraOpen) closeCamera();
  }, [active, cameraOpen, closeCamera]);

  useEffect(() => {
    if (!cameraCaptured) {
      setCameraCapturedPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(cameraCaptured);
    setCameraCapturedPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [cameraCaptured]);

  /**
   * Start getUserMedia from the button event itself (not a later effect) so
   * mobile browsers retain the user's camera gesture and permission context.
   */
  const requestCamera = useCallback((facing: CameraFacingMode) => {
    if (!cameraOpenRef.current || cameraRequestPendingRef.current) return;
    releaseCameraStream();
    setCameraFacing(facing);
    setCameraError(null);
    setCameraPhase('requesting');

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      setCameraPhase('unsupported');
      setCameraError('Live camera access requires a secure HTTPS connection (localhost is supported). Choose a photo or open this page over HTTPS.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraPhase('unsupported');
      setCameraError('Live camera access is not supported in this browser or page context. You can still choose a photo or open your device camera.');
      return;
    }

    const requestId = ++cameraRequestIdRef.current;
    cameraRequestPendingRef.current = true;
    try {
      // Call getUserMedia before returning from the click handler; awaiting it
      // later is fine, but deferring the call to an effect can lose activation.
      void navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      }).then((openedStream) => {
        if (cameraRequestIdRef.current !== requestId || !cameraOpenRef.current) {
          openedStream.getTracks().forEach((track) => track.stop());
          return;
        }
        cameraRequestPendingRef.current = false;
        cameraStreamRef.current = openedStream;
        const track = openedStream.getVideoTracks()[0];
        let capabilities: { torch?: boolean } = {};
        try {
          capabilities = (typeof track?.getCapabilities === 'function' ? track.getCapabilities() : {}) as { torch?: boolean };
        } catch {
          capabilities = {};
        }
        setTorchSupported(Boolean(capabilities.torch && track?.applyConstraints));
        setCameraStreamVersion((version) => version + 1);
      }).catch((openError: unknown) => {
        if (cameraRequestIdRef.current !== requestId || !cameraOpenRef.current) return;
        cameraRequestPendingRef.current = false;
        setCameraPhase('error');
        setCameraError(cameraErrorMessage(openError));
      });
    } catch (openError) {
      if (cameraRequestIdRef.current !== requestId || !cameraOpenRef.current) return;
      cameraRequestPendingRef.current = false;
      setCameraPhase('error');
      setCameraError(cameraErrorMessage(openError));
    }
  }, [releaseCameraStream]);

  useEffect(() => {
    if (!cameraOpen || cameraCaptured) return undefined;
    const video = cameraVideoRef.current;
    const stream = cameraStreamRef.current;
    if (!video || !stream) return undefined;

    let live = true;
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    const failPreview = () => {
      if (!live || cameraStreamRef.current !== stream) return;
      releaseCameraStream();
      setCameraPhase('error');
      setCameraError('Camera is connected, but the preview could not start. Try again or use the device photo picker.');
    };
    try {
      void Promise.resolve(video.play()).then(() => {
        if (live && cameraStreamRef.current === stream) setCameraPhase('ready');
      }).catch(failPreview);
    } catch {
      failPreview();
    }

    return () => {
      live = false;
      if (video.srcObject === stream) video.srcObject = null;
      if (cameraStreamRef.current === stream) {
        cameraStreamRef.current = null;
        cameraRequestIdRef.current += 1;
        cameraRequestPendingRef.current = false;
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [cameraOpen, cameraCaptured, cameraStreamVersion, releaseCameraStream]);

  const openCamera = useCallback(() => {
    if (cameraOpenRef.current) return;
    cameraOpenRef.current = true;
    setCameraCaptured(null);
    setCameraOpen(true);
    requestCamera('environment');
  }, [requestCamera]);


  function closeCameraAndUsePicker(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (selected) {
      choose(selected);
      closeCamera();
    }
  }

  function captureCameraPhoto() {
    const video = cameraVideoRef.current;
    const stream = cameraStreamRef.current;
    if (!video || !video.videoWidth || !video.videoHeight || !stream) {
      setCameraError('The camera preview is not ready yet. Wait a moment, or use the device photo picker.');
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
        if (cameraStreamRef.current !== stream) return;
        if (!blob) {
          setCameraError('WMPC could not capture this frame. Try again or use the device photo picker.');
          return;
        }
        if (blob.size > maxBytes) {
          setCameraError(`This camera photo is ${formatBytes(blob.size)} — the limit is ${formatBytes(maxBytes)}. Retake it or choose a smaller photo.`);
          return;
        }
        const captured = new File([blob], `wmpc-camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
        releaseCameraStream();
        setCameraError(null);
        setCameraCaptured(captured);
      }, 'image/jpeg', 0.9);
    } catch {
      setCameraError('WMPC could not capture this frame. Try again or use the device photo picker.');
    }
  }

  async function toggleTorch() {
    const track = cameraStreamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported || typeof track.applyConstraints !== 'function') return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as unknown as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
    }
  }

  function choose(next: File | null) {
    setPayload(null);
    setError(null);
    setProgress(0);
    if (!next) {
      setFile(null);
      setPreview(null);
      return;
    }
    if (next.size === 0) {
      setFile(null);
      setPreview(null);
      setError('That file is empty. Choose a photo of the product you are looking for.');
      return;
    }
    if (next.size > maxBytes) {
      setFile(null);
      setPreview(null);
      setError(`That photo is ${formatBytes(next.size)} — the limit is ${formatBytes(maxBytes)}. Choose a smaller image.`);
      return;
    }
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  async function search(imageToSearch: File | null = file) {
    if (!imageToSearch) {
      setError('Choose a photo first.');
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    setPayload(null);
    setProgress(0);
    try {
      const form = new FormData();
      form.append('image', imageToSearch, imageToSearch.name || 'search-photo.jpg');
      if (!useOcr) form.append('useOcr', 'false');
      const response = await api.post('/search/image', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        signal: controller.signal,
        onUploadProgress: (event) => {
          if (event.total) setProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        },
      });
      if (controller.signal.aborted || abortRef.current !== controller) return;
      setProgress(100);
      const data = (response.data?.data ?? null) as ImageSearchPayload | null;
      if (!data || !Array.isArray(data.matches)) throw new Error('WMPC did not return an image search result.');
      setPayload(data);
    } catch (requestError) {
      if (abortRef.current !== controller) return;
      if ((requestError as { code?: string }).code === 'ERR_CANCELED' || controller.signal.aborted) {
        setError(null);
      } else {
        const response = (requestError as { response?: { status?: number; data?: { message?: string; code?: string } } }).response;
        setError(response?.data?.message
          ?? (response?.status === 429
            ? 'Too many image searches from this device just now. Wait a moment and try again.'
            : 'Image search failed. Your photo was not matched — check the file and try again.'));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusy(false);
      }
    }
  }

  function cancel() {
    const controller = abortRef.current;
    controller?.abort();
    if (abortRef.current === controller) abortRef.current = null;
    setBusy(false);
    setProgress(0);
  }

  const matches = payload?.matches ?? [];
  const indexingDelaySeconds = 30; // documented in GET /search/capabilities

  return (
    <div className="space-y-4">
      <ModeStatusBanner capability={capability} />

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className={primaryButton + ' inline-flex cursor-pointer items-center gap-2'}>
              📁 Choose a photo
              <input
                ref={fileInputRef}
                type="file"
                accept={accepts}
                className="sr-only"
                onChange={(event) => { choose(event.target.files?.[0] ?? null); event.currentTarget.value = ''; }}
                disabled={busy}
              />
            </label>
            <button type="button" onClick={openCamera} disabled={busy} className={secondaryButton}>
              📷 Use camera
            </button>
            <button type="button" onClick={openCamera} disabled={busy} className={secondaryButton}>
              📷 Take a photo
            </button>
            <input
              ref={cameraFallbackInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              aria-label="Take or choose a photo with your device"
              onChange={closeCameraAndUsePicker}
              disabled={busy}
            />
            <button type="button" onClick={() => { void search(); }} disabled={busy || !file} className={primaryButton}>Search by image</button>
            {busy && <button type="button" onClick={cancel} className={dangerButton}>Cancel</button>}
            {(file || payload) && !busy && (
              <button type="button" onClick={() => { choose(null); if (fileInputRef.current) fileInputRef.current.value = ''; }} className={secondaryButton}>Clear</button>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input type="checkbox" checked={useOcr} onChange={(event) => setUseOcr(event.target.checked)} className="h-4 w-4" disabled={busy || !ocrAvailable} />
            Also read text inside the photo (OCR) — {ocrAvailable ? 'available on this platform' : 'no OCR provider is configured'}
          </label>

          {busy && (
            <div className="space-y-2">
              <BusyRow label={progress < 100 ? `Uploading your photo… ${progress}%` : 'Matching your photo against the WMPC visual index…'} />
              <div aria-hidden="true" className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-primary-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {error && <ModeError message={error} onRetry={file ? () => { void search(); } : undefined} retryLabel="Retry" />}

          {payload?.notice && <ModeNotice message={payload.notice} />}
          {payload?.recognition?.query && (
            <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              WMPC recognized: {payload.recognition.query}
            </p>
          )}

          {payload && !payload.notice && matches.length === 0 && (
            <p role="status" className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">
              No published listing looks like this photo{payload.index.indexedProducts > 0 ? ` (compared against ${payload.index.indexedProducts} indexed product images)` : ''}.
              {' '}Try a clearer, closer photo — or <button type="button" className="font-bold text-primary-700 underline" onClick={() => onOpenResults('')}>browse the catalogue</button>.
            </p>
          )}

          {payload?.ocr?.text && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <p className="font-bold text-slate-900">Text WMPC read from your photo ({payload.ocr.provider})</p>
              <p className="mt-1 line-clamp-3">“{payload.ocr.text}”</p>
              {payload.ocr.terms.length > 0 && (
                <p className="mt-2 flex flex-wrap gap-1">
                  {payload.ocr.terms.slice(0, 8).map((term) => (
                    <button key={term} type="button" onClick={() => onOpenResults(term)} className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-primary-400">
                      {term}
                    </button>
                  ))}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2">
          {preview
            ? <img src={preview} alt="Preview of the upload you are searching with" className="h-40 w-full rounded-lg border border-slate-200 object-cover" />
            : <div className="flex h-40 w-full items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">Photo preview</div>}
          {file && <p className="text-[11px] text-slate-500 break-all">{file.name} · {formatBytes(file.size)}</p>}
          {payload?.image && (
            <p className="text-[11px] text-slate-500">
              Sent to WMPC as {payload.image.type} {payload.image.width}×{payload.image.height}
              {payload.image.metadataStripped ? ' · EXIF/GPS metadata removed' : ''}
            </p>
          )}
          {payload && (
            <p className="text-[11px] text-slate-500">
              Visual index: {payload.index.indexedProducts} of {payload.index.activeProducts} published listings indexed
              {payload.index.activeProducts > 0 ? ` (${Math.round((payload.index.indexedProducts / payload.index.activeProducts) * 100)}%)` : ''}.
            </p>
          )}
        </div>
      </div>

      {cameraOpen && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/70 p-3 sm:items-center">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="image-camera-title"
            className="max-h-[92dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="image-camera-title" className="text-base font-extrabold text-slate-900">Use your camera</h2>
              <button type="button" onClick={closeCamera} className={secondaryButton}>Close camera</button>
            </div>
            <p className="text-xs leading-5 text-slate-600">
              Camera access starts only for this preview. Choose Use photo to send the captured image to WMPC AI Visual Search.
            </p>

            {cameraCaptured ? (
              <img
                src={cameraCapturedPreview ?? ''}
                alt="Captured product preview before search"
                className="max-h-[55dvh] w-full rounded-xl border border-slate-200 bg-black object-contain"
              />
            ) : (
              <video
                ref={cameraVideoRef}
                muted
                playsInline
                autoPlay
                aria-label="Live camera preview for image search"
                className="max-h-[55dvh] min-h-48 w-full rounded-xl bg-black object-contain"
              />
            )}

            {cameraPhase === 'requesting' && !cameraCaptured && (
              <BusyRow label="Requesting camera access and starting the preview…" />
            )}
            {cameraPhase === 'ready' && !cameraCaptured && !cameraError && (
              <p role="status" className="text-xs text-emerald-800">Camera ready. Capture a photo when the product is in frame.</p>
            )}
            {cameraError && (
              <ModeError
                message={cameraError}
                onRetry={cameraPhase === 'error' ? () => requestCamera(cameraFacing) : undefined}
                retryLabel="Retry camera"
              />
            )}

            <div className="flex flex-wrap gap-2">
              {cameraCaptured ? (
                <>
                  <button type="button" onClick={() => { setCameraCaptured(null); requestCamera(cameraFacing); }} className={secondaryButton}>
                    Retake photo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const captured = cameraCaptured;
                      choose(captured);
                      closeCamera();
                      if (captured) void search(captured);
                    }}
                    className={primaryButton}
                  >
                    Use photo
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={captureCameraPhoto} disabled={cameraPhase !== 'ready'} className={primaryButton}>
                    Capture photo
                  </button>
                  {cameraPhase === 'ready' && (
                    <button
                      type="button"
                      onClick={() => requestCamera(cameraFacing === 'environment' ? 'user' : 'environment')}
                      className={secondaryButton}
                    >
                      Switch camera
                    </button>
                  )}
                  {cameraPhase === 'ready' && torchSupported && (
                    <button type="button" onClick={() => { void toggleTorch(); }} aria-pressed={torchOn} className={secondaryButton}>
                      {torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}
                    </button>
                  )}
                </>
              )}
              {(cameraPhase === 'error' || cameraPhase === 'unsupported') && (
                <button type="button" onClick={() => { releaseCameraStream(); cameraFallbackInputRef.current?.click(); }} className={secondaryButton}>
                  Open device camera or choose a photo
                </button>
              )}
              <button type="button" onClick={closeCamera} className={secondaryButton}>Cancel</button>
            </div>
          </section>
        </div>
      )}

      {matches.length > 0 && (
        <ResultGrid label="Image search results">
          {matches.map((match, index) => (
            <SearchResultCard
              key={`image-${match.product.id}-${index}`}
              product={match.product}
              service={isServiceListing(match.product)}
              position={index + 1}
              badge={match.matchedOn === 'ocr-text'
                ? 'Matched from photo text'
                : match.matchedOn === 'image-content'
                  ? 'Matches photo contents'
                  : `${match.similarity}% visual match`}
            />
          ))}
        </ResultGrid>
      )}

      <div className="space-y-1">
        <PrivacyNote text={payload?.retention ?? capability?.privacy} />
        <UploadHint capability={capability} />
        {!payload && (
          <p className="text-[11px] text-slate-500">
            Product images are indexed when a listing is published, so a brand-new product can take up to {indexingDelaySeconds} seconds to become searchable by photo.
          </p>
        )}
      </div>
    </div>
  );
}
