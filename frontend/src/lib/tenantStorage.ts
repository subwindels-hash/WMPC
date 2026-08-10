// ============================================================
// WMPC — Frontend Tenant Selection Storage
// Mirrors backend header contract: `X-Tenant-ID`
// Single localStorage key the whole app must use.
// ============================================================

export const TENANT_STORAGE_KEY = 'wmpc_tenant_id';

export function getSelectedTenantId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const v = window.localStorage.getItem(TENANT_STORAGE_KEY);
    return v && String(v).trim() ? String(v).trim() : null;
  } catch {
    return null;
  }
}

export function setSelectedTenantId(tenantId: string | number | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (tenantId === null || String(tenantId).trim() === '') {
      window.localStorage.removeItem(TENANT_STORAGE_KEY);
    } else {
      window.localStorage.setItem(TENANT_STORAGE_KEY, String(tenantId).trim());
    }
    // Notify listeners (same-tab) — storage event only fires cross-tab
    window.dispatchEvent(new CustomEvent('wmpc:tenant-changed', { detail: { tenantId: tenantId ? String(tenantId) : null } }));
  } catch {
    // quota / privacy mode
  }
}

export function clearSelectedTenantId(): void {
  setSelectedTenantId(null);
}
