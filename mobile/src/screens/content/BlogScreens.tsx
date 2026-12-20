import { Image } from "expo-image";
import React, { useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import {
  AppHeader,
  Screen,
  Badge,
  InlineSpinner,
  SectionHeader,
  Divider,
} from "../../components/ui/Layout";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { usePagedList } from "../../hooks/usePagedList";
import {
  getBlogPost,
  listBlogCategories,
  listBlogPosts,
} from "../../services/content.service";
import { formatDate, truncate } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { BlogPost } from "../../types";

type BlogProps = NativeStackScreenProps<RootStackParamList, "Blog">;
type PostProps = NativeStackScreenProps<RootStackParamList, "BlogPost">;

export function BlogScreen({ navigation }: BlogProps) {
  const [category, setCategory] = useState<string | undefined>();
  const categories = useAsync(listBlogCategories, []);
  const posts = usePagedList<BlogPost>(
    async (page) => {
      const result = await listBlogPosts(page, 10, category);
      return { items: result.posts, pagination: result.pagination };
    },
    [category],
  );

  return (
    <Screen edges={false}>
      <AppHeader
        title="WMPC Blog"
        subtitle="Guides, stories and marketplace news"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <Pressable
          onPress={() => setCategory(undefined)}
          style={[styles.chip, !category && styles.chipActive]}
        >
          <Text style={[styles.chipText, !category && styles.chipTextActive]}>
            All posts
          </Text>
        </Pressable>
        {(categories.data ?? []).map((item) => (
          <Pressable
            key={item.name}
            onPress={() => setCategory(item.slug ?? item.name)}
            style={[
              styles.chip,
              category === (item.slug ?? item.name) && styles.chipActive,
            ]}
          >
            <Text
              style={[
                styles.chipText,
                category === (item.slug ?? item.name) && styles.chipTextActive,
              ]}
            >
              {item.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {posts.loading ? (
        <ListSkeleton rows={6} />
      ) : posts.error ? (
        <ErrorState
          title="Articles could not load"
          message={posts.error}
          onRetry={posts.reload}
        />
      ) : (
        <FlatList
          data={posts.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: 60,
          }}
          refreshing={posts.refreshing}
          onRefresh={posts.refresh}
          onEndReached={posts.loadMore}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => (
            <PostCard
              post={item}
              onPress={() =>
                navigation.navigate("BlogPost", {
                  slug: item.slug,
                  title: item.title,
                })
              }
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="newspaper-outline"
              title="No articles yet"
              message="WMPC editorial publishes buying guides, vendor stories and marketplace updates here."
              actionLabel="Visit the Help Center"
              onAction={() => navigation.navigate("Help")}
            />
          }
          ListFooterComponent={
            posts.loadingMore ? (
              <InlineSpinner label="Loading more articles" />
            ) : undefined
          }
        />
      )}
    </Screen>
  );
}

function PostCard({ post, onPress }: { post: BlogPost; onPress: () => void }) {
  const image = post.cover_image_url ?? post.cover_image;
  const category =
    typeof post.category === "string" ? post.category : post.category?.name;
  const author =
    post.author && typeof post.author === "object"
      ? `${post.author.first_name ?? ""} ${post.author.last_name ?? ""}`.trim()
      : undefined;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Read ${post.title}`}
      style={styles.card}
    >
      <View style={styles.cover}>
        {image ? (
          <Image
            source={{ uri: image }}
            style={{ width: "100%", height: "100%" }}
            contentFit="cover"
          />
        ) : (
          <Ionicons
            name="newspaper-outline"
            size={28}
            color={colors.primary[300]}
          />
        )}
      </View>
      <View style={{ padding: spacing.md, gap: 4 }}>
        {category ? <Badge label={category} tone="primary" /> : null}
        <Text style={styles.title} numberOfLines={2}>
          {post.title}
        </Text>
        {post.excerpt ? (
          <Text style={styles.excerpt} numberOfLines={2}>
            {truncate(post.excerpt, 150)}
          </Text>
        ) : null}
        <Text style={styles.meta}>
          {formatDate(post.published_at ?? post.created_at)}
          {author ? ` · ${author}` : ""}
          {post.read_time_minutes
            ? ` · ${post.read_time_minutes} min read`
            : ""}
        </Text>
      </View>
    </Pressable>
  );
}

export function BlogPostScreen({ navigation, route }: PostProps) {
  const { data, loading, error, reload } = useAsync(
    () => getBlogPost(route.params.slug),
    [route.params.slug],
  );
  const image = data?.cover_image_url ?? data?.cover_image;

  if (loading) {
    return (
      <Screen edges={false}>
        <AppHeader
          title={route.params.title ?? "Article"}
          onBack={() => navigation.goBack()}
        />
        <ListSkeleton rows={8} />
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen edges={false}>
        <AppHeader title="Article" onBack={() => navigation.goBack()} />
        <ErrorState
          title="Article could not load"
          message={error ?? "This article is not available."}
          onRetry={reload}
        />
      </Screen>
    );
  }

  return (
    <Screen edges={false}>
      <AppHeader title="WMPC Blog" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        {image ? (
          <Image
            source={{ uri: image }}
            style={styles.hero}
            contentFit="cover"
          />
        ) : null}
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <Text style={styles.articleTitle}>{data.title}</Text>
          <Text style={styles.meta}>
            {formatDate(data.published_at ?? data.created_at)}
            {data.read_time_minutes
              ? ` · ${data.read_time_minutes} min read`
              : ""}
          </Text>
          <Divider />
          {data.excerpt ? (
            <Text style={styles.lead}>{data.excerpt}</Text>
          ) : null}
          <Text style={styles.body}>
            {stripHtml(data.content) ||
              "The full article text has not been published for this post yet. Check back soon, or explore the Help Center for buying and selling guides."}
          </Text>
          <Divider />
          <SectionHeader title="Keep exploring" />
          <Pressable
            onPress={() => navigation.navigate("Help")}
            style={styles.linkRow}
            accessibilityRole="link"
          >
            <Ionicons
              name="help-buoy-outline"
              size={18}
              color={colors.primary[700]}
            />
            <Text style={styles.linkText}>Help Center</Text>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.text.faint}
            />
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate("FAQ")}
            style={styles.linkRow}
            accessibilityRole="link"
          >
            <Ionicons
              name="chatbubbles-outline"
              size={18}
              color={colors.primary[700]}
            />
            <Text style={styles.linkText}>Frequently asked questions</Text>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.text.faint}
            />
          </Pressable>
        </View>
      </ScrollView>
    </Screen>
  );
}

function stripHtml(input?: string | null): string {
  if (!input) return "";
  return input
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|li|div)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const styles = StyleSheet.create({
  chips: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  chipActive: {
    backgroundColor: colors.chrome[900],
    borderColor: colors.chrome[900],
  },
  chipText: {
    ...typography.caption,
    color: colors.text.secondary,
    fontWeight: "600",
  },
  chipTextActive: { color: "#ffffff" },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: "hidden",
    ...shadows.card,
  },
  cover: {
    height: 148,
    backgroundColor: colors.silver[50],
    alignItems: "center",
    justifyContent: "center",
  },
  title: { ...typography.subtitle, color: colors.text.primary },
  excerpt: { ...typography.caption, color: colors.text.muted, lineHeight: 17 },
  meta: { ...typography.small, color: colors.text.faint },
  hero: { width: "100%", height: 210, backgroundColor: colors.silver[50] },
  articleTitle: { ...typography.display, color: colors.text.primary },
  lead: {
    ...typography.subtitle,
    color: colors.text.secondary,
    lineHeight: 22,
  },
  body: { ...typography.body, color: colors.text.secondary, lineHeight: 23 },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  linkText: {
    ...typography.body,
    color: colors.text.primary,
    flex: 1,
    fontWeight: "600",
  },
});
