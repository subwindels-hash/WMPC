'use client';

import { useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import type { SearchModeCapability } from '@/lib/searchCapabilities';
import { formatBytes } from '@/lib/searchCapabilities';
import { BusyRow, ModeError, ModeNotice, ModeStatusBanner, PrivacyNote, UploadHint, dangerButton, primaryButton, secondaryButton } from '@/components/search/SearchModeUi';
import SearchResultCard, { ResultGrid } from '@/components/search/SearchResultCard';
import { isServiceListing, type ImageSearchPayload } from '@/components/search/searchModeTypes';

/**
 * Mode 3 — Image search.
 *
 * The shopper picks a photo (or opens the camera on mobile via
 * `capture="environment"`). The file is POSTed to `/search/image`, which
 * validates it by magic bytes, strips EXIF/GPS metadata, reduces it to a
 * perceptual hash and matches it against the platform's own visual index.
 *
 * Truthfulness rules:
 *  • when the visual index is empty the API returns `notice` — it is shown
 *    verbatim instead of an empty grid that looks like "no similar products";
 *  • a rejected upload shows the server's real reason (415/413/400);
 *  • OCR terms are only rendered when the platform has an OCR provider
 *    configured (`ocrAvailable`), never as invented text.
 */
export default function ImageSearchMode({ capability, onOpenResults }: {
  capability: SearchModeCapability | null;
  onOpenResults: (query: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<ImageSearchPayload | null>(null);
  const [useOcr, setUseOcr] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => () => { abortRef.current?.abort(); }, []);

  function choose(next: File | null) {
    if (preview) URL.revokeObjectURL(preview);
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

  async function search() {
    if (!file) {
      setError('Choose a photo first.');
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    setPayload(null);
    setProgress(0);
    try {
      const form = new FormData();
      form.append('image', file, file.name || 'search-photo.jpg');
      if (!useOcr) form.append('useOcr', 'false');
      const response = await api.post('/search/image', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        signal: controller.signal,
        onUploadProgress: (event) => {
          if (event.total) setProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        },
      });
      setProgress(100);
      const data = (response.data?.data ?? null) as ImageSearchPayload | null;
      if (!data || !Array.isArray(data.matches)) throw new Error('WMPC did not return an image search result.');
      setPayload(data);
    } catch (requestError) {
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
      abortRef.current = null;
      setBusy(false);
    }
  }

  function cancel() {
    abortRef.current?.abort();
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
                onChange={(event) => choose(event.target.files?.[0] ?? null)}
                disabled={busy}
              />
            </label>
            <label className={secondaryButton + ' inline-flex cursor-pointer items-center gap-2'}>
              📷 Use camera
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(event) => choose(event.target.files?.[0] ?? null)}
                disabled={busy}
              />
            </label>
            <button type="button" onClick={search} disabled={busy || !file} className={primaryButton}>Search by image</button>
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

          {error && <ModeError message={error} onRetry={file ? search : undefined} retryLabel="Retry" />}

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
