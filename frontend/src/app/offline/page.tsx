// Session 5 — PWA offline fallback page (Step 48).
// Server component (no 'use client') so the service worker can cache it.

export const metadata = {
  title: 'Offline',
  robots: { index: false },
};

export default function OfflinePage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md text-center">
        <div className="text-6xl mb-4">📡</div>
        <h1 className="text-2xl font-bold text-gray-900">You&apos;re offline</h1>
        <p className="mt-2 text-gray-500">
          The WINDELS MarketPlace can&apos;t reach the network right now. Cached pages will still
          load; reconnect to browse, buy, and message.
        </p>
        <a
          href="/store"
          className="mt-6 inline-flex items-center rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-primary-700"
        >
          Try again
        </a>
      </div>
    </main>
  );
}
