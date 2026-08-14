/* global jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-constants', () => ({
  expoConfig: { extra: { apiUrl: 'http://localhost:5000/api/v1', webBaseUrl: 'http://localhost:3000' } },
}));

jest.mock('expo-linking', () => ({
  createURL: (path) => `wmpc://${path}`,
  openURL: jest.fn(async () => undefined),
}));
