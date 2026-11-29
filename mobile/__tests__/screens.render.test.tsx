import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Provider } from "react-redux";
import { store } from "../src/store";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

type Screen = React.ComponentType<never>;

const cases: { name: string; Component: Screen; params?: object }[] = [
  { name: "ProductList", Component: require("../src/screens/catalog/ProductListScreen").ProductListScreen, params: { title: "Deals", deals: true, sort: "relevance" } },
  { name: "Categories", Component: require("../src/screens/catalog/CategoriesScreen").CategoriesScreen },
  { name: "Product", Component: require("../src/screens/product/ProductScreen").ProductScreen, params: { id: 1 } },
  { name: "Cart", Component: require("../src/screens/cart/CartScreen").CartScreen },
  { name: "Checkout", Component: require("../src/screens/checkout/CheckoutScreen").CheckoutScreen },
  { name: "Orders", Component: require("../src/screens/orders/OrdersScreen").OrdersScreen },
  { name: "OrderDetail", Component: require("../src/screens/orders/OrderDetailScreen").OrderDetailScreen, params: { id: 1 } },
  { name: "TrackOrder", Component: require("../src/screens/orders/TrackOrderScreen").TrackOrderScreen, params: { number: "WMPC-1" } },
  { name: "Wallet", Component: require("../src/screens/wallet/WalletScreen").WalletScreen },
  { name: "Account", Component: require("../src/screens/account/AccountScreen").AccountScreen },
  { name: "ProfileEdit", Component: require("../src/screens/account/ProfileScreens").ProfileEditScreen },
  { name: "Security", Component: require("../src/screens/account/ProfileScreens").SecurityScreen },
  { name: "Settings", Component: require("../src/screens/account/ProfileScreens").SettingsScreen },
  { name: "Wishlist", Component: require("../src/screens/account/WishlistScreen").WishlistScreen },
  { name: "Notifications", Component: require("../src/screens/account/NotificationsScreen").NotificationsScreen },
  { name: "Messages", Component: require("../src/screens/messages/MessagesScreen").MessagesScreen },
  { name: "SupportTickets", Component: require("../src/screens/support/SupportTicketsScreen").SupportTicketsScreen },
  { name: "StoreList", Component: require("../src/screens/store/StoreScreens").StoreListScreen },
  { name: "VendorStore", Component: require("../src/screens/store/StoreScreens").VendorStoreScreen, params: { id: 1, name: "Gadget World" } },
  { name: "Blog", Component: require("../src/screens/content/BlogScreens").BlogScreen },
  { name: "BlogPost", Component: require("../src/screens/content/BlogScreens").BlogPostScreen, params: { slug: "hello" } },
  { name: "Help", Component: require("../src/screens/content/HelpScreens").HelpScreen },
  { name: "FAQ", Component: require("../src/screens/content/HelpScreens").FAQScreen },
  { name: "Info", Component: require("../src/screens/content/InfoScreen").InfoScreen, params: { page: "about" } },
  { name: "InfoVendorSupport", Component: require("../src/screens/content/InfoScreen").InfoScreen, params: { page: "customer-care" } },
  { name: "InfoTrust", Component: require("../src/screens/content/InfoScreen").InfoScreen, params: { page: "trust-reputation" } },
  { name: "Services", Component: require("../src/screens/content/ServicesScreen").ServicesScreen },
  { name: "ServicesAirtime", Component: require("../src/screens/content/ServicesScreen").ServicesScreen, params: { type: "AIRTIME" } },
  { name: "Events", Component: require("../src/screens/content/EventScreens").EventsScreen },
  { name: "EventDetail", Component: require("../src/screens/content/EventScreens").EventDetailScreen, params: { id: 1 } },
  { name: "Auctions", Component: require("../src/screens/content/AuctionScreens").AuctionsScreen },
  { name: "AuctionDetail", Component: require("../src/screens/content/AuctionScreens").AuctionDetailScreen, params: { id: 1 } },
  { name: "Live", Component: require("../src/screens/content/LiveScreens").LiveScreen },
  { name: "Food", Component: require("../src/screens/content/FoodScreens").FoodScreen },
  { name: "FoodVendor", Component: require("../src/screens/content/FoodScreens").FoodVendorScreen, params: { id: 1 } },
  { name: "GiftCards", Component: require("../src/screens/account/AccountExtras").GiftCardsScreen },
  { name: "Subscriptions", Component: require("../src/screens/account/AccountExtras").SubscriptionScreen },
  { name: "Library", Component: require("../src/screens/account/AccountExtras").LibraryScreen },
  { name: "Bookings", Component: require("../src/screens/account/AccountExtras").BookingsScreen },
  { name: "Affiliate", Component: require("../src/screens/account/AccountExtras").AffiliateScreen },
  { name: "CoursePlayer", Component: require("../src/screens/content/ParityScreens").CoursePlayerScreen, params: { id: 1, title: "Intro to E-Commerce" } },
  { name: "Flights", Component: require("../src/screens/content/ParityScreens").FlightsScreen },
  { name: "Installments", Component: require("../src/screens/content/ParityScreens").InstallmentsScreen },
  { name: "Forum", Component: require("../src/screens/content/ParityScreens").ForumScreen },
  { name: "ForumTopic", Component: require("../src/screens/content/ParityScreens").ForumTopicScreen, params: { topicId: 1, title: "Welcome" } },
  { name: "RecentlyViewed", Component: require("../src/screens/catalog/DiscoveryScreens").RecentlyViewedScreen },
  { name: "Recommendations", Component: require("../src/screens/catalog/DiscoveryScreens").RecommendationsScreen },
  { name: "AccessDenied", Component: require("../src/screens/system/AccessDeniedScreen").AccessDeniedScreen },
  { name: "VendorHome", Component: require("../src/screens/vendor/VendorScreens").VendorHomeScreen },
  { name: "VendorProducts", Component: require("../src/screens/vendor/VendorScreens").VendorProductsScreen },
  { name: "VendorOrders", Component: require("../src/screens/vendor/VendorOpsScreens").VendorOrdersScreen },
  { name: "VendorAnalytics", Component: require("../src/screens/vendor/VendorOpsScreens").VendorAnalyticsScreen },
  { name: "VendorSettlements", Component: require("../src/screens/vendor/VendorOpsScreens").VendorSettlementsScreen },
  { name: "VendorCoupons", Component: require("../src/screens/vendor/VendorOpsScreens").VendorCouponsScreen },
  { name: "VendorStoreSettings", Component: require("../src/screens/vendor/VendorOpsScreens").VendorStoreSettingsScreen },
  { name: "VendorOnboarding", Component: require("../src/screens/vendor/VendorOpsScreens").VendorOnboardingScreen },
  { name: "VendorKitchen", Component: require("../src/screens/vendor/VendorOpsScreens").VendorKitchenScreen },
  { name: "DeliveryHome", Component: require("../src/screens/delivery/DeliveryScreens").DeliveryHomeScreen },
  { name: "DeliveryJob", Component: require("../src/screens/delivery/DeliveryScreens").DeliveryJobScreen, params: { id: 1 } },
  { name: "AdminHome", Component: require("../src/screens/admin/AdminScreens").AdminHomeScreen },
  { name: "AdminUsers", Component: require("../src/screens/admin/AdminScreens").AdminUsersScreen },
  { name: "AdminRefunds", Component: require("../src/screens/admin/AdminScreens").AdminRefundsScreen },
  { name: "AdminSupport", Component: require("../src/screens/admin/AdminScreens").AdminSupportScreen },
  { name: "AdminFeatureFlags", Component: require("../src/screens/admin/AdminScreens").AdminFeatureFlagsScreen },
  { name: "AdminAnnouncements", Component: require("../src/screens/admin/AdminScreens").AdminAnnouncementsScreen },
  { name: "AdminReports", Component: require("../src/screens/admin/AdminScreens").AdminReportsScreen },
  { name: "AdminConfiguration", Component: require("../src/screens/admin/AdminScreens").AdminConfigurationScreen },
  { name: "Login", Component: require("../src/screens/auth/LoginScreen").LoginScreen },
  { name: "Register", Component: require("../src/screens/auth/RegisterScreen").RegisterScreen },
  { name: "ForgotPassword", Component: require("../src/screens/auth/PasswordScreens").ForgotPasswordScreen },
];

const Stack = createNativeStackNavigator();

describe("every screen renders", () => {
  it.each(cases)("$name", async ({ Component, params }) => {
    let tree: TestRenderer.ReactTestRenderer | undefined;
    const Screen = Component as unknown as React.ComponentType<object>;
    await act(async () => {
      tree = TestRenderer.create(
        <Provider store={store}>
          <NavigationContainer>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
              <Stack.Screen name="Screen" component={Screen} initialParams={params as never} />
            </Stack.Navigator>
          </NavigationContainer>
        </Provider>,
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(tree!.toJSON()).toBeTruthy();
    await act(async () => {
      tree!.unmount();
    });
  });
});
