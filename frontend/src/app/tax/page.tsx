'use client';
import TaxIntelligenceManager from '@/components/tax/TaxIntelligenceManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Tax Intelligence & Compliance Engine — Step 161 (Batch 2 deep)</h1>
      <p className="text-xs text-gray-500">VAT/GST/sales/digital-services/excise/customs/import/export/withholding/marketplace-facilitator tax; multi-country jurisdictions, exemptions, reverse charge, inclusive/exclusive pricing, auto-calculation, tax invoices/credit notes, reporting, audit history, e-invoicing, AI tax recommendations. Pure isInclusivePricing net/tax/gross, reverseChargeApplicable, calculateTaxAmount, taxExemptionCheck, validateTaxJurisdiction.</p>
      <TaxIntelligenceManager />
    </div>
  );
}
