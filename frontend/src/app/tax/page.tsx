
'use client';
import { useEffect, useState } from 'react';
export default function TaxPage() {
  const [rules, setRules] = useState<any[]>([]);
  useEffect(()=>{ const token=localStorage.getItem('wmpc_access_token'); fetch(`${process.env.NEXT_PUBLIC_API_URL||'http://localhost:5000'}/api/v1/tax/rules`, { headers:{Authorization:`Bearer ${token}`}}).then(r=>r.json()).then(d=>setRules(d.data??[])).catch(()=>{}); },[]);
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Tax Intelligence & Compliance Engine — Step 161</h1>
      <p className="text-xs text-gray-500">VAT/GST/sales/digital-services/excise/customs/import/export/withholding/marketplace-facilitator tax; multi-country rules, jurisdictions, exemptions, reverse charge, inclusive/exclusive pricing, auto-calculation, tax invoices/credit notes, reporting, audit history, e-invoicing, AI tax recommendations. Pure isInclusivePricing net/tax/gross, reverseChargeApplicable seller/buyer country + VAT ID + taxType, calculateTaxAmount base*rate - exemption, taxExemptionCheck, validateTaxJurisdiction.</p>
      <div className="border rounded p-4"><h3 className="font-semibold">Tax Rules — {rules.length}</h3><div className="mt-2 space-y-1">{rules.map((r:any)=><div key={r.id} className="text-xs p-2 bg-gray-50 rounded">{r.jurisdiction} — {r.tax_type} {r.rate}% {r.is_inclusive?'Inclusive':'Exclusive'}</div>)}{rules.length===0&&<div className="text-xs text-gray-500">No rules — create via jurisdiction/tax_type VAT/GST/SALES/DIGITAL/EXCISE/WITHHOLDING/CUSTOMS/IMPORT/EXPORT/MARKETPLACE_FACILITATOR/rate/is_inclusive. Invoices invoice_number/tax_type/amount/rate/jurisdiction, credit notes, reports, audit logs, AI recommendations suggested_rate/reason/confidence. Reuses TaxRule/TaxJurisdiction/Order/Product.</div>}</div></div>
    </div>
  );
}
