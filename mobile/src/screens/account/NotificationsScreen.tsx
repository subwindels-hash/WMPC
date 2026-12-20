import React, { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { AppHeader, Screen, InlineSpinner } from "../../components/ui/Layout";

import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { usePagedList } from "../../hooks/usePagedList";
import { matchesRealtimeTypes, useRealtimeRefresh } from "../../realtime/useRealtimeRefresh";
import { useToast } from "../../components/feedback/Toast";
import {
  archiveNotification,
  deleteNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../services/account.service";
import { registerExpoPushNotifications } from "../../services/pushNotifications.service";
import { useAppSelector } from "../../store";
import { timeAgo } from "../../theme/format";
import { openPath } from "../../navigation/linkRouter";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { NotificationItem } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "Notifications">;

export function NotificationsScreen({ navigation }: Props) {
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [busyId, setBusyId] = useState<number | null>(null);
  const list = usePagedList<NotificationItem>(
    async (page) => {
      const result = await getNotifications(page, 20);
      return { items: result.items, pagination: result.pagination };
    },
    [],
    { enabled: isAuthenticated },
  );
  useRealtimeRefresh(list.refresh, matchesRealtimeTypes("notification."));
  const unread = list.items.filter((item) => !item.is_read).length;

  if (!isAuthenticated) {
    return (
      <Screen edges={false}>
        <AppHeader title="Notifications" onBack={() => navigation.goBack()} />
        <EmptyState
          icon="notifications-outline"
          title="Sign in for notifications"
          message="Order updates, wallet activity and vendor messages are delivered to your account."
          actionLabel="Sign in"
          onAction={() => navigation.navigate("Auth")}
        />
      </Screen>
    );
  }

  async function open(item: NotificationItem) {
    if (!item.is_read) {
      setBusyId(item.id);
      try {
        await markNotificationRead(item.id);
        list.setItems((current) =>
          current.map((entry) =>
            entry.id === item.id ? { ...entry, is_read: true } : entry,
          ),
        );
      } catch {
        /* non-blocking */
      } finally {
        setBusyId(null);
      }
    }
    if (item.action_url) openPath(navigation as never, item.action_url);
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title="Notifications"
        subtitle={
          busyId
            ? "Updating…"
            : unread
              ? `${unread} unread`
              : "You’re all caught up"
        }
        onBack={() => navigation.goBack()}
        right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable
              onPress={async () => {
                try {
                  const res = await registerExpoPushNotifications();
                  if (res.registered) toast.success("Push alerts enabled on this device");
                  else toast.info(res.reason || "Push setup skipped");
                } catch {
                  toast.error("Could not register device push");
                }
              }}
              accessibilityRole="button"
              accessibilityLabel="Enable device push notifications"
              hitSlop={6}
            >
              <Text style={styles.markAll}>Push</Text>
            </Pressable>
            {unread ? (
              <Pressable
                onPress={async () => {
                  try {
                    await markAllNotificationsRead();
                    list.setItems((current) =>
                      current.map((entry) => ({ ...entry, is_read: true })),
                    );
                    toast.success("All notifications marked read");
                  } catch {
                    toast.error("Could not update notifications");
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel="Mark all notifications read"
                hitSlop={6}
              >
                <Text style={styles.markAll}>Mark all</Text>
              </Pressable>
            ) : null}
          </View>
        }
      />

      {list.loading ? (
        <ListSkeleton rows={8} />
      ) : list.error ? (
        <ErrorState
          title="Notifications could not load"
          message={list.error}
          onRetry={list.reload}
        />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.sm,
            paddingBottom: 60,
          }}
          refreshing={list.refreshing}
          onRefresh={list.refresh}
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => open(item)}
              onLongPress={async () => {
                try {
                  await deleteNotification(item.id);
                  list.setItems((current) =>
                    current.filter((entry) => entry.id !== item.id),
                  );
                  toast.success("Notification deleted");
                } catch {
                  toast.error("Could not delete the notification");
                }
              }}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}. ${item.message}${item.is_read ? "" : ". Unread"}`}
              style={[styles.card, !item.is_read && styles.cardUnread]}
            >
              <View
                style={[
                  styles.icon,
                  !item.is_read && { backgroundColor: colors.primary[100] },
                ]}
              >
                <Ionicons
                  name={iconForType(item.type)}
                  size={17}
                  color={item.is_read ? colors.text.muted : colors.primary[700]}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Text
                    style={[
                      styles.title,
                      !item.is_read && { fontWeight: "800" },
                    ]}
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  {!item.is_read ? <View style={styles.dot} /> : null}
                </View>
                <Text style={styles.message} numberOfLines={3}>
                  {item.message}
                </Text>
                <Text style={styles.meta}>
                  {timeAgo(item.created_at)}
                  {item.type ? ` · ${item.type.replace(/_/g, " ")}` : ""}
                </Text>
              </View>
              <Pressable
                onPress={async () => {
                  try {
                    await archiveNotification(item.id);
                    list.setItems((current) =>
                      current.filter((entry) => entry.id !== item.id),
                    );
                  } catch {
                    toast.error("Could not archive the notification");
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel={`Archive ${item.title}`}
                hitSlop={6}
                style={{ padding: 4 }}
              >
                <Ionicons
                  name="archive-outline"
                  size={17}
                  color={colors.text.faint}
                />
              </Pressable>
            </Pressable>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="notifications-off-outline"
              title="No notifications yet"
              message="Order updates, payment confirmations and vendor replies will appear here."
              actionLabel="Browse products"
              onAction={() =>
                navigation.navigate("ProductList", {
                  title: "Shop all products",
                })
              }
            />
          }
          ListFooterComponent={
            list.loadingMore ? <InlineSpinner label="Loading more" /> : undefined
          }
        />
      )}
    </Screen>
  );
}

function iconForType(type?: string): keyof typeof Ionicons.glyphMap {
  switch ((type ?? "").toUpperCase()) {
    case "ORDER":
    case "ORDER_UPDATE":
      return "cube-outline";
    case "PAYMENT":
      return "card-outline";
    case "WALLET":
      return "wallet-outline";
    case "MESSAGE":
      return "chatbubble-ellipses-outline";
    case "PROMOTION":
      return "pricetag-outline";
    case "DELIVERY":
      return "bicycle-outline";
    default:
      return "notifications-outline";
  }
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  cardUnread: {
    borderColor: colors.primary[200],
    backgroundColor: colors.primary[50],
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.silver[100],
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.text.primary,
    flexShrink: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primary[600],
  },
  message: {
    ...typography.small,
    color: colors.text.secondary,
    lineHeight: 16,
  },
  meta: { ...typography.small, color: colors.text.faint },
  markAll: {
    ...typography.caption,
    color: colors.primary[700],
    fontWeight: "800",
  },
});
