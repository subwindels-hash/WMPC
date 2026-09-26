import { describe, it, expect, vi } from 'vitest';
import {
  TENANT_STORAGE_KEY,
  getSelectedTenantId,
  setSelectedTenantId,
  clearSelectedTenantId,
} from '@/lib/tenantStorage';

// ============================================================
// Selected-tenant storage.
//
// One localStorage key is the single source of truth for which tenant the
// whole app is acting as; api.ts turns it into the X-Tenant-ID header. Getting
// "empty" wrong here means sending a blank tenant header instead of none.
// ============================================================

describe('getSelectedTenantId', () => {
  it('returns null when nothing is selected', () => {
    expect(getSelectedTenantId()).toBeNull();
  });

  it('returns the stored id', () => {
    window.localStorage.setItem(TENANT_STORAGE_KEY, '42');
    expect(getSelectedTenantId()).toBe('42');
  });

  it('trims surrounding whitespace', () => {
    window.localStorage.setItem(TENANT_STORAGE_KEY, '  42  ');
    expect(getSelectedTenantId()).toBe('42');
  });

  it('treats a whitespace-only value as no selection', () => {
    window.localStorage.setItem(TENANT_STORAGE_KEY, '   ');
    expect(getSelectedTenantId()).toBeNull();
  });

  it('treats an empty string as no selection', () => {
    window.localStorage.setItem(TENANT_STORAGE_KEY, '');
    expect(getSelectedTenantId()).toBeNull();
  });
});

describe('setSelectedTenantId', () => {
  it('stores a numeric id as a string', () => {
    setSelectedTenantId(42);
    expect(getSelectedTenantId()).toBe('42');
  });

  it('stores a string id', () => {
    setSelectedTenantId('acme');
    expect(window.localStorage.getItem(TENANT_STORAGE_KEY)).toBe('acme');
  });

  it('trims before storing so the header is always clean', () => {
    setSelectedTenantId('  acme  ');
    expect(window.localStorage.getItem(TENANT_STORAGE_KEY)).toBe('acme');
  });

  it('removes the key for null rather than storing "null"', () => {
    setSelectedTenantId(42);
    setSelectedTenantId(null);
    expect(window.localStorage.getItem(TENANT_STORAGE_KEY)).toBeNull();
  });

  it('removes the key for a blank string', () => {
    setSelectedTenantId(42);
    setSelectedTenantId('   ');
    expect(window.localStorage.getItem(TENANT_STORAGE_KEY)).toBeNull();
  });

  it('notifies same-tab listeners, which the storage event does not', () => {
    const listener = vi.fn();
    window.addEventListener('wmpc:tenant-changed', listener);

    setSelectedTenantId(42);

    expect(listener).toHaveBeenCalledTimes(1);
    expect((listener.mock.calls[0][0] as CustomEvent).detail).toEqual({ tenantId: '42' });
    window.removeEventListener('wmpc:tenant-changed', listener);
  });

  it('announces a null tenant when the selection is cleared', () => {
    const listener = vi.fn();
    window.addEventListener('wmpc:tenant-changed', listener);

    clearSelectedTenantId();

    expect((listener.mock.calls[0][0] as CustomEvent).detail).toEqual({ tenantId: null });
    window.removeEventListener('wmpc:tenant-changed', listener);
  });
});

describe('clearSelectedTenantId', () => {
  it('leaves no selection behind', () => {
    setSelectedTenantId('acme');
    clearSelectedTenantId();
    expect(getSelectedTenantId()).toBeNull();
  });
});
