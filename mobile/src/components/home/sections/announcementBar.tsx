import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import type { HomeAnnouncement } from "../../../types";
import { colors, metallicSilver, spacing, typography } from "../../../theme/tokens";

/**
 * Homepage announcement ribbon. Mirrors the web `AnnouncementBar`:
 * priority-driven colours, auto rotation at the server's cadence, and a tap
 * that follows the announcement's own destination.
 */
export function AnnouncementBar({
  items,
  onOpen,
}: {
  items: HomeAnnouncement[];
  onOpen: (announcement: HomeAnnouncement) => void;
}) {
  const [index, setIndex] = useState(0);
  const visible = useMemo(
    () =>
      items.filter(
        (item) => item.id > 0 && ["ACTIVE", "PUBLISHED", undefined].includes(item.status),
      ),
    [items],
  );

  useEffect(() => {
    if (visible.length <= 1) return;
    const seconds = Math.max(3, Number(visible[index]?.rotation_seconds ?? 6));
    const timer = setTimeout(
      () => setIndex((current) => (current + 1) % visible.length),
      seconds * 1000,
    );
    return () => clearTimeout(timer);
  }, [index, visible]);

  useEffect(() => {
    if (index >= visible.length) setIndex(0);
  }, [index, visible.length]);

  if (!visible.length) return null;
  const item = visible[Math.min(index, visible.length - 1)];
  const tone = toneFor(item);
  const content = (
    <View style={styles.row}>
      <Text style={styles.icon}>{item.icon || (tone.urgent ? "⚠️" : "📣")}</Text>
      <Text style={[styles.text, { color: tone.text }]} numberOfLines={1}>
        <Text style={{ fontWeight: "800" }}>{item.title} · </Text>
        {item.message}
      </Text>
      {visible.length > 1 ? (
        <Text style={[styles.counter, { color: tone.text }]}>
          {Math.min(index, visible.length - 1) + 1}/{visible.length}
        </Text>
      ) : null}
      <Ionicons name="chevron-forward" size={13} color={tone.text} />
    </View>
  );

  return (
    <Pressable
      onPress={() => onOpen(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.message}`}
    >
      {tone.silver ? (
        <LinearGradient
          colors={[...metallicSilver]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.bar}
        >
          {content}
        </LinearGradient>
      ) : (
        <View style={[styles.bar, { backgroundColor: tone.background }]}>{content}</View>
      )}
    </Pressable>
  );
}

function toneFor(item: HomeAnnouncement) {
  const priority = (item.priority ?? "").toUpperCase();
  const type = (item.type ?? "").toUpperCase();
  if (priority === "CRITICAL_SYSTEM" || type === "EMERGENCY_SYSTEM") {
    return { background: "#dc2626", text: "#ffffff", urgent: true, silver: false };
  }
  if (priority === "SECURITY") {
    return { background: "#d97706", text: "#ffffff", urgent: true, silver: false };
  }
  if (
    type === "PROMOTIONAL" ||
    type === "VENDOR_PROMOTION" ||
    type === "FEATURE_UPDATE"
  ) {
    return { background: "transparent", text: "#1F2937", urgent: false, silver: true };
  }
  return { background: "#111827", text: "#ffffff", urgent: false, silver: false };
}

const styles = StyleSheet.create({
  bar: {
    borderBottomWidth: 1,
    borderBottomColor: "rgba(156,163,175,0.6)",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  icon: { fontSize: 13 },
  text: { ...typography.small, flex: 1, fontWeight: "600" },
  counter: { ...typography.micro, fontSize: 8, opacity: 0.8, letterSpacing: 0 },
});
