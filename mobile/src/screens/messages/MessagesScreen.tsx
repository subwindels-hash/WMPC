import React, { useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { ScrollViewInstance } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppHeader, Screen, Badge } from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useRealtimeRefresh } from "../../realtime/useRealtimeRefresh";
import { isRealtimeConnected } from "../../realtime/connection";
import { useToast } from "../../components/feedback/Toast";
import {
  getConversationMessages,
  getConversations,
  markConversationRead,
  sendMessage,
  startSupportConversation,
} from "../../services/account.service";
import { useAppSelector } from "../../store";
import { timeAgo, initials } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { ChatConversation } from "../../types";

type MessagesProps = NativeStackScreenProps<RootStackParamList, "Messages">;
type ChatProps = NativeStackScreenProps<RootStackParamList, "Chat">;

export function MessagesScreen({ navigation }: MessagesProps) {
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    getConversations,
    [],
    {
      skip: !isAuthenticated,
    },
  );
  useRealtimeRefresh(refresh, (event) => event.eventType === "realtime.reconcile" || event.eventType.startsWith("message."));
  const [starting, setStarting] = useState(false);

  if (!isAuthenticated) {
    return (
      <Screen edges={false}>
        <AppHeader title="Messages" onBack={() => navigation.goBack()} />
        <EmptyState
          icon="chatbubbles-outline"
          title="Sign in to message vendors"
          message="Vendor conversations and WMPC support chats are tied to your account."
          actionLabel="Sign in"
          onAction={() => navigation.navigate("Auth")}
        />
      </Screen>
    );
  }

  async function openSupport() {
    setStarting(true);
    try {
      const conversation = await startSupportConversation("Support chat");
      navigation.navigate("Chat", {
        conversationId: conversation.id,
        title: "WMPC support",
      });
    } catch {
      toast.error("Could not open support chat");
    } finally {
      setStarting(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title="Messages"
        subtitle="Vendors and WMPC support"
        onBack={() => navigation.goBack()}
        right={<Badge label="Live chat" tone="primary" />}
      />
      <View
        style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}
      >
        <Button
          title="Chat with WMPC support"
          variant="secondary"
          icon="headset-outline"
          onPress={openSupport}
          loading={starting}
        />
      </View>
      {loading ? (
        <ListSkeleton rows={6} />
      ) : error ? (
        <ErrorState
          title="Messages could not load"
          message={error}
          onRetry={reload}
        />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.sm,
            paddingBottom: 60,
          }}
          refreshing={refreshing}
          onRefresh={refresh}
          renderItem={({ item }) => (
            <ConversationRow
              conversation={item}
              onPress={() =>
                navigation.navigate("Chat", {
                  conversationId: item.id,
                  title: conversationTitle(item),
                })
              }
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="chatbubbles-outline"
              title="No conversations yet"
              message="Message a vendor from their store page, or start a support chat above."
              actionLabel="Browse stores"
              onAction={() => navigation.navigate("StoreList")}
            />
          }
        />
      )}
    </Screen>
  );
}

function conversationTitle(conversation: ChatConversation): string {
  if (conversation.type === "SUPPORT") return "WMPC support";
  if (conversation.vendor?.vendor_profile?.business_name)
    return conversation.vendor.vendor_profile.business_name;
  if (conversation.subject) return conversation.subject;
  const other = conversation.participants?.find(
    (participant) => participant.user,
  );
  return other?.user
    ? `${other.user.first_name ?? ""} ${other.user.last_name ?? ""}`.trim()
    : "Conversation";
}

function ConversationRow({
  conversation,
  onPress,
}: {
  conversation: ChatConversation;
  onPress: () => void;
}) {
  const title = conversationTitle(conversation);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}${conversation.unread_count ? `, ${conversation.unread_count} unread` : ""}`}
      style={styles.conversation}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>
          {initials(title.split(" ")[0], title.split(" ")[1], "W")}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={styles.conversationTitle} numberOfLines={1}>
            {title}
          </Text>
          {conversation.unread_count ? (
            <Badge label={String(conversation.unread_count)} tone="primary" />
          ) : null}
        </View>
        <Text style={styles.preview} numberOfLines={1}>
          {conversation.last_message?.content ?? "No messages yet"}
        </Text>
        <Text style={styles.time}>
          {timeAgo(
            conversation.last_message_at ??
              conversation.last_message?.created_at,
          )}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.text.faint} />
    </Pressable>
  );
}

export function ChatScreen({ navigation, route }: ChatProps) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const user = useAppSelector((s) => s.auth.user);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [local, setLocal] = useState<
    { id: number; sender_id: number; content: string; created_at: string }[]
  >([]);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { data, loading, error, reload, refresh } = useAsync(
    () => getConversationMessages(route.params.conversationId),
    [route.params.conversationId],
  );
  useRealtimeRefresh(refresh, (event) =>
    event.eventType === "realtime.reconcile" ||
    (event.eventType.startsWith("message.") && event.entityId === route.params.conversationId),
  );

  useEffect(() => {
    void markConversationRead(route.params.conversationId).catch(
      () => undefined,
    );
    // Fallback only: while the realtime socket is connected, message pushes
    // refresh this thread, so the timer fires only during socket outages.
    const timer = setInterval(() => {
      if (!isRealtimeConnected()) void refresh();
    }, 15000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params.conversationId]);

  const messages = Array.from(new Map([...(data ?? []), ...local].map((message) => [message.id, message])).values());

  async function send() {
    const content = draft.trim();
    if (!content) return;
    setSending(true);
    try {
      const created = await sendMessage(route.params.conversationId, content);
      setLocal((current) => [...current, created]);
      setDraft("");
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    } catch {
      toast.error("Message could not be sent");
    } finally {
      setSending(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen edges={false}>
        <AppHeader
          title={route.params.title ?? "Conversation"}
          subtitle="WMPC messages"
          onBack={() => navigation.goBack()}
        />
        {loading ? (
          <ListSkeleton rows={6} />
        ) : error ? (
          <ErrorState
            title="Conversation could not load"
            message={error}
            onRetry={reload}
          />
        ) : (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={{
              padding: spacing.lg,
              gap: spacing.sm,
              paddingBottom: 20,
            }}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() =>
              scrollRef.current?.scrollToEnd({ animated: false })
            }
          >
            {messages.length === 0 ? (
              <Text style={styles.emptyChat}>
                No messages yet. Say hello to start the conversation.
              </Text>
            ) : null}
            {messages.map((message) => {
              const mine = message.sender_id === user?.id;
              return (
                <View
                  key={`${message.id}-${message.created_at}`}
                  style={[
                    styles.bubbleRow,
                    mine && { justifyContent: "flex-end" },
                  ]}
                >
                  <View
                    style={[
                      styles.bubble,
                      mine ? styles.bubbleMine : styles.bubbleTheirs,
                    ]}
                  >
                    <Text
                      style={[styles.bubbleText, mine && { color: "#ffffff" }]}
                    >
                      {message.content}
                    </Text>
                    <Text
                      style={[
                        styles.bubbleTime,
                        mine && { color: "rgba(255,255,255,0.7)" },
                      ]}
                    >
                      {timeAgo(message.created_at)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}
        <View
          style={[
            styles.composer,
            { paddingBottom: insets.bottom + spacing.sm },
          ]}
        >
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message…"
            placeholderTextColor={colors.text.faint}
            style={styles.input}
            multiline
            maxLength={2000}
            accessibilityLabel="Message text"
          />
          <Pressable
            onPress={send}
            disabled={sending || !draft.trim()}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            style={[
              styles.send,
              (!draft.trim() || sending) && { opacity: 0.45 },
            ]}
          >
            <Ionicons name="send" size={18} color="#ffffff" />
          </Pressable>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  conversation: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.primary[800],
  },
  conversationTitle: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
    flexShrink: 1,
  },
  preview: { ...typography.small, color: colors.text.muted },
  time: { ...typography.small, color: colors.text.faint },
  bubbleRow: { flexDirection: "row" },
  bubble: {
    maxWidth: "82%",
    padding: spacing.md,
    borderRadius: radius.lg,
    gap: 2,
  },
  bubbleMine: {
    backgroundColor: colors.primary[600],
    borderBottomRightRadius: radius.xs,
  },
  bubbleTheirs: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: radius.xs,
  },
  bubbleText: {
    ...typography.body,
    color: colors.text.primary,
    lineHeight: 20,
  },
  bubbleTime: {
    ...typography.small,
    color: colors.text.faint,
    alignSelf: "flex-end",
  },
  emptyChat: {
    ...typography.caption,
    color: colors.text.muted,
    textAlign: "center",
    marginTop: spacing.xxl,
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 42,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    ...typography.body,
    color: colors.text.primary,
  },
  send: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primary[600],
    alignItems: "center",
    justifyContent: "center",
  },
});
