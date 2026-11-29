import { afterEach, describe, expect, it, vi } from 'vitest';
import { preferenceStorage } from '@/lib/browserStorage';
import { loadCurrency, loadLanguage, applyDetectedPreferences, saveLanguage } from '@/components/sourcing-home/preferences';
import { loadManualSelection, saveManualSelection, clearManualSelection } from '@/lib/displayCurrency/preferences';
import { loadMarketCountry } from '@/lib/marketPreferences';

const originalStorage = Object.getOwnPropertyDescriptor(window, 'localStorage')!;

afterEach(() => {
  Object.defineProperty(window, 'localStorage', originalStorage);
  window.localStorage.clear();
  for (const part of document.cookie.split(';')) {
    document.cookie = `${part.split('=')[0].trim()}=; Max-Age=0; Path=/`;
  }
  vi.restoreAllMocks();
});

describe('optional browser preference storage', () => {
  it('persists and removes preferences when storage works', () => {
    preferenceStorage.setItem('example', 'value');
    expect(preferenceStorage.getItem('example')).toBe('value');
    preferenceStorage.removeItem('example');
    expect(preferenceStorage.getItem('example')).toBeNull();
  });

  it('handles a throwing storage getter throughout startup', () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Blocked storage', 'SecurityError'); },
    });
    expect(preferenceStorage.getItem('example')).toBeNull();
    expect(() => preferenceStorage.setItem('example', 'value')).not.toThrow();
    expect(() => preferenceStorage.removeItem('example')).not.toThrow();
    expect(loadLanguage()).toBe('en');
    expect(loadCurrency()).toBe('NGN');
    expect(loadManualSelection()).toBeNull();
    expect(() => loadMarketCountry()).not.toThrow();
    expect(() => applyDetectedPreferences()).not.toThrow();
    expect(() => saveLanguage('fr')).not.toThrow();
    // The server-readable cookie still works when localStorage is unavailable.
    expect(() => saveManualSelection({ country: 'GB', currency: 'GBP' })).not.toThrow();
    expect(loadManualSelection()).toEqual({ country: 'GB', currency: 'GBP' });
    expect(() => clearManualSelection()).not.toThrow();
  });

  it('handles quota exhaustion and failing storage methods', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Unavailable'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('Unavailable'); });
    expect(preferenceStorage.getItem('example')).toBeNull();
    expect(() => preferenceStorage.setItem('example', 'value')).not.toThrow();
    expect(() => preferenceStorage.removeItem('example')).not.toThrow();
    expect(() => applyDetectedPreferences()).not.toThrow();
  });

  it('ignores malformed preference cookies', () => {
    document.cookie = 'wmpc_display_source=%E0%A4%A; Path=/';
    expect(loadManualSelection()).toBeNull();
  });
});
