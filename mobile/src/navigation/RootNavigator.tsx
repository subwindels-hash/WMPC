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
import { LiveScreen } from '../screens/live/LiveScreen';
import { LocationScreen } from '../screens/menu/LocationScreen';
import { PlaceholderScreen } from '../screens/menu/PlaceholderScreen';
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

function shell(title: string, body: string) {
  return function Shell() {
    return <PlaceholderScreen title={title} body={body} />;
  };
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
        <Stack.Screen name="VendorStore" component={shell('Vendor store', 'Vendor profile, products, ratings, livestreams and follow — same vendor system as web.')} options={{ title: 'Vendor' }} />
        <Stack.Screen name="OrderDetail" component={shell('Order detail', 'Tracking, items, vendor and support from the authoritative order system.')} options={{ title: 'Order' }} />
        <Stack.Screen name="Notifications" component={shell('Notifications', 'Order, payment, promo and livestream alerts via WMPC notification center + native push.')} />
        <Stack.Screen name="Wishlist" component={shell('Wishlist', 'Existing WMPC wishlist API — same list as web.')} />
        <Stack.Screen name="Subscriptions" component={shell('Subscriptions', 'Vendor subscriptions via the existing subscription engine.')} />
        <Stack.Screen name="DigitalLibrary" component={shell('Digital library', 'Secure access to purchased digital goods and courses.')} />
        <Stack.Screen name="Events" component={shell('Events & Tickets', 'Event discovery, ticket purchase and QR check-in.')} />
        <Stack.Screen name="Bookings" component={shell('Bookings & Services', 'Service bookings powered by the existing bookings module.')} />
        <Stack.Screen name="Affiliate" component={shell('Affiliate marketplace', 'Links, clicks, sales and commissions — same affiliate system as web.')} />
        <Stack.Screen name="Help" component={shell('Help Center', 'FAQs and guides. For live help open AI Customer Care.')} />
        <Stack.Screen
          name="Channels"
          component={shell(
            'Telegram & WhatsApp',
            'Your WMPC account works on Telegram and WhatsApp commerce bots. Deep links open this app when installed (wmpc:// and https universal links).'
          )}
          options={{ title: 'Channels' }}
        />
        <Stack.Screen name="Settings" component={shell('Settings & Security', 'Sessions, MFA, biometrics and privacy via existing WMPC security services.')} />
        <Stack.Screen name="Locale" component={shell('Language & Currency', 'i18n and multi-currency ready. Nigeria (NGN) is the primary launch market.')} />
        <Stack.Screen name="Admin" component={shell('Super Admin', 'Authorized admins manage platform controls via existing RBAC APIs.')} />
        <Stack.Screen name="Account" component={shell('Account', 'Profile, security and linked channels (Telegram/WhatsApp).')} />
        <Stack.Screen name="VendorProducts" component={shell('Vendor products', 'Create/edit all WMPC product types including 360° media.')} />
        <Stack.Screen name="VendorInventory" component={shell('Inventory', 'Stock is the same Product inventory as web.')} />
        <Stack.Screen name="VendorOrders" component={shell('Vendor orders', 'Fulfill multi-channel orders from the existing order system.')} />
        <Stack.Screen
          name="VendorSettlement"
          component={shell(
            'Vendor settlement',
            'Pending/available balances from the existing settlement engine (Food/Digital T+1, Physical T+7).'
          )}
        />
        <Stack.Screen name="VendorLive" component={shell('Vendor livestream', 'Start streams and attach products via the existing livestream module.')} />
        <Stack.Screen
          name="VendorMedia"
          component={shell('360° / 3D capture', 'Multi-angle capture (front/back/left/right/top/bottom) feeding the existing media pipeline.')}
        />
        <Stack.Screen name="VendorAffiliate" component={shell('Affiliate settings', 'Commission rules on the existing affiliate system.')} />
        <Stack.Screen name="VendorAnalytics" component={shell('Vendor analytics', 'channel=mobile events join the same AnalyticsEvent stream.')} />
        <Stack.Screen
          name="LivePlayer"
          component={shell(
            'Livestream player',
            'Watch, comment, open product cards, add to cart and checkout without leaving the stream experience.'
          )}
          options={{ title: 'Live' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
