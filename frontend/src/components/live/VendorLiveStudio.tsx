'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { RootState } from '@/store';
import api from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { formatDate, formatNaira } from '@/lib/constants';
import type { LiveStream } from '@/types/session3.types';
import type { Product } from '@/types/product.types';
import StreamChatPanel from '@/components/live/StreamChatPanel';

interface IngestInfo {
  provider: string;
  streamKey: string | null;
  ingestUrl: string | null;
  playbackUrl: string | null;
  isPlaceholder: boolean;
}

const STUDIO_VTT_DATA_URI = 'data:text/vtt;charset=utf-8,WEBVTT%0A%0A';

export default function VendorLiveStudio() {
  const user = useSelector((state: RootState) => state.auth.user);
  const titleId = useId();
  const descId = useId();
  const scheduleId = useId();
  const streamUrlId = useId();
  const fileUploadId = useId();

  const [myStreams, setMyStreams] = useState<LiveStream[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeBroadcast, setActiveBroadcast] = useState<LiveStream | null>(null);
  const [ingestInfo, setIngestInfo] = useState<IngestInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  // Create form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [isFeatured, setIsFeatured] = useState(true);
  const [isRecorded, setIsRecorded] = useState(true);

  // Local media capture + WebRTC live broadcast state
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [sourceKind, setSourceKind] = useState<'none' | 'camera' | 'screen'>('none');
  const [micMuted, setMicMuted] = useState(false);
  const [cameraPaused, setCameraPaused] = useState(false);
  const [webrtcActive, setWebrtcActive] = useState(false);
  const [connectedPeers, setConnectedPeers] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const loadVendorData = useCallback(async () => {
    try {
      const [streamsRes, productsRes] = await Promise.all([
        api.get('/livestreams/vendor/my'),
        user?.id ? api.get('/products', { params: { vendorId: user.id, limit: 30 } }) : Promise.resolve({ data: { data: [] } }),
      ]);
      const list: LiveStream[] = Array.isArray(streamsRes.data?.data) ? streamsRes.data.data : [];
      setMyStreams(list);
      const liveNow = list.find((s) => s.status === 'LIVE');
      setActiveBroadcast((prev) => {
        if (prev) {
          const updated = list.find((s) => s.id === prev.id);
          return updated ?? prev;
        }
        return liveNow ?? null;
      });
      const rawProducts = productsRes.data?.data;
      setProducts(Array.isArray(rawProducts) ? rawProducts : rawProducts?.items ?? []);
    } catch {
      toast.error('Could not load vendor live studio data');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadVendorData();
  }, [loadVendorData]);

  // Attach local MediaStream to studio preview monitor
  useEffect(() => {
    const el = previewVideoRef.current;
    if (!el) return;
    if (mediaStream) {
      el.removeAttribute('src');
      el.srcObject = mediaStream;
      void el.play().catch(() => undefined);
    } else {
      el.srcObject = null;
    }
  }, [mediaStream]);

  // Load owner RTMP ingest info whenever activeBroadcast changes
  useEffect(() => {
    if (!activeBroadcast?.id) {
      setIngestInfo(null);
      return;
    }
    api
      .get(`/livestreams/${activeBroadcast.id}/ingest`)
      .then((res) => setIngestInfo(res.data?.data ?? null))
      .catch(() => setIngestInfo(null));
  }, [activeBroadcast?.id]);

  // Live on-air elapsed timer
  useEffect(() => {
    if (!activeBroadcast || activeBroadcast.status !== 'LIVE') {
      setElapsedSec(0);
      return;
    }
    const base = activeBroadcast.started_at ? new Date(activeBroadcast.started_at).getTime() : Date.now();
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeBroadcast]);

  // Start MediaRecorder whenever live broadcast + local mediaStream + is_recorded are active
  useEffect(() => {
    if (!mediaStream || !activeBroadcast || activeBroadcast.status !== 'LIVE' || !activeBroadcast.is_recorded) {
      return;
    }
    if (typeof MediaRecorder === 'undefined') return;
    recordedChunksRef.current = [];
    const mimeCandidates = ['video/webm;codecs=vp8,opus', 'video/webm'];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
    try {
      const rec = mimeType ? new MediaRecorder(mediaStream, { mimeType }) : new MediaRecorder(mediaStream);
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      rec.start(2000);
      recorderRef.current = rec;
      return () => {
        if (rec.state !== 'inactive') rec.stop();
      };
    } catch {
      return undefined;
    }
  }, [activeBroadcast, mediaStream]);

  // WebRTC 1-to-N publisher via Socket.io whenever activeBroadcast is LIVE and mediaStream is active
  useEffect(() => {
    const streamId = activeBroadcast?.id;
    const isLive = activeBroadcast?.status === 'LIVE';
    const peersMap = peersRef.current;
    if (!streamId || !isLive || !mediaStream) {
      setWebrtcActive(false);
      setConnectedPeers(0);
      return;
    }
    const socket = getSocket();
    if (!socket || typeof RTCPeerConnection === 'undefined') return;

    const closeAllPeers = () => {
      for (const peer of peersMap.values()) peer.close();
      peersMap.clear();
      setConnectedPeers(0);
    };

    const announceBroadcaster = () => {
      socket.emit('stream:broadcaster:start', streamId, (res: { ok: boolean }) => {
        setWebrtcActive(Boolean(res?.ok));
      });
    };

    const onViewerJoined = async (payload: { streamId: number; viewerSocketId: string }) => {
      if (payload?.streamId !== streamId || !payload.viewerSocketId) return;
      const existing = peersMap.get(payload.viewerSocketId);
      if (existing) existing.close();

      const peer = new RTCPeerConnection();
      peersMap.set(payload.viewerSocketId, peer);
      setConnectedPeers(peersMap.size);

      for (const track of mediaStream.getTracks()) {
        peer.addTrack(track, mediaStream);
      }

      peer.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('stream:webrtc:ice', {
            streamId,
            targetSocketId: payload.viewerSocketId,
            candidate: event.candidate,
          });
        }
      };

      peer.onconnectionstatechange = () => {
        if (peer.connectionState === 'disconnected' || peer.connectionState === 'failed' || peer.connectionState === 'closed') {
          peersMap.delete(payload.viewerSocketId);
          setConnectedPeers(peersMap.size);
        }
      };

      try {
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        socket.emit('stream:webrtc:offer', {
          streamId,
          targetSocketId: payload.viewerSocketId,
          description: offer,
        });
      } catch {
        peer.close();
        peersMap.delete(payload.viewerSocketId);
        setConnectedPeers(peersMap.size);
      }
    };

    const onAnswer = (payload: { streamId: number; viewerSocketId: string; description: RTCSessionDescriptionInit }) => {
      if (payload?.streamId !== streamId) return;
      const peer = peersMap.get(payload.viewerSocketId);
      if (peer) {
        peer.setRemoteDescription(new RTCSessionDescription(payload.description)).catch(() => undefined);
      }
    };

    const onIce = (payload: { streamId: number; fromSocketId: string; candidate: RTCIceCandidateInit }) => {
      if (payload?.streamId !== streamId) return;
      const peer = peersMap.get(payload.fromSocketId);
      if (peer) {
        peer.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => undefined);
      }
    };

    const onViewers = (payload: { streamId: number; viewerCount: number }) => {
      if (payload?.streamId !== streamId) return;
      setActiveBroadcast((prev) => (prev && prev.id === streamId ? { ...prev, viewer_count: payload.viewerCount } : prev));
    };

    socket.on('connect', announceBroadcaster);
    socket.on('stream:viewer:joined', onViewerJoined);
    socket.on('stream:webrtc:answer', onAnswer);
    socket.on('stream:webrtc:ice', onIce);
    socket.on('stream:viewers', onViewers);

    announceBroadcaster();

    return () => {
      socket.off('connect', announceBroadcaster);
      socket.off('stream:viewer:joined', onViewerJoined);
      socket.off('stream:webrtc:answer', onAnswer);
      socket.off('stream:webrtc:ice', onIce);
      socket.off('stream:viewers', onViewers);
      socket.emit('stream:broadcaster:stop', streamId);
      closeAllPeers();
      setWebrtcActive(false);
    };
  }, [activeBroadcast?.id, activeBroadcast?.status, mediaStream]);

  // Clean up local media tracks on unmount
  useEffect(() => {
    return () => {
      mediaStream?.getTracks().forEach((t) => t.stop());
    };
  }, [mediaStream]);

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error('Camera access requires HTTPS or localhost in a modern browser');
      return;
    }
    try {
      mediaStream?.getTracks().forEach((t) => t.stop());
      const captured = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setMediaStream(captured);
      setSourceKind('camera');
      setMicMuted(false);
      setCameraPaused(false);
      toast.success('Camera & microphone connected');
    } catch {
      toast.error('Could not access camera/microphone — check browser permissions or upload a video stream file');
    }
  }

  async function startScreenShare() {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error('Screen sharing is not supported in this browser');
      return;
    }
    try {
      mediaStream?.getTracks().forEach((t) => t.stop());
      const captured = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      captured.getVideoTracks()[0]?.addEventListener('ended', () => {
        setMediaStream(null);
        setSourceKind('none');
      });
      setMediaStream(captured);
      setSourceKind('screen');
      setMicMuted(false);
      setCameraPaused(false);
      toast.success('Screen share connected');
    } catch {
      toast.error('Screen share cancelled');
    }
  }

  function stopLocalMedia() {
    mediaStream?.getTracks().forEach((t) => t.stop());
    setMediaStream(null);
    setSourceKind('none');
  }

  function toggleMic() {
    if (!mediaStream) return;
    const nextMuted = !micMuted;
    mediaStream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
  }

  function toggleVideoTrack() {
    if (!mediaStream) return;
    const nextPaused = !cameraPaused;
    mediaStream.getVideoTracks().forEach((t) => {
      t.enabled = !nextPaused;
    });
    setCameraPaused(nextPaused);
  }

  async function handleVideoFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingVideo(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await api.post('/products/media-upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const uploadedUrl = res.data?.data?.url as string | undefined;
      if (!uploadedUrl) throw new Error('No media URL returned');
      setStreamUrl(uploadedUrl);
      if (activeBroadcast?.status === 'LIVE') {
        const updated = await api.put(`/livestreams/${activeBroadcast.id}`, { streamUrl: uploadedUrl });
        if (updated.data?.data) setActiveBroadcast(updated.data.data);
        await loadVendorData();
      }
      toast.success('Video stream uploaded and attached');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Video upload failed (max 10 MB)');
    } finally {
      setUploadingVideo(false);
    }
  }

  async function handleCreateStream(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 2) {
      toast.error('Enter a stream title (at least 2 characters)');
      return;
    }
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim() || undefined,
        isFeatured,
        isRecorded,
        productIds: selectedProductIds,
      };
      if (scheduledAt) payload.scheduledAt = new Date(scheduledAt).toISOString();
      if (streamUrl.trim()) payload.streamUrl = streamUrl.trim();

      const res = await api.post('/livestreams', payload);
      const created = res.data?.data as LiveStream;
      setTitle('');
      setDescription('');
      setScheduledAt('');
      setActiveBroadcast(created);
      await loadVendorData();
      toast.success(created.status === 'LIVE' ? '🔴 You are LIVE now!' : '📅 Live session scheduled');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not create live session');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStartExisting(streamId: number) {
    setSubmitting(true);
    try {
      const res = await api.post(`/livestreams/${streamId}/start`);
      if (res.data?.data) setActiveBroadcast(res.data.data);
      await loadVendorData();
      toast.success('🔴 Live video session started!');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not start stream');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEndStream(stream: LiveStream) {
    setSubmitting(true);
    try {
      let recordingUrl: string | undefined;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        await new Promise<void>((resolve) => {
          const rec = recorderRef.current!;
          rec.onstop = () => resolve();
          rec.stop();
        });
      }
      if (stream.is_recorded && recordedChunksRef.current.length > 0) {
        try {
          const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
          recordedChunksRef.current = [];
          if (blob.size > 0 && blob.size <= 10 * 1024 * 1024) {
            const form = new FormData();
            form.append('file', new File([blob], `live-replay-${stream.id}.webm`, { type: 'video/webm' }));
            const up = await api.post('/products/media-upload', form, {
              headers: { 'Content-Type': 'multipart/form-data' },
            });
            recordingUrl = up.data?.data?.url;
          }
        } catch {
          /* replay upload is best-effort so ending a stream never fails */
        }
      }
      const res = await api.post(`/livestreams/${stream.id}/end`, recordingUrl ? { recordingUrl } : {});
      if (res.data?.data) setActiveBroadcast(res.data.data);
      await loadVendorData();
      toast.success('Live session ended');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not end live session');
    } finally {
      setSubmitting(false);
    }
  }

  function formatDuration(sec: number): string {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  const toggleProduct = (productId: number) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Live Video Studio</h1>
          <p className="text-sm text-slate-600">
            Broadcast live video with camera, screen share, uploaded video, or external HLS/RTMP encoder, and sell products in real time.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={activeBroadcast ? `/live?stream=${activeBroadcast.id}` : '/live'}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            Open Viewer Page →
          </Link>
        </div>
      </div>

      {/* Top Grid: Studio Preview Monitor + Go Live / Active Control Deck */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 text-white shadow-sm">
            <div className="relative aspect-video bg-black flex items-center justify-center">
              {mediaStream || streamUrl || activeBroadcast?.stream_url ? (
                <video
                  ref={previewVideoRef}
                  src={!mediaStream ? (streamUrl || activeBroadcast?.stream_url || undefined) : undefined}
                  muted
                  playsInline
                  autoPlay
                  loop={!mediaStream}
                  controls={!mediaStream}
                  className="h-full w-full object-contain"
                >
                  <track kind="captions" src={STUDIO_VTT_DATA_URI} srcLang="en" label="Studio preview" default />
                </video>
              ) : (
                <div className="px-6 text-center space-y-2">
                  <div className="text-4xl" aria-hidden="true">🎥</div>
                  <p className="text-sm font-semibold">Studio preview monitor ready</p>
                  <p className="max-w-md text-xs text-slate-400">
                    Connect your camera & microphone, share your screen, upload a video clip, or paste an HLS/MP4 stream URL below.
                  </p>
                </div>
              )}

              <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
                {activeBroadcast?.status === 'LIVE' ? (
                  <span className="rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white flex items-center gap-1.5 shadow">
                    <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                    ON AIR · {formatDuration(elapsedSec)}
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-800/90 px-3 py-1 text-xs font-semibold text-slate-200">
                    PREVIEW
                  </span>
                )}
                {activeBroadcast?.status === 'LIVE' && (
                  <span className="rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white">
                    👁 {activeBroadcast.viewer_count} views{webrtcActive ? ` · ${connectedPeers} live WebRTC peer(s)` : ''}
                  </span>
                )}
              </div>
            </div>

            {/* Source toolbar */}
            <div className="border-t border-slate-800 bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={startCamera}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    sourceKind === 'camera'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                  }`}
                >
                  📷 {sourceKind === 'camera' ? 'Camera Connected' : 'Use Camera & Mic'}
                </button>
                <button
                  type="button"
                  onClick={startScreenShare}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    sourceKind === 'screen'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                  }`}
                >
                  🖥️ {sourceKind === 'screen' ? 'Sharing Screen' : 'Share Screen'}
                </button>
                <label
                  htmlFor={fileUploadId}
                  className="cursor-pointer rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700"
                >
                  {uploadingVideo ? '⏳ Uploading…' : '📁 Upload Video'}
                </label>
                <input
                  id={fileUploadId}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleVideoFileUpload}
                  className="sr-only"
                />
              </div>

              {mediaStream && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={toggleMic}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                      micMuted ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                    }`}
                  >
                    {micMuted ? '🔇 Mic Muted' : '🎙️ Mic Live'}
                  </button>
                  <button
                    type="button"
                    onClick={toggleVideoTrack}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                      cameraPaused ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                    }`}
                  >
                    {cameraPaused ? '🚫 Video Paused' : '📹 Video On'}
                  </button>
                  <button
                    type="button"
                    onClick={stopLocalMedia}
                    className="rounded-lg bg-rose-700 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-800"
                  >
                    Disconnect Feed
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Active Live Broadcast Banner + Host Live Chat */}
          {activeBroadcast && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      activeBroadcast.status === 'LIVE'
                        ? 'bg-rose-100 text-rose-700'
                        : activeBroadcast.status === 'SCHEDULED'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {activeBroadcast.status}
                  </span>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">{activeBroadcast.title}</h2>
                  {activeBroadcast.description && (
                    <p className="mt-1 text-xs text-slate-600">{activeBroadcast.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {activeBroadcast.status === 'SCHEDULED' && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleStartExisting(activeBroadcast.id)}
                      className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      🔴 Start Live Now
                    </button>
                  )}
                  {activeBroadcast.status === 'LIVE' && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleEndStream(activeBroadcast)}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      ⏹ End Live Session
                    </button>
                  )}
                  <Link
                    href={`/live?stream=${activeBroadcast.id}`}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Watch Page ↗
                  </Link>
                </div>
              </div>

              {ingestInfo && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
                  <div className="font-semibold text-slate-900">
                    Encoder / Ingest Mode: <span className="font-mono">{ingestInfo.provider}</span>
                  </div>
                  {ingestInfo.isPlaceholder ? (
                    <p className="text-slate-600">
                      External RTMP transcoding is not configured in this environment (<code className="font-mono">STREAM_INGEST_BASE_URL</code> unset).
                      Use <strong>Camera &amp; Mic</strong>, <strong>Share Screen</strong>, <strong>Upload Video</strong>, or a direct HLS/MP4 URL to broadcast right now.
                    </p>
                  ) : (
                    <div className="space-y-1 font-mono text-[11px] break-all">
                      <div>RTMP Ingest URL: {ingestInfo.ingestUrl}</div>
                      <div>Stream Key: {ingestInfo.streamKey}</div>
                      <div>HLS Playback URL: {ingestInfo.playbackUrl}</div>
                    </div>
                  )}
                </div>
              )}

              {activeBroadcast.status === 'LIVE' && <StreamChatPanel streamId={activeBroadcast.id} />}
            </div>
          )}
        </div>

        {/* Right Column: Create / Schedule Form */}
        <form
          onSubmit={handleCreateStream}
          className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 self-start"
        >
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Start or Schedule a Live Session</h2>
            <p className="text-xs text-slate-500">
              Leave schedule blank to go live immediately on the WMPC Marketplace and Live Shopping feed.
            </p>
          </div>

          <div>
            <label htmlFor={titleId} className="block text-xs font-semibold text-slate-700 mb-1">
              Session Title *
            </label>
            <input
              id={titleId}
              required
              minLength={2}
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Friday Flash Drop — Live Unboxing & Q&A"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor={descId} className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <textarea
              id={descId}
              rows={3}
              maxLength={3000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tell shoppers what you are demonstrating and any live-only deals…"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor={streamUrlId} className="block text-xs font-semibold text-slate-700 mb-1">
              Stream Video URL or Uploaded Clip (optional when using live camera)
            </label>
            <input
              id={streamUrlId}
              value={streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
              placeholder="/uploads/... or https://.../index.m3u8"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-primary-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor={scheduleId} className="block text-xs font-semibold text-slate-700 mb-1">
              Schedule Start (leave empty to Go Live immediately)
            </label>
            <input
              id={scheduleId}
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="rounded border-slate-300"
              />
              Feature on homepage
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={isRecorded}
                onChange={(e) => setIsRecorded(e.target.checked)}
                className="rounded border-slate-300"
              />
              Save replay when stream ends
            </label>
          </div>

          {products.length > 0 && (
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                🛍️ Tag store products to sell live ({selectedProductIds.length} selected)
              </span>
              <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                {products.map((product) => {
                  const checked = selectedProductIds.includes(product.id);
                  return (
                    <label
                      key={product.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleProduct(product.id)}
                          className="rounded border-slate-300"
                        />
                        <span className="truncate font-medium text-slate-800">{product.name}</span>
                      </span>
                      <span className="shrink-0 font-bold text-primary-700">
                        {formatNaira(Number(product.price))}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-rose-600 px-4 py-3 text-sm font-bold text-white shadow hover:bg-rose-700 disabled:opacity-50"
          >
            {submitting
              ? 'Starting session…'
              : scheduledAt
                ? '📅 Schedule Live Session'
                : '🔴 Start Live Video Session Now'}
          </button>
        </form>
      </div>

      {/* Existing Vendor Sessions Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900 mb-3">Your Live &amp; Scheduled Sessions</h2>
        {loading ? (
          <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
        ) : myStreams.length === 0 ? (
          <p className="text-sm text-slate-500">No live sessions yet — start your first broadcast above.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {myStreams.map((s) => (
              <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        s.status === 'LIVE'
                          ? 'bg-rose-600 animate-pulse'
                          : s.status === 'SCHEDULED'
                            ? 'bg-amber-400'
                            : 'bg-slate-300'
                      }`}
                    />
                    <span className="font-semibold text-sm text-slate-900 truncate">{s.title}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {s.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    👁 {s.viewer_count} views
                    {s.scheduled_at ? ` · Scheduled ${formatDate(s.scheduled_at)}` : ''}
                    {(s.products ?? []).length > 0 ? ` · ${s.products!.length} product(s)` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveBroadcast(s)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Open in Studio
                  </button>
                  {s.status === 'SCHEDULED' && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleStartExisting(s.id)}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      ▶ Go Live
                    </button>
                  )}
                  {s.status === 'LIVE' && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleEndStream(s)}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      ⏹ End
                    </button>
                  )}
                  <Link
                    href={`/live?stream=${s.id}`}
                    className="rounded-lg bg-primary-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-800"
                  >
                    Watch
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
