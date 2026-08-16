'use client';

import { useEffect, useRef, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import { getSocket } from '@/lib/socket';
import toast from 'react-hot-toast';

// ============================================================
// WMPC in-app WebRTC voice dialer (session 35).
// Real peer-to-peer audio between WMPC accounts: the socket
// layer relays SDP offers/answers and ICE candidates; the media
// stream is a genuine RTCPeerConnection in the browser. Call
// records land in the platform voice_calls model.
// ============================================================

interface CallLog {
  id: number;
  caller_id: number;
  callee_id: number;
  status: string;
  started_at: string;
  ended_at: string | null;
}

type CallState = 'idle' | 'outgoing' | 'ringing' | 'connected' | 'ended';

const rtcConfig: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

function VoicePage() {
  const [calleeId, setCalleeId] = useState('');
  const [logs, setLogs] = useState<CallLog[]>([]);
  const [state, setState] = useState<CallState>('idle');
  const [callId, setCallId] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const socketRef = useRef<ReturnType<typeof getSocket>>(null);
  const myUserId = useRef<number | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);

  async function loadLogs() {
    try {
      const res = await api.get('/voice/calls');
      setLogs(res.data?.data ?? []);
      // `/auth/me` does not exist on this API (auth exposes only register,
      // login, 2fa/verify, refresh-token, forgot/reset-password and logout).
      // The own-profile read is GET /users/profile. The .catch below meant the
      // 404 was swallowed silently and myUserId stayed null, so the caller
      // could never be identified in the signalling flow.
      const me = await api.get('/users/profile').catch(() => null);
      const meData = me?.data?.data ?? me?.data?.user;
      myUserId.current = meData?.id ?? meData?.userId ?? null;
    } catch { setLogs([]); }
  }
  useEffect(() => { loadLogs(); }, []);

  function wireSignaling(callee: number) {
    const socket = getSocket();
    if (!socket) return;
    socketRef.current = socket;
    socket.off('call:incoming');
    socket.off('call:accepted');
    socket.off('call:rejected');
    socket.off('call:ended');
    socket.off('call:offer');
    socket.off('call:answer');
    socket.off('call:ice');

    socket.on('call:accepted', (p: { callId: number }) => {
      if (p.callId !== callId) return;
      setState('connected');
    });
    socket.on('call:rejected', (p: { callId: number }) => {
      if (p.callId !== callId) return;
      cleanupMedia();
      setState('ended');
      toast('Call declined');
      loadLogs();
    });
    socket.on('call:ended', (p: { callId: number }) => {
      if (p.callId !== callId) return;
      cleanupMedia();
      setState('ended');
      loadLogs();
    });
    // Callee side: incoming call
    socket.on('call:incoming', (p: { callId: number; callerId: number }) => {
      setCallId(p.callId);
      setState('ringing');
      toast(`Incoming call from user ${p.callerId}`);
    });
    socket.on('call:answer', async (p: { callId: number; description: RTCSessionDescriptionInit }) => {
      if (p.callId !== callId) return;
      await pcRef.current?.setRemoteDescription(p.description);
      for (const c of pendingIceRef.current) await pcRef.current?.addIceCandidate(c);
      pendingIceRef.current = [];
      setState('connected');
    });
    socket.on('call:offer', async (p: { callId: number; description: RTCSessionDescriptionInit }) => {
      // Callee answers an incoming offer automatically when the call was accepted.
      if (p.callId !== callId) return;
      const pc = await ensurePeer(true);
      await pc.setRemoteDescription(p.description);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('call:answer', { callId: p.callId, description: pc.localDescription });
    });
    socket.on('call:ice', async (p: { callId: number; candidate: RTCIceCandidateInit }) => {
      if (p.callId !== callId) return;
      if (pcRef.current?.remoteDescription) await pcRef.current.addIceCandidate(p.candidate);
      else pendingIceRef.current.push(p.candidate);
    });
  }

  async function ensurePeer(isCallee: boolean): Promise<RTCPeerConnection> {
    if (pcRef.current) return pcRef.current;
    const pc = new RTCPeerConnection(rtcConfig);
    pcRef.current = pc;
    localStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    for (const track of localStreamRef.current.getTracks()) pc.addTrack(track, localStreamRef.current);
    pc.ontrack = (event) => {
      if (!remoteAudioRef.current) {
        remoteAudioRef.current = new Audio();
        remoteAudioRef.current.autoplay = true;
      }
      remoteAudioRef.current.srcObject = event.streams[0];
    };
    pc.onicecandidate = (event) => {
      if (event.candidate && callId != null && socketRef.current) {
        socketRef.current.emit('call:ice', { callId, candidate: event.candidate.toJSON() });
      }
    };
    void isCallee;
    return pc;
  }

  function cleanupMedia() {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current = null;
    remoteAudioRef.current?.removeAttribute('srcObject');
    remoteAudioRef.current = null;
  }

  async function dial() {
    const target = Number(calleeId);
    if (!Number.isInteger(target) || target <= 0) { toast.error('Enter the WMPC user ID to call'); return; }
    if (target === myUserId.current) { toast.error('You cannot call yourself'); return; }
    try {
      const res = await api.post('/voice/calls', { calleeUserId: target });
      const newCallId = res.data?.data?.call?.id;
      if (!newCallId) { toast.error('Call could not be initiated'); return; }
      setCallId(newCallId);
      setState('outgoing');
      wireSignaling(target);
      const pc = await ensurePeer(false);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      getSocket()?.emit('call:offer', { callId: newCallId, description: pc.localDescription });
      toast(`Calling user ${target}…`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Call failed');
      setState('idle');
    }
  }

  async function acceptIncoming() {
    if (callId == null) return;
    try {
      await api.post(`/voice/calls/${callId}/accept`);
      setState('connected');
      wireSignaling(0);
      toast.success('Call connected');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Accept failed');
    }
  }

  async function declineIncoming() {
    if (callId == null) return;
    try {
      await api.post(`/voice/calls/${callId}/reject`);
      setState('ended');
      toast('Call declined');
      loadLogs();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Decline failed');
    }
  }

  async function hangUp() {
    if (callId == null) return;
    try { await api.post(`/voice/calls/${callId}/end`); } catch { /* idempotent */ }
    getSocket()?.emit('call:end', callId);
    cleanupMedia();
    setState('ended');
    loadLogs();
  }

  function toggleMute() {
    if (!localStreamRef.current) return;
    const next = !muted;
    for (const t of localStreamRef.current.getAudioTracks()) t.enabled = !next;
    setMuted(next);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">WMPC Voice Calls</h1>
        <p className="text-sm text-gray-500">Browser-based WebRTC calling between WMPC accounts — real peer-to-peer audio, recorded in your call history.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-6 text-center">
          {state === 'ringing' ? (
            <div className="space-y-3">
              <p className="text-lg font-semibold">📞 Incoming call…</p>
              <p className="text-sm text-gray-500">A WMPC user is calling you.</p>
              <div className="flex justify-center gap-3">
                <Button onClick={acceptIncoming}>Accept</Button>
                <Button variant="danger" onClick={declineIncoming}>Decline</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-3xl">{state === 'connected' ? '🔴' : '📞'}</p>
              <p className="text-lg font-semibold">{state === 'connected' ? 'Connected' : state === 'outgoing' ? 'Calling…' : 'Dial a WMPC user'}</p>
              <Input placeholder="WMPC user ID (e.g. 12)" value={calleeId} onChange={(e) => setCalleeId(e.target.value)} />
              <div className="flex justify-center gap-2">
                {state === 'idle' || state === 'ended' ? (
                  <Button onClick={dial}>Call</Button>
                ) : (
                  <>
                    <Button onClick={toggleMute} variant="secondary">{muted ? 'Unmute' : 'Mute'}</Button>
                    <Button onClick={hangUp} variant="danger">Hang up</Button>
                  </>
                )}
              </div>
              {state === 'connected' && <p className="text-xs text-gray-400">Audio flows peer-to-peer; WMPC only records the call log.</p>}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="mb-2 font-semibold">Call history</h2>
          {logs.length === 0 ? (
            <p className="text-sm text-gray-400">No calls yet.</p>
          ) : (
            <div className="max-h-80 space-y-1 overflow-auto">
              {logs.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded border border-gray-100 px-2 py-1 text-sm">
                  <span className="text-xs">
                    {c.caller_id === myUserId.current ? `→ user ${c.callee_id}` : `← user ${c.caller_id}`}
                    <span className="ml-2 text-gray-400">{new Date(c.started_at).toLocaleString()}</span>
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c.status === 'ENDED' ? 'bg-gray-100 text-gray-700' : c.status === 'MISSED' ? 'bg-red-100 text-red-800' : c.status === 'REJECTED' ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}`}>{c.status}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export default function VoicePageRoute() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <VoicePage />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
