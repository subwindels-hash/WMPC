'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import BuilderHomepage from '@/components/homepage-builder/BuilderHomepage';
import type { PublishedLayout } from '@/components/homepage-builder/types';
import api from '@/lib/api';

const PREVIEW_MESSAGE = 'wmpc:homepage-preview';

/** The draft, rendered exactly as the public page would render it. */
function Preview() {
  const [layout, setLayout] = useState<PublishedLayout | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const framed = window.parent !== window;
    const receive = (event: MessageEvent) => {
      // Only the editor on this origin may drive the preview.
      if (event.origin !== window.location.origin || event.data?.type !== PREVIEW_MESSAGE) return;
      setLayout(event.data.layout);
    };
    window.addEventListener('message', receive);
    if (framed) window.parent.postMessage({ type: `${PREVIEW_MESSAGE}:ready` }, window.location.origin);
    else {
      api.get('/admin/homepage-builder')
        .then((res) => api.post('/admin/homepage-builder/preview', { layout: res.data.data.draft }))
        .then((res) => {
          const { layout: draft, data } = res.data.data;
          const now = Date.now();
          setLayout({ header: draft.header, footer: draft.footer, theme: draft.theme, data, sections: draft.sections.filter((s: any) => (!s.startsAt || Date.parse(s.startsAt) <= now) && (!s.endsAt || Date.parse(s.endsAt) > now)) });
        })
        .catch(() => setError('The draft could not be loaded.'));
    }
    return () => window.removeEventListener('message', receive);
  }, []);

  if (error) return <p role="alert" className="p-6 text-sm text-red-700">{error}</p>;
  if (!layout) return <p role="status" className="p-6 text-sm text-slate-500">Loading preview…</p>;
  return <BuilderHomepage layout={layout} preview />;
}

export default function HomepagePreviewPage() {
  return <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}><Preview /></ProtectedRoute>;
}
