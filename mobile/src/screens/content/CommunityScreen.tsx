import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AppHeader, Badge, Panel, Screen, SectionHeader } from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { EmptyState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import { useAppSelector } from "../../store";
import { formatDate } from "../../theme/format";
import { colors, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import {
  createCommunityPost,
  getCommunityMembers,
  getCommunityPosts,
  joinCommunity,
} from "../../services/parity.service";

type Props = NativeStackScreenProps<RootStackParamList, "Community">;

// ============================================================================
// Community screen (/communities/:id parity): members, posts, join and post.
// Same backend contract as the web community page.
// ============================================================================

export function CommunityScreen({ route }: Props) {
  const { id } = route.params;
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  const members = useAsync(() => getCommunityMembers(id), [id]);
  const posts = useAsync(() => getCommunityPosts(id), [id]);

  async function handleJoin() {
    setBusy(true);
    try {
      await joinCommunity(id);
      toast.show("Joined the community", "success");
      members.reload();
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handlePost() {
    if (body.trim().length < 2) {
      toast.show("Write something first", "error");
      return;
    }
    setBusy(true);
    try {
      await createCommunityPost(id, body.trim());
      setBody("");
      toast.show("Posted", "success");
      posts.reload();
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader title="Community" />
      <ScrollView contentContainerStyle={styles.content}>
        <SectionHeader title="Members" subtitle={`${members.data?.length ?? 0} in this community`} />
        {members.loading && !members.data ? (
          <ListSkeleton rows={3} />
        ) : (members.data?.length ?? 0) === 0 ? (
          <EmptyState title="No members yet" message="Be the first to join this community." />
        ) : (
          <Panel>
            {members.data!.map((member) => (
              <View key={member.user_id} style={styles.memberRow}>
                <Text style={styles.memberName}>Member #{member.user_id}</Text>
                <Badge label={member.role} />
              </View>
            ))}
          </Panel>
        )}

        {isAuthenticated ? (
          <View style={styles.actions}>
            <Button title={busy ? "Working…" : "Join community"} onPress={handleJoin} variant="secondary" />
          </View>
        ) : (
          <EmptyState title="Sign in to join" message="Membership and posting require an account." />
        )}

        <SectionHeader title="Discussion" />
        {posts.loading && !posts.data ? (
          <ListSkeleton rows={3} />
        ) : (posts.data?.length ?? 0) === 0 ? (
          <EmptyState title="No posts yet" message="Start the conversation." />
        ) : (
          posts.data!.map((post) => (
            <Panel key={post.id} style={styles.post}>
              <View style={styles.postHeader}>
                <Text style={styles.postAuthor}>#{post.author_id}</Text>
                {post.is_pinned ? <Badge label="Pinned" /> : null}
                <Text style={styles.postDate}>{formatDate(post.created_at)}</Text>
              </View>
              <Text style={styles.postBody}>{post.body}</Text>
            </Panel>
          ))
        )}

        {isAuthenticated ? (
          <Panel style={styles.composer}>
            <Input
              label="Add a post"
              value={body}
              onChangeText={setBody}
              placeholder="Share something with the community"
              multiline
            />
            <Button title={busy ? "Posting…" : "Post"} onPress={handlePost} disabled={busy} />
          </Panel>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  memberRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.xs,
  },
  memberName: { ...typography.body, color: colors.text.primary },
  actions: { flexDirection: "row", gap: spacing.sm },
  post: { marginBottom: spacing.sm },
  postHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.xs },
  postAuthor: { ...typography.label, color: colors.text.primary },
  postDate: { ...typography.caption, color: colors.text.muted, marginLeft: "auto" },
  postBody: { ...typography.body, color: colors.text.primary },
  composer: { gap: spacing.sm },
});
