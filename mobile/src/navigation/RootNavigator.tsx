import React, { useEffect, useState } from "react";
import {
  NavigationContainer,
  LinkingOptions,
  DefaultTheme,
  getStateFromPath,
  useNavigation,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Linking from "expo-linking";

import { useAppDispatch, useAppSelector } from "../store";
import { bootstrapAuth, sessionExpired } from "../store/authSlice";
import { hydrateCart, selectCartCount } from "../store/cartSlice";
import { hydrateLocation } from "../store/locationSlice";
import { hydratePrefs } from "../store/prefsSlice";
import { loadPlatformFeatures } from "../store/featuresSlice";
import { setSessionExpiredHandler } from "../api/client";
import { markStartupStage } from "../observability/metrics";

import { HomeScreen } from "../screens/home/HomeScreen";
import { CategoriesScreen } from "../screens/catalog/CategoriesScreen";
import { ProductListScreen } from "../screens/catalog/ProductListScreen";
import {
  RecentlyViewedScreen,
  RecommendationsScreen,
} from "../screens/catalog/DiscoveryScreens";
import { ProductScreen } from "../screens/product/ProductScreen";
import { SearchScreen } from "../screens/search/SearchScreen";
import { AssistantScreen } from "../screens/assistant/AssistantScreen";
import { ServiceListingScreen } from "../screens/services/ServiceListingScreen";
import { CartScreen } from "../screens/cart/CartScreen";
import { CheckoutScreen } from "../screens/checkout/CheckoutScreen";
import { OrdersScreen } from "../screens/orders/OrdersScreen";
import { OrderDetailScreen } from "../screens/orders/OrderDetailScreen";
import { TrackOrderScreen } from "../screens/orders/TrackOrderScreen";
import { WalletScreen } from "../screens/wallet/WalletScreen";
import { AccountScreen } from "../screens/account/AccountScreen";
import { AccountSecurityScreen } from "../screens/account/AccountSecurityScreen";
import {
  ProfileEditScreen,
  SecurityScreen,
  SettingsScreen,
} from "../screens/account/ProfileScreens";
import { LocationScreen } from "../screens/account/LocationScreen";
import { WishlistScreen } from "../screens/account/WishlistScreen";
import { NotificationsScreen } from "../screens/account/NotificationsScreen";
import {
  AffiliateScreen,
  BookingsScreen,
  GiftCardDetailScreen,
  GiftCardsScreen,
  LibraryScreen,
  SubscriptionScreen,
} from "../screens/account/AccountExtras";
import { MessagesScreen, ChatScreen } from "../screens/messages/MessagesScreen";
import { SupportTicketsScreen } from "../screens/support/SupportTicketsScreen";
import {
  StoreListScreen,
  VendorStoreScreen,
} from "../screens/store/StoreScreens";
import { LoginScreen } from "../screens/auth/LoginScreen";
import { RegisterScreen } from "../screens/auth/RegisterScreen";
import {
  AdminLoginScreen,
  DeliveryLoginScreen,
  VendorLoginScreen,
} from "../screens/auth/StaffLoginScreens";
import {
  ForgotPasswordScreen,
  ResetPasswordScreen,
} from "../screens/auth/PasswordScreens";
import { BlogScreen, BlogPostScreen } from "../screens/content/BlogScreens";
import {
  FAQScreen,
  HelpArticleScreen,
  HelpScreen,
} from "../screens/content/HelpScreens";
import { InfoScreen } from "../screens/content/InfoScreen";
import { ServicesScreen } from "../screens/content/ServicesScreen";
import { ServiceCategoryScreen } from "../screens/services/ServiceCategoryScreen";
import { PostServiceScreen } from "../screens/services/PostServiceScreen";
import {
  EventsScreen,
  EventDetailScreen,
} from "../screens/content/EventScreens";
import {
  AuctionsScreen,
  AuctionDetailScreen,
} from "../screens/content/AuctionScreens";
import { LiveScreen, LivePlayerScreen } from "../screens/content/LiveScreens";
import { FoodScreen, FoodVendorScreen } from "../screens/content/FoodScreens";
import {
  CoursePlayerScreen,
  FlightsScreen,
  ForumScreen,
  ForumTopicScreen,
  InstallmentsScreen,
} from "../screens/content/ParityScreens";
import { ServiceMarketplaceScreen } from "../screens/content/ServiceMarketplaceScreen";
import { VoiceConciergeScreen } from "../screens/content/VoiceConciergeScreen";
import { BotCheckoutScreen } from "../screens/content/BotCheckoutScreen";
import { CommunityScreen } from "../screens/content/CommunityScreen";
import { registerExpoPushNotifications } from "../services/pushNotifications.service";
import { AccessDeniedScreen } from "../screens/system/AccessDeniedScreen";
import { infoPageFor } from "./linkRouter";
import { rootNavigationRef } from "./navigationRef";
import { Loading } from "../components/ui/Loading";

import {
  VendorHomeScreen,
  VendorProductsScreen,
  VendorProductFormScreen,
} from "../screens/vendor/VendorScreens";
import {
  VendorAnalyticsScreen,
  VendorCouponsScreen,
  VendorKitchenScreen,
  VendorOnboardingScreen,
  VendorOrdersScreen,
  VendorSettlementsScreen,
  VendorStoreSettingsScreen,
} from "../screens/vendor/VendorOpsScreens";
import {
  DeliveryHomeScreen,
  DeliveryJobScreen,
} from "../screens/delivery/DeliveryScreens";
import {
  AdminAnnouncementsScreen,
  AdminFeatureFlagsScreen,
  AdminHomeScreen,
  AdminRefundsScreen,
  AdminReportsScreen,
  AdminConfigurationScreen,
  AdminSupportScreen,
  AdminUserDetailScreen,
  AdminUsersScreen,
} from "../screens/admin/AdminScreens";

import { MenuSheet } from "../components/nav/MenuSheet";
import { colors } from "../theme/tokens";
import type {
  AdminStackParamList,
  DeliveryStackParamList,
  MainTabParamList,
  RootStackParamList,
  VendorStackParamList,
} from "./types";

const RootStack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();
const VendorStack = createNativeStackNavigator<VendorStackParamList>();
const DeliveryStack = createNativeStackNavigator<DeliveryStackParamList>();
const AdminStack = createNativeStackNavigator<AdminStackParamList>();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.background,
    card: colors.surface,
    primary: colors.primary[600],
  },
};

const num = { parse: { id: Number } };

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [
    Linking.createURL("/"),
    "https://wmpc.windels.com",
    "https://www.wmpc.windels.com",
    "wmpc://",
  ],
  config: {
    screens: {
      Tabs: {
        screens: {
          Home: "",
          Categories: "categories",
          SearchTab: "search",
          CartTab: "cart",
          AccountTab: "account",
        },
      },
      Auth: "login",
      Register: "register",
      VendorLogin: "vendor/login",
      DeliveryLogin: "delivery/login",
      AdminLogin: "admin/login",
      ForgotPassword: "forgot-password",
      ResetPassword: "reset-password",
      Product: { path: "products/:id", parse: num.parse },
      ProductList: "products",
      StoreList: "store",
      VendorStore: { path: "stores/:id", parse: num.parse },
      Checkout: "checkout",
      Orders: "orders",
      OrderDetail: { path: "orders/:id", parse: num.parse },
      TrackOrder: "track-order",
      Wallet: "wallet",
      Wishlist: "wishlist",
      Notifications: "notification-center",
      Messages: "messages",
      Chat: {
        path: "messages/:conversationId",
        parse: { conversationId: Number },
      },
      SupportTickets: "support",
      ProfileEdit: "profile",
      Security: "security",
      Settings: "settings",
      Subscriptions: "subscriptions",
      Library: "library",
      Bookings: "bookings",
      Events: "events",
      EventDetail: { path: "events/:id", parse: num.parse },
      Auctions: "auctions",
      AuctionDetail: { path: "auctions/:id", parse: num.parse },
      Live: "live",
      LivePlayer: { path: "live/:id", parse: num.parse },
      Food: "food",
      FoodVendor: { path: "food/:id", parse: num.parse },
      GiftCards: "gift-cards",
      GiftCardDetail: { path: "gift-cards/:id", parse: num.parse },
      Blog: "blog",
      BlogPost: "blog/:slug",
      Help: "help",
      HelpArticle: "help/:slug",
      FAQ: "faq",
      Affiliate: "affiliate",
      CoursePlayer: { path: "courses/:id", parse: num.parse },
      Flights: "flights",
      Installments: "installments",
      Forum: "forum",
      ForumTopic: { path: "forum/:topicId", parse: { topicId: Number } },
      ServiceMarketplace: "services",
      VoiceConcierge: "services/voice",
      BotCheckout: {
        path: "checkout/:channel",
        parse: {
          channel: (v: string) => (v === "wa" ? ("wa" as const) : ("tg" as const)),
          amount: (v: string) => Number(v),
          exp: (v: string) => Number(v),
        },
      },
      Community: { path: "communities/:id", parse: { id: Number } },
      RecentlyViewed: "recently-viewed",
      Recommendations: "recommendations",
      VendorWorkspace: "vendor",
      DeliveryWorkspace: "dashboard/delivery",
      AdminWorkspace: "dashboard/admin",
    },
  },
  // Marketing/legal pages all resolve to the in-app Info screen. React
  // Navigation can only map one path per screen, so unmatched legal paths are
  // translated here instead of dropping the user on the home tab.
  getStateFromPath: (path, options) => {
    const state = getStateFromPath(path, options);
    if (state) return state;
    const clean = `/${path.replace(/^\/+/, "")}`;
    const page = infoPageFor(clean);
    if (page) return { routes: [{ name: "Info", params: { page } }] } as never;
    return { routes: [{ name: "Tabs" }] } as never;
  },
};

function WorkspaceTabIcon({ color, size }: { color: string; size: number }) {
  const role = useAppSelector((s) => s.auth.user?.roleName);
  const icon =
    role === "VENDOR"
      ? "storefront"
      : role === "DELIVERY"
        ? "bicycle"
        : "shield-checkmark";
  return <Ionicons name={icon} size={size} color={color} />;
}

/**
 * The assistant lives at the tab root, so it is mounted from the tab navigator
 * but keeps the exact stack screen (same `/ai/assistant/turn` contract). The
 * `embedded` flag hides the header back arrow, which only makes sense when the
 * screen is pushed on the root stack.
 */
function AssistantTabScreen() {
  const navigation = useNavigation<any>();
  return (
    <AssistantScreen
      navigation={navigation}
      route={{ key: "AssistantTab", name: "Assistant" } as never}
      embedded
    />
  );
}

/**
 * The menu tab never mounts: its press is intercepted (see `listeners` below) to
 * open the sheet instead of navigating, so there is no empty route to render or
 * to land on from the back button.
 */
function MenuTabScreen() {
  return null;
}

function MainTabs() {
  // The icon bar owns the home-indicator inset so the footer can sit flush on
  // top of it: bar height = icon area + inset, and the inset is padded inside
  // the bar rather than left as empty screen space below it.
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const role = useAppSelector((s) => s.auth.user?.roleName);
  const cartCount = useAppSelector((s) => selectCartCount(s.cart.items));
  const isVendor = role === "VENDOR";
  const isDelivery = role === "DELIVERY";
  const isAdmin =
    role === "ADMIN" || role === "SUPER_ADMIN" || role === "CONTROL_ADMIN";
  const staff = isVendor || isDelivery || isAdmin;

  return (
    <>
    <Tab.Navigator
      key={role ?? "guest"}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary[700],
        tabBarInactiveTintColor: colors.text.muted,
        // Icon-only bar: no text labels, so the icons get the full 56px of the
        // bar and sit optically centred. Screen titles are still set per tab
        // (they drive the accessibility label and stack headers); they are just
        // not rendered here.
        tabBarShowLabel: false,
        tabBarStyle: {
          height: 58 + insets.bottom,
          paddingTop: 0,
          paddingBottom: insets.bottom,
          borderTopColor: colors.border,
          backgroundColor: colors.surface,
        },
        tabBarIconStyle: {
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
        },
        tabBarIcon: ({ color, size, focused }) => {
          if (route.name === "WorkspaceTab")
            return <WorkspaceTabIcon color={color} size={size} />;
          // One glyph per tab; the assistant uses the platform's AI star
          // (`sparkles`), never a portrait — it is an AI capability, not a person.
          const map: Record<string, keyof typeof Ionicons.glyphMap> = {
            Home: focused ? "home" : "home-outline",
            Categories: focused ? "grid" : "grid-outline",
            SearchTab: focused ? "search" : "search-outline",
            AssistantTab: focused ? "sparkles" : "sparkles-outline",
            MenuTab: menuOpen ? "menu" : "menu-outline",
            CartTab: focused ? "cart" : "cart-outline",
            AccountTab: focused ? "person" : "person-outline",
          };
          return (
            <Ionicons
              name={map[route.name] ?? "ellipse-outline"}
              size={size}
              color={color}
            />
          );
        },
      })}
    >
      {staff ? (
        <Tab.Screen
          name="WorkspaceTab"
          options={{
            title: isVendor ? "Dashboard" : isDelivery ? "Jobs" : "Admin",
          }}
          component={
            isVendor
              ? VendorWorkspace
              : isDelivery
                ? DeliveryWorkspace
                : AdminWorkspace
          }
        />
      ) : null}
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ title: "Home" }}
      />
      <Tab.Screen
        name="Categories"
        component={CategoriesScreen as unknown as React.ComponentType<{}>}
        options={{ title: "Shop" }}
      />
      {!staff ? (
        <Tab.Screen
          name="SearchTab"
          component={SearchScreen as unknown as React.ComponentType<{}>}
          options={{ title: "Search" }}
        />
      ) : null}
      <Tab.Screen
        name="AssistantTab"
        component={AssistantTabScreen}
        options={{
          title: "Assistant",
          tabBarAccessibilityLabel: "WMPC AI Assistant",
        }}
      />
      <Tab.Screen
        name="CartTab"
        component={CartScreen as unknown as React.ComponentType<{}>}
        options={{
          title: "Cart",
          tabBarBadge:
            cartCount > 0 ? (cartCount > 99 ? "99+" : cartCount) : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.primary[600],
            fontSize: 9,
          },
        }}
      />
      <Tab.Screen
        name="AccountTab"
        component={AccountScreen as unknown as React.ComponentType<{}>}
        options={{ title: "Account" }}
      />
      <Tab.Screen
        name="MenuTab"
        component={MenuTabScreen}
        options={{
          title: "Menu",
          tabBarAccessibilityLabel: "Menu",
        }}
        listeners={{
          // Intercept: open the sheet, stay on the current tab.
          tabPress: (event) => {
            event.preventDefault();
            setMenuOpen(true);
          },
        }}
      />
    </Tab.Navigator>
    <MenuSheet visible={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
}

function WorkspaceFallback() {
  return (
    <AccessDeniedScreen
      navigation={useNavigation<any>()}
      route={{ key: "AccessDenied", name: "AccessDenied" } as never}
    />
  );
}

function VendorNavigator() {
  const role = useAppSelector((s) => s.auth.user?.roleName);
  if (role !== "VENDOR") return <WorkspaceFallback />;
  return (
    <VendorStack.Navigator screenOptions={{ headerShown: false }}>
      <VendorStack.Screen name="VendorHome" component={VendorHomeScreen} />
      <VendorStack.Screen
        name="VendorProducts"
        component={VendorProductsScreen}
      />
      <VendorStack.Screen
        name="VendorProductForm"
        component={VendorProductFormScreen}
      />
      <VendorStack.Screen name="VendorOrders" component={VendorOrdersScreen} />
      <VendorStack.Screen
        name="VendorAnalytics"
        component={VendorAnalyticsScreen}
      />
      <VendorStack.Screen
        name="VendorSettlements"
        component={VendorSettlementsScreen}
      />
      <VendorStack.Screen
        name="VendorCoupons"
        component={VendorCouponsScreen}
      />
      <VendorStack.Screen
        name="VendorStoreSettings"
        component={VendorStoreSettingsScreen}
      />
      <VendorStack.Screen
        name="VendorOnboarding"
        component={VendorOnboardingScreen}
      />
      <VendorStack.Screen
        name="VendorKitchen"
        component={VendorKitchenScreen}
      />
    </VendorStack.Navigator>
  );
}

function DeliveryNavigator() {
  const role = useAppSelector((s) => s.auth.user?.roleName);
  if (role !== "DELIVERY") return <WorkspaceFallback />;
  return (
    <DeliveryStack.Navigator screenOptions={{ headerShown: false }}>
      <DeliveryStack.Screen
        name="DeliveryHome"
        component={DeliveryHomeScreen}
      />
      <DeliveryStack.Screen name="DeliveryJob" component={DeliveryJobScreen} />
    </DeliveryStack.Navigator>
  );
}

function AdminNavigator() {
  const role = useAppSelector((s) => s.auth.user?.roleName);
  const allowed =
    role === "ADMIN" || role === "SUPER_ADMIN" || role === "CONTROL_ADMIN";
  if (!allowed) return <WorkspaceFallback />;
  return (
    <AdminStack.Navigator screenOptions={{ headerShown: false }}>
      <AdminStack.Screen name="AdminHome" component={AdminHomeScreen} />
      <AdminStack.Screen name="AdminUsers" component={AdminUsersScreen} />
      <AdminStack.Screen
        name="AdminUserDetail"
        component={AdminUserDetailScreen}
      />
      <AdminStack.Screen name="AdminRefunds" component={AdminRefundsScreen} />
      <AdminStack.Screen name="AdminSupport" component={AdminSupportScreen} />
      <AdminStack.Screen
        name="AdminFeatureFlags"
        component={AdminFeatureFlagsScreen}
      />
      <AdminStack.Screen
        name="AdminAnnouncements"
        component={AdminAnnouncementsScreen}
      />
      <AdminStack.Screen name="AdminReports" component={AdminReportsScreen} />
      <AdminStack.Screen
        name="AdminConfiguration"
        component={AdminConfigurationScreen}
      />
    </AdminStack.Navigator>
  );
}

function VendorWorkspace() {
  return <VendorNavigator />;
}
function DeliveryWorkspace() {
  return <DeliveryNavigator />;
}
function AdminWorkspace() {
  return <AdminNavigator />;
}

const STARTUP_FALLBACK_MS = 800;

export function RootNavigator() {
  const dispatch = useAppDispatch();
  const authLoading = useAppSelector((s) => s.auth.isLoading);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const hydratedCart = useAppSelector((s) => s.cart.hydrated);
  const [startupFallbackReached, setStartupFallbackReached] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    void registerExpoPushNotifications().catch(() => undefined);
  }, [isAuthenticated]);

  useEffect(() => {
    const timer = setTimeout(() => setStartupFallbackReached(true), STARTUP_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    markStartupStage("bootstrap:dispatch");
    setSessionExpiredHandler(() => dispatch(sessionExpired()));
    void dispatch(bootstrapAuth());
    void dispatch(hydrateCart());
    void dispatch(hydratePrefs());
    void dispatch(hydrateLocation());
    void dispatch(loadPlatformFeatures());
    return () => setSessionExpiredHandler(null);
  }, [dispatch]);

  // Cold-start completion marker for the on-device metrics buffer.
  const hydrationGateOpen = !(authLoading && !hydratedCart && !startupFallbackReached);
  useEffect(() => {
    if (hydrationGateOpen) markStartupStage("bootstrap:ready");
  }, [hydrationGateOpen]);

  // Fast bootstrap wins immediately. The 800 ms maximum only bounds the
  // splash; hydration continues and role-aware guards still apply afterward.
  if (authLoading && !hydratedCart && !startupFallbackReached) {
    return <Loading fullScreen label="Preparing your marketplace…" tagline />;
  }

  return (
    <NavigationContainer
      ref={rootNavigationRef}
      theme={navTheme}
      linking={linking}
      fallback={<Loading fullScreen label="Loading page…" />}
    >
      <RootStack.Navigator
        screenOptions={{ headerShown: false, animation: "slide_from_right" }}
      >
        <RootStack.Screen name="Tabs" component={MainTabs} />
        <RootStack.Screen
          name="Auth"
          component={LoginScreen}
          options={{ presentation: "modal" }}
        />
        <RootStack.Screen name="Register" component={RegisterScreen} />
        <RootStack.Screen
          name="VendorLogin"
          component={VendorLoginScreen}
          options={{ presentation: "modal" }}
        />
        <RootStack.Screen
          name="DeliveryLogin"
          component={DeliveryLoginScreen}
          options={{ presentation: "modal" }}
        />
        <RootStack.Screen
          name="AdminLogin"
          component={AdminLoginScreen}
          options={{ presentation: "modal" }}
        />
        <RootStack.Screen
          name="ForgotPassword"
          component={ForgotPasswordScreen}
        />
        <RootStack.Screen
          name="ResetPassword"
          component={ResetPasswordScreen}
        />
        <RootStack.Screen name="Product" component={ProductScreen} />
        <RootStack.Screen name="ProductList" component={ProductListScreen} />
        <RootStack.Screen name="Search" component={SearchScreen} />
        <RootStack.Screen name="Assistant" component={AssistantScreen} />
        <RootStack.Screen name="ServiceListing" component={ServiceListingScreen} />
        <RootStack.Screen name="Categories" component={CategoriesScreen} />
        <RootStack.Screen name="StoreList" component={StoreListScreen} />
        <RootStack.Screen name="VendorStore" component={VendorStoreScreen} />
        <RootStack.Screen name="Cart" component={CartScreen} />
        <RootStack.Screen name="Location" component={LocationScreen} />
        <RootStack.Screen name="Checkout" component={CheckoutScreen} />
        <RootStack.Screen name="Orders" component={OrdersScreen} />
        <RootStack.Screen name="OrderDetail" component={OrderDetailScreen} />
        <RootStack.Screen name="TrackOrder" component={TrackOrderScreen} />
        <RootStack.Screen name="Wallet" component={WalletScreen} />
        <RootStack.Screen name="Wishlist" component={WishlistScreen} />
        <RootStack.Screen
          name="Notifications"
          component={NotificationsScreen}
        />
        <RootStack.Screen name="Messages" component={MessagesScreen} />
        <RootStack.Screen name="Chat" component={ChatScreen} />
        <RootStack.Screen
          name="SupportTickets"
          component={SupportTicketsScreen}
        />
        <RootStack.Screen name="Account" component={AccountScreen} />
        <RootStack.Screen name="ProfileEdit" component={ProfileEditScreen} />
        <RootStack.Screen name="Security" component={SecurityScreen} />
        <RootStack.Screen
          name="AccountSecurity"
          component={AccountSecurityScreen}
        />
        <RootStack.Screen name="Settings" component={SettingsScreen} />
        <RootStack.Screen name="Subscriptions" component={SubscriptionScreen} />
        <RootStack.Screen name="Library" component={LibraryScreen} />
        <RootStack.Screen name="Bookings" component={BookingsScreen} />
        <RootStack.Screen name="Affiliate" component={AffiliateScreen} />
        <RootStack.Screen name="CoursePlayer" component={CoursePlayerScreen} />
        <RootStack.Screen name="Flights" component={FlightsScreen} />
        <RootStack.Screen name="Installments" component={InstallmentsScreen} />
        <RootStack.Screen name="Forum" component={ForumScreen} />
        <RootStack.Screen name="ForumTopic" component={ForumTopicScreen} />
        <RootStack.Screen name="ServiceMarketplace" component={ServiceMarketplaceScreen} />
        <RootStack.Screen name="VoiceConcierge" component={VoiceConciergeScreen} />
        <RootStack.Screen name="BotCheckout" component={BotCheckoutScreen} />
        <RootStack.Screen name="Community" component={CommunityScreen} />
        <RootStack.Screen name="GiftCards" component={GiftCardsScreen} />
        <RootStack.Screen
          name="GiftCardDetail"
          component={GiftCardDetailScreen}
        />
        <RootStack.Screen name="Events" component={EventsScreen} />
        <RootStack.Screen name="EventDetail" component={EventDetailScreen} />
        <RootStack.Screen name="Auctions" component={AuctionsScreen} />
        <RootStack.Screen
          name="AuctionDetail"
          component={AuctionDetailScreen}
        />
        <RootStack.Screen name="Live" component={LiveScreen} />
        <RootStack.Screen name="LivePlayer" component={LivePlayerScreen} />
        <RootStack.Screen name="Food" component={FoodScreen} />
        <RootStack.Screen name="FoodVendor" component={FoodVendorScreen} />
        <RootStack.Screen name="Blog" component={BlogScreen} />
        <RootStack.Screen name="BlogPost" component={BlogPostScreen} />
        <RootStack.Screen name="Help" component={HelpScreen} />
        <RootStack.Screen name="HelpArticle" component={HelpArticleScreen} />
        <RootStack.Screen name="FAQ" component={FAQScreen} />
        <RootStack.Screen name="Info" component={InfoScreen} />
        <RootStack.Screen name="Services" component={ServicesScreen} />
        <RootStack.Screen name="ServiceCategory" component={ServiceCategoryScreen} />
        <RootStack.Screen name="PostService" component={PostServiceScreen} />
        <RootStack.Screen
          name="RecentlyViewed"
          component={RecentlyViewedScreen}
        />
        <RootStack.Screen
          name="Recommendations"
          component={RecommendationsScreen}
        />
        <RootStack.Screen name="VendorWorkspace" component={VendorNavigator} />
        <RootStack.Screen
          name="DeliveryWorkspace"
          component={DeliveryNavigator}
        />
        <RootStack.Screen name="AdminWorkspace" component={AdminNavigator} />
        <RootStack.Screen name="AccessDenied" component={AccessDeniedScreen} />
      </RootStack.Navigator>
    </NavigationContainer>
  );
}
