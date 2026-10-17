'use client';
import VendorSuccessDashboard from '@/components/vendorSuccess/VendorSuccessDashboard';

export default function VendorSuccessPage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Vendor success centre</h1>
      <p className="text-sm text-slate-600">Performance insight, guidance and growth programmes to help your store succeed.</p>
      <VendorSuccessDashboard />
    </div>
  );
}
