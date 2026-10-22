import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { Animated, Pressable, StyleSheet, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";

type ToastTone = "success" | "error" | "info";

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastApi {
  show: (message: string, tone?: ToastTone) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/**
 * Lightweight toast host (web uses react-hot-toast).
 * Presented above the bottom tab bar; announcements use accessibilityLiveRegion
 * so screen readers read confirmations.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastState | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (message: string, tone: ToastTone = "info") => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ id: Date.now(), message, tone });
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }).start();
      timer.current = setTimeout(
        () => {
          Animated.timing(opacity, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
          }).start(() => setToast(null));
        },
        tone === "error" ? 4200 : 2600,
      );
    },
    [opacity],
  );

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (message: string) => show(message, "success"),
      error: (message: string) => show(message, "error"),
      info: (message: string) => show(message, "info"),
    }),
    [show],
  );

  const palette: Record<
    ToastTone,
    { bg: string; icon: keyof typeof Ionicons.glyphMap; color: string }
  > = {
    success: {
      bg: colors.success[700],
      icon: "checkmark-circle",
      color: "#ffffff",
    },
    error: { bg: colors.danger[700], icon: "alert-circle", color: "#ffffff" },
    info: {
      bg: colors.chrome[900],
      icon: "information-circle",
      color: "#ffffff",
    },
  };

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="box-none"
          style={[styles.host, { bottom: insets.bottom + 78, opacity }]}
        >
          <Pressable
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
            onPress={() => setToast(null)}
            style={[styles.toast, { backgroundColor: palette[toast.tone].bg }]}
          >
            <Ionicons
              name={palette[toast.tone].icon}
              size={18}
              color={palette[toast.tone].color}
            />
            <Text style={styles.text} numberOfLines={3}>
              {toast.message}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) {
    // Screens rendered outside the provider (tests) still work.
    const noop = () => undefined;
    return { show: noop, success: noop, error: noop, info: noop };
  }
  return context;
}

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 999,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    ...shadows.raised,
  },
  text: { ...typography.body, color: "#ffffff", fontWeight: "600", flex: 1 },
});
