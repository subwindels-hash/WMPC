import React, { useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";

import {
  AppHeader,
  Screen,
  Panel,
  ListRow,
  SectionHeader,
} from "../../components/ui/Layout";
import { SearchInput } from "../../components/catalog/SearchInput";
import { categoryIcon } from "../../components/catalog/CategoryStrip";
import { ErrorState, EmptyState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { RefreshScrollView } from "../../components/ui/Layout";
import { ScreenFooter } from "../../components/footer/ScreenFooter";
import { useAsync } from "../../hooks/useAsync";
import { listCategories } from "../../services/catalog.service";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { ProductCategory } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "Categories">;

const DEPARTMENTS = [
  {
    label: "Deals & flash sales",
    icon: "flash-outline" as const,
    path: "/deals",
  },
  { label: "Live shopping", icon: "radio-outline" as const, path: "/live" },
  { label: "Food vendors", icon: "restaurant-outline" as const, path: "/food-vendors" },
  {
    label: "Stores & vendors",
    icon: "storefront-outline" as const,
    path: "/store",
  },
  {
    label: "Events & tickets",
    icon: "ticket-outline" as const,
    path: "/events",
  },
  { label: "Auctions", icon: "hammer-outline" as const, path: "/auctions" },
  { label: "Gift cards", icon: "gift-outline" as const, path: "/gift-cards" },
  {
    label: "Subscriptions",
    icon: "repeat-outline" as const,
    path: "/subscriptions",
  },
  {
    label: "Digital library",
    icon: "cloud-download-outline" as const,
    path: "/library",
  },
  { label: "Help Center", icon: "help-buoy-outline" as const, path: "/help" },
];

export function CategoriesScreen({ navigation }: Props) {
  const [query, setQuery] = useState("");
  const scrollRef = useRef<React.ElementRef<typeof RefreshScrollView>>(null);
  const { data, loading, refreshing, error, refresh, reload } = useAsync(
    listCategories,
    [],
  );

  const tree = useMemo(() => {
    const roots = (data ?? []).filter((category) => !category.parent_id);
    if (!query.trim()) return roots;
    const term = query.trim().toLowerCase();
    return roots
      .map((root) => ({
        ...root,
        children: (root.children ?? []).filter((child) =>
          child.name.toLowerCase().includes(term),
        ),
      }))
      .filter(
        (root) =>
          root.name.toLowerCase().includes(term) ||
          (root.children?.length ?? 0) > 0,
      );
  }, [data, query]);

  const departments = DEPARTMENTS.filter((item) =>
    item.label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <Screen edges={false}>
      <AppHeader
        title="Categories"
        subtitle="Shop by department"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        large
      >
        <View style={{ marginTop: spacing.sm }}>
          <SearchInput
            value={query}
            onChangeText={setQuery}
            onClear={() => setQuery("")}
            placeholder="Search categories"
          />
        </View>
      </AppHeader>

      {loading ? (
        <ListSkeleton rows={8} />
      ) : error ? (
        <ErrorState
          title="Categories could not load"
          message={error}
          onRetry={reload}
        />
      ) : (
        <RefreshScrollView
          ref={scrollRef}
          refreshing={refreshing}
          onRefresh={refresh}
          contentContainerStyle={{
            padding: spacing.lg,
            // The footer ends the scroll and must sit flush on the icon bar.
            paddingBottom: 0,
            gap: spacing.lg,
          }}
        >
          <View>
            <SectionHeader title="Marketplace departments" />
            <View style={styles.departments}>
              {departments.map((item) => (
                <Pressable
                  key={item.label}
                  onPress={() => {
                    if (item.path === "/deals")
                      return navigation.navigate("ProductList", {
                        deals: true,
                        title: item.label,
                      });
                    if (item.path === "/live")
                      return navigation.navigate("Live");
                    if (item.path === "/food-vendors")
                      return navigation.navigate("Food");
                    if (item.path === "/store")
                      return navigation.navigate("StoreList");
                    if (item.path === "/events")
                      return navigation.navigate("Events");
                    if (item.path === "/auctions")
                      return navigation.navigate("Auctions");
                    if (item.path === "/gift-cards")
                      return navigation.navigate("GiftCards");
                    if (item.path === "/subscriptions")
                      return navigation.navigate("Subscriptions");
                    if (item.path === "/library")
                      return navigation.navigate("Library");
                    return navigation.navigate("Help");
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  style={({ pressed }) => [
                    styles.department,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <View style={styles.departmentIcon}>
                    <Ionicons
                      name={item.icon}
                      size={19}
                      color={colors.primary[700]}
                    />
                  </View>
                  <Text style={styles.departmentLabel} numberOfLines={2}>
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View>
            <SectionHeader
              title="All categories"
              subtitle="Server-managed category tree"
            />
            {tree.length === 0 ? (
              <EmptyState
                icon="search-outline"
                title="No categories match your search"
                message="Try a different keyword, or browse everything in the catalogue."
                actionLabel="Browse all products"
                onAction={() =>
                  navigation.navigate("ProductList", {
                    title: "Shop all products",
                  })
                }
              />
            ) : (
              <View style={{ gap: spacing.md }}>
                {tree.map((category) => (
                  <CategoryBlock
                    key={category.id}
                    category={category}
                    onSelect={(selected) =>
                      navigation.navigate("ProductList", {
                        categoryId: selected.id,
                        title: selected.name,
                        categoryName: selected.name,
                      })
                    }
                  />
                ))}
              </View>
            )}
          </View>

          <ScreenFooter
            flush
            navigation={navigation}
            onBackToTop={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
            style={{ marginHorizontal: -spacing.lg, marginTop: spacing.sm }}
          />
        </RefreshScrollView>
      )}
    </Screen>
  );
}

function CategoryBlock({
  category,
  onSelect,
}: {
  category: ProductCategory;
  onSelect: (category: ProductCategory) => void;
}) {
  const [open, setOpen] = useState(false);
  const children = category.children ?? [];
  return (
    <Panel padded={false}>
      <Pressable
        onPress={() =>
          children.length ? setOpen((value) => !value) : onSelect(category)
        }
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${category.name}${children.length ? `, ${children.length} subcategories` : ""}`}
        style={styles.categoryHead}
      >
        <View style={styles.categoryIcon}>
          <Ionicons
            name={categoryIcon(category)}
            size={19}
            color={colors.primary[700]}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.categoryName}>{category.name}</Text>
          {children.length ? (
            <Text style={styles.categoryMeta}>
              {children.length} subcategories
            </Text>
          ) : (
            <Text style={styles.categoryMeta}>Browse products</Text>
          )}
        </View>
        {children.length ? (
          <Ionicons
            name={open ? "chevron-up" : "chevron-down"}
            size={18}
            color={colors.text.muted}
          />
        ) : (
          <Ionicons
            name="chevron-forward"
            size={18}
            color={colors.text.faint}
          />
        )}
      </Pressable>
      {open
        ? children.map((child, index) => (
            <ListRow
              key={child.id}
              icon="pricetag-outline"
              title={child.name}
              onPress={() => onSelect(child)}
              last={index === children.length - 1}
            />
          ))
        : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  departments: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  department: {
    width: "31.5%",
    minWidth: 96,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    alignItems: "center",
    gap: 6,
  },
  departmentIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
  },
  departmentLabel: {
    ...typography.small,
    fontWeight: "700",
    color: colors.text.primary,
    textAlign: "center",
  },
  categoryHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
  },
  categoryIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
  },
  categoryName: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  categoryMeta: { ...typography.small, color: colors.text.muted },
});
