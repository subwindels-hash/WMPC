import { Image } from "expo-image";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Dimensions,
  FlatList,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { ScrollViewInstance } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Screen,
  Badge,
  SectionHeader,
  Panel,
  ListRow,
  IconButton,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { TextArea, OptionChips, Input } from "../../components/ui/Input";
import { BottomSheet } from "../../components/ui/Sheet";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Loading";
import { ProductRail } from "../../components/catalog/ProductRail";
import { ScreenFooter } from "../../components/footer/ScreenFooter";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../components/feedback/Toast";
import {
  getProduct,
  getRelatedProducts,
  recordProductView,
} from "../../services/catalog.service";
import {
  addToWishlist,
  askProductQuestion,
  createReview,
  getProductAlertStatus,
  getProductQuestions,
  getProductReviews,
  getWishlist,
  removeFromWishlist,
  upsertProductAlert,
  type ProductAlertStatus,
  type ProductQuestionItem,
} from "../../services/account.service";
import { useAppDispatch, useAppSelector } from "../../store";
import { addToCart } from "../../store/cartSlice";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import { formatMoney, timeAgo, initials } from "../../theme/format";
import type { RootStackParamList } from "../../navigation/types";
import type { Product, Review, VariantOptions } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "Product">;

export function ProductScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const dispatch = useAppDispatch();
  const toast = useToast();
  const guard = useAuthGuard();
  const currency = useAppSelector((s) => s.prefs.currency);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [quantity, setQuantity] = useState(1);
  const [selectedColor, setSelectedColor] = useState<string | undefined>();
  const [selectedSize, setSelectedSize] = useState<string | undefined>();
  const [selectedWeight, setSelectedWeight] = useState<string | undefined>();
  const [imageIndex, setImageIndex] = useState(0);
  const [liked, setLiked] = useState(false);
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [askBusy, setAskBusy] = useState(false);
  const [alertStatus, setAlertStatus] = useState<ProductAlertStatus | null>(
    null,
  );
  const [alertBusy, setAlertBusy] = useState(false);

  const { data, loading, error, reload, refresh } = useAsync(async () => {
    const [product, reviews, related, questions] = await Promise.all([
      getProduct(id),
      getProductReviews(id, 1, 6).catch(() => ({
        items: [] as Review[],
        pagination: { page: 1, limit: 6, total: 0, totalPages: 1 },
      })),
      getRelatedProducts(id, 8).catch(() => [] as Product[]),
      getProductQuestions(id).catch(() => [] as ProductQuestionItem[]),
    ]);
    return {
      product,
      reviews: reviews.items,
      reviewTotal: reviews.pagination.total,
      related,
      questions,
    };
  }, [id]);

  useEffect(() => {
    void recordProductView(id).catch(() => undefined);
  }, [id]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    getWishlist()
      .then((items) => {
        if (active) setLiked(items.some((item) => item.product_id === id));
      })
      .catch(() => undefined);
    getProductAlertStatus(id)
      .then((status) => {
        if (active && status) setAlertStatus(status);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [id, isAuthenticated]);

  const product = data?.product;
  const variants: VariantOptions = useMemo(
    () => product?.variant_options ?? product?.variantOptions ?? {},
    [product],
  );
  const basePrice = Number(product?.price ?? 0);
  const weightOption = variants.weights?.find(
    (weight) => weight.label === selectedWeight,
  );
  const unitPrice =
    Number(product?.display_price ?? product?.flash_sale?.price ?? basePrice) +
    Number(weightOption?.priceAdjustment ?? 0);
  const inStock = Number(product?.stock ?? 0) > 0;
  const maxQty = Math.max(1, Math.min(Number(product?.stock ?? 1), 20));
  const images = useMemo(() => {
    if (!product) return [] as string[];
    if (Array.isArray(product.images)) return product.images.filter(Boolean);
    if (
      product.images &&
      typeof product.images === "object" &&
      Array.isArray(product.images.images)
    ) {
      return product.images.images.filter(Boolean);
    }
    return [];
  }, [product]);
  const vendorName =
    product?.vendor?.vendor_profile?.business_name ?? "WMPC vendor";
  const rating = Number(product?.average_rating ?? 0);
  const requiresColor = Boolean(variants.colors?.length);
  const requiresSize = Boolean(variants.sizes?.length);
  const requiresWeight = Boolean(variants.weights?.length);
  const optionsReady =
    (!requiresColor || Boolean(selectedColor)) &&
    (!requiresSize || Boolean(selectedSize)) &&
    (!requiresWeight || Boolean(selectedWeight));

  function chosenOptions() {
    return {
      ...(selectedColor ? { color: selectedColor } : {}),
      ...(selectedSize ? { size: selectedSize } : {}),
      ...(selectedWeight ? { weight: selectedWeight } : {}),
    };
  }

  function add(goToCheckout = false) {
    if (!product) return;
    if (!inStock) {
      toast.error("This product is out of stock");
      return;
    }
    if (!optionsReady) {
      toast.error(
        requiresWeight
          ? "Choose a size/weight option first"
          : "Choose your options first",
      );
      return;
    }
    dispatch(
      addToCart({
        productId: product.id,
        vendorId: product.vendor_id,
        vendorName,
        name: product.name,
        slug: product.slug,
        price: unitPrice,
        image: images[0],
        maxStock: Number(product.stock),
        quantity,
        options: chosenOptions(),
      }),
    );
    toast.success(`${product.name} added to cart`);
    if (goToCheckout) navigation.navigate("Checkout");
  }

  async function toggleWishlist() {
    if (!guard("save products to your wishlist")) return;
    setWishlistBusy(true);
    try {
      if (liked) {
        await removeFromWishlist(id);
        setLiked(false);
        toast.success("Removed from wishlist");
      } else {
        await addToWishlist(id);
        setLiked(true);
        toast.success("Saved to wishlist");
      }
    } catch (err) {
      toast.error(
        (err as any)?.response?.data?.message ??
          "Could not update your wishlist",
      );
    } finally {
      setWishlistBusy(false);
    }
  }

  async function submitReview() {
    if (!guard("write a review")) return;
    if (!reviewComment.trim()) {
      toast.error("Add a short comment about the product");
      return;
    }
    setReviewBusy(true);
    try {
      await createReview({
        productId: id,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      toast.success("Thanks — your review is published");
      setReviewOpen(false);
      setReviewComment("");
      await refresh();
    } catch (err) {
      toast.error(
        (err as any)?.response?.data?.message ??
          "Could not publish your review",
      );
    } finally {
      setReviewBusy(false);
    }
  }

  function share() {
    if (!product) return;
    void Share.share({
      message: `${product.name} on WMPC — ${formatMoney(unitPrice, currency)}`,
      url: `https://wmpc.windels.com/products/${product.id}`,
    });
  }

  if (loading) {
    return (
      <Screen edges={false}>
        <View style={{ flex: 1 }}>
          <Skeleton height={320} />
          <View style={{ padding: spacing.lg, gap: spacing.md }}>
            <Skeleton height={22} width="70%" />
            <Skeleton height={18} width="40%" />
            <Skeleton height={14} />
            <Skeleton height={14} width="80%" />
            <Skeleton height={48} />
          </View>
        </View>
      </Screen>
    );
  }

  if (error || !product) {
    return (
      <Screen edges={false}>
        <View
          style={[
            styles.floatingHeader,
            { paddingTop: insets.top + spacing.sm },
          ]}
        >
          <IconButton
            icon="chevron-back"
            onPress={() => navigation.goBack()}
            label="Go back"
            variant="chrome"
          />
        </View>
        <ErrorState
          title="Product unavailable"
          message={error ?? "This product is no longer listed."}
          onRetry={reload}
        />
        <View style={{ padding: spacing.lg }}>
          <Button
            title="Browse similar products"
            variant="secondary"
            onPress={() =>
              navigation.navigate("ProductList", {
                categoryId: product?.category_id ?? undefined,
                title: "Similar products",
              })
            }
          />
        </View>
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ height: 340, backgroundColor: colors.silver[50] }}>
          {images.length ? (
            <FlatList
              data={images}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(uri, index) => `${uri}-${index}`}
              onMomentumScrollEnd={(event) =>
                setImageIndex(
                  Math.round(
                    event.nativeEvent.contentOffset.x /
                      Dimensions.get("window").width,
                  ),
                )
              }
              renderItem={({ item }) => (
                <Image
                  source={{ uri: item }}
                  style={{ width: Dimensions.get("window").width, height: 340 }}
                  contentFit="contain"
                  accessibilityLabel={`${product.name} photo`}
                />
              )}
            />
          ) : (
            <View style={styles.imageFallback}>
              <Ionicons
                name="bag-handle-outline"
                size={52}
                color={colors.primary[300]}
              />
              <Text style={styles.imageFallbackText}>
                No product photos uploaded
              </Text>
            </View>
          )}
          <View
            style={[
              styles.floatingHeader,
              { paddingTop: insets.top + spacing.sm },
            ]}
          >
            <IconButton
              icon="chevron-back"
              onPress={() => navigation.goBack()}
              label="Go back"
              variant="chrome"
            />
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <IconButton
                icon="share-social-outline"
                onPress={share}
                label="Share product"
                variant="chrome"
              />
              <IconButton
                icon={liked ? "heart" : "heart-outline"}
                onPress={toggleWishlist}
                label={
                  wishlistBusy
                    ? "Updating wishlist"
                    : liked
                      ? "Remove from wishlist"
                      : "Save to wishlist"
                }
                variant="chrome"
                color={liked ? "#ff5a5f" : undefined}
              />
            </View>
          </View>
          {images.length > 1 ? (
            <View style={styles.pager}>
              <Text style={styles.pagerText}>
                {imageIndex + 1}/{images.length}
              </Text>
            </View>
          ) : null}
          {product.flash_sale ? (
            <View style={styles.flashBanner}>
              <Ionicons name="flash" size={13} color="#2b1f06" />
              <Text style={styles.flashText}>
                Flash sale ends{" "}
                {new Date(product.flash_sale.ends_at).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.body}>
          <View style={styles.titleBlock}>
            <Text style={styles.name}>{product.name}</Text>
            <View style={styles.metaRow}>
              <Text style={styles.rating}>
                ★ {rating > 0 ? rating.toFixed(1) : "New"}
              </Text>
              <Text style={styles.metaText}>
                {product.rating_count ?? 0} reviews
              </Text>
              <Text style={styles.metaText}>
                {product.sales_count ?? 0} sold
              </Text>
              {product.product_type ? (
                <Badge
                  label={product.product_type.replace(/_/g, " ")}
                  tone="neutral"
                />
              ) : null}
            </View>
          </View>

          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatMoney(unitPrice, currency)}</Text>
            {unitPrice < basePrice ||
            Number(product.display_price ?? basePrice) < basePrice ? (
              <Text style={styles.strike}>
                {formatMoney(basePrice, currency)}
              </Text>
            ) : null}
            {!inStock ? (
              <Badge label="Out of stock" tone="danger" />
            ) : Number(product.stock) <= 5 ? (
              <Badge label={`Only ${product.stock} left`} tone="warning" />
            ) : null}
          </View>

          <Pressable
            onPress={() =>
              navigation.navigate("VendorStore", {
                id: product.vendor_id,
                name: vendorName,
              })
            }
            accessibilityRole="button"
            accessibilityLabel={`Visit ${vendorName} store`}
            style={styles.vendorCard}
          >
            <View style={styles.vendorAvatar}>
              <Text style={styles.vendorInitials}>
                {initials(
                  product.vendor?.first_name,
                  product.vendor?.last_name,
                  vendorName.slice(0, 2),
                )}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.vendorName}>{vendorName}</Text>
              <Text style={styles.vendorMeta}>
                {product.vendor?.vendor_profile?.is_verified
                  ? "✓ Verified WMPC vendor"
                  : "WMPC vendor"}{" "}
                · Visit store
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.text.muted}
            />
          </Pressable>

          {variants.colors?.length ||
          variants.sizes?.length ||
          variants.weights?.length ? (
            <View style={styles.options}>
              {variants.colors?.length ? (
                <OptionChips
                  label="Colour"
                  value={selectedColor}
                  onChange={setSelectedColor}
                  options={variants.colors.map((color) => ({
                    value: color,
                    label: color,
                  }))}
                />
              ) : null}
              {variants.sizes?.length ? (
                <OptionChips
                  label="Size"
                  value={selectedSize}
                  onChange={setSelectedSize}
                  options={variants.sizes.map((size) => ({
                    value: size,
                    label: size,
                  }))}
                />
              ) : null}
              {variants.weights?.length ? (
                <OptionChips
                  label="Weight / option"
                  value={selectedWeight}
                  onChange={setSelectedWeight}
                  options={variants.weights.map((weight) => ({
                    value: weight.label,
                    label: `${weight.label}${weight.priceAdjustment ? ` (+${formatMoney(weight.priceAdjustment, currency)})` : ""}`,
                  }))}
                />
              ) : null}
            </View>
          ) : null}

          <View style={styles.qtyRow}>
            <Text style={styles.qtyLabel}>Quantity</Text>
            <View style={styles.stepper}>
              <Pressable
                onPress={() => setQuantity((value) => Math.max(1, value - 1))}
                disabled={quantity <= 1}
                accessibilityRole="button"
                accessibilityLabel="Decrease quantity"
                style={[styles.stepButton, quantity <= 1 && { opacity: 0.4 }]}
              >
                <Ionicons name="remove" size={17} color={colors.text.primary} />
              </Pressable>
              <Text style={styles.qtyValue}>{quantity}</Text>
              <Pressable
                onPress={() =>
                  setQuantity((value) => Math.min(maxQty, value + 1))
                }
                disabled={quantity >= maxQty}
                accessibilityRole="button"
                accessibilityLabel="Increase quantity"
                style={[
                  styles.stepButton,
                  quantity >= maxQty && { opacity: 0.4 },
                ]}
              >
                <Ionicons name="add" size={17} color={colors.text.primary} />
              </Pressable>
            </View>
          </View>

          <Panel padded={false}>
            <ListRow
              icon="shield-checkmark-outline"
              title="WMPC buyer protection"
              subtitle="Backend-verified payment and dispute support"
              chevron={false}
            />
            <ListRow
              icon="cube-outline"
              title="Delivery & tracking"
              subtitle="Tracking number issued once the vendor ships"
              chevron={false}
            />
            <ListRow
              icon="notifications-outline"
              title={
                inStock
                  ? alertStatus?.notifyOnPriceDrop
                    ? "Price-drop alert active"
                    : "Notify me if price drops"
                  : alertStatus?.notifyOnRestock
                    ? "Back-in-stock alert active"
                    : "Notify me when back in stock"
              }
              subtitle="Instant push & in-app alert via your WMPC wishlist"
              onPress={async () => {
                if (!guard("set product alerts")) return;
                if (alertBusy) return;
                setAlertBusy(true);
                try {
                  const next = inStock
                    ? await upsertProductAlert({
                        productId: id,
                        notifyOnPriceDrop: !alertStatus?.notifyOnPriceDrop,
                      })
                    : await upsertProductAlert({
                        productId: id,
                        notifyOnRestock: !alertStatus?.notifyOnRestock,
                      });
                  setAlertStatus(next);
                  setLiked(true);
                  toast.success(
                    inStock
                      ? next.notifyOnPriceDrop
                        ? "Price-drop alert enabled"
                        : "Price-drop alert paused"
                      : next.notifyOnRestock
                        ? "Restock alert enabled"
                        : "Restock alert paused",
                  );
                } catch {
                  toast.error("Could not update product alert");
                } finally {
                  setAlertBusy(false);
                }
              }}
            />
            <ListRow
              icon="refresh-outline"
              title="Returns"
              subtitle="Start a return request from your order once delivered"
              onPress={() => navigation.navigate("Info", { page: "returns" })}
              last
            />
          </Panel>

          <View>
            <SectionHeader title="Product details" />
            <Text style={styles.description}>
              {product.description?.trim() ||
                "The vendor has not added a description for this product yet."}
            </Text>
            {product.tags?.length ? (
              <View style={styles.tags}>
                {product.tags.map((tag) => (
                  <Badge key={tag} label={tag} tone="neutral" />
                ))}
              </View>
            ) : null}
          </View>

          <View>
            <SectionHeader
              title={`Reviews${data?.reviewTotal ? ` (${data.reviewTotal})` : ""}`}
              actionLabel="Write a review"
              onAction={() => setReviewOpen(true)}
            />
            {data?.reviews.length ? (
              <View style={{ gap: spacing.sm }}>
                {data.reviews.map((review) => (
                  <ReviewRow key={review.id} review={review} />
                ))}
              </View>
            ) : (
              <EmptyState
                icon="chatbubble-ellipses-outline"
                title="No reviews yet"
                message="Be the first shopper to review this product after your order is delivered."
                actionLabel="Write a review"
                onAction={() => setReviewOpen(true)}
              />
            )}
          </View>

          <View>
            <SectionHeader
              title={`Customer Q&A${data?.questions?.length ? ` (${data.questions.length})` : ""}`}
              actionLabel="Ask a question"
              onAction={() => setAskOpen(true)}
            />
            {data?.questions?.length ? (
              <View style={{ gap: spacing.sm }}>
                {data.questions.slice(0, 4).map((q) => (
                  <View key={q.id} style={styles.review}>
                    <Text style={styles.reviewAuthor}>Q: {q.question}</Text>
                    {q.answers?.length ? (
                      q.answers.map((ans) => (
                        <View key={ans.id} style={styles.vendorReply}>
                          <Text style={styles.vendorReplyLabel}>
                            {ans.is_official || ans.isVendor
                              ? "✓ Official seller answer"
                              : "Community answer"}
                          </Text>
                          <Text style={styles.vendorReplyText}>
                            {ans.answer}
                          </Text>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.metaText}>
                        Awaiting seller response
                      </Text>
                    )}
                  </View>
                ))}
              </View>
            ) : (
              <Panel padded={false}>
                <ListRow
                  icon="help-circle-outline"
                  title="Ask the vendor a question"
                  subtitle="Public Q&A answered by verified sellers & buyers"
                  onPress={() => setAskOpen(true)}
                  last
                />
              </Panel>
            )}
          </View>

          {data?.related.length ? (
            <View style={{ marginHorizontal: -spacing.lg }}>
              <SectionHeader title="You may also like" />
              <ProductRail
                products={data.related}
                onSelect={(item) => navigation.push("Product", { id: item.id })}
              />
            </View>
          ) : null}
        </View>

        <ScreenFooter
          navigation={navigation}
          onBackToTop={() =>
            scrollRef.current?.scrollTo({ y: 0, animated: true })
          }
          style={{ marginHorizontal: -spacing.lg, marginTop: spacing.lg }}
        />
      </ScrollView>

      <View
        style={[
          styles.stickyBar,
          { paddingBottom: insets.bottom + spacing.sm },
        ]}
      >
        <Button
          title="Add to cart"
          variant="secondary"
          onPress={() => add(false)}
          disabled={!inStock}
          style={{ flex: 1 }}
          icon="cart-outline"
        />
        <Button
          title={inStock ? "Buy now" : "Sold out"}
          onPress={() => add(true)}
          disabled={!inStock}
          style={{ flex: 1 }}
        />
      </View>

      <BottomSheet
        visible={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Review this product"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          <Text style={styles.sheetLabel}>Your rating</Text>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable
                key={star}
                onPress={() => setReviewRating(star)}
                accessibilityRole="button"
                accessibilityLabel={`${star} star`}
                hitSlop={4}
              >
                <Ionicons
                  name={star <= reviewRating ? "star" : "star-outline"}
                  size={30}
                  color={colors.accent[500]}
                />
              </Pressable>
            ))}
          </View>
          <TextArea
            label="Your review"
            value={reviewComment}
            onChangeText={setReviewComment}
            placeholder="How was the quality, delivery and value?"
            maxLength={1000}
            minHeight={110}
          />
          <Button
            title="Publish review"
            onPress={submitReview}
            loading={reviewBusy}
            fullWidth
          />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={askOpen}
        onClose={() => setAskOpen(false)}
        title="Ask the vendor"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          <Input
            label="Your question"
            value={question}
            onChangeText={setQuestion}
            placeholder="Ask about sizing, stock, delivery or compatibility"
            multiline
          />
          <Button
            title="Post question"
            loading={askBusy}
            onPress={async () => {
              if (!guard("ask product questions")) return;
              if (question.trim().length < 5) {
                toast.error("Enter a question of at least 5 characters");
                return;
              }
              setAskBusy(true);
              try {
                await askProductQuestion(id, question.trim());
                setAskOpen(false);
                setQuestion("");
                toast.success("Question posted — the vendor has been notified");
                refresh();
              } catch (err) {
                toast.error(
                  (err as any)?.response?.data?.error?.message ??
                    "Could not submit your question",
                );
              } finally {
                setAskBusy(false);
              }
            }}
            fullWidth
          />
        </View>
      </BottomSheet>
    </View>
  );
}

function ReviewRow({ review }: { review: Review }) {
  const author = review.user
    ? `${review.user.first_name ?? ""} ${review.user.last_name ?? ""}`.trim()
    : "WMPC shopper";
  return (
    <View style={styles.review}>
      <View style={styles.reviewHead}>
        <View style={styles.reviewAvatar}>
          <Text style={styles.reviewInitials}>
            {initials(review.user?.first_name, review.user?.last_name, "W")}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.reviewAuthor}>{author || "WMPC shopper"}</Text>
          <Text style={styles.reviewMeta}>
            {"★".repeat(review.rating)}
            {"☆".repeat(Math.max(0, 5 - review.rating))} ·{" "}
            {timeAgo(review.created_at)}
            {review.is_verified_purchase ? " · Verified purchase" : ""}
          </Text>
        </View>
      </View>
      {review.comment ? (
        <Text style={styles.reviewBody}>{review.comment}</Text>
      ) : null}
      {Array.isArray(review.images) && review.images.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.xs, marginTop: spacing.xs }}
        >
          {review.images.map((uri, idx) => (
            <Image
              key={`${review.id}-img-${idx}`}
              source={{ uri }}
              contentFit="cover"
              style={{
                width: 64,
                height: 64,
                borderRadius: radius.md,
                backgroundColor: colors.silver[100],
              }}
            />
          ))}
        </ScrollView>
      ) : null}
      {review.vendor_reply ? (
        <View style={styles.vendorReply}>
          <Text style={styles.vendorReplyLabel}>Vendor replied</Text>
          <Text style={styles.vendorReplyText}>{review.vendor_reply}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  floatingHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    zIndex: 3,
  },
  imageFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  imageFallbackText: { ...typography.caption, color: colors.text.muted },
  pager: {
    position: "absolute",
    right: spacing.md,
    bottom: spacing.md,
    backgroundColor: "rgba(19,26,34,0.72)",
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  pagerText: { ...typography.micro, color: "#ffffff", letterSpacing: 0 },
  flashBanner: {
    position: "absolute",
    left: spacing.md,
    bottom: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#f7e084",
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  flashText: {
    ...typography.micro,
    color: "#2b1f06",
    fontWeight: "800",
    letterSpacing: 0,
  },
  body: { padding: spacing.lg, gap: spacing.lg },
  titleBlock: { gap: 6 },
  name: { ...typography.hero, color: colors.text.primary },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  rating: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.accent[700],
  },
  metaText: { ...typography.small, color: colors.text.muted },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  price: { ...typography.display, color: colors.primary[800] },
  strike: {
    ...typography.body,
    color: colors.text.faint,
    textDecorationLine: "line-through",
  },
  vendorCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  vendorAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
  },
  vendorInitials: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.primary[800],
  },
  vendorName: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  vendorMeta: { ...typography.small, color: colors.text.muted },
  options: { gap: spacing.md },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  qtyLabel: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  stepButton: {
    width: 42,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyValue: {
    ...typography.body,
    fontWeight: "800",
    color: colors.text.primary,
    minWidth: 28,
    textAlign: "center",
  },
  description: {
    ...typography.body,
    color: colors.text.secondary,
    lineHeight: 22,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: spacing.sm,
  },
  review: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 6,
  },
  reviewHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  reviewAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.silver[100],
    alignItems: "center",
    justifyContent: "center",
  },
  reviewInitials: {
    ...typography.micro,
    fontWeight: "800",
    color: colors.text.secondary,
    letterSpacing: 0,
  },
  reviewAuthor: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.text.primary,
  },
  reviewMeta: { ...typography.small, color: colors.text.muted },
  reviewBody: {
    ...typography.caption,
    color: colors.text.secondary,
    lineHeight: 18,
  },
  vendorReply: {
    backgroundColor: colors.silver[50],
    borderRadius: radius.sm,
    padding: spacing.sm,
    gap: 2,
  },
  vendorReplyLabel: {
    ...typography.micro,
    color: colors.primary[800],
    fontWeight: "800",
    letterSpacing: 0,
  },
  vendorReplyText: {
    ...typography.small,
    color: colors.text.secondary,
    lineHeight: 16,
  },
  stickyBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...shadows.bar,
  },
  sheetLabel: {
    ...typography.small,
    fontWeight: "700",
    color: colors.text.secondary,
  },
  stars: { flexDirection: "row", gap: 8 },
});
