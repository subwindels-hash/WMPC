'use client';

import { useCallback, useState } from 'react';

// Customer Marketplace Experience §34 — Share WMPC.
// Uses the platform-native share sheet where the browser supports it and
// falls back to copy-to-clipboard. URLs are derived from the live origin,
// never hard-coded app-store links that go stale.

export interface ShareWmpcProps {
  /** Path or absolute URL to share. Defaults to the current page. */
  url?: string;
  title?: string;
  text?: string;
  className?: string;
  label?: string;
}

function absoluteUrl(url?: string): string {
  if (typeof window === 'undefined') return url ?? '';
  if (!url) return window.location.href;
  if (/^https?:\/\//i.test(url)) return url;
  return new URL(url, window.location.origin).toString();
}

export default function ShareWmpc({
  url,
  title = 'Windels Marketplace Community',
  text = 'Shop from trusted vendors on WMPC.',
  className = '',
  label = 'Share',
}: ShareWmpcProps) {
  const [status, setStatus] = useState<'idle' | 'shared' | 'copied' | 'error'>('idle');

  const share = useCallback(async () => {
    const target = absoluteUrl(url);
    try {
      const navigatorWithShare = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
      if (typeof navigatorWithShare.share === 'function') {
        await navigatorWithShare.share({ title, text, url: target });
        setStatus('shared');
        return;
      }
      await navigator.clipboard.writeText(target);
      setStatus('copied');
    } catch (e) {
      // A user dismissing the native share sheet rejects the promise — that
      // is a cancel, not a failure, so do not shout about it.
      if ((e as Error)?.name === 'AbortError') {
        setStatus('idle');
        return;
      }
      setStatus('error');
    }
  }, [url, title, text]);

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={() => void share()}
        className="rounded-lg border px-4 py-2 text-sm font-medium"
        data-testid="share-wmpc"
      >
        {label}
      </button>
      {status === 'copied' && <span className="text-xs text-green-700">Link copied</span>}
      {status === 'shared' && <span className="text-xs text-green-700">Shared</span>}
      {status === 'error' && <span className="text-xs text-red-700">Could not share</span>}
    </span>
  );
}
