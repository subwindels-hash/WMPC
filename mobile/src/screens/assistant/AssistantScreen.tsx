import React, { useCallback, useEffect, useRef, useState } from "react";
import {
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
import {
  AppHeader,
  Panel,
  Screen,
  SectionHeader,
} from "../../components/ui/Layout";
import { InlineSpinner } from "../../components/ui/Layout";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage, isNetworkError } from "../../api/client";
import {
  assistantTurn,
  confirmAssistantAction,
  resolveMobileAssistantRoute,
  type AssistantAction,
  type AssistantContentCard,
  type AssistantHistoryEntry,
  type AssistantTurn,
} from "../../services/assistant.service";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";

/**
 * Mobile entry point for the ONE platform assistant.
 *
 * The web search page and this screen render the same backend contract
 * (`/ai/assistant/turn`), so answers, prices, availability and permissions are
 * identical on both clients. The normal search bar remains the primary tool —
 * when the assistant is unavailable the screen hands the query to Search.
 */

type Props = NativeStackScreenProps<RootStackParamList, "Assistant"> & {
  /**
   * True when the screen is the root of a bottom tab instead of a pushed stack
   * screen: there is nothing to go back to, so no back arrow is rendered.
   */
  embedded?: boolean;
};

type Message =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; turn: AssistantTurn };

const STARTERS = [
  "Plumbers near me available today",
  "Show me the latest blog posts",
  "Where is the refund policy page?",
  "List all website categories",
];

function contentBadgeLabel(contentType: string): string {
  switch (contentType) {
    case "post":
      return "Blog Post";
    case "article":
      return "Help Article";
    case "category":
      return "Category";
    case "subcategory":
      return "Subcategory";
    case "tag":
      return "Topic Tag";
    case "link":
      return "Direct Link";
    case "navigation":
      return "Navigation";
    case "forum_discussion":
      return "Forum";
    case "vendor_store":
      return "Vendor Store";
    default:
      return "Website Page";
  }
}

function itemTitle(row: Record<string, unknown>): string {
  return String(row.title ?? row.name ?? row.serviceTitle ?? "Result");
}

function itemSubtitle(row: Record<string, unknown>): string {
  const price = row.price;
  const currency = String(row.currency ?? "NGN");
  const unit = row.priceUnit ? ` / ${String(row.priceUnit).toLowerCase()}` : "";
  const money =
    price == null
      ? "Price on request"
      : `${currency === "NGN" ? "₦" : `${currency} `}${Number(price).toLocaleString()}${unit}`;
  const location = row.location as { city?: string | null } | undefined;
  return [money, location?.city, row.verified ? "✓ Verified" : null]
    .filter(Boolean)
    .join(" · ");
}

export function AssistantScreen({ navigation, route, embedded = false }: Props) {
  const toast = useToast();
  const [input, setInput] = useState(route.params?.initialQuery ?? "");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || busy) return;
      setBusy(true);
      setError(null);
      const history: AssistantHistoryEntry[] = messages.slice(-12).map((entry) =>
        entry.role === "user"
          ? { role: "user", text: entry.text }
          : { role: "assistant", text: entry.turn.answer },
      );
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: "user", text: message },
      ]);
      setInput("");
      try {
        const turn = await assistantTurn({
          message,
          sessionId,
          history,
          context: {
            screen: (route.params?.screen as never) ?? "SEARCH",
            entityId: route.params?.entityId ?? null,
            query: message,
          },
        });
        if (turn.sessionId) setSessionId(turn.sessionId);
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: "assistant", turn },
        ]);
      } catch (err) {
        setError(
          isNetworkError(err)
            ? "The assistant is offline. Normal search still works."
            : apiErrorMessage(err, "The assistant is unavailable right now."),
        );
      } finally {
        setBusy(false);
        requestAnimationFrame(() => scrollRef.current?.scrollToEnd());
      }
    },
    [busy, messages, route.params?.entityId, route.params?.screen, sessionId],
  );

  useEffect(() => {
    const initial = route.params?.initialQuery?.trim();
    if (initial) void send(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function confirm(turn: AssistantTurn) {
    if (!turn.sessionId || !turn.messageId) return;
    setConfirming(`${turn.sessionId}:${turn.messageId}`);
    try {
      const result = await confirmAssistantAction(turn.sessionId, turn.messageId);
      toast.success(result.message ?? "Action confirmed");
      setMessages((prev) =>
        prev.map((entry) =>
          entry.role === "assistant" && entry.turn.messageId === turn.messageId
            ? {
                ...entry,
                turn: {
                  ...entry.turn,
                  pendingApproval: false,
                  requiresConfirmation: false,
                  answer: `${entry.turn.answer}\n\n${result.message ?? "Confirmed."}`,
                },
              }
            : entry,
        ),
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, "That action could not be completed"));
    } finally {
      setConfirming(null);
    }
  }

  function openItem(kind: "SERVICE" | "PROVIDER" | "PRODUCT", row: Record<string, unknown>) {
    const id = Number(row.id ?? row.vendorId);
    if (!Number.isSafeInteger(id) || id <= 0) return;
    if (kind === "SERVICE") navigation.navigate("ServiceListing", { id });
    else if (kind === "PROVIDER")
      navigation.navigate("VendorStore", {
        id: Number(row.vendorId ?? id),
        name: itemTitle(row),
      });
    else navigation.navigate("Product", { id });
  }

  function openWebsiteRoute(url: string | null | undefined, title?: string) {
    const target = resolveMobileAssistantRoute(url, title);
    if (!target) return;
    (navigation.navigate as unknown as (screen: string, params?: unknown) => void)(
      target.screen,
      target.params,
    );
  }

  function renderTurn(turn: AssistantTurn) {
    const contentCards: AssistantContentCard[] = Array.isArray(turn.contentResults)
      ? turn.contentResults
      : Array.isArray(turn.groups?.content)
        ? turn.groups.content
        : [];
    const groups: Array<{ key: "services" | "providers" | "products" | "bookings"; kind: "SERVICE" | "PROVIDER" | "PRODUCT" | "SERVICE"; label: string }> = [
      { key: "services", kind: "SERVICE", label: "Other services" },
      { key: "providers", kind: "PROVIDER", label: "Service providers" },
      { key: "products", kind: "PRODUCT", label: "Products" },
      { key: "bookings", kind: "SERVICE", label: "Your bookings" },
    ];
    return (
      <View style={styles.turn}>
        <View style={styles.turnHeader}>
          <Text style={styles.permission}>{turn.permission}</Text>
          {!turn.runtime.available ? (
            <Text style={styles.grounded}>grounded on live data</Text>
          ) : null}
        </View>
        <Text style={styles.answer}>{turn.answer}</Text>

        {turn.blocked ? (
          <View style={styles.blocked}>
            <Ionicons name="shield-outline" size={14} color="#9f1239" />
            <Text style={styles.blockedText}>
              Not permitted: {turn.blocked.reason}.
              {turn.blocked.escalated ? " Escalated to a human agent." : ""}
            </Text>
          </View>
        ) : null}

        {contentCards.length > 0 ? (
          <View style={{ marginTop: spacing.sm }}>
            <Text style={styles.groupLabel}>
              Website pages, posts & guides ({contentCards.length})
            </Text>
            {contentCards
              .filter(
                (card) =>
                  typeof card.url === "string" &&
                  card.url.startsWith("/") &&
                  !card.url.startsWith("//") &&
                  !card.url.startsWith("/api/"),
              )
              .map((card, index) => (
                <View key={`content-${card.url}-${index}`} style={styles.contentCard}>
                  <Pressable
                    onPress={() => openWebsiteRoute(card.url, card.title)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${card.title}`}
                    style={styles.contentCardMain}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={styles.contentBadgeRow}>
                        <Text style={styles.contentBadge}>
                          {contentBadgeLabel(card.contentType)}
                        </Text>
                        {card.publishedAt ? (
                          <Text style={styles.contentMeta}>
                            {String(card.publishedAt).slice(0, 10)}
                          </Text>
                        ) : null}
                      </View>
                      <Text numberOfLines={2} style={styles.resultTitle}>
                        {card.title}
                      </Text>
                      {card.description ? (
                        <Text numberOfLines={3} style={styles.resultSubtitle}>
                          {card.description}
                        </Text>
                      ) : null}
                      {card.category || card.author || card.requiresAuth ? (
                        <Text numberOfLines={1} style={styles.contentMeta}>
                          {[
                            card.category ? `Category: ${card.category}` : null,
                            card.author ? `By ${card.author}` : null,
                            card.requiresAuth ? "Sign-in required" : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      ) : null}
                      {card.navigationPath ? (
                        <Text numberOfLines={1} style={styles.contentNavPath}>
                          📍 {card.navigationPath}
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.text.faint} />
                  </Pressable>
                  {card.subcategories && card.subcategories.length > 0 ? (
                    <View style={styles.subcategoryRow}>
                      {card.subcategories.slice(0, 5).map((sub) => (
                        <Pressable
                          key={sub.url}
                          onPress={() => openWebsiteRoute(sub.url, sub.title)}
                          accessibilityRole="button"
                          style={styles.subcategoryChip}
                        >
                          <Text style={styles.subcategoryText}>{sub.title}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              ))}
          </View>
        ) : null}

        {groups.map(({ key, kind, label }) => {
          const rows = turn.groups?.[key];
          if (!Array.isArray(rows) || rows.length === 0) return null;
          return (
            <View key={key} style={{ marginTop: spacing.sm }}>
              <Text style={styles.groupLabel}>
                {label} ({rows.length})
              </Text>
              {rows.map((row, index) => (
                <Pressable
                  key={`${key}-${String(row.id ?? index)}`}
                  onPress={() => openItem(kind, row)}
                  accessibilityRole="button"
                  style={styles.resultRow}
                >
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={styles.resultTitle}>
                      {itemTitle(row)}
                    </Text>
                    <Text numberOfLines={2} style={styles.resultSubtitle}>
                      {itemSubtitle(row)}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.text.faint} />
                </Pressable>
              ))}
            </View>
          );
        })}

        {turn.actions.filter((action: AssistantAction) => action.label).length > 0 ? (
          <View style={styles.actions}>
            {turn.actions.map((action) => (
              <Pressable
                key={`${action.type}-${action.label}`}
                onPress={() => {
                  if (action.url) {
                    openWebsiteRoute(action.url, action.label);
                  } else if (action.type.startsWith("VIEW")) {
                    setInput(action.label);
                  }
                }}
                accessibilityRole="button"
                style={styles.actionChip}
              >
                <Text style={styles.actionText}>{action.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {turn.pendingApproval ? (
          <View style={styles.confirmBox}>
            <Text style={styles.confirmText}>
              This will make a real change on your account. Nothing has been executed yet.
            </Text>
            <Pressable
              onPress={() => confirm(turn)}
              disabled={confirming !== null}
              accessibilityRole="button"
              style={styles.confirmButton}
            >
              {confirming === `${turn.sessionId}:${turn.messageId}` ? (
                <InlineSpinner label="Confirming…" />
              ) : (
                <Text style={styles.confirmButtonText}>Confirm action</Text>
              )}
            </Pressable>
          </View>
        ) : null}

        <Pressable
          onPress={() => navigation.navigate("Search", { initialQuery: turn.fallbackSearch.query })}
          accessibilityRole="button"
          style={{ marginTop: spacing.sm }}
        >
          <Text style={styles.fallback}>Search normally instead</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title="WMPC assistant"
        onBack={
          !embedded && navigation.canGoBack() ? () => navigation.goBack() : undefined
        }
      />
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
      >
        {messages.length === 0 ? (
          <View style={{ padding: spacing.lg }}>
            <SectionHeader
              title="Ask about anything on WMPC"
              subtitle="Pages, blog posts, policies, categories, products, services, vendors and your account — answered from live platform data."
            />
            <View style={styles.starters}>
              {STARTERS.map((starter) => (
                <Pressable
                  key={starter}
                  onPress={() => void send(starter)}
                  accessibilityRole="button"
                  style={styles.starter}
                >
                  <Text style={styles.starterText}>{starter}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {messages.map((message) =>
          message.role === "user" ? (
            <View key={message.id} style={styles.userBubble}>
              <Text style={styles.userText}>{message.text}</Text>
            </View>
          ) : (
            <Panel key={message.id} style={{ margin: spacing.lg }}>
              {renderTurn(message.turn)}
            </Panel>
          ),
        )}

        {busy ? (
          <View style={{ padding: spacing.lg }}>
            <InlineSpinner label="Checking live listings…" />
          </View>
        ) : null}

        {error ? (
          <View style={styles.error}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              onPress={() => navigation.navigate("Search", { initialQuery: input })}
              accessibilityRole="button"
            >
              <Text style={styles.fallback}>Open search</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.composer}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask the WMPC assistant…"
          placeholderTextColor={colors.text.faint}
          maxLength={1000}
          multiline
          style={styles.input}
          accessibilityLabel="Ask the WMPC assistant"
        />
        <Pressable
          onPress={() => void send(input)}
          disabled={busy || !input.trim()}
          accessibilityRole="button"
          style={[styles.send, (!input.trim() || busy) && { opacity: 0.5 }]}
        >
          <Ionicons name="send" size={16} color="#fff" />
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  starters: { gap: spacing.sm, marginTop: spacing.md },
  starter: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  starterText: { ...typography.small, color: colors.text.secondary },
  userBubble: {
    alignSelf: "flex-end",
    maxWidth: "86%",
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    backgroundColor: colors.primary[600],
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  userText: { ...typography.body, color: "#fff" },
  turn: { gap: 4 },
  turnHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  permission: {
    ...typography.caption,
    color: colors.primary[700],
    fontWeight: "700",
    textTransform: "uppercase",
  },
  grounded: { ...typography.caption, color: colors.text.muted },
  answer: { ...typography.body, color: colors.text.primary, lineHeight: 21 },
  groupLabel: {
    ...typography.caption,
    color: colors.text.muted,
    fontWeight: "700",
    textTransform: "uppercase",
    marginBottom: 4,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: 6,
  },
  resultTitle: { ...typography.small, color: colors.text.primary, fontWeight: "700" },
  resultSubtitle: { ...typography.caption, color: colors.text.secondary },
  contentCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: 6,
    backgroundColor: colors.surface,
    gap: 6,
  },
  contentCardMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  contentBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  contentBadge: {
    ...typography.caption,
    color: colors.primary[700],
    fontWeight: "700",
    textTransform: "uppercase",
  },
  contentMeta: {
    ...typography.caption,
    color: colors.text.muted,
    marginTop: 2,
  },
  contentNavPath: {
    ...typography.caption,
    color: colors.text.secondary,
    marginTop: 2,
  },
  subcategoryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  subcategoryChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  subcategoryText: {
    ...typography.caption,
    color: colors.text.primary,
    fontWeight: "600",
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.sm },
  actionChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  actionText: { ...typography.caption, color: colors.text.secondary, fontWeight: "600" },
  confirmBox: {
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.accent[300],
    backgroundColor: colors.accent[50],
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: 6,
  },
  confirmText: { ...typography.caption, color: colors.accent[900] },
  confirmButton: {
    alignSelf: "flex-start",
    backgroundColor: colors.accent[600],
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  confirmButtonText: { ...typography.caption, color: "#fff", fontWeight: "700" },
  blocked: {
    flexDirection: "row",
    gap: 6,
    alignItems: "flex-start",
    backgroundColor: "#fff1f2",
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  blockedText: { ...typography.caption, color: "#9f1239", flex: 1 },
  fallback: {
    ...typography.caption,
    color: colors.primary[700],
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  error: { padding: spacing.lg, gap: 6 },
  errorText: { ...typography.small, color: "#b91c1c" },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    maxHeight: 110,
    ...typography.body,
    color: colors.text.primary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  send: {
    backgroundColor: colors.primary[600],
    borderRadius: radius.full,
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
});
