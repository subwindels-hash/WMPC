'use client';

import { Provider } from 'react-redux';
import { store } from '@/store';
import { Toaster } from 'react-hot-toast';
import { useEffect } from 'react';
import GlobalAiAgentChat from '@/components/aiAgent/GlobalAiAgentChat';
import AnnouncementBar from '@/components/layout/AnnouncementBar';
import { AnnouncementBarProvider } from '@/components/layout/announcementBarContext';

/**
 * Session 5 — client providers wrapper.
 * Keeps the Redux store + Toaster (which must be client components) out of the
 * root layout so the root layout can be a Server Component and export the
 * Next.js Metadata API (SEO, Step 46). Also registers the PWA service worker.
 */
export default function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration is best-effort; never block on it.
    });
  }, []);

  return (
    <Provider store={store}>
      <AnnouncementBarProvider>
        <AnnouncementBar />
        {children}
      </AnnouncementBarProvider>
      <GlobalAiAgentChat />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            borderRadius: '8px',
            padding: '12px 16px',
          },
        }}
      />
    </Provider>
  );
}
