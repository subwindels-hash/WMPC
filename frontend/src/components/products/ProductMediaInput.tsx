'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '@/lib/api';

// ============================================================
// Vendor-side product media while posting: add photos and videos from the
// device (uploaded) or by pasting a link. The first image is the cover.
// Buyers see every image and video on the product page before they buy.
// ============================================================

export interface ProductMediaDraft {
  images: string[];
  videos: string[];
}

export const MAX_PRODUCT_IMAGES = 20;
export const MAX_PRODUCT_VIDEOS = 5;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

interface Props {
  value: ProductMediaDraft;
  onChange: (next: ProductMediaDraft) => void;
  disabled?: boolean;
}

const inputCls =
  'w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500';

export default function ProductMediaInput({ value, onChange, disabled }: Props) {
  const [uploading, setUploading] = useState(false);
  const [link, setLink] = useState('');
  const [linkKind, setLinkKind] = useState<'image' | 'video'>('image');

  const imageSlotsLeft = MAX_PRODUCT_IMAGES - value.images.length;
  const videoSlotsLeft = MAX_PRODUCT_VIDEOS - value.videos.length;

  /** Adds a URL to the right list if the limit allows. Returns false when refused. */
  const addUrl = (url: string, kind: 'image' | 'video'): boolean => {
    if (kind === 'video') {
      if (videoSlotsLeft <= 0) {
        toast.error(`You can add up to ${MAX_PRODUCT_VIDEOS} videos`);
        return false;
      }
      onChange({ ...value, videos: [...value.videos, url] });
      return true;
    }
    if (imageSlotsLeft <= 0) {
      toast.error(`You can add up to ${MAX_PRODUCT_IMAGES} images`);
      return false;
    }
    onChange({ ...value, images: [...value.images, url] });
    return true;
  };

  const uploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    // Collect every successful upload, then save once: one state update per batch.
    const images = [...value.images];
    const videos = [...value.videos];
    for (const file of Array.from(files)) {
      if (!/^(image|video)\//.test(file.type)) {
        toast.error(`${file.name} is not an image or video`);
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error(`${file.name} is over 10 MB`);
        continue;
      }
      try {
        const form = new FormData();
        form.append('file', file);
        const res = await api.post('/products/media-upload', form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        const { url, kind } = res.data?.data ?? {};
        if (typeof url !== 'string') throw new Error('no url');
        if (kind === 'video') {
          if (videos.length >= MAX_PRODUCT_VIDEOS) {
            toast.error(`You can add up to ${MAX_PRODUCT_VIDEOS} videos`);
            continue;
          }
          videos.push(url);
        } else {
          if (images.length >= MAX_PRODUCT_IMAGES) {
            toast.error(`You can add up to ${MAX_PRODUCT_IMAGES} photos`);
            continue;
          }
          images.push(url);
        }
      } catch (err) {
        const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
        toast.error(message || `${file.name} could not be uploaded`);
      }
    }
    onChange({ images, videos });
    setUploading(false);
  };

  const addLink = () => {
    const url = link.trim();
    if (!isHttpUrl(url)) {
      toast.error('Enter a full http or https link');
      return;
    }
    if (addUrl(url, linkKind)) setLink('');
  };

  const remove = (kind: 'images' | 'videos', index: number) =>
    onChange({ ...value, [kind]: value[kind].filter((_, i) => i !== index) });

  return (
    <div className="border-t pt-4" data-testid="product-media-input">
      <div className="mb-1 text-xs font-bold uppercase tracking-wide text-gray-400">Photos and videos</div>
      <p className="mb-3 text-xs text-gray-500">
        Buyers see these before they buy. The first photo is the cover. Up to {MAX_PRODUCT_IMAGES} photos and{' '}
        {MAX_PRODUCT_VIDEOS} videos; files up to 10 MB each.
      </p>

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label htmlFor="product-media-files" className="mb-1 block text-xs font-semibold text-gray-600">
            Upload photos or videos
          </label>
          <input
            id="product-media-files"
            type="file"
            multiple
            accept="image/*,video/*"
            disabled={disabled || uploading || (imageSlotsLeft <= 0 && videoSlotsLeft <= 0)}
            onChange={(e) => {
              void uploadFiles(e.target.files);
              e.target.value = '';
            }}
            className="block w-full text-xs text-gray-700 file:mr-3 file:rounded-md file:border-0 file:bg-orange-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-orange-700"
          />
          {uploading && <p role="status" className="mt-1 text-xs text-gray-500">Uploading…</p>}
        </div>

        <div>
          <label htmlFor="product-media-link" className="mb-1 block text-xs font-semibold text-gray-600">
            Or paste a link
          </label>
          <div className="flex gap-2">
            <input
              id="product-media-link"
              className={inputCls}
              placeholder="https://…"
              value={link}
              disabled={disabled || uploading}
              onChange={(e) => setLink(e.target.value)}
            />
            <select
              aria-label="Link type"
              className="rounded-md border border-gray-300 bg-white px-2 text-sm"
              value={linkKind}
              disabled={disabled || uploading}
              onChange={(e) => setLinkKind(e.target.value as 'image' | 'video')}
            >
              <option value="image">Photo</option>
              <option value="video">Video</option>
            </select>
            <button
              type="button"
              onClick={addLink}
              disabled={disabled || uploading || !link.trim()}
              className="rounded-md bg-gray-800 px-3 text-xs font-semibold text-white disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </div>
      </div>

      {(value.images.length > 0 || value.videos.length > 0) && (
        <ul className="mt-4 flex flex-wrap gap-3" aria-label="Product photos and videos">
          {value.images.map((src, i) => (
            <li key={`img-${src}-${i}`} className="relative h-24 w-24 overflow-hidden rounded-lg border border-gray-200 bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`Preview ${i + 1}`} className="h-full w-full object-contain" />
              {i === 0 && <span className="absolute left-1 top-1 rounded bg-orange-600 px-1 text-[10px] font-bold text-white">Cover</span>}
              <button
                type="button"
                onClick={() => remove('images', i)}
                disabled={disabled}
                aria-label={`Remove photo ${i + 1}`}
                className="absolute right-1 top-1 rounded bg-white/90 px-1 text-xs font-bold text-red-700"
              >
                ✕
              </button>
            </li>
          ))}
          {value.videos.map((src, i) => (
            <li key={`vid-${src}-${i}`} className="relative flex h-24 w-24 flex-col items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-slate-900 text-white">
              <span className="text-lg" aria-hidden="true">▶</span>
              <span className="text-[11px] font-semibold">Video {i + 1}</span>
              <button
                type="button"
                onClick={() => remove('videos', i)}
                disabled={disabled}
                aria-label={`Remove video ${i + 1}`}
                className="absolute right-1 top-1 rounded bg-white/90 px-1 text-xs font-bold text-red-700"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
