// ============================================================
// WMPC — Tenant Hook (frontend authority for X-Tenant-ID)
// Provides selected tenant state + setter, synchronized with
// localStorage (`wmpc_tenant_id`) and backend `X-Tenant-ID` header.
// ============================================================

'use client';

import { useCallback, useEffect, useState } from 'react';
import { getSelectedTenantId, setSelectedTenantId as persist, clearSelectedTenantId } from '@/lib/tenantStorage';

export function useTenant() {
  const [tenantId, setTenantIdState] = useState<string | null>(null);

  useEffect(() => {
    setTenantIdState(getSelectedTenantId());
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'wmpc_tenant_id') setTenantIdState(e.newValue);
    };
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent).detail as { tenantId: string | null } | undefined;
      if (detail) setTenantIdState(detail.tenantId);
      else setTenantIdState(getSelectedTenantId());
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('wmpc:tenant-changed', onCustom as EventListener);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('wmpc:tenant-changed', onCustom as EventListener);
    };
  }, []);

  const setTenantId = useCallback((id: string | number | null) => {
    persist(id);
    setTenantIdState(id ? String(id) : null);
  }, []);

  const clear = useCallback(() => {
    clearSelectedTenantId();
    setTenantIdState(null);
  }, []);

  return { tenantId, setTenantId, clear };
}

export default useTenant;
