'use client';
import OrganizationBuilder from '@/components/organizationBuilder/OrganizationBuilder';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Organization Builder</h1>
      <p className="text-xs text-gray-500">Step 248 — multi-level orgs, departments, divisions, cost centers, business units, subsidiaries, franchise networks, multi-brand mgmt, multi-country structures, delegated administration. Pure orgDepth, delegatedAdmin, brandScope, franchiseHealth.</p>
      <OrganizationBuilder />
    </div>
  );
}
