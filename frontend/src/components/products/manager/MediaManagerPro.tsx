'use client';
import { useRef, useState } from 'react';
import { vendorProductsApi, type PostingLimits } from '@/lib/vendorProducts';

export interface WizardMedia {
  url: string; type: string; alt?: string; isPrimary?: boolean;
  variants?: { thumb: string; medium: string; large: string; avif?: string };
  contentHash?: string; width?: number; height?: number; sizeBytes?: number;
}
export interface WizardDocument { url: string; name: string; docType?: string }

/**
 * Product media manager: verified uploads with progress + WebP/AVIF variants
 * (server pipeline), drag-and-drop ordering, primary image, alt text, crop,
 * duplicate detection (content hash), video files/URLs, documents and 360° frames.
 */
export default function MediaManagerPro({ media, documents, videoUrls, images360, limits, bgRemovalConfigured, onChange }: {
  media: WizardMedia[]; documents: WizardDocument[]; videoUrls: string[]; images360: Array<{ url: string; position: number }>;
  limits: PostingLimits | null; bgRemovalConfigured: boolean;
  onChange: (patch: { media?: WizardMedia[]; documents?: WizardDocument[]; videoUrls?: string[]; images360?: Array<{ url: string; position: number }> }) => void;
}) {
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [cropFor, setCropFor] = useState<number | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0, width: 1, height: 1 });
  const imageInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const docInput = useRef<HTMLInputElement>(null);
  const spinInput = useRef<HTMLInputElement>(null);
  const cropInput = useRef<HTMLInputElement>(null);

  const images = media.filter((m) => m.type === 'image');
  const videos = media.filter((m) => m.type === 'video');

  async function uploadImages(files: FileList | null) {
    if (!files?.length) return;
    setError('');
    const next = [...media];
    for (const file of Array.from(files)) {
      if (next.filter((m) => m.type === 'image').length >= (limits?.maxImages ?? 20)) {
        setError(`Image limit reached (${limits?.maxImages ?? 20}).`); break;
      }
      setBusy(`Uploading ${file.name}…`); setProgress(0);
      try {
        const processed = await vendorProductsApi.uploadImage(file, setProgress);
        if (next.some((m) => m.contentHash && m.contentHash === processed.contentHash)) {
          setError(`"${file.name}" is a duplicate of an image already added — skipped.`);
          continue;
        }
        next.push({
          url: processed.url, type: 'image', alt: '', isPrimary: next.every((m) => !m.isPrimary),
          variants: processed.variants, contentHash: processed.contentHash,
          width: processed.width, height: processed.height, sizeBytes: processed.sizeBytes,
        });
      } catch (e) {
        setError((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || `Could not upload ${file.name}. Use a JPEG, PNG, WebP or AVIF image.`);
      }
    }
    setBusy(''); setProgress(0);
    onChange({ media: next });
  }

  async function uploadGeneric(files: FileList | null, kind: 'video' | 'document' | '360') {
    if (!files?.length) return;
    setError('');
    for (const file of Array.from(files)) {
      setBusy(`Uploading ${file.name}…`); setProgress(0);
      try {
        const up = await vendorProductsApi.uploadFile(file, kind, setProgress);
        if (kind === 'video') onChange({ media: [...media, { url: up.url, type: 'video', sizeBytes: up.sizeBytes }] });
        else if (kind === 'document') onChange({ documents: [...documents, { url: up.url, name: up.name || file.name, docType: 'manual' }] });
        else onChange({ images360: [...images360, { url: up.url, position: images360.length }] });
      } catch {
        setError(`Could not upload ${file.name}. Files must be 10 MB or smaller; for larger videos, add a video URL instead.`);
      }
    }
    setBusy(''); setProgress(0);
  }

  async function applyCrop() {
    const file = cropInput.current?.files?.[0];
    if (!file || cropFor === null) return;
    setBusy('Cropping…');
    try {
      const processed = await vendorProductsApi.cropImage(file, crop);
      onChange({ media: media.map((m, i) => (i === cropFor ? { ...m, url: processed.url, variants: processed.variants, contentHash: processed.contentHash, width: processed.width, height: processed.height } : m)) });
      setCropFor(null);
    } catch { setError('Crop failed. Try a different image.'); }
    setBusy('');
  }

  async function removeBg(index: number) {
    const item = media[index];
    if (!item) return;
    setBusy('Removing background…'); setError('');
    try {
      const blob = await fetch(item.url).then((r) => r.blob());
      const file = new File([blob], 'product.png', { type: blob.type || 'image/png' });
      const processed = await vendorProductsApi.removeBackground(file);
      onChange({ media: media.map((m, i) => (i === index ? { ...m, url: processed.url, variants: processed.variants } : m)) });
    } catch (e) {
      setError((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Background removal failed.');
    }
    setBusy('');
  }

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= media.length) return;
    const next = [...media];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange({ media: next });
  }

  const small = 'rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:border-[#c54300] hover:text-[#c54300] disabled:opacity-50';
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={small} disabled={!!busy} onClick={() => imageInput.current?.click()}>📷 Add images (camera/gallery)</button>
        <button type="button" className={small} disabled={!!busy} onClick={() => fileInput.current?.click()}>🎬 Upload video file</button>
        <button type="button" className={small} disabled={!!busy} onClick={() => docInput.current?.click()}>📄 Add PDF/manual/certificate</button>
        <button type="button" className={small} disabled={!!busy} onClick={() => spinInput.current?.click()}>🔄 Add 360° frames</button>
        <input ref={imageInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="hidden" onChange={(e) => { uploadImages(e.target.files); e.target.value = ''; }} />
        <input ref={fileInput} type="file" accept="video/*" className="hidden" onChange={(e) => { uploadGeneric(e.target.files, 'video'); e.target.value = ''; }} />
        <input ref={docInput} type="file" accept="application/pdf,.pdf,.doc,.docx" multiple className="hidden" onChange={(e) => { uploadGeneric(e.target.files, 'document'); e.target.value = ''; }} />
        <input ref={spinInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { uploadGeneric(e.target.files, '360'); e.target.value = ''; }} />
        <input ref={cropInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" />
      </div>
      <p className="text-[11px] text-slate-500">
        Images are verified, compressed and stored as responsive WebP{limits ? ` (max ${limits.maxImageMb} MB, up to ${limits.maxImages})` : ''}. Drag thumbnails to reorder; the first/★ image is the cover.
        {!bgRemovalConfigured && ' Background removal is not configured by the marketplace yet.'}
      </p>
      {busy && (
        <div aria-live="polite">
          <p className="text-xs font-semibold text-slate-600">{busy} {progress ? `${progress}%` : ''}</p>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-[#c54300] transition-all" style={{ width: `${progress}%` }} /></div>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{error}</p>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {media.map((m, i) => (
          <figure
            key={`${m.url}-${i}`}
            draggable
            onDragStart={() => setDragIndex(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => { if (dragIndex !== null) move(dragIndex, i); setDragIndex(null); }}
            className={`min-w-0 overflow-hidden rounded-xl border bg-white ${m.isPrimary ? 'border-[#c54300] ring-1 ring-[#c54300]' : 'border-slate-200'}`}
          >
            {m.type === 'video'
              ? <video src={m.url} className="aspect-square w-full object-cover" muted preload="metadata" />
              : <img src={m.variants?.medium || m.url} alt={m.alt || ''} loading="lazy" className="aspect-square w-full cursor-grab object-cover" />}
            <figcaption className="space-y-1.5 p-2">
              <p className="flex items-center justify-between text-[10px] font-black uppercase tracking-wide text-slate-500">
                <span>{m.type}{m.isPrimary ? ' · ★ Cover' : ''}</span><span>#{i + 1}</span>
              </p>
              {m.type === 'image' && (
                <input className="w-full min-w-0 rounded border border-slate-200 px-1.5 py-1 text-[11px]" placeholder="Alt text (describe the photo)"
                  value={m.alt ?? ''} onChange={(e) => onChange({ media: media.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)) })} />
              )}
              <div className="flex flex-wrap gap-1">
                <button type="button" className={small} onClick={() => move(i, i - 1)} aria-label="Move earlier">←</button>
                <button type="button" className={small} onClick={() => move(i, i + 1)} aria-label="Move later">→</button>
                {m.type === 'image' && !m.isPrimary && (
                  <button type="button" className={small} onClick={() => onChange({ media: media.map((x, j) => ({ ...x, isPrimary: j === i })) })}>★ Cover</button>
                )}
                {m.type === 'image' && <button type="button" className={small} onClick={() => setCropFor(i)}>Crop</button>}
                {m.type === 'image' && bgRemovalConfigured && <button type="button" className={small} disabled={!!busy} onClick={() => removeBg(i)}>Remove bg</button>}
                <button type="button" className={`${small} !text-red-700`} onClick={() => onChange({ media: media.filter((_, j) => j !== i) })}>Delete</button>
              </div>
              {m.width ? <p className="text-[10px] text-slate-400">{m.width}×{m.height}px{media[i].variants?.avif ? ' · WebP+AVIF' : ' · WebP'}</p> : null}
            </figcaption>
          </figure>
        ))}
        {!media.length && <p className="col-span-full rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-500">No media yet. Add at least one clear product photo — listings with 3+ photos sell better.</p>}
      </div>

      {cropFor !== null && (
        <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <legend className="px-1 text-xs font-bold">Crop image #{cropFor + 1} — re-upload the original and choose the region</legend>
          <button type="button" className={small} onClick={() => cropInput.current?.click()}>Choose original file</button>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(['x', 'y', 'width', 'height'] as const).map((k) => (
              <label key={k} className="text-[11px] font-semibold capitalize">{k}: {(crop[k] * 100).toFixed(0)}%
                <input type="range" min={k === 'width' || k === 'height' ? 0.1 : 0} max={1} step={0.05} value={crop[k]} className="w-full"
                  onChange={(e) => setCrop((c) => ({ ...c, [k]: Number(e.target.value) }))} />
              </label>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <button type="button" className={small} disabled={!!busy} onClick={applyCrop}>Apply crop</button>
            <button type="button" className={small} onClick={() => setCropFor(null)}>Cancel</button>
          </div>
        </fieldset>
      )}

      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold">Video URL (YouTube / Vimeo / MP4)
          <span className="mt-1 flex gap-1">
            <input className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-2 text-sm" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://…" />
            <button type="button" className={small} onClick={() => { if (/^https?:\/\//.test(videoUrl)) { onChange({ videoUrls: [...videoUrls, videoUrl] }); setVideoUrl(''); } }}>Add</button>
          </span>
        </label>
        <div className="text-xs">
          <p className="font-semibold">Documents & 360°</p>
          <ul className="mt-1 space-y-1">
            {documents.map((d, i) => (
              <li key={i} className="flex items-center gap-2">
                <a href={d.url} target="_blank" rel="noreferrer" className="min-w-0 truncate text-[#c54300] underline">{d.name}</a>
                <select className="rounded border border-slate-200 px-1 py-0.5 text-[11px]" value={d.docType ?? 'manual'}
                  onChange={(e) => onChange({ documents: documents.map((x, j) => (j === i ? { ...x, docType: e.target.value } : x)) })}>
                  <option value="manual">Manual</option><option value="spec">Specification</option><option value="warranty">Warranty</option><option value="guide">Certificate/Guide</option>
                </select>
                <button type="button" className={`${small} !text-red-700`} onClick={() => onChange({ documents: documents.filter((_, j) => j !== i) })}>✕</button>
              </li>
            ))}
            {videoUrls.map((u, i) => (
              <li key={`v${i}`} className="flex items-center gap-2">
                <span className="min-w-0 truncate">🎬 {u}</span>
                <button type="button" className={`${small} !text-red-700`} onClick={() => onChange({ videoUrls: videoUrls.filter((_, j) => j !== i) })}>✕</button>
              </li>
            ))}
            <li className="text-slate-500">{images360.length} × 360° frame(s){videos.length ? ` · ${videos.length} uploaded video(s)` : ''}{images.length ? ` · ${images.length} image(s)` : ''}</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
