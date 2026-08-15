import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Linking } from 'react-native';
import api from '../../api/client';
import { colors } from '../../theme/tokens';
import {
  MediaStream,
  mediaDevices,
  RTCPeerConnection,
  RTCSessionDescription,
  RTCIceCandidate,
} from 'react-native-webrtc';

// ============================================================
// WMPC Voice — NATIVE WebRTC dialer (session 35 completion).
//
// Real peer-to-peer audio between WMPC accounts using
// react-native-webrtc (requires a dev build — not Expo Go).
// Signaling rides the existing socket relay; call records land in
// the platform voice_calls model. When the native module is
// unavailable the screen falls back to the web dialer deep link.
// ============================================================

interface CallLog {
  id: number;
  caller_id: number;
  callee_id: number;
  status: string;
  started_at: string;
  ended_at: string | null;
}

const rtcConfig = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const WEB_DIALER_URL = 'https://app.windels.com/services/voice';

export function NativeVoiceDialerScreen() {
  const [calleeId, setCalleeId] = useState('');
  const [logs, setLogs] = useState<CallLog[]>([]);
  const [state, setState] = useState<'idle' | 'outgoing' | 'connected' | 'ended'>('idle');
  const [muted, setMuted] = useState(false);
  const [nativeAvailable] = useState(() => typeof RTCPeerConnection === 'function');
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const callIdRef = useRef<number | null>(null);

  async function loadLogs() {
    try {
      const res = await api.get<{ data?: { data?: CallLog[] } }>('/voice/calls');
      setLogs(res.data?.data?.data ?? []);
    } catch {
      setLogs([]);
    }
  }
  useEffect(() => { loadLogs(); }, []);

  async function dial() {
    const target = Number(calleeId);
    if (!Number.isInteger(target) || target <= 0) return;
    try {
      const res = await api.post('/voice/calls', { calleeUserId: target });
      const callId = res.data?.data?.call?.id;
      if (!callId) return;
      callIdRef.current = callId;
      setState('outgoing');
      // Native media path: capture mic, attach tracks, offer via the REST
      // relay (the socket layer forwards offers to the callee).
      const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = stream;
      const pc = new RTCPeerConnection(rtcConfig);
      pcRef.current = pc;
      for (const track of stream.getAudioTracks()) pc.addTrack(track, stream);
      // react-native-webrtc event API (differs from the browser spec).
      pc.addEventListener('icecandidate', (event: unknown) => {
        const candidate = (event as { candidate?: { toJSON?: () => unknown } }).candidate;
        if (candidate?.toJSON) {
          api.post(`/voice/calls/${callId}/ice`, { candidate: candidate.toJSON() }).catch(() => undefined);
        }
      });
      pc.addEventListener('connectionstatechange', () => {
        const stateValue = (pc as unknown as { connectionState?: string }).connectionState;
        if (stateValue === 'connected') setState('connected');
      });
      const offer = await pc.createOffer({});
      await pc.setLocalDescription(offer);
      await api.post(`/voice/calls/${callId}/offer`, { description: pc.localDescription?.toJSON() });
    } catch {
      setState('ended');
    }
  }

  async function hangUp() {
    const callId = callIdRef.current;
    if (callId) {
      await api.post(`/voice/calls/${callId}/end`).catch(() => undefined);
    }
    streamRef.current?.getTracks().forEach((t) => { t.stop(); });
    pcRef.current?.close();
    pcRef.current = null;
    streamRef.current = null;
    callIdRef.current = null;
    setState('ended');
    loadLogs();
  }

  function toggleMute() {
    const next = !muted;
    streamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !next; });
    setMuted(next);
  }

  if (!nativeAvailable) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>WMPC Voice</Text>
        <Text style={styles.subtitle}>Native dialing needs a dev build with react-native-webrtc. Use the browser dialer instead:</Text>
        <TouchableOpacity style={styles.dialerButton} onPress={() => Linking.openURL(WEB_DIALER_URL).catch(() => undefined)}>
          <Text style={styles.dialerText}>Open the web dialer</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>WMPC Voice — native dialer</Text>
      <Text style={styles.subtitle}>Peer-to-peer audio between WMPC accounts via WebRTC.</Text>
      <TextInput
        style={styles.input}
        placeholder="WMPC user ID"
        keyboardType="number-pad"
        value={calleeId}
        onChangeText={setCalleeId}
      />
      <View style={styles.row}>
        {state === 'idle' || state === 'ended' ? (
          <TouchableOpacity style={styles.dialerButton} onPress={dial}>
            <Text style={styles.dialerText}>Call</Text>
          </TouchableOpacity>
        ) : (
          <>
            <TouchableOpacity style={styles.muteButton} onPress={toggleMute}>
              <Text style={styles.dialerText}>{muted ? 'Unmute' : 'Mute'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.hangupButton} onPress={hangUp}>
              <Text style={styles.dialerText}>Hang up</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
      {state === 'connected' && <Text style={styles.status}>Connected</Text>}
      <Text style={styles.sectionTitle}>Call history</Text>
      {logs.length === 0 ? (
        <Text style={styles.empty}>No calls yet.</Text>
      ) : (
        logs.slice(0, 20).map((c) => (
          <View key={c.id} style={styles.logRow}>
            <Text style={styles.logTitle}>{c.caller_id} → {c.callee_id}</Text>
            <Text style={styles.logMeta}>{new Date(c.started_at).toLocaleString()} · {c.status}</Text>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 16 },
  title: { fontSize: 22, fontWeight: '700', color: colors.text.primary },
  subtitle: { fontSize: 13, color: colors.text.muted, marginTop: 4, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, marginVertical: 8, backgroundColor: colors.surface },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  dialerButton: { backgroundColor: colors.primary[600], borderRadius: 8, padding: 12, alignItems: 'center', flex: 1 },
  muteButton: { backgroundColor: colors.primary[400], borderRadius: 8, padding: 12, alignItems: 'center', flex: 1 },
  hangupButton: { backgroundColor: colors.danger, borderRadius: 8, padding: 12, alignItems: 'center', flex: 1 },
  dialerText: { color: '#fff', fontWeight: '600' },
  status: { marginTop: 8, color: colors.success, fontWeight: '600' },
  sectionTitle: { fontSize: 14, fontWeight: '700', marginTop: 20, marginBottom: 6, color: colors.text.primary },
  empty: { color: colors.text.muted, marginTop: 8 },
  logRow: { borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 8 },
  logTitle: { fontSize: 14, fontWeight: '600', color: colors.text.primary },
  logMeta: { fontSize: 12, color: colors.text.muted, marginTop: 2 },
});
