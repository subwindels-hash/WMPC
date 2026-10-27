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

// expo-image is a native module; render a lightweight view stand-in so
// component tests can mount product cards, rails and hero images.
jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  const make = (name) =>
    React.forwardRef(function MockExpoImage(props, ref) {
      const {
        source,
        contentFit,
        cachePolicy,
        transition,
        recyclingKey,
        placeholder,
        children,
        ...rest
      } = props;
      return React.createElement(
        View,
        { ...rest, ref, testID: props.testID ?? name },
        children,
      );
    });
  return {
    __esModule: true,
    Image: make('expo-image'),
    ImageBackground: make('expo-image-background'),
  };
});

// Deterministic locale for unit tests: pretend the device is en-NG / Lagos so
// auto-detect doesn't pick up the CI host's TZ/language (which can drift) and
// tests that assert on the default "Nigeria · Global" pill stay stable.
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageTag: 'en-NG' }],
  getCalendars: () => [{ timeZone: 'Africa/Lagos' }],
}));
