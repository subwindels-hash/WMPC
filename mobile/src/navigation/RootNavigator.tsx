import React, { useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { NavigationContainer, LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import * as Linking from 'expo-linking';
import { useAppDispatch, useAppSelector } from '../store';
import { bootstrapAuth } from '../store/authSlice';
import { hydrateCart, selectCartCount } from '../store/cartSlice';
import { hydrateLocation } from '../store/locationSlice';
import { loadPlatformFeatures } from '../store/featuresSlice';
import { HomeScreen } from '../screens/home/HomeScreen';
import { ShopScreen } from '../screens/shop/ShopScreen';
import { WalletScreen } from '../screens/wallet/WalletScreen';
import { OrdersScreen } from '../screens/orders/OrdersScreen';
import { MenuScreen } from '../screens/menu/MenuScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { ProductScreen } from '../screens/product/ProductScreen';
import { CartScreen } from '../screens/cart/CartScreen';
import { CheckoutScreen } from '../screens/checkout/CheckoutScreen';
import { SearchScreen } from '../screens/search/SearchScreen';
import { MessagesScreen } from '../screens/messages/MessagesScreen';
import { VoiceCallScreen } from '../screens/messages/VoiceCallScreen';
import { NativeVoiceDialerScreen } from '../screens/messages/NativeVoiceDialerScreen';
import { SupportScreen } from '../screens/messages/SupportScreen';
import { VendorScreen } from '../screens/vendor/VendorScreen';
import { VendorStoreScreen } from '../screens/vendor/VendorStoreScreen';
import {
  VendorAffiliateScreen,
  VendorAnalyticsScreen,
  VendorInventoryScreen,
  VendorLiveScreen,
  VendorMediaScreen,
  VendorOrdersScreen,
  VendorProductsScreen,
  VendorSettlementScreen,
} from '../screens/vendor/VendorModulesScreens';
import { LiveScreen } from '../screens/live/LiveScreen';
import { LivePlayerScreen } from '../screens/live/LivePlayerScreen';
import { OrderDetailScreen } from '../screens/orders/OrderDetailScreen';
import { LocationScreen } from '../screens/menu/LocationScreen';
import {
  AccountScreen,
  AdminScreen,
  AffiliateScreen,
  BookingsScreen,
  ChannelsScreen,
  DigitalLibraryScreen,
  EventsScreen,
  HelpScreen,
  LocaleScreen,
  NotificationsScreen,
  SettingsScreen,
  SubscriptionsScreen,
  WishlistScreen,
} from '../screens/menu/CustomerModulesScreens';
import { colors } from '../theme/tokens';
import type { MainTabParamList, RootStackParamList } from './types';

export type AppStackParamList = RootStackParamList & {
  Cart: undefined;
  Messages: undefined;
  Voice: undefined;
  NativeVoice: undefined;
  Vendor: undefined;
  Live: undefined | { id?: number };
  Location: undefined;
  Notifications: undefined;
  Wishlist: undefined;
  Subscriptions: undefined;
  DigitalLibrary: undefined;
  Events: undefined;
  Bookings: undefined;
  Affiliate: undefined;
  Help: undefined;
  Channels: undefined;
  Settings: undefined;
  Locale: undefined;
  Admin: undefined;
  Account: undefined;
  VendorProducts: undefined;
  VendorInventory: undefined;
  VendorOrders: undefined;
  VendorSettlement: undefined;
  VendorLive: undefined;
  VendorMedia: undefined;
  VendorAffiliate: undefined;
  VendorAnalytics: undefined;
  LivePlayer: { id?: number };
};

const Stack = createNativeStackNavigator<AppStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const prefix = Linking.createURL('/');

const linking: LinkingOptions<AppStackParamList> = {
  prefixes: [prefix, 'wmpc://', 'https://wmpc.windels.com', 'https://www.windels.com'],
  config: {
    screens: {
      MainTabs: {
        screens: {
          Home: 'home',
          Shop: 'shop',
          Wallet: 'wallet',
          Orders: 'orders',
          Menu: 'menu',
        },
      },
      Product: 'product/:id',
      Search: 'search',
      Checkout: 'checkout',
      Cart: 'cart',
      Support: 'support',
      Messages: 'messages',
      Voice: 'voice',
      NativeVoice: 'native-voice',
      Vendor: 'vendor-center',
      VendorStore: 'vendor/:id',
      OrderDetail: 'order/:id',
      Live: 'live',
      LivePlayer: 'live/:id',
      Auth: 'login',
      Register: 'register',
    },
  },
};

function TabIcon({ label, focused }: { label: string; focused: boolean }) {
  const map: Record<string, string> = {
    Home: '🏠',
    Shop: '🛍️',
    Wallet: '💰',
    Orders: '📦',
    Menu: '☰',
  };
  return <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.55 }}>{map[label] ?? '•'}</Text>;
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary[700],
        tabBarInactiveTintColor: colors.text.muted,
        tabBarStyle: {
          borderTopColor: colors.border,
          height: 58,
          paddingBottom: 6,
          paddingTop: 4,
        },
        tabBarIcon: ({ focused }) => <TabIcon label={route.name} focused={focused} />,
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Shop" component={ShopScreen} />
      <Tab.Screen name="Wallet" component={WalletScreen} />
      <Tab.Screen name="Orders" component={OrdersScreen} />
      <Tab.Screen name="Menu" component={MenuScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const dispatch = useAppDispatch();
  const bootstrapped = useAppSelector((s) => s.auth.bootstrapped);
  const cartCount = useAppSelector((s) => selectCartCount(s.cart.items));

  useEffect(() => {
    void dispatch(bootstrapAuth());
    void dispatch(hydrateCart());
    void dispatch(hydrateLocation());
    void dispatch(loadPlatformFeatures());
  }, [dispatch]);

  if (!bootstrapped) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary[700] }}>
        <ActivityIndicator color="#fff" size="large" />
        {cartCount >= 0 ? null : null}
      </View>
    );
  }

  return (
    <NavigationContainer linking={linking}>
      <Stack.Navigator>
        <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
        <Stack.Screen name="Auth" component={LoginScreen} options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="Register" component={RegisterScreen} options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="Product" component={ProductScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Cart" component={CartScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="Search" component={SearchScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Support" component={SupportScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Messages" component={MessagesScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Voice" component={VoiceCallScreen} options={{ title: 'WMPC Voice' }} />
        <Stack.Screen name="NativeVoice" component={NativeVoiceDialerScreen} options={{ title: 'Native dialer' }} />
        <Stack.Screen name="Vendor" component={VendorScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Live" component={LiveScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Location" component={LocationScreen} options={{ title: 'Delivery location' }} />
        <Stack.Screen name="VendorStore" component={VendorStoreScreen} options={{ title: 'Vendor' }} />
        <Stack.Screen name="OrderDetail" component={OrderDetailScreen} options={{ title: 'Order' }} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="Wishlist" component={WishlistScreen} />
        <Stack.Screen name="Subscriptions" component={SubscriptionsScreen} />
        <Stack.Screen name="DigitalLibrary" component={DigitalLibraryScreen} options={{ title: 'Digital Library' }} />
        <Stack.Screen name="Events" component={EventsScreen} options={{ title: 'Events & Tickets' }} />
        <Stack.Screen name="Bookings" component={BookingsScreen} options={{ title: 'Bookings & Services' }} />
        <Stack.Screen name="Affiliate" component={AffiliateScreen} options={{ title: 'Affiliate Marketplace' }} />
        <Stack.Screen name="Help" component={HelpScreen} options={{ title: 'Help Center' }} />
        <Stack.Screen name="Channels" component={ChannelsScreen} options={{ title: 'Channels' }} />
        <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings & Security' }} />
        <Stack.Screen name="Locale" component={LocaleScreen} options={{ title: 'Language & Currency' }} />
        <Stack.Screen name="Admin" component={AdminScreen} options={{ title: 'Super Admin' }} />
        <Stack.Screen name="Account" component={AccountScreen} options={{ title: 'Account' }} />
        <Stack.Screen name="VendorProducts" component={VendorProductsScreen} options={{ title: 'Vendor Products' }} />
        <Stack.Screen name="VendorInventory" component={VendorInventoryScreen} options={{ title: 'Inventory' }} />
        <Stack.Screen name="VendorOrders" component={VendorOrdersScreen} options={{ title: 'Vendor Orders' }} />
        <Stack.Screen name="VendorSettlement" component={VendorSettlementScreen} options={{ title: 'Vendor Settlement' }} />
        <Stack.Screen name="VendorLive" component={VendorLiveScreen} options={{ title: 'Vendor Livestream' }} />
        <Stack.Screen name="VendorMedia" component={VendorMediaScreen} options={{ title: '360° / 3D Media' }} />
        <Stack.Screen name="VendorAffiliate" component={VendorAffiliateScreen} options={{ title: 'Affiliate Settings' }} />
        <Stack.Screen name="VendorAnalytics" component={VendorAnalyticsScreen} options={{ title: 'Vendor Analytics' }} />
        <Stack.Screen name="LivePlayer" component={LivePlayerScreen} options={{ title: 'Live' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
