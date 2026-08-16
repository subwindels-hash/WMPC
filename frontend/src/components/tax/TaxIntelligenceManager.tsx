'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
const TAX_TYPES = ['VAT','GST','SALES','DIGITAL','EXCISE','CUSTOMS','IMPORT','EXPORT','WITHHOLDING','MARKETPLACE_FACILITATOR'];

// Step 161 pure helpers (mirror of backend/src/services/taxIntelligence.service.ts — client-side preview)
function isInclusivePricing(price: number, taxRate: number, isInclusive: boolean) {
  if (isInclusive) {
    const net = Math.round((price / (1 + taxRate / 100)) * 100) / 100;
    return { net, tax: Math.round((price - net) * 100) / 100, gross: price };
  }
  const tax = Math.round((price * taxRate / 100) * 100) / 100;
  return { net: price, tax, gross: Math.round((price + tax) * 100) / 100 };
}

export default function TaxIntelligenceManager() {
  const [rules, setRules] = useState<any[]>([]);
  const [jurisdiction, setJurisdiction] = useState('NG');
  const [taxType, setTaxType] = useState('VAT');
  const [rate, setRate] = useState('7.5');
  const [inclusive, setInclusive] = useState(false);
  const [price, setPrice] = useState('1075');
  const [calcRate, setCalcRate] = useState('7.5');
  const [sellerCountry, setSellerCountry] = useState('NG');
  const [buyerCountry, setBuyerCountry] = useState('US');
  const [buyerVat, setBuyerVat] = useState(true);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${API}/api/v1/tax/rules`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setRules(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const res = await fetch(`${API}/api/v1/tax/rules`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ jurisdiction, taxType, rate: parseFloat(rate), isInclusive: inclusive }),
    });
    if (res.ok) {
      const d = await res.json();
      setRules([d.data, ...rules]);
      setMsg(`Tax rule created: ${jurisdiction} ${taxType} ${rate}% ${inclusive ? 'inclusive' : 'exclusive'}`);
      setTimeout(() => setMsg(''), 4000);
    } else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Create failed'); }
  };

  const calc = isInclusivePricing(parseFloat(price) || 0, parseFloat(calcRate) || 0, inclusive);
  const reverse = sellerCountry !== buyerCountry && buyerVat && (taxType === 'VAT' || taxType === 'GST');

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Tax Rules — {rules.length} (jurisdiction / type / rate / inclusive)</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-20" placeholder="NG" value={jurisdiction} onChange={e => setJurisdiction(e.target.value)} required />
            <select className="border rounded p-2" value={taxType} onChange={e => setTaxType(e.target.value)}>{TAX_TYPES.map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 w-20" placeholder="7.5" value={rate} onChange={e => setRate(e.target.value)} required />
            <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={inclusive} onChange={e => setInclusive(e.target.checked)} />inclusive</label>
            <button className="bg-black text-white px-3 rounded">Create Rule</button>
          </form>
          {msg && <div className="text-xs mt-2 text-green-700 dark:text-green-400">{msg}</div>}
          <div className="mt-3 space-y-1 max-h-44 overflow-auto">
            {rules.map((r: any) => (
              <div key={r.id} className="text-xs p-2 bg-gray-50 dark:bg-gray-800 rounded">{r.jurisdiction} — {r.tax_type} {Number(r.rate)}% {r.is_inclusive ? 'Inclusive' : 'Exclusive'} {r.is_active ? '' : '(inactive)'}</div>
            ))}
            {rules.length === 0 && <div className="text-xs text-gray-500">No rules yet — create one, e.g. NG VAT 7.5% or US SALES 8%.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h4 className="font-semibold text-sm">Inclusive/Exclusive Pricing Calculator (isInclusivePricing)</h4>
          <div className="flex gap-2 mt-2 flex-wrap items-center">
            <input className="border rounded p-2 w-28" placeholder="price" value={price} onChange={e => setPrice(e.target.value)} />
            <input className="border rounded p-2 w-20" placeholder="rate" value={calcRate} onChange={e => setCalcRate(e.target.value)} />
            <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={inclusive} onChange={e => setInclusive(e.target.checked)} />inclusive</label>
          </div>
          <div className="text-xs mt-3 space-y-1 text-gray-700 dark:text-gray-300">
            <div>Net: <b>₦{calc.net.toFixed(2)}</b> • Tax: <b>₦{calc.tax.toFixed(2)}</b> • Gross: <b>₦{calc.gross.toFixed(2)}</b></div>
            <div>Effective tax rate: {((calc.tax / (calc.net || 1)) * 100).toFixed(2)}%</div>
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
          <h4 className="font-semibold text-sm">Reverse Charge Check (reverseChargeApplicable)</h4>
          <div className="flex gap-2 mt-2 flex-wrap items-center text-xs">
            <input className="border rounded p-2 w-16" value={sellerCountry} onChange={e => setSellerCountry(e.target.value)} title="seller country" />
            <input className="border rounded p-2 w-16" value={buyerCountry} onChange={e => setBuyerCountry(e.target.value)} title="buyer country" />
            <label className="flex items-center gap-1"><input type="checkbox" checked={buyerVat} onChange={e => setBuyerVat(e.target.checked)} />buyer has VAT ID</label>
          </div>
          <div className={`text-xs mt-2 font-medium ${reverse ? 'text-amber-700 dark:text-amber-400' : 'text-gray-600'}`}>
            {reverse ? '⚠ Reverse charge applies — buyer accounts for VAT (B2B cross-border).' : 'Reverse charge not applicable — standard seller-collected VAT.'}
          </div>
          <div className="text-xs text-gray-500 mt-2">Only VAT/GST cross-border B2B with a buyer VAT ID flips liability to the buyer. Exemptions via TaxExemption user_id/vendor_id/exemption_type/certificate_number/valid_from/valid_until — taxExemptionCheck returns exempt + exemptionRate.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Invoices • Credit Notes • Reporting • Audit • AI Recommendations</h4>
          <div className="text-xs text-gray-600 dark:text-gray-400 mt-1 space-y-1">
            <div>TaxInvoice order_id/invoice_number {'TAX-{order}-{id}-{ts}'}/tax_type/amount/rate/jurisdiction_id/status DRAFT/ISSUED/CANCELLED — POST /tax/invoices. TaxCreditNote invoice_id/amount/reason (ON DELETE CASCADE from invoice).</div>
            <div>TaxReport period/jurisdiction/total_tax/status DRAFT/SUBMITTED/PAID. TaxAuditLog entity_type/entity_id/action/actor/old_rate/new_rate — every rate change audited.</div>
            <div>TaxAiRecommendation jurisdiction/suggested_rate/reason/confidence — aiTaxRecommendation averages active rules, 85% confidence at ≥3 rules. E-invoicing reuses Order → TaxInvoice auto-issue.</div>
            <div>validateTaxJurisdiction: rate 0–100, type in {TAX_TYPES.join('/')}. calculateTaxAmount(base, rate, inclusive, exemptionRate). Reuses TaxRule/TaxJurisdiction/Order/Product — no parallel tax stack.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
