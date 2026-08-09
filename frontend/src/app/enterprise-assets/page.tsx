'use client';
import EnterpriseAssetManager from '@/components/enterpriseAsset/EnterpriseAssetManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Enterprise Asset Management — Step 183</h1>
      <p className="text-xs text-gray-500">Physical/IT/software assets, hardware inventory, vehicles, warehouses, buildings, equipment, licenses; assignment, maintenance scheduling, preventive maintenance, depreciation, audits, lifecycle tracking. Pure assetLifecycle, maintenanceDue, straightLineDepreciation, assetUtilization, auditScore. Maintenance scheduling reuses Step 173 calendar — no second scheduler.</p>
      <EnterpriseAssetManager />
    </div>
  );
}
