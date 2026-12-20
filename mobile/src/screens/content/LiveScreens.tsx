import { Image } from "expo-image";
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
import { useVideoPlayer, VideoView } from "expo-video";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import {
  AppHeader,
  Screen,
  Badge,
  Panel,
  ListRow,
  InlineSpinner,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import { useToast } from "../../components/feedback/Toast";
import {
  getLiveChat,
  getLiveStream,
  postLiveChat,
} from "../../services/content.service";
import { listLiveStreams } from "../../services/catalog.service";
import { listVendorProducts } from "../../services/catalog.service";
import { ProductRail } from "../../components/catalog/ProductRail";
import { formatDate } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { Product } from "../../types";

type ListProps = NativeStackScreenProps<RootStackParamList, "Live">;
type PlayerProps = NativeStackScreenProps<RootStackParamList, "LivePlayer">;

export function LiveScreen({ navigation }: ListProps) {
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    () => listLiveStreams(20),
    [],
  );
  const live = (data ?? []).filter((stream) => stream.status === "LIVE");
  const upcoming = (data ?? []).filter((stream) => stream.status !== "LIVE");

  return (
    <Screen edges={false}>
      <AppHeader
        title="WMPC Live"
        subtitle="Watch vendors sell in real time"
        onBack={() => navigation.goBack()}
      />
      {loading ? (
        <ListSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <FlatList
          data={[...live, ...upcoming]}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: 60,
          }}
          refreshing={refreshing}
          onRefresh={refresh}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => navigation.navigate("LivePlayer", { id: item.id })}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}, ${item.status === "LIVE" ? "live now" : "replay"}`}
              style={styles.card}
            >
              <View style={styles.thumb}>
                {item.thumbnail_url ? (
                  <Image
                    source={{ uri: item.thumbnail_url }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="cover"
                  />
                ) : (
                  <Ionicons name="radio-outline" size={28} color="#ffffff" />
                )}
                <View style={styles.thumbOverlay} />
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor:
                        item.status === "LIVE"
                          ? colors.live
                          : "rgba(19,26,34,0.75)",
                    },
                  ]}
                >
                  <Text style={styles.statusText}>
                    {item.status === "LIVE" ? "● LIVE" : item.status}
                  </Text>
                </View>
                {item.viewer_count ? (
                  <View style={styles.viewers}>
                    <Ionicons name="eye-outline" size={12} color="#fff" />
                    <Text style={styles.viewersText}>{item.viewer_count}</Text>
                  </View>
                ) : null}
              </View>
              <View style={{ padding: spacing.md, gap: 3 }}>
                <Text style={styles.title} numberOfLines={2}>
                  {item.title}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {item.vendor?.vendor_profile?.business_name ?? "WMPC vendor"}
                  {item.started_at
                    ? ` · started ${formatDate(item.started_at)}`
                    : ""}
                </Text>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="radio-outline"
              title="No live shows right now"
              message="When a vendor goes live, the show appears here and on the home screen. Check back soon."
              actionLabel="Browse products"
              onAction={() =>
                navigation.navigate("ProductList", {
                  title: "Shop all products",
                })
              }
            />
          }
        />
      )}
    </Screen>
  );
}

function LiveVideoPlayer({
  source,
  shouldPlay,
  onError,
}: {
  source: string;
  shouldPlay: boolean;
  onError: () => void;
}) {
  const player = useVideoPlayer({ uri: source }, (instance) => {
    instance.loop = false;
    if (shouldPlay) instance.play();
  });

  useEffect(() => {
    const subscription = player.addListener("statusChange", ({ status }) => {
      if (status === "error") onError();
    });
    return () => subscription.remove();
  }, [player, onError]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      nativeControls
      contentFit="contain"
    />
  );
}

export function LivePlayerScreen({ navigation, route }: PlayerProps) {
  const { id } = route.params;
  const toast = useToast();
  const guard = useAuthGuard();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);

  const stream = useAsync(() => getLiveStream(id), [id]);
  const chat = useAsync(() => getLiveChat(id), [id]);

  useEffect(() => {
    if (!stream.data?.vendor?.id) return;
    listVendorProducts(Number(stream.data.vendor.id), 1, 8)
      .then((result) => setProducts(result.items))
      .catch(() => setProducts([]));
  }, [stream.data?.vendor?.id]);

  useEffect(() => {
    const timer = setInterval(() => void chat.refresh(), 12000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function send() {
    if (!guard("join the live chat")) return;
    const message = draft.trim();
    if (!message) return;
    setSending(true);
    try {
      await postLiveChat(id, message);
      setDraft("");
      await chat.refresh();
    } catch {
      toast.error("Message could not be sent");
    } finally {
      setSending(false);
    }
  }

  if (stream.loading) {
    return (
      <Screen edges={false}>
        <AppHeader title="Live" onBack={() => navigation.goBack()} />
        <ListSkeleton rows={6} />
      </Screen>
    );
  }
  if (stream.error || !stream.data) {
    return (
      <Screen edges={false}>
        <AppHeader title="Live" onBack={() => navigation.goBack()} />
        <ErrorState
          message={stream.error ?? "This live show has ended"}
          onRetry={stream.reload}
        />
      </Screen>
    );
  }

  const data = stream.data;
  const source = data.hls_url ?? data.playback_url;
  const shouldPlay = data.status === "LIVE";

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen edges={false}>
        <AppHeader
          title={data.title}
          subtitle={
            data.status === "LIVE"
              ? `${data.viewer_count} watching`
              : data.status
          }
          onBack={() => navigation.goBack()}
        />
        <ScrollView
          contentContainerStyle={{ paddingBottom: 20 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.player}>
            {source ? (
              <LiveVideoPlayer
                source={source}
                shouldPlay={shouldPlay}
                onError={() =>
                  toast.info(
                    "The stream could not be played — it may have ended.",
                  )
                }
              />
            ) : (
              <View style={styles.playerFallback}>
                <Ionicons name="radio-outline" size={44} color="#ffffff" />
                <Text style={styles.playerText}>
                  The stream has not started broadcasting yet.
                </Text>
                {data.status === "LIVE" ? (
                  <Badge label="LIVE" tone="danger" />
                ) : null}
              </View>
            )}
          </View>

          <View style={{ padding: spacing.lg, gap: spacing.lg }}>
            <Panel>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.sm,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{data.title}</Text>
                  <Text style={styles.meta}>
                    {data.vendor?.vendor_profile?.business_name ??
                      "WMPC vendor"}{" "}
                    · {data.viewer_count} watching
                  </Text>
                </View>
                <Button
                  title="Store"
                  size="sm"
                  variant="secondary"
                  disabled={!data.vendor?.id}
                  onPress={() =>
                    data.vendor?.id &&
                    navigation.navigate("VendorStore", {
                      id: Number(data.vendor.id),
                      name: data.vendor.vendor_profile?.business_name,
                    })
                  }
                />
              </View>
              {data.description ? (
                <Text style={styles.description}>{data.description}</Text>
              ) : null}
            </Panel>

            {products.length ? (
              <View style={{ marginHorizontal: -spacing.lg }}>
                <Text
                  style={[styles.section, { paddingHorizontal: spacing.lg }]}
                >
                  Products in this show
                </Text>
                <ProductRail
                  products={products}
                  onSelect={(product) =>
                    navigation.navigate("Product", { id: product.id })
                  }
                />
              </View>
            ) : null}

            <Panel padded={false}>
              <View style={styles.chatHead}>
                <Text style={styles.section}>Live chat</Text>
                {chat.refreshing ? <InlineSpinner /> : null}
              </View>
              <View
                style={{ padding: spacing.md, gap: spacing.sm, minHeight: 160 }}
              >
                {(chat.data ?? []).length === 0 ? (
                  <Text style={styles.meta}>
                    No chat messages yet — be the first to say hello.
                  </Text>
                ) : (
                  (chat.data ?? []).slice(-30).map((message) => (
                    <View
                      key={`${message.id}-${message.created_at}`}
                      style={styles.chatRow}
                    >
                      <Text style={styles.chatUser}>
                        {message.user ?? "Viewer"}
                      </Text>
                      <Text style={styles.chatMessage}>{message.message}</Text>
                    </View>
                  ))
                )}
              </View>
              <View style={styles.composer}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="Say something…"
                  placeholderTextColor={colors.text.faint}
                  style={styles.input}
                  maxLength={300}
                  accessibilityLabel="Live chat message"
                />
                <Pressable
                  onPress={send}
                  disabled={sending || !draft.trim()}
                  accessibilityRole="button"
                  accessibilityLabel="Send live chat message"
                  style={[
                    styles.send,
                    (!draft.trim() || sending) && { opacity: 0.45 },
                  ]}
                >
                  <Ionicons name="send" size={16} color="#fff" />
                </Pressable>
              </View>
            </Panel>

            <Panel padded={false}>
              <ListRow
                icon="information-circle-outline"
                title="Live shopping"
                subtitle="Prices and stock are the marketplace's live values"
                chevron={false}
                last
              />
            </Panel>
          </View>
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    ...shadows.card,
  },
  thumb: {
    height: 170,
    backgroundColor: colors.chrome[900],
    alignItems: "center",
    justifyContent: "center",
  },
  thumbOverlay: {
    position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(19,26,34,0.25)",
  },
  statusPill: {
    position: "absolute",
    top: spacing.sm,
    left: spacing.sm,
    borderRadius: radius.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  statusText: { color: "#fff", fontSize: 9, fontWeight: "800" },
  viewers: {
    position: "absolute",
    bottom: spacing.sm,
    right: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(19,26,34,0.7)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.xs,
  },
  viewersText: { color: "#fff", fontSize: 9, fontWeight: "700" },
  title: { ...typography.subtitle, color: colors.text.primary },
  meta: { ...typography.small, color: colors.text.muted },
  player: { height: 230, backgroundColor: "#0b0f14" },
  playerFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    padding: spacing.lg,
  },
  playerText: { ...typography.caption, color: "#ffffff", textAlign: "center" },
  description: {
    ...typography.caption,
    color: colors.text.muted,
    lineHeight: 18,
    marginTop: spacing.sm,
  },
  section: {
    ...typography.body,
    fontWeight: "800",
    color: colors.text.primary,
  },
  chatHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  chatRow: { flexDirection: "row", gap: 6, alignItems: "baseline" },
  chatUser: {
    ...typography.small,
    fontWeight: "800",
    color: colors.primary[800],
  },
  chatMessage: { ...typography.caption, color: colors.text.secondary, flex: 1 },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    height: 38,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    ...typography.caption,
    color: colors.text.primary,
  },
  send: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary[600],
    alignItems: "center",
    justifyContent: "center",
  },
});
