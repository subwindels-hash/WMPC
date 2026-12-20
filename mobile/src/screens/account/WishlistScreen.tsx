import { Image } from "expo-image";
import React, { useState } from "react";
import {
  FlatList,
  Pressable,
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
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../components/feedback/Toast";
import {
  getWishlist,
  removeFromWishlist,
} from "../../services/account.service";
import { useAppSelector } from "../../store";
import { formatMoney, productImage } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { WishlistItem } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "Wishlist">;

export function WishlistScreen({ navigation }: Props) {
  const toast = useToast();
  const currency = useAppSelector((s) => s.prefs.currency);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [removing, setRemoving] = useState<number | null>(null);
  const { data, loading, error, reload, refreshing, refresh, setData } =
    useAsync(getWishlist, [], {
      skip: !isAuthenticated,
    });

  if (!isAuthenticated) {
    return (
      <Screen edges={false}>
        <AppHeader title="Wishlist" onBack={() => navigation.goBack()} />
        <EmptyState
          icon="heart-outline"
          title="Sign in to see your wishlist"
          message="Saved products and price-drop alerts live in your WMPC account."
          actionLabel="Sign in"
          onAction={() => navigation.navigate("Auth")}
        />
      </Screen>
    );
  }

  async function remove(item: WishlistItem) {
    setRemoving(item.product_id);
    try {
      await removeFromWishlist(item.product_id);
      setData(
        (data ?? []).filter((entry) => entry.product_id !== item.product_id),
      );
      toast.success("Removed from wishlist");
    } catch {
      toast.error("Could not remove this item");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title="Wishlist"
        subtitle={`${data?.length ?? 0} saved product(s)`}
        onBack={() => navigation.goBack()}
      />
      {loading ? (
        <ListSkeleton rows={6} />
      ) : error ? (
        <ErrorState
          title="Wishlist could not load"
          message={error}
          onRetry={reload}
        />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: 60,
          }}
          refreshing={refreshing}
          onRefresh={refresh}
          renderItem={({ item }) => {
            const product = item.product;
            const image = productImage(product ?? undefined);
            const price = Number(product?.display_price ?? product?.price ?? 0);
            return (
              <Pressable
                onPress={() =>
                  navigation.navigate("Product", { id: item.product_id })
                }
                accessibilityRole="button"
                accessibilityLabel={`Open ${product?.name ?? "saved product"}`}
                style={styles.card}
              >
                <View style={styles.image}>
                  {image ? (
                    <Image
                      source={{ uri: image }}
                      style={{ width: "100%", height: "100%" }}
                      contentFit="contain"
                    />
                  ) : (
                    <Ionicons
                      name="bag-handle-outline"
                      size={22}
                      color={colors.primary[300]}
                    />
                  )}
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.name} numberOfLines={2}>
                    {product?.name ?? "Product unavailable"}
                  </Text>
                  <Text style={styles.price}>
                    {formatMoney(price, currency)}
                  </Text>
                  {item.price_drop ? (
                    <Badge
                      label={`Price drop ${formatMoney(item.price_drop, currency)}`}
                      tone="success"
                    />
                  ) : null}
                  {product && Number(product.stock) <= 0 ? (
                    <Badge label="Out of stock" tone="danger" />
                  ) : null}
                </View>
                <Button
                  title=""
                  icon="trash-outline"
                  variant="ghost"
                  size="sm"
                  loading={removing === item.product_id}
                  onPress={() => remove(item)}
                  accessibilityLabel={`Remove ${product?.name ?? "item"} from wishlist`}
                />
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="heart-outline"
              title="Your wishlist is empty"
              message="Tap the heart on any product to save it here and get price-drop alerts."
              actionLabel="Browse products"
              onAction={() =>
                navigation.navigate("ProductList", {
                  title: "Shop all products",
                })
              }
            />
          }
          ListFooterComponent={loading ? <InlineSpinner /> : undefined}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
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
  image: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: colors.silver[50],
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  name: { ...typography.body, fontWeight: "600", color: colors.text.primary },
  price: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.primary[800],
  },
});
