'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import { useEscapeToClose } from '@/hooks/useEscapeToClose';
import toast from 'react-hot-toast';

// Media library picker (spec §38). Opened from any image/video prop in the
// inspector: browse the store's library, filter by folder, upload a new file
// with alt text, and insert the URL back into the node.

export interface MediaAsset {
  id: number; url: string; filename: string; mimeType: string; sizeBytes: number;
  alt: string | null; folder: string; createdAt: string;
}

export default function MediaPicker({ open, onClose, onSelect }: {
  open: boolean;
  onClose: () => void;
  onSelect: (asset: MediaAsset) => void;
}) {
  // Backdrop click is pointer-only; Escape is what a keyboard user gets,
  // and is what makes role="presentation" on the backdrop honest.
  useEscapeToClose(open, onClose);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [folders, setFolders] = useState<Array<{ folder: string; count: number }>>([]);
  const [folder, setFolder] = useState('');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (folder) params.set('folder', folder);
    if (search.trim()) params.set('search', search.trim());
    const [a, f] = await Promise.all([
      api.get(`/builder/media?${params.toString()}`).catch(() => null),
      api.get('/builder/media/folders').catch(() => null),
    ]);
    if (a?.data?.data) setAssets(a.data.data);
    if (f?.data?.data) setFolders(f.data.data);
  }, [folder, search]);

  useEffect(() => { if (open) load(); }, [open, load]);

  async function upload(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('folder', folder || 'uncategorised');
      // Alt text defaults to the filename so no image is ever inserted
      // completely unlabelled (publishing blocks on missing alt text).
      form.append('alt', file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 120));
      const res = await api.post('/builder/media', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Uploaded');
      load();
      if (res.data?.data) onSelect(res.data.data);
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message || 'Upload failed');
    } finally { setUploading(false); }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div
        className="flex h-[80vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="media-picker-title"
      >
        <div className="flex items-center justify-between border-b border-gray-200 p-3">
          <h2 id="media-picker-title" className="text-base font-semibold text-gray-900">Media library</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded px-2 text-gray-400 hover:bg-gray-100">✕</button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 p-3">
          <select className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm" value={folder} onChange={(event) => setFolder(event.target.value)}>
            <option value="">All folders</option>
            {folders.map((entry) => <option key={entry.folder} value={entry.folder}>{entry.folder} ({entry.count})</option>)}
          </select>
          <input
            className="flex-1 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
            placeholder="Search filenames…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <input
            ref={fileInput}
            type="file"
            className="hidden"
            accept="image/*,video/mp4,video/webm,application/pdf"
            onChange={(event) => { const file = event.target.files?.[0]; if (file) upload(file); }}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={uploading}
            className="rounded-lg bg-primary-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            {uploading ? 'Uploading…' : 'Upload'}
          </button>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-3 overflow-y-auto p-3 sm:grid-cols-4">
          {assets.map((asset) => (
            <button
              key={asset.id}
              type="button"
              onClick={() => { onSelect(asset); onClose(); }}
              className="group overflow-hidden rounded-lg border border-gray-200 text-left hover:border-primary-400"
            >
              <div className="flex h-24 items-center justify-center bg-gray-50">
                {asset.mimeType.startsWith('image/')
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={asset.url} alt={asset.alt ?? asset.filename} className="h-24 w-full object-cover" />
                  : <span className="text-2xl">{asset.mimeType.startsWith('video/') ? '🎬' : '📄'}</span>}
              </div>
              <p className="truncate px-2 py-1 text-xs text-gray-700">{asset.filename}</p>
            </button>
          ))}
          {assets.length === 0 && (
            <p className="col-span-full py-10 text-center text-sm text-gray-500">
              Nothing here yet — upload an image to get started.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
