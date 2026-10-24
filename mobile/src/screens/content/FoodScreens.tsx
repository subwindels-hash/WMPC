import { Image } from "expo-image";
import React, { useMemo, useState } from "react";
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
  Panel,
  SectionHeader,
  InlineSpinner,
  ListRow,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { SearchInput } from "../../components/catalog/SearchInput";
import { TextArea } from "../../components/ui/Input";
import { BottomSheet } from "../../components/ui/Sheet";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../components/feedback/Toast";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import {
  getVendorMenu,
  listFoodVendors,
  requestDish,
} from "../../services/content.service";
import { useAppDispatch, useAppSelector } from "../../store";
import { addToCart } from "../../store/cartSlice";
import { formatMoney, initials } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { FoodDish } from "../../types";

type ListProps = NativeStackScreenProps<RootStackParamList, "Food">;
type VendorProps = NativeStackScreenProps<RootStackParamList, "FoodVendor">;

export function FoodScreen({ navigation }: ListProps) {
  const [query, setQuery] = useState("");
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    listFoodVendors,
    [],
  );
  const vendors = (data ?? []).filter((vendor) =>
    vendor.business_name.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <Screen edges={false}>
      <AppHeader
        title="Food vendors"
        subtitle="Meals, groceries and local dishes"
        onBack={() => navigation.goBack()}
      >
        <View style={{ marginTop: spacing.sm }}>
          <SearchInput
            value={query}
            onChangeText={setQuery}
            onClear={() => setQuery("")}
            placeholder="Search kitchens or dishes"
          />
        </View>
      </AppHeader>
      {loading ? (
        <ListSkeleton rows={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <FlatList
          data={vendors}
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
              onPress={() =>
                navigation.navigate("FoodVendor", {
                  id: item.id,
                  name: item.business_name,
                })
              }
              accessibilityRole="button"
              accessibilityLabel={`Order from ${item.business_name}`}
              style={styles.card}
            >
              <View style={styles.cover}>
                {item.cover_image_url ? (
                  <Image
                    source={{ uri: item.cover_image_url }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="cover"
                  />
                ) : (
                  <Ionicons
                    name="restaurant-outline"
                    size={28}
                    color={colors.primary[300]}
                  />
                )}
                {item.is_open === false ? (
                  <View style={styles.closed}>
                    <Text style={styles.closedText}>CLOSED</Text>
                  </View>
                ) : null}
              </View>
              <View
                style={{
                  flexDirection: "row",
                  gap: spacing.md,
                  padding: spacing.md,
                }}
              >
                <View style={styles.logo}>
                  {item.logo_url ? (
                    <Image
                      source={{ uri: item.logo_url }}
                      style={{ width: "100%", height: "100%" }}
                      contentFit="cover"
                    />
                  ) : (
                    <Text style={styles.logoText}>
                      {initials(
                        item.business_name.split(" ")[0],
                        item.business_name.split(" ")[1],
                        "W",
                      )}
                    </Text>
                  )}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.business_name}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {item.rating
                      ? `★ ${Number(item.rating).toFixed(1)} · `
                      : ""}
                    {item.delivery_time_minutes
                      ? `${item.delivery_time_minutes} min`
                      : "Delivery time on request"}
                    {item.delivery_fee
                      ? ` · ${formatMoney(item.delivery_fee)}`
                      : ""}
                  </Text>
                  {item.description ? (
                    <Text style={styles.description} numberOfLines={2}>
                      {item.description}
                    </Text>
                  ) : null}
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={17}
                  color={colors.text.faint}
                />
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="restaurant-outline"
              title="No food vendors near you"
              message="Food vendors appear here once they publish a menu for your delivery city."
              actionLabel="Change location"
              onAction={() => navigation.navigate("Location")}
            />
          }
        />
      )}
    </Screen>
  );
}

export function FoodVendorScreen({ navigation, route }: VendorProps) {
  const { id } = route.params;
  const dispatch = useAppDispatch();
  const toast = useToast();
  const guard = useAuthGuard();
  const currency = useAppSelector((s) => s.prefs.currency);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestTarget, setRequestTarget] = useState<FoodDish | null>(null);
  const [message, setMessage] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const menu = useAsync(() => getVendorMenu(id), [id]);

  const dishCount = useMemo(
    () =>
      (menu.data ?? []).reduce(
        (sum, group) =>
          sum +
          group.categories.reduce(
            (inner, category) => inner + category.dishes.length,
            0,
          ),
        0,
      ),
    [menu.data],
  );

  function addDish(dish: FoodDish & { product?: any }) {
    if (dish.product?.id) {
      dispatch(
        addToCart({
          productId: dish.product.id,
          vendorId: id,
          vendorName: route.params.name ?? "Food vendor",
          name: dish.name,
          price: Number(dish.price),
          image: dish.product?.images?.[0] ?? dish.image_url ?? undefined,
          quantity: 1,
        }),
      );
      toast.success(`${dish.name} added to cart`);
      return;
    }
    setRequestTarget(dish);
    setMessage(`Please prepare ${dish.name}.`);
    setRequestOpen(true);
  }

  async function sendRequest() {
    if (!guard("send a kitchen request")) return;
    if (!message.trim()) {
      toast.error("Describe what you would like to order");
      return;
    }
    setRequestBusy(true);
    try {
      await requestDish(id, message.trim());
      toast.success("Request sent to the kitchen");
      setRequestOpen(false);
      setMessage("");
    } catch {
      toast.error("Could not send the request");
    } finally {
      setRequestBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title={route.params.name ?? "Food vendor"}
        subtitle="Menu and kitchen requests"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 80,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Panel>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
            }}
          >
            <Badge
              label={dishCount ? `${dishCount} dishes` : "Menu coming soon"}
              tone="primary"
            />
            <Button
              title="Cart"
              size="sm"
              variant="secondary"
              onPress={() => navigation.navigate("Cart")}
              icon="cart-outline"
            />
          </View>
          <Text style={styles.hint}>
            Dishes linked to marketplace products are paid through normal
            checkout. Other kitchen requests are sent to the vendor to confirm
            availability and price.
          </Text>
        </Panel>

        {menu.loading ? (
          <ListSkeleton rows={6} />
        ) : menu.error ? (
          <ErrorState message={menu.error} onRetry={menu.reload} />
        ) : (menu.data ?? []).length === 0 ? (
          <EmptyState
            icon="fast-food-outline"
            title="No menu published"
            message="This kitchen has not published dishes yet. You can still send a request and the vendor will respond."
            actionLabel="Send a kitchen request"
            onAction={() => {
              setRequestTarget(null);
              setRequestOpen(true);
            }}
          />
        ) : (
          (menu.data ?? []).map((group) =>
            group.categories.map((category) => (
              <View key={`${group.id}-${category.id}`}>
                <SectionHeader
                  title={category.name}
                  subtitle={`${category.dishes.length} dishes`}
                />
                <Panel padded={false}>
                  {category.dishes.map((dish, index) => (
                    <View
                      key={dish.id}
                      style={[
                        styles.dish,
                        index === category.dishes.length - 1 && {
                          borderBottomWidth: 0,
                        },
                      ]}
                    >
                      <View style={styles.dishImage}>
                        {dish.image_url ? (
                          <Image
                            source={{ uri: dish.image_url }}
                            style={{ width: "100%", height: "100%" }}
                            contentFit="cover"
                          />
                        ) : (
                          <Ionicons
                            name="restaurant-outline"
                            size={18}
                            color={colors.primary[300]}
                          />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.dishName}>{dish.name}</Text>
                        {dish.description ? (
                          <Text
                            style={styles.dishDescription}
                            numberOfLines={2}
                          >
                            {dish.description}
                          </Text>
                        ) : null}
                        <Text style={styles.price}>
                          {formatMoney(dish.price, currency)}
                        </Text>
                      </View>
                      <Button
                        title={
                          dish.is_available === false ? "Unavailable" : "Add"
                        }
                        size="sm"
                        disabled={dish.is_available === false}
                        onPress={() => addDish(dish)}
                      />
                    </View>
                  ))}
                </Panel>
              </View>
            )),
          )
        )}

        <Panel padded={false}>
          <ListRow
            icon="chatbubble-ellipses-outline"
            title="Ask the kitchen"
            subtitle="Request a dish or ask about ingredients"
            onPress={() => {
              setRequestTarget(null);
              setMessage("");
              setRequestOpen(true);
            }}
            last
          />
        </Panel>
        {menu.refreshing ? <InlineSpinner /> : null}
      </ScrollView>

      <BottomSheet
        visible={requestOpen}
        onClose={() => setRequestOpen(false)}
        title="Kitchen request"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <Text style={styles.hint}>
            The vendor receives this in their kitchen dashboard and replies in
            Messages. No payment is taken until you confirm the order.
          </Text>
          <TextArea
            label={
              requestTarget
                ? `Request ${requestTarget.name}`
                : "What would you like?"
            }
            value={message}
            onChangeText={setMessage}
            placeholder="Dish, quantity, spice level, delivery instructions"
            minHeight={110}
            maxLength={600}
          />
          <Button
            title="Send to kitchen"
            onPress={sendRequest}
            loading={requestBusy}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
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
  cover: {
    height: 118,
    backgroundColor: colors.silver[50],
    alignItems: "center",
    justifyContent: "center",
  },
  closed: {
    position: "absolute",
    top: spacing.sm,
    right: spacing.sm,
    backgroundColor: colors.chrome[900],
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.xs,
  },
  closedText: { color: "#fff", fontSize: 9, fontWeight: "800" },
  logo: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  logoText: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.primary[800],
  },
  name: { ...typography.subtitle, color: colors.text.primary },
  meta: { ...typography.small, color: colors.text.muted },
  description: {
    ...typography.small,
    color: colors.text.secondary,
    lineHeight: 15,
  },
  hint: { ...typography.caption, color: colors.text.muted, lineHeight: 18 },
  dish: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dishImage: {
    width: 58,
    height: 58,
    borderRadius: radius.md,
    backgroundColor: colors.silver[50],
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  dishName: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  dishDescription: {
    ...typography.small,
    color: colors.text.muted,
    lineHeight: 15,
  },
  price: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.primary[800],
    marginTop: 2,
  },
});
