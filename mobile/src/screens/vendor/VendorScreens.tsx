import { Image } from "expo-image";
import React, { useEffect, useMemo, useState } from "react";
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
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppHeader,
  Screen,
  Badge,
  Panel,
  ListRow,
  SectionHeader,
  InlineSpinner,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import {
  Input,
  TextArea,
  OptionChips,
  SwitchRow,
} from "../../components/ui/Input";
import { ConfirmDialog } from "../../components/ui/Sheet";
import {
  WorkspaceHeader,
  type WorkspaceSection,
} from "../../components/nav/WorkspaceHeader";
import { SectionSwitcher } from "../../components/nav/SectionSwitcher";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton, ProductSkeletonRow } from "../../components/ui/Loading";
import { StatTile } from "../../components/ui/Card";
import { useAsync } from "../../hooks/useAsync";
import { matchesRealtimeTypes, useRealtimeRefresh } from "../../realtime/useRealtimeRefresh";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import {
  createTypedProduct,
  deleteProduct,
  getMyProduct,
  getProductTypeSchema,
  getVendorDashboard,
  listMyProducts,
  setProductStatus,
  updateProduct,
  uploadProductMedia,
  type ProductTypeField,
} from "../../services/vendor.service";
import { listCategories } from "../../services/catalog.service";
import { useAppSelector } from "../../store";
import { formatMoney, productImage, humanise } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { VendorStackParamList } from "../../navigation/types";
import type { Product } from "../../types";

type HomeProps = NativeStackScreenProps<VendorStackParamList, "VendorHome">;
type ProductsProps = NativeStackScreenProps<
  VendorStackParamList,
  "VendorProducts"
>;
type FormProps = NativeStackScreenProps<
  VendorStackParamList,
  "VendorProductForm"
>;

export const PRODUCT_TYPES = [
  "PHYSICAL",
  "DIGITAL",
  "SERVICE",
  "COURSE",
  "EVENT_TICKET",
  "SUBSCRIPTION",
  "BOOKING",
  "BUNDLE",
  "MEMBERSHIP",
  "STREAM",
  "INSTALLMENT",
  "COMMUNITY",
  "ANIMAL",
] as const;

export function vendorSections(
  navigation: {
    navigate: (screen: keyof VendorStackParamList & string) => void;
  },
  onOpenMenu: () => void,
  active?: string,
): WorkspaceSection[] {
  return [
    {
      key: "home",
      label: "Overview",
      icon: "grid-outline",
      onPress: () => navigation.navigate("VendorHome"),
      active: active === "home",
    },
    {
      key: "products",
      label: "Products",
      icon: "cube-outline",
      onPress: () => navigation.navigate("VendorProducts" as never),
      active: active === "products",
    },
    {
      key: "orders",
      label: "Orders",
      icon: "receipt-outline",
      onPress: () => navigation.navigate("VendorOrders" as never),
      active: active === "orders",
    },
    {
      key: "analytics",
      label: "Analytics",
      icon: "stats-chart-outline",
      onPress: () => navigation.navigate("VendorAnalytics" as never),
      active: active === "analytics",
    },
    {
      key: "settlements",
      label: "Settlements",
      icon: "cash-outline",
      onPress: () => navigation.navigate("VendorSettlements" as never),
      active: active === "settlements",
    },
    {
      key: "coupons",
      label: "Promotions",
      icon: "pricetag-outline",
      onPress: () => navigation.navigate("VendorCoupons" as never),
      active: active === "coupons",
    },
    {
      key: "kitchen",
      label: "Kitchen",
      icon: "restaurant-outline",
      onPress: () => navigation.navigate("VendorKitchen" as never),
      active: active === "kitchen",
    },
    {
      key: "settings",
      label: "Store",
      icon: "settings-outline",
      onPress: () => navigation.navigate("VendorStoreSettings" as never),
      active: active === "settings",
    },
  ];
}

export function VendorHomeScreen({ navigation }: HomeProps) {
  const user = useAppSelector((s) => s.auth.user);
  const currency = useAppSelector((s) => s.prefs.currency);
  const [menuOpen, setMenuOpen] = useState(false);
  const dashboard = useAsync(() => getVendorDashboard(30), []);
  const products = useAsync(
    () =>
      listMyProducts({ vendorId: Number(user?.id ?? 0), page: 1, limit: 50 }),
    [user?.id],
    { skip: !user?.id },
  );
  useRealtimeRefresh(dashboard.refresh, matchesRealtimeTypes("order.", "payment.", "wallet."));
  useRealtimeRefresh(products.refresh, matchesRealtimeTypes("product.", "inventory."));

  const sections = vendorSections(
    navigation as never,
    () => setMenuOpen(true),
    "home",
  );
  const stats = dashboard.data;
  const lowStock = (products.data?.items ?? []).filter(
    (product) => Number(product.stock) <= 5,
  );

  return (
    <Screen edges={false} background={colors.background}>
      <WorkspaceHeader
        title={user?.vendorProfile?.businessName ?? "Vendor workspace"}
        subtitle={
          user?.vendorProfile?.isVerified
            ? "Verified WMPC vendor"
            : "Verification pending"
        }
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
        right={
          <Pressable
            onPress={() => navigation.navigate("VendorStoreSettings")}
            accessibilityRole="button"
            accessibilityLabel="Store settings"
            style={styles.headAction}
          >
            <Ionicons name="settings-outline" size={17} color="#ffffff" />
          </Pressable>
        }
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Vendor sections"
      />

      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 80,
        }}
      >
        {dashboard.loading ? (
          <ListSkeleton rows={3} />
        ) : dashboard.error ? (
          <ErrorState message={dashboard.error} onRetry={dashboard.reload} />
        ) : (
          <>
            <View style={styles.statGrid}>
              <StatTile
                icon="cash-outline"
                label="Revenue (30d)"
                value={formatMoney(Number(stats?.revenue ?? 0), currency)}
                tone="primary"
              />
              <StatTile
                icon="receipt-outline"
                label="Orders"
                value={String(stats?.orders ?? 0)}
              />
              <StatTile
                icon="cube-outline"
                label="Units sold"
                value={String(stats?.units_sold ?? 0)}
              />
              <StatTile
                icon="trending-up-outline"
                label="Avg order"
                value={formatMoney(
                  Number(stats?.average_order_value ?? 0),
                  currency,
                )}
              />
              <StatTile
                icon="eye-outline"
                label="Product views"
                value={String(stats?.product_views ?? 0)}
              />
              <StatTile
                icon="pulse-outline"
                label="Conversion"
                value={
                  stats?.conversion_rate !== undefined
                    ? `${Number(stats.conversion_rate).toFixed(1)}%`
                    : "—"
                }
                tone="success"
              />
            </View>
            {stats === null ? (
              <Text style={styles.hint}>
                Analytics will populate once your store has sales. Metrics come
                from the WMPC analytics service.
              </Text>
            ) : null}
          </>
        )}

        <View>
          <SectionHeader title="Quick actions" />
          <View style={styles.quickGrid}>
            {[
              {
                label: "Add product",
                icon: "add-circle-outline",
                onPress: () =>
                  navigation.navigate("VendorProductForm", {
                    type: "PHYSICAL",
                  }),
              },
              {
                label: "Manage orders",
                icon: "receipt-outline",
                onPress: () => navigation.navigate("VendorOrders"),
              },
              {
                label: "Settlements",
                icon: "cash-outline",
                onPress: () => navigation.navigate("VendorSettlements"),
              },
              {
                label: "Promotions",
                icon: "pricetag-outline",
                onPress: () => navigation.navigate("VendorCoupons"),
              },
              {
                label: "Kitchen queue",
                icon: "restaurant-outline",
                onPress: () => navigation.navigate("VendorKitchen"),
              },
              {
                label: "Onboarding",
                icon: "checkmark-done-outline",
                onPress: () => navigation.navigate("VendorOnboarding"),
              },
            ].map((action) => (
              <Pressable
                key={action.label}
                onPress={action.onPress}
                accessibilityRole="button"
                accessibilityLabel={action.label}
                style={styles.quick}
              >
                <Ionicons
                  name={action.icon as keyof typeof Ionicons.glyphMap}
                  size={20}
                  color={colors.primary[700]}
                />
                <Text style={styles.quickLabel}>{action.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <Panel padded={false}>
          <SectionHeader
            title="Low stock"
            subtitle={
              lowStock.length
                ? `${lowStock.length} product(s) need attention`
                : "Stock levels are healthy"
            }
            actionLabel="All products"
            onAction={() => navigation.navigate("VendorProducts")}
            style={{ padding: spacing.md }}
          />
          {lowStock.length ? (
            lowStock.slice(0, 5).map((product, index) => (
              <ListRow
                key={product.id}
                icon="alert-circle-outline"
                title={product.name}
                subtitle={`${product.stock} left · ${formatMoney(product.price, currency)}`}
                value="Restock"
                onPress={() =>
                  navigation.navigate("VendorProductForm", {
                    id: product.id,
                    type: product.product_type ?? undefined,
                  })
                }
                last={index === Math.min(lowStock.length, 5) - 1}
              />
            ))
          ) : (
            <View style={{ padding: spacing.md }}>
              <Text style={styles.hint}>No low-stock products right now.</Text>
            </View>
          )}
        </Panel>

        {stats?.top_products?.length ? (
          <Panel>
            <SectionHeader
              title="Top products"
              subtitle="By units sold in the last 30 days"
            />
            {stats.top_products.slice(0, 5).map((item) => (
              <View key={`${item.id}-${item.name}`} style={styles.topRow}>
                <Text style={styles.topName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.topMeta}>{item.units} units</Text>
                <Text style={styles.topRevenue}>
                  {formatMoney(item.revenue, currency)}
                </Text>
              </View>
            ))}
          </Panel>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

export function VendorProductsScreen({ navigation }: ProductsProps) {
  const user = useAppSelector((s) => s.auth.user);
  const currency = useAppSelector((s) => s.prefs.currency);
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [statusTarget, setStatusTarget] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    () =>
      listMyProducts({
        vendorId: Number(user?.id ?? 0),
        search: query,
        page: 1,
        limit: 60,
      }),
    [user?.id, query],
    { skip: !user?.id },
  );
  useRealtimeRefresh(refresh, matchesRealtimeTypes("product.", "inventory."));
  const sections = vendorSections(
    navigation as never,
    () => setMenuOpen(true),
    "products",
  );

  async function toggleStatus(product: Product) {
    setBusy(true);
    try {
      const next = ["ACTIVE", "PUBLISHED"].includes(product.status)
        ? "DRAFT"
        : "ACTIVE";
      await setProductStatus(product.id, next);
      toast.success(`Product set to ${humanise(next)}`);
      setStatusTarget(null);
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update the product"));
    } finally {
      setBusy(false);
    }
  }

  async function remove(product: Product) {
    setBusy(true);
    try {
      await deleteProduct(product.id);
      toast.success("Product deleted");
      setDeleteTarget(null);
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not delete the product"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Products"
        subtitle={`${data?.pagination.total ?? 0} listing(s)`}
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
        right={
          <Pressable
            onPress={() =>
              navigation.navigate("VendorProductForm", { type: "PHYSICAL" })
            }
            accessibilityRole="button"
            accessibilityLabel="Add product"
            style={styles.headAction}
          >
            <Ionicons name="add" size={20} color="#fff" />
          </Pressable>
        }
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Vendor sections"
      />
      <View style={styles.searchWrap}>
        <Input
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => setQuery(search)}
          placeholder="Search products"
          icon="search-outline"
          returnKeyType="search"
        />
      </View>
      {loading ? (
        <View style={{ padding: spacing.lg }}>
          <ProductSkeletonRow />
          <ProductSkeletonRow />
        </View>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.sm,
            paddingBottom: 60,
          }}
          refreshing={refreshing}
          onRefresh={refresh}
          renderItem={({ item }) => (
            <View style={styles.productRow}>
              <View style={styles.thumb}>
                {productImage(item) ? (
                  <Image
                    source={{ uri: productImage(item) }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="contain"
                  />
                ) : (
                  <Ionicons
                    name="cube-outline"
                    size={20}
                    color={colors.primary[300]}
                  />
                )}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.productName} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={styles.hint}>
                  {formatMoney(item.price, currency)} · stock {item.stock}
                  {item.product_type ? ` · ${humanise(item.product_type)}` : ""}
                </Text>
                <Badge
                  label={humanise(item.status)}
                  tone={
                    ["ACTIVE", "PUBLISHED"].includes(item.status)
                      ? "success"
                      : item.status === "SUSPENDED"
                        ? "danger"
                        : "warning"
                  }
                />
              </View>
              <View style={{ gap: 4 }}>
                <Pressable
                  onPress={() =>
                    navigation.navigate("VendorProductForm", {
                      id: item.id,
                      type: item.product_type ?? undefined,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${item.name}`}
                  style={styles.rowAction}
                >
                  <Ionicons
                    name="create-outline"
                    size={17}
                    color={colors.primary[700]}
                  />
                </Pressable>
                <Pressable
                  onPress={() => setStatusTarget(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`Change status of ${item.name}`}
                  style={styles.rowAction}
                >
                  <Ionicons
                    name="swap-vertical-outline"
                    size={17}
                    color={colors.text.secondary}
                  />
                </Pressable>
                <Pressable
                  onPress={() => setDeleteTarget(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${item.name}`}
                  style={styles.rowAction}
                >
                  <Ionicons
                    name="trash-outline"
                    size={17}
                    color={colors.danger[600]}
                  />
                </Pressable>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="cube-outline"
              title="No products yet"
              message="Add your first product. Every listing is created through the WMPC product-type engine, so type-specific fields are validated by the backend."
              actionLabel="Add a product"
              onAction={() =>
                navigation.navigate("VendorProductForm", { type: "PHYSICAL" })
              }
            />
          }
        />
      )}
      <ConfirmDialog
        visible={statusTarget !== null}
        title="Change listing status?"
        message={
          statusTarget
            ? `${statusTarget.name} will switch between draft and active. The backend re-checks ownership and status rules.`
            : undefined
        }
        confirmLabel="Change status"
        busy={busy}
        onCancel={() => setStatusTarget(null)}
        onConfirm={() => statusTarget && toggleStatus(statusTarget)}
      />
      <ConfirmDialog
        visible={deleteTarget !== null}
        title="Delete product?"
        message={
          deleteTarget
            ? `${deleteTarget.name} will be removed from your store. Orders already placed keep their record.`
            : undefined
        }
        confirmLabel="Delete"
        destructive
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove(deleteTarget)}
      />
    </Screen>
  );
}

interface ImageUpload {
  url: string;
  uploading?: boolean;
}

export function VendorProductFormScreen({ navigation, route }: FormProps) {
  const { id, type: initialType } = route.params ?? {};
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const currency = useAppSelector((s) => s.prefs.currency);
  const [productType, setProductType] = useState<string>(
    initialType ?? "PHYSICAL",
  );
  const [form, setForm] = useState({
    name: "",
    description: "",
    price: "",
    stock: "0",
    categoryId: "",
    tags: "",
  });
  const [extra, setExtra] = useState<Record<string, unknown>>({});
  const [images, setImages] = useState<ImageUpload[]>([]);
  const [publish, setPublish] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories = useAsync(listCategories, []);
  const schema = useAsync(
    () => getProductTypeSchema(productType),
    [productType],
  );
  useEffect(() => {
    if (!id) return;
    let active = true;
    getMyProduct(id)
      .then((product) => {
        if (!active) return;
        setForm({
          name: product.name,
          description: product.description ?? "",
          price: String(product.price),
          stock: String(product.stock),
          categoryId: String(product.category_id ?? ""),
          tags: (product.tags ?? []).join(", "),
        });
        setProductType(product.product_type ?? initialType ?? "PHYSICAL");
        const urls = Array.isArray(product.images)
          ? product.images
          : product.images && typeof product.images === "object"
            ? (product.images.images ?? [])
            : [];
        setImages(urls.filter(Boolean).map((url) => ({ url })));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [id, initialType]);

  const extraFields = useMemo(
    () =>
      (schema.data?.fields ?? []).filter(
        (field) =>
          field.group !== "core" &&
          ![
            "name",
            "description",
            "price",
            "stock",
            "categoryId",
            "images",
            "tags",
            "productType",
            "status",
          ].includes(field.key),
      ),
    [schema.data?.fields],
  );

  async function pickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.info("Photo library access is needed to upload product images");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      allowsMultipleSelection: true,
      selectionLimit: 5,
    });
    if (picked.canceled || !picked.assets?.length) return;
    setUploading(true);
    try {
      for (const asset of picked.assets) {
        const result = await uploadProductMedia({
          uri: asset.uri,
          name: asset.fileName ?? `product-${Date.now()}.jpg`,
          type: asset.mimeType ?? "image/jpeg",
        });
        setImages((current) => [...current, { url: result.url }]);
      }
      toast.success("Images uploaded");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Image upload failed"));
    } finally {
      setUploading(false);
    }
  }

  function buildPayload() {
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      stock: Number(form.stock),
      categoryId: form.categoryId ? Number(form.categoryId) : undefined,
      tags: form.tags
        ? form.tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean)
        : [],
      images: images.map((image) => image.url),
      productType,
    };
    for (const field of extraFields) {
      const value = extra[field.key];
      if (value === undefined || value === "") continue;
      payload[field.key] = value;
    }
    return payload;
  }

  async function save() {
    setError(null);
    if (form.name.trim().length < 2) return setError("Enter a product name");
    if (!Number.isFinite(Number(form.price)) || Number(form.price) <= 0)
      return setError("Enter a price greater than zero");
    if (!Number.isInteger(Number(form.stock)) || Number(form.stock) < 0)
      return setError("Stock must be a whole number");
    const missing = extraFields.find(
      (field) =>
        field.required &&
        (extra[field.key] === undefined || extra[field.key] === ""),
    );
    if (missing) return setError(`${missing.label} is required`);
    setBusy(true);
    try {
      if (id) {
        await updateProduct(id, buildPayload());
        toast.success("Product updated");
      } else {
        await createTypedProduct(productType, buildPayload(), publish);
        toast.success(publish ? "Product published" : "Draft saved");
      }
      navigation.goBack();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not save the product"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title={id ? "Edit product" : "New product"}
        subtitle={`${humanise(productType)} listing`}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: insets.bottom + 120,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {!id ? (
          <OptionChips
            label="Product type"
            value={productType}
            onChange={(value) => setProductType(value)}
            options={PRODUCT_TYPES.map((type) => ({
              value: type,
              label: humanise(type),
            }))}
          />
        ) : null}

        <Panel>
          <SectionHeader
            title="Basics"
            subtitle="Required by every product type"
          />
          <View style={{ gap: spacing.md }}>
            <Input
              label="Product name"
              value={form.name}
              onChangeText={(value) => setForm({ ...form, name: value })}
              maxLength={200}
              required
            />
            <TextArea
              label="Description"
              value={form.description}
              onChangeText={(value) => setForm({ ...form, description: value })}
              minHeight={110}
              maxLength={5000}
              hint={`${form.description.length}/5000 characters`}
            />
            <View style={styles.row}>
              <Input
                label="Price (NGN)"
                value={form.price}
                onChangeText={(value) =>
                  setForm({ ...form, price: value.replace(/[^0-9.]/g, "") })
                }
                keyboardType="decimal-pad"
                containerStyle={{ flex: 1 }}
                hint={
                  form.price
                    ? formatMoney(Number(form.price), currency)
                    : undefined
                }
                required
              />
              <Input
                label="Stock"
                value={form.stock}
                onChangeText={(value) =>
                  setForm({ ...form, stock: value.replace(/[^0-9]/g, "") })
                }
                keyboardType="number-pad"
                containerStyle={{ flex: 1 }}
                required
              />
            </View>
            <Input
              label="Tags"
              value={form.tags}
              onChangeText={(value) => setForm({ ...form, tags: value })}
              placeholder="comma, separated, tags"
              hint="Up to 20 tags"
            />
          </View>
        </Panel>

        <Panel>
          <SectionHeader
            title="Category"
            subtitle="From the WMPC category tree"
          />
          {categories.loading ? (
            <InlineSpinner />
          ) : (
            <OptionChips
              value={form.categoryId || undefined}
              onChange={(value) => setForm({ ...form, categoryId: value })}
              options={(categories.data ?? []).slice(0, 14).map((category) => ({
                value: String(category.id),
                label: category.name,
              }))}
            />
          )}
        </Panel>

        <Panel>
          <SectionHeader
            title="Photos"
            subtitle="Up to 20 images; the first image is the cover"
          />
          <View style={styles.imageGrid}>
            {images.map((image, index) => (
              <View key={`${image.url}-${index}`} style={styles.imageBox}>
                <Image
                  source={{ uri: image.url }}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                />
                <Pressable
                  onPress={() =>
                    setImages(
                      images.filter((_, position) => position !== index),
                    )
                  }
                  accessibilityRole="button"
                  accessibilityLabel="Remove image"
                  style={styles.imageRemove}
                >
                  <Ionicons name="close" size={13} color="#fff" />
                </Pressable>
              </View>
            ))}
            <Pressable
              onPress={pickImage}
              accessibilityRole="button"
              accessibilityLabel="Add product photo"
              style={[styles.imageBox, styles.imageAdd]}
            >
              {uploading ? (
                <InlineSpinner />
              ) : (
                <Ionicons
                  name="camera-outline"
                  size={22}
                  color={colors.primary[700]}
                />
              )}
            </Pressable>
          </View>
        </Panel>

        {extraFields.length ? (
          <Panel>
            <SectionHeader
              title={`${humanise(productType)} fields`}
              subtitle="Validated by the WMPC product-type engine"
            />
            <View style={{ gap: spacing.md }}>
              {extraFields.map((field) => (
                <SchemaField
                  key={field.key}
                  field={field}
                  value={extra[field.key]}
                  onChange={(value) =>
                    setExtra({ ...extra, [field.key]: value })
                  }
                />
              ))}
            </View>
          </Panel>
        ) : null}

        {!id ? (
          <Panel>
            <SwitchRow
              label="Publish immediately"
              description="Turn off to save as a draft you can publish later"
              value={publish}
              onChange={setPublish}
            />
          </Panel>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {schema.error ? (
          <Text style={styles.hint}>
            Type-specific fields could not load: {schema.error}
          </Text>
        ) : null}
      </ScrollView>
      <View
        style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}
      >
        <Button
          title={
            id ? "Save changes" : publish ? "Publish product" : "Save draft"
          }
          onPress={save}
          loading={busy}
          size="lg"
          fullWidth
        />
      </View>
    </Screen>
  );
}

function SchemaField({
  field,
  value,
  onChange,
}: {
  field: ProductTypeField;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  if (field.kind === "boolean") {
    return (
      <SwitchRow
        label={field.label}
        value={Boolean(value)}
        onChange={onChange}
      />
    );
  }
  if (field.kind === "select" && field.options?.length) {
    const options = field.options.map((option) =>
      typeof option === "string"
        ? { value: option, label: option }
        : {
            value: String(option.value),
            label: String(option.label ?? option.value),
          },
    );
    return (
      <OptionChips
        label={field.label + (field.required ? " *" : "")}
        value={value as string | undefined}
        onChange={onChange}
        options={options}
      />
    );
  }
  if (field.kind === "json" || field.kind === "list") {
    return (
      <TextArea
        label={field.label + (field.required ? " *" : "")}
        value={
          typeof value === "string" ? value : value ? JSON.stringify(value) : ""
        }
        onChangeText={(text) => onChange(text)}
        minHeight={80}
        hint={field.kind === "list" ? "Comma-separated values" : "JSON value"}
      />
    );
  }
  return (
    <Input
      label={field.label + (field.required ? " *" : "")}
      value={value === undefined || value === null ? "" : String(value)}
      onChangeText={(text) =>
        onChange(
          field.kind === "number"
            ? text
              ? Number(text.replace(/[^0-9.]/g, ""))
              : ""
            : text,
        )
      }
      keyboardType={field.kind === "number" ? "decimal-pad" : "default"}
      placeholder={field.kind === "date" ? "YYYY-MM-DD" : undefined}
    />
  );
}

const styles = StyleSheet.create({
  headAction: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  statGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  quick: {
    width: "31.5%",
    minWidth: 98,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    gap: 5,
    ...shadows.card,
  },
  quickLabel: {
    ...typography.small,
    fontWeight: "700",
    color: colors.text.primary,
    textAlign: "center",
  },
  hint: { ...typography.small, color: colors.text.muted, lineHeight: 16 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 5,
  },
  topName: { ...typography.caption, color: colors.text.primary, flex: 1 },
  topMeta: { ...typography.small, color: colors.text.muted },
  topRevenue: {
    ...typography.caption,
    color: colors.primary[800],
    fontWeight: "800",
  },
  searchWrap: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  productRow: {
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
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: colors.silver[50],
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  productName: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  rowAction: {
    width: 30,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  row: { flexDirection: "row", gap: spacing.md },
  imageGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  imageBox: {
    width: 82,
    height: 82,
    borderRadius: radius.md,
    backgroundColor: colors.silver[50],
    overflow: "hidden",
  },
  imageAdd: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.primary[300],
  },
  imageRemove: {
    position: "absolute",
    top: 3,
    right: 3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "rgba(19,26,34,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  error: {
    ...typography.caption,
    color: colors.danger[700],
    backgroundColor: colors.danger[50],
    padding: spacing.md,
    borderRadius: radius.sm,
  },
});
