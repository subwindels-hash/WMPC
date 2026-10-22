import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import type { HomeAnnouncement } from "../../../types";
import { spacing, typography } from "../../../theme/tokens";

const ANNOUNCEMENT_TEXT = "#242424";
const ANNOUNCEMENT_SILVER = [
  "#A8A9AD",
  "#C0C0C0",
  "#F5F5F5",
  "#C0C0C0",
  "#A8A9AD",
  "#C0C0C0",
] as const;
const CHAMPAGNE_GOLD_FRAME = [
  "#87672F",
  "#C6A15B",
  "#E2CD97",
  "#C6A15B",
  "#87672F",
  "#C6A15B",
] as const;

/**
 * Homepage announcement ribbon. Mirrors the web `AnnouncementBar` with a
 * polished silver face and champagne-gold frame. Auto rotation and navigation
 * continue to use the announcement's own server-provided settings.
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
  const urgent = isUrgent(item);
  const content = (
    <View style={styles.row}>
      <Text style={styles.icon}>{item.icon || (urgent ? "⚠️" : "📣")}</Text>
      <Text style={styles.text} numberOfLines={1}>
        <Text style={{ fontWeight: "800" }}>{item.title} · </Text>
        {item.message}
      </Text>
      {visible.length > 1 ? (
        <Text style={styles.counter}>
          {Math.min(index, visible.length - 1) + 1}/{visible.length}
        </Text>
      ) : null}
      <Ionicons name="chevron-forward" size={13} color={ANNOUNCEMENT_TEXT} />
    </View>
  );

  return (
    <Pressable
      onPress={() => onOpen(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.message}`}
    >
      <LinearGradient
        colors={[...CHAMPAGNE_GOLD_FRAME]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.frame}
      >
        <LinearGradient
          colors={[...ANNOUNCEMENT_SILVER]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.bar}
        >
          {content}
        </LinearGradient>
      </LinearGradient>
    </Pressable>
  );
}

function isUrgent(item: HomeAnnouncement) {
  const priority = (item.priority ?? "").toUpperCase();
  const type = (item.type ?? "").toUpperCase();
  return priority === "CRITICAL_SYSTEM" || priority === "SECURITY" || type === "EMERGENCY_SYSTEM";
}

const styles = StyleSheet.create({
  // 1px champagne-gold frame behind the announcement bar.
  frame: { paddingBottom: 1 },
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
