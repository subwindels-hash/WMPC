import type { NavigationContainerRefWithCurrent } from "@react-navigation/native";
import type { InfoPageKey, RootStackParamList } from "./types";

/**
 * Maps a WMPC web URL (banner CTA, announcement link, CMS content, deep link)
 * onto a mobile route. Anything that has no native equivalent opens as an
 * in-app informational screen instead of a dead button.
 */
export type RootNav = NavigationContainerRefWithCurrent<RootStackParamList>;

export function openPath(
  navigation: RootNav | { navigate: (name: never, params?: never) => void },
  rawUrl?: string | null,
) {
  if (!rawUrl) return;
  const nav = navigation as RootNav;
  let path = rawUrl.trim();
  // Absolute URLs on the WMPC domains are treated as internal.
  const absolute = path.match(
    /^https?:\/\/(?:www\.)?(?:wmpc\.windels\.com|windels\.com|windelslife\.com)(\/.*)?$/i,
  );
  if (absolute) path = absolute[1] ?? "/";
  if (/^https?:\/\//i.test(path)) return; // external link — caller handles
  const [pathname, queryString] = path.split("?");
  const clean = pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(queryString ?? "");
  const number = (key: string) => {
    const value = Number(params.get(key));
    return Number.isFinite(value) && value > 0 ? value : undefined;
  };

  if (clean === "/" || clean === "/home") return nav.navigate("Tabs");
  const productMatch = clean.match(/^\/products\/(\d+)$/);
  if (productMatch)
    return nav.navigate("Product", { id: Number(productMatch[1]) });
  if (
    clean === "/products" ||
    clean === "/search" ||
    clean === "/deals" ||
    clean === "/categories"
  ) {
    if (clean === "/categories") return nav.navigate("Categories");
    if (clean === "/deals")
      return nav.navigate("ProductList", {
        deals: true,
        title: "Deals & flash sales",
      });
    return nav.navigate("ProductList", {
      q: params.get("q") ?? undefined,
      categoryId: number("categoryId"),
      productType: params.get("productType") ?? undefined,
      deals: params.get("deals") === "1" ? true : undefined,
      sort: "relevance",
      title: params.get("q")
        ? `Results for “${params.get("q")}”`
        : "Shop all products",
    });
  }
  const storeMatch = clean.match(/^\/(?:stores|store)\/(\d+)$/);
  if (storeMatch)
    return nav.navigate("VendorStore", { id: Number(storeMatch[1]) });
  if (clean === "/store") return nav.navigate("StoreList");
  if (clean === "/cart") return nav.navigate("Cart");
  if (clean === "/location") return nav.navigate("Location");
  if (clean === "/settings") return nav.navigate("Settings");
  if (clean === "/checkout") return nav.navigate("Checkout");
  if (clean === "/orders") return nav.navigate("Orders");
  const orderMatch = clean.match(/^\/orders\/(\d+)$/);
  if (orderMatch)
    return nav.navigate("OrderDetail", { id: Number(orderMatch[1]) });
  if (clean === "/wallet") return nav.navigate("Wallet");
  if (clean === "/wishlist") return nav.navigate("Wishlist");
  if (clean === "/notification-center" || clean === "/notifications")
    return nav.navigate("Notifications");
  if (clean === "/messages") return nav.navigate("Messages");
  if (clean === "/support") return nav.navigate("SupportTickets");
  if (clean === "/profile") return nav.navigate("Account");
  if (clean === "/security") return nav.navigate("Security");
  if (clean === "/subscriptions" || clean === "/plans")
    return nav.navigate("Subscriptions");
  if (clean === "/service-categories" || clean === "/services/professionals")
    return nav.navigate("ServiceCategory");
  if (clean === "/services/post" || clean === "/post-service")
    return nav.navigate("PostService");
  if (clean === "/services")
    return nav.navigate("Services", {
      type: params.get("type") ?? undefined,
    });
  if (clean === "/library") return nav.navigate("Library");
  if (clean === "/bookings") return nav.navigate("Bookings");
  if (clean === "/events") return nav.navigate("Events");
  const eventMatch = clean.match(/^\/events\/(\d+)$/);
  if (eventMatch)
    return nav.navigate("EventDetail", { id: Number(eventMatch[1]) });
  if (clean === "/auctions") return nav.navigate("Auctions");
  const auctionMatch = clean.match(/^\/auctions\/(\d+)$/);
  if (auctionMatch)
    return nav.navigate("AuctionDetail", { id: Number(auctionMatch[1]) });
  if (clean === "/live") return nav.navigate("Live");
  const liveMatch = clean.match(/^\/live\/(\d+)$/);
  if (liveMatch)
    return nav.navigate("LivePlayer", { id: Number(liveMatch[1]) });
  if (clean === "/food" || clean === "/food-vendors") return nav.navigate("Food");
  const foodMatch = clean.match(/^\/food\/(\d+)$/);
  if (foodMatch)
    return nav.navigate("FoodVendor", { id: Number(foodMatch[1]) });
  if (clean === "/gift-cards") return nav.navigate("GiftCards");
  const giftCardMatch = clean.match(/^\/gift-cards\/(\d+)$/);
  if (giftCardMatch)
    return nav.navigate("GiftCardDetail", { id: Number(giftCardMatch[1]) });
  if (clean === "/recently-viewed") return nav.navigate("RecentlyViewed");
  const courseMatch = clean.match(/^\/courses\/(\d+)$/);
  if (courseMatch)
    return nav.navigate("CoursePlayer", { id: Number(courseMatch[1]) });
  if (clean === "/flights" || clean === "/travel")
    return nav.navigate("Flights");
  if (clean === "/installments") return nav.navigate("Installments");
  if (clean === "/forum") return nav.navigate("Forum");
  const forumTopicMatch = clean.match(/^\/forum\/(\d+)$/);
  if (forumTopicMatch)
    return nav.navigate("ForumTopic", { topicId: Number(forumTopicMatch[1]) });
  const chatMatch = clean.match(/^\/messages\/(\d+)$/);
  if (chatMatch)
    return nav.navigate("Chat", { conversationId: Number(chatMatch[1]) });
  // Pharmacy & healthcare. The mobile app has no clinical screens, and it must
  // never fake a storefront for regulated goods: the pharmacy hub, medicine
  // pages and prescription intake all land on the informational screen, which
  // links out to the web experience where the prescription gate runs.
  if (
    clean === "/pharmacy" ||
    clean.startsWith("/pharmacy/")
  ) {
    return nav.navigate("Info", { page: "pharmacy" });
  }
  if (clean === "/animal-livestock")
    return nav.navigate("ProductList", {
      productType: "ANIMAL",
      title: "Animal & livestock",
    });
  if (clean === "/stores" || clean === "/vendors")
    return nav.navigate("StoreList");
  if (clean === "/blog") return nav.navigate("Blog");
  const blogMatch = clean.match(/^\/blog\/([^/]+)$/);
  if (blogMatch) return nav.navigate("BlogPost", { slug: blogMatch[1] });
  if (clean === "/help") return nav.navigate("Help");
  const helpMatch = clean.match(/^\/help\/([^/]+)$/);
  if (helpMatch) return nav.navigate("HelpArticle", { slug: helpMatch[1] });
  if (clean === "/faq") return nav.navigate("FAQ");
  if (clean === "/track-order") return nav.navigate("TrackOrder");
  if (clean === "/affiliate") return nav.navigate("Affiliate");
  if (clean === "/recommendations") return nav.navigate("Recommendations");
  if (clean === "/login" || clean === "/customer/login")
    return nav.navigate("Auth");
  if (clean === "/vendor/login") return nav.navigate("VendorLogin");
  if (clean === "/delivery/login") return nav.navigate("DeliveryLogin");
  if (clean === "/admin/login" || clean === "/super-admin/login")
    return nav.navigate("AdminLogin");
  if (clean === "/register" || clean === "/customer/register")
    return nav.navigate("Register");
  if (clean === "/vendor/register")
    return nav.navigate("Register", { role: "VENDOR" });
  if (clean === "/sell" || clean === "/vendor/onboarding")
    return nav.navigate("Register");
  if (clean.startsWith("/vendor")) return nav.navigate("VendorWorkspace");
  if (clean.startsWith("/dashboard/vendor"))
    return nav.navigate("VendorWorkspace");
  if (clean.startsWith("/dashboard/delivery"))
    return nav.navigate("DeliveryWorkspace");
  if (
    clean.startsWith("/dashboard/admin") ||
    clean.startsWith("/dashboard/super-admin")
  ) {
    return nav.navigate("AdminWorkspace");
  }
  const info = infoPageFor(clean);
  if (info) return nav.navigate("Info", { page: info });
  return nav.navigate("Info", { page: "about" });
}

export function infoPageFor(path: string): InfoPageKey | null {
  switch (path) {
    case "/about":
      return "about";
    case "/terms":
      return "terms";
    case "/privacy":
      return "privacy";
    case "/policies":
      return "policies";
    case "/payment-information":
    case "/payments":
      return "payments";
    case "/shipping":
      return "shipping";
    case "/returns":
      return "returns";
    case "/security":
      return "security";
    case "/accessibility":
      return "accessibility";
    case "/contact":
      return "contact";
    case "/delivery":
    case "/delivery-framework":
      return "delivery";
    case "/customer-care":
      return "customer-care";
    case "/trust-reputation":
      return "trust-reputation";
    case "/pharmacy":
    case "/pharmacy/services":
      return "pharmacy";
    default:
      return null;
  }
}
