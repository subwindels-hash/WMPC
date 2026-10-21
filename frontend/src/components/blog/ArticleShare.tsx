'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';

/**
 * Social sharing controls for an article.
 *
 * Uses the platform share sheet where the browser provides one, and explicit
 * network links otherwise. No third-party script, tracker or SDK is loaded.
 */
export default function ArticleShare({
  title,
  path,
  description,
}: {
  title: string;
  path: string;
  description?: string;
}) {
  const [url, setUrl] = useState(path);

  useEffect(() => {
    if (typeof window !== 'undefined') setUrl(`${window.location.origin}${path}`);
  }, [path]);

  const copy = useCallback(async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied');
        return;
      }
      throw new Error('clipboard unavailable');
    } catch {
      toast.error('Could not copy the link — copy it from the address bar');
    }
  }, [url]);

  const share = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, text: description, url });
        return;
      } catch {
        return; // user dismissed the sheet
      }
    }
    void copy();
  }, [copy, description, title, url]);

  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);
  const links = [
    { label: 'WhatsApp', href: `https://wa.me/?text=${encodedTitle}%20${encodedUrl}`, icon: '💬' },
    { label: 'X', href: `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`, icon: '𝕏' },
    { label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`, icon: 'f' },
    { label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`, icon: 'in' },
    { label: 'Email', href: `mailto:?subject=${encodedTitle}&body=${encodedUrl}`, icon: '✉' },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Share this article">
      <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Share</span>
      <button
        type="button"
        onClick={() => void share()}
        className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
      >
        Share
      </button>
      <button
        type="button"
        onClick={() => void copy()}
        className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
      >
        Copy link
      </button>
      {links.map((link) => (
        <a
          key={link.label}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Share on ${link.label}`}
          title={`Share on ${link.label}`}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
        >
          <span aria-hidden="true">{link.icon}</span>
        </a>
      ))}
    </div>
  );
}
