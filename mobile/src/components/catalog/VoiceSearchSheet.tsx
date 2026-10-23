import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, shadows, spacing, typography } from "../../theme/tokens";
import {
  isVoiceSearchAvailable,
  startVoiceSearch,
  VOICE_ERROR_MESSAGES,
  type VoiceErrorCode,
  type VoiceSession,
} from "../../lib/voiceSearch";

type Status = "starting" | "listening" | "error";

/**
 * Dictation sheet behind the microphone in the search bars.
 *
 * It shows what the recogniser is doing — starting, listening with a live
 * transcript, or the specific reason it stopped — instead of navigating away
 * and leaving the shopper guessing. A final transcript is handed back through
 * `onResult`; cancelling never submits anything.
 */
export function VoiceSearchSheet({
  visible,
  onClose,
  onResult,
  locale,
  autoStart = true,
}: {
  visible: boolean;
  onClose: () => void;
  onResult: (text: string) => void;
  /** BCP-47 tag from the shopper's saved locale. */
  locale?: string | null;
  /** Re-open and listen as soon as the sheet appears. */
  autoStart?: boolean;
}) {
  const [status, setStatus] = useState<Status>("starting");
  const [transcript, setTranscript] = useState("");
  const [errorCode, setErrorCode] = useState<VoiceErrorCode | null>(null);
  const [attempt, setAttempt] = useState(0);

  const sessionRef = useRef<VoiceSession | null>(null);
  const deliveredRef = useRef(false);
  const mountedRef = useRef(true);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const close = useCallback(() => {
    sessionRef.current?.abort();
    sessionRef.current = null;
    onClose();
  }, [onClose]);

  // One recognition session per open, and per retry.
  useEffect(() => {
    if (!visible || !autoStart) return;
    let active = true;

    deliveredRef.current = false;
    setTranscript("");
    setErrorCode(null);
    setStatus("starting");

    if (!isVoiceSearchAvailable()) {
      setStatus("error");
      setErrorCode("unsupported");
      return;
    }

    void startVoiceSearch(
      {
        onStart: () => {
          if (active) setStatus("listening");
        },
        onTranscript: (text, isFinal) => {
          if (!active) return;
          setTranscript(text);
          setStatus("listening");
          if (isFinal && !deliveredRef.current) {
            deliveredRef.current = true;
            sessionRef.current?.abort();
            sessionRef.current = null;
            onResult(text);
            onClose();
          }
        },
        onError: (code) => {
          if (!active) return;
          setErrorCode(code);
          setStatus("error");
        },
        onEnd: () => {
          if (!active || deliveredRef.current) return;
          // Ended without a final result (silence, dismissed, no support).
          setStatus((current) => (current === "error" ? current : "error"));
          setErrorCode((current) => current ?? "no-speech");
        },
      },
      locale,
    ).then((session) => {
      if (!active) {
        session.abort();
        return;
      }
      sessionRef.current = session;
      setStatus((current) => (current === "error" ? current : "listening"));
    });

    return () => {
      active = false;
      sessionRef.current?.abort();
      sessionRef.current = null;
    };
  }, [visible, autoStart, attempt, locale, onResult, onClose]);

  // Slow pulse behind the microphone while it listens.
  useEffect(() => {
    if (status !== "listening") {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1100,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1100,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [status, pulse]);

  const retry = () => {
    setErrorCode(null);
    setTranscript("");
    setAttempt((value) => value + 1);
  };

  const message =
    status === "starting"
      ? "Starting the microphone…"
      : status === "listening"
        ? transcript || "Listening… say what you're looking for"
        : (errorCode && VOICE_ERROR_MESSAGES[errorCode]) ||
          VOICE_ERROR_MESSAGES.unknown;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      accessibilityViewIsModal
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Dismiss voice search"
        />
        <View style={styles.card} accessibilityRole="alert" accessibilityLiveRegion="polite">
          <View style={styles.micWrap}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulse,
                {
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
                  transform: [
                    { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) },
                  ],
                },
              ]}
            />
            <View style={[styles.mic, status === "error" && styles.micError]}>
              <Ionicons
                name={status === "error" ? "mic-off-outline" : "mic"}
                size={30}
                color="#ffffff"
              />
            </View>
          </View>

          <Text style={styles.title}>
            {status === "error" ? "Voice search" : "Listening"}
          </Text>
          <Text
            style={[styles.message, status === "listening" && transcript ? styles.transcript : null]}
            numberOfLines={4}
          >
            {message}
          </Text>

          {status === "error" && errorCode !== "unsupported" ? (
            <Pressable
              onPress={retry}
              accessibilityRole="button"
              accessibilityLabel="Try voice search again"
              style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
            >
              <Text style={styles.primaryText}>Try again</Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={status === "error" ? "Close and type instead" : "Cancel voice search"}
            style={({ pressed }) => [
              status === "error" && errorCode === "unsupported" ? styles.primary : styles.secondary,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={
                status === "error" && errorCode === "unsupported"
                  ? styles.primaryText
                  : styles.secondaryText
              }
            >
              {status === "error" ? "Type instead" : "Cancel"}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
  },
  card: {
    width: "100%",
    maxWidth: 380,
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    ...shadows.raised,
  },
  micWrap: {
    width: 84,
    height: 84,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  pulse: {
    position: "absolute",
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary[500],
  },
  mic: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary[500],
  },
  micError: { backgroundColor: colors.text.muted },
  title: {
    ...typography.title,
    color: colors.text.primary,
    textAlign: "center",
  },
  message: {
    textAlign: "center",
    color: colors.text.muted,
    fontSize: 14,
    lineHeight: 20,
    minHeight: 40,
  },
  transcript: {
    ...typography.subtitle,
    color: colors.text.primary,
    textAlign: "center",
  },
  primary: {
    marginTop: spacing.sm,
    minWidth: 180,
    alignItems: "center",
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primary[500],
  },
  primaryText: { color: "#ffffff", fontWeight: "700", fontSize: 15 },
  secondary: {
    minWidth: 180,
    alignItems: "center",
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  secondaryText: { color: colors.text.primary, fontWeight: "600", fontSize: 15 },
  pressed: { opacity: 0.86 },
});
