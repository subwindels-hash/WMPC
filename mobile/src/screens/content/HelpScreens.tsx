import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import {
  AppHeader,
  Screen,
  Panel,
  ListRow,
  SectionHeader,
  Badge,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { SearchInput } from "../../components/catalog/SearchInput";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import {
  getFaqItems,
  listNigerianServices,
} from "../../services/content.service";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";

type HelpProps = NativeStackScreenProps<RootStackParamList, "Help">;
type ArticleProps = NativeStackScreenProps<RootStackParamList, "HelpArticle">;
type FaqProps = NativeStackScreenProps<RootStackParamList, "FAQ">;

const WEB_BASE = "https://wmpc.windels.com";

const TOPICS: {
  slug: string;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    description: "Create an account, verify it and set up delivery",
    icon: "rocket-outline",
  },
  {
    slug: "buying",
    title: "Buying on WMPC",
    description: "Search, wishlists, cart and checkout",
    icon: "bag-handle-outline",
  },
  {
    slug: "payments",
    title: "Payments & wallet",
    description: "Cards, wallet, gift cards and refunds",
    icon: "card-outline",
  },
  {
    slug: "delivery",
    title: "Delivery & tracking",
    description: "Shipping times, tracking numbers and drivers",
    icon: "bicycle-outline",
  },
  {
    slug: "returns",
    title: "Returns & refunds",
    description: "Start a return and track a refund",
    icon: "return-down-back-outline",
  },
  {
    slug: "selling",
    title: "Selling on WMPC",
    description: "Products, orders, settlements and payouts",
    icon: "storefront-outline",
  },
  {
    slug: "account",
    title: "Account & security",
    description: "Password, 2FA, devices and privacy",
    icon: "shield-checkmark-outline",
  },
  {
    slug: "food",
    title: "Food ordering",
    description: "Menus, kitchen requests and delivery",
    icon: "restaurant-outline",
  },
  {
    slug: "events-tickets",
    title: "Events & tickets",
    description: "Buying tickets and entry codes",
    icon: "ticket-outline",
  },
  {
    slug: "auctions",
    title: "Auctions",
    description: "Bidding, buy-now and paying for wins",
    icon: "hammer-outline",
  },
];

export async function openWebPath(path: string) {
  await WebBrowser.openBrowserAsync(
    `${WEB_BASE}${path.startsWith("/") ? path : `/${path}`}`,
  );
}

export function HelpScreen({ navigation }: HelpProps) {
  const [query, setQuery] = useState("");
  const faq = useAsync(getFaqItems, []);
  const topics = TOPICS.filter(
    (topic) =>
      topic.title.toLowerCase().includes(query.trim().toLowerCase()) ||
      topic.description.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <Screen edges={false}>
      <AppHeader
        title="Help Center"
        subtitle="Buying, selling, payments and delivery"
        onBack={() => navigation.goBack()}
      />
      <View
        style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}
      >
        <SearchInput
          value={query}
          onChangeText={setQuery}
          onClear={() => setQuery("")}
          placeholder="Search help topics"
          onSubmit={() =>
            navigation.navigate("HelpArticle", { slug: "search", title: query })
          }
        />
      </View>
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <SectionHeader title="Browse topics" />
          <View style={styles.topicGrid}>
            {topics.map((topic) => (
              <Pressable
                key={topic.slug}
                onPress={() =>
                  navigation.navigate("HelpArticle", {
                    slug: topic.slug,
                    title: topic.title,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={topic.title}
                style={styles.topic}
              >
                <View style={styles.topicIcon}>
                  <Ionicons
                    name={topic.icon}
                    size={19}
                    color={colors.primary[700]}
                  />
                </View>
                <Text style={styles.topicTitle}>{topic.title}</Text>
                <Text style={styles.topicBody} numberOfLines={2}>
                  {topic.description}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View>
          <SectionHeader
            title="Popular questions"
            actionLabel="All FAQs"
            onAction={() => navigation.navigate("FAQ")}
          />
          {faq.loading ? (
            <ListSkeleton rows={4} />
          ) : faq.error ? (
            <ErrorState message={faq.error} onRetry={faq.reload} />
          ) : (faq.data?.length ?? 0) === 0 ? (
            <Text style={styles.hint}>
              No published FAQs yet. Browse the topics above or contact support.
            </Text>
          ) : (
            <FaqList items={(faq.data ?? []).slice(0, 5)} />
          )}
        </View>

        <Panel padded={false}>
          <ListRow
            icon="chatbubble-ellipses-outline"
            title="Chat with support"
            subtitle="Live WMPC support conversation"
            onPress={() => navigation.navigate("Messages")}
          />
          <ListRow
            icon="mail-outline"
            title="Email support"
            subtitle="support@windels.com"
            onPress={() => void openWebPath("/contact")}
          />
          <ListRow
            icon="chatbox-ellipses-outline"
            title="My support tickets"
            onPress={() => navigation.navigate("SupportTickets")}
            last
          />
        </Panel>

        <Panel>
          <SectionHeader
            title="Nigeria services"
            subtitle="Airtime, data and bill payments"
          />
          <NigeriaServices />
        </Panel>

        <Text style={styles.hint}>
          The Help Center is shared with the WMPC website, so every guide here
          matches the web version.
        </Text>
      </ScrollView>
    </Screen>
  );
}

function NigeriaServices() {
  const services = useAsync(listNigerianServices, []);
  if (services.loading)
    return <Text style={styles.hint}>Loading services…</Text>;
  if (!services.data?.length) {
    return (
      <Text style={styles.hint}>No Nigeria services are published yet.</Text>
    );
  }
  return (
    <View style={styles.wrap}>
      {services.data.slice(0, 8).map((service) => (
        <Badge
          key={service.key ?? service.name}
          label={service.name}
          tone="neutral"
        />
      ))}
    </View>
  );
}

export function FaqList({
  items,
}: {
  items: { id?: number; question: string; answer: string }[];
}) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <View style={{ gap: spacing.sm }}>
      {items.map((item, index) => (
        <Pressable
          key={item.id ?? index}
          onPress={() => setOpen(open === index ? null : index)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open === index }}
          accessibilityLabel={item.question}
          style={styles.faq}
        >
          <View style={styles.faqHead}>
            <Text style={styles.faqQuestion}>{item.question}</Text>
            <Ionicons
              name={open === index ? "chevron-up" : "chevron-down"}
              size={16}
              color={colors.text.muted}
            />
          </View>
          {open === index ? (
            <Text style={styles.faqAnswer}>{item.answer}</Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

export function HelpArticleScreen({ navigation, route }: ArticleProps) {
  const { slug, title } = route.params;
  const url = `${WEB_BASE}/help/${slug}`;
  return (
    <Screen edges={false}>
      <AppHeader
        title={title ?? "Help article"}
        subtitle="Shared with the WMPC website"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
      >
        <Panel>
          <View
            style={{
              alignItems: "center",
              gap: spacing.sm,
              paddingVertical: spacing.md,
            }}
          >
            <View style={styles.articleIcon}>
              <Ionicons
                name="book-outline"
                size={26}
                color={colors.primary[700]}
              />
            </View>
            <Text style={styles.articleTitle}>{title ?? "Help article"}</Text>
            <Text style={styles.articleBody}>
              WMPC Help Center guides are authored and versioned on the website.
              Open this guide to read the current version — the same content the
              web app serves.
            </Text>
            <Badge label={url.replace("https://", "")} tone="neutral" />
          </View>
        </Panel>
        <Button
          title="Open this guide"
          onPress={() => void WebBrowser.openBrowserAsync(url)}
          icon="open-outline"
          size="lg"
        />
        <Button
          title="Browse all help topics"
          variant="secondary"
          onPress={() => navigation.navigate("Help")}
        />
        <Panel padded={false}>
          <ListRow
            icon="chatbubble-ellipses-outline"
            title="Still need help?"
            subtitle="Chat with WMPC support"
            onPress={() => navigation.navigate("Messages")}
            last
          />
        </Panel>
      </ScrollView>
    </Screen>
  );
}

export function FAQScreen({ navigation }: FaqProps) {
  const faq = useAsync(getFaqItems, []);
  return (
    <Screen edges={false}>
      <AppHeader
        title="Frequently asked questions"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}
      >
        {faq.loading ? (
          <ListSkeleton rows={8} />
        ) : faq.error ? (
          <ErrorState message={faq.error} onRetry={faq.reload} />
        ) : (faq.data?.length ?? 0) === 0 ? (
          <EmptyState
            icon="help-circle-outline"
            title="No FAQs published"
            message="WMPC has not published CMS FAQs yet. Browse the Help Center or contact support."
            actionLabel="Help Center"
            onAction={() => navigation.navigate("Help")}
          />
        ) : (
          <FaqList items={faq.data ?? []} />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topicGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  topic: {
    width: "48%",
    flexGrow: 1,
    minWidth: 140,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 4,
  },
  topicIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  topicTitle: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.text.primary,
  },
  topicBody: { ...typography.small, color: colors.text.muted, lineHeight: 15 },
  faq: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  faqHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  faqQuestion: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.text.primary,
    flex: 1,
  },
  faqAnswer: {
    ...typography.caption,
    color: colors.text.muted,
    lineHeight: 18,
  },
  hint: { ...typography.caption, color: colors.text.muted, lineHeight: 18 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  articleIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
  },
  articleTitle: {
    ...typography.subtitle,
    color: colors.text.primary,
    textAlign: "center",
  },
  articleBody: {
    ...typography.caption,
    color: colors.text.muted,
    textAlign: "center",
    lineHeight: 18,
  },
});
