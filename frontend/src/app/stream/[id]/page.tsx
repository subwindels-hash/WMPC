'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import Link from 'next/link';
import toast from 'react-hot-toast';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import LiveStreamPlayer from '@/components/live/LiveStreamPlayer';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { RootState } from '@/store';
import { setActiveStream } from '@/store/session3Slices';
import type { LiveStream } from '@/types/session3.types';
import api from '@/lib/api';

interface StreamSession {
  id: number;
  title?: string;
  scheduled_at?: string;
  started_at?: string;
  ended_at?: string;
  replay_url?: string | null;
  drm_enabled?: boolean;
  viewer_count?: number;
}

interface PlaybackSummary {
  total_events: number;
  watch_pct: number;
  last_position: number;
  is_completed: boolean;
}

export default function StreamProductPage() {
  const params = useParams();
  const id = String(params.id);
  const dispatch = useDispatch();
  const activeStream = useSelector((state: RootState) => state.live.active);
  const isAuthenticated = useIsAuthenticated();
  const [liveBroadcast, setLiveBroadcast] = useState<LiveStream | null>(null);
  const [sessions, setSessions] = useState<StreamSession[]>([]);
  const [summary, setSummary] = useState<PlaybackSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [tracking, setTracking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api
        .get(`/livestreams/${id}`)
        .then((res) => (res.data?.data as LiveStream | undefined) ?? null)
        .catch(() => null),
      api
        .get(`/stream-products/${id}/sessions`)
        .then((response) => (response.data?.data as StreamSession[] | undefined) ?? [])
        .catch(() => []),
    ])
      .then(([broadcast, prodSessions]) => {
        if (cancelled) return;
        setLiveBroadcast(broadcast);
        if (broadcast) dispatch(setActiveStream(broadcast));
        setSessions(prodSessions);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch, id]);

  useEffect(() => {
    if (!isAuthenticated || liveBroadcast) {
      setSummary(null);
      return;
    }
    api
      .get(`/stream-products/${id}/playback/summary`)
      .then((response) => setSummary(response.data?.data ?? null))
      .catch(() => setSummary(null));
  }, [id, isAuthenticated, liveBroadcast]);

  async function track(eventType: string) {
    setTracking(true);
    try {
      await api.post(`/stream-products/${id}/playback`, {
        eventType,
        positionSec: summary?.last_position ?? 0,
        durationSec: 3600,
      });
      toast.success(`Playback ${eventType} recorded`);
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Could not record playback');
    } finally {
      setTracking(false);
    }
  }

  // Homepage cards link to `/stream/${stream.id}` using `LiveStream` IDs — render the
  // live broadcast player directly when `/livestreams/:id` resolves to a broadcast.
  if (liveBroadcast && activeStream?.id === liveBroadcast.id) {
    return (
      <PublicFeaturePage
        path="/live"
        eyebrow="Live shopping"
        title={liveBroadcast.title}
        description={liveBroadcast.description || 'Watch live product demonstrations, chat with the seller, and shop directly from the broadcast.'}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/live"
              className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-900 ring-1 ring-slate-300 hover:bg-slate-50"
            >
              ← All Live Streams
            </Link>
            <Link
              href="/vendor/live"
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
            >
              🔴 Go Live
            </Link>
          </div>
        }
      >
        <LiveStreamPlayer />
      </PublicFeaturePage>
    );
  }

  const nextSession = sessions.find((session) => !session.ended_at);

  return (
    <PublicFeaturePage
      path="/live"
      eyebrow="Streaming"
      title="Streaming product"
      description="Watch live sessions and on-demand replays in high quality, with DRM protection and resume-where-you-left-off playback."
    >
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex aspect-video items-center justify-center border-b border-[#9CA3AF] wmpc-metallic-silver text-center text-[#1F2937]">
          <div className="px-6">
            <span className="text-4xl" aria-hidden="true">🎬</span>
            <h2 className="mt-3 text-lg font-extrabold">{nextSession?.title ?? 'Streaming player'}</h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-[#4B5563]">
              {nextSession?.scheduled_at
                ? `Next session ${new Date(nextSession.scheduled_at).toLocaleString()}`
                : 'This stream is not live right now. Replays are available below.'}
            </p>
            {nextSession?.replay_url ? (
              <a href={nextSession.replay_url} target="_blank" rel="noreferrer" className="mt-4 inline-block rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950">Watch replay</a>
            ) : isAuthenticated ? (
              <p className="mt-4 text-[11px] text-[#374151]">Playback tracking is on — your position is saved automatically.</p>
            ) : (
              <Link href={`/login?redirect=/stream/${id}`} className="mt-4 inline-block rounded-lg bg-primary-600 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">
                Sign in to watch
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900">Sessions & replays</h2>
          <span className="text-[11px] text-slate-500">{sessions.length} session{sessions.length === 1 ? '' : 's'}</span>
        </div>
        <div className="mt-3 space-y-2">
          {loading ? (
            <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
          ) : sessions.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No sessions have been scheduled yet. Follow this product to be notified.</p>
          ) : (
            sessions.map((session) => (
              <article key={session.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{session.title ?? `Session ${session.id}`}</h3>
                  <p className="text-[10px] text-slate-500">
                    {session.scheduled_at ? new Date(session.scheduled_at).toLocaleString() : 'On demand'}
                    {session.drm_enabled ? ' · DRM protected' : ''}
                    {typeof session.viewer_count === 'number' ? ` · ${session.viewer_count} viewers` : ''}
                  </p>
                </div>
                {session.replay_url ? (
                  <a href={session.replay_url} target="_blank" rel="noreferrer" className="rounded-lg bg-primary-700 px-3 py-1.5 text-[10px] font-bold text-white hover:bg-primary-700">Watch replay</a>
                ) : (
                  <span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-slate-500 ring-1 ring-slate-200">
                    {session.ended_at ? 'Ended' : 'Upcoming'}
                  </span>
                )}
              </article>
            ))
          )}
        </div>
      </section>

      {isAuthenticated && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-slate-900">Your playback</h2>
          {summary ? (
            <div className="mt-3 grid gap-3 text-xs text-slate-600 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3"><span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">Events</span>{summary.total_events}</div>
              <div className="rounded-xl bg-slate-50 p-3"><span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">Watched</span>{summary.watch_pct}%</div>
              <div className="rounded-xl bg-slate-50 p-3"><span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">Position</span>{summary.last_position}s</div>
              <div className="rounded-xl bg-slate-50 p-3"><span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">Status</span>{summary.is_completed ? 'Completed' : 'In progress'}</div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-600">Start watching to see your progress here.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {['start', 'pause', 'resume', 'seek', 'complete'].map((event) => (
              <button key={event} type="button" onClick={() => track(event)} disabled={tracking} className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-600 transition hover:border-primary-300 hover:text-primary-700 disabled:opacity-50">
                Record {event}
              </button>
            ))}
          </div>
        </section>
      )}
    </PublicFeaturePage>
  );
}
