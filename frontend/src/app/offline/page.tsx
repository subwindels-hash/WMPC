import Link from 'next/link';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/offline', {
  title: 'Offline',
  robots: { index: false },
});

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.04] p-8 text-center shadow-2xl">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-600/20 text-2xl" aria-hidden="true">📡</span>
        <h1 className="mt-4 text-2xl font-black">You&apos;re offline</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          WMPC can&apos;t reach the network right now. Pages you have already visited still work, and your cart is saved
          on this device. Reconnect to browse, buy and message.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Link href="/store" className="rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-700">Retry the store</Link>
          <Link href="/help" className="rounded-lg bg-white/10 px-5 py-2.5 text-sm font-bold text-white ring-1 ring-white/15 hover:bg-white/20">Read offline help</Link>
        </div>
      </div>
    </main>
  );
}
