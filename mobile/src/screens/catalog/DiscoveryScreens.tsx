import React from "react";
import { StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  AppHeader,
  Screen,
  SectionHeader,
  RefreshScrollView,
} from "../../components/ui/Layout";
import { ProductCard } from "../../components/catalog/ProductCard";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ProductSkeletonRow } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import {
  getPersonalizedRecommendations,
  getServerRecentlyViewed,
} from "../../services/catalog.service";
import { useAppSelector } from "../../store";
import { spacing } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";

type RecentlyProps = NativeStackScreenProps<
  RootStackParamList,
  "RecentlyViewed"
>;
type RecommendationsProps = NativeStackScreenProps<
  RootStackParamList,
  "Recommendations"
>;

export function RecentlyViewedScreen({ navigation }: RecentlyProps) {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    getServerRecentlyViewed,
    [],
    {
      skip: !isAuthenticated,
    },
  );

  return (
    <Screen edges={false}>
      <AppHeader
        title="Recently viewed"
        subtitle="Synced from your WMPC account"
        onBack={() => navigation.goBack()}
      />
      {!isAuthenticated ? (
        <EmptyState
          icon="time-outline"
          title="Sign in to sync recently viewed"
          message="Your browsing history follows your account across web and mobile."
          actionLabel="Sign in"
          onAction={() => navigation.navigate("Auth")}
        />
      ) : loading ? (
        <View style={{ padding: spacing.lg }}>
          <ProductSkeletonRow />
          <ProductSkeletonRow />
        </View>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          icon="time-outline"
          title="Nothing viewed yet"
          message="Products you open will appear here so you can pick up where you left off."
          actionLabel="Browse products"
          onAction={() =>
            navigation.navigate("ProductList", { title: "Shop all products" })
          }
        />
      ) : (
        <RefreshScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}
          refreshing={refreshing}
          onRefresh={refresh}
        >
          <View style={styles.grid}>
            {(data ?? []).map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                width="48%"
                onPress={() =>
                  navigation.navigate("Product", { id: product.id })
                }
              />
            ))}
          </View>
        </RefreshScrollView>
      )}
    </Screen>
  );
}

export function RecommendationsScreen({ navigation }: RecommendationsProps) {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const user = useAppSelector((s) => s.auth.user);
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    () => getPersonalizedRecommendations(30),
    [isAuthenticated],
    { skip: !isAuthenticated },
  );

  return (
    <Screen edges={false}>
      <AppHeader
        title="Picked for you"
        subtitle="Personalised by the WMPC recommendation service"
        onBack={() => navigation.goBack()}
      />
      {!isAuthenticated ? (
        <EmptyState
          icon="sparkles-outline"
          title="Sign in for recommendations"
          message="Recommendations use your orders, views and wishlist to surface products you may like."
          actionLabel="Sign in"
          onAction={() => navigation.navigate("Auth")}
        />
      ) : loading ? (
        <View style={{ padding: spacing.lg }}>
          <ProductSkeletonRow />
          <ProductSkeletonRow />
        </View>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          icon="sparkles-outline"
          title="No recommendations yet"
          message="Browse and save a few products — your picks will appear here."
          actionLabel="Browse products"
          onAction={() =>
            navigation.navigate("ProductList", { title: "Shop all products" })
          }
        />
      ) : (
        <RefreshScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}
          refreshing={refreshing}
          onRefresh={refresh}
        >
          <SectionHeader
            title={`Because you shop with WMPC${user?.firstName ? `, ${user.firstName}` : ""}`}
          />
          <View style={styles.grid}>
            {(data ?? []).map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                width="48%"
                onPress={() =>
                  navigation.navigate("Product", { id: product.id })
                }
              />
            ))}
          </View>
        </RefreshScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    justifyContent: "space-between",
  },
});
