'use client';

import { useState, useCallback, useEffect } from 'react';
import { useSelector } from 'react-redux';
import dynamic from 'next/dynamic';
import type { RootState } from '@/store';
import type { RangeLabel } from './types';
import TrafficSourcesPanel from './TrafficSourcesPanel';
import VisitorReportsPanel from './VisitorReportsPanel';
import AnalyticsConfigPanel from './AnalyticsConfigPanel';
import WhosOnlinePanel from './WhosOnlinePanel';
import { fetchLiveMap, fetchOnline } from './visitorApi';
import { useVisitorRealtime } from './useVisitorRealtime';
import type { LiveMapData, OnlineSnapshot } from './types';

// The two heaviest panels — the chart dashboard (recharts) and the world map
// (d3-geo + topojson + the 110m world topology) — are split out of the shared
// workspace chunk and loaded only when their tab opens. Five of the six
// visitor routes never render both, so First Load JS drops the packages they
// do not show; each panel keeps a same-size placeholder so the tab switch
// cannot shift the layout while its chunk arrives.
const VisitorAnalyticsDashboard = dynamic(
  () => import('./VisitorAnalyticsDashboard'),
  { ssr: false, loading: () => <div aria-busy="true" className="h-72 w-full animate-pulse rounded-lg bg-gray-200" /> },
);
const WorldVisitorMap = dynamic(
  () => import('./WorldVisitorMap'),
  { ssr: false, loading: () => <div aria-busy="true" className="h-80 w-full animate-pulse rounded-lg bg-gray-200" /> },
);

// One shared workspace used by every Visitor Intelligence page. Each page
// passes its initial tab so the six nav items land on the same component
// with different entry points — one integration, six routes per dashboard.

export type VisitorView = 'analytics' | 'map' | 'online' | 'sources' | 'reports' | 'configuration';

interface VisitorIntelligenceWorkspaceProps {
  view: VisitorView;
}

const TABS: Array<{ id: VisitorView; label: string; configOnly?: boolean }> = [
  { id: 'analytics', label: 'Analytics' },
  { id: 'map', label: 'Live Map' },
  { id: 'online', label: "Who's Online" },
  { id: 'sources', label: 'Traffic Sources' },
  { id: 'reports', label: 'Reports' },
  { id: 'configuration', label: 'Configuration', configOnly: true },
];

function defaultRange(): { range: RangeLabel; from: string; to: string } {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const weekAgo = new Date(now.getTime() - 6 * 86_400_000).toISOString().slice(0, 10);
  return { range: 'last_7', from: weekAgo, to };
}

export default function VisitorIntelligenceWorkspace({ view }: VisitorIntelligenceWorkspaceProps) {
  // Configuration is a Super Admin surface end-to-end: the tab is hidden for
  // everyone else and the API enforces the same rule server-side.
  const roleName = useSelector((state: RootState) => state.auth.user?.roleName);
  const canConfigure = roleName === 'SUPER_ADMIN';
  const [active, setActive] = useState<VisitorView>(
    view === 'configuration' && !canConfigure ? 'analytics' : view,
  );
  const [{ range, from, to }, setRangeState] = useState(defaultRange());
  const onRangeChange = useCallback((next: { range: RangeLabel; from?: string; to?: string }) => {
    setRangeState((prev) => ({ range: next.range, from: next.from ?? prev.from, to: next.to ?? prev.to }));
  }, []);

  // Live transports attach only on the surfaces that show live data.
  const liveEnabled = (active === 'map' || active === 'online') as boolean;
  const { realtime, mode, lastUpdatedAt, reconnect } = useVisitorRealtime(liveEnabled);

  const [onlineSnapshot, setOnlineSnapshot] = useState<OnlineSnapshot | null>(null);
  const [mapData, setMapData] = useState<LiveMapData | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  const loadMap = useCallback(async () => {
    try {
      setMapData(await fetchLiveMap());
      setLiveError(null);
    } catch {
      setLiveError('Live map data could not be loaded.');
    }
  }, []);

  const loadOnline = useCallback(async () => {
    try {
      setOnlineSnapshot(await fetchOnline());
      setLiveError(null);
    } catch {
      setLiveError("Who's Online data could not be loaded.");
    }
  }, []);

  useEffect(() => {
    if (active === 'map') void loadMap();
    if (active === 'online') void loadOnline();
  }, [active, loadMap, loadOnline]);

  const modeLabel =
    mode === 'stream' ? 'live stream' : mode === 'poll' ? 'polling' : mode === 'connecting' ? 'connecting…' : 'idle';

  // Merge initial HTTP snapshots with realtime pushes: realtime wins.
  const sessions = realtime?.sessions?.length ? realtime.sessions : (onlineSnapshot?.sessions ?? []);
  const counts = realtime?.counts ?? onlineSnapshot?.counts ?? null;
  const onlineEnabled = realtime?.onlineEnabled ?? onlineSnapshot?.enabled ?? true;

  const countries =
    realtime && realtime.countries.length > 0
      ? realtime.countries.map((entry) => {
          const base = mapData?.countries.find((country) => country.iso2 === entry.iso2);
          return {
            iso2: entry.iso2,
            name: base?.name ?? null,
            active: entry.active,
            todaySessions: entry.todaySessions,
            todayVisitors: base?.todayVisitors ?? 0,
            newVisitors: base?.newVisitors ?? 0,
            returningVisitors: base?.returningVisitors ?? 0,
            registered: base?.registered ?? 0,
            guests: base?.guests ?? 0,
          };
        })
      : (mapData?.countries ?? []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1 border-b border-neutral-200 pb-2" role="tablist" aria-label="Visitor intelligence views">
        {TABS.filter((tab) => !tab.configOnly || canConfigure).map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={active === tab.id}
            onClick={() => setActive(tab.id)}
            className={`rounded-t px-3 py-2 text-sm font-medium ${
              active === tab.id
                ? 'border-b-2 border-blue-600 text-blue-700'
                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {liveError && active !== 'analytics' && (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{liveError}</p>
      )}

      {active === 'analytics' && (
        <VisitorAnalyticsDashboard range={range} from={from} to={to} onRangeChange={onRangeChange} />
      )}

      {active === 'map' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Live Visitor Map</h2>
              <p className="text-sm text-gray-500">
                Approximate country-level locations · updated {lastUpdatedAt ? lastUpdatedAt.toLocaleTimeString() : '—'} ({modeLabel})
              </p>
            </div>
            <button onClick={() => { void loadMap(); reconnect(); }} className="rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
              ↻ Refresh
            </button>
          </div>
          <div className="rounded-lg border border-neutral-200 bg-white p-4">
            <WorldVisitorMap countries={countries} todayVisitors={mapData?.totals.todayVisitors ?? realtime?.todayVisitors ?? 0} />
          </div>
        </section>
      )}

      {active === 'online' && (
        <section className="space-y-4">
          <button
            onClick={() => { void loadOnline(); reconnect(); }}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            ↻ Refresh
          </button>
          <WhosOnlinePanel
            sessions={sessions}
            counts={counts}
            enabled={onlineEnabled}
            adminSessionsVisible={onlineSnapshot?.adminSessionsVisible ?? false}
            lastUpdatedAt={lastUpdatedAt}
            modeLabel={modeLabel}
          />
        </section>
      )}

      {active === 'sources' && (
        <TrafficSourcesPanel range={range} from={from} to={to} onRangeChange={onRangeChange} />
      )}

      {active === 'reports' && (
        <VisitorReportsPanel range={range} from={from} to={to} onRangeChange={onRangeChange} />
      )}

      {active === 'configuration' && canConfigure && <AnalyticsConfigPanel />}
    </div>
  );
}
