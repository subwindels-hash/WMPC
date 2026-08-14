export type RootStackParamList = {
  MainTabs: undefined;
  Auth: undefined;
  Register: undefined;
  Product: { id: number };
  Checkout: undefined;
  Search: { q?: string; mode?: 'image' | 'voice' };
  Support: undefined;
  VendorStore: { id: number };
  OrderDetail: { id: number };
  MenuStack: { screen?: string; params?: any } | undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Shop: { category?: string; name?: string; deals?: boolean } | undefined;
  Wallet: undefined;
  Orders: undefined;
  Menu: undefined;
};
