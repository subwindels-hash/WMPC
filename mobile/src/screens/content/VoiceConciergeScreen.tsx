import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AppHeader, Panel, Screen, SectionHeader } from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { EmptyState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import { useAppSelector } from "../../store";
import { formatDate } from "../../theme/format";
import { colors, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import {
  acceptVoiceCall,
  endVoiceCall,
  initiateVoiceCall,
  listVoiceCalls,
  rejectVoiceCall,
  relayVoiceSignal,
  type VoiceCallLog,
} from "../../services/parity.service";
import {
  emitCallEvent,
  getCallSocket,
  onCallEvent,
  type CallSignalPayload,
} from "../../lib/voiceSignaling";
import {
  createVoiceMedia,
  isVoiceMediaAvailable,
  type VoiceMediaTransport,
} from "../../lib/voiceMedia";

type Props = NativeStackScreenProps<RootStackParamList, "VoiceConcierge">;

type CallState = "idle" | "calling" | "incoming" | "active" | "ended";

// ============================================================================
// Voice concierge (/services/voice parity): call WMPC support/any staff user
// over the platform's WebRTC pipeline. Signaling runs on the platform socket
// (`call:*` events) with the REST lifecycle as fallback; audio uses
// react-native-webrtc when linked and degrades to signaling mode otherwise.
// ============================================================================

export function VoiceConciergeScreen(_props: Props) {
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [callee, setCallee] = useState("");
  const [state, setState] = useState<CallState>("idle");
  const [activeCallId, setActiveCallId] = useState<number | null>(null);
  const [incoming, setIncoming] = useState<CallSignalPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const mediaRef = useRef<VoiceMediaTransport | null>(null);
  const callLog = useAsync(() => (isAuthenticated ? listVoiceCalls() : Promise.resolve([])), [isAuthenticated]);

  const mediaAvailable = isVoiceMediaAvailable();

  useEffect(() => {
    const offs = [
      onCallEvent("call:incoming", (payload) => {
        setIncoming(payload);
        setState("incoming");
      }),
      onCallEvent("call:accepted", async (payload) => {
        if (payload.callId !== activeCallId && state === "calling") {
          setActiveCallId(payload.callId);
        }
        setState("active");
        // Outgoing side creates the offer once the callee accepts.
        const media = mediaRef.current;
        if (media) {
          try {
            const offer = await media.createOffer();
            emitCallEvent("call:offer", { callId: payload.callId, description: offer });
            await relayVoiceSignal(payload.callId, "offer", offer);
          } catch {
            // Signaling-mode fallback keeps the call usable for status.
          }
        }
      }),
      onCallEvent("call:rejected", () => {
        setState("ended");
        toast.show("Call declined", "info");
        cleanupMedia();
      }),
      onCallEvent("call:ended", () => {
        if (state !== "idle") toast.show("Call ended", "info");
        setState("ended");
        cleanupMedia();
        callLog.reload();
      }),
      onCallEvent("call:offer", async (payload) => {
        const media = mediaRef.current;
        if (media && payload.description) {
          try {
            await media.setRemoteDescription(payload.description as never);
            const answer = await media.createAnswer();
            emitCallEvent("call:answer", { callId: payload.callId, description: answer });
            await relayVoiceSignal(payload.callId, "answer", answer);
          } catch {
            // Ignore malformed SDP; the REST layer still records the call.
          }
        }
      }),
      onCallEvent("call:answer", async (payload) => {
        const media = mediaRef.current;
        if (media && payload.description) {
          try {
            await media.setRemoteDescription(payload.description as never);
          } catch {
            // Ignore malformed SDP.
          }
        }
      }),
      onCallEvent("call:ice", async (payload) => {
        const media = mediaRef.current;
        if (media && payload.candidate) {
          try {
            await media.addIceCandidate(payload.candidate as never);
          } catch {
            // Stale candidates are dropped.
          }
        }
      }),
    ];
    return () => {
      for (const off of offs) off();
      cleanupMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCallId, state]);

  function cleanupMedia() {
    mediaRef.current?.stop();
    mediaRef.current = null;
    setActiveCallId(null);
    setIncoming(null);
  }

  async function ensureMedia() {
    if (mediaRef.current || !mediaAvailable) return mediaRef.current;
    const media = createVoiceMedia({
      onIceCandidate: (candidate) => {
        const callId = mediaRef.current ? activeCallId : activeCallId;
        if (callId != null) {
          emitCallEvent("call:ice", { callId, candidate });
          void relayVoiceSignal(callId, "ice", candidate);
        }
      },
      onRemoteStream: () => {
        toast.show("Connected", "success");
      },
    });
    if (media) {
      try {
        await media.start();
        mediaRef.current = media;
      } catch {
        toast.show("Microphone unavailable — continuing in signaling mode", "info");
        mediaRef.current = null;
      }
    }
    return mediaRef.current;
  }

  async function handleCall() {
    const calleeUserId = Number(callee.trim());
    if (!Number.isInteger(calleeUserId) || calleeUserId <= 0) {
      toast.show("Enter the WMPC user ID to call", "error");
      return;
    }
    setBusy(true);
    try {
      await ensureMedia();
      const call = await initiateVoiceCall(calleeUserId);
      const callId = Number((call as VoiceCallLog)?.id);
      setActiveCallId(Number.isFinite(callId) ? callId : null);
      setState("calling");
      // Socket path notifies the callee instantly; REST already recorded the call.
      getCallSocket().emit("call:initiate", { calleeUserId });
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
      cleanupMedia();
    } finally {
      setBusy(false);
    }
  }

  async function handleAccept() {
    if (!incoming) return;
    setBusy(true);
    try {
      await ensureMedia();
      await acceptVoiceCall(incoming.callId);
      setActiveCallId(incoming.callId);
      setState("active");
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleDecline() {
    if (!incoming) return;
    try {
      await rejectVoiceCall(incoming.callId);
    } catch {
      // REST fallback best-effort; socket already signals the caller.
    }
    cleanupMedia();
    setState("idle");
  }

  async function handleHangUp() {
    const callId = activeCallId ?? incoming?.callId;
    if (callId != null) {
      try {
        await endVoiceCall(callId);
      } catch {
        // Best-effort; socket `call:end` covers the live path.
      }
      getCallSocket().emit("call:end", { callId });
    }
    cleanupMedia();
    setState("idle");
    callLog.reload();
  }

  return (
    <Screen edges={false}>
      <AppHeader title="Voice concierge" />
      <ScrollView contentContainerStyle={styles.content}>
        {!mediaAvailable ? (
          <Panel style={styles.banner}>
            <Text style={styles.bannerText}>
              Live audio needs a development build with WebRTC. Calls still connect over platform
              signaling — status and lifecycle work, audio activates when the module is available.
            </Text>
          </Panel>
        ) : null}

        {state === "incoming" && incoming ? (
          <Panel style={styles.callPanel}>
            <Text style={styles.callTitle}>Incoming call</Text>
            <Text style={styles.callMeta}>From user #{incoming.callId ? incoming.callerId ?? "…" : "…"}</Text>
            <View style={styles.row}>
              <Button title="Accept" onPress={handleAccept} disabled={busy} style={styles.flex} />
              <Button title="Decline" variant="danger" onPress={handleDecline} disabled={busy} style={styles.flex} />
            </View>
          </Panel>
        ) : state === "active" ? (
          <Panel style={styles.callPanel}>
            <Text style={styles.callTitle}>On call</Text>
            <Text style={styles.callMeta}>
              {mediaRef.current ? "Audio connected" : "Signaling connected"}
            </Text>
            <Button title="Hang up" variant="danger" onPress={handleHangUp} />
          </Panel>
        ) : state === "calling" ? (
          <Panel style={styles.callPanel}>
            <Text style={styles.callTitle}>Calling…</Text>
            <Button title="Cancel" variant="danger" onPress={handleHangUp} />
          </Panel>
        ) : (
          <Panel style={styles.callPanel}>
            <SectionHeader title="New call" subtitle="Call WMPC support or any staff member" />
            <Input
              label="WMPC user ID"
              value={callee}
              onChangeText={setCallee}
              placeholder="e.g. 2"
              keyboardType="numeric"
            />
            <Button
              title={busy ? "Connecting…" : "Call"}
              onPress={handleCall}
              disabled={busy || !isAuthenticated}
            />
            {!isAuthenticated ? <Text style={styles.hint}>Sign in to place a call.</Text> : null}
          </Panel>
        )}

        <SectionHeader title="Recent calls" />
        {!isAuthenticated ? (
          <EmptyState title="Sign in to see call history" message="Your call log appears here." />
        ) : callLog.loading && !callLog.data ? (
          <ListSkeleton rows={3} />
        ) : (callLog.data?.length ?? 0) === 0 ? (
          <EmptyState title="No calls yet" message="Calls you place or receive appear here." />
        ) : (
          callLog.data!.map((log) => (
            <Panel key={log.id} style={styles.logRow}>
              <View style={styles.logHeader}>
                <Text style={styles.logLabel}>
                  #{log.caller_id} → #{log.callee_id}
                </Text>
                <Text style={styles.logStatus}>{log.status}</Text>
              </View>
              <Text style={styles.logMeta}>
                {formatDate(log.started_at)}
                {log.ended_at ? ` · ended ${formatDate(log.ended_at)}` : ""}
              </Text>
            </Panel>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  banner: { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
  bannerText: { ...typography.caption, color: colors.text.muted },
  callPanel: { gap: spacing.sm },
  callTitle: { ...typography.title, color: colors.text.primary },
  callMeta: { ...typography.body, color: colors.text.muted },
  row: { flexDirection: "row", gap: spacing.sm },
  flex: { flex: 1 },
  hint: { ...typography.caption, color: colors.text.muted },
  logRow: { gap: spacing.xs },
  logHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  logLabel: { ...typography.label, color: colors.text.primary },
  logStatus: { ...typography.caption, color: colors.primary[700] },
  logMeta: { ...typography.caption, color: colors.text.muted },
});
