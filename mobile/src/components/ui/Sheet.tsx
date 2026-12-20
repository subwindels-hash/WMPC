import React, { ReactNode, useEffect } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
  TOUCH_TARGET,
} from "../../theme/tokens";

/**
 * Bottom sheet used for filters, pickers and contextual actions.
 * `presentationStyle` keeps it above the tab bar and respects safe areas.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  logo,
  children,
  footer,
  maxHeight = "86%",
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /**
   * Optional mark for the header — the WINDELS lockup for the Menu sheet and
   * the footer's pickers.
   *
   * It is centred with absolute positioning inside the header rather than by
   * balancing the title and the close button, so it stays exactly on the
   * header's centre line whatever the title length or button size.
   */
  logo?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  maxHeight?: `${number}%`;
}) {
  const insets = useSafeAreaInsets();

  /**
   * Lock the page behind the sheet on web.
   *
   * On device the native modal already blocks scrolling. react-native-web's
   * Modal does not restore the body scroll reliably, so a dismissed sheet
   * could leave the page frozen — the lock is taken while this sheet is the
   * visible one and released on close or unmount, so rapid open/close cycles
   * cannot leave a stuck overlay or a frozen page.
   */
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (!visible) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [visible]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View
          style={[
            styles.sheet,
            { maxHeight, paddingBottom: Math.max(insets.bottom, spacing.md) },
          ]}
        >
          <View style={styles.grabber} />
          {title || logo ? (
            <View style={styles.header}>
              {/* Centred mark in its own layer: the title and the close chip sit
                  in normal flow beside/behind it and cannot drag it off-centre. */}
              {logo ? (
                <View style={styles.logoLayer} pointerEvents="box-none">
                  <View pointerEvents="box-none">{logo}</View>
                </View>
              ) : null}
              {title ? (
                <Text
                  style={[styles.title, logo ? styles.titleBesideLogo : null]}
                  accessibilityRole="header"
                  numberOfLines={1}
                >
                  {title}
                </Text>
              ) : (
                <View style={styles.titleSpacer} />
              )}
              {/* Every sheet closes from here, whatever opened it — the footer's
                  locale controls, the bottom-bar Menu icon, a filter sheet. */}
              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={({ pressed }) => [
                  styles.closeButton,
                  pressed && styles.closeButtonPressed,
                ]}
              >
                <Ionicons
                  name="close"
                  size={18}
                  color={colors.text.secondary}
                />
              </Pressable>
            </View>
          ) : null}
          <View style={{ maxHeight: "100%" }}>{children}</View>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

/** Confirmation dialog (native modal, accessible). */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive,
  onConfirm,
  onCancel,
  busy,
}: {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.dialogOverlay}>
        <View style={styles.dialog} accessibilityRole="alert">
          <Text style={styles.dialogTitle}>{title}</Text>
          {message ? <Text style={styles.dialogMessage}>{message}</Text> : null}
          <View style={styles.dialogActions}>
            <Pressable
              onPress={onCancel}
              disabled={busy}
              accessibilityRole="button"
              style={[styles.dialogButton, styles.dialogCancel]}
            >
              <Text style={styles.dialogCancelText}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              disabled={busy}
              accessibilityRole="button"
              style={[
                styles.dialogButton,
                destructive ? styles.dialogDanger : styles.dialogConfirm,
                busy && { opacity: 0.6 },
              ]}
            >
              <Text style={styles.dialogConfirmText}>
                {busy ? "Working…" : confirmLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(19,26,34,0.55)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingTop: spacing.sm,
    ...shadows.raised,
  },
  grabber: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.silver[300],
    alignSelf: "center",
    marginBottom: spacing.sm,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  /** Full-width layer holding the centred mark. */
  logoLayer: {
    position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...typography.subtitle,
    color: colors.text.primary,
    flexShrink: 1,
  },
  /** With a mark centred above, the title keeps to the left. */
  titleBesideLogo: { flexShrink: 1, maxWidth: "38%" },
  titleSpacer: { flex: 1 },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.silver[100],
  },
  closeButtonPressed: { backgroundColor: colors.silver[200] },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  dialogOverlay: {
    flex: 1,
    backgroundColor: "rgba(19,26,34,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  dialog: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.sm,
    ...shadows.raised,
  },
  dialogTitle: { ...typography.title, color: colors.text.primary },
  dialogMessage: {
    ...typography.body,
    color: colors.text.secondary,
    lineHeight: 20,
  },
  dialogActions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  dialogButton: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  dialogCancel: {
    backgroundColor: colors.silver[100],
    borderWidth: 1,
    borderColor: colors.border,
  },
  dialogConfirm: { backgroundColor: colors.primary[600] },
  dialogDanger: { backgroundColor: colors.danger[600] },
  dialogCancelText: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  dialogConfirmText: {
    ...typography.body,
    fontWeight: "700",
    color: "#ffffff",
  },
});
