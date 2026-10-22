require('react-native-gesture-handler/jestSetup');

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default
);
/* global jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-constants', () => {
  const expoConfig = {
    extra: {
      apiUrl: 'http://localhost:5000/api/v1',
      webBaseUrl: 'http://localhost:3000',
    },
  };
  const AppOwnership = { Expo: 'expo', Standalone: 'standalone', Guest: 'guest' };
  return {
    __esModule: true,
    default: { expoConfig, appOwnership: null },
    expoConfig,
    appOwnership: null,
    AppOwnership,
  };
});

jest.mock('expo-linking', () => ({
  createURL: (path) => `wmpc://${path}`,
  openURL: jest.fn(async () => undefined),
}));
