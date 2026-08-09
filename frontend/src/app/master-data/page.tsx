'use client';
import MasterDataManager from '@/components/masterData/MasterDataManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Master Data Management — Step 185</h1>
      <p className="text-xs text-gray-500">Single source of truth for Customer/Vendor/Product/Organization/Category/Brand/Currency/Tax/Location/Supplier masters; golden record management, duplicate detection, record merging, data stewardship, validation rules, quality scoring, lineage integration, ERP/CRM sync (Step 144). Pure similarityScore (Jaccard), duplicateCandidate, qualityScore, mergePlan, recordStewardship.</p>
      <MasterDataManager />
    </div>
  );
}
