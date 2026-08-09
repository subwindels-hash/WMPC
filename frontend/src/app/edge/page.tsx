'use client';
import EdgeOfflineManager from '@/components/edgeOffline/EdgeOfflineManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Edge Computing & Offline Platform — Step 189</h1>
      <p className="text-xs text-gray-500">Offline-first mobile apps, offline POS mode, edge sync, local caching, conflict resolution, background sync, remote-branch support, local AI inference where supported, bandwidth optimization, intelligent sync policies. Pure syncStrategy, conflictResolution, queueBackoff, bandwidthOptimization, cacheFreshness. Offline POS reuses omnichannel POS channel (Step 143) — no second POS core.</p>
      <EdgeOfflineManager />
    </div>
  );
}
