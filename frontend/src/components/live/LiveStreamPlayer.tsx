'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { formatNaira } from '@/lib/constants';
import { fetchStreams, setActiveStream } from '@/store/session3Slices';
import StreamChatPanel from '@/components/live/StreamChatPanel';
import ApplauseButton from '@/components/applause/ApplauseButton';
import api from '@/lib/api';
import { getViewerSocket } from '@/lib/socket';
import Link from 'next/link';

export default function LiveStreamPlayer() {
  const dispatch = useDispatch();
  const { active: stream } = useSelector((state: RootState) => state.live);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [liveMediaStream, setLiveMediaStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const isLive = stream?.status === 'LIVE';
  const playbackUrl = stream
    ? stream.status === 'ENDED'
      ? stream.recording_url || stream.stream_url || null
      : stream.stream_url || null
    : null;

  const attemptAutoPlay = useCallback(async (el: HTMLVideoElement) => {
    try {
      await el.play();
      setMuted(el.muted);
    } catch {
      el.muted = true;
      setMuted(true);
      await el.play().catch(() => undefined);
    }
  }, []);

  // Connect to live WebRTC broadcast if the stream host is broadcasting live camera/screen
  // AND listen for real-time viewer count + status transitions in the stream room.
  useEffect(() => {
    if (!stream?.id) return;
    const streamId = stream.id;
    const socket = getViewerSocket();
    if (!socket) return;

    let pc: RTCPeerConnection | null = null;
    let currentBroadcaster: string | null = null;

    const cleanupPeer = () => {
      if (pc) {
        pc.close();
        pc = null;
      }
      currentBroadcaster = null;
      setLiveMediaStream(null);
    };

    const requestWatch = () => {
      socket.emit('stream:viewer:watch', streamId);
    };

    const onOffer = async (payload: {
      streamId: number;
      broadcasterSocketId: string;
      description: RTCSessionDescriptionInit;
    }) => {
      if (payload?.streamId !== streamId || typeof RTCPeerConnection === 'undefined') return;
      cleanupPeer();
      currentBroadcaster = payload.broadcasterSocketId;
      const peer = new RTCPeerConnection();
      pc = peer;

      peer.ontrack = (event) => {
        const remote = event.streams?.[0] ?? new MediaStream([event.track]);
        setLiveMediaStream(remote);
        setMediaError(null);
      };

      peer.onicecandidate = (event) => {
        if (event.candidate && currentBroadcaster) {
          socket.emit('stream:webrtc:ice', {
            streamId,
            targetSocketId: currentBroadcaster,
            candidate: event.candidate,
          });
        }
      };

      peer.onconnectionstatechange = () => {
        if (peer.connectionState === 'disconnected' || peer.connectionState === 'failed' || peer.connectionState === 'closed') {
          if (pc === peer) cleanupPeer();
        }
      };

      try {
        await peer.setRemoteDescription(new RTCSessionDescription(payload.description));
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        socket.emit('stream:webrtc:answer', {
          streamId,
          broadcasterSocketId: payload.broadcasterSocketId,
          description: answer,
        });
      } catch {
        cleanupPeer();
      }
    };

    const onIce = (payload: { streamId: number; fromSocketId: string; candidate: RTCIceCandidateInit }) => {
      if (payload?.streamId !== streamId || !pc || payload.fromSocketId !== currentBroadcaster) return;
      pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => undefined);
    };

    const onLiveFeed = (payload: { streamId: number; live: boolean }) => {
      if (payload?.streamId !== streamId) return;
      if (payload.live) requestWatch();
      else cleanupPeer();
    };

    const onViewers = (payload: { streamId: number; viewerCount: number }) => {
      if (payload?.streamId !== streamId || !stream) return;
      dispatch(setActiveStream({ ...stream, viewer_count: payload.viewerCount }));
    };

    const onStatus = (payload: { streamId: number; status: 'LIVE' | 'ENDED' }) => {
      if (payload?.streamId !== streamId) return;
      api
        .get(`/livestreams/${streamId}`)
        .then((res) => {
          if (res.data?.data) dispatch(setActiveStream(res.data.data));
          dispatch(fetchStreams() as never);
        })
        .catch(() => undefined);
    };

    socket.on('connect', requestWatch);
    socket.on('stream:webrtc:offer', onOffer);
    socket.on('stream:webrtc:ice', onIce);
    socket.on('stream:live-feed', onLiveFeed);
    socket.on('stream:viewers', onViewers);
    socket.on('stream:status', onStatus);

    requestWatch();

    return () => {
      socket.off('connect', requestWatch);
      socket.off('stream:webrtc:offer', onOffer);
      socket.off('stream:webrtc:ice', onIce);
      socket.off('stream:live-feed', onLiveFeed);
      socket.off('stream:viewers', onViewers);
      socket.off('stream:status', onStatus);
      socket.emit('stream:leave', streamId);
      cleanupPeer();
    };
  }, [dispatch, stream?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bind either live WebRTC MediaStream OR HLS (.m3u8 via Safari native / hls.js) OR MP4/WebM source
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    setMediaError(null);

    let destroyed = false;
    let hlsCleanup: (() => void) | null = null;

    if (liveMediaStream) {
      el.removeAttribute('src');
      el.srcObject = liveMediaStream;
      void attemptAutoPlay(el);
      return () => {
        if (el.srcObject === liveMediaStream) el.srcObject = null;
      };
    }

    el.srcObject = null;
    if (!playbackUrl) return;

    const isHls = /\.m3u8(\?|$)/i.test(playbackUrl);
    if (isHls && !el.canPlayType('application/vnd.apple.mpegurl')) {
      void import('hls.js')
        .then(({ default: Hls }) => {
          if (destroyed || !videoRef.current) return;
          if (Hls.isSupported()) {
            const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
            hlsCleanup = () => hls.destroy();
            hls.loadSource(playbackUrl);
            hls.attachMedia(videoRef.current);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              if (!destroyed && videoRef.current && isLive) {
                void attemptAutoPlay(videoRef.current);
              }
            });
            hls.on(Hls.Events.ERROR, (_ev, data) => {
              if (data.fatal && !destroyed) {
                setMediaError('Live video stream could not be reached. Check network or stream source.');
              }
            });
          } else {
            videoRef.current.src = playbackUrl;
            videoRef.current.load();
          }
        })
        .catch(() => {
          if (!destroyed && videoRef.current) {
            videoRef.current.src = playbackUrl;
            videoRef.current.load();
          }
        });
    } else {
      el.src = playbackUrl;
      el.load();
      if (isLive) void attemptAutoPlay(el);
    }

    return () => {
      destroyed = true;
      hlsCleanup?.();
    };
  }, [attemptAutoPlay, isLive, liveMediaStream, playbackUrl, stream?.id]);

  // Deep Batch 2 (Session 5) — dynamic viewer count: count THIS join once
  // (per browser session), then refresh the stream (count/status) every 30s.
  useEffect(() => {
    if (!stream?.id) return;
    const record = () =>
      api
        .post(`/livestreams/${stream.id}/view`)
        .then((res) => {
          const freshCount = res.data?.data?.viewer_count;
          if (typeof freshCount === 'number') {
            dispatch(setActiveStream({ ...stream, viewer_count: freshCount }));
          }
        })
        .catch(() => undefined);

    try {
      const flag = `wmpc:streamViewed:${stream.id}`;
      if (!sessionStorage.getItem(flag)) {
        sessionStorage.setItem(flag, '1');
        void record();
      }
    } catch {
      void record();
    }
  }, [stream?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!stream?.id || stream.status !== 'LIVE') return;
    const poll = setInterval(() => {
      api
        .get(`/livestreams/${stream.id}`)
        .then((res) => {
          const fresh = res.data?.data;
          if (fresh) dispatch(setActiveStream(fresh));
        })
        .catch(() => undefined);
    }, 30_000);
    return () => clearInterval(poll);
  }, [dispatch, stream?.id, stream?.status]);

  if (!stream) return null;

  const hasVideoSource = Boolean(liveMediaStream || playbackUrl);

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
      <div className="relative bg-black aspect-video">
        {hasVideoSource ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption -- live streams carry no caption file. This is a genuine WCAG 1.2.4 (Captions, Live) level-AA gap, not a false positive: closing it needs a real-time captioning service on the ingest side. Recorded as a known gap in docs/ops/accessibility-runbook.md rather than silently suppressed.
          <video
            ref={videoRef}
            controls
            playsInline
            loop={Boolean(!liveMediaStream && isLive)}
            autoPlay={isLive}
            onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
            onError={() => {
              if (!liveMediaStream) {
                setMediaError('Video stream unavailable — waiting for host feed or check stream URL.');
              }
            }}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-6 text-center text-white">
            <span className="text-3xl" aria-hidden="true">📡</span>
            <p className="text-sm font-semibold">
              {isLive ? 'Live room open — waiting for host camera or video feed…' : 'Stream has not started yet'}
            </p>
            <p className="max-w-md text-xs text-slate-300">
              {isLive
                ? 'Stay here — video starts automatically as soon as the seller connects their camera, screen share, or stream URL.'
                : stream.scheduled_at
                  ? `Scheduled for ${new Date(stream.scheduled_at).toLocaleString()}`
                  : 'Check back soon for broadcast start.'}
            </p>
          </div>
        )}

        <div className="absolute top-3 left-3 flex items-center gap-2">
          {isLive ? (
            <span className="bg-rose-600 text-white text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow">
              <span className="w-2 h-2 bg-white rounded-full animate-pulse" /> LIVE
            </span>
          ) : stream.status === 'ENDED' ? (
            <span className="bg-slate-800/90 text-white text-xs font-bold px-2.5 py-1 rounded-full">
              REPLAY
            </span>
          ) : (
            <span className="bg-amber-500 text-slate-950 text-xs font-bold px-2.5 py-1 rounded-full">
              UPCOMING
            </span>
          )}
          {liveMediaStream && (
            <span className="bg-emerald-600/90 text-white text-[11px] font-semibold px-2.5 py-1 rounded-full">
              Direct Live Camera
            </span>
          )}
        </div>

        {hasVideoSource && muted && (
          <button
            type="button"
            onClick={() => {
              if (!videoRef.current) return;
              videoRef.current.muted = false;
              setMuted(false);
              void videoRef.current.play().catch(() => undefined);
            }}
            className="absolute top-3 right-3 rounded-full bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur hover:bg-black/90"
          >
            🔇 Tap for sound
          </button>
        )}

        {mediaError && (
          <div className="absolute inset-x-4 bottom-14 rounded-xl bg-black/80 px-4 py-2.5 text-xs text-amber-200 backdrop-blur flex items-center justify-between gap-3">
            <span>{mediaError}</span>
            <button
              type="button"
              onClick={() => {
                setMediaError(null);
                videoRef.current?.load();
                if (videoRef.current && isLive) void attemptAutoPlay(videoRef.current);
              }}
              className="shrink-0 rounded-lg bg-white/15 px-2.5 py-1 font-semibold text-white hover:bg-white/25"
            >
              Retry
            </button>
          </div>
        )}

        {/* Marketplace Applause — only while the stream is actually live. The
            control sits inside the player's own stacking context, inset above
            the transport controls, so it cannot cover product details, prices,
            checkout or page navigation. */}
        <ApplauseButton targetType="LIVE_STREAM" targetId={stream.id} hidden={!isLive} />
      </div>
      <div className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-gray-900">{stream.title}</h2>
            <p className="text-sm text-gray-500">
              {stream.vendor?.vendor_profile?.business_name || 'WMPC Vendor'} · {stream.viewer_count} watching
            </p>
          </div>
        </div>
        {stream.description && <p className="mt-2 text-gray-700 text-sm">{stream.description}</p>}

        {/* Live chat (Step 43) — public room linked to this stream */}
        {isLive && <StreamChatPanel streamId={stream.id} />}

        {/* Buy during live stream */}
        {(stream.products ?? []).length > 0 && (
          <div className="mt-4">
            <h3 className="font-semibold text-gray-900 mb-2">🛍️ Shop this stream</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {(stream.products ?? []).map((entry) => {
                const product = entry.product;
                if (!product) return null;
                const image = product.images?.images?.[0];
                return (
                  <Link key={entry.id} href={`/products/${product.id}`} className="border rounded-xl p-3 hover:shadow-md transition-shadow bg-gray-50">
                    <div className="h-20 bg-gray-200 rounded-lg mb-2 overflow-hidden">
                      {image && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image} alt={product.name} className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="text-xs font-medium line-clamp-2">{product.name}</div>
                    <div className="text-sm font-bold text-primary-700 mt-1">{formatNaira(Number(product.price))}</div>
                    <div className="text-[10px] text-primary-600">Buy now →</div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
